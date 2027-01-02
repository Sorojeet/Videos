import {useVideoConfig} from 'remotion';
import type {Shot} from '../core/camera';
import {clamp, ease, mix, noise, smooth} from '../core/math';
import type {Moon} from '../core/schema';

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** An eclipse's red: bright in the middle, deep at the rim. */
const EERIE = ['#ff3a22', '#9c0c18'];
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
    const turned = moon.reddensAt === undefined ? 0 : clamp((t - moon.reddensAt) / moon.reddensFor);
    const blocks = square || cell > 0;
    const across2 = cell ? Math.max(8, Math.round((r * 2) / cell)) : square ? 18 : 56;
    const side = (r * 2) / across2;
    const rows = Array.from({length: across2}, (_, i) => ((i + 0.5) / across2) * 2 - 1);
    const face = rows.flatMap((v) => rows.map((u) => {
      if (Math.hypot(u, v) > 1) return null;
      // The whole face turns at once, like a moon in eclipse, and its seas still show.
      const stone = stoneAt(u, v);
      const red = mix(mix(EERIE[0], EERIE[1], smooth(0.1, 1.05, Math.hypot(u, v))), stone, 0.06);
      return <rect key={`${u}-${v}`} x={x + u * r - side / 2} y={y + v * r - side / 2} width={side + 0.6} height={side + 0.6} fill={tint(mix(stone, mix(red, '#5a0a18', SEAS.some(([a, b, far]) => Math.hypot(u - a, v - b) < far) ? 0.3 : 0), ease(turned)))} />;
    }));
    return (
      <g key={k}>
        <radialGradient id={`moonlight${k}`}>
          {[[0, 0.8], [0.3, 0.4], [0.6, 0.12], [1, 0]].map(([at, o]) => <stop key={at} offset={at} stopColor={mix('#dfe6ff', '#ff2a24', ease(turned))} stopOpacity={o} />)}
        </radialGradient>
        <circle cx={x} cy={y} r={r * (3 + ease(turned) * (3 + Math.sin(t * 2.2) * 0.25))} fill={`url(#moonlight${k})`} />
        <clipPath id={`moon${k}`}><circle cx={x} cy={y} r={blocks ? r * 2 : r} /></clipPath>
        <g clipPath={`url(#moon${k})`} shapeRendering="crispEdges">{face}</g>
        {ink ? <circle cx={x} cy={y} r={r} fill="none" stroke={ink} strokeWidth={5} /> : null}
      </g>
    );
  });
};
