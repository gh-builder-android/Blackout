import type { SpeakerId } from './dialogue';

// MP3 না থাকলে ফোনের নিজস্ব বাংলা কণ্ঠ (কোনো API key লাগে না)
const STYLE: Record<SpeakerId, { pitch: number; rate: number }> = {
  brother: { pitch: 0.95, rate: 0.98 },
  sister: { pitch: 1.6, rate: 0.9 },
  shopkeeper: { pitch: 0.75, rate: 0.9 },
  grandma: { pitch: 1.05, rate: 0.78 },
  rickshaw: { pitch: 0.85, rate: 1.04 },
  guard: { pitch: 0.65, rate: 0.9 },
};

function banglaVoice(): SpeechSynthesisVoice | undefined {
  return window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith('bn'));
}

export function speakOnDevice(text: string, speaker: SpeakerId, volume: number, onEnd: () => void): boolean {
  const voice = banglaVoice();
  if (!voice) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.volume = volume;
  u.pitch = STYLE[speaker].pitch;
  u.rate = STYLE[speaker].rate;
  let done = false;
  let guard = 0;
  const finish = () => {
    if (done) return;
    done = true;
    window.clearTimeout(guard);
    onEnd();
  };
  u.onend = finish;
  u.onerror = finish;
  guard = window.setTimeout(finish, Math.max(5000, text.length * 180));
  window.speechSynthesis.speak(u);
  return true;
}

export function stopDeviceVoice(): void {
  window.speechSynthesis?.cancel();
}
