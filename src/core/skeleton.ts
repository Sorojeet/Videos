import type {Body} from '../styles/types';
import type {Limb, Pose} from './pose';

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

/** Both arms, with a touching hand put exactly where it belongs on this body. */
export const armsOf = (body: Body, pose: Pose): {left: Limb; right: Limb} => {
  const {armL: left, armR, touch} = pose;
  if (!touch) return {left, right: armR};
  const {x, y} = shoulders(body);
  const [, tall, deep] = body.torso;
  if (touch.what === 'lips') {
    // The hand stops under the mouth. The finger does the rest.
    const face = Math.max(deep / 2, body.head * 0.48);
    return {left, right: between(armR, reachFor(body.arm, x - body.armWidth * 0.3, tall + body.head * 0.04 - y - body.armWidth * 0.62, face + body.armWidth * 0.55), touch.amount)};
  }
  // Halfway along the other forearm, which is found by following that arm down from its shoulder.
  const half = body.arm / 2;
  const along = (d: number) => {
    const [v, w] = [-half - d * Math.cos(left.bend), d * Math.sin(left.bend)];
    const v2 = v * Math.cos(left.spread);
    return {in: v * Math.sin(left.spread), up: v2 * Math.cos(left.swing) + w * Math.sin(left.swing), out: -v2 * Math.sin(left.swing) + w * Math.cos(left.swing)};
  };
  const spot = along(half * 0.55);
  return {left, right: between(armR, reachFor(body.arm, x * 2 + spot.in - body.armWidth * 0.55, spot.up + body.armWidth * 0.35, spot.out), touch.amount)};
};
/** The raised finger shows once the hand is nearly there. */
export const fingerUp = (pose: Pose) => pose.touch?.what === 'lips' && pose.touch.amount > 0.8;
