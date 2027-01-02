import type {ReactNode} from 'react';
import {mix, shade} from '../core/math';
import type {ActorState, Limb} from '../core/pose';
import type {Cast, Feeling} from '../core/schema';
import {armsOf, earOf, fingerUp, hipHeight, hips, shoulders} from '../core/skeleton';
import type {Body} from '../styles/types';
import {Part} from './Part';
import {ToyHead} from './ToyHead';

const LimbParts: React.FC<{
  at: [number, number, number];
  side: 1 | -1;
  limb: Limb;
  length: number;
  width: number;
  stiff: boolean;
  /** Limbs are rounded blocks. */
  block?: boolean;
  upper: string;
  lower: string;
  knee: boolean;
  end: ReactNode;
  /** Something in the hand of a stiff arm, which has no hand of its own. */
  held?: ReactNode;
}> = ({at, side, limb, length, width, stiff, block, upper, lower, knee, end, held}) => {
  const half = length / 2;
  // Stiff limbs swivel at the shoulder, so pivot a little below the top.
  return (
    <group position={at} rotation={[-limb.swing, 0, side * limb.spread * (stiff && knee ? 0 : 1)]}>
      {stiff && block ? (
        <>
          <Part shape="box" size={[width, length + width * 0.35 - 0.05, width]} at={[0, -(length + width * 0.35 - 0.05) / 2 + 0.05, 0]} color={upper} />
          <Part shape="box" size={[width * 1.06, 0.17, width * 1.16]} at={[0, 0.085 - length - width * 0.35, 0.03]} color={lower} />
        </>
      ) : stiff ? (
        <>
          <Part shape="limb" size={[width, length * 0.62, width]} at={[0, -length * 0.31 + 0.1, 0]} color={upper} />
          <Part shape="limb" size={[width * 0.99, length * 0.4, width * 0.99]} at={[0, -length * 0.8 + 0.1, 0]} color={lower} />
          <group position={[0, -length + 0.1, 0]}>{held}</group>
        </>
      ) : (
        <>
          <Part shape={block ? 'box' : 'limb'} size={[width, half + width * 0.6, width]} at={[0, -half / 2, 0]} color={upper} />
          <group position={[0, -half, 0]} rotation={[knee ? limb.bend : -limb.bend, 0, 0]}>
            <Part shape={block ? 'box' : 'limb'} size={[width * (block ? 0.97 : 0.9), half + width * 0.5, width * (block ? 0.97 : 0.9)]} at={[0, -half / 2, 0]} color={lower} />
            <group position={[0, -half, 0]}>{end}</group>
          </group>
        </>
      )}
    </group>
  );
};

const Head: React.FC<{cast: Cast; body: Body; mouth: number; feel: Feeling; blink: boolean}> = ({cast, body, mouth: speaking, feel: felt, blink}) => {
  const mouth = felt === 'shocked' ? Math.max(0.5, speaking) : speaking;
  // Shock and sorrow use the raised brows of fear.
  const feel = felt === 'shocked' || felt === 'sad' ? 'scared' : felt;
  const r = body.head / 2;
  const robot = cast.kind === 'robot';
  const box = body.headShape === 'box' || robot;
  const skin = robot ? cast.top : cast.skin;
  const front = box ? r * 1.01 : r * 0.9;
  const ink = '#23202b';
  const eye = robot ? '#9dfcff' : ink;
  const open = mouth > 0.25 || felt === 'shocked';
  const hair = robot ? 'none' : cast.hairStyle === 'bun' ? 'long' : cast.hairStyle === 'messy' ? 'short' : cast.hairStyle;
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
      {feel === 'scared' || feel === 'sinister' ? [-1, 1].map((s) => (
        <Part key={`brow${s}`} shape="box" size={[r * 0.36, r * 0.09, 0.05]} at={[s * r * 0.4, r * 1.38, front - (box ? 0 : 0.03) + (robot ? 0.03 : 0)]} roll={s * (feel === 'scared' ? -0.3 : 0.38)} color={robot ? eye : shade(cast.hair, -0.3)} glow={robot} />
      )) : null}
      {feel === 'scared' && !robot && !blink ? [-1, 1].map((s) => (
        <Part key={`white${s}`} shape={box ? 'box' : 'ball'} size={[r * 0.4, r * 0.5, 0.05]} at={[s * r * 0.38, r * 1.06, front - 0.012]} color="#ffffff" />
      )) : null}
      {feel === 'sinister' ? (
        <Part shape="ball" size={[r * 0.95, r * (0.16 + mouth * 0.2), 0.05]} at={[0, r * 0.55, front - (box ? 0 : 0.03) + (robot ? 0.03 : 0)]} color={robot ? eye : '#2a0d12'} glow={robot} />
      ) : open ? (
        <Part shape="ball" size={[r * 0.5, r * (0.12 + mouth * 0.32), 0.05]} at={[0, r * 0.52, front - (box ? 0 : 0.02) + (robot ? 0.03 : 0)]} color={robot ? eye : '#7a2430'} glow={robot} />
      ) : feel === 'calm' ? (
        <Part shape="box" size={[r * 0.36, r * 0.07, 0.04]} at={[0, r * 0.56, front - (box ? 0 : 0.015) + (robot ? 0.04 : 0)]} color={robot ? eye : ink} glow={robot} />
      ) : (
        <Part shape="smile" roll={feel === 'scared' ? Math.PI : 0} size={[r * (feel === 'happy' ? 0.55 : 0.4), 0, 0.035]} at={[0, r * 0.64, front - (box ? 0 : 0.008) + (robot ? 0.04 : 0)]} color={robot ? eye : ink} glow={robot} />
      )}
      {!box && feel === 'happy' ? [-1, 1].map((s) => <Part key={s} shape="ball" size={[r * 0.3, r * 0.2, 0.04]} at={[s * r * 0.64, r * 0.68, r * 0.74]} color={mix(skin, '#ff5a5a', 0.35)} />) : null}
      {felt === 'sad' && !robot ? [-1, 1].map((s) => <Part key={`tear${s}`} shape="ball" size={[r * 0.13, r * 0.4, 0.04]} at={[s * r * 0.44, r * 0.68, front - (box ? 0 : 0.04)]} color="#8fd4f4" />) : null}
      {cast.hairStyle === 'bun' && !robot ? <Part shape="ball" size={[r * 0.8, r * 0.75, r * 0.8]} at={[0, body.head * 1.22, -r * 0.1]} color={cast.hair} /> : null}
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

/** What sets a hoodie or a coat apart from a plain top. */
const Outfit: React.FC<{cast: Cast; size: [number, number, number]}> = ({cast, size: [w, h, d]}) => {
  if (cast.outfit === 'hoodie') {
    return (
      <>
        <Part shape="box" size={[w * 0.92, h * 0.17, d * 1.12]} at={[0, h * 0.94, 0]} color={shade(cast.top, -0.08)} />
        <Part shape="box" size={[w * 0.6, h * 0.28, 0.05]} at={[0, h * 0.26, d / 2]} color={shade(cast.top, -0.1)} />
        <Part shape="box" size={[w * 0.5, h * 0.4, d * 0.4]} at={[0, h * 0.86, -d * 0.55]} color={shade(cast.top, -0.08)} />
        {[-1, 1].map((s) => <Part key={s} shape="limb" size={[0.035, h * 0.3, 0.035]} at={[s * w * 0.13, h * 0.73, d / 2 + 0.015]} color="#ffffff" />)}
      </>
    );
  }
  if (cast.outfit === 'coat') {
    return (
      <>
        <Part shape="box" size={[w * 1.08, h * 0.4, d * 1.12]} at={[0, -h * 0.06, 0]} color={cast.top} />
        <Part shape="box" size={[w * 0.22, h * 0.52, 0.03]} at={[0, h * 0.72, d / 2]} color="#f7f4ec" />
        {[-1, 1].map((s) => <Part key={s} shape="box" size={[w * 0.15, h * 0.5, 0.05]} at={[s * w * 0.16, h * 0.74, d / 2 + 0.005]} roll={s * -0.2} color={shade(cast.top, 0.14)} />)}
        {[0.36, 0.2, 0.04].map((y) => <Part key={y} shape="ball" size={[0.05, 0.05, 0.03]} at={[0, h * y, d / 2 + 0.03]} color={shade(cast.top, -0.45)} />)}
      </>
    );
  }
  return null;
};

export const Person: React.FC<{cast: Cast; body: Body; state: ActorState; y: number; size: number; blink: boolean}> = ({cast, body, state, y, size, blink}) => {
  const {pose} = state;
  const robot = cast.kind === 'robot';
  const [tw, th, td] = body.torso;
  const shoulder = shoulders(body);
  const {left, right} = armsOf(body, pose);
  const hand = robot ? '#8a93a6' : cast.skin;
  const w = body.armWidth;
  const toy = body.face === 'printed';
  const shoe = toy ? '#f4f1ea' : shade(cast.bottom, -0.45);
  const limb = robot ? '#8a93a6' : undefined;

  const phone = (at: [number, number, number]) => (
    <group position={at} rotation={[-0.7, Math.PI, 0]}>
      <Part shape="box" size={[0.17, 0.3, 0.03]} at={[0, 0.06, 0]} color="#171b26" />
      <Part shape="box" size={[0.15, 0.27, 0.02]} at={[0, 0.06, 0.02]} color="#d6e8ff" glow bare />
    </group>
  );
  const arm = (side: 1 | -1) => (
    <LimbParts
      block={toy}
      at={[side * shoulder.x, shoulder.y, 0]}
      side={side}
      limb={side === 1 ? left : right}
      length={body.arm}
      width={w}
      stiff={body.stiff && !toy}
      knee={false}
      held={side === -1 && pose.phone ? phone([0, 0, w * 0.6]) : null}
      upper={cast.top}
      lower={limb ?? (toy ? cast.top : cast.skin)}
      end={
        <>
          {toy ? <Part shape="box" size={[w * 0.9, w * 0.62, w * 0.9]} at={[0, -w * 0.42, 0]} color={hand} /> : <Part shape="ball" size={[w * 1.3, w * 1.3, w * 1.3]} at={[0, -w * 0.2, 0]} color={hand} />}
          {side === -1 && pose.phone ? phone([0, -w * 0.8, 0]) : null}
        </>
      }
    />
  );
  const leg = (side: 1 | -1) => (
    <LimbParts
      block={toy}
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
    <group position={[state.x, y, state.z]} rotation={[0, state.yaw, 0]} scale={cast.height * body.scale * size}>
      <group position={[0, hipHeight(body, pose), 0]}>
        {leg(1)}
        {leg(-1)}
        <group rotation={[pose.lean, pose.twist, pose.sway]}>
          <Part shape="box" size={[tw, th, td]} at={[0, th / 2, 0]} color={cast.top} />
          {toy ? <Part shape="box" size={[tw * 1.03, th * 0.1, td * 1.05]} at={[0, th * 0.05, 0]} color="#33292b" /> : null}
          {robot ? null : <Outfit cast={cast} size={body.torso} />}
          {!body.stiff ? <Part shape="box" size={[tw * 1.02, th * 0.24, td * 1.04]} at={[0, th * 0.08, 0]} color={cast.bottom} /> : null}
          {robot ? <Part shape="box" size={[tw * 0.5, th * 0.3, 0.05]} at={[0, th * 0.62, td / 2]} color="#ffe27a" glow /> : null}
          {arm(1)}
          {arm(-1)}
          <group position={[0, th + (body.headShape === 'box' ? 0.005 : -0.02), 0]} rotation={[pose.nod, 0, pose.tilt]}>
            {toy && !robot ? <ToyHead cast={cast} body={body} mouth={pose.mouth} feel={pose.feel} blink={blink} /> : <Head cast={cast} body={body} mouth={pose.mouth} feel={pose.feel} blink={blink} />}
            {pose.calling ? (
              <group position={[-earOf(body).x, earOf(body).y, earOf(body).z]} rotation={[-0.3, 0, 0]}>
                <Part shape="box" size={[0.07, body.head * 1.05, body.head * 0.46]} at={[0, 0, 0]} color="#77839c" />
                <Part shape="box" size={[0.02, body.head * 0.97, body.head * 0.4]} at={[0.036, 0, 0]} color="#d6e8ff" glow bare />
              </group>
            ) : null}
            {fingerUp(pose) ? <Part shape="limb" size={[w * 0.3, body.head * 0.54, w * 0.3]} at={[0, body.head * 0.11, body.head * 0.5 + w * 0.2]} color={shade(hand, 0.08)} /> : null}
          </group>
        </group>
      </group>
    </group>
  );
};
