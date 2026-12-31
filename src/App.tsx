import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Compass,
  Flashlight,
  FlashlightOff,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VirtualJoystick } from './components/VirtualJoystick';
import { LEVEL_CONFIGS } from './game/levels';
import { CAMERA_LABELS_BN, HudSnapshot, LoadsheddingEngine } from './game/LoadsheddingEngine';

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

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  levelId: 1,
  levelTitleBn: LEVEL_CONFIGS[0].titleBn,
  taskTitleBn: LEVEL_CONFIGS[0].taskTitleBn,
  riddleBn: LEVEL_CONFIGS[0].riddleBn,
  cameraMode: 'third',
  battery: 18,
  torchOn: true,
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
  progress: { unlockedLevel: 1, completedLevels: [], bestTimes: {} },
  unlockedNextLevel: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<LoadsheddingEngine | null>(null);
  const swipePointerIdRef = useRef<number | null>(null);
  const swipeLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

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

  const batteryPct = Math.max(0, Math.round(hud.battery));
  const batteryColor = batteryPct <= 5 ? '#ef5350' : batteryPct <= 11 ? '#f5a623' : '#f2c96b';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#070a12] text-[#f3efe6]">
      {/* Isolated 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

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
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between safe-top safe-bottom px-5">
          <div className="mt-8 sm:mt-12 flex flex-col items-center text-center">
            <svg width="46" height="58" viewBox="0 0 46 58" className="mb-3" aria-hidden="true">
              <path d="M16 14 C16 5, 30 5, 30 14" stroke="#d9b574" strokeWidth="2.5" fill="none" />
              <path d="M13 18 L33 18 L29 12 L17 12 Z" fill="#2c3340" stroke="#d9b574" strokeWidth="1.5" />
              <rect x="14" y="18" width="18" height="24" rx="5" fill="rgba(255, 190, 95, 0.24)" stroke="#f0c473" strokeWidth="1.8" />
              <path d="M23 23 C27 28, 28 34, 23 38 C18 34, 19 28, 23 23 Z" fill="#ffb84d" />
              <path d="M23 28 C25 31, 25 34, 23 36 C21 34, 21 31, 23 28 Z" fill="#fff6cc" />
              <path d="M11 42 L35 42 L32 50 L14 50 Z" fill="#252c38" stroke="#d9b574" strokeWidth="1.5" />
            </svg>
            <h1
              className="text-5xl sm:text-6xl font-bold tracking-wide text-[#fff4d6]"
              style={{ textShadow: '0 4px 28px rgba(0,0,0,0.88), 0 0 22px rgba(255, 165, 65, 0.28)' }}
            >
              লোডশেডিং
            </h1>
            <p className="mt-2 max-w-md text-sm sm:text-base text-[#e6d7b9]/90" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
              ১০ রাতের অন্ধকার পাড়ার গলিতে হারিয়ে যাওয়া ছোট বোনকে খুঁজে আনো
            </p>
          </div>

          <div className="mb-6 sm:mb-10 flex flex-col items-center gap-3 pointer-events-auto">
            <button
              type="button"
              onClick={() => engineRef.current?.openLevelSelect()}
              className="min-h-[54px] min-w-[200px] cursor-pointer rounded-xl border border-[#ffd88a]/80 bg-[#d98a2b] px-10 py-3.5 text-lg font-bold tracking-wider text-[#140e06] shadow-[0_8px_28px_rgba(0,0,0,0.65)] transition-transform active:scale-95 hover:bg-[#ea9b3a]"
            >
              Start
            </button>
            <p className="text-xs sm:text-sm text-[#cfc8ba]/85" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}>
              বাম পাশে হাঁটা · ডান পাশে ঘুরিয়ে দেখা · সাউন্ড চালু হবে
            </p>
          </div>
        </div>
      )}

      {/* LEVEL SELECT (1..10 Progressive Unlocks with saved progress) */}
      {hud.phase === 'level_select' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060911]/86 px-3 sm:px-5 safe-top safe-bottom">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-[#f2c16b]/30 bg-[#0d1320]/96 p-4 sm:p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#fff1cc]">লোডশেডিং — লেভেল ১ থেকে ১০</h2>
                <p className="text-[11px] sm:text-xs text-[#cfc6b4]">
                  একটা লেভেল জিতলে পরেরটা খুলবে · অগ্রগতি সেভ থাকবে ({formatBanglaNumber(hud.progress.completedLevels.length)}/১০ সম্পন্ন)
                </p>
              </div>
              <span className="shrink-0 rounded-lg border border-[#f2c16b]/30 bg-[#182032] px-2.5 py-1 text-[11px] font-semibold text-[#f2c96b] tabular-nums">
                খোলা: {formatBanglaNumber(hud.progress.unlockedLevel)}/১০
              </span>
            </div>

            {hud.subtitle && (
              <div className="mb-3 rounded-lg border border-[#f2c16b]/25 bg-[#080c15]/90 px-3 py-1.5 text-center text-xs text-[#f5eedf]">
                <span className="font-semibold text-[#8fc4ff]">{hud.subtitle.speakerLabel}: </span>
                <span>{hud.subtitle.text}</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 overflow-y-auto pr-1">
              {LEVEL_CONFIGS.map((cfg) => {
                const unlocked = cfg.id <= hud.progress.unlockedLevel;
                const completed = hud.progress.completedLevels.includes(cfg.id);
                const best = hud.progress.bestTimes[cfg.id];
                return (
                  <div
                    key={cfg.id}
                    className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                      !unlocked
                        ? 'border-[#333c4f]/50 bg-[#0b0f18]/75 opacity-60'
                        : completed
                          ? 'border-[#5cc48f]/55 bg-[#10201a]/88'
                          : 'border-[#f2c16b]/40 bg-[#151b29]/90 hover:border-[#f2c16b]'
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
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] text-[#aeb6c6] tabular-nums">
                        <span>{formatBanglaNumber(cfg.gridSize)}×{formatBanglaNumber(cfg.gridSize)}</span>
                        {cfg.teaStallCharge > 0 && <span>+{formatBanglaNumber(cfg.teaStallCharge)}%</span>}
                        {cfg.timeLimitSeconds !== null && <span>{formatTimeBn(cfg.timeLimitSeconds)}</span>}
                        {best !== undefined && <span className="text-[#6ed4a0]">সেরা {formatTimeBn(best)}</span>}
                      </div>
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
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-left safe-right hud-compact-top hud-compact-bottom">
          {/* Top Bar + Compact Subtitle Strip tucked underneath */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-start justify-between gap-2">
              {/* Left cluster: Battery + Level + Timer + Task */}
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#f2c16b]/25 bg-[#090e19]/84 px-2.5 sm:px-3 py-1.5 sm:py-2">
                  <div className="flex items-center gap-1.5">
                    <svg width="26" height="13" viewBox="0 0 28 14" aria-hidden="true">
                      <rect x="1" y="1" width="23" height="12" rx="2.5" fill="none" stroke="#d9d0be" strokeWidth="1.5" />
                      <rect x="25" y="4" width="2" height="6" rx="1" fill="#d9d0be" />
                      <rect x="3" y="3" width={Math.max(1, (batteryPct / 100) * 19)} height="8" rx="1" fill={batteryColor} />
                    </svg>
                    <span className="text-xs sm:text-sm font-semibold text-[#f3efe6] tabular-nums">
                      চার্জ {formatBanglaNumber(batteryPct)}%
                    </span>
                  </div>

                  <span className="h-3.5 w-px bg-[#f2c16b]/25" />
                  <span className="text-xs font-semibold text-[#f2c96b] tabular-nums">
                    লেভেল {formatBanglaNumber(hud.levelId)}
                  </span>

                  {hud.timeRemaining !== null && (
                    <>
                      <span className="h-3.5 w-px bg-[#f2c16b]/25" />
                      <span
                        className={`text-xs sm:text-sm font-bold tabular-nums ${
                          hud.timeRemaining < 45 ? 'text-[#ff7870]' : 'text-[#ffe6a8]'
                        }`}
                      >
                        সময় {formatTimeBn(hud.timeRemaining)}
                      </span>
                    </>
                  )}
                </div>

                {/* Compact Task / Clue badge */}
                <div className="inline-flex w-fit max-w-[68vw] items-center gap-1.5 rounded-lg border border-[#f2c16b]/28 bg-[#121826]/86 px-2.5 py-1 text-[11px] sm:text-xs text-[#ffe3a3]">
                  {hud.clueText ? (
                    <>
                      <Compass className="h-3.5 w-3.5 shrink-0 text-[#f7c85c]" />
                      <span className="truncate">ইঙ্গিত: {hud.clueText}</span>
                    </>
                  ) : hud.itemsCollected >= hud.itemsTotal ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#72dc9f]" />
                      <span className="truncate">জিনিস পেয়েছ! চায়ের দোকানে দাও</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#f7c85c]" />
                      <span className="truncate">
                        {hud.taskTitleBn} ({formatBanglaNumber(hud.itemsCollected)}/{formatBanglaNumber(hud.itemsTotal)})
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Right buttons: Camera, Mute, Pause (English labels) */}
              <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleCamera()}
                  title={CAMERA_LABELS_BN[hud.cameraMode]}
                  className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/84 px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
                >
                  <Camera className="h-4 w-4 text-[#f2c96b]" />
                  <span>Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/84 px-2.5 text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
                >
                  {hud.muted ? <VolumeX className="h-4 w-4 text-[#ef7b73]" /> : <Volume2 className="h-4 w-4 text-[#f2c96b]" />}
                  <span className="hidden md:inline">{hud.muted ? 'Unmute' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl border border-[#f2c16b]/28 bg-[#090e19]/84 px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-[#f3efe6] hover:border-[#f2c16b]/65 active:scale-95"
                >
                  <Pause className="h-4 w-4 text-[#f2c96b]" />
                  <span className="hidden sm:inline">Pause</span>
                </button>
              </div>
            </div>

            {/* Compact Subtitle Strip tucked directly below the top bar */}
            {hud.subtitle && (
              <div className="mx-auto max-w-[min(450px,92vw)] rounded-lg border border-[#f2c16b]/28 bg-[#080c15]/84 px-3 py-1.5 text-center shadow-md">
                <div className="flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-semibold leading-tight">
                  <span
                    className={
                      hud.subtitle.speaker === 'sister'
                        ? 'text-[#ffcf6e]'
                        : hud.subtitle.speaker === 'shopkeeper'
                          ? 'text-[#7fd4b3]'
                          : 'text-[#8fc4ff]'
                    }
                  >
                    {hud.subtitle.speakerLabel}
                  </span>
                  {hud.subtitle.hint && <span className="text-[#c8c0af]">· {hud.subtitle.hint}</span>}
                </div>
                <p className="mt-0.5 text-[11px] sm:text-xs leading-snug text-[#f7f2e8]">{hud.subtitle.text}</p>
              </div>
            )}
          </div>

          {/* Bottom Controls Row: Joystick Left | Action + Torch Right */}
          <div className="flex items-end justify-between">
            <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {hud.nearbyAction && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerNearbyAction()}
                  className="min-h-[46px] min-w-[106px] cursor-pointer rounded-xl border border-[#ffe1a0]/80 bg-[#2b6b57]/92 px-4 text-sm font-bold text-[#fff8e6] shadow-lg transition-transform active:scale-95 hover:bg-[#358068]"
                >
                  {hud.nearbyAction.label}
                </button>
              )}

              <div className="text-[10px] font-medium text-[#d9cfb8]/80">
                ক্যামেরা: {CAMERA_LABELS_BN[hud.cameraMode]}
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleTorch()}
                className={`flex min-h-[58px] min-w-[102px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border px-4 py-2 text-xs font-bold tracking-wider shadow-xl transition-all active:scale-95 ${
                  hud.torchOn
                    ? 'border-[#ffe39a] bg-[#d98c2b]/92 text-[#160f05]'
                    : 'border-[#f2c16b]/35 bg-[#0b111d]/85 text-[#e6dfd0]'
                }`}
              >
                {hud.torchOn ? <Flashlight className="h-5 w-5" /> : <FlashlightOff className="h-5 w-5" />}
                <span>Torch</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#05080f]/82 px-5">
          <div className="w-full max-w-sm rounded-2xl border border-[#f2c16b]/35 bg-[#0e1422]/96 p-6 text-center shadow-2xl">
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

      {/* VICTORY MODAL */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090704]/64 px-5">
          <div className="w-full max-w-md rounded-2xl border border-[#ffd780]/55 bg-[#14100a]/95 p-6 text-center shadow-2xl">
            <h2 className="text-3xl font-bold text-[#ffe39c]">
              {hud.levelId === 10 ? 'সবগুলো রাত পার করলে!' : 'মিমকে খুঁজে পেয়েছ!'}
            </h2>
            <p className="mt-2 text-sm text-[#e8dcc2]">
              {hud.levelId === 10
                ? 'লোডশেডিংয়ের সব ১০টি লেভেল জিতে মিমকে নিরাপদে বাড়ি ফিরিয়ে এনেছ।'
                : hud.unlockedNextLevel
                  ? `নতুন লেভেল ${formatBanglaNumber(hud.levelId + 1)} খুলে গেছে!`
                  : 'অন্ধকারের মাঝেই তুমি ছোট বোনকে নিরাপদে খুঁজে এনেছ।'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-6 rounded-xl bg-[#20190f] px-4 py-3 text-sm tabular-nums">
              <div>
                <div className="text-[11px] text-[#bfae8e]">সময় লেগেছে</div>
                <div className="font-bold text-[#fff1cc]">{formatTimeBn(hud.elapsedSeconds)}</div>
              </div>
              <span className="h-7 w-px bg-[#f2c16b]/25" />
              <div>
                <div className="text-[11px] text-[#bfae8e]">বাকি চার্জ</div>
                <div className="font-bold text-[#f2c96b]">{formatBanglaNumber(batteryPct)}%</div>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              {hud.levelId < 10 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextLevel()}
                  className="min-h-[48px] flex-1 cursor-pointer rounded-xl bg-[#46a877] font-bold text-[#07150e] hover:bg-[#57bc8a] active:scale-95"
                >
                  Next Level
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl bg-[#d98a2b] font-bold text-[#140e06] hover:bg-[#e89b3b] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/40 bg-[#1a2232] font-semibold text-[#f3efe6] hover:bg-[#243047] active:scale-95"
              >
                Levels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060c]/88 px-5">
          <div className="w-full max-w-sm rounded-2xl border border-[#e0635a]/45 bg-[#121015]/96 p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-bold text-[#ff9c94]">
              {hud.gameOverReason === 'timeout' ? 'সময় শেষ হয়ে গেছে' : 'ফোনের চার্জ শেষ হয়ে গেছে'}
            </h2>
            <p className="mt-2 text-sm text-[#d9cfc5]">
              {hud.gameOverReason === 'timeout'
                ? 'নির্ধারিত সময়ের মধ্যে মিমকে খুঁজে পাওয়া যায়নি। আবার চেষ্টা করো!'
                : 'অন্ধকারে আর কিছু দেখা যাচ্ছে না। টর্চটা বুঝে ব্যবহার করে আবার খুঁজে দেখো।'}
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl bg-[#d9534f] font-bold text-[#fff5f4] hover:bg-[#e56864] active:scale-95"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openLevelSelect()}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#f2c16b]/35 bg-[#1a202e] font-semibold text-[#f3efe6] hover:bg-[#242c40] active:scale-95"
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
