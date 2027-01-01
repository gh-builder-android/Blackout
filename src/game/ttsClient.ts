// Per-line cascading static voice loader for GitHub Pages (zero backend server!).
// Priority for each individual dialogue line:
//   1. ./voice/gemini/<id>.mp3  (Primary emotional Gemini TTS voice)
//   2. ./voice/gemini/<id>.wav  (Fallback if WAV generated without ffmpeg)
//   3. ./voice/edge/<id>.mp3    (Edge TTS backup ONLY while Gemini file is missing)
//   4. ./voice/<id>.mp3         (Legacy flat path compatibility)
//   5. null                     (Graceful silent Bangla subtitle fallback)

import { DIALOGUE_LINES } from './dialogue';

export class StaticVoiceCache {
  private bufferCache = new Map<string, AudioBuffer>();
  private missingLines = new Set<string>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();

  private getCandidateUrls(file: string): string[] {
    const base = file.replace(/\.mp3$/i, '');
    return [
      `./voice/gemini/${base}.mp3`,
      `./voice/gemini/${base}.wav`,
      `./voice/edge/${base}.mp3`,
      `./voice/${base}.mp3`,
    ];
  }

  async getAudioBuffer(lineId: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(lineId);
    if (cached) return cached;
    if (this.missingLines.has(lineId)) return null;

    const existing = this.inflight.get(lineId);
    if (existing) return existing;

    const line = DIALOGUE_LINES[lineId];
    if (!line) return null;

    const candidates = this.getCandidateUrls(line.file);
    const task = (async () => {
      try {
        for (const url of candidates) {
          try {
            const res = await fetch(url, { method: 'GET' });
            if (!res.ok) continue;
            const ct = res.headers.get('content-type') || '';
            // Guard against SPA HTML 404 fallback pages returning 200 OK
            if (ct.includes('text/html')) continue;
            const arrayBuf = await res.arrayBuffer();
            if (arrayBuf.byteLength < 256) continue;
            const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
            this.bufferCache.set(lineId, decoded);
            return decoded;
          } catch {
            // Try next candidate in fallback chain
          }
        }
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
