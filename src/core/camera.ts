import {ease, lerp} from './math';
import {actorAt} from './pose';
import type {Scene} from './schema';

export const FOV = 35;
export type Vec3 = [number, number, number];
export type Shot = {position: Vec3; target: Vec3};

/** Both the 3D and the 2D styles use this one camera, so a shot frames the same in all of them. */
export const cameraAt = (scene: Scene, t: number, aspect: number): Shot => {
  const {move, focus, angle, height, at} = scene.camera;
  const p = ease(t / scene.seconds);
  const watch = scene.actors
    .map((actor, i) => ({actor, i}))
    .filter(({actor}) => focus === undefined || actor.who === focus);
  const when = move === 'follow' ? t : scene.seconds;
  const spots = watch.map(({actor, i}) => actorAt(actor, scene, i, when));
  const n = Math.max(1, spots.length);
  let cx = at ? at[0] : spots.reduce((s, a) => s + a.x, 0) / n;
  const cz = at ? at[2] : spots.reduce((s, a) => s + a.z, 0) / n;

  let distance = scene.camera.distance * (aspect < 1 ? 1.45 : aspect < 1.3 ? 1.15 : 1);
  let yaw = (angle * Math.PI) / 180;
  let h = height;
  if (move === 'push') distance *= lerp(1.2, 0.85, p);
  if (move === 'pull') distance *= lerp(0.8, 1.35, p);
  if (move === 'orbit') yaw += lerp(-0.42, 0.42, p);
  if (move === 'pan') cx += lerp(-2.2, 2.2, p);
  if (move === 'rise') h = lerp(height * 0.4, height * 1.9, p);
  return {
    position: [cx + Math.sin(yaw) * distance, h, cz + Math.cos(yaw) * distance],
    target: [cx, at ? at[1] : 1.15, cz],
  };
};
