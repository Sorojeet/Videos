import {mix} from './math';
import type {Place, Time, Tone} from './schema';
import {isIndoors} from './places';

/** A film light: its colour and its strength. */
type Lamp = {color: string; power: number};

/** The lights around a scene, named as a film crew would name them. */
export type Rig = {
  /** The main light, high on the right in front. It makes the shadows. */
  key: Lamp;
  /** Softens the shadow side, from the left. */
  fill: Lamp;
  /** Behind on the left: a bright edge that lifts people off the background. */
  rim: Lamp;
  /** Behind on the right, lower: the second edge, usually in the key's colour. */
  kicker: Lamp;
  /** Straight down from behind, on hair and shoulders. */
  top: Lamp;
  /** Light coming back up off the ground. */
  bounce: Lamp;
  /** By the camera, so eyes and faces never go dead. */
  eye: Lamp;
  /** From just beside the camera, for places where faces would be lost in the dark. */
  face?: Lamp;
  /** Sky light from everywhere, and what shiny plastic reflects. */
  sky: Lamp;
  fog: {color: string; near: number; far: number; /** Low mist between the layers of the scene, 0 to 1. */ mist: number};
  /** Beams of light, 0 to 1. */
  beams: Lamp;
  /** How much bright things spill into the picture around them, 0 to 1. */
  bloom: number;
  exposure: number;
};

const day: Rig = {
  key: {color: '#ffedc8', power: 2.45},
  fill: {color: '#9cc4ff', power: 0.26},
  rim: {color: '#fff6e0', power: 1.4},
  kicker: {color: '#ffcf8c', power: 2},
  top: {color: '#ffffff', power: 0.22},
  bounce: {color: '#ffe9cf', power: 0.2},
  eye: {color: '#fff6ea', power: 0.14},
  sky: {color: '#b4d6ff', power: 0.27},
  fog: {color: '#d5ebf8', near: 14, far: 85, mist: 0.32},
  beams: {color: '#fff1c9', power: 0.16},
  bloom: 0.24,
  exposure: 0.76,
};
const sunset: Rig = {
  ...day,
  key: {color: '#ffb473', power: 2.8},
  fill: {color: '#8f86e0', power: 0.45},
  rim: {color: '#ff8a5c', power: 3},
  kicker: {color: '#ffc46b', power: 1.8},
  bounce: {color: '#ff9f6b', power: 0.35},
  sky: {color: '#b79ae0', power: 0.45},
  fog: {color: '#ffbf95', near: 10, far: 70, mist: 0.6},
  beams: {color: '#ffc07a', power: 0.6},
  bloom: 0.42,
};
const night: Rig = {
  ...day,
  key: {color: '#a8c2ff', power: 1.35},
  fill: {color: '#5a62b8', power: 0.4},
  rim: {color: '#8fc0ff', power: 2.6},
  kicker: {color: '#ffb765', power: 0.9},
  top: {color: '#a9c4ff', power: 0.5},
  bounce: {color: '#4a5fa8', power: 0.25},
  eye: {color: '#fbeee4', power: 0.75},
  sky: {color: '#4a62b0', power: 0.4},
  fog: {color: '#33508f', near: 9, far: 60, mist: 0.6},
  beams: {color: '#9dbcff', power: 0.22},
  bloom: 0.5,
};

/** Indoors the key comes from the lamp side, the sky is shut out, and the window makes the beam. */
const indoors = (rig: Rig, time: Time): Rig => ({
  ...rig,
  key: time === 'night' ? {color: '#ffc58a', power: 1.5} : {color: '#ffe3b8', power: 1.75},
  fill: {...rig.fill, power: 0.3},
  rim: {color: time === 'night' ? '#7fa6ff' : '#e8f2ff', power: 2.9},
  kicker: {color: '#ffbb78', power: 1.9},
  eye: time === 'night' ? {color: '#ffd9b8', power: 1.05} : rig.eye,
  sky: {...rig.sky, power: 0.3},
  bounce: {color: '#ffb27d', power: 0.25},
  fog: {...rig.fog, near: 40, far: 140, mist: 0},
  beams: {...rig.beams, power: time === 'night' ? 0.25 : 0.6},
  bloom: 0.28,
});

const change = (rig: Rig, by: Partial<Rig>): Rig => ({...rig, ...by});
const times = (lamp: Lamp, power: number, color = lamp.color): Lamp => ({color, power: lamp.power * power});

/** A tone moves the lights themselves, not just the colour of the finished picture. */
const toned: Record<Tone, (r: Rig, inside: boolean) => Rig> = {
  natural: (r) => r,
  golden: (r, inside) => change(r, {
    key: times(r.key, 0.95, '#ffc983'),
    fill: times(r.fill, 1, '#b7a7e8'),
    rim: times(r.rim, 1.35, '#ffb45c'),
    kicker: times(r.kicker, 1.5, '#ffcf7a'),
    fog: {...r.fog, color: '#ffdfb0', mist: r.fog.mist * 1.3},
    beams: {color: '#ffcf85', power: inside ? 0.8 : 0.75},
    bloom: r.bloom + 0.12,
  }),
  bleak: (r) => change(r, {
    key: times(r.key, 0.72, '#dfe3e4'),
    fill: times(r.fill, 1.2, '#a9b4c0'),
    rim: times(r.rim, 0.8, '#eef3f6'),
    kicker: times(r.kicker, 0.35, '#d8dde0'),
    fog: {...r.fog, color: '#c3cbd0', near: r.fog.near * 0.7, far: r.fog.far * 0.75, mist: Math.min(1, r.fog.mist * 1.7)},
    beams: times(r.beams, 0.3, '#dfe6ea'),
    bloom: r.bloom * 0.7,
  }),
  cold: (r) => change(r, {
    key: times(r.key, 0.85, '#e6e4f2'),
    fill: times(r.fill, 1.2, '#6f96ea'),
    rim: times(r.rim, 1.5, '#a9d8ff'),
    kicker: times(r.kicker, 0.9, '#7fb2ff'),
    bounce: times(r.bounce, 1, '#8fb0ea'),
    fog: {...r.fog, color: '#9fbfe6', near: r.fog.near * 0.8, far: r.fog.far * 0.9, mist: Math.min(1, r.fog.mist * 1.5)},
    beams: times(r.beams, 0.8, '#cfe6ff'),
    bloom: r.bloom + 0.08,
  }),
  dread: (r) => change(r, {
    key: times(r.key, 0.72, '#b9c6f4'),
    fill: times(r.fill, 0.8, '#5a4a9c'),
    rim: times(r.rim, 1.7, '#7fb8ff'),
    kicker: times(r.kicker, 1.7, '#ff6a55'),
    top: times(r.top, 1.3, '#9fc2ff'),
    bounce: times(r.bounce, 0.7, '#7a4a80'),
    sky: times(r.sky, 0.7, '#4c5aa0'),
    fog: {...r.fog, color: '#5a5f96', near: r.fog.near * 0.7, far: r.fog.far * 0.8, mist: Math.min(1, r.fog.mist * 1.6)},
    beams: times(r.beams, 0.55, '#9fb8ff'),
    bloom: r.bloom + 0.15,
  }),
};

/** Pure white ground has no room left for light, so snow is laid a little blue. */
export const litGround = (color: string, color2: string, snowy: boolean): [string, string] => (snowy ? [mix(color, '#b9cdea', 0.42), mix(color2, '#a3bbe0', 0.45)] : [color, color2]);

export const rigFor = (place: Place, time: Time, tone: Tone): Rig => {
  const inside = isIndoors(place);
  const base = {day, sunset, night}[time];
  if (place === 'moon') {
    return toned[tone]({...night, key: {color: '#ffffff', power: 3}, rim: {color: '#9fc0ff', power: 2.4}, fog: {color: '#1d1b3a', near: 30, far: 130, mist: 0}, beams: {color: '#ffffff', power: 0}}, false);
  }
  // Strings of warm bulbs light the faces on the rooftop.
  if (place === 'rooftop' && time === 'night') return toned[tone]({...night, beams: {...night.beams, power: 0}, face: {color: '#ffd3a0', power: 1.1}}, false);
  return toned[tone](inside ? indoors(base, time) : base, inside);
};
