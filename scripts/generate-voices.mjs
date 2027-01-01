// Generates expressive, natural Bangladeshi Bengali MP3 voiceovers once using Gemini 3.8 TTS.
// Existing valid MP3 files in public/voice/ are skipped permanently so the API is never called twice for the same line.
// Usage: GEMINI_API_KEY=... npx tsx scripts/generate-voices.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { DIALOGUE_LINES } from '../src/game/dialogue.ts';
import { resolveLine } from '../src/game/voiceLine.ts';

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) {
  console.log('GEMINI_API_KEY নেই, নতুন ভয়েস বানানো বাদ দেওয়া হলো (আগের MP3 ফাইলগুলো ব্যবহার হবে)।');
  process.exit(0);
}

const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';

// Distinct, consistent natural voices for every character across all 10 levels
const VOICES = {
  brother: 'Iapetus',
  sister: 'Leda',
  shopkeeper: 'Charon',
  grandma: 'Gacrux',
  rickshaw: 'Fenrir',
  guard: 'Orus',
};

const CHARACTER_DIRECTION = {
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

const audioAi = new GoogleGenAI({
  apiKey: KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const jobs = new Map();
for (let level = 1; level <= 10; level++) {
  for (const id of Object.keys(DIALOGUE_LINES)) {
    const intro = id.match(/^lvl_(\d+)_/);
    if (intro && Number(intro[1]) !== level) continue;
    const line = resolveLine(id, level);
    if (line && !jobs.has(line.file)) jobs.set(line.file, line);
  }
}

function isAlreadySaved(filePath) {
  try {
    return existsSync(filePath) && statSync(filePath).size > 1024;
  } catch {
    return false;
  }
}

const pending = [...jobs.entries()].filter(([file]) => !isAlreadySaved(path.join('public/voice', file)));
if (pending.length === 0) {
  console.log('সব ভয়েস MP3 আগেই রিপোতে সেভ করা আছে! কোনো API কল করা হয়নি।');
  process.exit(0);
}

console.log(`মোট ভয়েস: ${jobs.size}টা, আগে সেভ আছে: ${jobs.size - pending.length}টা, নতুন বানাতে হবে: ${pending.length}টা`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let made = 0;
let failed = 0;

for (const [file, line] of pending) {
  const out = path.join('public/voice', file);
  const voiceName = VOICES[line.speaker] || 'Iapetus';
  const actingStyle = `${CHARACTER_DIRECTION[line.speaker] || CHARACTER_DIRECTION.brother} Current emotion: ${line.emotion}. Speak ONLY the Bengali dialogue naturally as a real human.`;

  try {
    const interaction = await audioAi.interactions.create({
      model: MODEL,
      input: [
        {
          type: 'text',
          text: line.text,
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

    const audio = interaction.output_audio;
    if (!audio?.data) {
      console.error(`${file}: অডিও ডেটা আসেনি`);
      if (++failed >= 4) break;
      continue;
    }

    mkdirSync(path.dirname(out), { recursive: true });
    const mime = audio.mime_type || 'audio/wav';
    const isPcm = /l16|pcm/i.test(mime);
    const tmp = `${out}.${isPcm ? 'pcm' : 'wav'}.tmp`;
    writeFileSync(tmp, Buffer.from(audio.data, 'base64'));

    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      ...(isPcm ? ['-f', 's16le', '-ar', '24000', '-ac', '1'] : []),
      '-i',
      tmp,
      '-ar',
      '24000',
      '-ac',
      '1',
      '-b:a',
      '64k',
      out,
    ]);
    rmSync(tmp, { force: true });

    if (!isAlreadySaved(out)) {
      console.error(`${file}: তৈরি হওয়া MP3 ফাইলটি খালি`);
      rmSync(out, { force: true });
      if (++failed >= 4) break;
      continue;
    }

    made++;
    failed = 0;
    console.log(`সেভ হয়েছে: ${file} (${line.speaker} / ${voiceName})`);
    // Gentle spacing to stay comfortably inside rate limits
    await sleep(6500);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      console.log('আজকের API সীমা শেষ। পরের রান-এ বাকি ফাইলগুলো তৈরি হবে (আগেরগুলো রিপোতে সেভ থাকবে)।');
      break;
    }
    console.error(`${file}: ${msg}`);
    if (++failed >= 4) break;
    await sleep(3000);
  }
}

const left = [...jobs.keys()].filter((f) => !isAlreadySaved(path.join('public/voice', f))).length;
console.log(`সম্পন্ন — নতুন তৈরি: ${made}টা, বাকি: ${left}টা`);
