import { fillNames } from './names';

export type ItemKind =
  | 'matchbox'
  | 'key'
  | 'ribbon'
  | 'oil'
  | 'tea_tin'
  | 'bangles'
  | 'umbrella'
  | 'battery_cell'
  | 'bell'
  | 'note';

export type NpcKind = 'grandma' | 'rickshaw' | 'guard';

export interface LevelConfig {
  id: number; // 1..10
  titleBn: string;
  taskTitleBn: string;
  riddleBn: string;
  initialBattery: number;
  drainPerSecond: number; // ONLY drains when torch is ON
  teaStallCharge: number; // 0 when no charge available
  timeLimitSeconds: number | null;
  sisterCallInterval: [number, number];
  sisterHearDistance: number;
  cellSize: number;
  items: Array<{ kind: ItemKind; labelBn: string }>;
  itemBonusCharge: number; // extra battery when picking up battery_cell
  gridSize: number; // odd integer: 13, 15, 17, 19, 21
  seed: number;
  loopExtraOpenings: number;
  hasRain: boolean;
  hasPowerComeback: boolean;
  dogCount: number;
  candleCount: number;
  npcs: NpcKind[];
}

export const ITEM_LABELS_BN: Record<ItemKind, string> = {
  matchbox: 'দিয়াশলাই',
  key: 'হারিকেনের চাবি',
  ribbon: 'লাল ফিতা',
  oil: 'কেরোসিনের বোতল',
  tea_tin: 'চায়ের কৌটা',
  bangles: 'কাচের চুড়ি',
  umbrella: 'ছোট ছাতা',
  battery_cell: 'খুদে ব্যাটারি',
  bell: 'রিকশার বেল',
  note: 'মায়ের চিঠি',
};

export const NPC_LABELS_BN: Record<NpcKind, string> = {
  grandma: 'দাদি',
  rickshaw: 'রিকশাওয়ালা',
  guard: 'পাহারাদার',
};

export const NPC_LINE_IDS: Record<NpcKind, string> = {
  grandma: 'npc_grandma_clue',
  rickshaw: 'npc_rickshaw_clue',
  guard: 'npc_guard_clue',
};

// Level 1 matches the previous Hard baseline (13x13, 18% battery, 0.46%/s drain, 3% stall charge).
// Every subsequent level scales ~8-10% harder while remaining 100% reachable & winnable via BFS + candles.
const BASE_CONFIGS: LevelConfig[] = [
  {
    id: 1,
    titleBn: 'লেভেল ১ · প্রথম লোডশেডিং',
    taskTitleBn: 'রিকশার পাশে দিয়াশলাই খোঁজো',
    riddleBn: 'রিকশার চাকার কাছে ছোট্ট আগুনের বাক্স, এনে দিলে হারিকেন জ্বলবে—বলব {sisR} পথ।',
    initialBattery: 18,
    drainPerSecond: 0.46,
    teaStallCharge: 3,
    timeLimitSeconds: null,
    sisterCallInterval: [7.0, 10.5],
    sisterHearDistance: 44,
    cellSize: 4.8,
    items: [{ kind: 'matchbox', labelBn: 'দিয়াশলাই' }],
    itemBonusCharge: 0,
    gridSize: 13,
    seed: 101,
    loopExtraOpenings: 5,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 0,
    candleCount: 1,
    npcs: ['grandma'],
  },
  {
    id: 2,
    titleBn: 'লেভেল ২ · নিভন্ত হারিকেন',
    taskTitleBn: 'হারিকেনের চাবি খুঁজে দাও',
    riddleBn: 'টিনের ঘরের মোড়ে পড়ে আছে পিতলের চাবি—সেটা ছাড়া দোকানের বাতি বাড়ানো যাবে না।',
    initialBattery: 18,
    drainPerSecond: 0.50,
    teaStallCharge: 3,
    timeLimitSeconds: null,
    sisterCallInterval: [7.5, 11.0],
    sisterHearDistance: 46,
    cellSize: 4.8,
    items: [{ kind: 'key', labelBn: 'হারিকেনের চাবি' }],
    itemBonusCharge: 0,
    gridSize: 13,
    seed: 207,
    loopExtraOpenings: 4,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 1,
    candleCount: 1,
    npcs: ['rickshaw'],
  },
  {
    id: 3,
    titleBn: 'লেভেল ৩ · লাল ফিতার চিহ্ন',
    taskTitleBn: '{sisR} লাল ফিতা খুঁজে বের করো',
    riddleBn: 'দৌড়ানোর সময় {sisR} মাথার লাল ফিতাটা পড়ে গেছে—ওটা আনলেই ওর গলি চিনে যাবে।',
    initialBattery: 18,
    drainPerSecond: 0.54,
    teaStallCharge: 2,
    timeLimitSeconds: null,
    sisterCallInterval: [7.5, 11.2],
    sisterHearDistance: 48,
    cellSize: 4.8,
    items: [{ kind: 'ribbon', labelBn: 'লাল ফিতা' }],
    itemBonusCharge: 0,
    gridSize: 15,
    seed: 313,
    loopExtraOpenings: 6,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 1,
    candleCount: 1,
    npcs: ['grandma', 'guard'],
  },
  {
    id: 4,
    titleBn: 'লেভেল ৪ · তেলের বোতল',
    taskTitleBn: 'কেরোসিনের বোতল নিয়ে এসো',
    riddleBn: 'বাতাসে হারিকেনের তেল কমে গেছে—পাড়ার কোনো বাঁকে রাখা ছোট নীল বোতলটা খুঁজে আনো।',
    initialBattery: 18,
    drainPerSecond: 0.58,
    teaStallCharge: 2,
    timeLimitSeconds: 360,
    sisterCallInterval: [7.8, 11.5],
    sisterHearDistance: 48,
    cellSize: 4.8,
    items: [{ kind: 'oil', labelBn: 'কেরোসিনের বোতল' }],
    itemBonusCharge: 0,
    gridSize: 15,
    seed: 419,
    loopExtraOpenings: 5,
    hasRain: true,
    hasPowerComeback: false,
    dogCount: 1,
    candleCount: 2,
    npcs: ['rickshaw', 'guard'],
  },
  {
    id: 5,
    titleBn: 'লেভেল ৫ · পুরোনো চায়ের কৌটা',
    taskTitleBn: 'হারানো চায়ের কৌটা খুঁজে আনো',
    riddleBn: 'গোলকধাঁধার এক কোণে রাখা দোকানের সবুজ কৌটা—এনে দিলে কাকা ঠিক দিক দেখিয়ে দেবেন।',
    initialBattery: 18,
    drainPerSecond: 0.62,
    teaStallCharge: 2,
    timeLimitSeconds: 345,
    sisterCallInterval: [8.0, 12.0],
    sisterHearDistance: 50,
    cellSize: 4.8,
    items: [{ kind: 'tea_tin', labelBn: 'চায়ের কৌটা' }],
    itemBonusCharge: 0,
    gridSize: 17,
    seed: 523,
    loopExtraOpenings: 7,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 2,
    candleCount: 2,
    npcs: ['grandma', 'rickshaw'],
  },
  {
    id: 6,
    titleBn: 'লেভেল ৬ · ভাঙা কাচের চুড়ি',
    taskTitleBn: '{sisR} কাচের চুড়ি সংগ্রহ করো',
    riddleBn: 'যে গলিতে {sis} ভয় পেয়ে থেমেছিল, সেখানে পড়ে আছে ওর ঝলমলে কাচের চুড়ি।',
    initialBattery: 18,
    drainPerSecond: 0.66,
    teaStallCharge: 2,
    timeLimitSeconds: 330,
    sisterCallInterval: [8.0, 12.0],
    sisterHearDistance: 52,
    cellSize: 4.8,
    items: [{ kind: 'bangles', labelBn: 'কাচের চুড়ি' }],
    itemBonusCharge: 0,
    gridSize: 17,
    seed: 631,
    loopExtraOpenings: 6,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 2,
    candleCount: 2,
    npcs: ['grandma', 'guard'],
  },
  {
    id: 7,
    titleBn: 'লেভেল ৭ · ভেজা গলির ছাতা',
    taskTitleBn: 'ছেড়ে আসা ছোট ছাতাটা খুঁজে আনো',
    riddleBn: 'বৃষ্টিভেজা দেয়ালের গায়ে হেলান দিয়ে রাখা নীল ছাতা—ওটা দেখালেই কাকা বলবেন শেষ মোড়।',
    initialBattery: 18,
    drainPerSecond: 0.70,
    teaStallCharge: 1,
    timeLimitSeconds: 315,
    sisterCallInterval: [8.2, 12.5],
    sisterHearDistance: 54,
    cellSize: 4.8,
    items: [{ kind: 'umbrella', labelBn: 'ছোট ছাতা' }],
    itemBonusCharge: 0,
    gridSize: 19,
    seed: 739,
    loopExtraOpenings: 8,
    hasRain: true,
    hasPowerComeback: true,
    dogCount: 2,
    candleCount: 2,
    npcs: ['rickshaw', 'guard'],
  },
  {
    id: 8,
    titleBn: 'লেভেল ৮ · শেষ পাওয়ার সেল',
    taskTitleBn: 'রাস্তায় পড়ে থাকা ব্যাটারি খোঁজো',
    riddleBn: 'একটা খুদে ব্যাটারি লুকিয়ে আছে বড় মোড়ে—পেলেই মিলবে অতিরিক্ত চার্জ আর সঠিক ইঙ্গিত।',
    initialBattery: 17,
    drainPerSecond: 0.74,
    teaStallCharge: 1,
    timeLimitSeconds: 300,
    sisterCallInterval: [8.4, 12.5],
    sisterHearDistance: 54,
    cellSize: 4.8,
    items: [{ kind: 'battery_cell', labelBn: 'খুদে ব্যাটারি' }],
    itemBonusCharge: 4,
    gridSize: 19,
    seed: 853,
    loopExtraOpenings: 7,
    hasRain: false,
    hasPowerComeback: true,
    dogCount: 2,
    candleCount: 2,
    npcs: ['grandma', 'rickshaw', 'guard'],
  },
  {
    id: 9,
    titleBn: 'লেভেল ৯ · নীরব রিকশার বেল',
    taskTitleBn: 'রিকশার বেল খুঁজে এনে বাজাও',
    riddleBn: 'রিকশার পিতলের বেলটা খুঁজে নিয়ে এসো—ওটা বাজলেই অন্ধকার ভেদ করে {sis} সাড়া দেবে।',
    initialBattery: 16,
    drainPerSecond: 0.78,
    teaStallCharge: 0,
    timeLimitSeconds: 290,
    sisterCallInterval: [8.5, 13.0],
    sisterHearDistance: 58,
    cellSize: 4.8,
    items: [{ kind: 'bell', labelBn: 'রিকশার বেল' }],
    itemBonusCharge: 3,
    gridSize: 21,
    seed: 967,
    loopExtraOpenings: 9,
    hasRain: true,
    hasPowerComeback: true,
    dogCount: 3,
    candleCount: 3,
    npcs: ['grandma', 'rickshaw', 'guard'],
  },
  {
    id: 10,
    titleBn: 'লেভেল ১০ · শেষ রাতের খোঁজ',
    taskTitleBn: 'লাল ফিতা ও মায়ের চিঠি দুটোই খোঁজো',
    riddleBn: 'বড় পাড়ার গভীর অন্ধকারে {sisR} লাল ফিতা আর মায়ের চিঠি—দুটো চিহ্ন পেলেই মিলবে শেষ ঠিকানা!',
    initialBattery: 16,
    drainPerSecond: 0.82,
    teaStallCharge: 0,
    timeLimitSeconds: 300,
    sisterCallInterval: [7.8, 12.0],
    sisterHearDistance: 62,
    cellSize: 4.8,
    items: [
      { kind: 'ribbon', labelBn: 'লাল ফিতা' },
      { kind: 'note', labelBn: 'মায়ের চিঠি' },
    ],
    itemBonusCharge: 4,
    gridSize: 21,
    seed: 1091,
    loopExtraOpenings: 10,
    hasRain: true,
    hasPowerComeback: true,
    dogCount: 3,
    candleCount: 3,
    npcs: ['grandma', 'rickshaw', 'guard'],
  },
];

export const LEVEL_CONFIGS: LevelConfig[] = BASE_CONFIGS.map((cfg) => ({
  ...cfg,
  taskTitleBn: fillNames(cfg.taskTitleBn, cfg.id),
  riddleBn: fillNames(cfg.riddleBn, cfg.id),
}));

export interface GridCoord {
  r: number;
  c: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface LevelItemSpawn {
  id: string;
  kind: ItemKind;
  labelBn: string;
  x: number;
  z: number;
}

export interface CandleSpawn {
  id: string;
  x: number;
  z: number;
}

export interface NpcSpawn {
  id: string;
  kind: NpcKind;
  labelBn: string;
  lineId: string;
  x: number;
  z: number;
}

export interface DogSpawn {
  id: string;
  homeX: number;
  homeZ: number;
  patrolX: number;
  patrolZ: number;
  sleeping: boolean;
}

export interface ParsedLevel {
  config: LevelConfig;
  rows: number;
  cols: number;
  cellSize: number;
  grid: string[];
  spawn: WorldPoint;
  teaStall: WorldPoint;
  rickshaws: WorldPoint[];
  items: LevelItemSpawn[];
  candles: CandleSpawn[];
  npcs: NpcSpawn[];
  dogs: DogSpawn[];
  sisterSpots: WorldPoint[];
  chosenSister: WorldPoint;
  clueLineId: 'clue_north' | 'clue_south' | 'clue_east' | 'clue_west';
  isSolid: (r: number, c: number) => boolean;
  gridToWorld: (r: number, c: number) => WorldPoint;
  worldToGrid: (x: number, z: number) => GridCoord;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickClueDirection(
  from: WorldPoint,
  to: WorldPoint
): 'clue_north' | 'clue_south' | 'clue_east' | 'clue_west' {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.abs(dx) >= Math.abs(dz)) {
    return dx >= 0 ? 'clue_east' : 'clue_west';
  }
  return dz <= 0 ? 'clue_north' : 'clue_south';
}

function bfsDistances(grid: string[], start: GridCoord): Map<string, number> {
  const rows = grid.length;
  const cols = grid[0].length;
  const dist = new Map<string, number>();
  const q: GridCoord[] = [start];
  dist.set(`${start.r},${start.c}`, 0);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (q.length > 0) {
    const cur = q.shift()!;
    const cd = dist.get(`${cur.r},${cur.c}`)!;
    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
      if (grid[nr][nc] === '#') continue;
      const key = `${nr},${nc}`;
      if (dist.has(key)) continue;
      dist.set(key, cd + 1);
      q.push({ r: nr, c: nc });
    }
  }
  return dist;
}

function generateNeighborhoodGrid(size: number, seed: number, extraOpenings: number): string[] {
  const rng = makeRng(seed);
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill('#'));

  const center = Math.floor(size / 2);
  const carve = (r: number, c: number) => {
    grid[r][c] = '.';
  };

  const startR = center % 2 === 1 ? center : center - 1;
  const startC = center % 2 === 1 ? center : center - 1;
  const stack: GridCoord[] = [{ r: startR, c: startC }];
  carve(startR, startC);

  const dirs = [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
  ];

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const candidates: Array<{ nr: number; nc: number; mr: number; mc: number }> = [];
    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr > 0 && nc > 0 && nr < size - 1 && nc < size - 1 && grid[nr][nc] === '#') {
        candidates.push({ nr, nc, mr: cur.r + dr / 2, mc: cur.c + dc / 2 });
      }
    }
    if (candidates.length === 0) {
      stack.pop();
    } else {
      const pick = candidates[Math.floor(rng() * candidates.length)];
      carve(pick.mr, pick.mc);
      carve(pick.nr, pick.nc);
      stack.push({ r: pick.nr, c: pick.nc });
    }
  }

  // Open a cozy central courtyard for the tea stall & player sightline
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const rr = startR + dr;
      const cc = startC + dc;
      if (rr > 0 && cc > 0 && rr < size - 1 && cc < size - 1) {
        grid[rr][cc] = '.';
      }
    }
  }

  let punched = 0;
  let attempts = 0;
  while (punched < extraOpenings && attempts < 250) {
    attempts++;
    const r = 1 + Math.floor(rng() * (size - 2));
    const c = 1 + Math.floor(rng() * (size - 2));
    if (grid[r][c] !== '#') continue;
    const horiz = grid[r][c - 1] === '.' && grid[r][c + 1] === '.';
    const vert = grid[r - 1][c] === '.' && grid[r + 1][c] === '.';
    if (horiz || vert) {
      grid[r][c] = '.';
      punched++;
    }
  }

  return grid.map((row) => row.join(''));
}

export function getLevelConfig(levelId: number): LevelConfig {
  const clamped = Math.max(1, Math.min(LEVEL_CONFIGS.length, Math.floor(levelId)));
  return LEVEL_CONFIGS[clamped - 1];
}

export function parseLevel(levelId: number, previousSisterIndex = -1): {
  level: ParsedLevel;
  sisterIndex: number;
} {
  const config = getLevelConfig(levelId);
  const grid = generateNeighborhoodGrid(config.gridSize, config.seed, config.loopExtraOpenings);
  const rows = grid.length;
  const cols = grid[0].length;
  const cellSize = config.cellSize;

  const gridToWorld = (r: number, c: number): WorldPoint => ({
    x: (c - (cols - 1) / 2) * cellSize,
    z: (r - (rows - 1) / 2) * cellSize,
  });

  const worldToGrid = (x: number, z: number): GridCoord => ({
    r: Math.round(z / cellSize + (rows - 1) / 2),
    c: Math.round(x / cellSize + (cols - 1) / 2),
  });

  const center = Math.floor(rows / 2);
  const startR = center % 2 === 1 ? center : center - 1;
  const startC = center % 2 === 1 ? center : center - 1;

  const spawnCoord: GridCoord = { r: startR + 1, c: startC };
  const teaCoord: GridCoord = { r: startR - 1, c: startC };

  const distMap = bfsDistances(grid, spawnCoord);
  const reachableCells: Array<{ r: number; c: number; dist: number }> = [];
  for (const [key, dist] of distMap.entries()) {
    const [rs, cs] = key.split(',').map(Number);
    if (rs === spawnCoord.r && cs === spawnCoord.c) continue;
    if (rs === teaCoord.r && cs === teaCoord.c) continue;
    reachableCells.push({ r: rs, c: cs, dist });
  }
  reachableCells.sort((a, b) => b.dist - a.dist);

  const sisterCoords: GridCoord[] = [];
  for (const cell of reachableCells) {
    const tooClose = sisterCoords.some((sc) => Math.hypot(sc.r - cell.r, sc.c - cell.c) < Math.max(4, rows * 0.28));
    if (!tooClose) {
      sisterCoords.push({ r: cell.r, c: cell.c });
      if (sisterCoords.length >= 4) break;
    }
  }
  if (sisterCoords.length === 0 && reachableCells.length > 0) {
    sisterCoords.push({ r: reachableCells[0].r, c: reachableCells[0].c });
  }

  let sisterIndex = Math.floor(Math.random() * sisterCoords.length);
  if (sisterCoords.length > 1 && sisterIndex === previousSisterIndex) {
    sisterIndex = (sisterIndex + 1 + Math.floor(Math.random() * (sisterCoords.length - 1))) % sisterCoords.length;
  }

  const chosenSisterCoord = sisterCoords[sisterIndex];
  const sisterSpots = sisterCoords.map((pt) => gridToWorld(pt.r, pt.c));
  const spawn = gridToWorld(spawnCoord.r, spawnCoord.c);
  const teaStall = gridToWorld(teaCoord.r, teaCoord.c);
  const chosenSister = sisterSpots[sisterIndex];

  const used = new Set<string>([
    `${spawnCoord.r},${spawnCoord.c}`,
    `${teaCoord.r},${teaCoord.c}`,
    `${chosenSisterCoord.r},${chosenSisterCoord.c}`,
  ]);

  const rng = makeRng(config.seed + 77);
  const pickFreeCell = (minDist: number, maxDist: number): GridCoord | null => {
    const pool = reachableCells.filter(
      (cell) => cell.dist >= minDist && cell.dist <= maxDist && !used.has(`${cell.r},${cell.c}`)
    );
    if (pool.length === 0) {
      const fallback = reachableCells.filter((cell) => cell.dist >= 2 && !used.has(`${cell.r},${cell.c}`));
      if (fallback.length === 0) return null;
      return fallback[Math.floor(rng() * fallback.length)];
    }
    return pool[Math.floor(rng() * pool.length)];
  };

  // Task items
  const items: LevelItemSpawn[] = config.items.map((def, idx) => {
    const chosen = pickFreeCell(4, Math.max(9, Math.floor(rows * 0.9))) || spawnCoord;
    used.add(`${chosen.r},${chosen.c}`);
    const wp = gridToWorld(chosen.r, chosen.c);
    return {
      id: `item_${config.id}_${idx}`,
      kind: def.kind,
      labelBn: def.labelBn,
      x: wp.x,
      z: wp.z,
    };
  });

  // Collectible candles + matchboxes (always at least one fairly close so players learn the mechanic)
  const candles: CandleSpawn[] = [];
  for (let i = 0; i < config.candleCount; i++) {
    const chosen = pickFreeCell(i === 0 ? 2 : 5, i === 0 ? 6 : Math.max(12, rows));
    if (!chosen) continue;
    used.add(`${chosen.r},${chosen.c}`);
    const wp = gridToWorld(chosen.r, chosen.c);
    candles.push({
      id: `candle_${config.id}_${i}`,
      x: wp.x,
      z: wp.z,
    });
  }

  // Clue-giving NPCs (grandma, rickshaw puller, night guard)
  const npcs: NpcSpawn[] = [];
  config.npcs.forEach((npcKind, idx) => {
    const chosen = pickFreeCell(3 + idx * 2, Math.max(11, Math.floor(rows * 0.9)));
    if (!chosen) return;
    used.add(`${chosen.r},${chosen.c}`);
    const wp = gridToWorld(chosen.r, chosen.c);
    npcs.push({
      id: `npc_${config.id}_${npcKind}`,
      kind: npcKind,
      labelBn: NPC_LABELS_BN[npcKind],
      lineId: NPC_LINE_IDS[npcKind],
      x: wp.x,
      z: wp.z,
    });
  });

  // Patrolling / sleeping alley dogs
  const dogs: DogSpawn[] = [];
  const adjDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let i = 0; i < config.dogCount; i++) {
    const chosen = pickFreeCell(5, Math.max(14, rows));
    if (!chosen) continue;
    used.add(`${chosen.r},${chosen.c}`);
    const home = gridToWorld(chosen.r, chosen.c);
    let patrol = home;
    for (const [dr, dc] of adjDirs) {
      const nr = chosen.r + dr;
      const nc = chosen.c + dc;
      if (nr > 0 && nc > 0 && nr < rows - 1 && nc < cols - 1 && grid[nr][nc] === '.') {
        patrol = gridToWorld(nr, nc);
        break;
      }
    }
    dogs.push({
      id: `dog_${config.id}_${i}`,
      homeX: home.x,
      homeZ: home.z,
      patrolX: patrol.x,
      patrolZ: patrol.z,
      sleeping: i % 2 === 1,
    });
  }

  // Parked Rickshaws along reachable alley edges
  const rickshawCount = Math.min(5, Math.max(2, Math.floor(rows / 4)));
  const rickshaws: WorldPoint[] = [];
  for (const cell of reachableCells) {
    if (rickshaws.length >= rickshawCount) break;
    if (cell.dist < 3 || used.has(`${cell.r},${cell.c}`)) continue;
    const farEnough = rickshaws.every((rp) => {
      const rg = worldToGrid(rp.x, rp.z);
      return Math.hypot(rg.r - cell.r, rg.c - cell.c) >= 4;
    });
    if (farEnough && (cell.r + cell.c) % 3 === 1) {
      used.add(`${cell.r},${cell.c}`);
      rickshaws.push(gridToWorld(cell.r, cell.c));
    }
  }

  const isSolid = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return true;
    return grid[r][c] === '#';
  };

  return {
    sisterIndex,
    level: {
      config,
      rows,
      cols,
      cellSize,
      grid,
      spawn,
      teaStall,
      rickshaws,
      items,
      candles,
      npcs,
      dogs,
      sisterSpots,
      chosenSister,
      clueLineId: pickClueDirection(teaStall, chosenSister),
      isSolid,
      gridToWorld,
      worldToGrid,
    },
  };
}
