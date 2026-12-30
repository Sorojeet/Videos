import {clamp, ease, lerp} from './math';
import type {Action, Actor, Scene} from './schema';

/** swing: forwards/backwards, spread: out to the side, bend: elbow or knee. Radians. */
export type Limb = {swing: number; spread: number; bend: number};
export type Pose = {
  lift: number;
  lean: number;
  sway: number;
  twist: number;
  nod: number;
  tilt: number;
  mouth: number;
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
};

const limb = (swing = 0, spread = 0, bend = 0): Limb => ({swing, spread, bend});
const {sin, cos, abs, max, PI} = Math;

const poses: Record<Action, (t: number) => Pose> = {
  idle: (t) => ({
    ...rest,
    lift: 0,
    nod: sin(t * 1.7) * 0.04,
    tilt: sin(t * 1.1) * 0.05,
    armL: limb(sin(t * 1.7) * 0.05, 0.14, 0.15),
    armR: limb(-sin(t * 1.7) * 0.05, 0.14, 0.15),
  }),
  walk: (t) => stride(t * 2 * PI * 0.95, 0.55, 0.06, 0.05),
  run: (t) => stride(t * 2 * PI * 1.5, 0.95, 0.2, 0.16),
  wave: (t) => ({
    ...poses.idle(t),
    tilt: 0.1,
    mouth: 0.5,
    armR: limb(0.1, 2.45 + sin(t * 11) * 0.32, 0.25),
  }),
  jump: (t) => {
    const p = (t % 1.1) / 1.1;
    const air = clamp((p - 0.25) / 0.6);
    const up = 4 * air * (1 - air);
    const crouch = p < 0.25 ? sin((p / 0.25) * PI) : p > 0.85 ? sin(((p - 0.85) / 0.15) * PI) * 0.7 : 0;
    const arms = lerp(0.2, 2.6, up);
    return {
      ...rest,
      lift: up * 0.9,
      lean: crouch * 0.35,
      mouth: up,
      armL: limb(-crouch * 0.9, arms, 0.2),
      armR: limb(-crouch * 0.9, arms, 0.2),
      legL: limb(crouch * 0.8 + up * 0.5, 0.05, crouch * 1.6 + up * 0.9),
      legR: limb(crouch * 0.8 - up * 0.2, 0.05, crouch * 1.6 + up * 0.7),
    };
  },
  dance: (t) => {
    const b = t * 2 * PI;
    const hit = sin(b);
    return {
      ...rest,
      lift: abs(sin(b)) * 0.06,
      sway: hit * 0.16,
      twist: sin(b / 2) * 0.4,
      tilt: -hit * 0.2,
      nod: abs(hit) * 0.12,
      mouth: 0.4,
      armL: limb(0.5 + hit * 0.5, 1.2 + hit * 0.9, 0.9),
      armR: limb(0.5 - hit * 0.5, 1.2 - hit * 0.9, 0.9),
      legL: limb(max(0, hit) * 0.6, 0.14, max(0, hit) * 1),
      legR: limb(max(0, -hit) * 0.6, 0.14, max(0, -hit) * 1),
    };
  },
  cheer: (t) => ({
    ...rest,
    lift: abs(sin(t * 7)) * 0.16,
    nod: -0.15,
    mouth: 0.9,
    armL: limb(0.1, 2.6 + sin(t * 14) * 0.18, 0.2),
    armR: limb(0.1, 2.6 - sin(t * 14) * 0.18, 0.2),
  }),
  talk: (t) => ({
    ...poses.idle(t),
    nod: sin(t * 5) * 0.06,
    mouth: clamp(0.45 + sin(t * 17) * 0.35 + sin(t * 9.3) * 0.3),
    armL: limb(0.7 + sin(t * 3.1) * 0.25, 0.25, 1.1 + sin(t * 4.3) * 0.3),
    armR: limb(0.4 + sin(t * 2.3 + 1) * 0.3, 0.2, 0.9 + sin(t * 3.7) * 0.3),
  }),
};

const rest: Pose = {
  lift: 0,
  lean: 0,
  sway: 0,
  twist: 0,
  nod: 0,
  tilt: 0,
  mouth: 0,
  armL: limb(0, 0.12, 0.1),
  armR: limb(0, 0.12, 0.1),
  legL: limb(0, 0.05),
  legR: limb(0, 0.05),
};

function stride(phase: number, reach: number, lean: number, bounce: number): Pose {
  const s = sin(phase);
  // The knee folds while that leg is moving forwards.
  const knee = (offset: number) => 0.12 + max(0, cos(phase + offset)) * reach * 1.25;
  return {
    ...rest,
    lift: abs(cos(phase)) * bounce * 0.5,
    lean,
    twist: s * 0.12,
    armL: limb(-s * reach * 0.95, 0.12, 0.25 + reach * 0.7),
    armR: limb(s * reach * 0.95, 0.12, 0.25 + reach * 0.7),
    legL: limb(s * reach, 0.02, knee(0)),
    legR: limb(-s * reach, 0.02, knee(PI)),
  };
}

const blendLimb = (a: Limb, b: Limb, t: number) =>
  limb(lerp(a.swing, b.swing, t), lerp(a.spread, b.spread, t), lerp(a.bend, b.bend, t));
const blend = (a: Pose, b: Pose, t: number): Pose => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = {...a};
  for (const k of ['lift', 'lean', 'sway', 'twist', 'nod', 'tilt', 'mouth'] as const) out[k] = lerp(a[k], b[k], t);
  for (const k of ['armL', 'armR', 'legL', 'legR'] as const) out[k] = blendLimb(a[k], b[k], t);
  return out;
};

/** Metres per second that match one second of each stride. */
const NATURAL_SPEED = {walk: 1.3, run: 3.2};

const yawOf = {camera: 0, right: PI / 2, left: -PI / 2, away: PI};

export type ActorState = {x: number; z: number; yaw: number; pose: Pose};

/** Where an actor is and what they are doing, `t` seconds into the scene. */
export const actorAt = (actor: Actor, scene: Scene, index: number, t: number): ActorState => {
  // People in the same scene shouldn't move in perfect sync.
  const own = t + index * 0.37;
  const [x0, z0] = actor.from;
  const act = poses[actor.action](own);
  const yaw = yawOf[actor.face];
  if (!actor.to) return {x: x0, z: z0, yaw, pose: act};
  const [x1, z1] = actor.to;
  const arrive = actor.arrive ?? scene.seconds;
  const p = clamp(t / arrive);
  // Steps follow the distance covered, so feet don't slide at any speed.
  const covered = Math.hypot(x1 - x0, z1 - z0) * p;
  const stepping = covered / NATURAL_SPEED[actor.travel] + index * 0.37;
  const settle = ease((t - arrive) / 0.35);
  const heading = Math.atan2(x1 - x0, z1 - z0);
  // Turn the short way round.
  const turn = Math.atan2(sin(yaw - heading), cos(yaw - heading));
  return {
    x: lerp(x0, x1, p),
    z: lerp(z0, z1, p),
    yaw: heading + turn * settle,
    pose: blend(poses[actor.travel](stepping), act, settle),
  };
};
