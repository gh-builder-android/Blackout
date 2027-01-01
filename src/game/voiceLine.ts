import { DIALOGUE_LINES } from './dialogue.ts';
import type { DialogueLine } from './dialogue.ts';
import { fillNames } from './names.ts';

// নাম আছে এমন সংলাপের MP3 লেভেল অনুযায়ী আলাদা: public/voice/L3/sis_found.mp3
export function resolveLine(lineId: string, levelId: number): DialogueLine | null {
  const line = DIALOGUE_LINES[lineId];
  if (!line) return null;
  const named = /\{(sis|sisR|bro)\}/.test(line.text);
  return {
    ...line,
    file: named ? `L${levelId}/${line.file}` : line.file,
    text: fillNames(line.text, levelId),
    speakerLabel: fillNames(line.speakerLabel, levelId),
  };
}
