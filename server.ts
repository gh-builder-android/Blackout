import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { DIALOGUE_LINES } from './src/game/dialogue.ts';

const PORT = 3000;
const OLD_DIRS = ['tts', 'tts-v2'].map((d) => path.resolve(process.cwd(), '.cache', d));
const CACHE_DIR = path.resolve(process.cwd(), '.cache', 'tts-v3');

for (const dir of OLD_DIRS) {
  if (fs.existsSync(dir)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure
    }
  }
}
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// Dedicated v1beta audio client for Gemini TTS (never re-instantiated per request).
const apiKey = process.env.GEMINI_API_KEY;
const audioAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const memoryCache = new Map<string, Buffer>();
const inflight = new Map<string, Promise<Buffer>>();

function isSafeLineId(id: string): boolean {
  return /^[a-z0-9_]+$/.test(id) && Object.prototype.hasOwnProperty.call(DIALOGUE_LINES, id);
}

async function getOrCreateTtsWav(lineId: string): Promise<Buffer> {
  const memHit = memoryCache.get(lineId);
  if (memHit) return memHit;

  const diskPath = path.join(CACHE_DIR, `${lineId}.wav`);
  if (fs.existsSync(diskPath)) {
    const data = fs.readFileSync(diskPath);
    if (data.length > 44) {
      memoryCache.set(lineId, data);
      return data;
    }
  }

  const existing = inflight.get(lineId);
  if (existing) return existing;

  const line = DIALOGUE_LINES[lineId];
  if (!audioAi) {
    const err = new Error('GEMINI_API_KEY_MISSING');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }

  const task = (async () => {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: line.text,
            annotations: [
              {
                type: 'speech_metadata',
                style: line.style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'bn-BD',
              voice: line.voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('NO_AUDIO_DATA_RETURNED');
      }
      const wavBuffer = Buffer.from(audio.data, 'base64');
      memoryCache.set(lineId, wavBuffer);
      try {
        fs.writeFileSync(diskPath, wavBuffer);
      } catch {
        // Non-fatal if cache dir is read-only
      }
      return wavBuffer;
    } finally {
      inflight.delete(lineId);
    }
  })();

  inflight.set(lineId, task);
  return task;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/tts/:lineId', async (req, res) => {
    const lineId = String(req.params.lineId || '').trim();
    if (!isSafeLineId(lineId)) {
      res.status(400).json({ error: 'Invalid dialogue line id' });
      return;
    }

    try {
      const wavBuffer = await getOrCreateTtsWav(lineId);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(wavBuffer);
    } catch (err) {
      const status = (err as { status?: number })?.status || 502;
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      res.status(status).json({ error: message, lineId });
    }
  });

  app.post('/api/tts', async (req, res) => {
    const lineId = String(req.body?.lineId || '').trim();
    if (!isSafeLineId(lineId)) {
      res.status(400).json({ error: 'Invalid dialogue line id' });
      return;
    }

    try {
      const wavBuffer = await getOrCreateTtsWav(lineId);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(wavBuffer);
    } catch (err) {
      const status = (err as { status?: number })?.status || 502;
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      res.status(status).json({ error: message, lineId });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ttsConfigured: Boolean(audioAi), cachedLines: memoryCache.size });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Loadshedding server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
