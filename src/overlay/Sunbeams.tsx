import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Rig} from '../core/lighting';

/** Sunbeams that cross the frame outdoors. */
export const Sunbeams: React.FC<{rig: Rig; t: number}> = ({rig, t}) => {
  const {width, height} = useVideoConfig();
  const unit = Math.min(width, height) / 1080;
  const beams = rig.beams.power;
  if (beams < 0.02) return null;
  return (
        <AbsoluteFill style={{mixBlendMode: 'screen', opacity: beams}}>
          <svg width={width} height={height}>
            <defs>
              <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={rig.beams.color} stopOpacity="0.85" />
                <stop offset="0.75" stopColor={rig.beams.color} stopOpacity="0" />
              </linearGradient>
              <radialGradient id="flare">
                <stop offset="0" stopColor={rig.beams.color} stopOpacity="0.8" />
                <stop offset="1" stopColor={rig.beams.color} stopOpacity="0" />
              </radialGradient>
              <filter id="softbeam" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation={16 * unit} /></filter>
            </defs>
            <ellipse cx={width * 0.96} cy={height * 0.04} rx={width * 0.75} ry={width * 0.75} fill="url(#flare)" />
            <g filter="url(#softbeam)">
              {[[24, 0.07], [35, 0.12], [47, 0.06], [58, 0.1]].map(([angle, wide], i) => (
                <path key={angle} transform={`translate(${width * 1.02} ${-height * 0.04}) rotate(${angle + Math.sin(t * 0.25 + i * 1.7) * 1.6})`} d={`M${-width * 0.02} 0H${width * 0.02}L${width * wide} ${height * 1.1}H${-width * wide}Z`} fill="url(#beam)" opacity={0.42 + 0.16 * Math.sin(t * 0.5 + i * 2.3)} />
              ))}
            </g>
          </svg>
        </AbsoluteFill>
  );
};
