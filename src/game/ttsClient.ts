// Natural voice loader:
// 1. Checks static ./voice/<file> MP3 first (if pre-generated files are bundled).
// 2. Otherwise requests real, expressive Bengali TTS audio from server-side /api/tts.
// 3. Caches decoded AudioBuffers in memory so each line is only fetched once.

export class StaticVoiceCache {
  private bufferCache = new Map<string, AudioBuffer>();
  private missingStatic = new Set<string>();
  private failedApiUntil = new Map<string, number>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();

  async getAudioBuffer(
    lineId: string,
    file: string,
    levelId: number,
    ctx: AudioContext
  ): Promise<AudioBuffer | null> {
    const cacheKey = `${levelId}:${lineId}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) return cached;

    const existing = this.inflight.get(cacheKey);
    if (existing) return existing;

    const retryAfter = this.failedApiUntil.get(cacheKey) ?? 0;
    if (retryAfter > Date.now() && this.missingStatic.has(file)) {
      return null;
    }

    const task = (async () => {
      // Try static bundled MP3 first if not known missing
      if (!this.missingStatic.has(file)) {
        try {
          const res = await fetch(`./voice/${file}`, { method: 'GET' });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && !ct.includes('text/html')) {
            const arrayBuf = await res.arrayBuffer();
            if (arrayBuf.byteLength >= 256) {
              const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
              this.bufferCache.set(cacheKey, decoded);
              return decoded;
            }
          }
          this.missingStatic.add(file);
        } catch {
          this.missingStatic.add(file);
        }
      }

      // Fetch natural human-acted Bengali voice from server-side Gemini 3.8 TTS
      if ((this.failedApiUntil.get(cacheKey) ?? 0) > Date.now()) {
        return null;
      }
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lineId, levelId }),
        });
        if (!res.ok) {
          // Back off on quota, missing key, or static hosts where /api/tts is absent
          const backoffMs =
            res.status === 503 || res.status === 404 || res.status === 405
              ? 300_000
              : res.status === 429
                ? 60_000
                : 15_000;
          this.failedApiUntil.set(cacheKey, Date.now() + backoffMs);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength < 256) {
          this.failedApiUntil.set(cacheKey, Date.now() + 15_000);
          return null;
        }
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.bufferCache.set(cacheKey, decoded);
        this.failedApiUntil.delete(cacheKey);
        return decoded;
      } catch {
        this.failedApiUntil.set(cacheKey, Date.now() + 15_000);
        return null;
      } finally {
        this.inflight.delete(cacheKey);
      }
    })();

    this.inflight.set(cacheKey, task);
    return task;
  }

  preloadLines(entries: Array<{ id: string; file: string }>, levelId: number, ctx: AudioContext): void {
    for (const entry of entries) {
      void this.getAudioBuffer(entry.id, entry.file, levelId, ctx);
    }
  }
}
