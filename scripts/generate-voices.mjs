// Gemini TTS দিয়ে বাংলা MP3 বানায়। যেগুলো আগে থেকে আছে সেগুলো আবার বানায় না।
// চালানো: GEMINI_API_KEY=... npx tsx scripts/generate-voices.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DIALOGUE_LINES } from '../src/game/dialogue.ts';
import { resolveLine } from '../src/game/voiceLine.ts';

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) {
  console.log('GEMINI_API_KEY নেই, ভয়েস বানানো বাদ দেওয়া হলো।');
  process.exit(0);
}
const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';

// প্রতিটি চরিত্রের কণ্ঠ সব লেভেলে একই থাকে
const VOICES = {
  brother: 'Iapetus',
  sister: 'Leda',
  shopkeeper: 'Charon',
  grandma: 'Gacrux',
  rickshaw: 'Fenrir',
  guard: 'Orus',
};

const jobs = new Map();
for (let level = 1; level <= 10; level++) {
  for (const id of Object.keys(DIALOGUE_LINES)) {
    const intro = id.match(/^lvl_(\d+)_/);
    if (intro && Number(intro[1]) !== level) continue;
    const line = resolveLine(id, level);
    if (!jobs.has(line.file)) jobs.set(line.file, line);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let made = 0;
let failed = 0;

for (const [file, line] of jobs) {
  const out = path.join('public/voice', file);
  if (existsSync(out)) continue;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: line.text, speech_metadata: { style: `বাংলাদেশি বাংলায় স্বাভাবিকভাবে, ${line.emotion}` } }],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES[line.speaker] } } },
        },
      }),
    }
  );

  if (res.status === 429) {
    console.log('আজকের ফ্রি সীমা শেষ। পরের বার বাকিগুলো বানানো হবে।');
    break;
  }
  const json = await res.json().catch(() => ({}));
  const data = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!res.ok || !data) {
    console.error(`${file}: ${res.status} ${json.error?.message ?? 'অডিও আসেনি'}`);
    if (++failed >= 3) break;
    continue;
  }

  mkdirSync(path.dirname(out), { recursive: true });
  const raw = `${out}.tmp`;
  writeFileSync(raw, Buffer.from(data.data, 'base64'));
  const isPcm = /L16|pcm/i.test(data.mimeType || '');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    ...(isPcm ? ['-f', 's16le', '-ar', '24000', '-ac', '1'] : []),
    '-i', raw, '-b:a', '64k', out,
  ]);
  rmSync(raw);
  made++;
  console.log(`তৈরি: ${file}`);
  await sleep(7000);
}

const left = [...jobs.keys()].filter((f) => !existsSync(path.join('public/voice', f))).length;
console.log(`নতুন ${made}টা, বাকি ${left}টা`);
