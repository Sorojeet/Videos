import {useVideoConfig} from 'remotion';
import type {Shot} from '../core/camera';
import {clamp, ease, lerp, mix, noise, seeded, smooth} from '../core/math';
import type {Moon} from '../core/schema';

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const BLOOD = ['#ff3b30', '#c4121c', '#7d0712'];
/** Grey seas at fixed places, so every moon is the same moon. */
const SEAS: [number, number, number][] = [[-0.35, -0.3, 0.34], [0.3, -0.05, 0.26], [-0.1, 0.42, 0.3], [0.5, -0.5, 0.16], [-0.62, 0.22, 0.14]];

const stoneAt = (x: number, y: number) => {
  const sea = SEAS.some(([a, b, r]) => Math.hypot(x - a, y - b) < r * (0.8 + noise(x * 3 + 7, y * 3 + 2, 4) * 0.4));
  return mix(sea ? '#c5c3cf' : '#f6f2e2', '#8f90b0', smooth(0.6, 1.5, Math.hypot(x + 0.35, y + 0.35)) * 0.6);
};

/** Moons in the sky of any style. Like the Earth, they move with the camera's turn but not its steps. */
export const Moons: React.FC<{moons: Moon[]; shot: Shot; focal: number; t: number; cell: number; square: boolean; tint: (color: string) => string; ink?: string}> = ({moons, shot, focal, t, cell, square, tint, ink}) => {
  const {width, height} = useVideoConfig();
  const [dx, dy, dz] = shot.target.map((v, i) => v - shot.position[i]);
  const across = Math.atan2(dx, -dz);
  const down = Math.atan2(dy, Math.hypot(dx, dz));
  return moons.map((moon, k) => {
    const x = width / 2 + Math.tan(clamp(rad(moon.side) - across * 0.3, -1.4, 1.4)) * focal;
    const y = height / 2 - Math.tan(clamp(rad(moon.up) - down, -1.4, 1.4)) * focal;
    const r = Math.tan(rad(moon.size) / 2) * focal;
    const bled = moon.bleedAt === undefined ? 0 : clamp((t - moon.bleedAt) / moon.bleedFor);
    const blocks = square || cell > 0;
    const across2 = cell ? Math.max(8, Math.round((r * 2) / cell)) : square ? 18 : 56;
    const side = (r * 2) / across2;
    const rows = Array.from({length: across2}, (_, i) => ((i + 0.5) / across2) * 2 - 1);
    const face = rows.flatMap((v) => rows.map((u) => {
      if (Math.hypot(u, v) > 1) return null;
      // The stain wells up at the top and soaks down unevenly.
      const edge = lerp(-1.5, 1.6, ease(bled)) + (noise(u * 2.3 + 9, 3.1, 6) - 0.5) * 1.1;
      const red = bled > 0 ? 1 - smooth(edge - 0.2, edge + 0.12, v) : 0;
      const blood = mix(BLOOD[0], BLOOD[1], clamp(Math.hypot(u + 0.3, v + 0.3)));
      return <rect key={`${u}-${v}`} x={x + u * r - side / 2} y={y + v * r - side / 2} width={side + 0.6} height={side + 0.6} fill={tint(mix(stoneAt(u, v), mix(blood, stoneAt(u, v), 0.14), red))} />;
    }));
    // It runs off the bottom edge in streams of different lengths.
    const random = seeded(`blood-${k}`);
    const wide = blocks ? Math.max(side, cell) : r * 0.1;
    const streams = [-0.72, -0.44, -0.22, 0.02, 0.24, 0.5, 0.76].map((u, i) => {
      const [start, long] = [random(0.35, 0.62), random(0.5, 1.7) * (1 - Math.abs(u) * 0.45)];
      const run = bled >= 1 ? 1 + (t - (moon.bleedAt ?? 0) - moon.bleedFor) * 0.12 : ease((bled - start) / (1 - start));
      if (run <= 0) return null;
      const top = y + Math.sqrt(1 - u * u) * r - side;
      const tall = run * long * r;
      const snap = (v: number) => (blocks ? Math.round(v / side) * side : v);
      const left = x + snap(u * r) - wide / 2;
      return (
        <g key={i}>
          <rect x={left} y={top} width={wide} height={snap(tall) + side} rx={blocks ? 0 : wide / 2} fill={tint(BLOOD[i % 2 ? 1 : 2])} />
          <rect x={left - wide * 0.14} y={top + snap(tall)} width={wide * 1.28} height={wide * 1.28} rx={blocks ? 0 : wide * 0.64} fill={tint(BLOOD[0])} />
        </g>
      );
    });
    return (
      <g key={k}>
        <radialGradient id={`moonlight${k}`}>
          {[[0, 0.8], [0.3, 0.4], [0.6, 0.12], [1, 0]].map(([at, o]) => <stop key={at} offset={at} stopColor={mix('#dfe6ff', '#ff2a24', ease(bled))} stopOpacity={o} />)}
        </radialGradient>
        <circle cx={x} cy={y} r={r * (3 + bled * 2.2)} fill={`url(#moonlight${k})`} />
        <g shapeRendering="crispEdges">{blocks ? streams : null}</g>
        {blocks ? null : streams}
        <clipPath id={`moon${k}`}><circle cx={x} cy={y} r={blocks ? r * 2 : r} /></clipPath>
        <g clipPath={`url(#moon${k})`} shapeRendering="crispEdges">{face}</g>
        {ink ? <circle cx={x} cy={y} r={r} fill="none" stroke={ink} strokeWidth={5} /> : null}
      </g>
    );
  });
};
