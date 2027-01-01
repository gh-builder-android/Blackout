import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Car,
  Check,
  Coins,
  Footprints,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VirtualJoystick } from './VirtualJoystick';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DaytimeCityEngine } from '../game/DaytimeCityEngine';
import { BRIBE_COST_TAKA, INITIAL_SAFE_ZONE, type CityMarker, type MorningHudSnapshot } from '../game/morningData';

interface DaytimeCityViewProps {
  onExit: () => void;
}

function toBn(n: number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(Math.floor(n)).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function formatTimeBn(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${toBn(m)}:${rem < 10 ? '০' : ''}${toBn(rem)}`;
}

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

const INITIAL_SNAPSHOT: MorningHudSnapshot = {
  phase: 'playing',
  energy: 100,
  taka: 250,
  wantedStars: 0,
  policeActive: false,
  policeAlertBn: null,
  inVehicle: null,
  running: false,
  muted: false,
  playerYaw: Math.PI,
  solvedIds: [],
  totalRiddles: 5,
  sisterUnlocked: false,
  activeRiddle: null,
  riddleFeedback: null,
  nearbyPrompt: null,
  toastBn: null,
  safeZoneNameBn: INITIAL_SAFE_ZONE.nameBn,
  elapsedSeconds: 0,
  markers: [],
};

const CityMiniMap: React.FC<{ yaw: number; markers: CityMarker[]; sisterUnlocked: boolean }> = ({
  yaw,
  markers,
  sisterUnlocked,
}) => {
  const size = 80;
  const center = size / 2;
  const radius = center - 5;
  const maxRange = 76;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);

  return (
    <div
      className="pointer-events-none relative shrink-0 overflow-hidden rounded-full border-2 border-[#fff2cf]/70 bg-[#1a2b24]/92 shadow-[0_4px_14px_rgba(0,0,0,0.42)]"
      style={{ width: size, height: size }}
      aria-label="City Mini Map"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={center} cy={center} r={radius} fill="#21382d" stroke="rgba(255,244,210,0.22)" strokeWidth="1" />
        <circle cx={center} cy={center} r={radius * 0.52} fill="none" stroke="rgba(255,244,210,0.14)" strokeWidth="0.8" />
        <line x1={center} y1={center - radius} x2={center} y2={center + radius} stroke="rgba(255,244,210,0.12)" strokeWidth="0.8" />
        <line x1={center - radius} y1={center} x2={center + radius} y2={center} stroke="rgba(255,244,210,0.12)" strokeWidth="0.8" />

        {markers.map((m) => {
          // Project world delta onto camera-aligned radar axes (forward = (-sin, -cos), right = (cos, -sin))
          const rx = m.dx * cos - m.dz * sin;
          const ry = m.dx * sin + m.dz * cos;
          const dist = Math.hypot(rx, ry);
          const scale = dist > maxRange ? maxRange / dist : 1;
          const px = center + ((rx * scale) / maxRange) * (radius - 6);
          const py = center + ((ry * scale) / maxRange) * (radius - 6);

          if (m.kind === 'riddle_done') {
            return (
              <g key={m.id}>
                <circle cx={px} cy={py} r="4.6" fill="#1fa85e" stroke="#e9fff2" strokeWidth="0.8" />
                <path
                  d={`M ${px - 2.1} ${py + 0.1} L ${px - 0.5} ${py + 1.8} L ${px + 2.3} ${py - 1.7}`}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          }
          if (m.kind === 'riddle') {
            return (
              <g key={m.id}>
                <circle cx={px} cy={py} r="4.4" fill="#f5b82e" stroke="#2d1c00" strokeWidth="0.8" />
                <text
                  x={px}
                  y={py + 2.4}
                  fontSize="6.8"
                  fontWeight="800"
                  textAnchor="middle"
                  fill="#1f1400"
                >
                  ?
                </text>
              </g>
            );
          }
          if (m.kind === 'food') {
            return <circle key={m.id} cx={px} cy={py} r="2.2" fill="#ff944d" stroke="#2e1300" strokeWidth="0.5" />;
          }
          if (m.kind === 'vehicle') {
            return <rect key={m.id} x={px - 1.8} y={py - 1.8} width="3.6" height="3.6" rx="0.6" fill="#63d2ff" />;
          }
          if (m.kind === 'police') {
            return <circle key={m.id} cx={px} cy={py} r="3.4" fill="#ff3b30" stroke="#4dabff" strokeWidth="1.2" />;
          }
          if (m.kind === 'sister') {
            return (
              <circle
                key={m.id}
                cx={px}
                cy={py}
                r={sisterUnlocked ? '4.4' : '2.8'}
                fill="#ff78b8"
                stroke="#ffffff"
                strokeWidth={sisterUnlocked ? '1.2' : '0.7'}
              />
            );
          }
          if (m.kind === 'safe') {
            return (
              <rect
                key={m.id}
                x={px - 2.4}
                y={py - 2.4}
                width="4.8"
                height="4.8"
                fill="none"
                stroke="#5effa6"
                strokeWidth="1.1"
              />
            );
          }
          return null;
        })}

        {/* Player heading triangle pointing forward/up */}
        <path
          d={`M ${center} ${center - 5} L ${center + 3.6} ${center + 3.8} L ${center} ${center + 1.4} L ${center - 3.6} ${center + 3.8} Z`}
          fill="#fffdf5"
          stroke="#102018"
          strokeWidth="0.7"
        />
      </svg>
    </div>
  );
};

export const DaytimeCityView: React.FC<DaytimeCityViewProps> = ({ onExit }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DaytimeCityEngine | null>(null);
  const lookTouchIdRef = useRef<number | null>(null);
  const lookMouseRef = useRef(false);
  const lastLookRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<MorningHudSnapshot>(INITIAL_SNAPSHOT);
  const pwa = usePWAInstall();

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new DaytimeCityEngine(mountRef.current, (snap) => setHud(snap));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Free-Fire-style independent native multi-touch camera look
  useEffect(() => {
    if (hud.phase !== 'playing') {
      lookTouchIdRef.current = null;
      lookMouseRef.current = false;
      return;
    }
    const el = swipeRef.current;
    if (!el) return;

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const resetLook = () => {
      lookTouchIdRef.current = null;
      lookMouseRef.current = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (lookTouchIdRef.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      e.preventDefault();
      lookTouchIdRef.current = t.identifier;
      lastLookRef.current = { x: t.clientX, y: t.clientY };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (lookTouchIdRef.current === null) return;
      const t = findTouch(e.touches, lookTouchIdRef.current);
      if (!t) return;
      e.preventDefault();
      const dx = t.clientX - lastLookRef.current.x;
      const dy = t.clientY - lastLookRef.current.y;
      lastLookRef.current = { x: t.clientX, y: t.clientY };
      engineRef.current?.rotateCamera(dx * 0.0072, dy * 0.0036);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (lookTouchIdRef.current === null) return;
      if (!findTouch(e.changedTouches, lookTouchIdRef.current)) return;
      resetLook();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || lookTouchIdRef.current !== null) return;
      lookMouseRef.current = true;
      lastLookRef.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!lookMouseRef.current) return;
      const dx = e.clientX - lastLookRef.current.x;
      const dy = e.clientY - lastLookRef.current.y;
      lastLookRef.current = { x: e.clientX, y: e.clientY };
      engineRef.current?.rotateCamera(dx * 0.0065, dy * 0.0032);
    };

    const onMouseUp = () => {
      lookMouseRef.current = false;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', resetLook);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', resetLook);
    };
  }, [hud.phase]);

  const canBribe = hud.policeActive && hud.taka >= BRIBE_COST_TAKA;
  const riddle = hud.activeRiddle;

  return (
    <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#88c7f5] text-[#f9f6ee]">
      {/* Isolated 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle red/blue edge cue only when 5-star police chase is active */}
      {hud.phase === 'playing' && hud.policeActive && (
        <div className="pointer-events-none absolute inset-0 z-[12] border-[4px] border-[#ff3b30]/60 shadow-[inset_0_0_45px_rgba(255,59,48,0.28)]" />
      )}

      {/* Right-hand camera look swipe layer */}
      {hud.phase === 'playing' && !riddle && (
        <div ref={swipeRef} className="touch-none absolute inset-0 z-10" />
      )}

      {/* PLAYING HUD — zero backdrop-blur on live HUD for silky phone FPS */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-left safe-right hud-compact-top hud-compact-bottom">
          {/* TOP BAR */}
          <div className="flex w-full items-start justify-between gap-1.5 min-w-0">
            {/* Left cluster: Mini-Map + Stats */}
            <div className="flex items-start gap-2 min-w-0 flex-1 max-w-[calc(100%-132px)] sm:max-w-[70%]">
              <CityMiniMap yaw={hud.playerYaw} markers={hud.markers} sisterUnlocked={hud.sisterUnlocked} />

              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 w-fit max-w-full rounded-xl border border-[#fff2cf]/40 bg-[#102019]/90 px-2.5 py-1 shadow-md">
                  {/* Energy */}
                  <div className="flex items-center gap-1">
                    <div className="h-2.5 w-11 sm:w-14 overflow-hidden rounded-full bg-[#243b30] border border-[#ffffff]/20">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${Math.max(0, Math.min(100, hud.energy))}%`,
                          backgroundColor: hud.energy < 25 ? '#ff645a' : hud.energy < 55 ? '#f5b82e' : '#58e08c',
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-bold tabular-nums text-[#f2fff7]">
                      {toBn(hud.energy)}%
                    </span>
                  </div>

                  <span className="h-3 w-px bg-[#fff2cf]/25 shrink-0" />

                  {/* Taka money */}
                  <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#ffd966] tabular-nums">
                    <Coins className="h-3.5 w-3.5" />
                    <span>৳{toBn(hud.taka)}</span>
                  </div>

                  <span className="h-3 w-px bg-[#fff2cf]/25 shrink-0" />

                  {/* Riddle progress */}
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#8ef5be] tabular-nums">
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {toBn(hud.solvedIds.length)}/{toBn(hud.totalRiddles)}
                    </span>
                  </div>
                </div>

                {/* 5-Star Wanted Meter */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-0.5 shadow ${
                      hud.policeActive
                        ? 'border-[#ff6b6b] bg-[#4a1010]/95'
                        : hud.wantedStars > 0
                          ? 'border-[#f5b82e]/70 bg-[#2b200a]/92'
                          : 'border-[#fff2cf]/22 bg-[#102019]/82'
                    }`}
                  >
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= hud.wantedStars
                            ? hud.policeActive
                              ? 'fill-[#ff5a52] text-[#ff5a52]'
                              : 'fill-[#ffd15c] text-[#ffd15c]'
                            : 'text-[#556660]'
                        }`}
                      />
                    ))}
                  </div>

                  {hud.sisterUnlocked && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#ff9ec7]/75 bg-[#4a1630]/92 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#ffd6e8]">
                      শিশু পার্কে বোন!
                    </div>
                  )}
                </div>

                {hud.policeAlertBn && (
                  <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-lg border border-[#ff736a]/75 bg-[#471111]/94 px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#ffd1ce]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#ff7c73]" />
                    <span className="truncate">{hud.policeAlertBn}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right top buttons */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                {...instantTouch(() => void pwa.toggleOrientation())}
                aria-label="Rotate screen"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#fff2cf]/35 bg-[#102019]/90 text-[#8ef5be] active:scale-95"
              >
                <RotateCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.toggleMute())}
                aria-label="Mute"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#fff2cf]/35 bg-[#102019]/90 text-[#ffd966] active:scale-95"
              >
                {hud.muted ? <VolumeX className="h-3.5 w-3.5 text-[#ff877d]" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                {...instantTouch(() => engineRef.current?.togglePause())}
                aria-label="Pause"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#fff2cf]/35 bg-[#102019]/90 text-[#ffd966] active:scale-95"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                {...instantTouch(onExit)}
                aria-label="Back to menu"
                className="touch-none flex h-8 w-8 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-[#fff2cf]/35 bg-[#102019]/90 text-[#f9f6ee] active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Non-intrusive top-center toast */}
          {hud.toastBn && !riddle && (
            <div className="pointer-events-none mx-auto -mt-auto mb-auto mt-1 max-w-[90vw] sm:max-w-md rounded-xl border border-[#ffe49e]/65 bg-[#102019]/92 px-3 py-1.5 text-center text-xs sm:text-sm font-semibold text-[#fff3cc] shadow-lg">
              {hud.toastBn}
            </div>
          )}

          {/* BOTTOM CONTROLS (hidden while MCQ riddle card is open so screen stays uncluttered & center clear) */}
          {!riddle ? (
            <div className="flex w-full items-end justify-between gap-2 min-w-0">
              <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />

              <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0">
                {/* 5-Star Bribe Police Button */}
                {hud.policeActive && (
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.bribePolice())}
                    className={`touch-none flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border-2 px-4 text-xs sm:text-sm font-bold shadow-xl active:scale-95 ${
                      canBribe
                        ? 'border-[#ffe699] bg-[#d98a1c] text-[#1a0f00]'
                        : 'border-[#ff8a80]/60 bg-[#3d1818]/92 text-[#ffbcb6]'
                    }`}
                  >
                    <Coins className="h-4 w-4" />
                    <span>ঘুষ দাও (৳{toBn(BRIBE_COST_TAKA)})</span>
                  </button>
                )}

                {/* Contextual interact button */}
                {hud.nearbyPrompt && (
                  <button
                    type="button"
                    {...instantTouch(() => engineRef.current?.triggerNearby())}
                    className={`touch-none min-h-[42px] max-w-[190px] cursor-pointer truncate rounded-full border-2 px-4 text-xs sm:text-sm font-bold shadow-xl active:scale-95 ${
                      hud.nearbyPrompt.kind === 'vehicle_hijack'
                        ? 'border-[#ffb1a8] bg-[#b83227] text-[#fff6f5]'
                        : hud.nearbyPrompt.kind === 'riddle'
                          ? 'border-[#ffe394] bg-[#c98412] text-[#1a1000]'
                          : hud.nearbyPrompt.kind === 'sister'
                            ? 'border-[#ffd1e6] bg-[#d13f82] text-white'
                            : 'border-[#a5f5cb] bg-[#1e8755] text-[#f4fff8]'
                    }`}
                  >
                    {hud.nearbyPrompt.labelBn}
                  </button>
                )}

                {/* Vehicle buttons OR Foot run button */}
                <div className="flex items-end gap-2">
                  {hud.inVehicle ? (
                    <>
                      <button
                        type="button"
                        {...instantTouch(() => engineRef.current?.playHorn())}
                        className="touch-none flex h-[54px] w-[54px] sm:h-[60px] sm:w-[60px] cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#ffe28a] bg-[#c98818] text-[10px] font-bold text-[#1a1100] shadow-xl active:scale-95"
                      >
                        <Bell className="h-5 w-5" />
                        <span>হর্ন</span>
                      </button>
                      <button
                        type="button"
                        {...instantTouch(() => engineRef.current?.exitVehicle())}
                        className="touch-none flex h-[60px] w-[60px] sm:h-[68px] sm:w-[68px] cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#ffada6] bg-[#b8382c] text-[11px] font-bold text-white shadow-xl active:scale-95"
                      >
                        <Car className="h-5 w-5" />
                        <span>নামো</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      {...instantTouch(() => engineRef.current?.toggleRunning())}
                      aria-pressed={hud.running}
                      className={`touch-none flex h-[58px] w-[58px] sm:h-[66px] sm:w-[66px] cursor-pointer flex-col items-center justify-center rounded-full border-2 text-[10px] sm:text-[11px] font-bold shadow-xl active:scale-95 ${
                        hud.running
                          ? 'border-[#9cf7c8] bg-[#218a57] text-[#f2fff7]'
                          : 'border-[#fff2cf]/50 bg-[#102019]/90 text-[#f3efe6]'
                      }`}
                    >
                      <Footprints className="h-5 w-5" />
                      <span>{hud.running ? 'দৌড়' : 'Run'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* NON-BLOCKING BOTTOM-ANCHORED MCQ RIDDLE CARD — Character stays clearly visible above! */
            <div className="pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border-2 border-[#ffd86b]/85 bg-[#101e1a]/96 p-3 sm:p-3.5 shadow-[0_10px_32px_rgba(0,0,0,0.55)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <HelpCircle className="h-4 w-4 shrink-0 text-[#ffd86b]" />
                  <span className="truncate text-xs font-bold text-[#ffe394]">
                    ধাঁধা {toBn(riddle.order)} · {riddle.landmarkBn}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.replayRiddleVoice()}
                    className="flex h-7 items-center gap-1 rounded-lg border border-[#ffd86b]/45 bg-[#1b3029] px-2 text-[11px] font-semibold text-[#ffe8a8] active:scale-95"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>আবার শোনো</span>
                  </button>
                  {!hud.riddleFeedback && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.closeRiddle()}
                      aria-label="Close riddle"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#fff2cf]/25 bg-[#182924] text-[#f3efe6]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-1.5 text-sm sm:text-[15px] font-semibold leading-snug text-[#fff9ea]">
                {riddle.questionBn}
              </p>

              {hud.riddleFeedback ? (
                <div
                  className={`mt-2.5 rounded-xl border px-3 py-2 text-center text-xs sm:text-sm font-bold ${
                    hud.riddleFeedback.ok
                      ? 'border-[#6cf0a8] bg-[#164a30] text-[#dcffec]'
                      : 'border-[#ff8a80] bg-[#4a1816] text-[#ffd7d4]'
                  }`}
                >
                  {hud.riddleFeedback.textBn}
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:gap-2">
                  {riddle.optionsBn.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => engineRef.current?.answerRiddle(idx)}
                      className="min-h-[40px] cursor-pointer rounded-xl border border-[#ffd86b]/40 bg-[#1b312a] px-2.5 py-1.5 text-xs sm:text-sm font-bold text-[#f9f6ee] transition-transform active:scale-95 hover:border-[#ffe394] hover:bg-[#234137]"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#091411]/78 p-4 safe-top safe-bottom">
          <div className="w-full max-w-sm rounded-2xl border border-[#ffd86b]/55 bg-[#10201a] p-5 text-center shadow-2xl">
            <h2 className="text-xl font-bold text-[#fff2cc]">সকালের শহর · বিরতি</h2>
            <p className="mt-1 text-xs text-[#cde3d8]">
              শেষ সেভ জোন: {hud.safeZoneNameBn}
            </p>
            <p className="mt-1 text-xs text-[#ffd966] tabular-nums">
              ধাঁধা সম্পন্ন: {toBn(hud.solvedIds.length)}/{toBn(hud.totalRiddles)} · টাকা: ৳{toBn(hud.taka)}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#46b981] font-bold text-[#06180f] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>খেলতে থাকো</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restart()}
                className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#ffd86b]/40 bg-[#1a3028] font-semibold text-[#f3efe6] active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>আবার শুরু করো</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[40px] w-full cursor-pointer rounded-xl border border-[#fff2cf]/25 bg-transparent text-sm font-semibold text-[#d2dfd8]"
              >
                মূল মেনুতে ফেরো
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY MODAL */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120e07]/72 p-4 safe-top safe-bottom">
          <div className="w-full max-w-md rounded-2xl border-2 border-[#ff9ec7]/80 bg-[#171c22] p-6 text-center shadow-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#ffb5d6]">বোনকে খুঁজে পেয়েছ!</h2>
            <p className="mt-2 text-xs sm:text-sm text-[#e8eef2] leading-relaxed">
              সকালের শহরের ৫টি বাংলা ধাঁধার সমাধান করে তুমি নিরাপদে শিশু পার্কের গেটে ছোট বোনকে খুঁজে পেয়েছ!
            </p>
            <div className="mt-4 flex items-center justify-center gap-6 rounded-xl bg-[#222a33] px-4 py-2.5 text-xs sm:text-sm tabular-nums">
              <div>
                <div className="text-[11px] text-[#aeb9c4]">সময় লেগেছে</div>
                <div className="font-bold text-[#fff2cc]">{formatTimeBn(hud.elapsedSeconds)}</div>
              </div>
              <span className="h-7 w-px bg-white/15" />
              <div>
                <div className="text-[11px] text-[#aeb9c4]">বাকি টাকা</div>
                <div className="font-bold text-[#ffd966]">৳{toBn(hud.taka)}</div>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.restart()}
                className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-[#46b981] font-bold text-[#06180f] active:scale-95"
              >
                আবার খেলো
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#fff2cf]/35 bg-[#232c36] font-semibold text-[#f3efe6] active:scale-95"
              >
                মূল মেনু
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
