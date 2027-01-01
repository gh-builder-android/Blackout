// Standalone GitHub Actions script to generate ALL expressive Bangla voices
// grouped cleanly by unique voice (1 request per voice — currently 5 requests!).
// Automatically splits each combined WAV into individual public/voice/gemini/<id>.mp3
// clips using ffmpeg silencedetect + smart longest-gap boundary matching.
//
// Supported BATCH_MODE values:
//   - by_voice (default): dynamically 1 request per unique Gemini voice
//                         (currently 5 voices = 5 requests; adding new lines to 1 voice later
//                          sends ONLY 1 request for those new lines while skipping existing MP3s!)
//   - by_speaker:         dynamically 1 request per unique character speaker ID
//   - three_batches:      3 requests (Brother | Female+Child | Male NPCs)
//   - two_batches:        2 requests (Male cast dual-speaker | Female+Child dual-speaker)
//   - single_request:     1 request  (all remaining lines in 1 single Puck voice call)

import { GoogleGenAI } from '@google/genai';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Error: GEMINI_API_KEY environment variable is missing.');
  process.exit(1);
}

const BATCH_MODE = (process.env.BATCH_MODE || 'by_voice').trim();
const MODEL = (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts').trim();
const FORCE_OVERWRITE = process.env.FORCE_OVERWRITE === 'true';

const OUT_DIR = path.resolve(process.cwd(), 'public/voice/gemini');
const RAW_BATCH_DIR = path.join(OUT_DIR, '_batches');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Distinct natural voice casting per character
const SPEAKER_VOICES = {
  brother: 'Puck',
  sister: 'Kore',
  shopkeeper: 'Charon',
  grandma: 'Zephyr',
  rickshaw: 'Fenrir',
  guard: 'Charon',
  mother: 'Zephyr',
  oldman: 'Charon',
};

// Parse all dialogue entries directly from src/game/dialogue.ts (single source of truth)
function parseDialogueLines() {
  const srcPath = path.resolve(process.cwd(), 'src/game/dialogue.ts');
  const content = fs.readFileSync(srcPath, 'utf8');
  const entries = [];
  const blockRegex =
    /([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*file:\s*'([^']+)',\s*speaker:\s*'([^']+)',\s*speakerLabel:\s*'([^']+)',\s*text:\s*'([^']+)',\s*emotion:\s*'([^']+)',?\s*\}/g;
  let m;
  while ((m = blockRegex.exec(content)) !== null) {
    entries.push({
      id: m[2],
      file: m[3],
      speaker: m[4],
      speakerLabel: m[5],
      text: m[6],
      emotion: m[7],
    });
  }
  return entries;
}

function requireFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  } catch {
    throw new Error('ffmpeg is required for batch audio splitting and MP3 encoding.');
  }
}

function getAudioDuration(wavPath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', wavPath],
      { encoding: 'utf8' }
    ).trim();
    const d = parseFloat(out);
    if (Number.isFinite(d) && d > 0) return d;
  } catch {
    // Fallback below: read WAV byte header assuming PCM 24kHz mono 16-bit
  }
  const stat = fs.statSync(wavPath);
  return Math.max(0.1, (stat.size - 44) / (24000 * 2));
}

// Run ffmpeg silencedetect and return non-silent speech regions [{ start, end }]
function detectSpeechRegions(wavPath, totalDur, noiseDb, minSilenceSec) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostats',
      '-i',
      wavPath,
      '-af',
      `silencedetect=noise=${noiseDb}dB:d=${minSilenceSec}`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' }
  );
  const stderr = res.stderr || '';
  const silences = [];
  let curStart = null;

  for (const line of stderr.split(/\r?\n/)) {
    const sm = line.match(/silence_start:\s*([0-9.]+)/);
    if (sm) {
      curStart = parseFloat(sm[1]);
      continue;
    }
    const em = line.match(/silence_end:\s*([0-9.]+)/);
    if (em) {
      const end = parseFloat(em[1]);
      silences.push({ start: curStart ?? 0, end });
      curStart = null;
    }
  }
  if (curStart !== null) {
    silences.push({ start: curStart, end: totalDur });
  }

  // Invert silences into speech regions
  const regions = [];
  let cursor = 0;
  for (const s of silences) {
    if (s.start - cursor > 0.14) {
      regions.push({ start: cursor, end: s.start });
    }
    cursor = Math.max(cursor, s.end);
  }
  if (totalDur - cursor > 0.14) {
    regions.push({ start: cursor, end: totalDur });
  }
  return regions;
}

// Merge regions into exactly `targetCount` segments by picking the longest silence gaps
function collapseToExactCount(regions, targetCount) {
  if (regions.length === targetCount) return regions;
  if (regions.length < targetCount) return null;

  // Build gaps between consecutive regions
  const gaps = [];
  for (let i = 0; i < regions.length - 1; i++) {
    gaps.push({
      afterIdx: i,
      dur: Math.max(0, regions[i + 1].start - regions[i].end),
    });
  }

  // Pick the (targetCount - 1) longest gaps as real line boundaries
  const boundaryIndices = new Set(
    gaps
      .slice()
      .sort((a, b) => b.dur - a.dur)
      .slice(0, targetCount - 1)
      .map((g) => g.afterIdx)
  );

  const merged = [];
  let segStart = regions[0].start;
  for (let i = 0; i < regions.length; i++) {
    if (i === regions.length - 1 || boundaryIndices.has(i)) {
      merged.push({ start: segStart, end: regions[i].end });
      if (i + 1 < regions.length) segStart = regions[i + 1].start;
    }
  }
  return merged;
}

// Build exact 1..5 batch definitions obeying Gemini TTS max 2 speakers per request
function buildBatches(lines, mode) {
  const withVoice = lines.map((l) => ({
    ...l,
    voice: SPEAKER_VOICES[l.speaker] || 'Puck',
  }));

  if (mode === 'single_request') {
    return [
      {
        key: 'all_single',
        label: 'All Lines (1 Request / Puck)',
        singleVoice: 'Puck',
        lines: withVoice,
      },
    ];
  }

  if (mode === 'two_batches') {
    const maleLines = withVoice.filter((l) => ['Puck', 'Charon', 'Fenrir'].includes(l.voice));
    const femaleLines = withVoice.filter((l) => ['Kore', 'Zephyr'].includes(l.voice));
    return [
      {
        key: 'male_cast',
        label: 'Male Cast (Brother=Puck, Others=Charon)',
        speakers: [
          { tag: 'Brother', voice: 'Puck', match: (l) => l.voice === 'Puck' },
          { tag: 'Elder', voice: 'Charon', match: (l) => l.voice !== 'Puck' },
        ],
        lines: maleLines,
      },
      {
        key: 'female_child_cast',
        label: 'Female & Child Cast (Mitu=Kore, Mother/Grandma=Zephyr)',
        speakers: [
          { tag: 'Mitu', voice: 'Kore', match: (l) => l.voice === 'Kore' },
          { tag: 'Mother', voice: 'Zephyr', match: (l) => l.voice !== 'Kore' },
        ],
        lines: femaleLines,
      },
    ];
  }

  if (mode === 'by_voice') {
    // Dynamically discover every unique voice present in dialogue.ts (currently 5 voices = 5 requests).
    // Adding a new voice later automatically creates +1 request; adding new lines to 1 existing voice
    // later sends ONLY 1 request for those new lines while leaving all existing MP3s untouched!
    const uniqueVoices = [...new Set(withVoice.map((l) => l.voice))];
    return uniqueVoices.map((v) => {
      const groupLines = withVoice.filter((l) => l.voice === v);
      const speakerNames = [...new Set(groupLines.map((l) => l.speakerLabel))].join(', ');
      return {
        key: `voice_${v.toLowerCase()}`,
        label: `Voice ${v} (${speakerNames})`,
        singleVoice: v,
        lines: groupLines,
      };
    });
  }

  if (mode === 'by_speaker') {
    // Dynamically create 1 request per unique character speaker ID.
    const uniqueSpeakers = [...new Set(withVoice.map((l) => l.speaker))];
    return uniqueSpeakers.map((sp) => {
      const groupLines = withVoice.filter((l) => l.speaker === sp);
      const v = SPEAKER_VOICES[sp] || 'Puck';
      const label = groupLines[0]?.speakerLabel || sp;
      return {
        key: `speaker_${sp.toLowerCase()}`,
        label: `Speaker ${label} (${sp} / ${v})`,
        singleVoice: v,
        lines: groupLines,
      };
    });
  }

  // Optional compact batch: three_batches (3 requests total)
  return [
    {
      key: 'batch1_brother',
      label: 'Batch 1/3 · Brother (Puck)',
      singleVoice: 'Puck',
      lines: withVoice.filter((l) => l.voice === 'Puck'),
    },
    {
      key: 'batch2_female_child',
      label: 'Batch 2/3 · Mitu (Kore) + Mother & Grandma (Zephyr)',
      speakers: [
        { tag: 'Mitu', voice: 'Kore', match: (l) => l.voice === 'Kore' },
        { tag: 'Mother', voice: 'Zephyr', match: (l) => l.voice !== 'Kore' },
      ],
      lines: withVoice.filter((l) => ['Kore', 'Zephyr'].includes(l.voice)),
    },
    {
      key: 'batch3_male_npcs',
      label: 'Batch 3/3 · Shop/Oldman/Guard (Charon) + Rickshaw (Fenrir)',
      speakers: [
        { tag: 'Shopkeeper', voice: 'Charon', match: (l) => l.voice !== 'Fenrir' },
        { tag: 'Rickshaw', voice: 'Fenrir', match: (l) => l.voice === 'Fenrir' },
      ],
      lines: withVoice.filter((l) => ['Charon', 'Fenrir'].includes(l.voice)),
    },
  ];
}

const ai = new GoogleGenAI({
  apiKey: API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

async function runBatch(batch) {
  const pending = batch.lines.filter((line) => {
    const baseName = line.file.replace(/\.mp3$/i, '');
    const mp3Path = path.join(OUT_DIR, `${baseName}.mp3`);
    const wavPath = path.join(OUT_DIR, `${baseName}.wav`);
    return FORCE_OVERWRITE || (!fs.existsSync(mp3Path) && !fs.existsSync(wavPath));
  });

  if (pending.length === 0) {
    console.log(`⏭️  Skip ${batch.label} — all ${batch.lines.length} file(s) already exist.`);
    return { generated: 0, skipped: batch.lines.length, rawSaved: false };
  }

  console.log(`\n🎙️  Requesting ${batch.label} (${pending.length} line(s), model=${MODEL})...`);

  const useDual =
    Array.isArray(batch.speakers) &&
    batch.speakers.length === 2 &&
    MODEL === 'gemini-3.8-flash-tts' &&
    pending.some((l) => batch.speakers[0].match(l)) &&
    pending.some((l) => batch.speakers[1].match(l));

  const inputs = pending.map((line, idx) => {
    const pauseNote =
      idx < pending.length - 1
        ? 'After completing this sentence, stop completely and remain totally silent for 2.2 seconds before starting the next line.'
        : 'Finish cleanly.';
    const style = `Natural authentic Bangladeshi Bengali speech as ${line.speakerLabel}. Emotion and delivery: ${line.emotion}. Sound warm, human, expressive, and cinematic. Read ONLY the Bengali text—never add numbers, labels, or extra words. ${pauseNote}`;

    if (useDual) {
      const sp = batch.speakers[0].match(line) ? batch.speakers[0] : batch.speakers[1];
      return {
        type: 'text',
        text: line.text,
        annotations: [{ type: 'speech_metadata', speaker: sp.tag, style }],
      };
    }
    return {
      type: 'text',
      text: line.text,
      annotations: [{ type: 'speech_metadata', style }],
    };
  });

  const singleVoice = batch.singleVoice || batch.speakers?.[0]?.voice || 'Puck';
  const generation_config = useDual
    ? {
        speech_config: {
          speakers: [
            { speaker: batch.speakers[0].tag, voice: batch.speakers[0].voice },
            { speaker: batch.speakers[1].tag, voice: batch.speakers[1].voice },
          ],
        },
      }
    : {
        speech_config: [{ language: 'bn-BD', voice: singleVoice }],
      };

  const interaction = await ai.interactions.create({
    model: MODEL,
    input: inputs,
    response_format: { type: 'audio' },
    generation_config,
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error(`No audio data returned for ${batch.key}`);
  }

  fs.mkdirSync(RAW_BATCH_DIR, { recursive: true });
  const batchWavPath = path.join(RAW_BATCH_DIR, `${batch.key}.wav`);
  fs.writeFileSync(batchWavPath, Buffer.from(audio.data, 'base64'));
  const totalDur = getAudioDuration(batchWavPath);
  console.log(`🎧 Received ${batchWavPath} (${totalDur.toFixed(2)}s for ${pending.length} line(s)).`);

  // If only 1 pending line, no splitting needed!
  if (pending.length === 1) {
    const baseName = pending[0].file.replace(/\.mp3$/i, '');
    const outMp3 = path.join(OUT_DIR, `${baseName}.mp3`);
    execFileSync(
      'ffmpeg',
      ['-y', '-i', batchWavPath, '-codec:a', 'libmp3lame', '-b:a', '96k', '-ar', '24000', outMp3],
      { stdio: 'ignore' }
    );
    fs.unlinkSync(batchWavPath);
    console.log(`✅ Saved ${pending[0].id}.mp3 (${totalDur.toFixed(2)}s)`);
    return { generated: 1, skipped: batch.lines.length - 1, rawSaved: false };
  }

  // Try progressive silence thresholds until we detect >= pending.length speech regions
  const attempts = [
    { noiseDb: -35, minSil: 0.6 },
    { noiseDb: -34, minSil: 0.45 },
    { noiseDb: -30, minSil: 0.34 },
    { noiseDb: -26, minSil: 0.26 },
    { noiseDb: -22, minSil: 0.2 },
  ];

  let matched = null;
  let lastCount = 0;
  for (const cfg of attempts) {
    const regions = detectSpeechRegions(batchWavPath, totalDur, cfg.noiseDb, cfg.minSil);
    lastCount = regions.length;
    console.log(`   silencedetect (${cfg.noiseDb}dB, ${cfg.minSil}s) -> ${regions.length} region(s)`);
    if (regions.length >= pending.length) {
      matched = collapseToExactCount(regions, pending.length);
      if (matched) break;
    }
  }

  if (!matched) {
    console.warn(
      `⚠️  Could not cleanly split ${batch.key}: detected ${lastCount} segment(s) for ${pending.length} line(s).`
    );
    console.warn(`    Raw combined audio kept at ${path.relative(process.cwd(), batchWavPath)} so no quota is wasted.`);
    return { generated: 0, skipped: batch.lines.length - pending.length, rawSaved: true };
  }

  let saved = 0;
  for (let i = 0; i < pending.length; i++) {
    const line = pending[i];
    const seg = matched[i];
    const clipStart = Math.max(0, seg.start - 0.08);
    const clipEnd = Math.min(totalDur, seg.end + 0.14);
    const clipDur = Math.max(0.15, clipEnd - clipStart);

    const baseName = line.file.replace(/\.mp3$/i, '');
    const outMp3 = path.join(OUT_DIR, `${baseName}.mp3`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        batchWavPath,
        '-ss',
        clipStart.toFixed(3),
        '-t',
        clipDur.toFixed(3),
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '96k',
        '-ar',
        '24000',
        outMp3,
      ],
      { stdio: 'ignore' }
    );
    console.log(`✅ Saved ${line.id}.mp3 (${clipDur.toFixed(2)}s)`);
    saved++;
  }

  // Clean up temporary combined WAV once every line succeeded
  fs.unlinkSync(batchWavPath);
  return { generated: saved, skipped: batch.lines.length - pending.length, rawSaved: false };
}

async function main() {
  requireFfmpeg();
  const allLines = parseDialogueLines();
  if (allLines.length === 0) {
    throw new Error('Could not parse any dialogue lines from src/game/dialogue.ts');
  }

  const batches = buildBatches(allLines, BATCH_MODE).filter((b) => b.lines.length > 0);
  console.log(
    `Mode: ${BATCH_MODE} | Model: ${MODEL} | Total lines: ${allLines.length} | Batches: ${batches.length}`
  );

  let totalGenerated = 0;
  let totalSkipped = 0;
  let anyRawSaved = false;

  for (const batch of batches) {
    try {
      const res = await runBatch(batch);
      totalGenerated += res.generated;
      totalSkipped += res.skipped;
      if (res.rawSaved) anyRawSaved = true;
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      const msg = String(err?.message || err);
      console.error(`❌ Failed [${batch.key}]: ${msg}`);
      if (msg.includes('429') || /rate limit/i.test(msg)) {
        console.error('⏹️  Stopping early to respect daily rate limit.');
        break;
      }
    }
  }

  // Clean up _batches folder if empty
  try {
    if (fs.existsSync(RAW_BATCH_DIR) && fs.readdirSync(RAW_BATCH_DIR).length === 0) {
      fs.rmdirSync(RAW_BATCH_DIR);
    }
  } catch {
    // ignore
  }

  console.log(
    `\nSummary: generated ${totalGenerated} clip(s), skipped ${totalSkipped} existing clip(s)${
      anyRawSaved ? ' (1+ raw batch kept in public/voice/gemini/_batches/)' : ''
    }.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
