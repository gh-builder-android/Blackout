import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudRain,
  Compass,
  Download,
  Flame,
  Flashlight,
  FlashlightOff,
  Footprints,
  Lock,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  Star,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { siblingsFor } from './game/names';
import { VirtualJoystick } from './components/VirtualJoystick';
import { MiniRadar } from './components/MiniRadar';
import { DaytimeCityView } from './components/DaytimeCityView';
import { usePWAInstall } from './hooks/usePWAInstall';
import { LEVEL_CONFIGS } from './game/levels';
import { CAMERA_LABELS_BN, HudSnapshot, LoadsheddingEngine } from './game/LoadsheddingEngine';
import {
  DEFAULT_OW_NAMES,
  formatCustomNames,
  loadOpenWorldNames,
  OPEN_WORLD_MISSIONS,
} from './game/openWorld';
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
  mode: 'story',
  levelId: 1,
  levelTitleBn: LEVEL_CONFIGS[0].titleBn,
  taskTitleBn: LEVEL_CONFIGS[0].taskTitleBn,
  riddleBn: LEVEL_CONFIGS[0].riddleBn,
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
  openWorldNames: { ...DEFAULT_OW_NAMES },
  owMissionTitleBn: OPEN_WORLD_MISSIONS[0].titleBn,
  owSisterFound: false,
  playerYaw: 0,
  radarMarkers: [],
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

// Instant, reliable multi-touch pointer trigger so buttons never drop taps while moving joystick
function instantTouch(action: () => void) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      action();
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        action();
      }
    },
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const swipeLayerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<LoadsheddingEngine | null>(null);
  const lookTouchIdRef = useRef<number | null>(null);
  const lookMouseActiveRef = useRef<boolean>(false);
  const swipeLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [morningMode, setMorningMode] = useState(false);
  const [bootPhase, setBootPhase] = useState<'loading' | 'fading' | 'done'>('loading');
  const [broInput, setBroInput] = useState(() => loadOpenWorldNames().brother);
  const [sisInput, setSisInput] = useState(() => loadOpenWorldNames().sister);
  const [selectedMissionId, setSelectedMissionId] = useState<string>(OPEN_WORLD_MISSIONS[0].id);
  const pwa = usePWAInstall();

  useEffect(() => {
    if (morningMode || !mountRef.current) return;
    const engine = new LoadsheddingEngine(mountRef.current, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    const fadeTimer = window.setTimeout(() => setBootPhase('fading'), 950);
    const doneTimer = window.setTimeout(() => setBootPhase('done'), 1450);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      engine.dispose();
      engineRef.current = null;
    };
  }, [morningMode]);

  // Independent native multi-touch camera look (tracked by touch.identifier so left-thumb joystick & buttons never interrupt)
  useEffect(() => {
    if (morningMode || hud.phase !== 'playing') {
      lookTouchIdRef.current = null;
      lookMouseActiveRef.current = false;
      return;
    }
    const el = swipeLayerRef.current;
    if (!el) return;

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const resetLook = () => {
      lookTouchIdRef.current = null;
      lookMouseActiveRef.current = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (lookTouchIdRef.current !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      e.preventDefault();
      lookTouchIdRef.current = touch.identifier;
      swipeLastRef.current = { x: touch.clientX, y: touch.clientY };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (lookTouchIdRef.current === null) return;
      const touch = findTouch(e.touches, lookTouchIdRef.current);
      if (!touch) return;
      e.preventDefault();
      const dx = touch.clientX - swipeLastRef.current.x;
      const dy = touch.clientY - swipeLastRef.current.y;
      swipeLastRef.current = { x: touch.clientX, y: touch.clientY };
      engineRef.current?.rotateCamera(dx * 0.0076, dy * 0.0038);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (lookTouchIdRef.current === null) return;
      if (!findTouch(e.changedTouches, lookTouchIdRef.current)) return;
      resetLook();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || lookTouchIdRef.current !== null) return;
      lookMouseActiveRef.current = true;
      swipeLastRef.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!lookMouseActiveRef.current) return;
      const dx = e.clientX - swipeLastRef.current.x;
      const dy = e.clientY - swipeLastRef.current.y;
      swipeLastRef.current = { x: e.clientX, y: e.clientY };
      engineRef.current?.rotateCamera(dx * 0.0068, dy * 0.0034);
    };

    const onMouseUp = () => {
      lookMouseActiveRef.current = false;
    };

    const onVisibility = () => {
      if (document.hidden) resetLook();
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', resetLook);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', resetLook);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hud.phase, morningMode]);

  const isOpenWorld = hud.mode === 'open_world';
  const storySiblings = siblingsFor(hud.levelId);
  const bro = isOpenWorld ? hud.openWorldNames.brother : storySiblings.bro;
  const sis = isOpenWorld ? hud.openWorldNames.sister : storySiblings.sis;
  const batteryPct = Math.max(0, Math.round(hud.battery));
  const isLowBattery = batteryPct <= 5;
  const batteryColor = isLowBattery ? '#ef5350' : batteryPct <= 11 ? '#f5a623' : '#f2c96b';
  const hasCandleOption = hud.candlesCount > 0 || hud.candleSecondsLeft > 0 || hud.candleActive;

  const handleEnterOpenWorld = () => {
    engineRef.current?.startOpenWorld(broInput, sisInput, selectedMissionId);
  };

  if (morningMode) {
    return (
      <>
        <DaytimeCityView onExit={() => setMorningMode(false)} />
        {pwa.orientationHint && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-24 left-1/2 z-50 w-[min(92vw,360px)] -translate-x-1/2 rounded-xl border border-[#f2c16b]/45 bg-[#0e1524]/95 px-3.5 py-2 text-center text-xs font-medium text-[#ffe8b3] shadow-2xl"
          >
            {pwa.orientationHint}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#070a12] text-[#f3efe6]">
      {/* Isolated 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle atmospheric edge cues */}
      {hud.phase === 'playing' && hud.dogChasing && (
        <div className="dog-chase-vignette pointer-events-none absolute inset-0 z-[15]" />
      )}
      {hud.phase === 'playing' && !hud.dogChasing && hud.powerComebackSeconds > 0 && (
        <div className="power-glow-vignette pointer-events-none absolute inset-0 z-[15]" />
      )}

      {/* Free-Fire-style independent camera look swipe layer */}
      {hud.phase === 'playing' && (
        <div ref={swipeLayerRef} className="touch-none absolute inset-0 z-10" />
      )}

      {/* TITLE SCREEN */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between safe-top safe-bottom safe-left safe-right px-4">
          <div className="title-compact mt-3 sm:mt-6 flex flex-col items-center text-center">
            <h1
              className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-wide text-[#fff4d6]"
              style={{
                textShadow: '0 4px 26px rgba(0,0,0,0.95), 0 0 22px rgba(255, 168, 72, 0.34)',
              }}
            >
              লোডশেডিং
            </h1>
            <p
              className="mt-1 max-w-md text-xs sm:text-sm text-[#f2e5c9]/95"
              style={{ textShadow: '0 2px 12px rgba(0,0,0,0.95)' }}
            >
              অন্ধকার পাড়ার ১০ রাত ও নতুন ওপেন ওয়ার্ল্ড
            </p>
          </div>

          <div className="title-actions-compact mb-3 sm:mb-7 flex w-full max-w-sm flex-col items-center gap-2 pointer-events-auto">
            <div className="flex w-full max-w-[360px] items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#ffd88a]/85 bg-gradient-to-b from-[#e89a38] to-[#c97b1e] px-5 py-2.5 text-base sm:text-lg font-bold tracking-wider text-[#140e06] shadow-[0_8px_28px_rgba(0,0,0,0.7)] transition-transform active:scale-95 hover:brightness-110"
              >
                Start
              </button>
              <button
                type="button"
                onClick={() => {
                  const saved = loadOpenWorldNames();
                  setBroInput(saved.brother);
                  setSisInput(saved.sister);
                  engineRef.current?.openOpenWorldSetup();
                }}
                className="flex min-h-[48px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#6fe0a6]/60 bg-[#133126]/90 backdrop-blur-sm px-3.5 text-xs sm:text-sm font-bold text-[#d8ffea] shadow-lg transition-transform active:scale-95 hover:border-[#8ef0bc]"
              >
                <MapIcon className="h-4 w-4 text-[#73e8ad]" />
                <span>ওপেন ওয়ার্ল্ড</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Settings"
                className="flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/45 bg-[#0e1524]/88 backdrop-blur-sm text-[#f3efe6] shadow-lg transition-transform active:scale-95 hover:border-[#f2c16b]"
              >
                <Settings className="h-4.5 w-4.5 text-[#f2c96b]" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMorningMode(true)}
              className="flex min-h-[44px] w-full max-w-[360px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#ffe48a]/80 bg-gradient-to-r from-[#2c8a56] via-[#279972] to-[#237ea8] px-4 text-xs sm:text-sm font-bold text-[#fffdf2] shadow-[0_6px_22px_rgba(0,0,0,0.65)] transition-transform active:scale-95 hover:brightness-110"
            >
              <Sun className="h-4 w-4 text-[#ffe46b]" />
              <span>নতুন: সকালের শহর (গাড়ি, রিকশা, ৫ ধাঁধা ও ৫★ পুলিশ)</span>
            </button>
            <p
              className="text-center text-[11px] sm:text-xs text-[#dfd7c8]/90"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
            >
              দুই হাতে কন্ট্রোল: বামে হাঁটা · ডানে ক্যামেরা ও টর্চ/দৌড়
            </p>
          </div>
        </div>
      )}

      {/* LEVEL SELECT (1..10 Progressive Unlocks + Playable Open World Card) */}
      {hud.phase === 'level_select' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060911]/86 backdrop-blur-[2px] p-2.5 sm:p-5 safe-top safe-bottom safe-left safe-right">
          <div className="modal-enter flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#f2c16b]/32 bg-[#0d1320]/95 p-3 sm:p-5 shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-[#fff1cc] leading-tight">
                  লোডশেডিং — লেভেল ১ থেকে ১০
                </h2>
                <p className="text-[11px] sm:text-xs text-[#cfc6b4]">
                  একটা লেভেল জিতলে পরেরটা খুলবে · সম্পন্ন ({formatBanglaNumber(hud.progress.completedLevels.length)}/১০)
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const saved = loadOpenWorldNames();
                    setBroInput(saved.brother);
                    setSisInput(saved.sister);
                    engineRef.current?.openOpenWorldSetup();
                  }}
                  className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#6fe0a6]/60 bg-[#143628] px-2.5 text-[11px] font-bold text-[#d8ffea] hover:border-[#8ef0bc]"
                >
                  <MapIcon className="h-3.5 w-3.5 text-[#73e8ad]" />
                  <span>ওপেন ওয়ার্ল্ড</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#f2c16b]/35 bg-[#182032] text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]"
                  aria-label="Settings"
                >
                  <Settings className="h-3.5 w-3.5 text-[#f2c96b]" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-2.5">
                {LEVEL_CONFIGS.map((cfg) => {
                  const unlocked = cfg.id <= hud.progress.unlockedLevel;
                  const completed = hud.progress.completedLevels.includes(cfg.id);
                  const best = hud.progress.bestTimes[cfg.id];
                  const stars = hud.progress.bestStars[cfg.id] || 0;
                  return (
                    <div
                      key={cfg.id}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 sm:p-3 transition-all ${
                        !unlocked
                          ? 'border-[#333c4f]/50 bg-[#0b0f18]/75 opacity-65'
                          : completed
                            ? 'border-[#5cc48f]/55 bg-[#10201a]/90 shadow-[inset_0_1px_0_rgba(120,230,170,0.12)]'
                            : 'border-[#f2c16b]/45 bg-gradient-to-b from-[#172033] to-[#111725] hover:border-[#ffd780]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs sm:text-sm font-bold text-[#fff4d6] tabular-nums">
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
                        <p className="mt-0.5 text-[11px] sm:text-xs font-semibold text-[#8fc4ff]">
                          {siblingsFor(cfg.id).bro} – {siblingsFor(cfg.id).sis}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[10px] sm:text-[11px] leading-snug text-[#d4cbb8]">
                          {cfg.taskTitleBn}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-[#aeb6c6] tabular-nums">
                          <span>{formatBanglaNumber(cfg.gridSize)}×{formatBanglaNumber(cfg.gridSize)}</span>
                          {cfg.teaStallCharge > 0 && <span>+{formatBanglaNumber(cfg.teaStallCharge)}%</span>}
                          {cfg.hasRain && <CloudRain className="h-3 w-3 text-[#8dc2ff]" />}
                          {cfg.timeLimitSeconds !== null && <span>{formatTimeBn(cfg.timeLimitSeconds)}</span>}
                        </div>
                        {completed && (
                          <div className="mt-1 flex items-center justify-between gap-1">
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
                        className={`mt-2 min-h-[34px] sm:min-h-[38px] w-full rounded-lg text-xs font-bold tracking-wide transition-transform ${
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

              {/* Open World playable entry card */}
              <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#6fe0a6]/45 bg-gradient-to-r from-[#0e261d]/95 to-[#131d2d]/95 px-3.5 py-3 shadow-lg">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#72e6ac]/45 bg-[#194433] text-[#79efb4]">
                    <MapIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm sm:text-base font-bold text-[#e6fff2]">ওপেন ওয়ার্ল্ড</span>
                      <span className="rounded-md border border-[#72e6ac]/50 bg-[#1a4734] px-1.5 py-0.5 text-[10px] font-bold text-[#9cf7c8]">
                        মিশন ১–২
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-xs text-[#c7dcd1] leading-snug">
                      নিজের ভাই ও বোনের নাম দিয়ে পুরো পাড়ায় স্বাধীনভাবে ঘুরে বেড়াও।
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const saved = loadOpenWorldNames();
                    setBroInput(saved.brother);
                    setSisInput(saved.sister);
                    engineRef.current?.openOpenWorldSetup();
                  }}
                  className="min-h-[40px] shrink-0 cursor-pointer rounded-xl bg-[#46b981] px-4 text-xs sm:text-sm font-bold text-[#06180f] shadow hover:bg-[#57cb92] active:scale-95"
                >
                  Open World খেলো
                </button>
              </div>

              {/* Daytime Morning Open World playable card */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ffe28a]/55 bg-gradient-to-r from-[#1d3f32]/95 to-[#1b3650]/95 px-3.5 py-3 shadow-lg">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#ffe28a]/55 bg-[#2a5442] text-[#ffe16b]">
                    <Sun className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm sm:text-base font-bold text-[#fff9e6]">সকালের শহর (ওপেন ওয়ার্ল্ড)</span>
                      <span className="rounded-md border border-[#ffe28a]/60 bg-[#523d0d] px-1.5 py-0.5 text-[10px] font-bold text-[#ffe58f]">
                        নতুন · দিনের আলো
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-xs text-[#dcebe4] leading-snug">
                      বাংলাদেশের সকালের রাস্তায় রিকশা/গাড়ি চালাও, খাবার খাও, ৫টি ধাঁধা সমাধান করে বোনকে খুঁজে বের করো!
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMorningMode(true)}
                  className="min-h-[40px] shrink-0 cursor-pointer rounded-xl bg-[#f0b429] px-4 text-xs sm:text-sm font-bold text-[#1a1100] shadow hover:bg-[#f7c548] active:scale-95"
                >
                  সকালের শহর খেলো
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OPEN WORLD CUSTOM NAME & MISSION SETUP */}
      {hud.phase === 'open_world_setup' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060911]/88 backdrop-blur-[3px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#6fe0a6]/45 bg-[#0d161d]/96 p-4 sm:p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapIcon className="h-5 w-5 text-[#75ebaf]" />
                <h2 className="text-lg sm:text-xl font-bold text-[#e6fff2]">ওপেন ওয়ার্ল্ড সেটআপ</h2>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#f2c16b]/30 bg-[#182032] text-[#f3efe6]"
                aria-label="Back"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#cbe5d8]" htmlFor="ow-bro-name">
                  ভাইয়ের নাম (Custom Brother Name)
                </label>
                <input
                  id="ow-bro-name"
                  type="text"
                  maxLength={18}
                  value={broInput}
                  onChange={(e) => setBroInput(e.target.value)}
                  placeholder="যেমন: রাহিম"
                  className="w-full rounded-xl border border-[#6fe0a6]/35 bg-[#091017] px-3 py-2.5 text-sm text-[#f7f4eb] outline-none focus:border-[#75ebaf]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#cbe5d8]" htmlFor="ow-sis-name">
                  ছোট বোনের নাম (Custom Sister Name)
                </label>
                <input
                  id="ow-sis-name"
                  type="text"
                  maxLength={18}
                  value={sisInput}
                  onChange={(e) => setSisInput(e.target.value)}
                  placeholder="যেমন: মিলা"
                  className="w-full rounded-xl border border-[#6fe0a6]/35 bg-[#091017] px-3 py-2.5 text-sm text-[#f7f4eb] outline-none focus:border-[#75ebaf]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#cbe5d8]">মিশন বেছে নাও</span>
                {OPEN_WORLD_MISSIONS.map((m) => {
                  const selected = selectedMissionId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMissionId(m.id)}
                      className={`w-full cursor-pointer rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-[#72e6ac] bg-[#143028]/90 shadow-[0_0_18px_rgba(111,224,166,0.16)]'
                          : 'border-[#f2c16b]/25 bg-[#121a26] hover:border-[#f2c16b]/55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${selected ? 'text-[#e8fff3]' : 'text-[#ffe3a0]'}`}>
                          {m.titleBn}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                            selected ? 'bg-[#46b981] text-[#06180f]' : 'bg-[#1f293b] text-[#b4bfd1]'
                          }`}
                        >
                          {selected ? 'নির্বাচিত' : `মিশন ${formatBanglaNumber(m.order)}`}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#cfd6e2]">
                        {formatCustomNames(m.summaryBn, {
                          brother: broInput.trim() || DEFAULT_OW_NAMES.brother,
                          sister: sisInput.trim() || DEFAULT_OW_NAMES.sister,
                        })}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.openLevelSelect()}
                  className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/30 bg-[#172030] text-sm font-semibold text-[#e6dfd0]"
                >
                  পিছনে
                </button>
                <button
                  type="button"
                  onClick={handleEnterOpenWorld}
                  className="min-h-[44px] flex-[2] cursor-pointer rounded-xl bg-[#46b981] text-sm font-bold text-[#06180f] shadow-lg hover:bg-[#57cb92] active:scale-95"
                >
                  পাড়ায় প্রবেশ করো
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD — Free-Fire dual-hand layout, zero subtitles, guaranteed inside viewport */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-left safe-right hud-compact-top hud-compact-bottom">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-1.5 sm:gap-2 w-full min-w-0">
            {/* Left cluster: Radar (Open World) + Battery + Level/Mission + Badges */}
            <div className="flex items-start gap-2 min-w-0 flex-1 max-w-[calc(100%-148px)] sm:max-w-[70%]">
              {isOpenWorld && <MiniRadar playerYaw={hud.playerYaw} markers={hud.radarMarkers} />}

              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 w-fit max-w-full rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-md">
                  <div className={`flex items-center gap-1 ${isLowBattery ? 'low-batt-blink' : ''}`}>
                    <svg width="22" height="11" viewBox="0 0 28 14" aria-hidden="true" className="shrink-0">
                      <rect x="1" y="1" width="23" height="12" rx="2.5" fill="none" stroke="#d9d0be" strokeWidth="1.5" />
                      <rect x="25" y="4" width="2" height="6" rx="1" fill="#d9d0be" />
                      <rect
                        x="3"
                        y="3"
                        width={Math.max(1, (batteryPct / 100) * 19)}
                        height="8"
                        rx="1"
                        fill={batteryColor}
                      />
                    </svg>
                    <span
                      className={`text-[11px] sm:text-xs font-semibold tabular-nums ${
                        isLowBattery ? 'text-[#ff857d]' : 'text-[#f3efe6]'
                      }`}
                    >
                      {formatBanglaNumber(batteryPct)}%
                    </span>
                  </div>

                  <span className="h-3 w-px bg-[#f2c16b]/25 shrink-0" />
                  <span className="text-[11px] sm:text-xs font-semibold text-[#f2c96b] tabular-nums shrink-0">
                    {isOpenWorld ? `${bro} · ${sis}` : `লে. ${formatBanglaNumber(hud.levelId)}`}
                  </span>

                  {hud.timeRemaining !== null && (
                    <>
                      <span className="h-3 w-px bg-[#f2c16b]/25 shrink-0" />
                      <span
                        className={`text-[11px] sm:text-xs font-bold tabular-nums shrink-0 ${
                          hud.timeRemaining < 45 ? 'text-[#ff7870]' : 'text-[#ffe6a8]'
                        }`}
                      >
                        {formatTimeBn(hud.timeRemaining)}
                      </span>
                    </>
                  )}

                  {hud.isRaining && <CloudRain className="h-3.5 w-3.5 text-[#8dc2ff] shrink-0" />}
                </div>

                {/* Compact Task / Clue / Event badges */}
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-lg border border-[#f2c16b]/26 bg-[#101726]/88 px-2 py-0.5 text-[10px] sm:text-[11px] text-[#ffe3a3]">
                    {isOpenWorld && hud.owSisterFound ? (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#72dc9f]" />
                        <span className="truncate">ফ্রি রোম · যেকোনো জায়গায় ঘোরো</span>
                      </>
                    ) : hud.clueText ? (
                      <>
                        <Compass className="h-3 w-3 shrink-0 text-[#f7c85c]" />
                        <span className="truncate">{hud.clueText}</span>
                      </>
                    ) : hud.itemsCollected >= hud.itemsTotal ? (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#72dc9f]" />
                        <span className="truncate">চায়ের দোকানে দাও</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3 shrink-0 text-[#f7c85c]" />
                        <span className="truncate">
                          {isOpenWorld ? hud.owMissionTitleBn : hud.taskTitleBn} ({formatBanglaNumber(hud.itemsCollected)}/{formatBanglaNumber(hud.itemsTotal)})
                        </span>
                      </>
                    )}
                  </div>

                  {hud.powerComebackSeconds > 0 && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#ffd86b]/65 bg-[#3a2d10]/90 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#ffe899] tabular-nums shrink-0">
                      <Zap className="h-3 w-3 text-[#ffd86b]" />
                      <span>{formatBanglaNumber(Math.ceil(hud.powerComebackSeconds))} সে.</span>
                    </div>
                  )}

                  {hud.dogChasing && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#f06e64]/80 bg-[#401514]/92 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#ffb1aa] shrink-0">
                      <span>কুকুর আসছে!</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right buttons: always compact and guaranteed inside screen */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                {...instantTouch(() => void pwa.toggleOrientation())}
                title={pwa.isLandscape ? 'পোর্ট্রেটে যাও' : 'ল্যান্ডস্কেপে যাও'}
                aria-label={pwa.isLandscape ? 'Switch to Portrait' : 'Switch to Landscape'}
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <RotateCw className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#73e8ad]" />
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.cycleCamera())}
                title={CAMERA_LABELS_BN[hud.cameraMode]}
                aria-label="Camera"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-auto sm:px-2.5 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
                <span className="hidden md:inline">Camera</span>
              </button>
              <button
                type="button"
                {...instantTouch(() => setSettingsOpen(true))}
                aria-label="Settings"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.toggleMute())}
                aria-label="Mute"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                {hud.muted ? (
                  <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#ef7b73]" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
                )}
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.togglePause())}
                aria-label="Pause"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-auto sm:px-2.5 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/88 text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
                <span className="hidden md:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Bottom Controls Row: Left-Thumb Joystick | Free-Fire-style Right-Thumb Action Arc */}
          <div className="flex w-full items-end justify-between gap-2 min-w-0">
            <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />

            <div className="pointer-events-auto relative flex flex-col items-end gap-1.5 min-w-0 shrink">
              {hud.nearbyAction && (
                <button
                  type="button"
                  {...instantTouch(() => engineRef.current?.triggerNearbyAction())}
                  className="touch-none min-h-[40px] sm:min-h-[44px] max-w-[168px] cursor-pointer truncate rounded-full border border-[#ffe1a0]/85 bg-[#246b53]/95 px-4 text-xs sm:text-sm font-bold text-[#fff8e6] shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-transform active:scale-95 hover:bg-[#2f8064]"
                >
                  {hud.nearbyAction.label}
                </button>
              )}

              {/* Ergonomic Free-Fire arc: compact Candle above, circular Run slightly offset left, primary circular Torch at thumb center */}
              <div className="flex flex-col items-end gap-1.5 min-[440px]:flex-row min-[440px]:items-end min-[440px]:gap-2">
                {hasCandleOption && (
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleCandle())}
                    className={`touch-none flex h-[48px] w-[48px] sm:h-[54px] sm:w-[54px] cursor-pointer flex-col items-center justify-center rounded-full border text-[9px] sm:text-[10px] font-bold shadow-xl transition-transform active:scale-95 ${
                      hud.candleActive
                        ? 'border-[#ffe39a] bg-[#b8671b]/95 text-[#fff8e6] shadow-[0_0_16px_rgba(255,168,60,0.48)]'
                        : 'border-[#f2c16b]/42 bg-[#0b111d]/88 text-[#e6dfd0]'
                    }`}
                  >
                    <Flame className="h-4 w-4" />
                    <span className="leading-none tabular-nums mt-0.5">
                      {hud.candleActive ? `${Math.ceil(hud.candleSecondsLeft)}s` : formatBanglaNumber(hud.candlesCount)}
                    </span>
                  </button>
                )}

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleRunning())}
                    aria-pressed={hud.running}
                    className={`touch-none flex h-[54px] w-[54px] sm:h-[62px] sm:w-[62px] cursor-pointer flex-col items-center justify-center rounded-full border-2 text-[10px] sm:text-[11px] font-bold shadow-xl transition-transform active:scale-95 ${
                      hud.running
                        ? 'border-[#86f0b5] bg-[#248252]/95 text-[#f4fff8] shadow-[0_0_20px_rgba(88,224,148,0.5)]'
                        : 'border-[#f2c16b]/42 bg-[#0b111d]/88 text-[#e6dfd0]'
                    }`}
                  >
                    <Footprints className={`h-5 w-5 ${hud.running ? 'animate-pulse' : ''}`} />
                    <span className="leading-none mt-0.5">{hud.running ? 'দৌড়' : 'Run'}</span>
                  </button>

                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleTorch())}
                    aria-pressed={hud.torchOn}
                    className={`touch-none flex h-[64px] w-[64px] sm:h-[74px] sm:w-[74px] cursor-pointer flex-col items-center justify-center rounded-full border-2 text-[10px] sm:text-xs font-bold shadow-2xl transition-transform active:scale-95 ${
                      hud.torchOn
                        ? 'border-[#ffe6a6] bg-gradient-to-b from-[#ea9e3b] to-[#c97a1d] text-[#160f05] shadow-[0_0_22px_rgba(255,198,96,0.45)]'
                        : 'border-[#f2c16b]/42 bg-[#0b111d]/88 text-[#e6dfd0]'
                    }`}
                  >
                    {hud.torchOn ? (
                      <Flashlight className="h-5 w-5 sm:h-6 sm:w-6" />
                    ) : (
                      <FlashlightOff className="h-5 w-5 sm:h-6 sm:w-6" />
                    )}
                    <span className="leading-none mt-0.5">Torch</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#05080f]/82 backdrop-blur-[2px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/35 bg-[#0e1422]/96 p-4 sm:p-6 text-center shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-bold text-[#fff1cc]">খেলা থামানো হয়েছে</h2>
            <p className="mt-1 text-xs text-[#cbbda4]">
              {isOpenWorld ? `${bro} ও ${sis} · ওপেন ওয়ার্ল্ড` : hud.levelTitleBn}
            </p>
            <p className="mt-2 text-xs text-[#e3d9c3] leading-relaxed">{hud.riddleBn}</p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#d98a2b] font-bold text-[#140e06] hover:bg-[#e89b3b] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2c16b]/35 bg-[#161e2f] font-semibold text-[#f3efe6] hover:bg-[#1e2940] active:scale-95"
              >
                <Settings className="h-4 w-4 text-[#f2c96b]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2c16b]/35 bg-[#161e2f] font-semibold text-[#f3efe6] hover:bg-[#1e2940] active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[40px] w-full cursor-pointer rounded-xl border border-[#f2c16b]/20 bg-transparent text-sm font-semibold text-[#cfc6b4] hover:text-[#fff1cc]"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#04060c]/86 backdrop-blur-[2px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/40 bg-[#0e1422] p-4 sm:p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-[#fff1cc]">সেটিংস</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#f2c16b]/30 bg-[#182032] text-[#f3efe6] hover:border-[#f2c16b]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#e6dcc6]">সাউন্ড</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.updateSettings({ soundEnabled: !hud.settings.soundEnabled })}
                  className={`min-h-[36px] min-w-[74px] cursor-pointer rounded-lg border px-3 text-xs font-bold ${
                    hud.settings.soundEnabled
                      ? 'border-[#63d49b]/70 bg-[#1d4b37] text-[#e8fff3]'
                      : 'border-[#5a6273] bg-[#1a202c] text-[#aeb6c6]'
                  }`}
                >
                  {hud.settings.soundEnabled ? 'On' : 'Off'}
                </button>
              </div>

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

              <div className="flex items-center justify-between gap-3">
                <span className="text-[#e6dcc6]">ভয়েস (ন্যাচারাল বাংলা কণ্ঠ)</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.updateSettings({ voiceEnabled: !hud.settings.voiceEnabled })}
                  className={`min-h-[36px] min-w-[74px] cursor-pointer rounded-lg border px-3 text-xs font-bold ${
                    hud.settings.voiceEnabled
                      ? 'border-[#63d49b]/70 bg-[#1d4b37] text-[#e8fff3]'
                      : 'border-[#5a6273] bg-[#1a202c] text-[#aeb6c6]'
                  }`}
                >
                  {hud.settings.voiceEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[#d4cbb8]">গ্রাফিক্স কোয়ালিটি (মোবাইল পারফরম্যান্স)</div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {QUALITY_OPTIONS.map((opt) => {
                    const active = hud.settings.quality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.updateSettings({ quality: opt.id })}
                        className={`flex min-h-[42px] cursor-pointer flex-col items-center justify-center rounded-xl border px-1.5 py-1 text-center transition-colors ${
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

              {/* App Install (PWA), Orientation & Fullscreen controls */}
              <div className="border-t border-[#f2c16b]/18 pt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void pwa.toggleOrientation()}
                  className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#73e8ad]/40 bg-[#10241d] px-3 text-xs font-semibold text-[#d8ffea] hover:border-[#8ef0bc] active:scale-[0.98]"
                >
                  <RotateCw className="h-4 w-4 text-[#73e8ad]" />
                  <span>{pwa.isLandscape ? 'পোর্ট্রেট মোডে যাও (Portrait)' : 'ল্যান্ডস্কেপ মোডে যাও (Landscape)'}</span>
                </button>
                {pwa.canFullscreen && (
                  <button
                    type="button"
                    onClick={() => void pwa.toggleFullscreen()}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f2c16b]/35 bg-[#151e30] px-3 text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b] active:scale-[0.98]"
                  >
                    {pwa.isFullscreen ? (
                      <>
                        <Minimize2 className="h-4 w-4 text-[#f2c96b]" />
                        <span>ফুলস্ক্রিন বন্ধ করো</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-4 w-4 text-[#f2c96b]" />
                        <span>ফুলস্ক্রিনে খেলো (URL বার লুকাও)</span>
                      </>
                    )}
                  </button>
                )}

                {pwa.isInstallable && !pwa.isInstalled && (
                  <button
                    type="button"
                    onClick={() => void pwa.install()}
                    className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#46b981] px-3 text-xs sm:text-sm font-bold text-[#06180f] shadow hover:bg-[#57cb92] active:scale-[0.98]"
                  >
                    <Download className="h-4 w-4" />
                    <span>অ্যাপ ইনস্টল করো</span>
                  </button>
                )}

                {pwa.isIOS && !pwa.isInstalled && (
                  <div className="rounded-xl border border-[#f2c16b]/25 bg-[#111928] px-3 py-2 text-[11px] leading-relaxed text-[#d9cfb8]">
                    আইফোনে অ্যাপ হিসেবে রাখতে Safari-তে <strong className="text-[#ffe3a0]">Share</strong> চেপে <strong className="text-[#ffe3a0]">Add to Home Screen</strong> নির্বাচন করো।
                  </div>
                )}

                {pwa.isInstalled && (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[#63d49b]/40 bg-[#10241b] px-3 py-2 text-xs font-semibold text-[#8cf0bc]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>অ্যাপ ইনস্টল করা আছে</span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#d98a2b] text-sm font-bold text-[#140e06] hover:bg-[#e89b3b]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* VICTORY MODAL (Story & Open World with Free Roam continuation) */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090704]/68 backdrop-blur-[2px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#ffd780]/55 bg-[#14100a]/96 p-4 sm:p-6 text-center shadow-2xl">
            <div className="mb-1.5">
              <StarRow count={hud.earnedStars || 1} size="lg" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#ffe39c]">
              {isOpenWorld
                ? `${sis}কে খুঁজে পেয়েছ!`
                : hud.levelId === 10
                  ? 'সবগুলো রাত পার করলে!'
                  : `${sis}কে খুঁজে পেয়েছ!`}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#e8dcc2]">
              {isOpenWorld
                ? `${bro} "${hud.owMissionTitleBn}" সম্পন্ন করেছে! এখন চাইলে ${sis}-এর সাথে পুরো পাড়ায় স্বাধীনভাবে ঘুরে দেখতে পারো।`
                : hud.levelId === 10
                  ? 'লোডশেডিংয়ের সব ১০টি লেভেল জিতে সব ছোট বোনকে নিরাপদে বাড়ি ফিরিয়ে এনেছ।'
                  : hud.unlockedNextLevel
                    ? `নতুন লেভেল ${formatBanglaNumber(hud.levelId + 1)} খুলে গেছে!`
                    : `অন্ধকারের মাঝেই ${bro} তার ছোট বোন ${sis}কে নিরাপদে খুঁজে এনেছে।`}
            </p>
            <div className="mt-3.5 flex items-center justify-center gap-6 rounded-xl bg-[#20190f] px-4 py-2.5 text-xs sm:text-sm tabular-nums">
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#bfae8e]">সময় লেগেছে</div>
                <div className="font-bold text-[#fff1cc]">{formatTimeBn(hud.elapsedSeconds)}</div>
              </div>
              <span className="h-7 w-px bg-[#f2c16b]/25" />
              <div>
                <div className="text-[10px] sm:text-[11px] text-[#bfae8e]">বাকি চার্জ</div>
                <div className="font-bold text-[#f2c96b]">{formatBanglaNumber(batteryPct)}%</div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {isOpenWorld ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.continueFreeRoam()}
                  className="min-h-[44px] flex-1 min-w-[120px] cursor-pointer rounded-xl bg-[#46b981] px-3 text-sm font-bold text-[#06180f] hover:bg-[#57cb92] active:scale-95"
                >
                  ঘুরে দেখো (Free Roam)
                </button>
              ) : (
                hud.levelId < 10 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.nextLevel()}
                    className="min-h-[44px] flex-1 min-w-[100px] cursor-pointer rounded-xl bg-[#46a877] px-3 text-sm font-bold text-[#07150e] hover:bg-[#57bc8a] active:scale-95"
                  >
                    Next Level
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[44px] flex-1 min-w-[90px] cursor-pointer rounded-xl bg-[#d98a2b] px-3 text-sm font-bold text-[#140e06] hover:bg-[#e89b3b] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[44px] flex-1 min-w-[90px] cursor-pointer rounded-xl border border-[#f2c16b]/40 bg-[#1a2232] px-3 text-sm font-semibold text-[#f3efe6] hover:bg-[#243047] active:scale-95"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060c]/88 backdrop-blur-[2px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="modal-enter max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e0635a]/45 bg-[#121015]/96 p-4 sm:p-6 text-center shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-bold text-[#ff9c94]">
              {hud.gameOverReason === 'timeout' ? 'সময় শেষ হয়ে গেছে' : 'ফোনের চার্জ শেষ হয়ে গেছে'}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#d9cfc5]">
              {hud.gameOverReason === 'timeout'
                ? `নির্ধারিত সময়ের মধ্যে ${sis}কে খুঁজে পাওয়া যায়নি। আবার চেষ্টা করো!`
                : 'অন্ধকারে আর কিছু দেখা যাচ্ছে না। মোমবাতি ও টর্চ বুঝে ব্যবহার করে আবার চেষ্টা করো।'}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-[#d9534f] text-sm font-bold text-[#fff5f4] hover:bg-[#e56864] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/35 bg-[#1a202e] text-sm font-semibold text-[#f3efe6] hover:bg-[#242c40] active:scale-95"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SLEEK BOOT LOADING SCREEN */}
      {bootPhase !== 'done' && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060912] px-6 transition-opacity duration-500 ease-out ${
            bootPhase === 'fading' ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          aria-live="polite"
        >
          <div className="relative flex flex-col items-center">
            <img
              src="./pwa-192x192.png"
              alt="লোডশেডিং"
              className="lantern-glow-pulse h-24 w-24 sm:h-28 sm:w-28 rounded-3xl object-contain"
            />
            <h1 className="mt-5 text-3xl sm:text-4xl font-bold tracking-wide text-[#fff4d6]">
              লোডশেডিং
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#cbbda4]">
              রাতের পাড়া তৈরি হচ্ছে...
            </p>
            <div className="mt-5 h-1.5 w-44 sm:w-52 overflow-hidden rounded-full bg-[#1a2233]">
              <div className="splash-bar-sweep h-full w-2/5 rounded-full bg-gradient-to-r from-[#d98a2b] via-[#ffd780] to-[#d98a2b]" />
            </div>
          </div>
        </div>
      )}
      {/* Orientation hint toast when browser restricts programmatic rotation */}
      {pwa.orientationHint && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 w-[min(92vw,360px)] -translate-x-1/2 rounded-xl border border-[#f2c16b]/45 bg-[#0e1524]/95 px-3.5 py-2 text-center text-xs font-medium text-[#ffe8b3] shadow-2xl"
        >
          {pwa.orientationHint}
        </div>
      )}
    </div>
  );
}
