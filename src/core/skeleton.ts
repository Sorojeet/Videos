import type {Body} from '../styles/types';
import type {ActorState, Limb, Pose} from './pose';
import type {Actor, Cast} from './schema';

const drop = (limb: Limb, length: number, stiff: boolean) => {
  const bend = stiff ? 0 : limb.bend;
  return (length / 2) * (Math.cos(limb.swing) + Math.cos(limb.swing - bend));
};

/** Hip height that keeps the lower foot on the ground, whatever the legs are doing. */
export const hipHeight = (body: Body, pose: Pose) =>
  Math.max(drop(pose.legL, body.leg, body.stiff), drop(pose.legR, body.leg, body.stiff)) + body.legWidth * 0.35 + pose.lift / body.scale;

export const shoulders = (body: Body) => ({
  x: body.torso[0] / 2 + (body.stiff ? body.armWidth / 2 : body.armWidth * 0.25),
  y: body.torso[1] - (body.stiff ? 0.12 : body.armWidth * 0.55),
});
export const hips = (body: Body) => (body.stiff ? body.legWidth / 2 + 0.005 : body.torso[0] * 0.24);

/** The arm that puts the hand on a point, given from the shoulder. `inward` is towards the other arm. */
const reachFor = (length: number, inward: number, up: number, out: number): Limb => {
  const half = length / 2;
  const far = Math.min(length * 0.995, Math.hypot(inward, up, out));
  const bend = Math.acos(Math.min(1, Math.max(-1, (far * far) / (2 * half * half) - 1)));
  const down = half * (1 + Math.cos(bend));
  const spread = -Math.asin(Math.min(1, Math.max(-1, inward / down)));
  return {bend, spread, swing: Math.atan2(out, -up) - Math.atan2(half * Math.sin(bend), down * Math.cos(spread))};
};
const between = (a: Limb, b: Limb, t: number): Limb => ({swing: a.swing + (b.swing - a.swing) * t, spread: a.spread + (b.spread - a.spread) * t, bend: a.bend + (b.bend - a.bend) * t});

/** A point on the forearm, `d` below the elbow, from the shoulder. */
const along = (limb: Limb, half: number, d: number) => {
  const [v, w] = [-half - d * Math.cos(limb.bend), d * Math.sin(limb.bend)];
  const v2 = v * Math.cos(limb.spread);
  return {inward: v * Math.sin(limb.spread), up: v2 * Math.cos(limb.swing) + w * Math.sin(limb.swing), out: -v2 * Math.sin(limb.swing) + w * Math.cos(limb.swing)};
};

/** Both arms, with a touching hand put exactly where it belongs on this body. */
export const armsOf = (body: Body, pose: Pose): {left: Limb; right: Limb} => {
  const {armL: left, armR, touch} = pose;
  if (!touch) return {left, right: armR};
  if (touch.what === 'hand') {
    const {inward, up, out} = touch.to;
    const hold = (arm: Limb) => between(arm, reachFor(body.arm, inward, up, out), touch.amount);
    return touch.side === 1 ? {left: hold(left), right: armR} : {left, right: hold(armR)};
  }
  const {x, y} = shoulders(body);
  const [, tall, deep] = body.torso;
  if (touch.what === 'lips') {
    // The hand stops under the mouth. The finger does the rest.
    const face = Math.max(deep / 2, body.head * 0.48);
    return {left, right: between(armR, reachFor(body.arm, x - body.armWidth * 0.3, tall + body.head * 0.04 - y - body.armWidth * 0.62, face + body.armWidth * 0.55), touch.amount)};
  }
  if (touch.what === 'ear') {
    const ear = earOf(body);
    return {left, right: between(armR, reachFor(body.arm, x - ear.x + body.armWidth * 0.1, tall + ear.y - y - body.armWidth * 0.3, ear.z - body.armWidth * 0.35), touch.amount)};
  }
  // Halfway along the other forearm, which is found by following that arm down from its shoulder.
  const half = body.arm / 2;
  const spot = along(left, half, half * 0.55);
  return {left, right: between(armR, reachFor(body.arm, x * 2 + spot.inward - body.armWidth * 0.55, spot.up + body.armWidth * 0.35, spot.out), touch.amount)};
};
/** Where a phone at the ear sits, from the bottom middle of the head. It is clear of thick hair. */
export const earOf = (body: Body) => ({x: body.head * 0.6, y: body.head * 0.4, z: body.head * 0.34});
/** The raised finger shows once the hand is nearly there. */
export const fingerUp = (pose: Pose) => pose.touch?.what === 'lips' && pose.touch.amount > 0.8;

type Someone = {cast: Cast; state: ActorState; size: number; up: number};
/** Whoever does `wavehand` holds the nearest person's hand up and waves it, so the two hands always meet. */
export const joined = <P extends Someone>(people: P[], actions: Actor['action'][], body: Body, t: number): P[] => {
  const out = people.map((p) => ({...p}));
  const still = (p: Pose): Pose => ({...p, lean: 0, twist: 0, sway: 0});
  const {x: wide, y: high} = shoulders(body);
  actions.forEach((action, i) => {
    if (action !== 'wavehand') return;
    const far = (p: Someone) => Math.hypot(p.state.x - out[i].state.x, p.state.z - out[i].state.z);
    const k = out.map((_, j) => j).filter((j) => j !== i).sort((a, b) => far(out[a]) - far(out[b]))[0];
    if (k === undefined) return;
    const [helper, helped] = [out[i], out[k]];
    /** World to body, and back, in the body's own units. */
    const unit = (p: Someone) => p.cast.height * body.scale * p.size;
    const into = (p: Someone, x: number, y: number, z: number) => {
      const [dx, dz, c, s] = [x - p.state.x, z - p.state.z, Math.cos(p.state.yaw), Math.sin(p.state.yaw)];
      return [(dx * c - dz * s) / unit(p), (y - p.up) / unit(p), (dx * s + dz * c) / unit(p)];
    };
    const near = (into(helped, helper.state.x, 0, helper.state.z)[0] < 0 ? -1 : 1) as 1 | -1;
    const raised: Limb = {swing: 0.12, spread: 2.35 + Math.sin(t * 5.5) * 0.3, bend: 0.2};
    const theirs = still(helped.state.pose);
    const held = near === 1 ? {...theirs, armL: raised} : {...theirs, armR: raised};
    const wrist = along(raised, body.arm / 2, body.arm * 0.36);
    const [lx, ly, lz] = [near * (wide - wrist.inward), hipHeight(body, held) + high + wrist.up, wrist.out - body.armWidth * 0.5];
    const [n, c, s] = [unit(helped), Math.cos(helped.state.yaw), Math.sin(helped.state.yaw)];
    const [x, y, z] = into(helper, helped.state.x + (lx * c + lz * s) * n, helped.up + ly * n, helped.state.z + (lz * c - lx * s) * n);
    const side = (x < 0 ? -1 : 1) as 1 | -1;
    const mine = still(helper.state.pose);
    out[k].state = {...helped.state, pose: held};
    out[i].state = {...helper.state, pose: {...mine, touch: {what: 'hand', side, amount: 1, to: {inward: wide - side * x, up: y - hipHeight(body, mine) - high, out: z}}}};
  });
  return out;
};
