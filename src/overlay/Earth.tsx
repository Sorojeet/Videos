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

/** How far the lids are open at this moment. */
const openAt = ({blinkAt, blinkFor}: NonNullable<Scene['earth']>, t: number) => {
  if (blinkAt === undefined) return 1;
  // A lid falls faster than it rises.
  return Math.max(1 - ease((t - blinkAt + 0.18) / 0.18), ease((t - blinkAt - blinkFor) / 0.34));
};

/** The face round the Earth, when it is a giant's eye: dark skin-toned lids with a gap between them, and lashes. Drawn from `r`, the radius of the Earth. */
const Lids: React.FC<{x: number; y: number; r: number; open: number; step: number; tint: (color: string) => string; children: React.ReactNode}> = ({x, y, r, open, step, tint, children}) => {
  const {width, height} = useVideoConfig();
  const [half, over] = [r * 1.75, Math.max(width, height) * 2];
  const curve = (u: number) => Math.max(0, 1 - u * u) ** 0.8;
  const top = (u: number) => r * (0.42 - 1.28 * open * curve(u) + 0.1 * (1 - curve(u)) - 0.42 * (1 - curve(u)));
  const base = (u: number) => r * (0.42 + 0.42 * open * curve(u) - 0.42 * (1 - curve(u)) + 0.1 * (1 - curve(u)));
  const snap = (v: number) => (step ? Math.round(v / step) * step : v);
  const n = step ? Math.max(6, Math.round((half * 2) / step)) : 60;
  // In blocks, each column keeps one height, so the edge is a staircase.
  const edge = (f: (u: number) => number, lift = 0) => Array.from({length: n}, (_, i) => {
    const [a, b] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
    return step ? [[a, snap(f((a + b) / 2)) + lift], [b, snap(f((a + b) / 2)) + lift]] : [[a, f(a) + lift], [b, f(b) + lift]];
  }).flat().map(([u, v]) => `${x + u * half},${y + v}`);
  const gap = [...edge(top), ...edge(base).reverse()].join(' ');
  const skin = tint('#8d6a74');
  const lash = (u: number, up: boolean) => {
    const [px, py] = [x + u * half, y + (up ? top(u) : base(u))];
    const long = r * (up ? 0.46 : 0.18) * (0.75 + 0.25 * curve(u));
    // Shut lids point their lashes down.
    const lean = u * 38 * (up ? 1 : -1);
    const down = up ? 1 - open : 0;
    return <rect key={`${up}-${u}`} x={px - r * 0.045} y={up ? py - long + r * 0.05 : py - r * 0.03} width={r * (up ? 0.09 : 0.05)} height={long} rx={step ? 0 : r * 0.04} fill={tint('#1a1018')} transform={`rotate(${lean * (1 - down * 2) + down * 180} ${px} ${py})`} />;
  };
  const spots = Array.from({length: 9}, (_, i) => -0.84 + i * 0.21);
  return (
    <g shapeRendering={step ? 'crispEdges' : 'auto'}>
      <clipPath id="gap"><polygon points={gap} /></clipPath>
      <rect x={-over / 2} y={-over / 2} width={over} height={over} fill={skin} />
      <polyline points={edge(top, -r * 0.3).join(' ')} fill="none" stroke={tint('#6d4f5c')} strokeWidth={r * 0.07} />
      <polyline points={edge(base, r * 0.24).join(' ')} fill="none" stroke={tint('#7a5965')} strokeWidth={r * 0.05} />
      <g clipPath="url(#gap)">
        <rect x={x - half} y={y - r * 2} width={half * 2} height={r * 4} fill={tint('#e9eef8')} />
        {children}
        <polyline points={edge(top, r * 0.1).join(' ')} fill="none" stroke="#0a1030" strokeOpacity={0.4} strokeWidth={r * 0.2} />
      </g>
      <polyline points={edge(top).join(' ')} fill="none" stroke={tint('#1a1018')} strokeWidth={r * 0.09} />
      <polyline points={edge(base).join(' ')} fill="none" stroke={tint('#4a3040')} strokeWidth={r * 0.04} />
      {spots.map((u) => lash(u, true))}
      {spots.map((u) => lash(u, false))}
    </g>
  );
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
  const globe = (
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
  if (!earth.eye) return globe;
  const pupil = r * 0.36;
  const dot = (at: [number, number], size: number, color: string) => (square || cell
    ? <rect x={x + at[0] - size} y={y + at[1] - size} width={size * 2} height={size * 2} fill={tint(color)} />
    : <circle cx={x + at[0]} cy={y + at[1]} r={size} fill={tint(color)} />);
  return (
    <Lids x={x} y={y} r={r} open={openAt(earth, t)} step={cell || (square ? side : 0)} tint={tint}>
      {globe}
      {dot([0, 0], pupil, '#070b18')}
      {dot([pupil * 0.75, -pupil * 0.85], pupil * 0.34, '#ffffff')}
    </Lids>
  );
};
