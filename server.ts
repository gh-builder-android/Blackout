import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { DIALOGUE_LINES } from './src/game/dialogue.ts';
import type { SpeakerId } from './src/game/dialogue.ts';
import { resolveLine } from './src/game/voiceLine.ts';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const TTS_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';

// Dedicated v1beta client for Gemini 3.8 expressive TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VOICE_MAP: Record<SpeakerId, string> = {
  brother: 'Iapetus',
  sister: 'Leda',
  shopkeeper: 'Charon',
  grandma: 'Gacrux',
  rickshaw: 'Fenrir',
  guard: 'Orus',
};

const CHARACTER_DIRECTION: Record<SpeakerId, string> = {
  brother:
    'Young Bangladeshi man in his early 20s speaking authentic, natural colloquial Dhaka Bengali like a real film actor, never robotic or newsreader-like. Genuine human warmth, subtle natural breath pauses, protective and heartfelt.',
  sister:
    'Young Bangladeshi little girl around 7 to 8 years old speaking authentic Dhaka Bengali. Scared, innocent, soft, slightly breathless with real human emotion like a child calling for her brother in the dark.',
  shopkeeper:
    'Warm middle-aged Bangladeshi tea-stall uncle (cha-mama) speaking natural, colloquial Dhaka Bengali. Affectionate, comforting, authentic street warmth with natural cadence.',
  grandma:
    'Elderly loving Bangladeshi grandmother (dadi) speaking gentle, unhurried, deeply affectionate natural Bengali with soft human warmth and natural pauses.',
  rickshaw:
    'Friendly Bangladeshi rickshaw puller speaking natural everyday Dhaka Bengali, helpful and genuinely concerned with an organic conversational tone.',
  guard:
    'Steady, experienced Bangladeshi night guard speaking calm, grounded, slightly low-pitched natural Bengali, cautious and protective.',
};

interface CachedAudio {
  data: Buffer;
  mimeType: string;
}

const MAX_CACHE_ENTRIES = 160;
const ttsCache = new Map<string, CachedAudio>();
const inflightTts = new Map<string, Promise<CachedAudio | null>>();

function getCachedAudio(key: string): CachedAudio | undefined {
  const hit = ttsCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU order
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, value: CachedAudio): void {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) ttsCache.delete(oldestKey);
  }
}

async function synthesizeLine(lineId: string, levelId: number): Promise<{ audio?: CachedAudio; status?: number; error?: string }> {
  const resolved = resolveLine(lineId, levelId);
  if (!resolved) {
    return { status: 400, error: 'Invalid dialogue line' };
  }

  const cacheKey = `${levelId}:${lineId}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) return { audio: cached };

  if (!process.env.GEMINI_API_KEY) {
    return { status: 503, error: 'Voice service is not configured' };
  }

  const existing = inflightTts.get(cacheKey);
  if (existing) {
    const awaited = await existing;
    return awaited ? { audio: awaited } : { status: 502, error: 'Voice generation failed' };
  }

  const actingStyle = `${CHARACTER_DIRECTION[resolved.speaker]} Current emotion: ${resolved.emotion}. Speak ONLY the Bengali dialogue naturally as a real human.`;
  const voiceName = VOICE_MAP[resolved.speaker];

  const task = (async (): Promise<CachedAudio | null> => {
    const interaction = await audioAi.interactions.create({
      model: TTS_MODEL,
      input: [
        {
          type: 'text',
          text: resolved.text,
          annotations: [
            {
              type: 'speech_metadata',
              style: actingStyle,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'bn-BD',
            voice: voiceName,
          },
        ],
      },
      store: false,
    });

    const out = interaction.output_audio;
    if (!out?.data) return null;

    const audio: CachedAudio = {
      data: Buffer.from(out.data, 'base64'),
      mimeType: out.mime_type || 'audio/wav',
    };
    setCachedAudio(cacheKey, audio);
    return audio;
  })();

  inflightTts.set(cacheKey, task);
  try {
    const audio = await task;
    if (!audio) return { status: 502, error: 'Empty audio returned from voice model' };
    return { audio };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(message);
    console.error('[TTS error]', cacheKey, message);
    return {
      status: isQuota ? 429 : 502,
      error: isQuota ? 'Voice quota temporarily reached' : 'Voice synthesis failed',
    };
  } finally {
    inflightTts.delete(cacheKey);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4kb' }));

  app.post('/api/tts', async (req, res) => {
    const lineId = typeof req.body?.lineId === 'string' ? req.body.lineId.trim() : '';
    const rawLevel = Number(req.body?.levelId);
    const levelId = Number.isInteger(rawLevel) && rawLevel >= 1 && rawLevel <= 10 ? rawLevel : 1;

    if (!lineId || !Object.prototype.hasOwnProperty.call(DIALOGUE_LINES, lineId)) {
      res.status(400).json({ error: 'Unknown lineId' });
      return;
    }

    const result = await synthesizeLine(lineId, levelId);
    if (!result.audio) {
      res.status(result.status ?? 502).json({ error: result.error ?? 'Voice unavailable' });
      return;
    }

    res.setHeader('Content-Type', result.audio.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(result.audio.data);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 injects @vite/client even with hmr:false/ws:false and unconditionally calls
    // transport.connect(), causing "WebSocket closed without opened." behind Cloud Run proxies.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
