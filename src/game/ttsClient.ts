// Pure static MP3 voice loader from ./voice/<file>.mp3 (public/voice/).
// Zero backend APIs required—works identically on GitHub Pages and local Vite.
// Missing files fail silently and fall back gracefully to Bangla subtitles.


export class StaticVoiceCache {
  private bufferCache = new Map<string, AudioBuffer>();
  private missingLines = new Set<string>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();

  async getAudioBuffer(file: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(file);
    if (cached) return cached;
    if (this.missingLines.has(file)) return null;

    const existing = this.inflight.get(file);
    if (existing) return existing;

    const url = `./voice/${file}`;
    const task = (async () => {
      try {
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) {
          this.missingLines.add(file);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength < 128) {
          this.missingLines.add(file);
          return null;
        }
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.bufferCache.set(file, decoded);
        return decoded;
      } catch {
        this.missingLines.add(file);
        return null;
      } finally {
        this.inflight.delete(file);
      }
    })();

    this.inflight.set(file, task);
    return task;
  }

  preloadLines(files: string[], ctx: AudioContext): void {
    for (const id of files) {
      void this.getAudioBuffer(id, ctx);
    }
  }
}
