// Client-side persistent TTS cache (memory + IndexedDB) so generated Bangla voices
// are never re-requested across replays or page reloads.

const DB_NAME = 'loadshedding_tts_cache_v3';
const STORE_NAME = 'wav_lines';

if (typeof indexedDB !== 'undefined') {
  for (const oldName of ['loadshedding_tts_cache_v1', 'loadshedding_tts_cache_v2']) {
    try {
      indexedDB.deleteDatabase(oldName);
    } catch {
      // ignore
    }
  }
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<ArrayBuffer | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result instanceof ArrayBuffer ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, data: ArrayBuffer): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export class TtsCacheClient {
  private bufferCache = new Map<string, AudioBuffer>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();
  private failedCooldownUntil = new Map<string, number>();
  private globalCooldownUntil = 0;

  async getAudioBuffer(lineId: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(lineId);
    if (cached) return cached;

    const now = Date.now();
    if (now < this.globalCooldownUntil) return null;
    const lineCooldown = this.failedCooldownUntil.get(lineId) || 0;
    if (now < lineCooldown) return null;

    const existing = this.inflight.get(lineId);
    if (existing) return existing;

    const promise = (async () => {
      try {
        // 1. Check IndexedDB persistent cache
        const stored = await idbGet(lineId);
        if (stored && stored.byteLength > 44) {
          const decoded = await ctx.decodeAudioData(stored.slice(0));
          this.bufferCache.set(lineId, decoded);
          return decoded;
        }

        // 2. Fetch from server cached Gemini TTS route
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 14000);
        try {
          const res = await fetch(`/api/tts/${encodeURIComponent(lineId)}?v=3`, {
            method: 'GET',
            signal: controller.signal,
          });
          if (!res.ok) {
            if (res.status === 503 || res.status === 429) {
              // Back off globally briefly when key is missing or quota hit
              this.globalCooldownUntil = Date.now() + 25000;
            } else {
              this.failedCooldownUntil.set(lineId, Date.now() + 18000);
            }
            return null;
          }
          const arrayBuf = await res.arrayBuffer();
          if (arrayBuf.byteLength <= 44) {
            this.failedCooldownUntil.set(lineId, Date.now() + 18000);
            return null;
          }
          // Save raw wav copy before decodeAudioData detaches buffer
          void idbPut(lineId, arrayBuf.slice(0));
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          this.bufferCache.set(lineId, decoded);
          return decoded;
        } finally {
          window.clearTimeout(timeoutId);
        }
      } catch {
        this.failedCooldownUntil.set(lineId, Date.now() + 15000);
        return null;
      } finally {
        this.inflight.delete(lineId);
      }
    })();

    this.inflight.set(lineId, promise);
    return promise;
  }

  preloadLines(lineIds: string[], ctx: AudioContext): void {
    // Load sequentially/gently in small batches to avoid hammering the TTS route.
    let index = 0;
    const step = () => {
      if (index >= lineIds.length) return;
      const id = lineIds[index++];
      void this.getAudioBuffer(id, ctx).finally(() => {
        window.setTimeout(step, 450);
      });
    };
    step();
  }
}
