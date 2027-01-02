import {clamp, ease, lerp} from './math';
import type {Action, Actor, Feeling, Scene} from './schema';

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
  feel: Feeling;
  phone: boolean;
  /** A phone held to the right ear. */
  calling: boolean;
  /** A hand that has to land on an exact spot. The style's body decides how the arm gets there. */
  touch?:
    | {what: 'lips' | 'arm' | 'ear'; /** 0 is at rest, 1 is touching. */ amount: number}
    /** Someone else's hand. `side` is the arm that reaches (1 left, -1 right), and `to` is where, from that shoulder. */
    | {what: 'hand'; side: 1 | -1; to: {inward: number; up: number; out: number}; amount: number};
};

const limb = (swing = 0, spread = 0, bend = 0): Limb => ({swing, spread, bend});
const {sin, cos, abs, max, PI} = Math;

const poses: Record<Action, (t: number) => Pose> = {
  idle: (t) => ({
    ...rest,
    lift: 0,
    // Breathing, and weight that shifts from one foot to the other.
    lean: sin(t * 2.1) * 0.014,
    sway: sin(t * 0.9) * 0.028,
    twist: sin(t * 0.7 + 1) * 0.07,
    nod: sin(t * 1.7) * 0.04,
    tilt: sin(t * 1.1) * 0.05 - sin(t * 0.9) * 0.02,
    armL: limb(sin(t * 1.7) * 0.07 + 0.04, 0.14 + sin(t * 2.1) * 0.02, 0.2),
    armR: limb(-sin(t * 1.7) * 0.07 + 0.04, 0.14 + sin(t * 2.1) * 0.02, 0.2),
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
  // Sitting up in bed or on a low seat, legs straight out in front.
  sit: (t) => ({
    ...poses.idle(t),
    lift: 0.36,
    lean: -0.06 + sin(t * 1.3) * 0.012,
    legL: limb(PI / 2, 0.02),
    legR: limb(PI / 2, 0.02),
  }),
  // Eyes on their own shoes, shuffling a little.
  lookdown: (t) => {
    const p = ease((t - 0.2) / 0.7);
    return {...poses.idle(t), nod: 0.5 * p, lean: 0.07 * p, sway: sin(t * 1.3) * 0.03 * p, armL: limb(0.12 * p, -0.02, 0.2 * p), armR: limb(0.12 * p, -0.02, 0.2 * p)};
  },
  // In bed, leaning back on the pillows, legs under the covers.
  lie: (t) => ({
    ...rest,
    lean: -0.62 + sin(t * 1.5) * 0.02,
    nod: 0.2 + sin(t * 1.5) * 0.015,
    tilt: 0.1,
    armL: limb(0.35, 0.04, 0.5),
    armR: limb(0.35, 0.04, 0.5),
    legL: limb(PI / 2, 0.02),
    legR: limb(PI / 2, 0.02),
  }),
  // Bending over a bed to pull the covers up.
  tuck: (t) => {
    const p = ease(t / 0.9);
    const pull = sin(t * 1.6) * 0.08;
    return {...poses.idle(t), lean: 0.3 * p, nod: 0.16 * p, armL: limb(0.95 * p + pull, 0.02, 0.35), armR: limb(0.95 * p + pull, 0.02, 0.35)};
  },
  // Both hands on a sleeper's shoulder, pushing: one, two, and a wait to see if it worked.
  rouse: (t) => {
    const p = ease(t / 0.35);
    const shove = t > 0.35 && (t - 0.35) % 1.5 < 0.9 ? max(0, sin((t - 0.35) * 2 * PI * 2.2)) : 0;
    return {...poses.idle(t), twist: 0, sway: 0, lean: 0.2 * p + shove * 0.14, nod: 0.1 * p, armL: limb(1.15 * p + shove * 0.2, 0.02, 0.45 - shove * 0.35), armR: limb(1.15 * p + shove * 0.2, 0.02, 0.45 - shove * 0.35)};
  },
  // One finger goes up to the lips, and stays there.
  hush: (t) => {
    const amount = ease((t - 0.15) / 0.55);
    return {...rest, lean: 0.05 * amount, nod: 0.05 * amount, tilt: sin(t * 0.9) * 0.02, sway: sin(t * 0.9) * 0.015, touch: {what: 'lips', amount}};
  },
  // Waves someone else's hand for them. `joined` in skeleton.ts finds that hand.
  wavehand: (t) => ({...poses.idle(t), nod: 0.12, mouth: 0.4}),
  // Holds one arm out and pinches it with the other hand, twice.
  pinch: (t) => {
    const amount = ease((t - 0.35) / 0.5);
    const squeeze = max(0, sin((t - 0.9) * 5)) * (t > 0.9 && t < 2.2 ? 1 : 0);
    return {...rest, nod: 0.24 * ease(t / 0.4), lean: 0.05, twist: 0.06 * squeeze, armL: limb(0.75 * ease(t / 0.4) + squeeze * 0.05, -0.1, 0.95 * ease(t / 0.4)), touch: {what: 'arm', amount}};
  },
  // One hand stretches slowly out in front, as if for a handle.
  reach: (t) => {
    const p = ease(t / 1.6);
    return {...poses.idle(t), lean: 0.1 * p, nod: 0.1 * p, armR: limb(1.2 * p + sin(t * 23) * 0.02, 0.14 + 0.5 * p, 0.2)};
  },
  tremble: (t) => {
    const shake = sin(t * 47) * 0.5 + sin(t * 31) * 0.5;
    return {
      ...rest,
      lean: 0.05,
      sway: shake * 0.012,
      nod: 0.06 + shake * 0.012,
      tilt: sin(t * 0.9) * 0.03 + shake * 0.012,
      armL: limb(1.0 + shake * 0.04, -0.12, 1.75),
      armR: limb(1.0 - shake * 0.04, -0.12, 1.75),
    };
  },
  laugh: (t) => ({
    ...rest,
    lift: 0,
    lean: -0.06 + abs(sin(t * 13)) * 0.05,
    nod: -0.12 + abs(sin(t * 13)) * 0.07,
    tilt: 0.26 + sin(t * 1.1) * 0.05,
    mouth: 0.55 + abs(sin(t * 13)) * 0.45,
    armL: limb(0.05, 0.1, 0.1),
    armR: limb(0.05, 0.1, 0.1),
  }),
  point: (t) => {
    const p = ease(t / 0.35);
    return {...poses.idle(t), twist: -0.15 * p, armR: limb(1.45 * p, 0.12, 0.05)};
  },
  // Gripping something in front with both hands, feet apart.
  brace: (t) => ({
    ...rest,
    lean: 0.16,
    nod: -0.08 + sin(t * 2) * 0.02,
    armL: limb(1.25, -0.18, 0.35),
    armR: limb(1.25, -0.18, 0.35),
    legL: limb(-0.12, 0.16, 0.1),
    legR: limb(0.2, 0.16, 0.2),
  }),
  lookup: (t) => ({...poses.idle(t), lean: -0.05, nod: -0.42 + sin(t * 1.2) * 0.02}),
  knock: (t) => {
    const hit = t % 1.5 < 0.95 ? max(0, sin(t * 2 * PI * 3)) : 0;
    return {...poses.idle(t), lean: 0.06, armR: limb(1.45 + hit * 0.2, -0.1, 0.7 - hit * 0.35)};
  },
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
  feel: 'happy',
  phone: false,
  calling: false,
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
const NATURAL_SPEED = {walk: 1.3, run: 3.2, back: 1};

const yawOf = {camera: 0, right: PI / 2, left: -PI / 2, away: PI};

/** How a feeling sits in the body. `t` is the time since the scene began. */
const felt = (feel: Feeling, pose: Pose, t: number): Pose => {
  if (feel === 'sad') return {...pose, lean: pose.lean + 0.07, nod: pose.nod + 0.2};
  if (feel === 'scared') return {...pose, lean: pose.lean - 0.05, nod: pose.nod + 0.05, tilt: pose.tilt + sin(t * 23) * 0.008};
  if (feel === 'sinister') return {...pose, nod: pose.nod + 0.12, tilt: pose.tilt + 0.1 * ease(t / 1.5)};
  if (feel === 'shocked') {
    // Recoils, then rings like a spring as it settles.
    const start = Math.exp(-t * 3.2) * cos(t * 10);
    const flung = 0.45 * ease(t / 0.12) * Math.exp(-t * 1.6);
    const up = (l: Limb) => ({...l, spread: l.spread + flung});
    return {...pose, lean: pose.lean - 0.06 - 0.16 * start, nod: pose.nod - 0.1 * start, armL: up(pose.armL), armR: up(pose.armR)};
  }
  return pose;
};

/** Adds the actor's mood, and the arm that holds a phone up to read. */
const holding = (actor: Actor, plain: Pose, t: number): Pose => {
  const pose = felt(actor.feel, plain, t);
  // A grin would show on both sides of the finger.
  const calm = pose.touch?.what === 'lips' && actor.feel === 'happy';
  const out = {...pose, feel: calm ? ('calm' as const) : actor.feel, phone: actor.holds === 'phone', calling: actor.holds === 'call'};
  if (out.calling) return {...out, touch: {what: 'ear', amount: 1}};
  if (!out.phone) return out;
  const shake = actor.action === 'tremble' ? sin(t * 43) * 0.05 : 0;
  return {...out, nod: pose.nod + 0.12, armR: limb(0.72 + shake, -0.25 + shake * 0.4, 1.2 + sin(t * 1.9) * 0.03)};
};

/** Hush, pinch and tuck are things that happen once, so they start when the actor gets there. */
const sinceArrival = (actor: Actor, t: number) => (actor.to && actor.arrive !== undefined ? max(0, t - actor.arrive) : t);
const seated = (actor: Actor, pose: Pose): Pose => (actor.seat === undefined || (actor.action !== 'sit' && actor.action !== 'lie') ? pose : {...pose, lift: actor.seat});

export type ActorState = {x: number; z: number; yaw: number; pose: Pose};

/** Where an actor is and what they are doing, `t` seconds into the scene. */
export const actorAt = (actor: Actor, scene: Scene, index: number, t: number): ActorState => {
  // People in the same scene shouldn't move in perfect sync.
  const own = t + index * 0.37;
  const [x0, z0] = actor.from;
  const act = holding(actor, seated(actor, poses[actor.action](['hush', 'pinch', 'tuck', 'lookdown', 'rouse'].includes(actor.action) ? sinceArrival(actor, t) : actor.action === 'wave' && actor.feel === 'scared' ? own * 1.6 : own)), own);
  const yaw = yawOf[actor.face] + ((actor.turn ?? 0) * PI) / 180;
  if (!actor.to) return {x: x0, z: z0, yaw, pose: act};
  const [x1, z1] = actor.to;
  const arrive = actor.arrive ?? scene.seconds;
  const p = clamp(t / arrive);
  // Steps follow the distance covered, so feet don't slide at any speed.
  const covered = Math.hypot(x1 - x0, z1 - z0) * p;
  const stepping = covered / NATURAL_SPEED[actor.travel] + index * 0.37;
  const settle = ease((t - arrive) / 0.35);
  const heading = Math.atan2(x1 - x0, z1 - z0) + (actor.travel === 'back' ? PI : 0);
  // Turn the short way round.
  const turn = Math.atan2(sin(yaw - heading), cos(yaw - heading));
  return {
    x: lerp(x0, x1, p),
    z: lerp(z0, z1, p),
    yaw: heading + turn * settle,
    pose: blend(holding(actor, poses[actor.travel === 'back' ? 'walk' : actor.travel](actor.travel === 'back' ? -stepping : stepping), own), act, settle),
  };
};
