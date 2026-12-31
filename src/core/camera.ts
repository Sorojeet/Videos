import {clamp, ease, lerp} from './math';
import {heightAt, type Prop} from './places';
import {actorAt} from './pose';
import type {Cast, Scene} from './schema';

export const FOV = 35;
export type Vec3 = [number, number, number];
export type Shot = {position: Vec3; target: Vec3};

type Framing = {distance: number; /** Camera height above what it looks at. */ over: number; /** What to look at, from 0 (feet) to 1 (eyes). */ aim: number; /** Step back when the frame is tall and narrow. */ roomy?: boolean};
const framings: Record<NonNullable<Scene['camera']['shot']>, Framing> = {
  wide: {distance: 13, over: 2.6, aim: 0.8, roomy: true},
  full: {distance: 5, over: 0.4, aim: 0.6, roomy: true},
  medium: {distance: 3.5, over: 0.12, aim: 0.8},
  close: {distance: 2.1, over: 0.03, aim: 0.96},
  extreme: {distance: 1.25, over: 0, aim: 1},
  low: {distance: 3.3, over: -0.95, aim: 0.95},
  overhead: {distance: 3, over: 15, aim: 0},
};
/** Eye height of someone standing, in metres. */
const EYES = 1.42;

/** Both the 3D and the 2D styles use this one camera, so a shot frames the same in all of them. */
export const cameraAt = (scene: Scene, t: number, aspect: number, cast: Cast[] = []): Shot => {
  const {move, focus, angle, at, shot} = scene.camera;
  const framing = shot && framings[shot];
  const p = ease(t / scene.seconds);
  const watch = scene.actors
    .map((actor, i) => ({actor, i}))
    .filter(({actor}) => focus === undefined || actor.who === focus);
  const when = move === 'follow' ? t : scene.seconds;
  const spots = watch.map(({actor, i}) => actorAt(actor, scene, i, when));
  const n = Math.max(1, spots.length);
  let cx = at ? at[0] : spots.reduce((s, a) => s + a.x, 0) / n;
  const cz = at ? at[2] : spots.reduce((s, a) => s + a.z, 0) / n;

  // How big the subject is and where their feet are, so a framing suits a child and a giant alike.
  const size = at || !framing ? 1 : watch.reduce((s, {actor}) => Math.max(s, actor.size), watch.length ? 0 : 1);
  const feet = at || !framing ? 0 : watch.reduce((s, {actor}, k) => s + heightAt(scene.place, spots[k].x, spots[k].z) + actor.up, 0) / n;
  const seated = watch.length > 0 && watch.every(({actor}) => actor.action === 'sit') ? 0.3 : 0;
  const tall = watch.length && !at ? watch.reduce((s, {actor}) => s + (cast.find((c) => c.id === actor.who)?.height ?? 1), 0) / n : 1;
  const targetY = at ? at[1] : framing ? feet + (EYES * tall - seated) * framing.aim * size : 1.15;
  const height = framing ? Math.max(0.12, targetY + framing.over * size) : scene.camera.height;

  // Step back far enough to fit everyone.
  const xs = spots.map((s) => s.x / size);
  const spread = framing && !at && xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0;

  let distance = (framing ? (framing.distance * (0.35 + 0.65 * tall) + spread * (aspect < 1 ? 1.25 : 0.4)) * size : scene.camera.distance) * (framing && !framing.roomy ? 1 : aspect < 1 ? 1.45 : aspect < 1.3 ? 1.15 : 1);
  let yaw = (angle * Math.PI) / 180;
  let h = height;
  // Close framings move less, or the face would leave the frame.
  const near = framing && !framing.roomy;
  if (move === 'push') distance *= near ? lerp(1.12, 0.94, p) : lerp(1.2, 0.85, p);
  if (move === 'pull') distance *= near ? lerp(0.92, 1.3, p) : lerp(0.8, 1.35, p);
  if (move === 'orbit') yaw += lerp(-0.42, 0.42, p);
  if (move === 'pan') cx += lerp(-1, 1, p) * (framing ? distance * 0.12 : 2.2);
  if (move === 'rise') h = framing ? height + lerp(-0.3, 0.6, p) * distance * 0.3 : lerp(height * 0.4, height * 1.9, p);
  return {
    position: [cx + Math.sin(yaw) * distance, h, cz + Math.cos(yaw) * distance],
    target: [cx, targetY, cz],
  };
};

/** Tall things that would stand between the camera and what it looks at, at any point in the scene. */
export const inTheWay = (scene: Scene, aspect: number, cast: Cast[]) => {
  const views = [0, 0.25, 0.5, 0.75, 1].map((p) => cameraAt(scene, p * scene.seconds, aspect, cast));
  return (prop: Prop) => {
    const reach = ({cottage: 2.6, house: 2.6, building: 2.4, tree: 1.3, pine: 1.3, palm: 1.2, lamp: 0.5, bush: 0.6, clocktower: 1.6, snowman: 0.7, umbrella: 1.2} as Partial<Record<Prop['type'], number>>)[prop.type];
    if (!reach) return false;
    return views.some(({position: [ax, ay, az], target: [bx, , bz]}) => {
      if (ay > 8) return false;
      const [dx, dz] = [bx - ax, bz - az];
      const length = Math.hypot(dx, dz);
      const along = clamp(((prop.x - ax) * dx + (prop.z - az) * dz) / (length * length || 1));
      // What the camera is looking at may be the prop itself.
      if (along > 0.92) return false;
      return Math.hypot(ax + dx * along - prop.x, az + dz * along - prop.z) < reach * prop.scale + 0.4;
    });
  };
};
