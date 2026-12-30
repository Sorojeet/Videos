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
