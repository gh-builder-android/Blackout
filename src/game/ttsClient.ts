// Per-line cascading static voice loader for GitHub Pages (zero backend server).
// Priority for each individual dialogue line:
//   1. ./voice/gemini/<file>.mp3 / .wav          (Primary emotional Gemini TTS voice, level-scoped if prefixed)
//   2. ./voice/gemini/<basename>.mp3 / .wav      (Gemini flat file fallback when generated via batch script)
//   3. ./voice/edge/<file>.mp3                   (Edge TTS backup, level-scoped)
//   4. ./voice/edge/<basename>.mp3               (Edge TTS flat backup)
//   5. ./voice/<file>.mp3                        (Existing generated L<id>/ or flat voice MP3s)
//   6. ./voice/<basename>.mp3 / ./voice/L<id>/   (Cross-layout fallback)
//   7. null                                      (Graceful silent Bangla subtitle fallback)

export interface VoicePreloadEntry {
  id: string;
  file: string;
}

export class StaticVoiceCache {
  private bufferCache = new Map<string, AudioBuffer>();
  private missingKeys = new Set<string>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();

  private getCandidateUrls(file: string, levelId: number): string[] {
    const clean = file.replace(/^\/+/, '');
    const base = clean.replace(/\.(mp3|wav)$/i, '');
    const hasDir = base.includes('/');
    const rawBase = hasDir ? base.split('/').pop()! : base;

    const urls: string[] = [
      `./voice/gemini/${base}.mp3`,
      `./voice/gemini/${base}.wav`,
    ];

    if (hasDir) {
      urls.push(`./voice/gemini/${rawBase}.mp3`, `./voice/gemini/${rawBase}.wav`);
    }

    urls.push(`./voice/edge/${base}.mp3`);
    if (hasDir) {
      urls.push(`./voice/edge/${rawBase}.mp3`);
    }

    urls.push(`./voice/${base}.mp3`);
    if (hasDir) {
      urls.push(`./voice/${rawBase}.mp3`);
    } else if (levelId >= 1 && levelId <= 10) {
      urls.push(`./voice/L${levelId}/${rawBase}.mp3`);
    }

    return Array.from(new Set(urls));
  }

  async getAudioBuffer(
    lineId: string,
    file: string,
    levelId: number,
    ctx: AudioContext
  ): Promise<AudioBuffer | null> {
    if (!file || !ctx || typeof ctx.decodeAudioData !== 'function') return null;

    const cacheKey = `${levelId}:${lineId}:${file}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) return cached;
    if (this.missingKeys.has(cacheKey)) return null;

    const existing = this.inflight.get(cacheKey);
    if (existing) return existing;

    const candidates = this.getCandidateUrls(file, levelId);
    const task = (async () => {
      try {
        for (const url of candidates) {
          try {
            const res = await fetch(url, { method: 'GET', cache: 'no-cache' });
            if (!res.ok) continue;
            const ct = res.headers.get('content-type') || '';
            // Guard against SPA HTML 404 fallback pages returning 200 OK
            if (ct.includes('text/html')) continue;
            const arrayBuf = await res.arrayBuffer();
            if (arrayBuf.byteLength < 256) continue;
            const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
            this.bufferCache.set(cacheKey, decoded);
            return decoded;
          } catch {
            // Try next candidate in fallback chain
          }
        }
        this.missingKeys.add(cacheKey);
        return null;
      } finally {
        this.inflight.delete(cacheKey);
      }
    })();

    this.inflight.set(cacheKey, task);
    return task;
  }

  preloadLines(entries: VoicePreloadEntry[], levelId: number, ctx: AudioContext): void {
    for (const entry of entries) {
      void this.getAudioBuffer(entry.id, entry.file, levelId, ctx);
    }
  }
}
