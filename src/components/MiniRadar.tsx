import React from 'react';
import { RadarMarker } from '../game/LoadsheddingEngine';

interface MiniRadarProps {
  playerYaw: number;
  markers: RadarMarker[];
  maxRange?: number;
}

export const MiniRadar: React.FC<MiniRadarProps> = ({ playerYaw, markers, maxRange = 54 }) => {
  const size = 66;
  const center = size / 2;
  const radius = center - 5;

  // Rotate world delta so "up" on the radar always matches camera forward direction
  const cos = Math.cos(-playerYaw);
  const sin = Math.sin(-playerYaw);

  return (
    <div
      className="pointer-events-none relative shrink-0 overflow-hidden rounded-full border border-[#f2c16b]/40 bg-[#080d18]/78 backdrop-blur-sm shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
      style={{ width: size, height: size }}
      aria-label="Neighborhood Radar"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={center} cy={center} r={radius} fill="none" stroke="rgba(242,193,107,0.18)" strokeWidth="1" />
        <circle cx={center} cy={center} r={radius * 0.55} fill="none" stroke="rgba(242,193,107,0.12)" strokeWidth="0.8" />
        <line x1={center} y1={center - radius} x2={center} y2={center + radius} stroke="rgba(242,193,107,0.1)" strokeWidth="0.7" />
        <line x1={center - radius} y1={center} x2={center + radius} y2={center} stroke="rgba(242,193,107,0.1)" strokeWidth="0.7" />
        <g className="radar-sweep">
          <path
            d={`M ${center} ${center} L ${center} ${center - radius} A ${radius} ${radius} 0 0 1 ${center + radius * 0.65} ${center - radius * 0.76} Z`}
            fill="rgba(115, 232, 173, 0.14)"
          />
          <line x1={center} y1={center} x2={center} y2={center - radius} stroke="rgba(115, 232, 173, 0.45)" strokeWidth="0.9" />
        </g>

        {markers.map((m) => {
          const rx = m.dx * cos - m.dz * sin;
          const rz = m.dx * sin + m.dz * cos;
          const dist = Math.hypot(rx, rz);
          const scale = dist > maxRange ? maxRange / dist : 1;
          const px = center + (rx * scale / maxRange) * (radius - 3);
          const py = center + (rz * scale / maxRange) * (radius - 3);

          if (m.kind === 'item') {
            return (
              <rect
                key={m.id}
                x={px - 2.6}
                y={py - 2.6}
                width="5.2"
                height="5.2"
                fill="#ffd86b"
                stroke="#291a04"
                strokeWidth="0.7"
                transform={`rotate(45 ${px} ${py})`}
              />
            );
          }
          if (m.kind === 'sister') {
            return <circle key={m.id} cx={px} cy={py} r="3.4" fill="#ff9ac4" stroke="#fff" strokeWidth="0.9" />;
          }
          if (m.kind === 'tea') {
            return <circle key={m.id} cx={px} cy={py} r="2.8" fill="#5ce0a0" stroke="#082417" strokeWidth="0.7" />;
          }
          if (m.kind === 'dog') {
            return <circle key={m.id} cx={px} cy={py} r="2.4" fill="#ff665c" />;
          }
          return <circle key={m.id} cx={px} cy={py} r="2.1" fill="#7fc4ff" opacity="0.9" />;
        })}

        {/* Player heading cone + center triangle */}
        <path
          d={`M ${center} ${center - 5} L ${center + 3.5} ${center + 3.5} L ${center} ${center + 1.5} L ${center - 3.5} ${center + 3.5} Z`}
          fill="#fff4d6"
        />
      </svg>
    </div>
  );
};
