// Standalone GitHub Actions script to generate expressive Bangla voices with Gemini TTS
// and save them into public/voice/gemini/<id>.mp3 (automatically replacing Edge TTS backups line-by-line!).
// Uses @google/genai Interactions API on v1beta with gemini-3.8-flash-tts.

import { GoogleGenAI } from '@google/genai';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Error: GEMINI_API_KEY environment variable is missing.');
  process.exit(1);
}

const TARGET_LINE_ID = (process.env.TARGET_LINE_ID || 'all').trim();
const FORCE_OVERWRITE = process.env.FORCE_OVERWRITE === 'true';

const MODEL = 'gemini-3.8-flash-tts';
const OUT_DIR = path.resolve(process.cwd(), 'public/voice/gemini');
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

// Parse all dialogue entries directly from src/game/dialogue.ts so single source of truth never drifts
function parseDialogueLines() {
  const srcPath = path.resolve(process.cwd(), 'src/game/dialogue.ts');
  const content = fs.readFileSync(srcPath, 'utf8');
  const entries = [];
  const blockRegex = /([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*file:\s*'([^']+)',\s*speaker:\s*'([^']+)',\s*speakerLabel:\s*'([^']+)',\s*text:\s*'([^']+)',\s*emotion:\s*'([^']+)',?\s*\}/g;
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

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const ai = new GoogleGenAI({
  apiKey: API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

async function generateOne(line, useFfmpeg) {
  const baseName = line.file.replace(/\.mp3$/i, '');
  const mp3Path = path.join(OUT_DIR, `${baseName}.mp3`);
  const wavPath = path.join(OUT_DIR, `${baseName}.wav`);

  if (!FORCE_OVERWRITE && (fs.existsSync(mp3Path) || fs.existsSync(wavPath))) {
    console.log(`⏭️  Skip existing: ${line.id}`);
    return false;
  }

  const voiceName = SPEAKER_VOICES[line.speaker] || 'Puck';
  const stylePrompt = `Natural authentic Bangladeshi Bengali speech as ${line.speakerLabel}. Emotion and delivery: ${line.emotion}. Sound warm, human, expressive, cinematic, and emotionally convincing—never robotic.`;

  console.log(`🎙️  Generating [${line.id}] (${line.speakerLabel} / ${voiceName})...`);
  const interaction = await ai.interactions.create({
    model: MODEL,
    input: [
      {
        type: 'text',
        text: line.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: stylePrompt,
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
    throw new Error(`No audio returned for ${line.id}`);
  }

  const wavBuf = Buffer.from(audio.data, 'base64');
  if (useFfmpeg) {
    fs.writeFileSync(wavPath, wavBuf);
    execFileSync('ffmpeg', ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '96k', '-ar', '24000', mp3Path], {
      stdio: 'ignore',
    });
    fs.unlinkSync(wavPath);
    console.log(`✅ Saved ${path.relative(process.cwd(), mp3Path)}`);
  } else {
    fs.writeFileSync(wavPath, wavBuf);
    console.log(`✅ Saved ${path.relative(process.cwd(), wavPath)}`);
  }
  return true;
}

async function main() {
  const allLines = parseDialogueLines();
  if (allLines.length === 0) {
    throw new Error('Could not parse any dialogue lines from src/game/dialogue.ts');
  }

  const selected =
    TARGET_LINE_ID === 'all' ? allLines : allLines.filter((l) => l.id === TARGET_LINE_ID);

  if (selected.length === 0) {
    console.error(`No dialogue line found for line_id="${TARGET_LINE_ID}".`);
    process.exit(1);
  }

  const useFfmpeg = hasFfmpeg();
  console.log(`Found ${selected.length} line(s) to check (ffmpeg: ${useFfmpeg ? 'yes' : 'no'}).`);

  let generated = 0;
  for (const line of selected) {
    try {
      const ok = await generateOne(line, useFfmpeg);
      if (ok) generated++;
      // Gentle pause to respect rate limits
      await new Promise((r) => setTimeout(r, 900));
    } catch (err) {
      console.error(`❌ Failed [${line.id}]:`, err?.message || err);
    }
  }

  console.log(`Done! Generated ${generated} new Gemini voice file(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
