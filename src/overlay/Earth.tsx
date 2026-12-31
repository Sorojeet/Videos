import {useVideoConfig} from 'remotion';
import type {Shot} from '../core/camera';
import {clamp, ease, lerp, mix, noise, smooth} from '../core/math';
import type {Scene} from '../core/schema';

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Colour of the Earth at a point on its face, where the edge is 1 away from the middle. Deep blue in the middle and pale at the rim, like an iris. */
const colorAt = (x: number, y: number) => {
  const far = Math.hypot(x, y);
  const sea = mix(mix('#123a80', '#2f7fdc', smooth(0.1, 0.55, far)), '#8fd4ff', smooth(0.7, 1, far) * 0.75);
  // Land keeps to a ring round the middle.
  const land = noise(x * 2.6 + 11.3, y * 2.6 + 4.1, 3) + smooth(0.2, 0.5, far) * 0.1;
  const cloud = noise(x * 2.2 + 31, y * 6 + 17, 8);
  const ground = land > 0.63 ? mix('#4fae5a', '#c9b878', smooth(0.7, 0.8, land)) : sea;
  const lit = mix(ground, '#ffffff', cloud > 0.68 || Math.abs(y) > 0.9 ? 0.8 : 0);
  return mix(lit, '#0a1838', smooth(0.5, 1.5, Math.hypot(x + 0.45, y + 0.45)) * 0.55);
};

/** The squares the globe is drawn with. Built once for each fineness. */
const built = new Map<number, {x: number; y: number; color: string}[]>();
const cellsFor = (across: number) => {
  const known = built.get(across);
  if (known) return known;
  const cells: {x: number; y: number; color: string}[] = [];
  for (let y = 0; y < across; y++) {
    for (let x = 0; x < across; x++) {
      const [u, v] = [((x + 0.5) / across) * 2 - 1, ((y + 0.5) / across) * 2 - 1];
      if (Math.hypot(u, v) > 1) continue;
      cells.push({x, y, color: colorAt(u, v)});
    }
  }
  built.set(across, cells);
  return cells;
};

/** The Earth, straight ahead in the sky of any style. It is far away, so it moves with the camera's turn but not its steps. */
export const Earth: React.FC<{earth: NonNullable<Scene['earth']>; shot: Shot; focal: number; t: number; cell: number; square: boolean; tint: (color: string) => string; ink?: string}> = ({earth, shot, focal, t, cell, square, tint, ink}) => {
  const {width, height} = useVideoConfig();
  const [dx, dy, dz] = shot.target.map((v, i) => v - shot.position[i]);
  const across = Math.atan2(dx, -dz);
  const down = Math.atan2(dy, Math.hypot(dx, dz));
  // It swings less than the camera does, as the sun does, so it stays in a tall frame.
  const x = width / 2 + Math.tan(clamp(rad(earth.side) - across * 0.3, -1.4, 1.4)) * focal;
  const y = height / 2 - Math.tan(clamp(rad(earth.up) - down, -1.4, 1.4)) * focal;
  const grown = ease((t - earth.at) / earth.seconds);
  const r = Math.tan(rad(lerp(earth.size, earth.to ?? earth.size, grown)) / 2) * focal;
  const fine = cell ? Math.max(8, Math.round((r * 2) / cell)) : square ? 22 : 64;
  const side = (r * 2) / fine;
  return (
    <g>
      <radialGradient id="air">
        {[[0, 0.6], [0.62, 0.5], [0.75, 0.2], [1, 0]].map(([at, o]) => <stop key={at} offset={at} stopColor={tint('#6fb8ff')} stopOpacity={o} />)}
      </radialGradient>
      <circle cx={x} cy={y} r={r * 1.55} fill="url(#air)" />
      <clipPath id="globe"><circle cx={x} cy={y} r={square || cell ? r * 2 : r} /></clipPath>
      <g clipPath="url(#globe)" shapeRendering="crispEdges">
        {cellsFor(fine).map((c) => <rect key={`${c.x}-${c.y}`} x={x - r + c.x * side} y={y - r + c.y * side} width={side + 0.6} height={side + 0.6} fill={tint(c.color)} />)}
      </g>
      {ink ? <circle cx={x} cy={y} r={r} fill="none" stroke={ink} strokeWidth={5} /> : null}
    </g>
  );
};
