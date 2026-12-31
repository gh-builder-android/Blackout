const STORAGE_KEY = 'loadshedding_progress_v1';
const SETTINGS_KEY = 'loadshedding_settings_v1';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  voiceEnabled: boolean;
  quality: GraphicsQuality;
}

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  soundVolume: 0.85,
  voiceEnabled: true,
  quality: 'medium',
};

export interface SavedProgress {
  unlockedLevel: number; // 1..10
  completedLevels: number[];
  bestTimes: Record<number, number>; // levelId -> best seconds
  bestStars: Record<number, number>; // levelId -> 1..3 stars
}

const DEFAULT_PROGRESS: SavedProgress = {
  unlockedLevel: 1,
  completedLevels: [],
  bestTimes: {},
  bestStars: {},
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const quality: GraphicsQuality =
      parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
        ? parsed.quality
        : 'medium';
    const vol = Number(parsed.soundVolume);
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      soundVolume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.85,
      voiceEnabled: typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : true,
      quality,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // non-fatal if storage blocked
  }
}

export function computeStars(
  levelId: number,
  elapsedSeconds: number,
  remainingBattery: number,
  timeLimitSeconds: number | null
): number {
  const targetTime = timeLimitSeconds ? timeLimitSeconds * 0.52 : 110 + levelId * 14;
  const goodTime = timeLimitSeconds ? timeLimitSeconds * 0.78 : 175 + levelId * 18;
  const batt = Math.max(0, remainingBattery);

  if (elapsedSeconds <= targetTime && batt >= 6) return 3;
  if (elapsedSeconds <= goodTime && batt >= 2.5) return 2;
  return 1;
}

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const unlockedLevel = Math.max(1, Math.min(10, Number(parsed.unlockedLevel) || 1));
    const completedLevels = Array.isArray(parsed.completedLevels)
      ? Array.from(new Set(parsed.completedLevels.map((n) => Number(n)).filter((n) => n >= 1 && n <= 10)))
      : [];
    const bestTimes: Record<number, number> = {};
    if (parsed.bestTimes && typeof parsed.bestTimes === 'object') {
      for (const [k, v] of Object.entries(parsed.bestTimes)) {
        const id = Number(k);
        const sec = Number(v);
        if (id >= 1 && id <= 10 && Number.isFinite(sec) && sec > 0) {
          bestTimes[id] = sec;
        }
      }
    }
    const bestStars: Record<number, number> = {};
    if (parsed.bestStars && typeof parsed.bestStars === 'object') {
      for (const [k, v] of Object.entries(parsed.bestStars)) {
        const id = Number(k);
        const st = Number(v);
        if (id >= 1 && id <= 10 && Number.isFinite(st) && st >= 1) {
          bestStars[id] = Math.min(3, Math.floor(st));
        }
      }
    }
    for (const id of completedLevels) {
      if (!bestStars[id]) bestStars[id] = 1;
    }
    return { unlockedLevel, completedLevels, bestTimes, bestStars };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function recordLevelWin(levelId: number, elapsedSeconds: number, stars: number): SavedProgress {
  const prev = loadProgress();
  const safeStars = Math.max(1, Math.min(3, Math.floor(stars)));
  const nextCompleted = Array.from(new Set([...prev.completedLevels, levelId])).sort((a, b) => a - b);
  const nextUnlocked = Math.min(10, Math.max(prev.unlockedLevel, levelId + 1));
  const bestTimes = { ...prev.bestTimes };
  if (bestTimes[levelId] === undefined || elapsedSeconds < bestTimes[levelId]) {
    bestTimes[levelId] = elapsedSeconds;
  }
  const bestStars = { ...prev.bestStars };
  if (bestStars[levelId] === undefined || safeStars > bestStars[levelId]) {
    bestStars[levelId] = safeStars;
  }
  const updated: SavedProgress = {
    unlockedLevel: nextUnlocked,
    completedLevels: nextCompleted,
    bestTimes,
    bestStars,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // non-fatal if storage blocked
  }
  return updated;
}
