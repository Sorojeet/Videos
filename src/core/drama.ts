import {clamp, noise, smooth} from './math';
import type {Scene} from './schema';
import sounds from './sounds.json';
import type {SpokenScene} from './voice';

/** How far knocks push the door at this moment, -1 to 1. Follows the raps in the sound itself. */
export const joltAt = (scene: Scene, t: number) =>
  scene.sounds.reduce((sum, {sound, at, volume}) => {
    if (sound.startsWith('laugh')) return sum;
    const hit = sounds[sound].raps.reduce((s, rap) => {
      const since = t - at - rap;
      return since < 0 || since > 0.3 ? s : s + Math.exp(-since * 15) * Math.cos(since * 60);
    }, 0);
    return clamp(sum + hit * volume * (sound === 'knock' ? 0.6 : 1), -1, 1);
  }, 0);

/** How far into a "ha" someone laughing is, 0 to 1, from the laughs heard in the scene. undefined if none is heard, so that the pose keeps its own time. */
export const laughAt = (scene: Scene, t: number) => {
  const heard = scene.sounds.filter(({sound}) => sound.startsWith('laugh'));
  if (!heard.length) return undefined;
  return heard.reduce((q, {sound, at}) => sounds[sound].raps.reduce((m, rap) => Math.max(m, Math.exp(-(((t - at - rap) / 0.07) ** 2))), q), 0);
};

export type Lights = {room: number; hall: number};

/** How bright the lamp and the hallway are, 0 to 1. Lights stutter just before they fail. */
export const lightsAt = (scene: Scene, t: number): Lights => {
  const room = scene.lights === 'on' ? 1 : 0;
  const hall = scene.lights === 'out' ? 0 : 1;
  const out = scene.lightsOutAt;
  if (out === undefined || t < out - 0.7) return {room, hall};
  if (t >= out) return {room: 0, hall: 0};
  const flicker = noise(t * 16, 3) > 0.48 ? 1 : 0.25;
  return {room: room * flicker, hall: hall * flicker};
};

/** The moment another world shows through: whether its city hangs in the sky, and how bright the flash is, 0 to 1. */
export const riftAt = ({rift}: Scene, t: number) => {
  if (!rift) return {open: false, flash: 0};
  const since = t - rift.at;
  const left = rift.seconds - since;
  const open = since >= 0 && left > 0;
  // One flash tears it open, a weaker one shuts it, and it stutters in between.
  const flash = (since < 0 ? 0 : Math.exp(-since * 11)) + (left > 0 ? Math.exp(-left * 26) : Math.exp(left * 7)) * 0.7 * (since < 0 ? 0 : 1);
  return {open, flash: clamp(flash + (open ? noise(t * 24, 5) * 0.16 : 0))};
};

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return (h % 12) * 60 + m;
};

/** Minutes past twelve on every clock in the scene, or undefined if the story doesn't set one. The hands swing to a new time in a quarter of a second. */
export const clockAt = ({clock}: Scene, t: number) => {
  if (!clock) return undefined;
  const from = minutes(clock.time);
  if (!clock.to) return from;
  const ahead = (minutes(clock.to) - from + 720) % 720;
  return (from + ahead * smooth(clock.at, clock.at + 0.25, t)) % 720;
};

/** When each phone message lands: a moment before it is read out, unless it has its own time. */
export const messageTimes = (scene: SpokenScene) =>
  (scene.phone?.messages ?? []).map(({text, at}, i) => at ?? Math.max(0.2, (scene.lines.find((l) => l.text === text)?.start ?? 1 + i * 2) - 0.75));

/** 0 to 1 over the moment something appears. */
export const arrive = (at: number, t: number, seconds = 0.25) => smooth(at, at + seconds, t);
