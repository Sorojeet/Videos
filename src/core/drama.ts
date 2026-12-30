import {clamp, noise, smooth} from './math';
import type {Scene} from './schema';
import sounds from './sounds.json';
import type {SpokenScene} from './voice';

/** How far knocks push the door at this moment, -1 to 1. Follows the raps in the sound itself. */
export const joltAt = (scene: Scene, t: number) =>
  scene.sounds.reduce((sum, {sound, at, volume}) => {
    const hit = sounds[sound].raps.reduce((s, rap) => {
      const since = t - at - rap;
      return since < 0 || since > 0.3 ? s : s + Math.exp(-since * 15) * Math.cos(since * 60);
    }, 0);
    return clamp(sum + hit * volume * (sound === 'knock' ? 0.6 : 1), -1, 1);
  }, 0);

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

/** When each phone message lands: a moment before it is read out, unless it has its own time. */
export const messageTimes = (scene: SpokenScene) =>
  (scene.phone?.messages ?? []).map(({text, at}, i) => at ?? Math.max(0.2, (scene.lines.find((l) => l.text === text)?.start ?? 1 + i * 2) - 0.75));

/** 0 to 1 over the moment something appears. */
export const arrive = (at: number, t: number, seconds = 0.25) => smooth(at, at + seconds, t);
