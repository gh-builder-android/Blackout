import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
}

const MAX_RADIUS = 42;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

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
    updateKnob(e.clientX, e.clientY, true);
  };

  const updateKnob = (clientX: number, clientY: number, active: boolean) => {
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky, active });
    onChange(kx / MAX_RADIUS, ky / MAX_RADIUS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateKnob(e.clientX, e.clientY, true);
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
      className="touch-none pointer-events-auto relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border border-[#f2c16b]/35 bg-[#0a0f1a]/60"
      aria-label="Move Joystick"
    >
      {/* Subtle cardinal guide ticks */}
      <span className="absolute top-2 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/35" />
      <span className="absolute bottom-2 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/35" />
      <span className="absolute left-2 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/35" />
      <span className="absolute right-2 h-1.5 w-1.5 rounded-full bg-[#f2c16b]/35" />
      <div className="h-12 w-12 rounded-full border border-[#f2c16b]/20" />
      <div
        className="absolute h-12 w-12 rounded-full border transition-colors"
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          backgroundColor: knob.active ? 'rgba(244, 178, 86, 0.78)' : 'rgba(243, 239, 230, 0.24)',
          borderColor: knob.active ? 'rgba(255, 236, 184, 0.95)' : 'rgba(242, 193, 107, 0.5)',
        }}
      />
    </div>
  );
};
