import type {ReactNode} from 'react';
import {mix, shade} from '../core/math';
import type {ActorState, Limb} from '../core/pose';
import type {Cast} from '../core/schema';
import {hipHeight, hips, shoulders} from '../core/skeleton';
import type {Body} from '../styles/types';
import {Part} from './Part';

const LimbParts: React.FC<{
  at: [number, number, number];
  side: 1 | -1;
  limb: Limb;
  length: number;
  width: number;
  stiff: boolean;
  upper: string;
  lower: string;
  knee: boolean;
  end: ReactNode;
}> = ({at, side, limb, length, width, stiff, upper, lower, knee, end}) => {
  const half = length / 2;
  // Stiff limbs swivel at the shoulder, so pivot a little below the top.
  return (
    <group position={at} rotation={[-limb.swing, 0, side * limb.spread * (stiff && knee ? 0 : 1)]}>
      {stiff ? (
        <>
          <Part shape="limb" size={[width, length * 0.62, width]} at={[0, -length * 0.31 + 0.1, 0]} color={upper} />
          <Part shape="limb" size={[width * 0.99, length * 0.4, width * 0.99]} at={[0, -length * 0.8 + 0.1, 0]} color={lower} />
        </>
      ) : (
        <>
          <Part shape="limb" size={[width, half + width * 0.6, width]} at={[0, -half / 2, 0]} color={upper} />
          <group position={[0, -half, 0]} rotation={[knee ? limb.bend : -limb.bend, 0, 0]}>
            <Part shape="limb" size={[width * 0.9, half + width * 0.5, width * 0.9]} at={[0, -half / 2, 0]} color={lower} />
            <group position={[0, -half, 0]}>{end}</group>
          </group>
        </>
      )}
    </group>
  );
};

const Head: React.FC<{cast: Cast; body: Body; mouth: number; blink: boolean}> = ({cast, body, mouth, blink}) => {
  const r = body.head / 2;
  const robot = cast.kind === 'robot';
  const box = body.headShape === 'box' || robot;
  const skin = robot ? cast.top : cast.skin;
  const front = box ? r * 1.01 : r * 0.9;
  const ink = '#23202b';
  const eye = robot ? '#9dfcff' : ink;
  const open = mouth > 0.25;
  const hair = robot ? 'none' : cast.hairStyle;
  return (
    <>
      <Part shape={box ? 'box' : 'ball'} size={[body.head, body.head * (box ? 0.96 : 1), body.head * (box ? 0.96 : 0.96)]} at={[0, r, 0]} color={skin} />
      {robot ? (
        <>
          <Part shape="box" size={[body.head * 0.82, body.head * 0.66, 0.06]} at={[0, r, r * 0.96]} color="#232838" />
          <Part shape="cylinder" size={[0.05, 0.22, 0.05]} at={[0, body.head + 0.08, 0]} color="#8a93a6" />
          <Part shape="ball" size={[0.14, 0.14, 0.14]} at={[0, body.head + 0.22, 0]} color="#ff5d5d" glow />
        </>
      ) : null}
      {[-1, 1].map((s) => (
        <Part
          key={s}
          shape={box && !robot ? 'box' : 'ball'}
          size={[r * 0.24, blink ? r * 0.05 : r * 0.36, 0.05]}
          at={[s * r * 0.38, r * 1.06, front + (robot ? 0.03 : 0)]}
          color={eye}
          glow={robot}
        />
      ))}
      {open ? (
        <Part shape="ball" size={[r * 0.5, r * (0.12 + mouth * 0.32), 0.05]} at={[0, r * 0.52, front - (box ? 0 : 0.02) + (robot ? 0.03 : 0)]} color={robot ? eye : '#7a2430'} glow={robot} />
      ) : (
        <Part shape="smile" size={[r * 0.55, 0, 0.035]} at={[0, r * 0.64, front - (box ? 0 : 0.008) + (robot ? 0.04 : 0)]} color={robot ? eye : ink} glow={robot} />
      )}
      {!box ? [-1, 1].map((s) => <Part key={s} shape="ball" size={[r * 0.3, r * 0.2, 0.04]} at={[s * r * 0.64, r * 0.68, r * 0.74]} color={mix(skin, '#ff5a5a', 0.35)} />) : null}
      {hair !== 'none' ? (
        box ? (
          <>
            <Part shape="box" size={[body.head * 1.1, body.head * 0.32, body.head * 1.08]} at={[0, body.head * 0.96, -0.01]} color={cast.hair} />
            <Part shape="box" size={[body.head * 1.1, body.head * (hair === 'long' ? 1.25 : 0.6), body.head * 0.3]} at={[0, body.head * (hair === 'long' ? 0.4 : 0.7), -r * 0.82]} color={cast.hair} />
            {hair === 'cap' ? <Part shape="box" size={[body.head * 0.9, 0.06, 0.32]} at={[0, body.head * 0.86, r + 0.12]} color={shade(cast.hair, -0.15)} /> : null}
          </>
        ) : (
          <>
            <Part shape="ball" size={[body.head * 1.08, body.head * 0.82, body.head * 1.06]} at={[0, r * 1.42, -r * 0.2]} color={cast.hair} />
            {hair === 'short' ? <Part shape="ball" size={[r * 1.1, r * 0.5, r * 0.7]} at={[r * 0.2, r * 1.86, r * 0.42]} color={cast.hair} roll={-0.25} /> : null}
            {hair === 'long' ? <Part shape="ball" size={[body.head * 1.12, body.head * 1.35, body.head * 0.62]} at={[0, r * 0.72, -r * 0.6]} color={cast.hair} /> : null}
            {hair === 'cap' ? <Part shape="ball" size={[r * 1.3, r * 0.16, r * 1.1]} at={[0, r * 1.5, r * 0.95]} color={shade(cast.hair, -0.15)} /> : null}
          </>
        )
      ) : null}
    </>
  );
};

export const Person: React.FC<{cast: Cast; body: Body; state: ActorState; y: number; blink: boolean}> = ({cast, body, state, y, blink}) => {
  const {pose} = state;
  const robot = cast.kind === 'robot';
  const [tw, th, td] = body.torso;
  const shoulder = shoulders(body);
  const hand = robot ? '#8a93a6' : cast.skin;
  const w = body.armWidth;
  const shoe = shade(cast.bottom, -0.45);
  const limb = robot ? '#8a93a6' : undefined;

  const arm = (side: 1 | -1) => (
    <LimbParts
      at={[side * shoulder.x, shoulder.y, 0]}
      side={side}
      limb={side === 1 ? pose.armL : pose.armR}
      length={body.arm}
      width={w}
      stiff={body.stiff}
      knee={false}
      upper={cast.top}
      lower={limb ?? cast.skin}
      end={<Part shape="ball" size={[w * 1.3, w * 1.3, w * 1.3]} at={[0, -w * 0.2, 0]} color={hand} />}
    />
  );
  const leg = (side: 1 | -1) => (
    <LimbParts
      at={[side * hips(body), 0, 0]}
      side={side}
      limb={side === 1 ? pose.legL : pose.legR}
      length={body.leg}
      width={body.legWidth}
      stiff={body.stiff}
      knee
      upper={cast.bottom}
      lower={body.stiff ? shoe : (limb ?? cast.bottom)}
      end={<Part shape="ball" size={[body.legWidth * 1.15, body.legWidth * 0.8, body.legWidth * 1.8]} at={[0, 0, body.legWidth * 0.32]} color={shoe} />}
    />
  );

  return (
    <group position={[state.x, y, state.z]} rotation={[0, state.yaw, 0]} scale={cast.height * body.scale}>
      <group position={[0, hipHeight(body, pose), 0]}>
        {leg(1)}
        {leg(-1)}
        <group rotation={[pose.lean, pose.twist, pose.sway]}>
          <Part shape="box" size={[tw, th, td]} at={[0, th / 2, 0]} color={cast.top} />
          {!body.stiff ? <Part shape="box" size={[tw * 1.02, th * 0.24, td * 1.04]} at={[0, th * 0.08, 0]} color={cast.bottom} /> : null}
          {robot ? <Part shape="box" size={[tw * 0.5, th * 0.3, 0.05]} at={[0, th * 0.62, td / 2]} color="#ffe27a" glow /> : null}
          {arm(1)}
          {arm(-1)}
          <group position={[0, th + (body.headShape === 'box' ? 0.005 : -0.02), 0]} rotation={[pose.nod, 0, pose.tilt]}>
            <Head cast={cast} body={body} mouth={pose.mouth} blink={blink} />
          </group>
        </group>
      </group>
    </group>
  );
};
