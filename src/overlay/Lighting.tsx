import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Shot, Vec3} from '../core/camera';
import type {Lights} from '../core/drama';
import {lerp, mix} from '../core/math';
import {BACK_WALL, DOOR_X, LAMP, WINDOW} from '../core/places';
import type {ActorState} from '../core/pose';
import type {Cast, Scene} from '../core/schema';
import {makeProjection} from '../engine2d/projection';

type Glow = {at: Vec3; /** Metres. */ reach: number; color: string; power: number; /** Height against width. */ tall?: number};

/** Night in a room: the frame goes dark except around each light. Drawn over the picture, so it suits every style. */
export const Lighting: React.FC<{scene: Scene; shot: Shot; people: {cast: Cast; state: ActorState}[]; lights: Lights; t: number}> = ({scene, shot, people, lights, t}) => {
  const {width, height} = useVideoConfig();
  if (scene.place !== 'bedroom' || scene.time !== 'night') return null;
  const view = makeProjection(shot, width, height);
  const dark = lights.hall < 0.5;
  const base = mix(mix('#141a33', '#262f52', lights.hall), '#5a5874', lights.room);
  const glows: Glow[] = [
    {at: WINDOW, reach: 2.1, color: '#6d8fe0', power: 0.75},
    {at: [0.6, 0, -0.6], reach: 1.7, color: '#4a66b0', power: 0.5, tall: 0.35},
    {at: LAMP, reach: 4.6, color: '#ffb878', power: lights.room},
    {at: [DOOR_X, 0.02, BACK_WALL + 0.2], reach: 1.5, color: '#ffb45e', power: lights.hall * 0.95, tall: 0.75},
    {at: [DOOR_X, 1.2, BACK_WALL + 0.2], reach: 1.7, color: '#c98a55', power: lights.hall * 0.55, tall: 1.3},
    ...people.flatMap(({cast, state}): Glow[] => {
      const {x, z, pose, yaw} = state;
      const h = cast.height;
      const head = 1.68 * h + pose.lift - (pose.legL.swing > 1.2 ? 0.8 : 0);
      const out: Glow[] = [];
      if (pose.phone) out.push({at: [x + Math.sin(yaw) * 0.3, head - 0.2, z + Math.cos(yaw) * 0.3], reach: 1.05 + Math.sin(t * 5) * 0.02, color: '#cfe2ff', power: 1});
      // Just enough to find a face in the dark.
      else if (dark) out.push({at: [x, head, z], reach: 0.6, color: pose.feel === 'sinister' ? '#d8483c' : '#8ea6dd', power: 0.8});
      return out;
    }),
  ];
  const seen = glows.flatMap((g, i) => {
    const p = view.point(g.at);
    return g.power > 0.01 && p.depth > 0.6 ? [{...g, i, x: p.x, y: p.y, r: g.reach * p.perMetre}] : [];
  });
  return (
    <AbsoluteFill style={{mixBlendMode: 'multiply'}}>
      <svg width={width} height={height}>
        <defs>
          {seen.map(({i, color}) => (
            <radialGradient key={i} id={`glow${i}`}>
              {[0, 0.25, 0.5, 0.75, 1].map((at) => (
                <stop key={at} offset={at} stopColor={color} stopOpacity={lerp(1, 0, at) ** 1.6} />
              ))}
            </radialGradient>
          ))}
        </defs>
        <rect width={width} height={height} fill={base} />
        {seen.map(({i, x, y, r, power, tall = 1}) => (
          <ellipse key={i} cx={x} cy={y} rx={r} ry={r * tall} fill={`url(#glow${i})`} opacity={power} style={{mixBlendMode: 'screen'}} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const Vignette: React.FC<{amount: number}> = ({amount}) => (
  <AbsoluteFill style={{background: `radial-gradient(ellipse 75% 70% at 50% 46%, transparent 45%, rgba(2, 3, 8, ${amount}) 100%)`}} />
);
