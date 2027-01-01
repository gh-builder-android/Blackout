// Packet-based natural Bangladeshi Bengali voice generator.
// - Reads scripts/voice-packets.json so every packet stays fixed and future missions simply append new packets.
// - Skips any MP3 already saved in public/voice/ so voices are never regenerated unnecessarily.
// - Supports VOICE_PROVIDER=auto|gemini|edge (default: auto).
//   * 'auto' tries Gemini 3.8 TTS first when GEMINI_API_KEY is available, and automatically falls back
//     to free Microsoft Edge Neural bn-BD voices (edge-tts, no API key / no billing required) on 403/429 or missing key.
// Usage: VOICE_PACKET=auto VOICE_PROVIDER=auto npx tsx scripts/generate-voices.mjs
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
    appendFileSync(summaryPath, lines.filter(Boolean).join('\n') + '\n');
  } catch {
    // ignore summary write errors
  }
}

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
const providerRaw = (process.env.VOICE_PROVIDER || 'auto').trim().toLowerCase();
const providerMode = providerRaw === 'gemini' || providerRaw === 'edge' ? providerRaw : 'auto';
const runNumber = process.env.GITHUB_RUN_NUMBER || 'local';
const edgeBin = process.env.EDGE_TTS_BIN || 'edge-tts';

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
const isAllMode = requestedRaw === 'all';
if (isAllMode) {
  const seen = new Set();
  const allEntries = [];
  for (const p of packets) {
    for (const e of p.entries) {
      if (seen.has(e.file)) continue;
      seen.add(e.file);
      allEntries.push(e);
    }
  }
  const allMissing = allEntries.filter((e) => !isAlreadySaved(path.join('public/voice', e.file)));
  target = {
    packet: 'all',
    title: `All packets (1-${packets.length})`,
    entries: allEntries,
    total: allEntries.length,
    saved: allEntries.length - allMissing.length,
    missing: allMissing,
  };
} else if (requestedRaw === 'auto' || requestedRaw === '') {
  target = packetStatus.find((p) => p.missing.length > 0) || null;
} else {
  const num = Number(requestedRaw);
  if (!Number.isInteger(num) || num < 1) {
    console.error(`Invalid VOICE_PACKET value: "${requestedRaw}". Use "all", "auto", or a packet number.`);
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

const KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';

// Distinct voices for Gemini 3.8 TTS
const GEMINI_VOICES = {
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

// Free Microsoft Edge Neural Bangladeshi Bengali (bn-BD) voices — natural human-like tuning (avoid robotic extremes)
const EDGE_VOICES = {
  brother: { voice: 'bn-BD-PradeepNeural', rate: '+0%', pitch: '+0Hz' },
  sister: { voice: 'bn-BD-NabanitaNeural', rate: '+3%', pitch: '+10Hz' },
  shopkeeper: { voice: 'bn-BD-PradeepNeural', rate: '-4%', pitch: '-3Hz' },
  grandma: { voice: 'bn-BD-NabanitaNeural', rate: '-7%', pitch: '-5Hz' },
  rickshaw: { voice: 'bn-BD-PradeepNeural', rate: '+2%', pitch: '-1Hz' },
  guard: { voice: 'bn-BD-PradeepNeural', rate: '-5%', pitch: '-5Hz' },
};

function hasEdgeTts() {
  try {
    execFileSync(edgeBin, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const edgeAvailable = hasEdgeTts();
let useGemini = providerMode !== 'edge' && Boolean(KEY);
let geminiBlockedReason = '';

if (providerMode === 'edge' && !edgeAvailable) {
  console.error(`edge-tts পাওয়া যায়নি (${edgeBin}). pip install edge-tts করুন।`);
  process.exit(1);
}
if (!useGemini && !edgeAvailable) {
  console.log('GEMINI_API_KEY এবং edge-tts কোনোটিই পাওয়া যায়নি। ভয়েস তৈরি বাদ দেওয়া হলো।');
  writeSummary([
    `### Generate Voice — Build #${runNumber}`,
    `- **Note**: Neither working \`GEMINI_API_KEY\` nor \`edge-tts\` is available.`,
  ]);
  process.exit(0);
}

const audioAi = useGemini
  ? new GoogleGenAI({
      apiKey: KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

console.log(
  `Build #${runNumber} → Packet ${target.packet}/${packets.length}: "${target.title}" | আগে সেভ: ${target.saved}/${target.total} | নতুন বানাতে হবে: ${target.missing.length} | mode=${providerMode} (gemini=${useGemini}, edge=${edgeAvailable})`
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REQUEST_GAP_MS = Math.max(1500, Number(process.env.VOICE_GAP_MS) || 21000);
const EDGE_GAP_MS = isAllMode ? 650 : 1200;

async function generateWithGemini(line, out) {
  if (!audioAi) return { ok: false, fatal: true, reason: 'Gemini client unavailable' };
  const voiceName = GEMINI_VOICES[line.speaker] || 'Iapetus';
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
    if (!audio?.data) return { ok: false, fatal: false, reason: 'Empty audio data' };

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
      rmSync(out, { force: true });
      return { ok: false, fatal: false, reason: 'Encoded MP3 empty' };
    }
    return { ok: true, label: `Gemini / ${voiceName}` };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').slice(0, 260);
    const fatal = /403|free tier is not available|billing|API_KEY_INVALID|401|429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    return { ok: false, fatal, reason: msg };
  }
}

function generateWithEdge(line, out) {
  const cfg = EDGE_VOICES[line.speaker] || EDGE_VOICES.brother;
  mkdirSync(path.dirname(out), { recursive: true });
  const rawTmp = `${out}.edge.mp3.tmp`;
  try {
    execFileSync(
      edgeBin,
      [
        '--voice',
        cfg.voice,
        `--rate=${cfg.rate}`,
        `--pitch=${cfg.pitch}`,
        '--text',
        line.text,
        '--write-media',
        rawTmp,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      rawTmp,
      '-ar',
      '24000',
      '-ac',
      '1',
      '-b:a',
      '64k',
      out,
    ]);
    rmSync(rawTmp, { force: true });

    if (!isAlreadySaved(out)) {
      rmSync(out, { force: true });
      return { ok: false, reason: 'edge-tts output MP3 empty' };
    }
    return { ok: true, label: `edge-tts / ${cfg.voice}` };
  } catch (err) {
    rmSync(rawTmp, { force: true });
    const msg = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').slice(0, 260);
    return { ok: false, reason: msg };
  }
}

let madeGemini = 0;
let madeEdge = 0;
let failed = 0;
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

  let saved = false;
  let usedEdge = false;

  if (useGemini) {
    const res = await generateWithGemini(line, out);
    if (res.ok) {
      madeGemini++;
      failed = 0;
      saved = true;
      console.log(`সেভ হয়েছে: ${entry.file} (${line.speaker} / ${res.label})`);
    } else if (res.fatal) {
      geminiBlockedReason = res.reason;
      useGemini = false;
      console.warn(`Gemini TTS বন্ধ করা হলো: ${res.reason}`);
      if (providerMode === 'gemini' || !edgeAvailable) {
        stopReason = res.reason;
        break;
      }
      console.log('→ ফ্রি edge-tts (bn-BD neural) দিয়ে বাকি ভয়েস তৈরি হচ্ছে...');
    } else {
      console.error(`Gemini failed (${entry.file}): ${res.reason}`);
      stopReason = `${entry.file}: ${res.reason}`;
      if (!edgeAvailable) {
        if (++failed >= 4) break;
        await sleep(3000);
        continue;
      }
    }
  }

  if (!saved && edgeAvailable && providerMode !== 'gemini') {
    let lastEdgeReason = '';
    for (let attempt = 1; attempt <= 2 && !saved; attempt++) {
      const res = generateWithEdge(line, out);
      if (res.ok) {
        madeEdge++;
        failed = 0;
        saved = true;
        usedEdge = true;
        console.log(`[${madeGemini + madeEdge}/${target.missing.length}] সেভ হয়েছে: ${entry.file} (${line.speaker} / ${res.label})`);
      } else {
        lastEdgeReason = res.reason;
        if (attempt < 2) {
          await sleep(1800);
        }
      }
    }
    if (!saved) {
      console.error(`edge-tts failed (${entry.file}): ${lastEdgeReason}`);
      stopReason = `${entry.file}: ${lastEdgeReason}`;
      failed++;
      // In 'all' mode, keep trying remaining files unless many fail consecutively
      if (failed >= (isAllMode ? 8 : 4)) break;
    }
  }

  if (saved && i < target.missing.length - 1) {
    await sleep(usedEdge ? EDGE_GAP_MS : REQUEST_GAP_MS);
  }
}

const made = madeGemini + madeEdge;
const leftInPacket = target.entries.filter((e) => !isAlreadySaved(path.join('public/voice', e.file))).length;
const unfinishedPackets = packets.filter((p) =>
  p.entries.some((e) => !isAlreadySaved(path.join('public/voice', e.file)))
).length;

console.log(
  `সম্পন্ন — Packet ${target.packet}: নতুন তৈরি ${made}টা (Gemini: ${madeGemini}, Edge bn-BD: ${madeEdge}), এই প্যাকেটে বাকি ${leftInPacket}টা, মোট বাকি প্যাকেট ${unfinishedPackets}টা`
);

writeSummary([
  `### Generate Voice — Build #${runNumber}`,
  `- **Packet**: \`${target.packet}\` — ${target.title}`,
  `- **Newly saved**: ${made} (Gemini: ${madeGemini}, Free Edge bn-BD: ${madeEdge})`,
  `- **Previously saved (skipped)**: ${target.saved}`,
  `- **Remaining in this packet**: ${leftInPacket}`,
  `- **Unfinished packets overall**: ${unfinishedPackets}/${packets.length}`,
  geminiBlockedReason ? `- **Gemini notice (auto-fallback used)**: ${geminiBlockedReason}` : '',
  stopReason && made === 0 ? `- **Error detail**: ${stopReason}` : '',
]);
