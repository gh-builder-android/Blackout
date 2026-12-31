// Pure static MP3 voice loader from ./voice/<file>.mp3 (public/voice/).
// Zero backend APIs required—works identically on GitHub Pages and local Vite.
// Missing files fail silently and fall back gracefully to Bangla subtitles.

import { DIALOGUE_LINES } from './dialogue';

export class StaticVoiceCache {
  private bufferCache = new Map<string, AudioBuffer>();
  private missingLines = new Set<string>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();

  async getAudioBuffer(lineId: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(lineId);
    if (cached) return cached;
    if (this.missingLines.has(lineId)) return null;

    const existing = this.inflight.get(lineId);
    if (existing) return existing;

    const line = DIALOGUE_LINES[lineId];
    if (!line) return null;

    const url = `./voice/${line.file}`;
    const task = (async () => {
      try {
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) {
          this.missingLines.add(lineId);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength < 128) {
          this.missingLines.add(lineId);
          return null;
        }
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.bufferCache.set(lineId, decoded);
        return decoded;
      } catch {
        this.missingLines.add(lineId);
        return null;
      } finally {
        this.inflight.delete(lineId);
      }
    })();

    this.inflight.set(lineId, task);
    return task;
  }

  preloadLines(lineIds: string[], ctx: AudioContext): void {
    for (const id of lineIds) {
      void this.getAudioBuffer(id, ctx);
    }
  }
}
