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
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { siblingsFor } from './game/names';
import { VirtualJoystick } from './components/VirtualJoystick';
import { LEVEL_CONFIGS } from './game/levels';
import { CAMERA_LABELS_BN, HudSnapshot, LoadsheddingEngine } from './game/LoadsheddingEngine';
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
  const engineRef = useRef<LoadsheddingEngine | null>(null);
  const swipePointerIdRef = useRef<number | null>(null);
  const swipeLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);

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

  const handleSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing') return;
    if (swipePointerIdRef.current !== null) return;
    swipePointerIdRef.current = e.pointerId;
    swipeLastRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - swipeLastRef.current.x;
    const dy = e.clientY - swipeLastRef.current.y;
    swipeLastRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.rotateCamera(dx * 0.0068, dy * 0.0032);
  };

  const handleSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipePointerIdRef.current !== e.pointerId) return;
    swipePointerIdRef.current = null;
  };

  const { bro, sis } = siblingsFor(hud.levelId);
  const batteryPct = Math.max(0, Math.round(hud.battery));
  const isLowBattery = batteryPct <= 5;
  const batteryColor = isLowBattery ? '#ef5350' : batteryPct <= 11 ? '#f5a623' : '#f2c96b';
  const hasCandleOption = hud.candlesCount > 0 || hud.candleSecondsLeft > 0 || hud.candleActive;
  const allTenDone = hud.progress.completedLevels.length >= 10;

  return (
    <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#070a12] text-[#f3efe6]">
      {/* Isolated 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle atmospheric edge cues (dog chase danger / power return glow) */}
      {hud.phase === 'playing' && hud.dogChasing && (
        <div className="dog-chase-vignette pointer-events-none absolute inset-0 z-[15]" />
      )}
      {hud.phase === 'playing' && !hud.dogChasing && hud.powerComebackSeconds > 0 && (
        <div className="power-glow-vignette pointer-events-none absolute inset-0 z-[15]" />
      )}

      {/* Camera look swipe zone */}
      {hud.phase === 'playing' && (
        <div
          onPointerDown={handleSwipeDown}
          onPointerMove={handleSwipeMove}
          onPointerUp={handleSwipeUp}
          onPointerCancel={handleSwipeUp}
          className="touch-none absolute inset-0 z-10"
        />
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
              অন্ধকার পাড়ার ১০ রাতে হারিয়ে যাওয়া ছোট বোনদের খুঁজে আনো
            </p>
          </div>

          <div className="title-actions-compact mb-3 sm:mb-7 flex w-full max-w-sm flex-col items-center gap-2 pointer-events-auto">
            <div className="flex w-full max-w-[340px] items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#ffd88a]/85 bg-gradient-to-b from-[#e89a38] to-[#c97b1e] px-6 py-2.5 text-base sm:text-lg font-bold tracking-wider text-[#140e06] shadow-[0_8px_28px_rgba(0,0,0,0.7)] transition-transform active:scale-95 hover:brightness-110"
              >
                Start
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex min-h-[48px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2c16b]/45 bg-[#0e1524]/88 backdrop-blur-sm px-4 text-sm font-semibold text-[#f3efe6] shadow-lg transition-transform active:scale-95 hover:border-[#f2c16b]"
              >
                <Settings className="h-4 w-4 text-[#f2c96b]" />
                <span>Settings</span>
              </button>
            </div>
            <p
              className="text-center text-[11px] sm:text-xs text-[#dfd7c8]/90"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
            >
              বাম পাশে হাঁটা · ডান পাশে ঘুরিয়ে দেখা · পোর্ট্রেট ও ল্যান্ডস্কেপ
            </p>
          </div>
        </div>
      )}

      {/* LEVEL SELECT (1..10 Progressive Unlocks + Locked Open World Teaser Badge) */}
      {hud.phase === 'level_select' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060911]/86 backdrop-blur-[2px] p-2.5 sm:p-5 safe-top safe-bottom safe-left safe-right">
          <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#f2c16b]/32 bg-[#0d1320]/95 p-3 sm:p-5 shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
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
                <span className="rounded-lg border border-[#f2c16b]/30 bg-[#182032] px-2 py-1 text-[11px] font-semibold text-[#f2c96b] tabular-nums">
                  খোলা: {formatBanglaNumber(hud.progress.unlockedLevel)}/১০
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex h-8 w-8 sm:h-9 sm:w-auto sm:px-2.5 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#f2c16b]/35 bg-[#182032] text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]"
                  aria-label="Settings"
                >
                  <Settings className="h-3.5 w-3.5 text-[#f2c96b]" />
                  <span className="hidden sm:inline">Settings</span>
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

              {/* Locked Open World teaser badge — next version only */}
              <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#f2c16b]/40 bg-[#101624]/85 px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#f2c16b]/35 bg-[#1b2234] text-[#f2c96b]">
                    <MapIcon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-[#ffe6a8]">ওপেন ওয়ার্ল্ড</span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#f2c16b]/40 bg-[#2a2112] px-1.5 py-0.5 text-[10px] font-semibold text-[#ffd88a]">
                        <Lock className="h-2.5 w-2.5" />
                        পরের ভার্সনে আসছে
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#bfc6d4] leading-snug">
                      {allTenDone
                        ? 'অভিনন্দন! সব ১০টি লেভেল সম্পন্ন — পরের আপডেটে ওপেন ওয়ার্ল্ড খুলবে।'
                        : '১০টি লেভেল পার হওয়ার পর পরের আপডেটে আনলক হবে।'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD — clean, zero subtitles, guaranteed inside viewport in both Portrait & Landscape */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-left safe-right hud-compact-top hud-compact-bottom">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-1.5 sm:gap-2 w-full min-w-0">
            {/* Left cluster: Battery + Level + Timer + Task badge */}
            <div className="flex flex-col gap-1 min-w-0 flex-1 max-w-[calc(100%-148px)] sm:max-w-[70%]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 w-fit max-w-full rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/82 backdrop-blur-sm px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-md">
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
                  লে. {formatBanglaNumber(hud.levelId)}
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
                <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-lg border border-[#f2c16b]/26 bg-[#101726]/82 backdrop-blur-sm px-2 py-0.5 text-[10px] sm:text-[11px] text-[#ffe3a3]">
                  {hud.clueText ? (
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
                        {hud.taskTitleBn} ({formatBanglaNumber(hud.itemsCollected)}/{formatBanglaNumber(hud.itemsTotal)})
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

            {/* Right buttons: always single compact row or tight icons, guaranteed inside screen */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.cycleCamera())}
                title={CAMERA_LABELS_BN[hud.cameraMode]}
                aria-label="Camera"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-auto sm:px-2.5 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/82 backdrop-blur-sm text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
                <span className="hidden md:inline">Camera</span>
              </button>
              <button
                type="button"
                {...instantTouch(() => setSettingsOpen(true))}
                aria-label="Settings"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/82 backdrop-blur-sm text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.toggleMute())}
                aria-label="Mute"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/82 backdrop-blur-sm text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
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
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-auto sm:px-2.5 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/82 backdrop-blur-sm text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
              >
                <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f2c96b]" />
                <span className="hidden md:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Bottom Controls Row: Adaptive Joystick Left | Compact Action Cluster Right */}
          <div className="flex w-full items-end justify-between gap-2 min-w-0">
            <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />

            <div className="pointer-events-auto flex flex-col items-end gap-1.5 min-w-0 shrink">
              {hud.nearbyAction && (
                <button
                  type="button"
                  {...instantTouch(() => engineRef.current?.triggerNearbyAction())}
                  className="touch-none min-h-[40px] sm:min-h-[44px] max-w-[160px] cursor-pointer truncate rounded-xl border border-[#ffe1a0]/85 bg-[#2b6b57]/94 px-3.5 text-xs sm:text-sm font-bold text-[#fff8e6] shadow-lg transition-transform active:scale-95 hover:bg-[#358068]"
                >
                  {hud.nearbyAction.label}
                </button>
              )}

              {/* Stacked cleanly on narrow portrait screens (<440px), single row on wider/landscape screens */}
              <div className="flex flex-col items-end gap-1.5 min-[440px]:flex-row min-[440px]:items-center min-[440px]:gap-2">
                {hasCandleOption && (
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleCandle())}
                    className={`touch-none flex h-[48px] min-w-[66px] sm:h-[56px] sm:min-w-[74px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-1 text-[10px] sm:text-[11px] font-bold tracking-wide shadow-xl backdrop-blur-sm transition-all active:scale-95 ${
                      hud.candleActive
                        ? 'border-[#ffe39a] bg-[#b8671b]/95 text-[#fff8e6] shadow-[0_0_16px_rgba(255,168,60,0.45)]'
                        : 'border-[#f2c16b]/38 bg-[#0b111d]/84 text-[#e6dfd0]'
                    }`}
                  >
                    <Flame className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span className="leading-none tabular-nums">
                      {hud.candleActive ? `${Math.ceil(hud.candleSecondsLeft)}s` : `মোম ${formatBanglaNumber(hud.candlesCount)}`}
                    </span>
                  </button>
                )}

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleRunning())}
                    aria-pressed={hud.running}
                    className={`touch-none flex h-[50px] min-w-[62px] sm:h-[56px] sm:min-w-[74px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-1 text-[10px] sm:text-xs font-bold tracking-wide shadow-xl backdrop-blur-sm transition-all active:scale-95 ${
                      hud.running
                        ? 'border-[#86f0b5] bg-[#248252]/95 text-[#f4fff8] shadow-[0_0_18px_rgba(88,224,148,0.48)]'
                        : 'border-[#f2c16b]/38 bg-[#0b111d]/84 text-[#e6dfd0]'
                    }`}
                  >
                    <Footprints className={`h-4 w-4 sm:h-5 sm:w-5 ${hud.running ? 'animate-pulse' : ''}`} />
                    <span className="leading-none">{hud.running ? 'দৌড় ✓' : 'Run'}</span>
                  </button>

                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.toggleTorch())}
                    aria-pressed={hud.torchOn}
                    className={`touch-none flex h-[50px] min-w-[66px] sm:h-[56px] sm:min-w-[80px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border px-2.5 py-1 text-[10px] sm:text-xs font-bold tracking-wide shadow-xl backdrop-blur-sm transition-all active:scale-95 ${
                      hud.torchOn
                        ? 'border-[#ffe39a] bg-[#d98c2b]/95 text-[#160f05] shadow-[0_0_18px_rgba(255,198,96,0.38)]'
                        : 'border-[#f2c16b]/38 bg-[#0b111d]/84 text-[#e6dfd0]'
                    }`}
                  >
                    {hud.torchOn ? (
                      <Flashlight className="h-4 w-4 sm:h-5 sm:w-5" />
                    ) : (
                      <FlashlightOff className="h-4 w-4 sm:h-5 sm:w-5" />
                    )}
                    <span className="leading-none">Torch</span>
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
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/35 bg-[#0e1422]/96 p-4 sm:p-6 text-center shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-bold text-[#fff1cc]">খেলা থামানো হয়েছে</h2>
            <p className="mt-1 text-xs text-[#cbbda4]">{hud.levelTitleBn}</p>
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
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#f2c16b]/40 bg-[#0e1422] p-4 sm:p-5 shadow-2xl">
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
              {/* Sound On/Off */}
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

              {/* Graphics Quality */}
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

      {/* VICTORY MODAL */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090704]/68 backdrop-blur-[2px] p-3 sm:p-5 safe-top safe-bottom">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#ffd780]/55 bg-[#14100a]/96 p-4 sm:p-6 text-center shadow-2xl">
            <div className="mb-1.5">
              <StarRow count={hud.earnedStars || 1} size="lg" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#ffe39c]">
              {hud.levelId === 10 ? 'সবগুলো রাত পার করলে!' : `${sis}কে খুঁজে পেয়েছ!`}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#e8dcc2]">
              {hud.levelId === 10
                ? 'লোডশেডিংয়ের সব ১০টি লেভেল জিতে সব ছোট বোনকে নিরাপদে বাড়ি ফিরিয়ে এনেছ।'
                : hud.unlockedNextLevel
                  ? `নতুন লেভেল ${formatBanglaNumber(hud.levelId + 1)} খুলে গেছে!`
                  : `অন্ধকারের মাঝেই ${bro} তার ছোট বোন ${sis}কে নিরাপদে খুঁজে এনেছে।`}
            </p>
            {hud.levelId === 10 && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#f2c16b]/50 bg-[#241b0e] px-3 py-1 text-xs font-semibold text-[#ffd88a]">
                <Lock className="h-3 w-3" />
                <span>ওপেন ওয়ার্ল্ড — পরের ভার্সনে আসছে</span>
              </div>
            )}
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
              {hud.levelId < 10 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextLevel()}
                  className="min-h-[44px] flex-1 min-w-[100px] cursor-pointer rounded-xl bg-[#46a877] px-3 text-sm font-bold text-[#07150e] hover:bg-[#57bc8a] active:scale-95"
                >
                  Next Level
                </button>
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
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e0635a]/45 bg-[#121015]/96 p-4 sm:p-6 text-center shadow-2xl">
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
    </div>
  );
}
