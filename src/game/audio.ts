import { DIALOGUE_LINES, DialogueLine, SISTER_CALL_IDS } from './dialogue';
import { resolveLine } from './voiceLine';
import { StaticVoiceCache } from './ttsClient';

export interface SubtitlePayload {
  lineId: string;
  speaker: DialogueLine['speaker'];
  speakerLabel: string;
  text: string;
  hint?: string;
  durationMs: number;
}

interface QueuedVoice {
  kind: 'normal' | 'spatial';
  lineId: string;
  onSubtitle: (sub: SubtitlePayload) => void;
  hint?: string;
  sisterPos?: { x: number; y: number; z: number };
  distance?: number;
  maxHearDistance?: number;
  priority: 'high' | 'normal' | 'low';
}

export class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private cricketBedGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private ttsCache = new StaticVoiceCache();
  private muted = false;
  private levelId = 1;
  private soundEnabled = true;
  private soundVolume = 0.85;
  private voiceEnabled = true;
  private unlocked = false;
  private rainGain: GainNode | null = null;
  private rainActive = false;
  private dayMode = false;

  // Strict single-channel sequential voiceover queue so lines NEVER overlap
  private voiceQueue: QueuedVoice[] = [];
  private activeSource: AudioBufferSourceNode | null = null;
  private activeSisterPanner: PannerNode | null = null;
  private isSpeaking = false;
  private queueTimer: number | null = null;
  private speechGeneration = 0;
  private lastSpeechEndedAt = 0;
  private lastLinePlayedAt = new Map<string, number>();

  private cricketTimer: number | null = null;
  private distantCricketTimer: number | null = null;
  private dogTimer: number | null = null;
  private distantBellTimer: number | null = null;
  private distantAlleyHumTimer: number | null = null;
  private paused = false;
  private lastRickshawBellAt = 0;
  private windNodes: AudioNode[] = [];
  private bedOscNodes: OscillatorNode[] = [];

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.getEffectiveMasterGain();
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.68;
      this.ambienceGain.connect(this.masterGain);

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = this.dayMode ? 0.18 : 0.42;
      this.windGain.connect(this.ambienceGain);

      this.cricketBedGain = this.ctx.createGain();
      this.cricketBedGain.gain.value = this.dayMode ? 0.0 : 0.3;
      this.cricketBedGain.connect(this.ambienceGain);

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      this.rainGain.connect(this.ambienceGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this.voiceEnabled ? 1.08 : 0;
      this.voiceGain.connect(this.masterGain);

      const sr = this.ctx.sampleRate;
      const white = this.ctx.createBuffer(1, Math.floor(sr * 1.0), sr);
      const wData = white.getChannelData(0);
      for (let i = 0; i < wData.length; i++) {
        wData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = white;

      const brown = this.ctx.createBuffer(1, Math.floor(sr * 2.0), sr);
      const bData = brown.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bData.length; i++) {
        const w = Math.random() * 2 - 1;
        bData[i] = (lastOut + 0.03 * w) / 1.03;
        lastOut = bData[i];
        bData[i] *= 2.8;
      }
      this.brownNoiseBuffer = brown;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.unlocked && this.ctx) {
      this.unlocked = true;
      this.startLayeredWindAndBed();
      this.startAmbienceLoops();
      this.preload();
    }
  }

  setLevel(levelId: number): void {
    this.levelId = levelId;
    this.lastLinePlayedAt.clear();
    this.lastSpeechEndedAt = 0;
    this.preload();
  }

  private preload(): void {
    if (!this.ctx || !this.voiceEnabled || !this.soundEnabled || this.muted) return;
    const ids = [SISTER_CALL_IDS[0], `lvl_${this.levelId}_intro`];
    const entries = ids.flatMap((id) => {
      const r = resolveLine(id, this.levelId);
      return r ? [{ id: r.id, file: r.file }] : [];
    });
    this.ttsCache.preloadLines(entries, this.levelId, this.ctx);
  }

  private updateAmbienceDucking(): void {
    if (!this.ambienceGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.paused) {
      this.ambienceGain.gain.setTargetAtTime(0.14, now, 0.12);
    } else if (this.isSpeaking) {
      this.ambienceGain.gain.setTargetAtTime(0.22, now, 0.16);
    } else {
      this.ambienceGain.gain.setTargetAtTime(this.dayMode ? 0.56 : 0.68, now, 0.48);
    }
  }

  private startLayeredWindAndBed(): void {
    if (!this.ctx || !this.brownNoiseBuffer || !this.windGain || !this.cricketBedGain) return;

    const breezeSrc = this.ctx.createBufferSource();
    breezeSrc.buffer = this.brownNoiseBuffer;
    breezeSrc.loop = true;

    const breezeFilter = this.ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 260;
    breezeFilter.Q.value = 0.7;

    const breezeLfo = this.ctx.createOscillator();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.value = 0.085;
    const breezeLfoDepth = this.ctx.createGain();
    breezeLfoDepth.gain.value = 140;
    breezeLfo.connect(breezeLfoDepth);
    breezeLfoDepth.connect(breezeFilter.frequency);

    const breezeAmpLfo = this.ctx.createOscillator();
    breezeAmpLfo.type = 'sine';
    breezeAmpLfo.frequency.value = 0.055;
    const breezeAmpDepth = this.ctx.createGain();
    breezeAmpDepth.gain.value = 0.16;
    const breezeGainMod = this.ctx.createGain();
    breezeGainMod.gain.value = 0.34;
    breezeAmpLfo.connect(breezeAmpDepth);
    breezeAmpDepth.connect(breezeGainMod.gain);

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGainMod);
    breezeGainMod.connect(this.windGain);
    breezeSrc.start();
    breezeLfo.start();
    breezeAmpLfo.start();

    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.brownNoiseBuffer;
    airSrc.loop = true;
    const airFilter = this.ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 820;
    airFilter.Q.value = 1.4;
    const airGain = this.ctx.createGain();
    airGain.gain.value = 0.07;
    const airLfo = this.ctx.createOscillator();
    airLfo.type = 'sine';
    airLfo.frequency.value = 0.11;
    const airLfoDepth = this.ctx.createGain();
    airLfoDepth.gain.value = 0.045;
    airLfo.connect(airLfoDepth);
    airLfoDepth.connect(airGain.gain);

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(this.windGain);
    airSrc.start();
    airLfo.start();

    const bedFrequencies = [3720, 4180];
    bedFrequencies.forEach((f, idx) => {
      if (!this.ctx || !this.cricketBedGain) return;
      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = f;

      const mod = this.ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = 13.5 + idx * 3.1;
      const modGain = this.ctx.createGain();
      modGain.gain.value = 0.008;

      const bedGain = this.ctx.createGain();
      bedGain.gain.value = 0.011;
      mod.connect(modGain);
      modGain.connect(bedGain.gain);

      const slowSwell = this.ctx.createOscillator();
      slowSwell.type = 'sine';
      slowSwell.frequency.value = 0.07 + idx * 0.025;
      const swellDepth = this.ctx.createGain();
      swellDepth.gain.value = 0.006;
      slowSwell.connect(swellDepth);
      swellDepth.connect(bedGain.gain);

      const pan = this.ctx.createStereoPanner();
      pan.pan.value = idx === 0 ? -0.55 : 0.55;

      carrier.connect(bedGain);
      bedGain.connect(pan);
      pan.connect(this.cricketBedGain);
      carrier.start();
      mod.start();
      slowSwell.start();
      this.bedOscNodes.push(carrier, mod, slowSwell);
    });

    // Continuous gentle rain bed (fades in smoothly on rainy levels)
    if (this.noiseBuffer && this.rainGain) {
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.45;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      rainSrc.start();
      this.windNodes.push(rainSrc);
      if (this.rainActive) {
        this.rainGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.5);
      }
    }

    this.windNodes.push(breezeSrc, breezeLfo, breezeAmpLfo, airSrc, airLfo);
  }

  private getEffectiveMasterGain(): number {
    if (this.muted || !this.soundEnabled) return 0;
    return Math.max(0, Math.min(1, this.soundVolume));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopAllVoices();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveMasterGain(), this.ctx.currentTime, 0.05);
    }
  }

  applySettings(soundEnabled: boolean, soundVolume: number, voiceEnabled: boolean): void {
    this.soundEnabled = soundEnabled;
    this.soundVolume = Math.max(0, Math.min(1, soundVolume));
    this.voiceEnabled = voiceEnabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveMasterGain(), this.ctx.currentTime, 0.05);
    }
    if (this.voiceGain && this.ctx) {
      this.voiceGain.gain.setTargetAtTime(voiceEnabled ? 1.15 : 0, this.ctx.currentTime, 0.05);
    }
    if ((!voiceEnabled || !soundEnabled) && this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
  }

  setRainActive(active: boolean): void {
    this.rainActive = this.dayMode ? false : active;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(this.rainActive ? 0.34 : 0.0, this.ctx.currentTime, this.rainActive ? 0.7 : 0.12);
    }
  }

  setDaytimeMode(isDay: boolean): void {
    const changed = this.dayMode !== isDay;
    this.dayMode = isDay;
    if (isDay) {
      this.rainActive = false;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.cricketBedGain) {
        this.cricketBedGain.gain.setTargetAtTime(isDay ? 0.0 : 0.3, now, isDay ? 0.08 : 0.45);
      }
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(isDay ? 0.18 : 0.42, now, 0.25);
      }
      if (this.rainGain && isDay) {
        this.rainGain.gain.setTargetAtTime(0.0, now, 0.08);
      }
    }
    if (this.unlocked && changed) {
      this.startAmbienceLoops();
    }
    this.updateAmbienceDucking();
  }

  playThunder(): void {
    if (!this.ctx || !this.masterGain || !this.brownNoiseBuffer || this.muted || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(52, now + 2.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 3.2);
  }

  playDogBarkClose(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.24;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(135, t + 0.15);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.19);
    }
  }

  playPowerEvent(isOn: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOn ? 110 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 440 : 62, now + 0.52);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  playCandleStrike(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, now);
    hp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.3);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.updateAmbienceDucking();
  }

  stopAllVoices(): void {
    this.speechGeneration++;
    this.voiceQueue = [];
    if (this.queueTimer !== null) {
      window.clearTimeout(this.queueTimer);
      this.queueTimer = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    this.activeSisterPanner = null;
    this.isSpeaking = false;
    this.updateAmbienceDucking();
  }

  private clearAmbienceTimers(): void {
    if (this.cricketTimer !== null) {
      window.clearTimeout(this.cricketTimer);
      this.cricketTimer = null;
    }
    if (this.distantCricketTimer !== null) {
      window.clearTimeout(this.distantCricketTimer);
      this.distantCricketTimer = null;
    }
    if (this.dogTimer !== null) {
      window.clearTimeout(this.dogTimer);
      this.dogTimer = null;
    }
    if (this.distantBellTimer !== null) {
      window.clearTimeout(this.distantBellTimer);
      this.distantBellTimer = null;
    }
    if (this.distantAlleyHumTimer !== null) {
      window.clearTimeout(this.distantAlleyHumTimer);
      this.distantAlleyHumTimer = null;
    }
  }

  private startAmbienceLoops(): void {
    this.clearAmbienceTimers();

    const scheduleBell = () => {
      if (!this.ctx || !this.ambienceGain) return;
      if (!this.paused && this.ctx.state === 'running') {
        this.playRickshawBell(this.dayMode ? 0.16 : 0.12, (Math.random() - 0.5) * 1.6);
      }
      this.distantBellTimer = window.setTimeout(scheduleBell, this.dayMode ? 18000 + Math.random() * 18000 : 22000 + Math.random() * 22000);
    };
    this.distantBellTimer = window.setTimeout(scheduleBell, this.dayMode ? 9000 : 14000);

    if (this.dayMode) {
      // Strictly sunny daytime ambience: gentle morning birds only (zero crickets/dogs/night birds)
      const scheduleMorningBird = () => {
        if (!this.ctx || !this.ambienceGain || !this.dayMode) return;
        if (!this.paused && this.ctx.state === 'running') {
          this.playMorningBirdChirp();
        }
        this.distantAlleyHumTimer = window.setTimeout(scheduleMorningBird, 4200 + Math.random() * 5200);
      };
      this.distantAlleyHumTimer = window.setTimeout(scheduleMorningBird, 1200);
      return;
    }

    // Strictly nighttime ambience: crickets, distant dogs, distant night birds
    const scheduleCricket = () => {
      if (!this.ctx || !this.ambienceGain || this.dayMode) return;
      if (!this.paused && this.ctx.state === 'running') {
        this.playCricketBurst((Math.random() - 0.5) * 1.5, 3850 + Math.random() * 680, 0.024);
      }
      this.cricketTimer = window.setTimeout(scheduleCricket, 1100 + Math.random() * 1900);
    };
    scheduleCricket();

    const scheduleDistantCricket = () => {
      if (!this.ctx || !this.ambienceGain || this.dayMode) return;
      if (!this.paused && this.ctx.state === 'running') {
        this.playCricketBurst((Math.random() - 0.5) * 1.8, 4420 + Math.random() * 520, 0.011);
      }
      this.distantCricketTimer = window.setTimeout(scheduleDistantCricket, 700 + Math.random() * 1300);
    };
    this.distantCricketTimer = window.setTimeout(scheduleDistantCricket, 600);

    const scheduleDog = () => {
      if (!this.ctx || !this.ambienceGain || this.dayMode) return;
      if (!this.paused && this.ctx.state === 'running') {
        this.playDistantDogBark();
      }
      this.dogTimer = window.setTimeout(scheduleDog, 12000 + Math.random() * 16000);
    };
    this.dogTimer = window.setTimeout(scheduleDog, 8000);

    const scheduleNightBird = () => {
      if (!this.ctx || !this.ambienceGain || this.dayMode) return;
      if (!this.paused && this.ctx.state === 'running') {
        this.playDistantNightBird();
      }
      this.distantAlleyHumTimer = window.setTimeout(scheduleNightBird, 24000 + Math.random() * 22000);
    };
    this.distantAlleyHumTimer = window.setTimeout(scheduleNightBird, 7000);
  }

  private playMorningBirdChirp(): void {
    if (!this.ctx || !this.ambienceGain || !this.dayMode) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.5;
    pan.connect(this.ambienceGain);

    const notes = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.17 + Math.random() * 0.08);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const base = 1850 + Math.random() * 650;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.32, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, t + 0.13);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.032, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(g);
      g.connect(pan);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  private playCricketBurst(panValue: number, freq: number, volume: number): void {
    if (!this.ctx || !this.ambienceGain || this.dayMode) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, panValue));
    pan.connect(this.ambienceGain);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    const chirps = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < chirps; i++) {
      const t = now + i * (0.082 + Math.random() * 0.015);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * (0.75 + Math.random() * 0.5), t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
    }

    osc.connect(gain);
    gain.connect(pan);
    osc.start(now);
    osc.stop(now + chirps * 0.1 + 0.06);
  }

  private playDistantNightBird(): void {
    if (!this.ctx || !this.ambienceGain || this.dayMode) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() < 0.5 ? -0.75 : 0.75;
    pan.connect(this.ambienceGain);

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.85;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480 - i * 40, t);
      osc.frequency.exponentialRampToValueAtTime(340 - i * 35, t + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(pan);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }

  private playDistantDogBark(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.dayMode) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.45);
    pan.connect(this.ambienceGain);

    const barks = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < barks; i++) {
      const t = now + i * (0.38 + Math.random() * 0.16);
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(295 + Math.random() * 40, t);
      osc.frequency.exponentialRampToValueAtTime(155, t + 0.19);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(460, t);
      filter.Q.value = 1.5;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.062, t + 0.032);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(pan);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  playRickshawBell(volume = 0.26, panValue = 0, throttleMs = 0): void {
    if (!this.ctx || !this.ambienceGain) return;
    if (throttleMs > 0) {
      const nowMs = Date.now();
      if (nowMs - this.lastRickshawBellAt < throttleMs) return;
      this.lastRickshawBellAt = nowMs;
    }

    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, panValue));
    pan.connect(this.ambienceGain);

    for (let ring = 0; ring < 2; ring++) {
      const t = now + ring * 0.14;
      const freqs = [1560, 2345, 3120];
      freqs.forEach((f, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        const peak = (volume * 0.22) / (idx + 1);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(g);
        g.connect(pan);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    }
  }

  playFootstep(damp = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.paused) return;
    const now = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(84 + Math.random() * 16, now);
    thud.frequency.exponentialRampToValueAtTime(40, now + 0.08);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.075, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.1);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = damp ? 1520 : 680 + Math.random() * 180;
    filter.Q.value = damp ? 1.2 : 0.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(damp ? 0.048 : 0.04, now + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.11);
  }

  playTorchClick(on: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 920 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 1480 : 340, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playChime(kind: 'charge' | 'pickup' | 'victory' | 'fail'): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'victory'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'charge'
          ? [440, 587.33, 659.25]
          : kind === 'pickup'
            ? [523.25, 783.99]
            : [261.63, 220, 174.61];

    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * (kind === 'victory' ? 0.14 : 0.1);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'victory' ? 0.9 : 0.42));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  updateListener(x: number, y: number, z: number, forwardX: number, forwardZ: number): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(x, now, 0.05);
      l.positionY.setTargetAtTime(y, now, 0.05);
      l.positionZ.setTargetAtTime(z, now, 0.05);
      l.forwardX.setTargetAtTime(forwardX, now, 0.05);
      l.forwardY.setTargetAtTime(0, now, 0.05);
      l.forwardZ.setTargetAtTime(forwardZ, now, 0.05);
      l.upX.setValueAtTime(0, now);
      l.upY.setValueAtTime(1, now);
      l.upZ.setValueAtTime(0, now);
    } else if (typeof l.setPosition === 'function') {
      l.setPosition(x, y, z);
      l.setOrientation(forwardX, 0, forwardZ, 0, 1, 0);
    }
  }

  updateSisterPosition(x: number, y: number, z: number): void {
    if (!this.ctx || !this.activeSisterPanner) return;
    const now = this.ctx.currentTime;
    if (this.activeSisterPanner.positionX) {
      this.activeSisterPanner.positionX.setTargetAtTime(x, now, 0.05);
      this.activeSisterPanner.positionY.setTargetAtTime(y, now, 0.05);
      this.activeSisterPanner.positionZ.setTargetAtTime(z, now, 0.05);
    }
  }

  playDialogue(
    lineId: string,
    onSubtitle: (sub: SubtitlePayload) => void,
    options?: { hint?: string; interrupt?: boolean; priority?: 'high' | 'normal' | 'low'; cooldownMs?: number }
  ): void {
    if (!DIALOGUE_LINES[lineId]) return;
    const now = performance.now();
    const cooldown = options?.cooldownMs ?? (options?.interrupt ? 0 : 9000);
    if (cooldown > 0) {
      const prev = this.lastLinePlayedAt.get(lineId) ?? 0;
      if (now - prev < cooldown) return;
    }
    const item: QueuedVoice = {
      kind: 'normal',
      lineId,
      onSubtitle,
      hint: options?.hint,
      priority: options?.priority ?? (options?.interrupt ? 'high' : 'normal'),
    };
    this.enqueue(item, Boolean(options?.interrupt));
  }

  playSpatialSisterCall(
    lineId: string,
    sisterPos: { x: number; y: number; z: number },
    distance: number,
    maxHearDistance: number,
    onSubtitle: (sub: SubtitlePayload) => void
  ): void {
    if (!DIALOGUE_LINES[lineId]) return;
    // Strictly only play Mitu's spatial call when the player is inside actual hearing range
    if (distance > maxHearDistance) return;
    // Never overlap or crowd right after another voice line
    if (this.isSpeaking || this.voiceQueue.length > 0) return;
    if (performance.now() - this.lastSpeechEndedAt < 6500) return;
    const prev = this.lastLinePlayedAt.get(lineId) ?? 0;
    if (performance.now() - prev < 18000) return;

    const distHint =
      distance < 8
        ? 'খুব কাছে!'
        : distance < 17
          ? 'পাশের গলি থেকে'
          : distance < 29
            ? 'দূরের মোড় থেকে'
            : 'অনেক দূর থেকে';

    this.enqueue(
      {
        kind: 'spatial',
        lineId,
        onSubtitle,
        hint: distHint,
        sisterPos,
        distance,
        maxHearDistance,
        priority: 'low',
      },
      false
    );
  }

  private enqueue(item: QueuedVoice, interrupt: boolean): void {
    if (interrupt) {
      this.stopAllVoices();
      this.voiceQueue.push(item);
      void this.drainQueue();
      return;
    }
    // Avoid duplicating the exact same line already queued
    if (this.voiceQueue.some((q) => q.lineId === item.lineId)) return;
    // Cap queue at 2 lines so dialogues never pile up endlessly back-to-back
    if (this.voiceQueue.length >= 2) return;
    this.voiceQueue.push(item);
    if (!this.isSpeaking && this.queueTimer === null) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isSpeaking || this.voiceQueue.length === 0) return;
    const item = this.voiceQueue.shift()!;
    const line = resolveLine(item.lineId, this.levelId);
    if (!line) {
      void this.drainQueue();
      return;
    }

    const gen = this.speechGeneration;
    this.isSpeaking = true;
    this.lastLinePlayedAt.set(line.id, performance.now());
    this.updateAmbienceDucking();

    const fallbackDuration = Math.max(3000, Math.min(7200, line.text.length * 64));
    item.onSubtitle({
      lineId: line.id,
      speaker: line.speaker,
      speakerLabel: line.speakerLabel,
      text: line.text,
      hint: item.hint,
      durationMs: fallbackDuration,
    });

    const finishWithDelay = (waitMs: number) => {
      if (gen !== this.speechGeneration) return;
      this.activeSource = null;
      this.activeSisterPanner = null;
      this.isSpeaking = false;
      this.lastSpeechEndedAt = performance.now();
      this.updateAmbienceDucking();
      if (this.voiceQueue.length > 0) {
        this.queueTimer = window.setTimeout(() => {
          this.queueTimer = null;
          void this.drainQueue();
        }, waitMs);
      }
    };

    if (!this.ctx || !this.voiceGain || this.muted || !this.soundEnabled || !this.voiceEnabled) {
      this.queueTimer = window.setTimeout(() => {
        this.queueTimer = null;
        finishWithDelay(1100);
      }, fallbackDuration);
      return;
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        this.queueTimer = window.setTimeout(() => {
          this.queueTimer = null;
          finishWithDelay(1100);
        }, fallbackDuration);
        return;
      }
    }

    const buf = await this.ttsCache.getAudioBuffer(line.id, line.file, this.levelId, this.ctx);
    if (gen !== this.speechGeneration) return;

    // Only play genuine human-acted voice audio; hold readable subtitle timing before moving to next queued line
    if (!buf || !this.ctx || !this.voiceGain) {
      this.queueTimer = window.setTimeout(() => {
        this.queueTimer = null;
        finishWithDelay(900);
      }, fallbackDuration);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    if (item.kind === 'spatial' && item.sisterPos && item.maxHearDistance !== undefined && item.distance !== undefined) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 4.6;
      panner.rolloffFactor = 1.1;
      panner.maxDistance = item.maxHearDistance;
      if (panner.positionX) {
        panner.positionX.value = item.sisterPos.x;
        panner.positionY.value = item.sisterPos.y;
        panner.positionZ.value = item.sisterPos.z;
      }

      const norm = Math.max(0, Math.min(1, 1 - item.distance / item.maxHearDistance));
      // Distance air absorption: natural clarity up close, softly warm and distant far away
      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = 1650 + norm * 6500;
      airFilter.Q.value = 0.6;

      const proximityGain = this.ctx.createGain();
      proximityGain.gain.value = 0.34 + norm * norm * 0.86;

      // Subtle alley slapback echo so distant calls feel truly inside a narrow night alley
      const echoDelay = this.ctx.createDelay(0.6);
      echoDelay.delayTime.value = 0.23;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1900;
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = (1 - norm * 0.65) * 0.22;

      src.connect(airFilter);
      airFilter.connect(panner);
      panner.connect(proximityGain);
      proximityGain.connect(this.voiceGain);

      panner.connect(echoDelay);
      echoDelay.connect(echoFilter);
      echoFilter.connect(echoGain);
      echoGain.connect(this.voiceGain);

      this.activeSisterPanner = panner;
    } else {
      const warmFilter = this.ctx.createBiquadFilter();
      warmFilter.type = 'lowshelf';
      warmFilter.frequency.value = 210;
      warmFilter.gain.value = 2.0;

      const g = this.ctx.createGain();
      g.gain.value = 1.05;
      src.connect(warmFilter);
      warmFilter.connect(g);
      g.connect(this.voiceGain);
    }

    this.activeSource = src;
    src.onended = () => finishWithDelay(1200);
    src.start();
  }

  dispose(): void {
    this.stopAllVoices();
    if (this.cricketTimer) window.clearTimeout(this.cricketTimer);
    if (this.distantCricketTimer) window.clearTimeout(this.distantCricketTimer);
    if (this.dogTimer) window.clearTimeout(this.dogTimer);
    if (this.distantBellTimer) window.clearTimeout(this.distantBellTimer);
    if (this.distantAlleyHumTimer) window.clearTimeout(this.distantAlleyHumTimer);
    try {
      this.bedOscNodes.forEach((n) => n.stop());
      this.windNodes.forEach((n) => (n as OscillatorNode | AudioBufferSourceNode).stop?.());
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
