import {clamp, ease, lerp, noise} from './math';
import {heightAt, type Prop} from './places';
import {actorAt} from './pose';
import type {Cast, Scene} from './schema';
import {hipHeight} from './skeleton';
import type {Body} from '../styles/types';

/** The everyday lens: how many degrees it sees from top to bottom. */
export const FOV = 35;
export type Vec3 = [number, number, number];
export type Shot = {
  position: Vec3;
  target: Vec3;
  /** Degrees the lens sees from top to bottom. */
  fov: number;
  /** Degrees the camera leans to one side. */
  roll: number;
};

type Framing = {distance: number; /** Camera height above what it looks at. */ over: number; /** Where the eyes sit above the middle of the frame, as a share of its height. */ eyes: number; /** Step back when the frame is tall and narrow. */ roomy?: boolean};
const framings: Record<NonNullable<Scene['camera']['shot']>, Framing> = {
  wide: {distance: 13, over: 2.6, eyes: 0.03, roomy: true},
  full: {distance: 5, over: 0.4, eyes: 0.14, roomy: true},
  medium: {distance: 3.5, over: 0.12, eyes: 0.15},
  close: {distance: 2.25, over: 0.03, eyes: 0.1},
  extreme: {distance: 1.35, over: 0, eyes: 0.03},
  low: {distance: 3.3, over: -0.95, eyes: 0.13},
  overhead: {distance: 3, over: 15, eyes: 0},
};
/** Eye height of someone standing, in metres, when the style's body isn't known. */
const EYES = 1.42;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Fast at first, then settling. */
const land = (p: number) => 1 - (1 - clamp(p)) ** 3;

/** Loud hits make the camera jump in and rattle. */
const jolts: Partial<Record<Scene['sounds'][number]['sound'], number>> = {bang: 1, thud: 0.8, pound: 0.5};

/** Both the 3D and the 2D styles use this one camera, so a shot frames the same in all of them. */
export const cameraAt = (scene: Scene, t: number, aspect: number, cast: Cast[] = [], body?: Body): Shot => {
  const {move, focus, angle, at, shot, pitch: tilt, roll = 0, lens = FOV, drift = 0} = scene.camera;
  const framing = shot && framings[shot];
  const run = clamp(t / scene.seconds);
  // Mostly steady speed, so a cut lands on a camera that is already moving.
  const p = lerp(run, ease(run), 0.35);
  const watch = scene.actors
    .map((actor, i) => ({actor, i}))
    .filter(({actor}) => focus === undefined || actor.who === focus);
  const when = move === 'follow' ? t : scene.seconds;
  const spots = watch.map(({actor, i}) => actorAt(actor, scene, i, when));
  const n = Math.max(1, spots.length);
  let cx = at ? at[0] : spots.reduce((s, a) => s + a.x, 0) / n;
  let cz = at ? at[2] : spots.reduce((s, a) => s + a.z, 0) / n;

  // How big the subject is and where their eyes are, so a framing suits a child and a giant alike.
  const size = at || !framing ? 1 : watch.reduce((s, {actor}) => Math.max(s, actor.size), watch.length ? 0 : 1);
  const heightOf = (who: string) => cast.find((c) => c.id === who)?.height ?? 1;
  const tall = watch.length && !at ? watch.reduce((s, {actor}) => s + heightOf(actor.who), 0) / n : 1;
  const eyeLine = at || !framing || !watch.length ? 0 : watch.reduce((s, {actor}, k) => {
    const {pose, x, z} = spots[k];
    const seated = actor.action === 'sit' || actor.action === 'lie';
    const own = body
      ? (hipHeight(body, seated ? pose : {...pose, lift: 0}) + (body.torso[1] + body.head * 0.53) * Math.cos(pose.lean)) * body.scale
      : EYES - (seated ? 0.3 : 0);
    return s + heightAt(scene.place, x, z) + actor.up + own * heightOf(actor.who) * actor.size;
  }, 0) / n;

  // Step back far enough to fit everyone.
  const xs = spots.map((s) => s.x / size);
  const spread = framing && !at && xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0;
  let distance = (framing ? (framing.distance * (0.35 + 0.65 * tall) + spread * (aspect < 1 ? 1.25 : 0.4)) * size : scene.camera.distance) * (framing && !framing.roomy ? 1 : aspect < 1 ? 1.45 : aspect < 1.3 ? 1.15 : 1);

  // Nobody in a shared shot is cut off at the side of the frame.
  if (framing && !at && spots.length > 1) {
    const room = (spread + 1.15 * tall) * size;
    distance = Math.max(distance, room / (2 * Math.tan(rad(FOV) / 2) * aspect));
  }

  /** How many metres of the world fit in the frame, top to bottom, where the subject stands. */
  const seen = 2 * distance * Math.tan(rad(FOV) / 2);
  let cy = at ? at[1] : framing ? (watch.length ? eyeLine : EYES) - framing.eyes * seen : 1.15;
  const height = framing ? Math.max(0.12, cy + framing.over * size) : scene.camera.height;

  let fov = lens;
  let yaw = rad(angle);
  let h = height;
  let lift = tilt === undefined ? 0 : rad(tilt);
  let lean = roll;
  // Close framings move less, or the face would leave the frame.
  const near = framing && !framing.roomy;
  const way = angle < 0 ? -1 : 1;
  if (move === 'push') distance *= near ? lerp(1.12, 0.94, p) : lerp(1.2, 0.85, p);
  if (move === 'pull') distance *= near ? lerp(0.92, 1.3, p) : lerp(0.8, 1.35, p);
  if (move === 'orbit') yaw += lerp(-0.42, 0.42, p);
  if (move === 'pan') cx += lerp(-1, 1, p) * (framing ? distance * (spots.length > 1 ? 0.045 : 0.12) : 2.2);
  if (move === 'rise') h = framing ? height + lerp(-0.3, 0.6, p) * distance * 0.3 : lerp(height * 0.4, height * 1.9, p);
  if (move === 'arc') {
    yaw += way * lerp(-0.24, 0.2, p);
    distance *= near ? lerp(1.1, 0.95, p) : lerp(1.14, 0.9, p);
  }
  if (move === 'crane') {
    const drop = land(run * 1.15);
    lift += lerp(near ? 0.26 : 0.36, 0, drop);
    h += lerp(near ? 0.26 : 0.4, 0, drop) * distance;
    distance *= lerp(near ? 1.14 : 1.22, 0.96, p);
  }
  if (move === 'whip') {
    yaw -= way * 0.75 * (1 - land(t / 0.36));
    // It keeps drifting round after it lands, so the shot never goes dead.
    yaw += way * 0.2 * p;
    distance *= lerp(1.06, 0.88, p);
  }
  if (move === 'crash') {
    yaw += way * 0.12 * p;
    distance *= lerp(near ? 1.5 : 1.7, 1, land(t / 0.4)) * lerp(1.04, 0.86, p);
  }
  if (move === 'vertigo') {
    // The subject stays the same size while the world behind stretches away.
    fov = lerp(lens * 0.72, Math.min(68, lens * 1.75), p);
    distance *= lerp(1.02, 0.94, p);
  }
  // The same framing through any lens: a wide lens steps in, a long one steps back.
  distance *= Math.tan(rad(FOV) / 2) / Math.tan(rad(fov) / 2);

  for (const {sound, at: hit, volume} of scene.sounds) {
    const force = (jolts[sound] ?? 0) * volume;
    const since = t - hit;
    if (!drift || !force || since < 0) continue;
    distance *= 1 - 0.13 * force * land(since / 0.12) * lerp(1, 0.55, clamp(since / 1.2));
    const rattle = Math.exp(-since * 9) * force;
    cy += Math.sin(since * 70) * rattle * 0.02 * seen;
    lean += Math.sin(since * 55 + 1) * rattle * 1.4;
  }

  // Slides along beside the subject, so near things pass faster than far ones.
  const slide = move === 'truck' ? (at ? 0.4 : 1) * way * lerp(-0.2, 0.13, p) * seen * Math.min(1, aspect) : 0;
  // Nobody holds a camera perfectly still.
  const sway = (o: number, speed: number) => (noise(t * speed + o * 7.3, o, scene.seconds) - 0.5) * 2 * drift;
  yaw += sway(1, 0.9) * 0.022;
  lift += sway(2, 0.8) * 0.014;
  cx += Math.cos(yaw) * slide;
  cz -= Math.sin(yaw) * slide;
  cy += sway(3, 0.7) * 0.012 * seen;
  lean += sway(4, 0.6) * 0.5;

  const flat = tilt === undefined ? distance : distance * Math.cos(lift);
  const up = tilt === undefined ? h : cy + distance * Math.sin(lift);
  const [x, z] = [cx + Math.sin(yaw) * flat, cz + Math.cos(yaw) * flat];
  return {
    position: [x, tilt === undefined ? up : Math.max(heightAt(scene.place, x, z) + 0.14, up), z],
    target: [cx, cy, cz],
    fov,
    roll: lean,
  };
};

/** Tall things that would stand between the camera and what it looks at, at any point in the scene. */
export const inTheWay = (scene: Scene, aspect: number, cast: Cast[], body?: Body) => {
  const views = [0, 0.1, 0.25, 0.5, 0.75, 1].map((p) => cameraAt(scene, p * scene.seconds, aspect, cast, body));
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
