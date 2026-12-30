import {AbsoluteFill, useVideoConfig} from 'remotion';
import {mix, saturate, seeded} from '../core/math';
import type {Look} from '../core/places';
import type {Style} from '../styles/types';

export const Sky: React.FC<{style: Style; look: Look; t: number}> = ({style, look, t}) => {
  const {width, height} = useVideoConfig();
  const px = style.engine === '3d' ? (style.pixelSize ?? 0) : 0;
  const cel = style.engine === '3d' && style.material === 'cel';
  const cut = style.engine === '2d' && (style.layers || style.outline);
  const bands = cel ? 6 : cut ? 5 : 1;
  const wash = style.engine === '2d' ? (style.wash ?? 0) : 0;
  const c = (v: string) => mix(saturate(v, style.saturation), '#ffffff', wash);
  // The horizon sits a little below the middle, so the gradient ends there.
  const low = height * 0.62;
  const r = seeded('stars');
  const sun = {x: width * 0.8, y: height * 0.17, r: Math.min(width, height) * 0.07};
  const square = style.foliage === 'cubes';
  const snap = (v: number) => (px ? Math.round(v / px) * px : v);
  return (
    <AbsoluteFill style={{background: c(look.skyLow)}}>
      <svg width={width} height={height} shapeRendering={px ? 'crispEdges' : 'auto'}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c(look.skyTop)} />
            <stop offset="1" stopColor={c(look.skyLow)} />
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
        {square ? (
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
      </svg>
    </AbsoluteFill>
  );
};
