import {AbsoluteFill, useVideoConfig} from 'remotion';
import {clamp, mix, saturate, seeded} from '../core/math';
import type {Shot} from '../core/camera';
import type {Rig} from '../core/lighting';
import type {Scene} from '../core/schema';
import {Earth} from './Earth';
import {Moons} from './Moons';
import type {Look} from '../core/places';
import type {Style} from '../styles/types';

export const Sky: React.FC<{shot: Shot; style: Style; rig?: Rig; look: Look; t: number; fireworks?: boolean; earth?: Scene['earth']; moons?: Scene['moons']}> = ({shot, style, rig, look, t, fireworks, earth, moons = []}) => {
  const {width, height} = useVideoConfig();
  const px = style.engine === '3d' ? (style.pixelSize ?? 0) : 0;
  const cel = style.engine === '3d' && style.material === 'cel';
  const cut = style.engine === '2d' && (style.layers || style.outline);
  const bands = cel ? 6 : cut ? 5 : 1;
  const wash = style.engine === '2d' ? (style.wash ?? 0) : 0;
  const haze = rig?.fog.color;
  const c = (v: string) => mix(saturate(v, style.saturation), '#ffffff', wash);
  // The horizon sits a little below the middle, so the gradient ends there.
  // It follows the camera up and down, and the sun follows it from side to side.
  const [dx, dy, dz] = shot.target.map((v, i) => v - shot.position[i]);
  const focal = height / 2 / Math.tan((shot.fov * Math.PI) / 360);
  const horizon = height / 2 + (focal * dy) / Math.max(0.01, Math.hypot(dx, dz));
  const low = Math.min(height * 1.6, Math.max(height * 0.25, horizon + height * 0.06));
  const across = -Math.atan2(dx, -dz) * focal * 0.6;
  const r = seeded('stars');
  const sun = {x: width * 0.8 + across, y: low - height * 0.45, r: Math.min(width, height) * 0.07};
  const square = style.foliage === 'cubes';
  const snap = (v: number) => (px ? Math.round(v / px) * px : v);
  return (
    <AbsoluteFill style={{rotate: `${shot.roll}deg`, scale: `${1 + Math.abs(shot.roll) * 0.022}`, background: haze ?? c(look.skyLow)}}>
      <svg width={width} height={height} shapeRendering={px ? 'crispEdges' : 'auto'}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c(look.skyTop)} />
            <stop offset="1" stopColor={haze ?? c(look.skyLow)} />
          </linearGradient>
        </defs>
        {bands === 1 ? (
          <rect width={width} height={low} fill="url(#sky)" />
        ) : (
          Array.from({length: bands}, (_, i) => (
            <rect key={i} y={snap((i * low) / bands)} width={width} height={low / bands + 6} fill={c(mix(look.skyTop, look.skyLow, i / bands))} />
          ))
        )}
        {look.stars
          ? Array.from({length: 90}, (_, i) => {
              const size = px ? px : r(1.5, 4);
              const twinkle = 0.55 + 0.45 * Math.sin(t * r(1, 3) + i);
              return <rect key={i} x={snap(r(0, width))} y={snap(r(0, low * 0.9))} width={size} height={size} rx={px || square ? 0 : size / 2} fill="#ffffff" opacity={twinkle} />;
            })
          : null}
        {rig && !earth && !moons.length ? (
          <>
            <radialGradient id="corona">
              {[[0, 0.95], [0.12, 0.6], [0.35, 0.24], [1, 0]].map(([at, o]) => <stop key={at} offset={at} stopColor={rig.beams.color} stopOpacity={o} />)}
            </radialGradient>
            <circle cx={sun.x} cy={sun.y} r={sun.r * 7} fill="url(#corona)" opacity={look.stars ? 0.45 : 0.9} />
          </>
        ) : null}
        {earth ? (
          <Earth earth={earth} shot={shot} focal={focal} t={t} cell={px} square={square} tint={c} ink={style.engine === '2d' || style.outline ? style.outline?.color : undefined} />
        ) : moons.length ? (
          <Moons moons={moons} shot={shot} focal={focal} t={t} cell={px} square={square} tint={c} ink={style.engine === '2d' || style.outline ? style.outline?.color : undefined} />
        ) : square ? (
          <rect x={sun.x - sun.r} y={sun.y - sun.r} width={sun.r * 2} height={sun.r * 2} rx={8} fill={look.sun} />
        ) : px ? (
          // A disc built from whole pixels.
          Array.from({length: Math.floor((sun.r * 2) / px)}, (_, i) => {
            const dy = i * px - sun.r + px / 2;
            const half = snap(Math.sqrt(Math.max(0, sun.r ** 2 - dy ** 2)));
            return <rect key={i} x={snap(sun.x) - half} y={snap(sun.y) + i * px - snap(sun.r)} width={half * 2} height={px} fill={look.sun} />;
          })
        ) : (
          <>
            {bands === 1 ? <circle cx={sun.x} cy={sun.y} r={sun.r * 1.7} fill={look.sun} opacity={0.22} /> : null}
            <circle
              cx={sun.x}
              cy={sun.y}
              r={sun.r}
              fill={look.sun}
              stroke={style.engine === '2d' || style.outline ? style.outline?.color : undefined}
              strokeWidth={cel ? 6 : 4}
            />
          </>
        )}
        {fireworks ? <Fireworks t={t} width={width} height={height} px={px} square={square} /> : null}
      </svg>
    </AbsoluteFill>
  );
};

const SPARKS = ['#ffd23f', '#ff5d8f', '#5ce1e6', '#b57bff', '#7dff9b', '#ffffff'];
const EVERY = 0.38;
const LIFE = 1.9;

/** Rockets go up at a steady rate, each one bursting in its own place, size and colour. */
const Fireworks: React.FC<{t: number; width: number; height: number; px: number; square: boolean}> = ({t, width, height, px, square}) => {
  const unit = Math.min(width, height);
  const newest = Math.floor(t / EVERY);
  const snap = (v: number) => (px ? Math.round(v / px) * px : v);
  // The first burst is already under way as the scene opens.
  return Array.from({length: 6}, (_, k) => newest - k + 1).map((n) => {
    const r = seeded(`firework-${n}`);
    const x = r(0.12, 0.88) * width;
    const y = r(0.06, 0.4) * height;
    const color = SPARKS[Math.floor(r(0, SPARKS.length - 0.001))];
    const reach = r(0.26, 0.46) * unit;
    const age = (t - (n - 1) * EVERY) / LIFE;
    if (age < 0 || age > 1) return null;
    const spread = 1 - (1 - age) ** 3;
    return (
      <g key={n} opacity={clamp((1 - age) * 2.6)}>
        {[1, 0.62, 0.3].flatMap((ring, j) =>
          Array.from({length: 18 - j * 5}, (_, i) => {
            const angle = ((i + j * 0.5) / (18 - j * 5)) * Math.PI * 2;
            // Each spark leaves a short trail and droops as it slows.
            return [0, 0.07, 0.14].map((lag, q) => {
              const d = Math.max(0, spread - lag * (1 - age)) * reach * ring;
              const size = Math.max(px, unit * 0.019 * (1 - q * 0.28) * (1 - age * 0.5));
              return (
                <rect
                  key={`${j}-${i}-${q}`}
                  x={snap(x + Math.cos(angle) * d - size / 2)}
                  y={snap(y + Math.sin(angle) * d + age * age * reach * 0.35 - size / 2)}
                  width={size}
                  height={size}
                  rx={px || square ? 0 : size / 2}
                  fill={j === 1 ? '#ffffff' : color}
                  opacity={1 - q * 0.3}
                />
              );
            });
          }),
        )}
      </g>
    );
  });
};
