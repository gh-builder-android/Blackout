import React, { useCallback, useEffect, useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
}

const DEADZONE = 0.07;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const touchIdRef = useRef<number | null>(null);
  const mouseActiveRef = useRef<boolean>(false);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const maxRadiusRef = useRef<number>(40);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const emitAnalog = useCallback((dx: number, dy: number, active: boolean) => {
    const maxR = maxRadiusRef.current;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky, active });

    const norm = clamped / maxR;
    if (norm < DEADZONE) {
      onChangeRef.current(0, 0);
      return;
    }
    const scaled = (norm - DEADZONE) / (1 - DEADZONE);
    const smooth = scaled * (0.45 + 0.55 * scaled);
    onChangeRef.current(Math.cos(angle) * smooth, Math.sin(angle) * smooth);
  }, []);

  const resetStick = useCallback(() => {
    touchIdRef.current = null;
    mouseActiveRef.current = false;
    setKnob({ x: 0, y: 0, active: false });
    onChangeRef.current(0, 0);
  }, []);

  const captureCenter = () => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return false;
    maxRadiusRef.current = Math.max(28, rect.width * 0.36);
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    return true;
  };

  // Independent native touch listeners keyed by touch.identifier so right-hand camera/buttons never interrupt movement
  useEffect(() => {
    const el = baseRef.current;
    if (!el) return;

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (touchIdRef.current !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      if (!captureCenter()) return;
      e.preventDefault();
      e.stopPropagation();
      touchIdRef.current = touch.identifier;
      emitAnalog(touch.clientX - centerRef.current.x, touch.clientY - centerRef.current.y, true);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchIdRef.current === null) return;
      const touch = findTouch(e.touches, touchIdRef.current);
      if (!touch) return;
      e.preventDefault();
      e.stopPropagation();
      emitAnalog(touch.clientX - centerRef.current.x, touch.clientY - centerRef.current.y, true);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchIdRef.current === null) return;
      if (!findTouch(e.changedTouches, touchIdRef.current)) return;
      e.preventDefault();
      e.stopPropagation();
      resetStick();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || touchIdRef.current !== null) return;
      if (!captureCenter()) return;
      e.preventDefault();
      e.stopPropagation();
      mouseActiveRef.current = true;
      emitAnalog(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, true);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseActiveRef.current) return;
      emitAnalog(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, true);
    };

    const onMouseUp = () => {
      if (!mouseActiveRef.current) return;
      resetStick();
    };

    const onVisibility = () => {
      if (document.hidden) resetStick();
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', resetStick);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', resetStick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [emitAnalog, resetStick]);

  return (
    <div
      ref={baseRef}
      className="joystick-responsive touch-none pointer-events-auto relative shrink-0 flex items-center justify-center rounded-full border-2 border-[#f2c16b]/42 bg-[#0a0f1a]/64 backdrop-blur-[2px] shadow-[0_6px_24px_rgba(0,0,0,0.48)]"
      aria-label="Move Joystick"
    >
      <span className="absolute top-2 h-1 w-1 rounded-full bg-[#f2c16b]/50" />
      <span className="absolute bottom-2 h-1 w-1 rounded-full bg-[#f2c16b]/50" />
      <span className="absolute left-2 h-1 w-1 rounded-full bg-[#f2c16b]/50" />
      <span className="absolute right-2 h-1 w-1 rounded-full bg-[#f2c16b]/50" />
      <div className="h-[44%] w-[44%] rounded-full border border-[#f2c16b]/28" />
      <div
        className="pointer-events-none absolute h-[44%] w-[44%] rounded-full border-2 will-change-transform"
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          transition: knob.active ? 'background-color 120ms ease, border-color 120ms ease' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms ease, border-color 140ms ease',
          backgroundColor: knob.active ? 'rgba(244, 178, 86, 0.92)' : 'rgba(243, 239, 230, 0.28)',
          borderColor: knob.active ? 'rgba(255, 240, 198, 0.98)' : 'rgba(242, 193, 107, 0.58)',
          boxShadow: knob.active ? '0 0 18px rgba(244, 178, 86, 0.45)' : 'none',
        }}
      />
    </div>
  );
};
