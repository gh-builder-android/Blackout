import React from 'react';
import { RadarMarker, RadarWall } from '../game/LoadsheddingEngine';

interface MiniRadarProps {
  playerYaw: number;
  markers: RadarMarker[];
  walls?: RadarWall[];
  size?: number;
  maxRange?: number;
  onClick?: () => void;
}

export const MiniRadar: React.FC<MiniRadarProps> = ({
  playerYaw,
  markers,
  walls = [],
  size = 76,
  maxRange = 40,
  onClick,
}) => {
  const center = size / 2;
  const radius = center - 5;
  const scalePx = (radius - 3) / maxRange;

  // Rotate world delta so "up" on the map always matches camera forward direction
  const cos = Math.cos(-playerYaw);
  const sin = Math.sin(-playerYaw);
  const deg = (playerYaw * 180) / Math.PI;

  return (
    <button
      type="button"
      onClick={onClick}
      className="pointer-events-auto relative shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-[#f2c16b]/48 bg-[#070d18]/90 shadow-[0_6px_18px_rgba(0,0,0,0.58)] transition-transform active:scale-95 hover:border-[#ffd88a]"
      style={{ width: size, height: size }}
      aria-label="Open Map"
      title="ম্যাপ"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <clipPath id={`radar-clip-${size}`}>
            <circle cx={center} cy={center} r={radius} />
          </clipPath>
        </defs>

        <circle cx={center} cy={center} r={radius} fill="#08101c" stroke="rgba(242,193,107,0.22)" strokeWidth="1" />
        <circle cx={center} cy={center} r={radius * 0.55} fill="none" stroke="rgba(242,193,107,0.12)" strokeWidth="0.8" />
        <line x1={center} y1={center - radius} x2={center} y2={center + radius} stroke="rgba(242,193,107,0.09)" strokeWidth="0.7" />
        <line x1={center - radius} y1={center} x2={center + radius} y2={center} stroke="rgba(242,193,107,0.09)" strokeWidth="0.7" />

        {/* Real nearby alley walls / buildings rotated around player */}
        <g clipPath={`url(#radar-clip-${size})`}>
          <g transform={`translate(${center} ${center}) rotate(${deg})`}>
            {walls.map((wall, idx) => (
              <rect
                key={idx}
                x={(wall.dx - wall.w * 0.5) * scalePx}
                y={(wall.dz - wall.d * 0.5) * scalePx}
                width={Math.max(1.8, wall.w * scalePx)}
                height={Math.max(1.8, wall.d * scalePx)}
                rx={0.6}
                fill="rgba(168, 178, 198, 0.34)"
                stroke="rgba(242, 193, 107, 0.22)"
                strokeWidth="0.4"
              />
            ))}
          </g>
        </g>

        <g className="radar-sweep">
          <path
            d={`M ${center} ${center} L ${center} ${center - radius} A ${radius} ${radius} 0 0 1 ${center + radius * 0.58} ${center - radius * 0.81} Z`}
            fill="rgba(115, 232, 173, 0.12)"
          />
          <line x1={center} y1={center} x2={center} y2={center - radius} stroke="rgba(115, 232, 173, 0.36)" strokeWidth="0.8" />
        </g>

        {markers.map((m) => {
          const rx = m.dx * cos - m.dz * sin;
          const rz = m.dx * sin + m.dz * cos;
          const dist = Math.hypot(rx, rz);
          const clamp = dist > maxRange ? maxRange / dist : 1;
          const px = center + rx * clamp * scalePx;
          const py = center + rz * clamp * scalePx;

          if (m.kind === 'item') {
            const s = size > 120 ? 7.6 : 5.4;
            return (
              <rect
                key={m.id}
                x={px - s / 2}
                y={py - s / 2}
                width={s}
                height={s}
                fill="#ffd86b"
                stroke="#291a04"
                strokeWidth="0.8"
                transform={`rotate(45 ${px} ${py})`}
              />
            );
          }
          if (m.kind === 'sister') {
            return (
              <circle
                key={m.id}
                cx={px}
                cy={py}
                r={size > 120 ? 5.2 : 3.5}
                fill="#ff9ac4"
                stroke="#fff"
                strokeWidth="1"
              />
            );
          }
          if (m.kind === 'tea') {
            return (
              <circle
                key={m.id}
                cx={px}
                cy={py}
                r={size > 120 ? 4.4 : 3.0}
                fill="#5ce0a0"
                stroke="#072216"
                strokeWidth="0.8"
              />
            );
          }
          if (m.kind === 'dog') {
            return <circle key={m.id} cx={px} cy={py} r={size > 120 ? 3.8 : 2.5} fill="#ff665c" />;
          }
          return <circle key={m.id} cx={px} cy={py} r={size > 120 ? 3.4 : 2.2} fill="#7fc4ff" opacity="0.92" />;
        })}

        {/* Player heading triangle */}
        <path
          d={
            size > 120
              ? `M ${center} ${center - 7} L ${center + 5} ${center + 5} L ${center} ${center + 2.5} L ${center - 5} ${center + 5} Z`
              : `M ${center} ${center - 5} L ${center + 3.5} ${center + 3.5} L ${center} ${center + 1.5} L ${center - 3.5} ${center + 3.5} Z`
          }
          fill="#fff4d6"
        />
      </svg>
    </button>
  );
};
