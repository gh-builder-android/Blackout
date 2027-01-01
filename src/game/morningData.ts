// Data definitions for the daytime morning Bangladesh Open World mode ("সকালের শহর")
// Includes 5 traditional Bengali riddles (MCQ), street food stalls, vehicle spawns, safe zones, and cash pickups.

export interface MorningRiddle {
  id: string;
  order: number;
  landmarkBn: string;
  questionBn: string;
  optionsBn: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  hintBn: string;
  x: number;
  z: number;
  rewardTaka: number;
  voiceId: string;
  voiceFile: string;
}

export interface FoodStallDef {
  id: string;
  nameBn: string;
  itemBn: string;
  costTaka: number;
  energyGain: number;
  color: number;
  x: number;
  z: number;
}

export interface VehicleSpawnDef {
  id: string;
  kind: 'rickshaw' | 'car';
  occupied: boolean;
  color: number;
  x: number;
  z: number;
  yaw: number;
}

export interface CashPickupDef {
  id: string;
  amount: number;
  x: number;
  z: number;
}

export interface CityMarker {
  id: string;
  kind: 'riddle' | 'riddle_done' | 'food' | 'vehicle' | 'police' | 'sister' | 'safe' | 'cash';
  dx: number;
  dz: number;
}

export interface MorningHudSnapshot {
  phase: 'playing' | 'paused' | 'victory';
  energy: number;
  taka: number;
  wantedStars: number;
  policeActive: boolean;
  policeAlertBn: string | null;
  inVehicle: 'rickshaw' | 'car' | null;
  running: boolean;
  muted: boolean;
  playerYaw: number;
  solvedIds: string[];
  totalRiddles: number;
  sisterUnlocked: boolean;
  activeRiddle: MorningRiddle | null;
  riddleFeedback: { ok: boolean; textBn: string } | null;
  nearbyPrompt: {
    kind: 'vehicle_enter' | 'vehicle_hijack' | 'food' | 'riddle' | 'sister' | 'cash';
    labelBn: string;
    costTaka?: number;
  } | null;
  toastBn: string | null;
  safeZoneNameBn: string;
  elapsedSeconds: number;
  markers: CityMarker[];
}

export const CITY_HALF_SIZE = 74; // 148m x 148m bright open city grid
export const ROAD_POSITIONS = [-48, -16, 16, 48];
export const ROAD_WIDTH = 9.2;

export const INITIAL_SAFE_ZONE = {
  nameBn: 'সকালের মোড় (শুরুর জায়গা)',
  x: -16,
  z: -16,
};

export const MORNING_RIDDLES: MorningRiddle[] = [
  {
    id: 'mr_1',
    order: 1,
    landmarkBn: 'বটতলার চায়ের মোড়',
    questionBn: 'কোন জিনিস সবার সামনে থাকে, তবু কেউ তাকে দেখতে পায় না?',
    optionsBn: ['বাতাস', 'আয়না', 'আলো', 'ভবিষ্যৎ'],
    correctIndex: 3,
    hintBn: 'সময় যা এখনো আসেনি!',
    x: 16,
    z: -16,
    rewardTaka: 300,
    voiceId: 'day_riddle_1',
    voiceFile: 'day_riddle_1.mp3',
  },
  {
    id: 'mr_2',
    order: 2,
    landmarkBn: 'ফুলের বাজার চত্বর',
    questionBn: 'কাঁচা হলে খাই, পাকলে ফেলে দিই—কী বলো তো?',
    optionsBn: ['পেয়ারা', 'বাঁশ', 'আম', 'বেল'],
    correctIndex: 1,
    hintBn: 'কচি ডাঁটা রান্না হয়, বড় হলে ঘর বানায়!',
    x: 48,
    z: -16,
    rewardTaka: 300,
    voiceId: 'day_riddle_2',
    voiceFile: 'day_riddle_2.mp3',
  },
  {
    id: 'mr_3',
    order: 3,
    landmarkBn: 'ইস্কুলের গেট',
    questionBn: 'চার পায়ে বসে থাকে, তবু কখনো হাঁটে না—সে কে?',
    optionsBn: ['কুকুর', 'গরু', 'চেয়ার', 'বিড়াল'],
    correctIndex: 2,
    hintBn: 'ক্লাসরুম বা দোকানে সবাই এটার ওপর বসে!',
    x: 48,
    z: 16,
    rewardTaka: 350,
    voiceId: 'day_riddle_3',
    voiceFile: 'day_riddle_3.mp3',
  },
  {
    id: 'mr_4',
    order: 4,
    landmarkBn: 'পুকুরপাড়ের রাস্তা',
    questionBn: 'তিন অক্ষরে নাম তার, জলে ভাসে আর মাঝখানে কাটলে গাছ হয়—কী?',
    optionsBn: ['কলম', 'পানকৌড়ি', 'নৌকা', 'জাহাজ'],
    correctIndex: 2,
    hintBn: 'নদী পার হওয়ার জন্য কাঠ দিয়ে বানানো হয়!',
    x: 16,
    z: 48,
    rewardTaka: 350,
    voiceId: 'day_riddle_4',
    voiceFile: 'day_riddle_4.mp3',
  },
  {
    id: 'mr_5',
    order: 5,
    landmarkBn: 'রিকশা স্ট্যান্ড মোড়',
    questionBn: 'মুখে দাঁত নেই, তবু দিনে-রাতে সবকিছু খায়—কী বলো তো?',
    optionsBn: ['আগুন', 'নদী', 'পাহাড়', 'মেঘ'],
    correctIndex: 0,
    hintBn: 'কাঠ, পাতা যা-ই দিই সব জ্বালিয়ে শেষ করে দেয়!',
    x: -48,
    z: 48,
    rewardTaka: 400,
    voiceId: 'day_riddle_5',
    voiceFile: 'day_riddle_5.mp3',
  },
];

export const SISTER_MORNING_SPOT = {
  nameBn: 'শিশু পার্কের গেট',
  x: -48,
  z: -48,
};

export const FOOD_STALLS: FoodStallDef[] = [
  { id: 'food_tea', nameBn: 'মামার চা-সিঙ্গারা', itemBn: 'চা ও সিঙ্গারা', costTaka: 40, energyGain: 32, color: 0xe68a2e, x: -9, z: -22 },
  { id: 'food_fuchka', nameBn: 'বটতলার ফুচকা', itemBn: 'ঝাল ফুচকা', costTaka: 60, energyGain: 42, color: 0xd94b6b, x: 22, z: -9 },
  { id: 'food_jhalmuri', nameBn: 'রহিমের ঝালমুড়ি', itemBn: 'ঝালমুড়ি', costTaka: 30, energyGain: 26, color: 0x3da86e, x: 22, z: 22 },
  { id: 'food_juice', nameBn: 'আখের শরবত', itemBn: 'ঠাণ্ডা শরবত', costTaka: 50, energyGain: 38, color: 0x3d95cf, x: -22, z: 22 },
  { id: 'food_paratha', nameBn: 'সকালের পরোটা', itemBn: 'ডিম পরোটা', costTaka: 70, energyGain: 50, color: 0xe0a53d, x: -42, z: 9 },
];

export const VEHICLE_SPAWNS: VehicleSpawnDef[] = [
  { id: 'veh_rick_1', kind: 'rickshaw', occupied: false, color: 0x229954, x: -12, z: -13, yaw: 0 },
  { id: 'veh_rick_2', kind: 'rickshaw', occupied: true, color: 0xd94058, x: 12, z: -16, yaw: Math.PI / 2 },
  { id: 'veh_car_1', kind: 'car', occupied: false, color: 0x2e86de, x: -16, z: 2, yaw: 0 },
  { id: 'veh_car_2', kind: 'car', occupied: true, color: 0xf0a500, x: 44, z: -16, yaw: 0 },
  { id: 'veh_rick_3', kind: 'rickshaw', occupied: true, color: 0x1e8bc3, x: 16, z: 38, yaw: Math.PI },
  { id: 'veh_car_3', kind: 'car', occupied: true, color: 0xe74c3c, x: -38, z: 48, yaw: Math.PI / 2 },
  { id: 'veh_car_4', kind: 'car', occupied: false, color: 0xf5f6fa, x: 48, z: 44, yaw: Math.PI },
  { id: 'veh_rick_4', kind: 'rickshaw', occupied: false, color: 0x9b59b6, x: -48, z: -12, yaw: 0 },
];

export const CASH_SPOTS: CashPickupDef[] = [
  { id: 'cash_1', amount: 200, x: 0, z: -16 },
  { id: 'cash_2', amount: 250, x: 32, z: -16 },
  { id: 'cash_3', amount: 200, x: 48, z: 0 },
  { id: 'cash_4', amount: 300, x: 32, z: 48 },
  { id: 'cash_5', amount: 250, x: -16, z: 48 },
  { id: 'cash_6', amount: 200, x: -48, z: 16 },
];

export const BRIBE_COST_TAKA = 500;
