// Packet-based Gemini 3.8 TTS generator for natural Bangladeshi Bengali voiceovers.
// - Reads scripts/voice-packets.json so every packet stays fixed and future missions simply append new packets.
// - Skips any MP3 already saved in public/voice/ so the API is never called twice for the same voice line.
// - Supports VOICE_PACKET=auto (default: picks the lowest packet with missing files) or VOICE_PACKET=<number>.
// Usage: GEMINI_API_KEY=... VOICE_PACKET=auto npx tsx scripts/generate-voices.mjs
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { resolveLine } from '../src/game/voiceLine.ts';

const manifest = JSON.parse(readFileSync('scripts/voice-packets.json', 'utf8'));
const packets = manifest.packets || [];

function isAlreadySaved(filePath) {
  try {
    return existsSync(filePath) && statSync(filePath).size > 1024;
  } catch {
    return false;
  }
}

function writeSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  try {
    appendFileSync(summaryPath, lines.join('\n') + '\n');
  } catch {
    // ignore summary write errors
  }
}

// Compute status of every packet
const packetStatus = packets.map((p) => {
  const missing = p.entries.filter((e) => !isAlreadySaved(path.join('public/voice', e.file)));
  return {
    ...p,
    total: p.entries.length,
    saved: p.entries.length - missing.length,
    missing,
  };
});

const requestedRaw = (process.env.VOICE_PACKET || 'auto').trim().toLowerCase();
const runNumber = process.env.GITHUB_RUN_NUMBER || 'local';

// Dry-run list mode
if (process.argv.includes('--status')) {
  console.log('=== Voice Packet Status ===');
  for (const p of packetStatus) {
    console.log(
      `Packet ${p.packet}: ${p.saved}/${p.total} saved (${p.missing.length} missing) — ${p.title}`
    );
  }
  process.exit(0);
}

let target = null;
if (requestedRaw === 'auto' || requestedRaw === '') {
  target = packetStatus.find((p) => p.missing.length > 0) || null;
} else {
  const num = Number(requestedRaw);
  if (!Number.isInteger(num) || num < 1) {
    console.error(`Invalid VOICE_PACKET value: "${requestedRaw}". Use "auto" or a packet number.`);
    process.exit(1);
  }
  target = packetStatus.find((p) => p.packet === num) || null;
  if (!target) {
    console.error(`Packet ${num} not found in scripts/voice-packets.json.`);
    process.exit(1);
  }
}

if (!target) {
  console.log('সবগুলো ভয়েস প্যাকেট আগেই সম্পূর্ণ তৈরি ও রিপোতে সেভ করা আছে!');
  writeSummary([
    `### Generate Voice — Run #${runNumber}`,
    'সবগুলো ভয়েস প্যাকেট আগে থেকেই `public/voice/`-এ সেভ করা আছে। কোনো API কল হয়নি।',
  ]);
  process.exit(0);
}

if (target.missing.length === 0) {
  console.log(`প্যাকেট ${target.packet} (${target.title}) আগেই সম্পূর্ণ সেভ করা আছে! কোনো API কল হয়নি।`);
  writeSummary([
    `### Generate Voice — Run #${runNumber}`,
    `- **Packet ${target.packet}** (${target.title}) আগেই সম্পন্ন (${target.saved}/${target.total})।`,
  ]);
  process.exit(0);
}

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) {
  console.log(`GEMINI_API_KEY নেই। Packet ${target.packet} (${target.missing.length} missing) বানানো বাদ দেওয়া হলো।`);
  process.exit(0);
}

const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';

// Distinct, consistent natural voices for every character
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

console.log(
  `Build #${runNumber} → Packet ${target.packet}/${packets.length}: "${target.title}" | আগে সেভ: ${target.saved}/${target.total} | নতুন বানাতে হবে: ${target.missing.length}`
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REQUEST_GAP_MS = Math.max(2000, Number(process.env.VOICE_GAP_MS) || 21000);
const MAX_RATE_RETRIES = 2;

function parseRetryMs(msg) {
  const secMatch = msg.match(/retry(?:\s+in)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const ms = Math.ceil(Number(secMatch[1]) * 1000) + 2000;
    return Math.min(75000, Math.max(15000, ms));
  }
  return 40000;
}

function isDailyQuotaError(msg) {
  return /perday|per[\s_-]*day|daily|rpd|billing|exceeded your current quota/i.test(msg);
}

let made = 0;
let failed = 0;
let hitQuota = false;
let stopReason = '';

for (let i = 0; i < target.missing.length; i++) {
  const entry = target.missing[i];
  const out = path.join('public/voice', entry.file);
  if (isAlreadySaved(out)) continue;

  const line = resolveLine(entry.id, entry.level);
  if (!line) {
    console.error(`সংলাপ পাওয়া যায়নি: ${entry.id} (level ${entry.level})`);
    continue;
  }

  const voiceName = VOICES[line.speaker] || 'Iapetus';
  const actingStyle = `${CHARACTER_DIRECTION[line.speaker] || CHARACTER_DIRECTION.brother} Current emotion: ${line.emotion}. Speak ONLY the Bengali dialogue naturally as a real human.`;

  let savedThis = false;
  let rateRetries = 0;

  while (!savedThis && !hitQuota) {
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
        console.error(`${entry.file}: অডিও ডেটা আসেনি`);
        stopReason = `${entry.file}: empty audio response`;
        failed++;
        break;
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
        console.error(`${entry.file}: তৈরি হওয়া MP3 ফাইলটি খালি`);
        rmSync(out, { force: true });
        stopReason = `${entry.file}: encoded MP3 empty`;
        failed++;
        break;
      }

      made++;
      failed = 0;
      savedThis = true;
      console.log(`সেভ হয়েছে: ${entry.file} (${line.speaker} / ${voiceName})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const shortMsg = msg.replace(/\s+/g, ' ').slice(0, 260);
      const isRateLimit = /429|RESOURCE_EXHAUSTED|quota|rate[\s_-]*limit/i.test(msg);

      if (isRateLimit) {
        if (!isDailyQuotaError(msg) && rateRetries < MAX_RATE_RETRIES) {
          rateRetries++;
          const waitMs = parseRetryMs(msg);
          console.log(
            `⏳ ${entry.file}: অস্থায়ী rate limit (429)। ${Math.round(waitMs / 1000)} সেকেন্ড অপেক্ষা করে আবার চেষ্টা করছি (${rateRetries}/${MAX_RATE_RETRIES})...`
          );
          console.log(`   কারণ: ${shortMsg}`);
          await sleep(waitMs);
          continue;
        }
        hitQuota = true;
        stopReason = isDailyQuotaError(msg)
          ? `Daily API quota reached (${shortMsg})`
          : `Rate limit persisted after ${MAX_RATE_RETRIES} retries (${shortMsg})`;
        console.error(`আজকের API সীমা শেষ বা rate limit কাটেনি: ${shortMsg}`);
        break;
      }

      console.error(`${entry.file}: ${shortMsg}`);
      stopReason = `${entry.file}: ${shortMsg}`;
      failed++;
      await sleep(4000);
      break;
    }
  }

  if (hitQuota || failed >= 4) break;
  if (savedThis && i < target.missing.length - 1) {
    await sleep(REQUEST_GAP_MS);
  }
}

const leftInPacket = target.entries.filter((e) => !isAlreadySaved(path.join('public/voice', e.file))).length;
const unfinishedPackets = packets.filter((p) =>
  p.entries.some((e) => !isAlreadySaved(path.join('public/voice', e.file)))
).length;

console.log(
  `সম্পন্ন — Packet ${target.packet}: নতুন তৈরি ${made}টা, এই প্যাকেটে বাকি ${leftInPacket}টা, মোট বাকি প্যাকেট ${unfinishedPackets}টা`
);

writeSummary([
  `### Generate Voice — Build #${runNumber}`,
  `- **Packet**: \`${target.packet}\` — ${target.title}`,
  `- **Newly saved**: ${made}`,
  `- **Previously saved (skipped)**: ${target.saved}`,
  `- **Remaining in this packet**: ${leftInPacket}`,
  `- **Unfinished packets overall**: ${unfinishedPackets}/${packets.length}`,
  hitQuota
    ? `- **Note**: ${stopReason || 'API quota reached'}; rerun **Generate Voice** later to continue.`
    : stopReason
      ? `- **Error detail**: ${stopReason}`
      : '',
]);
