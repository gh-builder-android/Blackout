import { ParsedLevel, WorldPoint } from './levels';

const OW_NAMES_KEY = 'loadshedding_ow_names_v1';

export interface OpenWorldNames {
  brother: string;
  sister: string;
}

export const DEFAULT_OW_NAMES: OpenWorldNames = {
  brother: 'রাহিম',
  sister: 'মিলা',
};

export function loadOpenWorldNames(): OpenWorldNames {
  try {
    const raw = window.localStorage.getItem(OW_NAMES_KEY);
    if (!raw) return { ...DEFAULT_OW_NAMES };
    const parsed = JSON.parse(raw) as Partial<OpenWorldNames>;
    const brother = typeof parsed.brother === 'string' && parsed.brother.trim() ? parsed.brother.trim().slice(0, 18) : DEFAULT_OW_NAMES.brother;
    const sister = typeof parsed.sister === 'string' && parsed.sister.trim() ? parsed.sister.trim().slice(0, 18) : DEFAULT_OW_NAMES.sister;
    return { brother, sister };
  } catch {
    return { ...DEFAULT_OW_NAMES };
  }
}

export function saveOpenWorldNames(names: OpenWorldNames): OpenWorldNames {
  const clean: OpenWorldNames = {
    brother: names.brother.trim().slice(0, 18) || DEFAULT_OW_NAMES.brother,
    sister: names.sister.trim().slice(0, 18) || DEFAULT_OW_NAMES.sister,
  };
  try {
    window.localStorage.setItem(OW_NAMES_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage failures
  }
  return clean;
}

export interface OpenWorldMissionDef {
  id: string;
  order: number;
  titleBn: string;
  summaryBn: string; // Supports {bro}, {sis}
  introLineId: string;
  shopTaskLineId: string;
  doneLineId: string;
  itemFoundLineId: string;
  sisterCallLineId: string;
  sisterFoundLineId: string;
  items: Array<{ id: string; kind: 'ribbon' | 'tea_tin' | 'key' | 'bell'; labelBn: string; r: number; c: number }>;
  sisterSpot: { r: number; c: number };
  sisterHintBn: string;
}

// Extensible Open World Mission Registry — add Mission 2, Mission 3, etc. right here later!
export const OPEN_WORLD_MISSIONS: OpenWorldMissionDef[] = [
  {
    id: 'ow_mission_1',
    order: 1,
    titleBn: 'মিশন ১ · হারানো ফিতা ও চায়ের কৌটা',
    summaryBn: 'পাড়া ঘুরে লাল ফিতা ও চায়ের কৌটা খুঁজে {bro} চায়ের দোকানে দাও, তারপর {sis}কে খুঁজে নাও।',
    introLineId: 'ow_intro',
    shopTaskLineId: 'ow_shop_mission_1',
    doneLineId: 'ow_mission_1_done',
    itemFoundLineId: 'ow_item_found',
    sisterCallLineId: 'ow_sister_call',
    sisterFoundLineId: 'ow_sister_found',
    items: [
      { id: 'ow_m1_ribbon', kind: 'ribbon', labelBn: 'লাল ফিতা', r: 3, c: 17 },
      { id: 'ow_m1_tea_tin', kind: 'tea_tin', labelBn: 'চায়ের কৌটা', r: 17, c: 4 },
    ],
    sisterSpot: { r: 2, c: 3 },
    sisterHintBn: '{sis} উত্তর-পশ্চিমের আলোকিত মোড়ে',
  },
  {
    id: 'ow_mission_2',
    order: 2,
    titleBn: 'মিশন ২ · হারিকেনের চাবি ও রিকশার বেল',
    summaryBn: 'হারিকেনের চাবি ও রিকশার বেল খুঁজে চায়ের দোকানে দাও, তারপর {sis}কে দক্ষিণ-পূর্ব গলি থেকে নিয়ে এসো।',
    introLineId: 'ow_m2_intro',
    shopTaskLineId: 'ow_m2_shop_task',
    doneLineId: 'ow_m2_done',
    itemFoundLineId: 'ow_m2_item_found',
    sisterCallLineId: 'ow_m2_sister_call',
    sisterFoundLineId: 'ow_m2_sister_found',
    items: [
      { id: 'ow_m2_key', kind: 'key', labelBn: 'হারিকেনের চাবি', r: 18, c: 10 },
      { id: 'ow_m2_bell', kind: 'bell', labelBn: 'রিকশার বেল', r: 4, c: 9 },
    ],
    sisterSpot: { r: 18, c: 17 },
    sisterHintBn: '{sis} দক্ষিণ-পূর্বের নিচু গলিতে',
  },
];

// Handcrafted 21x21 open Bangladeshi neighborhood (~100m x 100m) with wide interconnected avenues & plazas
const OPEN_WORLD_GRID: string[] = [
  '#####################',
  '#...#...........#...#',
  '#...#...#####...#...#',
  '#.......#...#.......#',
  '#...##..#...#..##...#',
  '#...#...........#...#',
  '#...#..##...##..#...#',
  '#...................#',
  '###...#.......#...###',
  '#.....#.......#.....#',
  '#.....#...T...#.....#',
  '#.....#...S...#.....#',
  '#.....#.......#.....#',
  '###...#.......#...###',
  '#...................#',
  '#...#..##...##..#...#',
  '#...#...........#...#',
  '#...##..#...#..##...#',
  '#.......#...#.......#',
  '#...#...........#...#',
  '#####################',
];

export function formatCustomNames(template: string, names: OpenWorldNames): string {
  return template.replaceAll('{bro}', names.brother).replaceAll('{sis}', names.sister);
}

export function buildOpenWorldLevel(mission: OpenWorldMissionDef, names: OpenWorldNames): ParsedLevel {
  const rows = OPEN_WORLD_GRID.length;
  const cols = OPEN_WORLD_GRID[0].length;
  const cellSize = 4.8;
  const halfW = (cols * cellSize) / 2;
  const halfH = (rows * cellSize) / 2;

  const gridToWorld = (r: number, c: number): WorldPoint => ({
    x: c * cellSize - halfW + cellSize * 0.5,
    z: r * cellSize - halfH + cellSize * 0.5,
  });

  const worldToGrid = (x: number, z: number) => ({
    r: Math.floor((z + halfH) / cellSize),
    c: Math.floor((x + halfW) / cellSize),
  });

  const isSolid = (r: number, c: number) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return true;
    return OPEN_WORLD_GRID[r][c] === '#';
  };

  const teaStall = gridToWorld(10, 10);
  const spawn = gridToWorld(12, 10);
  const chosenSister = gridToWorld(mission.sisterSpot.r, mission.sisterSpot.c);

  const items = mission.items.map((it) => {
    const pos = gridToWorld(it.r, it.c);
    return {
      id: it.id,
      kind: it.kind,
      labelBn: it.labelBn,
      x: pos.x,
      z: pos.z,
    };
  });

  const candleCoords = [
    { r: 7, c: 10 },
    { r: 14, c: 10 },
    { r: 10, c: 4 },
    { r: 10, c: 16 },
  ];
  const candles = candleCoords.map((pt, idx) => {
    const pos = gridToWorld(pt.r, pt.c);
    return { id: `ow_candle_${idx + 1}`, x: pos.x, z: pos.z };
  });

  const rickshaws = [
    gridToWorld(7, 4),
    gridToWorld(14, 16),
    gridToWorld(18, 10),
  ];

  const npcs = [
    {
      id: 'ow_npc_grandma',
      kind: 'grandma' as const,
      labelBn: 'দাদি',
      lineId: 'ow_npc_grandma',
      ...gridToWorld(7, 15),
    },
    {
      id: 'ow_npc_rickshaw',
      kind: 'rickshaw' as const,
      labelBn: 'রিকশাওয়ালা',
      lineId: 'ow_npc_rickshaw',
      ...gridToWorld(14, 5),
    },
    {
      id: 'ow_npc_guard',
      kind: 'guard' as const,
      labelBn: 'পাহারাদার',
      lineId: 'ow_npc_guard',
      ...gridToWorld(3, 10),
    },
  ];

  const dogs = [
    {
      id: 'ow_dog_1',
      homeX: gridToWorld(16, 15).x,
      homeZ: gridToWorld(16, 15).z,
      patrolX: gridToWorld(16, 11).x,
      patrolZ: gridToWorld(16, 11).z,
      sleeping: false,
    },
    {
      id: 'ow_dog_2',
      homeX: gridToWorld(5, 5).x,
      homeZ: gridToWorld(5, 5).z,
      patrolX: gridToWorld(5, 9).x,
      patrolZ: gridToWorld(5, 9).z,
      sleeping: true,
    },
  ];

  return {
    config: {
      id: 1,
      titleBn: 'ওপেন ওয়ার্ল্ড · রাতের পাড়া',
      taskTitleBn: formatCustomNames(mission.titleBn, names),
      riddleBn: formatCustomNames(mission.summaryBn, names),
      initialBattery: 45,
      drainPerSecond: 0.22,
      teaStallCharge: 50,
      timeLimitSeconds: null,
      sisterCallInterval: [14, 22],
      sisterHearDistance: 56,
      cellSize,
      items: mission.items.map((it) => ({ kind: it.kind, labelBn: it.labelBn })),
      itemBonusCharge: 8,
      gridSize: cols,
      seed: 909,
      loopExtraOpenings: 0,
      hasRain: false,
      hasPowerComeback: true,
      dogCount: dogs.length,
      candleCount: candles.length,
      npcs: npcs.map((n) => n.kind),
    },
    rows,
    cols,
    cellSize,
    grid: OPEN_WORLD_GRID,
    spawn,
    teaStall,
    rickshaws,
    items,
    candles,
    npcs,
    dogs,
    sisterSpots: [chosenSister],
    chosenSister,
    clueLineId: 'clue_north',
    isSolid,
    gridToWorld,
    worldToGrid,
  };
}
