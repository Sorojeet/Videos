import * as THREE from 'three';
import {mix, shade} from '../core/math';
import type {ActorState, Limb} from '../core/pose';
import type {Cast} from '../core/schema';
import {armsOf, fingerUp, hipHeight, hips, shoulders} from '../core/skeleton';
import type {Body} from '../styles/types';

export type Pen = {
  /** Turns a story colour into the colour or gradient to draw with. */
  fill: (color: string) => string;
  solid: (color: string) => string;
  ink?: string;
  /** Ink width in the units being drawn in. */
  inkWidth: number;
};

const turn = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** Poses the same skeleton the 3D styles use, then flattens it. Units are metres, y points down. */
export const drawPerson = (cast: Cast, body: Body, state: ActorState, cameraYaw: number, blink: boolean, pen: Pen) => {
  const {pose} = state;
  const robot = cast.kind === 'robot';
  const metal = '#8a93a6';
  const raw = Math.atan2(Math.sin(state.yaw - cameraYaw), Math.cos(state.yaw - cameraYaw));
  // Flat characters read best in three-quarter view, never in exact profile.
  const yaw = Math.abs(raw) <= Math.PI / 2 + 0.01 ? raw * 0.68 : raw;
  const side = Math.sin(yaw);
  const front = Math.cos(yaw);
  const facing = front > -0.2;
  const [tw, th, td] = body.torso;
  const root = turn(0, yaw, 0).multiply(move(0, hipHeight(body, pose), 0));
  const chest = root.clone().multiply(turn(pose.lean, pose.twist, pose.sway));
  const neck = chest.clone().multiply(move(0, th - 0.02, 0)).multiply(turn(pose.nod, 0, pose.tilt));
  const at = (m: THREE.Matrix4, x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(m);
    return {x: v.x, y: -v.y, z: v.z};
  };
  type P = ReturnType<typeof at>;

  const stroke = (key: string, points: P[], width: number, color: string) => {
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join('');
    const line = {d, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round'} as const;
    return (
      <g key={key}>
        {pen.ink ? <path {...line} stroke={pen.ink} strokeWidth={width + pen.inkWidth * 2} /> : null}
        <path {...line} stroke={pen.solid(color)} strokeWidth={width} />
      </g>
    );
  };
  const ink = pen.ink ? {stroke: pen.ink, strokeWidth: pen.inkWidth} : {};

  const chain = (base: THREE.Matrix4, limb: Limb, s: number, length: number, knee: boolean) => {
    const upper = base.clone().multiply(turn(-limb.swing, 0, s * limb.spread));
    const lower = upper.clone().multiply(move(0, -length / 2, 0)).multiply(turn(knee ? limb.bend : -limb.bend, 0, 0));
    return {a: at(upper, 0, 0, 0), b: at(lower, 0, 0, 0), c: at(lower, 0, -length / 2, 0), toe: at(lower, 0, -length / 2, body.legWidth * 0.75)};
  };

  const shoulder = shoulders(body);
  const {left, right} = armsOf(body, pose);
  const skinned = robot ? '#c9d2df' : cast.skin;
  const arms = ([1, -1] as const).map((s) => {
    const {a, b, c} = chain(chest.clone().multiply(move(s * shoulder.x, shoulder.y, 0)), s === 1 ? left : right, s, body.arm, false);
    const w = body.armWidth;
    return {
      // A hand holding a phone up is always in front.
      z: facing && ((s === -1 && pose.phone) || (pose.touch && s === (pose.touch.what === 'hand' ? pose.touch.side : -1))) ? 1 : a.z,
      node: (
        <g key={`arm${s}`}>
          {stroke('lower', [b, c], w * 0.85, robot ? metal : cast.skin)}
          {stroke('hand', [c, {...c, y: c.y + 0.001}], w * 1.25, robot ? metal : cast.skin)}
          {s === -1 && pose.phone ? (
            // From the front we see the back of the phone, lit round the edge by its own screen.
            <g transform={`translate(${c.x} ${c.y - w * 0.75}) rotate(6)`}>
              <rect x={-0.085} y={-0.15} width={0.17} height={0.3} rx={0.025} fill="#d6e8ff" />
              {facing ? <rect x={-0.076} y={-0.141} width={0.152} height={0.282} rx={0.02} fill="#171b26" /> : null}
              {facing ? <circle cx={0.04} cy={-0.105} r={0.017} fill="#3a4258" /> : null}
            </g>
          ) : null}
          {s === -1 && pose.phone ? stroke('thumb', [{...c, x: c.x - 0.07}, {...c, x: c.x + 0.05}], w * 0.55, robot ? metal : cast.skin) : null}
          {stroke('upper', [a, {x: a.x + (b.x - a.x) * 1.12, y: a.y + (b.y - a.y) * 1.12, z: 0}], w, a.z < -0.02 ? shade(cast.top, -0.15) : a.z > 0.02 && !pen.ink ? shade(cast.top, -0.09) : cast.top)}
        </g>
      ),
    };
  });
  const legs = ([1, -1] as const)
    .map((s) => {
      const {a, b, c, toe} = chain(root.clone().multiply(move(s * hips(body), 0, 0)), s === 1 ? pose.legL : pose.legR, s, body.leg, true);
      const color = robot ? metal : cast.bottom;
      return {
        z: a.z,
        node: (
          <g key={`leg${s}`}>
            {stroke('leg', [a, b, c], body.legWidth, a.z < -0.02 ? shade(color, -0.15) : color)}
            {stroke('shoe', [c, toe], body.legWidth * 0.9, shade(cast.bottom, -0.45))}
          </g>
        ),
      };
    })
    .sort((p, q) => p.z - q.z);

  const width = tw * Math.abs(front) + td * Math.abs(side);
  const low = at(chest, 0, 0, 0);
  const high = at(chest, 0, th, 0);
  const angle = (Math.atan2(high.x - low.x, low.y - high.y) * 180) / Math.PI;
  const torso = (
    <g key="torso" transform={`translate(${low.x} ${low.y}) rotate(${angle})`}>
      <rect x={-width / 2} y={-th} width={width} height={th * 1.06} rx={0.13} fill={pen.fill(cast.top)} {...ink} />
      <path d={`M${-width / 2} ${-th * 0.16}H${width / 2}V${-0.02}Q${width / 2} ${th * 0.08} ${width / 2 - 0.1} ${th * 0.08}H${-width / 2 + 0.1}Q${-width / 2} ${th * 0.08} ${-width / 2} -0.02Z`} fill={pen.solid(robot ? metal : cast.bottom)} {...ink} />
      {!robot && front > 0.3 && cast.outfit === 'hoodie' ? (
        <>
          <rect x={-width * 0.44} y={-th * 1.05} width={width * 0.88} height={th * 0.16} rx={th * 0.08} fill={pen.solid(shade(cast.top, -0.12))} />
          <rect x={-width * 0.28 + side * 0.06} y={-th * 0.46} width={width * 0.56} height={th * 0.24} rx={0.04} fill={pen.solid(shade(cast.top, -0.12))} />
          {[-1, 1].map((s) => <path key={s} d={`M${s * width * 0.12 + side * 0.06} ${-th * 0.9}v${th * 0.28}`} stroke={pen.solid('#ffffff')} strokeWidth={0.028} strokeLinecap="round" />)}
        </>
      ) : null}
      {!robot && front > 0.3 && cast.outfit === 'coat' ? (
        <>
          <path d={`M${side * 0.06 - width * 0.17} ${-th}h${width * 0.34}L${side * 0.06} ${-th * 0.48}Z`} fill={pen.solid('#f7f4ec')} />
          <path d={`M${side * 0.06} ${-th * 0.48}V${th * 0.06}`} stroke={pen.solid(shade(cast.top, -0.3))} strokeWidth={0.015} />
          {[0.36, 0.2].map((y) => <circle key={y} cx={side * 0.06 + 0.04} cy={-th * y} r={0.02} fill={pen.solid(shade(cast.top, -0.45))} />)}
        </>
      ) : null}
      {robot && front > 0 ? <rect x={-width * 0.25 + side * 0.06} y={-th * 0.78} width={width * 0.5} height={th * 0.3} rx={0.03} fill="#ffe27a" /> : null}
    </g>
  );

  const r = body.head / 2;
  const centre = at(neck, 0, r, 0);
  const crown = at(neck, 0, body.head, 0);
  const headTilt = (Math.atan2(crown.x - centre.x, centre.y - crown.y) * 180) / Math.PI;
  const slide = side * r * 0.5;
  const eyeInk = robot ? '#9dfcff' : '#23202b';
  const squeeze = 1 - Math.abs(side) * 0.25;
  const hair = robot ? 'none' : cast.hairStyle === 'bun' ? 'long' : cast.hairStyle;
  const hairFill = pen.fill(cast.hair);
  const R = r * 1.07;
  const shocked = pose.feel === 'shocked';
  // Shock and sorrow use the raised brows of fear.
  const feel = shocked || pose.feel === 'sad' ? 'scared' : pose.feel;
  const mouth = shocked ? Math.max(0.6, pose.mouth) : pose.mouth;
  const [lipEnd, lipMiddle] = feel === 'scared' ? [0.5, 0.36] : feel === 'calm' ? [0.44, 0.47] : [0.34, 0.56];
  const headPlace = `translate(${centre.x} ${centre.y}) rotate(${headTilt})`;
  // Long hair hangs behind the body, unless the character has their back to us.
  const longHair =
    hair === 'long' ? (
      <g key="hair" transform={headPlace}>
        <rect x={-R * 1.02 - side * r * 0.35} y={-R * 0.9} width={R * 2.04} height={R * 2.35} rx={R * 0.75} fill={pen.solid(shade(cast.hair, -0.12))} {...ink} />
      </g>
    ) : null;
  const headNode = (
    <g key="head" transform={headPlace}>
      {robot ? (
        <>
          <path d={`M0 ${-r}V${-r - 0.2}`} stroke={pen.ink ?? pen.solid(metal)} strokeWidth={0.045} />
          <circle cy={-r - 0.24} r={0.075} fill="#ff5d5d" {...ink} />
          <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.35} fill={pen.fill(cast.top)} {...ink} />
          {facing ? <rect x={-r * 0.78 + slide * 0.32} y={-r * 0.62} width={r * 1.56} height={r * 1.28} rx={r * 0.25} fill="#232838" /> : null}
        </>
      ) : (
        <circle r={r} fill={pen.solid(cast.skin)} {...ink} />
      )}
      {facing ? (
        <>
          {[-1, 1].map((s) => {
            const x = s * r * 0.36 * squeeze + slide;
            const wide = feel === 'scared' && !blink && !robot;
            // Inner ends of the brows go up in fear and down in malice.
            const brow = feel === 'scared' ? s * 0.1 : -s * 0.13;
            return (
              <g key={s}>
                {wide ? <ellipse cx={x} cy={-r * 0.02} rx={r * 0.18} ry={r * 0.22} fill={pen.solid('#ffffff')} /> : null}
                <ellipse cx={x} cy={-r * 0.02} rx={r * (wide ? 0.08 : 0.115)} ry={blink ? r * 0.02 : r * (wide ? 0.1 : feel === 'sinister' ? 0.12 : 0.17)} fill={eyeInk} />
                {feel === 'scared' || feel === 'sinister' ? (
                  <path d={`M${x - r * 0.17} ${r * (-0.32 - brow)}L${x + r * 0.17} ${r * (-0.32 + brow)}`} stroke={robot ? eyeInk : pen.solid(shade(cast.hair, -0.3))} strokeWidth={r * 0.075} strokeLinecap="round" />
                ) : null}
                {!robot && pose.feel === 'sad' ? <ellipse cx={x + s * r * 0.05} cy={r * 0.36} rx={r * 0.06} ry={r * 0.16} fill={pen.solid('#8fd4f4')} /> : null}
                {!robot && feel === 'happy' ? <ellipse cx={s * r * 0.6 * squeeze + slide} cy={r * 0.3} rx={r * 0.15} ry={r * 0.09} fill={pen.solid(mix(cast.skin, '#ff5a5a', 0.4))} /> : null}
              </g>
            );
          })}
          {feel === 'sinister' ? (
            <path d={`M${slide - r * 0.46} ${r * 0.26}Q${slide} ${r * 0.52} ${slide + r * 0.46} ${r * 0.26}Q${slide} ${r * (0.62 + mouth * 0.5)} ${slide - r * 0.46} ${r * 0.26}Z`} fill={robot ? eyeInk : '#2a0d12'} stroke={eyeInk} strokeWidth={r * 0.05} strokeLinejoin="round" />
          ) : mouth > 0.25 ? (
            <ellipse cx={slide} cy={r * 0.42} rx={r * (feel === 'happy' ? 0.21 : 0.15)} ry={r * (0.05 + mouth * 0.17)} fill={robot ? eyeInk : '#7a2430'} />
          ) : (
            <path d={`M${slide - r * 0.2} ${r * lipEnd}Q${slide} ${r * lipMiddle} ${slide + r * 0.2} ${r * lipEnd}`} fill="none" stroke={eyeInk} strokeWidth={r * 0.075} strokeLinecap="round" />
          )}
        </>
      ) : null}
      {hair !== 'none' ? (
        facing ? (
          <path d={`M${-R} ${r * (0.02 + side * 0.3)}A${R} ${R} 0 0 1 ${R} ${r * (0.02 - side * 0.3)}Q${slide * 0.9 + r * 0.55} ${-r * 0.72} ${slide * 0.7} ${-r * 0.5}Q${slide * 0.7 - r * 0.6} ${-r * 0.62} ${-R} ${r * (0.02 + side * 0.3)}Z`} fill={hairFill} {...ink} />
        ) : (
          <circle r={R} fill={hairFill} {...ink} />
        )
      ) : null}
      {hair === 'messy' ? [-0.6, -0.25, 0.15, 0.5].map((k) => <path key={k} d={`M${k * r - r * 0.2} ${-r * 0.92}L${k * r * 1.25} ${-r * 1.38}L${k * r + r * 0.22} ${-r * 0.88}Z`} fill={pen.solid(cast.hair)} {...ink} />) : null}
      {pose.calling ? <rect x={-front * r * 1.12 - r * 0.11} y={-r * 0.45} width={r * 0.22} height={r * 1.25} rx={r * 0.08} fill="#171b26" stroke="#d6e8ff" strokeWidth={r * 0.04} /> : null}
      {cast.hairStyle === 'bun' && !robot ? <circle cy={-r * 1.28} r={r * 0.36} fill={hairFill} {...ink} /> : null}
      {hair === 'cap' && facing ? <rect x={slide * 1.5 - r * 0.72} y={-r * 0.62} width={r * 1.44} height={r * 0.2} rx={r * 0.1} fill={pen.solid(shade(cast.hair, -0.2))} {...ink} /> : null}
    </g>
  );

  const behind = arms.filter((a) => a.z < -0.02).map((a) => a.node);
  const ahead = arms.filter((a) => a.z >= -0.02).map((a) => a.node);
  return (
    <>
      {facing ? longHair : null}
      {behind}
      {legs.map((l) => l.node)}
      {torso}
      {facing ? null : longHair}
      {headNode}
      {ahead}
      {facing && fingerUp(pose) ? <g transform={headPlace}>{[shade(skinned, -0.22), skinned].map((c, i) => stroke(`finger${i}`, [{x: slide, y: r * 1.25, z: 0}, {x: slide, y: r * 0.3, z: 0}], body.armWidth * (i ? 0.46 : 0.62), c))}</g> : null}
    </>
  );
};
