const STORAGE_KEY = 'loadshedding_progress_v1';

export interface SavedProgress {
  unlockedLevel: number; // 1..10
  completedLevels: number[];
  bestTimes: Record<number, number>; // levelId -> best seconds
}

const DEFAULT_PROGRESS: SavedProgress = {
  unlockedLevel: 1,
  completedLevels: [],
  bestTimes: {},
};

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
    return { unlockedLevel, completedLevels, bestTimes };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function recordLevelWin(levelId: number, elapsedSeconds: number): SavedProgress {
  const prev = loadProgress();
  const nextCompleted = Array.from(new Set([...prev.completedLevels, levelId])).sort((a, b) => a - b);
  const nextUnlocked = Math.min(10, Math.max(prev.unlockedLevel, levelId + 1));
  const bestTimes = { ...prev.bestTimes };
  if (bestTimes[levelId] === undefined || elapsedSeconds < bestTimes[levelId]) {
    bestTimes[levelId] = elapsedSeconds;
  }
  const updated: SavedProgress = {
    unlockedLevel: nextUnlocked,
    completedLevels: nextCompleted,
    bestTimes,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // non-fatal if storage blocked
  }
  return updated;
}
