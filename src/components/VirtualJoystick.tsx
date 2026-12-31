import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
}

const MAX_RADIUS = 48;
const DEADZONE = 0.08;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const emitAnalog = (dx: number, dy: number, active: boolean) => {
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky, active });

    const norm = clamped / MAX_RADIUS;
    if (norm < DEADZONE) {
      onChange(0, 0);
      return;
    }
    // Smooth quadratic analog curve: gentle precision near center, crisp full pace at rim
    const scaled = (norm - DEADZONE) / (1 - DEADZONE);
    const smooth = scaled * (0.45 + 0.55 * scaled);
    onChange(Math.cos(angle) * smooth, Math.sin(angle) * smooth);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    emitAnalog(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    emitAnalog(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, true);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      className="touch-none pointer-events-auto relative flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-[#f2c16b]/40 bg-[#0a0f1a]/62 shadow-lg"
      aria-label="Move Joystick"
    >
      <span className="absolute top-2.5 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/45" />
      <span className="absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/45" />
      <span className="absolute left-2.5 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/45" />
      <span className="absolute right-2.5 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/45" />
      <div className="h-14 w-14 rounded-full border border-[#f2c16b]/22" />
      <div
        className="absolute h-14 w-14 rounded-full border-2 transition-colors"
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          backgroundColor: knob.active ? 'rgba(244, 178, 86, 0.86)' : 'rgba(243, 239, 230, 0.28)',
          borderColor: knob.active ? 'rgba(255, 240, 198, 0.96)' : 'rgba(242, 193, 107, 0.55)',
        }}
      />
    </div>
  );
};
