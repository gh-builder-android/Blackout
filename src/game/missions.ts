import { WorldPoint } from './levels';

export type MissionTimeOfDay = 'night' | 'dusk' | 'day';
export type MissionNpcKind = 'mother' | 'shopkeeper' | 'oldman' | 'rickshaw' | 'grandma' | 'guard';

export interface MissionObjective {
  id: string;
  labelBn: string;
  actionLabel: string; // English button label
  x: number;
  z: number;
  dialogueId: string;
  requiresAllPrevious?: boolean;
  kind: 'npc' | 'spot' | 'item';
  markerColor: number;
}

export interface MissionConfig {
  id: number; // 1, 2, 3
  titleBn: string;
  subtitleBn: string;
  timeOfDay: MissionTimeOfDay;
  spawn: WorldPoint;
  teaStallPos: WorldPoint;
  pondPos: WorldPoint;
  bazarPos: WorldPoint;
  hasDogs: boolean;
  hasBattery: boolean;
  drainPerSecond: number;
  houses: Array<{ x: number; z: number; w: number; d: number; rotY: number; warm: boolean }>;
  trees: Array<{ x: number; z: number; kind: 'mango' | 'banana'; scale: number }>;
  lamps: Array<{ x: number; z: number }>;
  benches: Array<{ x: number; z: number; rotY: number }>;
  rickshaws: Array<{ x: number; z: number; rotY: number }>;
  npcs: Array<{ id: string; kind: MissionNpcKind; labelBn: string; x: number; z: number; lineId: string }>;
  dogs: Array<{ homeX: number; homeZ: number; patrolX: number; patrolZ: number; sleeping: boolean }>;
  objectives: MissionObjective[];
  introLines: string[];
  completeLine: string;
}

// Shared spacious Bangladeshi neighborhood courtyard layout (48m x 48m walkable world)
const BASE_HOUSES: MissionConfig['houses'] = [
  // North-West homes (Home Courtyard near Mother)
  { x: -16, z: -15, w: 6.2, d: 5.0, rotY: 0, warm: true },
  { x: -8.5, z: -16.5, w: 5.8, d: 4.8, rotY: 0, warm: false },
  // North-East homes
  { x: 11, z: -16.2, w: 6.4, d: 5.2, rotY: 0, warm: true },
  { x: 19, z: -13.5, w: 5.4, d: 4.8, rotY: -Math.PI / 2, warm: false },
  // West edge row
  { x: -19, z: -4, w: 5.4, d: 6.0, rotY: Math.PI / 2, warm: true },
  { x: -18.5, z: 8, w: 5.6, d: 5.8, rotY: Math.PI / 2, warm: false },
  // East edge row
  { x: 19.2, z: 1.5, w: 5.4, d: 5.8, rotY: -Math.PI / 2, warm: true },
  { x: 18.6, z: 12.2, w: 5.6, d: 5.2, rotY: -Math.PI / 2, warm: false },
  // South border homes
  { x: -12.5, z: 18.2, w: 6.2, d: 5.0, rotY: Math.PI, warm: false },
  { x: 2, z: 18.8, w: 6.4, d: 5.0, rotY: Math.PI, warm: true },
  { x: 12.5, z: 18.0, w: 5.8, d: 4.8, rotY: Math.PI, warm: false },
];

const BASE_TREES: MissionConfig['trees'] = [
  { x: -13.5, z: -9.5, kind: 'mango', scale: 1.15 },
  { x: 5.5, z: -13.0, kind: 'banana', scale: 1.05 },
  { x: 15.0, z: -9.0, kind: 'mango', scale: 1.1 },
  { x: -13.2, z: 11.5, kind: 'mango', scale: 1.2 },
  { x: 13.5, z: 7.5, kind: 'banana', scale: 1.0 },
  { x: 7.5, z: 13.8, kind: 'mango', scale: 1.05 },
  { x: -2.0, z: 13.5, kind: 'banana', scale: 0.95 },
  { x: -14.5, z: 2.5, kind: 'banana', scale: 1.05 },
  { x: 14.8, z: -2.5, kind: 'banana', scale: 1.0 },
];

const BASE_LAMPS: MissionConfig['lamps'] = [
  { x: -5.5, z: -6.5 },
  { x: 5.5, z: -6.5 },
  { x: -6.0, z: 5.5 },
  { x: 6.5, z: 5.5 },
  { x: 0, z: 12.5 },
];

const BASE_BENCHES: MissionConfig['benches'] = [
  { x: -5.2, z: 1.5, rotY: Math.PI / 2 },
  { x: 9.5, z: 3.5, rotY: Math.PI },
  { x: -10.8, z: -11.5, rotY: 0 },
];

const BASE_RICKSHAWS: MissionConfig['rickshaws'] = [
  { x: 10.5, z: -3.2, rotY: 0.5 },
  { x: -10.5, z: 8.5, rotY: -0.7 },
  { x: 1.8, z: 11.5, rotY: 1.4 },
];

export const OPEN_WORLD_MISSIONS: MissionConfig[] = [
  {
    id: 1,
    titleBn: 'মিশন ১ · মায়ের জন্য ওষুধ',
    subtitleBn: 'রাতে ছোট বোন মিতুকে সাথে নিয়ে বাজার থেকে ওষুধ এনে মাকে দাও',
    timeOfDay: 'night',
    spawn: { x: -10.5, z: -9.5 },
    teaStallPos: { x: 0, z: -8.2 },
    pondPos: { x: -8.0, z: 5.5 },
    bazarPos: { x: 11.2, z: 2.8 },
    hasDogs: true,
    hasBattery: true,
    drainPerSecond: 0.24,
    houses: BASE_HOUSES,
    trees: BASE_TREES,
    lamps: BASE_LAMPS,
    benches: BASE_BENCHES,
    rickshaws: BASE_RICKSHAWS,
    npcs: [
      { id: 'm1_mom', kind: 'mother', labelBn: 'মা', x: -12.4, z: -11.4, lineId: 'm1_mom_wait' },
      { id: 'm1_rick', kind: 'rickshaw', labelBn: 'রিকশাওয়ালা', x: 9.0, z: -2.0, lineId: 'npc_rickshaw_clue' },
      { id: 'm1_old', kind: 'oldman', labelBn: 'বয়স্ক চাচা', x: -3.8, z: 10.2, lineId: 'm2_lantern_got' },
    ],
    dogs: [
      { homeX: 6.2, homeZ: 1.5, patrolX: 9.5, patrolZ: 6.2, sleeping: false },
    ],
    objectives: [
      {
        id: 'm1_tea',
        labelBn: 'মামার চায়ের দোকানে মোমবাতি নাও',
        actionLabel: 'Talk',
        x: 0,
        z: -6.2,
        dialogueId: 'm1_tea_tip',
        kind: 'npc',
        markerColor: 0xffc857,
      },
      {
        id: 'm1_med',
        labelBn: 'বাজার থেকে মায়ের ওষুধ সংগ্রহ করো',
        actionLabel: 'Pick Up',
        x: 11.2,
        z: 4.5,
        dialogueId: 'm1_med_found',
        kind: 'item',
        markerColor: 0x5be39d,
      },
      {
        id: 'm1_return',
        labelBn: 'মিতুকে নিয়ে মায়ের কাছে ফিরে যাও',
        actionLabel: 'Give',
        x: -12.4,
        z: -10.8,
        dialogueId: 'm1_complete',
        requiresAllPrevious: true,
        kind: 'npc',
        markerColor: 0xff8fab,
      },
    ],
    introLines: ['m1_intro_bro', 'm1_intro_sis'],
    completeLine: 'm1_complete',
  },
  {
    id: 2,
    titleBn: 'মিশন ২ · পাড়ার সন্ধ্যার উৎসব',
    subtitleBn: 'গোধূলি বেলায় মিতুকে সাথে নিয়ে ৩টি উপহার জোগাড় করে উঠোন সাজাও',
    timeOfDay: 'dusk',
    spawn: { x: -10.0, z: -9.0 },
    teaStallPos: { x: 0, z: -8.2 },
    pondPos: { x: -8.0, z: 5.5 },
    bazarPos: { x: 11.2, z: 2.8 },
    hasDogs: false,
    hasBattery: true,
    drainPerSecond: 0.16,
    houses: BASE_HOUSES,
    trees: BASE_TREES,
    lamps: BASE_LAMPS,
    benches: BASE_BENCHES,
    rickshaws: BASE_RICKSHAWS,
    npcs: [
      { id: 'm2_mom', kind: 'mother', labelBn: 'মা', x: -12.4, z: -11.4, lineId: 'm1_mom_wait' },
      { id: 'm2_rick', kind: 'rickshaw', labelBn: 'রিকশাওয়ালা', x: 9.0, z: -2.0, lineId: 'm2_bell_got' },
      { id: 'm2_old', kind: 'oldman', labelBn: 'বয়স্ক চাচা', x: -3.2, z: 10.6, lineId: 'm2_lantern_got' },
    ],
    dogs: [],
    objectives: [
      {
        id: 'm2_bell',
        labelBn: 'রিকশাওয়ালা মামার থেকে রঙিন বেল নাও',
        actionLabel: 'Talk',
        x: 9.0,
        z: -2.0,
        dialogueId: 'm2_bell_got',
        kind: 'npc',
        markerColor: 0xffb703,
      },
      {
        id: 'm2_tea',
        labelBn: 'মামার চায়ের দোকান থেকে নাস্তা নাও',
        actionLabel: 'Talk',
        x: 0,
        z: -6.2,
        dialogueId: 'm2_tea_got',
        kind: 'npc',
        markerColor: 0x6ce5a3,
      },
      {
        id: 'm2_lantern',
        labelBn: 'বয়স্ক চাচার থেকে হারিকেন নাও',
        actionLabel: 'Talk',
        x: -3.2,
        z: 10.6,
        dialogueId: 'm2_lantern_got',
        kind: 'npc',
        markerColor: 0xff9f68,
      },
      {
        id: 'm2_return',
        labelBn: 'সব নিয়ে মায়ের কাছে ফিরে যাও',
        actionLabel: 'Give',
        x: -12.4,
        z: -10.8,
        dialogueId: 'm2_complete',
        requiresAllPrevious: true,
        kind: 'npc',
        markerColor: 0xff8fab,
      },
    ],
    introLines: ['m2_intro_bro'],
    completeLine: 'm2_complete',
  },
  {
    id: 3,
    titleBn: 'মিশন ৩ · দিনের বেলার পাড়া ভ্রমণ',
    subtitleBn: 'ঝলমলে সকালে মিতুর হাত ধরে পুকুরঘাট, বাজার ও চায়ের দোকান ঘুরে দেখো',
    timeOfDay: 'day',
    spawn: { x: -10.0, z: -9.0 },
    teaStallPos: { x: 0, z: -8.2 },
    pondPos: { x: -8.0, z: 5.5 },
    bazarPos: { x: 11.2, z: 2.8 },
    hasDogs: false,
    hasBattery: false,
    drainPerSecond: 0,
    houses: BASE_HOUSES,
    trees: BASE_TREES,
    lamps: BASE_LAMPS,
    benches: BASE_BENCHES,
    rickshaws: BASE_RICKSHAWS,
    npcs: [
      { id: 'm3_mom', kind: 'mother', labelBn: 'মা', x: -12.4, z: -11.4, lineId: 'm3_complete' },
      { id: 'm3_rick', kind: 'rickshaw', labelBn: 'রিকশাওয়ালা', x: 9.0, z: -2.0, lineId: 'npc_rickshaw_clue' },
      { id: 'm3_old', kind: 'oldman', labelBn: 'বয়স্ক চাচা', x: -3.2, z: 10.6, lineId: 'm3_oldman_story' },
    ],
    dogs: [],
    objectives: [
      {
        id: 'm3_pond',
        labelBn: 'পুকুরঘাটে শাপলা ফুল ও মাছ দেখো',
        actionLabel: 'Explore',
        x: -3.6,
        z: 5.5,
        dialogueId: 'm3_pond_visit',
        kind: 'spot',
        markerColor: 0x4cc9f0,
      },
      {
        id: 'm3_bazar',
        labelBn: 'ফলের দোকান থেকে আম ও কলা নাও',
        actionLabel: 'Pick Up',
        x: 11.2,
        z: 4.5,
        dialogueId: 'm3_bazar_visit',
        kind: 'item',
        markerColor: 0xffc300,
      },
      {
        id: 'm3_tea',
        labelBn: 'মামার চায়ের দোকানে নাস্তা করো',
        actionLabel: 'Talk',
        x: 0,
        z: -6.2,
        dialogueId: 'm3_tea_visit',
        kind: 'npc',
        markerColor: 0x5be39d,
      },
      {
        id: 'm3_oldman',
        labelBn: 'বয়স্ক চাচার গল্প শোনো',
        actionLabel: 'Talk',
        x: -3.2,
        z: 10.6,
        dialogueId: 'm3_oldman_story',
        kind: 'npc',
        markerColor: 0xffad60,
      },
      {
        id: 'm3_return',
        labelBn: 'সব নিয়ে মায়ের কাছে বাড়ি ফেরো',
        actionLabel: 'Finish',
        x: -12.4,
        z: -10.8,
        dialogueId: 'm3_complete',
        requiresAllPrevious: true,
        kind: 'npc',
        markerColor: 0xff8fab,
      },
    ],
    introLines: ['m3_intro_bro', 'm3_intro_sis'],
    completeLine: 'm3_complete',
  },
];

export function getMissionConfig(missionId: number): MissionConfig {
  return OPEN_WORLD_MISSIONS.find((m) => m.id === missionId) || OPEN_WORLD_MISSIONS[0];
}
