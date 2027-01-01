import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudRain,
  Compass,
  Flame,
  Flashlight,
  FlashlightOff,
  Footprints,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { MiniRadar } from './components/MiniRadar';
import { VirtualJoystick } from './components/VirtualJoystick';
import { LEVEL_CONFIGS } from './game/levels';
import { CAMERA_LABELS_BN, HudSnapshot, LoadsheddingEngine } from './game/LoadsheddingEngine';
import { OPEN_WORLD_MISSIONS } from './game/missions';
import { DEFAULT_SETTINGS, GraphicsQuality } from './game/progress';

function formatBanglaNumber(n: number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(Math.floor(n)).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function formatTimeBn(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${formatBanglaNumber(m)}:${rem < 10 ? '০' : ''}${formatBanglaNumber(rem)}`;
}

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string; descBn: string }> = [
  { id: 'low', label: 'Low', descBn: 'ফাস্ট (হালকা ফোন)' },
  { id: 'medium', label: 'Medium', descBn: 'ব্যালেন্সড' },
  { id: 'high', label: 'High', descBn: 'হাই কোয়ালিটি' },
];

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'levels',
  levelId: 1,
  levelTitleBn: LEVEL_CONFIGS[0].titleBn,
  taskTitleBn: LEVEL_CONFIGS[0].taskTitleBn,
  riddleBn: LEVEL_CONFIGS[0].riddleBn,
  missionId: null,
  missionTitleBn: '',
  missionTimeOfDay: 'night',
  missionObjectivesTotal: 0,
  missionObjectivesDone: 0,
  missionCurrentGoalBn: '',
  hasBattery: true,
  cameraMode: 'third',
  battery: 18,
  torchOn: true,
  running: false,
  candlesCount: 0,
  candleActive: false,
  candleSecondsLeft: 0,
  powerComebackSeconds: 0,
  isRaining: false,
  dogChasing: false,
  timeRemaining: null,
  elapsedSeconds: 0,
  chargeUsed: false,
  clueText: null,
  itemsTotal: 1,
  itemsCollected: 0,
  taskActive: true,
  nearbyAction: null,
  gameOverReason: null,
  muted: false,
  subtitle: null,
  progress: { unlockedLevel: 1, completedLevels: [], bestTimes: {}, bestStars: {} },
  settings: { ...DEFAULT_SETTINGS },
  unlockedNextLevel: false,
  earnedStars: 0,
  playerYaw: 0,
  radarMarkers: [],
  radarWalls: [],
};

function StarRow({ count, size = 'sm' }: { count: number; size?: 'sm' | 'lg' }) {
  const cls = size === 'lg' ? 'h-7 w-7' : 'h-3.5 w-3.5';
  return (
    <div className="flex items-center justify-center gap-0.5" aria-label={`${count} stars`}>
      {[1, 2, 3].map((i) => (
        <Star
          key={i}
          className={`${cls} ${i <= count ? 'fill-[#ffd15c] text-[#ffd15c]' : 'text-[#4c5568]'}`}
        />
      ))}
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<LoadsheddingEngine | null>(null);
  const swipePointerIdRef = useRef<number | null>(null);
  const mouseDraggingRef = useRef(false);
  const swipeLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [selectTab, setSelectTab] = useState<'levels' | 'missions'>('levels');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new LoadsheddingEngine(mountRef.current, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global mouse drag listener so dragging with mouse anywhere on screen rotates the camera smoothly
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!mouseDraggingRef.current) return;
      const dx = e.clientX - swipeLastRef.current.x;
      const dy = e.clientY - swipeLastRef.current.y;
      swipeLastRef.current = { x: e.clientX, y: e.clientY };
      engineRef.current?.rotateCamera(dx * 0.0068, dy * 0.0034);
    };
    const onMouseUp = () => {
      mouseDraggingRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onMouseUp);
    };
  }, []);

  const handleSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing') return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      mouseDraggingRef.current = true;
      swipeLastRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    if (swipePointerIdRef.current !== null) return;
    swipePointerIdRef.current = e.pointerId;
    swipeLastRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return; // handled globally by window mousemove
    if (swipePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - swipeLastRef.current.x;
    const dy = e.clientY - swipeLastRef.current.y;
    swipeLastRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.rotateCamera(dx * 0.0068, dy * 0.0032);
  };

  const handleSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      mouseDraggingRef.current = false;
      return;
    }
    if (swipePointerIdRef.current !== e.pointerId) return;
    swipePointerIdRef.current = null;
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredLevels = q
    ? LEVEL_CONFIGS.filter(
        (cfg) =>
          String(cfg.id).includes(q) ||
          cfg.titleBn.toLowerCase().includes(q) ||
          cfg.taskTitleBn.toLowerCase().includes(q)
      )
    : LEVEL_CONFIGS;
  const filteredMissions = q
    ? OPEN_WORLD_MISSIONS.filter(
        (m) =>
          String(m.id).includes(q) ||
          m.titleBn.toLowerCase().includes(q) ||
          m.subtitleBn.toLowerCase().includes(q)
      )
    : OPEN_WORLD_MISSIONS;

  const batteryPct = Math.max(0, Math.round(hud.battery));
  const batteryColor = batteryPct <= 5 ? '#ef5350' : batteryPct <= 11 ? '#f5a623' : '#f2c96b';
  const hasCandleOption = hud.candlesCount > 0 || hud.candleSecondsLeft > 0 || hud.candleActive;

  return (
    <div className="relative h-[100dvh] max-h-[100dvh] w-full max-w-[100vw] overflow-hidden bg-[#070a12] text-[#f3efe6]">
      {/* Isolated 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Full-screen camera look drag/swipe zone (mouse + touch) */}
      {hud.phase === 'playing' && (
        <div
          onPointerDown={handleSwipeDown}
          onPointerMove={handleSwipeMove}
          onPointerUp={handleSwipeUp}
          onPointerCancel={handleSwipeUp}
          className="touch-none absolute inset-0 z-10 cursor-grab active:cursor-grabbing"
        />
      )}

      {/* TITLE SCREEN — positioned cleanly at top & bottom inside 100dvh so tea stall banner shines clearly in center! */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex w-full max-w-full flex-col items-center justify-between overflow-hidden safe-top safe-bottom safe-left safe-right px-3 sm:px-5">
          <div className="mt-1 sm:mt-4 title-compact flex w-full max-w-md flex-col items-center text-center">
            <h1
              className="break-words text-3xl sm:text-5xl font-bold tracking-wide text-[#fff4d6]"
              style={{ textShadow: '0 4px 24px rgba(0,0,0,0.92), 0 0 18px rgba(255, 165, 65, 0.35)' }}
            >
              লোডশেডিং
            </h1>
            <p
              className="mt-1 max-w-[92vw] break-words text-[11px] sm:text-sm leading-snug text-[#f0e3c6]/95"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}
            >
              অন্ধকার পাড়ার ১০ রাতে হারিয়ে যাওয়া ছোট বোন মিতুকে খুঁজে আনো
            </p>
          </div>

          <div className="mb-1.5 sm:mb-6 title-actions-compact flex w-full max-w-sm flex-col items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[44px] sm:min-h-[50px] min-w-[132px] sm:min-w-[170px] flex-1 max-w-[196px] cursor-pointer rounded-xl border border-[#ffd88a]/85 bg-[#d98a2b] px-5 sm:px-8 py-2 text-base sm:text-lg font-bold tracking-wider text-[#140e06] shadow-[0_8px_28px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,244,214,0.45)] transition-transform active:scale-95 hover:bg-[#ea9b3a]"
              >
                Start
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex min-h-[44px] sm:min-h-[50px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#f2c16b]/45 bg-[#0d1424]/92 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-[#f3efe6] shadow-lg transition-transform active:scale-95 hover:border-[#f2c16b]"
              >
                <Settings className="h-4 w-4 shrink-0 text-[#f2c96b]" />
                <span>Settings</span>
              </button>
            </div>
            <p
              className="max-w-[94vw] break-words text-center text-[10px] sm:text-xs leading-tight text-[#dfd7c8]/92"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
            >
              বাম পাশে হাঁটা · ডান পাশে ঘুরিয়ে দেখা · সাউন্ড ও ভয়েস সেটিংসে বদলাতে পারবে
            </p>
          </div>
        </div>
      )}

      {/* LEVEL & OPEN-WORLD MISSION SELECT */}
      {hud.phase === 'level_select' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060911]/88 px-2.5 sm:px-5 safe-top safe-bottom safe-left safe-right">
          <div className="modal-enter flex max-h-[92dvh] w-full max-w-4xl flex-col rounded-2xl border border-[#f2c16b]/32 bg-[#0d1320]/97 p-3 sm:p-6 shadow-2xl">
            <div className="mb-2.5 flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="break-words text-base sm:text-2xl font-bold leading-tight text-[#fff1cc]">
                  {selectTab === 'levels' ? 'লোডশেডিং — লেভেল ১–১০' : 'ওপেন ওয়ার্ল্ড মিশন'}
                </h2>
                <p className="mt-0.5 break-words text-[10.5px] sm:text-xs leading-snug text-[#cfc6b4]">
                  {selectTab === 'levels'
                    ? `একটা লেভেল জিতলে পরেরটা খুলবে (${formatBanglaNumber(hud.progress.completedLevels.length)}/১০ সম্পন্ন)`
                    : 'রাত, গোধূলি ও সকালের পাড়ায় মিতু তোমার সাথে ঘুরবে'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {selectTab === 'levels' && (
                  <span className="hidden sm:inline-flex shrink-0 rounded-lg border border-[#f2c16b]/30 bg-[#182032] px-2 py-1 text-[10.5px] font-semibold text-[#f2c96b] tabular-nums">
                    খোলা: {formatBanglaNumber(hud.progress.unlockedLevel)}/১০
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Settings"
                  className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#f2c16b]/35 bg-[#182032] px-2.5 text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b] active:scale-95"
                >
                  <Settings className="h-3.5 w-3.5 text-[#f2c96b]" />
                  <span className="hidden sm:inline">Settings</span>
                </button>
              </div>
            </div>

            {/* Tabs + Search Filter Bar (super handy in landscape & portrait) */}
            <div className="mb-2.5 flex w-full flex-wrap items-center gap-2">
              <div className="flex flex-1 sm:flex-none items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectTab('levels')}
                  className={`min-h-[38px] flex-1 sm:flex-none cursor-pointer rounded-xl border px-3 sm:px-5 text-xs sm:text-sm font-bold transition-colors active:scale-95 ${
                    selectTab === 'levels'
                      ? 'border-[#ffd88a] bg-[#d98a2b] text-[#140e06] shadow-[inset_0_1px_0_rgba(255,244,214,0.45)]'
                      : 'border-[#f2c16b]/30 bg-[#151c2c] text-[#dfd7c8] hover:border-[#f2c16b]/70'
                  }`}
                >
                  Levels 1–10
                </button>
                <button
                  type="button"
                  onClick={() => setSelectTab('missions')}
                  className={`min-h-[38px] flex-1 sm:flex-none cursor-pointer rounded-xl border px-3 sm:px-5 text-xs sm:text-sm font-bold transition-colors active:scale-95 ${
                    selectTab === 'missions'
                      ? 'border-[#8be3b5] bg-[#3ca370] text-[#06140d] shadow-[inset_0_1px_0_rgba(220,255,235,0.4)]'
                      : 'border-[#f2c16b]/30 bg-[#151c2c] text-[#dfd7c8] hover:border-[#f2c16b]/70'
                  }`}
                >
                  Open World
                </button>
              </div>
              <label className="relative flex w-full sm:w-52 sm:ml-auto items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#f2c96b]/80" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="খুঁজুন (নম্বর বা নাম)..."
                  aria-label="Search levels or missions"
                  className="h-[38px] w-full rounded-xl border border-[#f2c16b]/30 bg-[#0b101b] pl-8 pr-7 text-xs text-[#f3efe6] placeholder:text-[#8f98a8] focus:border-[#f2c16b] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[#a9b2c2] hover:text-[#fff1cc]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>
            </div>

            {hud.subtitle && (
              <div className="mb-3 rounded-lg border border-[#f2c16b]/25 bg-[#080c15]/90 px-3 py-1.5 text-center text-xs text-[#f5eedf]">
                <span className="font-semibold text-[#8fc4ff]">{hud.subtitle.speakerLabel}: </span>
                <span>{hud.subtitle.text}</span>
              </div>
            )}

            {selectTab === 'levels' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-2.5 overflow-y-auto pr-0.5">
                {filteredLevels.map((cfg) => {
                  const unlocked = cfg.id <= hud.progress.unlockedLevel;
                  const completed = hud.progress.completedLevels.includes(cfg.id);
                  const best = hud.progress.bestTimes[cfg.id];
                  const stars = hud.progress.bestStars[cfg.id] || 0;
                  return (
                    <div
                      key={cfg.id}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 sm:p-3 transition-colors ${
                        !unlocked
                          ? 'border-[#333c4f]/50 bg-[#0b0f18]/75 opacity-60'
                          : completed
                            ? 'border-[#5cc48f]/55 bg-[#10201a]/90'
                            : 'border-[#f2c16b]/40 bg-[#151b29]/92 hover:border-[#f2c16b]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-bold text-[#fff4d6] tabular-nums">
                            লেভেল {formatBanglaNumber(cfg.id)}
                          </span>
                          {!unlocked ? (
                            <Lock className="h-3.5 w-3.5 text-[#8791a4]" />
                          ) : completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#63d49b]" />
                          ) : (
                            <span className="text-[10px] font-semibold text-[#f2c96b] tabular-nums">
                              {formatBanglaNumber(cfg.initialBattery)}%
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#d4cbb8]">
                          {cfg.taskTitleBn}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#aeb6c6] tabular-nums">
                          <span>{formatBanglaNumber(cfg.gridSize)}×{formatBanglaNumber(cfg.gridSize)}</span>
                          {cfg.teaStallCharge > 0 && <span>+{formatBanglaNumber(cfg.teaStallCharge)}%</span>}
                          {cfg.hasRain && <CloudRain className="h-3 w-3 text-[#8dc2ff]" />}
                          {cfg.timeLimitSeconds !== null && <span>{formatTimeBn(cfg.timeLimitSeconds)}</span>}
                        </div>
                        {completed && (
                          <div className="mt-1.5 flex items-center justify-between gap-1">
                            <StarRow count={stars} />
                            {best !== undefined && (
                              <span className="text-[10px] text-[#6ed4a0] tabular-nums">{formatTimeBn(best)}</span>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => engineRef.current?.startLevel(cfg.id)}
                        className={`mt-2.5 min-h-[38px] w-full rounded-lg text-xs font-bold tracking-wide transition-transform ${
                          !unlocked
                            ? 'cursor-not-allowed bg-[#1f2633] text-[#7b8494]'
                            : completed
                              ? 'cursor-pointer bg-[#42a373] text-[#07150e] hover:bg-[#52b886] active:scale-95'
                              : 'cursor-pointer bg-[#d98a2b] text-[#140e06] hover:bg-[#e89b3b] active:scale-95'
                        }`}
                      >
                        {unlocked ? `Play ${cfg.id}` : 'Locked'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 overflow-y-auto pr-1">
                {filteredMissions.map((m) => {
                  const isDay = m.timeOfDay === 'day';
                  const isDusk = m.timeOfDay === 'dusk';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                        isDay
                          ? 'border-[#8fd6ff]/55 bg-[#122633]/90 hover:border-[#b7e7ff]'
                          : isDusk
                            ? 'border-[#ffad70]/50 bg-[#241826]/90 hover:border-[#ffc794]'
                            : 'border-[#f2c16b]/45 bg-[#141b2c]/90 hover:border-[#ffd88a]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              isDay
                                ? 'bg-[#ffe68a] text-[#2b1e00]'
                                : isDusk
                                  ? 'bg-[#ff9f68] text-[#291103]'
                                  : 'bg-[#25324f] text-[#dbe8ff]'
                            }`}
                          >
                            {isDay ? (
                              <>
                                <Sun className="h-3 w-3" /> সকাল
                              </>
                            ) : isDusk ? (
                              <>
                                <Sunset className="h-3 w-3" /> গোধূলি
                              </>
                            ) : (
                              <>
                                <Moon className="h-3 w-3" /> রাত
                              </>
                            )}
                          </span>
                          <span className="text-[10px] font-semibold text-[#d2c8b6] tabular-nums">
                            {formatBanglaNumber(m.objectives.length)}টি কাজ
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[#fff5d8]">{m.titleBn}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#d9d0be]">{m.subtitleBn}</p>
                        <p className="mt-2 text-[11px] text-[#a9c5b4]">
                          {isDay ? 'টর্চ/চার্জের চিন্তা নেই · পুকুরঘাট, বাজার ও পাড়া ভ্রমণ' : 'ছোট বোন মিতু তোমার সাথে হাঁটবে'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => engineRef.current?.startMission(m.id)}
                        className={`mt-4 min-h-[42px] w-full cursor-pointer rounded-lg text-sm font-bold tracking-wide transition-transform active:scale-95 ${
                          isDay
                            ? 'bg-[#ffd15c] text-[#1f1603] hover:bg-[#ffdc80]'
                            : isDusk
                              ? 'bg-[#f58a42] text-[#1c0c02] hover:bg-[#ff9d5c]'
                              : 'bg-[#46a877] text-[#07150e] hover:bg-[#57bc8a]'
                        }`}
                      >
                        Play
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD — mobile-safe sizing so no button ever overflows */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex w-full flex-col justify-between safe-top safe-bottom safe-left safe-right hud-compact-top hud-compact-bottom overflow-hidden">
          {/* Top Bar + Compact Subtitle Strip tucked underneath */}
          <div className="flex w-full min-w-0 flex-col gap-1.5">
            <div className="flex w-full min-w-0 items-start justify-between gap-1.5 sm:gap-2">
              {/* Left cluster: Battery + Level + Timer + Task + Power/Rain */}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="inline-flex w-fit max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border border-[#f2c16b]/30 bg-[#080d17]/90 px-2 py-1 sm:px-3 sm:py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
                  {hud.hasBattery ? (
                    <div className="flex items-center gap-1 whitespace-nowrap">
                      <svg width="22" height="11" viewBox="0 0 28 14" aria-hidden="true" className="shrink-0 sm:h-[13px] sm:w-[26px]">
                        <rect x="1" y="1" width="23" height="12" rx="2.5" fill="none" stroke="#d9d0be" strokeWidth="1.6" />
                        <rect x="25" y="4" width="2" height="6" rx="1" fill="#d9d0be" />
                        <rect x="3" y="3" width={Math.max(1, (batteryPct / 100) * 19)} height="8" rx="1" fill={batteryColor} />
                      </svg>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold tabular-nums ${
                          batteryPct <= 5 ? 'text-[#ff8f87] low-batt-blink' : 'text-[#f3efe6]'
                        }`}
                      >
                        চার্জ {formatBanglaNumber(batteryPct)}%
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 whitespace-nowrap text-[#ffe68a]">
                      <Sun className="h-3.5 w-3.5 shrink-0" />
                      <span className="text-[11px] sm:text-xs font-semibold">সকাল</span>
                    </div>
                  )}

                  <span className="h-3 w-px shrink-0 bg-[#f2c16b]/28" />
                  <span className="whitespace-nowrap text-[11px] sm:text-xs font-bold text-[#f2c96b] tabular-nums">
                    {hud.mode === 'mission' && hud.missionId
                      ? `মিশন ${formatBanglaNumber(hud.missionId)}`
                      : `লেভেল ${formatBanglaNumber(hud.levelId)}`}
                  </span>

                  {hud.timeRemaining !== null && (
                    <>
                      <span className="h-3 w-px shrink-0 bg-[#f2c16b]/28" />
                      <span
                        className={`whitespace-nowrap text-[11px] sm:text-xs font-bold tabular-nums ${
                          hud.timeRemaining < 45 ? 'text-[#ff7870]' : 'text-[#ffe6a8]'
                        }`}
                      >
                        {formatTimeBn(hud.timeRemaining)}
                      </span>
                    </>
                  )}

                  {hud.isRaining && <CloudRain className="h-3.5 w-3.5 shrink-0 text-[#8dc2ff]" />}
                </div>

                {/* Compact Task / Mission Goal / Clue / Event badges */}
                <div className="flex w-full min-w-0 flex-wrap items-center gap-1">
                  <div className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#f2c16b]/26 bg-[#101726]/90 px-2 py-0.5 text-[10.5px] sm:text-xs text-[#ffe3a3] shadow-sm">
                    {hud.mode === 'mission' ? (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#72dc9f]" />
                        <span className="truncate">
                          {hud.missionCurrentGoalBn} ({formatBanglaNumber(hud.missionObjectivesDone)}/{formatBanglaNumber(hud.missionObjectivesTotal)})
                        </span>
                      </>
                    ) : hud.clueText ? (
                      <>
                        <Compass className="h-3 w-3 shrink-0 text-[#f7c85c]" />
                        <span className="truncate">ইঙ্গিত: {hud.clueText}</span>
                      </>
                    ) : hud.itemsCollected >= hud.itemsTotal ? (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#72dc9f]" />
                        <span className="truncate">জিনিস পেয়েছ! চায়ের দোকানে দাও</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#f7c85c]" />
                        <span className="truncate">
                          {hud.taskTitleBn} ({formatBanglaNumber(hud.itemsCollected)}/{formatBanglaNumber(hud.itemsTotal)})
                        </span>
                      </>
                    )}
                  </div>

                  {hud.powerComebackSeconds > 0 && (
                    <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#ffd86b]/60 bg-[#3a2d10]/92 px-2 py-0.5 text-[10.5px] font-semibold text-[#ffe899] tabular-nums">
                      <Zap className="h-3 w-3 text-[#ffd86b]" />
                      <span>কারেন্ট: {formatBanglaNumber(Math.ceil(hud.powerComebackSeconds))} সে.</span>
                    </div>
                  )}

                  {hud.dogChasing && (
                    <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#f06e64]/70 bg-[#401514]/94 px-2 py-0.5 text-[10.5px] font-bold text-[#ffb1aa]">
                      <span>কুকুর আসছে! দৌড়াও!</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right buttons: Camera, Settings, Mute, Pause (bigger crisp touch targets, English labels) */}
              <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleCamera()}
                  title={CAMERA_LABELS_BN[hud.cameraMode]}
                  aria-label="Camera"
                  className="flex h-10 w-10 sm:h-11 sm:w-auto sm:px-3.5 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#f2c16b]/36 bg-[#080d17]/92 text-xs font-semibold text-[#f3efe6] shadow-md transition-transform hover:border-[#f2c16b]/75 active:scale-95"
                >
                  <Camera className="h-[18px] w-[18px] shrink-0 text-[#f2c96b]" />
                  <span className="hidden sm:inline">Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Settings"
                  className="flex h-10 w-10 sm:h-11 sm:w-11 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/36 bg-[#080d17]/92 text-xs font-semibold text-[#f3efe6] shadow-md transition-transform hover:border-[#f2c16b]/75 active:scale-95"
                >
                  <Settings className="h-[18px] w-[18px] shrink-0 text-[#f2c96b]" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  aria-label={hud.muted ? 'Unmute' : 'Mute'}
                  className="flex h-10 w-10 sm:h-11 sm:w-11 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/36 bg-[#080d17]/92 text-xs font-semibold text-[#f3efe6] shadow-md transition-transform hover:border-[#f2c16b]/75 active:scale-95"
                >
                  {hud.muted ? (
                    <VolumeX className="h-[18px] w-[18px] shrink-0 text-[#ef7b73]" />
                  ) : (
                    <Volume2 className="h-[18px] w-[18px] shrink-0 text-[#f2c96b]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label="Pause"
                  className="flex h-10 w-10 sm:h-11 sm:w-auto sm:px-3.5 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#f2c16b]/36 bg-[#080d17]/92 text-xs font-semibold text-[#f3efe6] shadow-md transition-transform hover:border-[#f2c16b]/75 active:scale-95"
                >
                  <Pause className="h-[18px] w-[18px] shrink-0 text-[#f2c96b]" />
                  <span className="hidden sm:inline">Pause</span>
                </button>
              </div>
            </div>

            {/* Compact Live Mini-Map tucked under the top-right buttons — tap to expand */}
            <div className="flex w-full justify-end">
              <MiniRadar
                playerYaw={hud.playerYaw}
                markers={hud.radarMarkers}
                walls={hud.radarWalls}
                size={76}
                maxRange={38}
                onClick={() => setMapExpanded(true)}
              />
            </div>
          </div>

          {/* Bottom Section: Subtitle cleanly above controls on phones (never over character's face or buttons!), dead-center on desktop */}
          <div className="relative flex w-full min-w-0 flex-col gap-1.5">
            {hud.subtitle && (
              <div className="mx-auto w-fit max-w-[min(480px,calc(100vw-20px))] lg:max-w-[min(420px,calc(100vw-540px))] break-words rounded-lg border border-[#f2c16b]/30 bg-[#070b14]/90 px-2.5 py-1 sm:px-3 sm:py-1.5 text-center shadow-lg lg:mb-1 lg:absolute lg:bottom-0 lg:left-1/2 lg:-translate-x-1/2">
                <div className="flex flex-wrap items-center justify-center gap-x-1.5 text-[10px] sm:text-[11px] font-semibold leading-tight">
                  <span
                    className={
                      hud.subtitle.speaker === 'sister'
                        ? 'text-[#ffcf6e]'
                        : hud.subtitle.speaker === 'mother'
                          ? 'text-[#ffa6bf]'
                          : hud.subtitle.speaker === 'shopkeeper' ||
                              hud.subtitle.speaker === 'grandma' ||
                              hud.subtitle.speaker === 'oldman'
                            ? 'text-[#7fd4b3]'
                            : hud.subtitle.speaker === 'guard'
                              ? 'text-[#ffd09e]'
                              : 'text-[#8fc4ff]'
                    }
                  >
                    {hud.subtitle.speakerLabel}
                  </span>
                  {hud.subtitle.hint && <span className="text-[#c8c0af]">· {hud.subtitle.hint}</span>}
                </div>
                <p className="mt-0.5 break-words text-[10.5px] sm:text-xs leading-snug text-[#f7f2e8]">{hud.subtitle.text}</p>
              </div>
            )}

          <div className="flex w-full min-w-0 items-end justify-between gap-2">
            <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />

            <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-1.5">
              {hud.nearbyAction && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerNearbyAction()}
                  className="min-h-[44px] max-w-[58vw] truncate cursor-pointer rounded-xl border border-[#ffe1a0]/85 bg-[#286652]/95 px-4 text-xs sm:text-sm font-bold text-[#fff8e6] shadow-[0_6px_20px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,244,214,0.3)] transition-transform active:scale-95 hover:bg-[#337d65]"
                >
                  {hud.nearbyAction.label}
                </button>
              )}

              <div
                className="text-right text-[10px] sm:text-[11px] font-medium text-[#e0d6c2]/90"
                style={{ textShadow: '0 1px 6px rgba(0,0,0,0.95)' }}
              >
                ক্যামেরা: {CAMERA_LABELS_BN[hud.cameraMode]}
              </div>

              <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {hasCandleOption && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleCandle()}
                      className={`touch-none flex min-h-[46px] min-w-[66px] sm:min-h-[64px] sm:min-w-[82px] cursor-pointer flex-row sm:flex-col items-center justify-center gap-1 sm:gap-0.5 rounded-2xl border px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.55)] transition-transform active:scale-95 ${
                        hud.candleActive
                          ? 'border-[#ffe39a] bg-[#b8671b]/95 text-[#fff8e6] shadow-[0_0_18px_rgba(255,176,66,0.35)]'
                          : 'border-[#f2c16b]/42 bg-[#0a101d]/92 text-[#ebe3d3]'
                      }`}
                    >
                      <Flame className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                      <span className="whitespace-nowrap">
                        {hud.candleActive
                          ? `${Math.ceil(hud.candleSecondsLeft)}s`
                          : `Candle ${hud.candlesCount}`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerSearchHint()}
                    className="touch-none flex min-h-[46px] min-w-[66px] sm:min-h-[64px] sm:min-w-[80px] cursor-pointer flex-row sm:flex-col items-center justify-center gap-1 sm:gap-0.5 rounded-2xl border border-[#72dc9f]/50 bg-[#0d1f1b]/92 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold tracking-wide text-[#c8f7dc] shadow-[0_6px_20px_rgba(0,0,0,0.55)] transition-transform active:scale-95 hover:border-[#8feab6]"
                  >
                    <Search className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                    <span>Search</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleRunning()}
                    aria-pressed={hud.running}
                    className={`touch-none flex min-h-[56px] min-w-[68px] sm:min-h-[64px] sm:min-w-[84px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold tracking-wide shadow-[0_6px_22px_rgba(0,0,0,0.58)] transition-transform active:scale-95 ${
                      hud.running
                        ? 'border-[#80e0ab] bg-[#2c8256]/96 text-[#f4fff8] shadow-[0_0_20px_rgba(92,212,150,0.38)]'
                        : 'border-[#f2c16b]/44 bg-[#0a101d]/92 text-[#ebe3d3]'
                    }`}
                  >
                    <Footprints className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
                    <span>Run</span>
                  </button>

                  {hud.hasBattery && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleTorch()}
                      aria-pressed={hud.torchOn}
                      className={`touch-none flex min-h-[56px] min-w-[72px] sm:min-h-[64px] sm:min-w-[90px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-bold tracking-wide shadow-[0_6px_22px_rgba(0,0,0,0.58)] transition-transform active:scale-95 ${
                        hud.torchOn
                          ? 'border-[#ffe39a] bg-[#d98c2b]/96 text-[#160f05] shadow-[0_0_20px_rgba(244,178,86,0.4),inset_0_1px_0_rgba(255,244,214,0.45)]'
                          : 'border-[#f2c16b]/44 bg-[#0a101d]/92 text-[#ebe3d3]'
                      }`}
                    >
                      {hud.torchOn ? (
                        <Flashlight className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
                      ) : (
                        <FlashlightOff className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
                      )}
                      <span>Torch</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* EXPANDED LIVE MAP MODAL */}
      {mapExpanded && hud.phase === 'playing' && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#04060c]/86 px-4 safe-top safe-bottom"
          onClick={() => setMapExpanded(false)}
        >
          <div
            className="modal-enter flex max-h-[92dvh] w-full max-w-xs flex-col items-center overflow-y-auto rounded-2xl border border-[#f2c16b]/42 bg-[#0d1320] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex w-full items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#fff1cc]">পাড়ার ম্যাপ</h2>
              <button
                type="button"
                onClick={() => setMapExpanded(false)}
                aria-label="Close"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#f2c16b]/30 bg-[#182032] text-[#f3efe6] hover:border-[#f2c16b]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <MiniRadar
              playerYaw={hud.playerYaw}
              markers={hud.radarMarkers}
              walls={hud.radarWalls}
              size={224}
              maxRange={52}
            />

            <div className="mt-3 grid w-full grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-[#e0d8c8]">
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#fff4d6]" />
                <span>তুমি</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#5ce0a0]" />
                <span>চায়ের দোকান</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#ffd86b]" />
                <span>খোঁজার জিনিস</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#ff9ac4]" />
                <span>মিতু</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#7fc4ff]" />
                <span>পাড়ার মানুষ</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#ff665c]" />
                <span>কুকুর</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMapExpanded(false)}
              className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#d98a2b] text-sm font-bold text-[#140e06] hover:bg-[#e89b3b]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#05080f]/84 px-4 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/35 bg-[#0e1422]/97 p-4 sm:p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-bold text-[#fff1cc]">খেলা থামানো হয়েছে</h2>
            <p className="mt-1 text-xs text-[#cbbda4]">{hud.levelTitleBn}</p>
            <p className="mt-2 text-xs text-[#e3d9c3] leading-relaxed">{hud.riddleBn}</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#d98a2b] font-bold text-[#140e06] hover:bg-[#e89b3b] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2c16b]/35 bg-[#161e2f] font-semibold text-[#f3efe6] hover:bg-[#1e2940] active:scale-95"
              >
                <Settings className="h-4 w-4 text-[#f2c96b]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2c16b]/35 bg-[#161e2f] font-semibold text-[#f3efe6] hover:bg-[#1e2940] active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#f2c16b]/20 bg-transparent text-sm font-semibold text-[#cfc6b4] hover:text-[#fff1cc]"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#04060c]/88 px-3.5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/40 bg-[#0e1422] p-4 sm:p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#fff1cc]">সেটিংস</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#f2c16b]/30 bg-[#182032] text-[#f3efe6] hover:border-[#f2c16b]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-4 text-sm">
              {/* Sound On/Off */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#e6dcc6]">সাউন্ড</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.updateSettings({ soundEnabled: !hud.settings.soundEnabled })}
                  className={`min-h-[36px] min-w-[78px] cursor-pointer rounded-lg border px-3 text-xs font-bold ${
                    hud.settings.soundEnabled
                      ? 'border-[#63d49b]/70 bg-[#1d4b37] text-[#e8fff3]'
                      : 'border-[#5a6273] bg-[#1a202c] text-[#aeb6c6]'
                  }`}
                >
                  {hud.settings.soundEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {/* Volume Slider */}
              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-[#d4cbb8]">
                  <span>ভলিউম</span>
                  <span className="tabular-nums">{formatBanglaNumber(Math.round(hud.settings.soundVolume * 100))}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(hud.settings.soundVolume * 100)}
                  onChange={(e) =>
                    engineRef.current?.updateSettings({ soundVolume: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-[#e09934]"
                />
              </div>

              {/* Voice On/Off */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#e6dcc6]">ভয়েস (MP3 সংলাপ)</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.updateSettings({ voiceEnabled: !hud.settings.voiceEnabled })}
                  className={`min-h-[36px] min-w-[78px] cursor-pointer rounded-lg border px-3 text-xs font-bold ${
                    hud.settings.voiceEnabled
                      ? 'border-[#63d49b]/70 bg-[#1d4b37] text-[#e8fff3]'
                      : 'border-[#5a6273] bg-[#1a202c] text-[#aeb6c6]'
                  }`}
                >
                  {hud.settings.voiceEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {/* Graphics Quality */}
              <div>
                <div className="mb-2 text-xs text-[#d4cbb8]">গ্রাফিক্স কোয়ালিটি (মোবাইল পারফরম্যান্স)</div>
                <div className="grid grid-cols-3 gap-2">
                  {QUALITY_OPTIONS.map((opt) => {
                    const active = hud.settings.quality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.updateSettings({ quality: opt.id })}
                        className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-[#ffd88a] bg-[#d98a2b] text-[#140e06]'
                            : 'border-[#f2c16b]/25 bg-[#151c2c] text-[#e6dfd0] hover:border-[#f2c16b]/60'
                        }`}
                      >
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span className={`text-[9px] leading-tight ${active ? 'text-[#2e1c07]' : 'text-[#a8b0bf]'}`}>
                          {opt.descBn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="mt-5 min-h-[44px] w-full cursor-pointer rounded-xl bg-[#d98a2b] text-sm font-bold text-[#140e06] hover:bg-[#e89b3b]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* VICTORY MODAL */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090704]/70 px-3.5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#ffd780]/55 bg-[#14100a]/96 p-4 sm:p-6 text-center shadow-2xl">
            <div className="mb-2">
              <StarRow count={hud.earnedStars || 1} size="lg" />
            </div>
            <h2 className="text-3xl font-bold text-[#ffe39c]">
              {hud.mode === 'mission'
                ? 'মিশন সম্পন্ন হয়েছে!'
                : hud.levelId === 10
                  ? 'সবগুলো রাত পার করলে!'
                  : 'মিতুকে খুঁজে পেয়েছ!'}
            </h2>
            <p className="mt-2 text-sm text-[#e8dcc2]">
              {hud.mode === 'mission'
                ? `${hud.missionTitleBn} — মিতু আর তুমি দুজনেই নিরাপদে বাড়ি ফিরেছ।`
                : hud.levelId === 10
                  ? 'লোডশেডিংয়ের সব ১০টি লেভেল জিতে মিতুকে নিরাপদে বাড়ি ফিরিয়ে এনেছ।'
                  : hud.unlockedNextLevel
                    ? `নতুন লেভেল ${formatBanglaNumber(hud.levelId + 1)} খুলে গেছে!`
                    : 'অন্ধকারের মাঝেই তুমি ছোট বোন মিতুকে নিরাপদে খুঁজে এনেছ।'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-6 rounded-xl bg-[#20190f] px-4 py-3 text-sm tabular-nums">
              <div>
                <div className="text-[11px] text-[#bfae8e]">সময় লেগেছে</div>
                <div className="font-bold text-[#fff1cc]">{formatTimeBn(hud.elapsedSeconds)}</div>
              </div>
              {hud.hasBattery && (
                <>
                  <span className="h-7 w-px bg-[#f2c16b]/25" />
                  <div>
                    <div className="text-[11px] text-[#bfae8e]">বাকি চার্জ</div>
                    <div className="font-bold text-[#f2c96b]">{formatBanglaNumber(batteryPct)}%</div>
                  </div>
                </>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {hud.mode === 'mission' && hud.missionId !== null && hud.missionId < OPEN_WORLD_MISSIONS.length && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextLevel()}
                  className="min-h-[46px] min-w-[116px] flex-1 cursor-pointer rounded-xl bg-[#46a877] px-3 text-sm font-bold text-[#07150e] hover:bg-[#57bc8a] active:scale-95"
                >
                  Next Mission
                </button>
              )}
              {hud.mode === 'levels' && hud.levelId < 10 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextLevel()}
                  className="min-h-[46px] min-w-[112px] flex-1 cursor-pointer rounded-xl bg-[#46a877] px-3 text-sm font-bold text-[#07150e] hover:bg-[#57bc8a] active:scale-95"
                >
                  Next Level
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[46px] min-w-[96px] flex-1 cursor-pointer rounded-xl bg-[#d98a2b] px-3 text-sm font-bold text-[#140e06] hover:bg-[#e89b3b] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[46px] min-w-[96px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/40 bg-[#1a2232] px-3 text-sm font-semibold text-[#f3efe6] hover:bg-[#243047] active:scale-95"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060c]/88 px-4 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e0635a]/45 bg-[#121015]/97 p-4 sm:p-6 text-center shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-bold text-[#ff9c94]">
              {hud.gameOverReason === 'timeout' ? 'সময় শেষ হয়ে গেছে' : 'ফোনের চার্জ শেষ হয়ে গেছে'}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#d9cfc5]">
              {hud.gameOverReason === 'timeout'
                ? 'নির্ধারিত সময়ের মধ্যে মিতুকে খুঁজে পাওয়া যায়নি। আবার চেষ্টা করো!'
                : 'অন্ধকারে আর কিছু দেখা যাচ্ছে না। মোমবাতি ও টর্চ বুঝে ব্যবহার করে আবার চেষ্টা করো।'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[46px] min-w-[108px] flex-1 cursor-pointer rounded-xl bg-[#d9534f] px-3 text-sm font-bold text-[#fff5f4] hover:bg-[#e56864] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[46px] min-w-[108px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/35 bg-[#1a202e] px-3 text-sm font-semibold text-[#f3efe6] hover:bg-[#242c40] active:scale-95"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
