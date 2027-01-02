import {clamp} from './math';
import type {Actor, Scene, Story} from './schema';

/**
 * Decides how each shot is filmed: from which side, how high, through which lens and with which move.
 * A story says what a shot is of. Anything it doesn't say about the camera is chosen here, to suit the
 * feeling of the scene and to differ from the shot before it.
 */
type Camera = Scene['camera'];
type Move = Camera['move'];

const tense = ({tone}: Scene) => tone === 'dread' || tone === 'cold';
const hit = ({sounds}: Scene) => sounds.some(({sound, at}) => (sound === 'bang' || sound === 'thud') && at < 0.3);

/** The side that keeps people apart in the frame, and shows a turned face rather than the back of a head. */
const sideOf = (scene: Scene, watch: Actor[], turn: number, next: 1 | -1): 1 | -1 => {
  // A phone at the right ear hides that side of the face, so film the other.
  if (watch.length === 1 && watch[0].holds === 'call' && watch[0].face === 'camera') return 1;
  const turned = watch.find((a) => a.face === 'left' || a.face === 'right');
  if (turned) return turned.face === 'right' ? 1 : -1;
  if (watch.length === 2) {
    const [[x0, z0], [x1, z1]] = watch.map((a) => a.to ?? a.from);
    const apart = (s: number) => Math.abs((x1 - x0) * Math.cos(turn) - (z1 - z0) * Math.sin(turn) * s);
    if (Math.abs(apart(1) - apart(-1)) > 0.15) return apart(1) > apart(-1) ? 1 : -1;
  }
  if (scene.camera.angle) return scene.camera.angle > 0 ? 1 : -1;
  return next;
};

/** The angle that looks past the shoulder of whoever stands in front of the subject, or undefined if nobody does. */
const pastShoulder = (scene: Scene, watch: Actor[]) => {
  if (watch.length !== 1) return undefined;
  const [x, z] = watch[0].to ?? watch[0].from;
  const near = scene.actors
    .filter((a) => a !== watch[0])
    .map((a) => [(a.to ?? a.from)[0] - x, (a.to ?? a.from)[1] - z])
    .filter(([dx, dz]) => dz > 0.6 && Math.abs(dx) < dz)[0];
  if (!near) return undefined;
  const [dx, dz] = near;
  const straight = Math.atan2(dx, dz);
  const aside = Math.asin(Math.min(1, 0.72 / Math.hypot(dx, dz)));
  const angle = Math.abs(straight - aside) < Math.abs(straight + aside) ? straight - aside : straight + aside;
  return (angle * 180) / Math.PI;
};

/**
 * The gentle way: one plain move per shot, and only when it means something. Closer as a feeling grows, back to show
 * how alone someone is, along with whoever moves, and still when there is something to look at.
 */
const plain = (scene: Scene, lead?: Actor): Move => {
  const {shot, at} = scene.camera;
  if (at || !lead) return 'static';
  if (scene.actors.some((a) => a.to && (scene.camera.focus ?? a.who) === a.who)) return 'follow';
  if (shot === 'wide') return lead.feel === 'sad' || lead.feel === 'scared' ? 'pull' : 'static';
  return lead.face === 'away' ? 'static' : 'push';
};

const film = (scene: Scene, i: number, before: {side: 1 | -1; move: Move; low: boolean}, flat: boolean, gentle: boolean): Camera => {
  const {camera} = scene;
  const {shot, at} = camera;
  const watch = scene.actors.filter((a) => camera.focus === undefined || a.who === camera.focus);
  const lead = watch[0];
  const alarmed = watch.some((a) => a.feel === 'scared' || a.feel === 'shocked');
  const menace = watch.some((a) => a.feel === 'sinister');

  // How far round the subject. Straight on is saved for shocks and stares, where it is unsettling.
  const reach = at ? (camera.distance > 6 ? 9 : 20) : {wide: 13, full: 30, medium: 32, close: 27, extreme: 9, low: 24, overhead: 25}[shot ?? 'full'];
  const stare = menace || (shot === 'close' && lead?.feel === 'shocked');
  // Someone with their back to us is looking at something, so stay behind them and show it too.
  const turn = stare ? 7 : lead?.face === 'away' ? reach * 0.55 : reach;
  const side = sideOf(scene, watch, (turn * Math.PI) / 180, before.side === 1 ? -1 : 1);
  const angle = pastShoulder(scene, watch) ?? ((at && camera.angle) || Math.abs(camera.angle) > 16 ? camera.angle : side * turn);

  // Looking up makes someone strong or threatening. Looking down makes them small.
  const low = shot === 'low' || menace || (!before.low && !alarmed && lead?.feel !== 'sad' && (shot === 'medium' || shot === 'full' || shot === 'close'));
  // Whatever hangs in the sky has to be in the picture, so the camera looks up past people.
  const pitch = scene.earth && !at ? (shot === 'low' ? -14 : shot === 'wide' ? -3 : -7)
    : at
    ? (Math.atan2(camera.height - at[1], camera.distance) * 180) / Math.PI
    : shot === 'overhead' ? 72
      : shot === 'wide' ? (tense(scene) ? 5 : 13)
        : shot === 'low' ? -15
          : menace ? -11
            : alarmed || lead?.feel === 'sad' ? (shot === 'close' || shot === 'extreme' ? 9 : 17)
              : shot === 'extreme' ? 0
                : low ? (shot === 'close' ? -7 : -9) : shot === 'full' ? 12 : 7;

  const lens = scene.earth && !at ? 50 : at ? (camera.distance > 6 ? 40 : 32)
    : {wide: 46, full: 42, medium: 34, close: 27, extreme: alarmed ? 46 : 30, low: 52, overhead: 40}[shot ?? 'full'];

  // A story that asks for a move gets it. "push" is what a story gets by not asking.
  const choices: Move[] = hit(scene) ? ['crash']
    : menace ? ['push']
      : lead?.feel === 'shocked' ? (shot === 'close' || shot === 'extreme' ? ['vertigo', 'crash'] : ['crash'])
        : at ? ['arc', 'push', 'truck']
          : shot === 'wide' ? ['crane', 'arc']
            : shot === 'close' || shot === 'extreme' ? ['push', 'arc']
              : ['arc', 'whip', 'truck', 'crane', 'push'];
  const calm = choices.filter((m) => !(tense(scene) && m === 'whip'));
  const able = calm.filter((m) => !flat || m !== 'crane');
  const pick = able[i % able.length];
  const move = camera.move !== 'push' ? camera.move : gentle ? plain(scene, lead) : pick === before.move && able.length > 1 ? able[(i + 1) % able.length] : pick;

  const roll = gentle ? 0 : shot === 'overhead' ? 0 : scene.tone === 'dread' || (alarmed && shot !== 'wide') ? -side * 6 : move === 'whip' || shot === 'low' ? -side * 3 : 0;
  const drift = gentle ? 0.4 : scene.tone === 'dread' || alarmed ? 1.5 : tense(scene) ? 1.1 : 0.7;
  // The clock is on the front of its tower, not in the middle. Circling the middle would lose it from the frame.
  const clock = scene.place === 'village' && at && Math.abs(at[0]) < 1 && at[2] < -26 && at[2] > -28;
  return {
    ...camera,
    ...(clock ? {at: [at[0], at[1], -25.4] as Camera['at'], distance: Math.max(2, camera.distance - 1.6)} : {}),
    move,
    angle: flat ? clamp(angle, -14, 14) : angle,
    pitch: camera.pitch ?? (flat ? clamp(pitch, shot === 'overhead' ? 72 : -7, shot === 'overhead' ? 72 : 9) : pitch),
    lens: camera.lens ?? lens,
    roll: camera.roll ?? (flat ? roll * 0.6 : roll),
    drift: camera.drift ?? drift,
  };
};

/** People sharing a shot turn a little towards each other instead of standing in a row like a photo. */
const gather = (scene: Scene): Actor[] => {
  const {actors} = scene;
  if (actors.length < 2) return actors;
  const middle = actors.reduce((s, a) => s + (a.to ?? a.from)[0], 0) / actors.length;
  return actors.map((a) => {
    const off = middle - (a.to ?? a.from)[0];
    if (a.turn !== undefined || a.face !== 'camera' || a.size > 3 || a.feel === 'sinister' || Math.abs(off) < 0.2) return a;
    return {...a, turn: Math.sign(off) * 26};
  });
};

/** `flat` is for the 2D styles, whose cut-out worlds only look right from near the front. */
export const directed = <S extends Scene>(story: Pick<Story, 'camerawork'> & {scenes: S[]}, flat: boolean): S[] => {
  if (story.camerawork === 'steady') return story.scenes;
  let before: {side: 1 | -1; move: Move; low: boolean} = {side: -1, move: 'static', low: true};
  return story.scenes.map((scene, i) => {
    // Shots of giants are lined up by eye, so they stay as they were written.
    const giant = scene.actors.some((a) => a.size > 3) || scene.props.some((p) => p.type === 'eyewindow');
    if (scene.camera.hold || scene.black || giant || (scene.phone && !scene.camera.shot)) return scene;
    const camera = film(scene, i, before, flat, story.camerawork === 'gentle');
    before = {side: camera.angle < 0 ? -1 : 1, move: camera.move, low: (camera.pitch ?? 0) < 0};
    return {...scene, camera, actors: gather(scene)};
  });
};
