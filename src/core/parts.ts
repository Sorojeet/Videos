import {seeded, shade} from './math';
import type {Prop} from './places';

export type Shape = 'ball' | 'box' | 'limb' | 'cone' | 'cylinder' | 'smile' | 'gable';
/** One primitive. Props are lists of these; every style draws the same list its own way. */
export type PartSpec = {
  shape: Shape;
  size: [number, number, number];
  /** Centre of the part. */
  at: [number, number, number];
  color: string;
  /** Rotation in the plane facing the camera. */
  roll?: number;
  /** Rotation like a door on its hinge, in radians. */
  swing?: number;
  /** Lit from inside: windows, lamps, flames. */
  glow?: boolean;
  /** Glass: how much of the colour you see, 0 to 1. */
  clear?: number;
};

/** cubes: everything is built from boxes. round: soft foliage. */
export type Foliage = 'cubes' | 'round';

const part = (
  shape: Shape,
  size: PartSpec['size'],
  at: PartSpec['at'],
  color: string,
  extra: Partial<PartSpec> = {},
): PartSpec => ({shape, size, at, color, ...extra});

/** What changes the scenery from moment to moment. */
export type Mood = {
  /** How far a door is open, 0 to 1. */
  open?: number;
  night: boolean;
  /** Is the bedroom lamp lit? */
  lamp: boolean;
  /** Is there light on the other side of the door? */
  hall: boolean;
  /** How far a knock is pushing the door, -1 to 1. */
  jolt: number;
  visitor: boolean;
  /** Snow lies on the roofs. */
  snow: boolean;
  /** The Earth is a giant's eye in this scene, so an eye at the window is the Earth. */
  earth?: boolean;
  /** Minutes past twelve on the clocks, if the story sets them. */
  clock?: number;
  /** Seconds, for parts that move. */
  t: number;
};

/** Which of the seven bars light up for each digit: top, upper left, upper right, middle, lower left, lower right, bottom. */
const bars = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];

/** A digital clock's figures, centred on a point. */
const digits = (minutes: number, x: number, y: number, z: number): PartSpec[] => {
  const whole = Math.floor(minutes + 1e-6);
  const text = `${Math.floor(whole / 60) || 12}:${String(whole % 60).padStart(2, '0')}`;
  const [w, h, thick, ink] = [0.036, 0.09, 0.011, '#3a2418'];
  const widths = [...text].map((c) => (c === ':' ? 0.03 : w + 0.024));
  let left = x - widths.reduce((a, b) => a + b, 0) / 2;
  return [...text].flatMap((c, i) => {
    const mid = left + widths[i] / 2;
    left += widths[i];
    if (c === ':') return [-1, 1].map((k) => part('box', [thick, thick, 0.012], [mid, y + k * h * 0.22, z], ink));
    const at: [number, number, boolean][] = [[0, h / 2, true], [-w / 2, h / 4, false], [w / 2, h / 4, false], [0, 0, true], [-w / 2, -h / 4, false], [w / 2, -h / 4, false], [0, -h / 2, true]];
    return at.flatMap(([dx, dy, flat], k) => (bars[Number(c)][k] === '1' ? [part('box', flat ? [w + thick, thick, 0.012] : [thick, h / 2, 0.012], [mid + dx, y + dy, z], ink)] : []));
  });
};

export const partsOf = (prop: Prop, foliage: Foliage, {night, lamp, hall, jolt, visitor, snow, clock, earth, t, open = 0}: Mood): PartSpec[] => {
  const r = seeded(prop.seed);
  const c = prop.color;
  const cubes = foliage === 'cubes';
  const wood = '#8a5a3b';
  const windowOn = {glow: night};
  const pane = night ? '#ffd873' : '#bfe6f7';

  switch (prop.type) {
    case 'tree': {
      const trunk = part('cylinder', [0.34, 1.6, 0.34], [0, 0.8, 0], wood);
      if (cubes) {
        return [trunk, part('box', [1.9, 1.1, 1.9], [0, 2, 0], c), part('box', [1.2, 0.8, 1.2], [0.1, 2.9, 0], shade(c, 0.12))];
      }
      return [
        trunk,
        part('ball', [1.7, 1.5, 1.6], [0, 2.3, 0], c),
        part('ball', [1.1, 1, 1.1], [-0.65, 1.95, 0.25], shade(c, -0.1)),
        part('ball', [1.2, 1.1, 1.1], [0.6, 2.05, 0.2], shade(c, 0.08)),
        part('ball', [1, 0.9, 1], [0.1, 3, 0], shade(c, 0.14)),
      ];
    }
    case 'pine': {
      const shape = cubes ? 'box' : 'cone';
      const tiers = [0, 1, 2].map((i) =>
        part(shape, [1.9 - i * 0.5, cubes ? 0.62 : 1.25, 1.9 - i * 0.5], [0, 1.25 + i * 0.72, 0], shade(c, i * 0.08)),
      );
      const top = part(shape, [0.62, cubes ? 0.3 : 0.55, 0.62], [0, cubes ? 3.15 : 3.27, 0], '#f4f9ff');
      return [part('cylinder', [0.3, 0.9, 0.3], [0, 0.45, 0], wood), ...tiers, top];
    }
    case 'palm': {
      const lean = r(-0.12, 0.12);
      const trunk = [0, 1, 2, 3].map((i) =>
        part('cylinder', [0.3 - i * 0.03, 0.85, 0.3 - i * 0.03], [lean * i * i * 0.8, 0.4 + i * 0.76, 0], i % 2 ? '#b98a5a' : '#a87a4c', {roll: -lean * i * 1.2}),
      );
      const x = lean * 9 * 0.95;
      const fronds = [-1, -0.55, 0.55, 1].map((k) =>
        part(cubes ? 'box' : 'ball', [1.7, 0.2, 0.5], [x + k * 0.75, 3.15 - Math.abs(k) * 0.28, k % 1 ? 0.25 : 0], shade(c, Math.abs(k) < 1 ? 0.1 : 0), {roll: -k * 0.6}),
      );
      return [...trunk, ...fronds, part('ball', [0.26, 0.26, 0.26], [x + 0.15, 2.9, 0.2], '#7a4f2f')];
    }
    case 'rock':
      return [
        part('ball', [1.2, 0.85, 1], [0, 0.28, 0], c),
        part('ball', [0.7, 0.5, 0.6], [0.55, 0.16, 0.2], shade(c, -0.12)),
      ];
    case 'bush':
      return [
        part('ball', [1.1, 0.9, 0.9], [0, 0.35, 0], c),
        part('ball', [0.8, 0.65, 0.7], [0.55, 0.25, 0.1], shade(c, 0.1)),
        part('ball', [0.7, 0.55, 0.7], [-0.55, 0.22, 0.1], shade(c, -0.1)),
      ];
    case 'flower':
      return [
        part('cylinder', [0.04, 0.32, 0.04], [0, 0.16, 0], '#3f8f3a'),
        part('ball', [0.2, 0.17, 0.2], [0, 0.36, 0], c),
        part('ball', [0.09, 0.09, 0.09], [0, 0.4, 0.07], '#ffce3a'),
      ];
    case 'house':
      return [
        part('box', [3, 2, 2.4], [0, 1, 0], c),
        cubes ? part('box', [3.5, 0.5, 2.9], [0, 2.2, 0], '#c8553d') : part('cone', [4.5, 1.6, 4], [0, 2.75, 0], snow ? '#f3f8ff' : '#c8553d'),
        ...(cubes ? [part('box', [2.4, 0.5, 2], [0, 2.7, 0], '#d4664d')] : []),
        part('box', [0.36, 0.9, 0.36], [0.95, 2.9, -0.2], '#a5674f'),
        part('box', [0.62, 1.2, 0.12], [0, 0.6, 1.2], '#7a4a32'),
        part('box', [0.62, 0.62, 0.1], [-0.95, 1.1, 1.2], pane, windowOn),
        part('box', [0.62, 0.62, 0.1], [0.95, 1.1, 1.2], pane, windowOn),
      ];
    case 'building': {
      const floors = 3 + Math.floor(r(0, 3.99));
      const h = floors * 1.05 + 0.5;
      const windows: PartSpec[] = [];
      for (let f = 0; f < floors; f++) {
        for (const x of [-0.9, 0, 0.9]) {
          const on = night && r() > 0.3;
          windows.push(part('box', [0.5, 0.6, 0.08], [x, 0.95 + f * 1.05, 1.3], on ? '#ffd873' : night ? '#3c4a72' : '#d5eefa', {glow: on}));
        }
      }
      return [
        part('box', [3, h, 2.6], [0, h / 2, 0], c),
        part('box', [3.25, 0.22, 2.85], [0, h, 0], shade(c, -0.2)),
        part('box', [0.7, 0.55, 0.7], [0.7, h + 0.35, 0], shade(c, -0.3)),
        ...windows,
      ];
    }
    case 'tomb': {
      // A sandstone hall with arches, four little pavilions on its roof and one great white dome.
      const pale = '#efe3d2';
      const dark = night ? '#3a2436' : '#7a4238';
      const dome = (x: number, y: number, w: number): PartSpec[] => [
        ...(cubes
          ? [[1, 0.3, 0.15], [1.08, 0.3, 0.42], [0.86, 0.22, 0.66], [0.54, 0.16, 0.84], [0.2, 0.12, 0.97]].map(([k, h, up]) => part('box', [w * k, w * h, w * k], [x, y + w * up, 0], pale))
          : [part('cylinder', [w, w * 0.3, w], [x, y + w * 0.1, 0], pale), part('ball', [w * 1.1, w * 1.1, w * 1.1], [x, y + w * 0.5, 0], pale)]),
        part('cylinder', [w * 0.06, w * 0.34, w * 0.06], [x, y + w * 1.14, 0], '#e8b64a'),
      ];
      return [
        part('box', [9.4, 0.7, 5], [0, 0.35, 0], shade(c, -0.18)),
        part('box', [8, 4, 4], [0, 2.7, 0], c),
        part('box', [2.8, 4.9, 4.3], [0, 3.1, 0], shade(c, 0.06)),
        part('box', [8.2, 0.2, 4.2], [0, 4.7, 0], pale),
        ...[-2.85, 2.85].flatMap((x) => [part('box', [1.2, 2.2, 0.1], [x, 2.1, 2.02], dark), part('gable', [1.2, 0.6, 0.1], [x, 3.5, 2.02], dark)]),
        part('box', [1.6, 2.6, 0.1], [0, 2.1, 2.17], night ? '#ffc46b' : dark, windowOn),
        part('gable', [1.6, 0.8, 0.1], [0, 3.8, 2.17], night ? '#ffc46b' : dark, windowOn),
        ...dome(0, 5.5, 3.1),
        ...dome(-3.1, 4.8, 0.95),
        ...dome(3.1, 4.8, 0.95),
      ];
    }
    case 'minaret':
      // Five storeys, each narrower than the one below, with a balcony between them.
      return [0, 1, 2, 3, 4].flatMap((k) => {
        const [w, h, y] = [2 - k * 0.34, 2.9 - k * 0.3, k * 2.9 - k * (k - 1) * 0.15];
        return [
          part('cylinder', [w, h, w], [0, y + h / 2, 0], k > 2 ? '#ead9c4' : shade(c, k * 0.04)),
          part('cylinder', [w * 1.22, 0.24, w * 1.22], [0, y + h, 0], shade(c, -0.15)),
          part('box', [0.24, 0.5, 0.08], [0, y + h * 0.55, w / 2], night ? '#ffc46b' : '#5a3a34', windowOn),
        ];
      }).concat(part('ball', [0.5, 0.7, 0.5], [0, 11.9, 0], '#efe3d2'));
    case 'watertank':
      return [
        ...[-0.6, 0.6].flatMap((x) => [-0.5, 0.5].map((z) => part('box', [0.14, 1.1, 0.14], [x, 0.55, z], '#8b6f62'))),
        part('box', [1.6, 0.12, 1.4], [0, 1.12, 0], '#8b6f62'),
        part('cylinder', [1.35, 1.15, 1.3], [0, 1.76, 0], c),
        part('cylinder', [1.4, 0.08, 1.34], [0, 1.6, 0], shade(c, 0.12)),
        part('cylinder', [1.4, 0.08, 1.34], [0, 1.95, 0], shade(c, 0.12)),
        part('cylinder', [0.6, 0.16, 0.6], [0, 2.4, 0], shade(c, 0.12)),
      ];
    case 'stringlights':
      // Bulbs on a wire that sags between three posts.
      return [
        ...[-7.5, 0, 7.5].map((x) => part('box', [0.09, 2.9, 0.09], [x, 1.45, 0], '#5b4a48')),
        ...[-7.5, 0].flatMap((from) => Array.from({length: 9}, (_, i) => {
          const u = (i + 0.5) / 9;
          const y = 2.8 - Math.sin(u * Math.PI) * 0.55;
          return [
            part('box', [0.86, 0.02, 0.02], [from + u * 7.5, y + 0.1, 0], '#3a3038', {roll: -Math.cos(u * Math.PI) * 0.23}),
            part('ball', [0.15, 0.17, 0.15], [from + u * 7.5, y, 0], night ? c : '#f6ead2', windowOn),
          ];
        }).flat()),
      ];
    case 'lamp':
      return [
        part('cylinder', [0.12, 3, 0.12], [0, 1.5, 0], c),
        part('box', [0.36, 0.1, 0.36], [0, 3.36, 0], c),
        part('ball', [0.36, 0.36, 0.36], [0, 3.12, 0], night ? '#ffe39a' : '#fff6da', windowOn),
      ];
    case 'cloud':
      return [
        part('ball', [2.4, 1.1, 1.2], [0, 0, 0], c),
        part('ball', [1.5, 1.2, 1.1], [-0.55, 0.4, 0], c),
        part('ball', [1.3, 0.85, 1], [0.7, 0.25, 0.1], c),
        part('ball', [1.2, 0.6, 0.9], [-1.25, -0.08, 0.1], c),
      ];
    case 'mountain':
      return cubes
        ? [0, 1, 2, 3].map((i) =>
            part('box', [2.4 - i * 0.55, 0.42, 2 - i * 0.45], [i * 0.06, 0.2 + i * 0.4, 0], i === 3 ? '#f4f8ff' : shade(c, i * 0.08)),
          )
        : [part('cone', [2.4, 1.7, 2.2], [0, 0.75, 0], c), part('cone', [0.79, 0.56, 0.73], [0, 1.325, 0.012], '#f4f8ff')];
    case 'snowman':
      return [
        part('ball', [1.1, 1, 1.1], [0, 0.45, 0], c),
        part('ball', [0.8, 0.75, 0.8], [0, 1.15, 0], c),
        part('ball', [0.58, 0.55, 0.58], [0, 1.68, 0], c),
        part('box', [0.78, 0.16, 0.7], [0, 1.4, 0], '#e2483d'),
        part('ball', [0.08, 0.08, 0.08], [-0.1, 1.75, 0.27], '#22242c'),
        part('ball', [0.08, 0.08, 0.08], [0.1, 1.75, 0.27], '#22242c'),
        part('ball', [0.12, 0.1, 0.4], [0, 1.66, 0.4], '#f58a32'),
        part('cylinder', [0.7, 0.06, 0.7], [0, 1.95, 0], '#2b2f3a'),
        part('cylinder', [0.44, 0.4, 0.44], [0, 2.15, 0], '#2b2f3a'),
      ];
    case 'umbrella':
      return [
        part('cylinder', [0.08, 2.2, 0.08], [0, 1.1, 0], '#f4f1e8'),
        cubes ? part('box', [2.1, 0.24, 2.1], [0, 2.2, 0], c) : part('cone', [2.3, 0.75, 2.3], [0, 2.35, 0], c),
        ...(cubes ? [part('box', [1.2, 0.2, 1.2], [0, 2.42, 0], '#ffffff')] : []),
        part('box', [1.8, 0.05, 0.8], [0.5, 0.05, 0.7], '#ffffff'),
        part('box', [0.5, 0.06, 0.82], [0.5, 0.055, 0.7], c),
      ];
    case 'crater':
      return [
        part('cylinder', [2.2, 0.16, 2.2], [0, 0.06, 0], shade(c, 0.12)),
        part('cylinder', [1.7, 0.18, 1.7], [0, 0.065, 0], shade(c, -0.22)),
      ];
    case 'rocket':
      return [
        part('cylinder', [1, 2.4, 1], [0, 1.9, 0], c),
        cubes ? part('box', [0.7, 0.6, 0.7], [0, 3.4, 0], '#ef4f4f') : part('cone', [1.02, 1, 1.02], [0, 3.55, 0], '#ef4f4f'),
        part('ball', [0.5, 0.5, 0.2], [0, 2.3, 0.45], '#59c6ee', {glow: true}),
        part('box', [0.16, 0.9, 0.6], [-0.6, 0.75, 0], '#ef4f4f', {roll: -0.35}),
        part('box', [0.16, 0.9, 0.6], [0.6, 0.75, 0], '#ef4f4f', {roll: 0.35}),
        part('cylinder', [0.7, 0.4, 0.7], [0, 0.55, 0], '#4a4d5c'),
      ];
    case 'wall':
      return [
        part('box', [16, 9, 0.1], [0, 4.5, -0.05], c),
        ...Array.from({length: 25}, (_, i) => part('box', [0.05, 9, 0.02], [(i - 12) * 0.62, 4.5, 0], shade(c, -0.1))),
        part('box', [16, 0.18, 0.06], [0, 0.09, 0.02], shade(c, 0.25)),
      ];
    case 'window': {
      const sky = night ? '#4e6fb5' : '#bfe6f7';
      const cloth = '#5a4a72';
      return [
        part('box', [1.02, 1.42, 0.06], [0, 2, 0], c),
        part('box', [0.88, 1.28, 0.06], [0, 2, 0.02], sky, windowOn),
        part('ball', [0.26, 0.26, 0.02], [0.16, 2.34, 0.06], night ? '#f3f0dc' : '#fff3b8', {glow: true}),
        part('box', [0.05, 1.28, 0.05], [0, 2, 0.06], c),
        part('box', [0.88, 0.05, 0.05], [0, 2, 0.06], c),
        part('box', [0.3, 1.85, 0.1], [-0.6, 1.92, 0.08], cloth),
        part('box', [0.3, 1.85, 0.1], [0.6, 1.92, 0.08], cloth),
        part('box', [0.1, 1.85, 0.1], [-0.55, 1.92, 0.1], shade(cloth, 0.12)),
        part('box', [0.1, 1.85, 0.1], [0.55, 1.92, 0.1], shade(cloth, 0.12)),
        part('cylinder', [1.7, 0.06, 0.06], [0, 2.86, 0.1], '#3d3036'),
      ];
    }
    case 'door': {
      const x = jolt * 0.022;
      const light = hall ? '#ffc773' : '#0b0d14';
      const trim = shade(c, 0.22);
      const inset = shade(c, -0.16);
      if (prop.opens && open > 0) {
        // Everything on the door turns together about the hinge, on the right.
        const a = open * 1.9;
        const leaf = (size: PartSpec['size'], [px, py, pz]: PartSpec['at'], color: string) => {
          const [d, z] = [px - 0.495, pz];
          return part('box', size, [0.495 + d * Math.cos(a) + z * Math.sin(a), py, 0.03 - d * Math.sin(a) + z * Math.cos(a)], color, {swing: a});
        };
        return [
          part('box', [0.14, 2.46, 0.1], [-0.56, 1.23, 0], trim),
          part('box', [0.14, 2.46, 0.1], [0.56, 1.23, 0], trim),
          part('box', [1.26, 0.16, 0.1], [0, 2.38, 0], trim),
          part('box', [1, 2.31, 0.04], [0, 1.155, -0.03], '#fff0c2', {glow: true}),
          leaf([0.99, 2.2, 0.06], [0, 1.185, 0], c),
          ...[-0.23, 0.23].flatMap((k) => [1.75, 0.68].flatMap((y) => [leaf([0.34, 0.8, 0.08], [k, y, 0], inset)])),
          leaf([0.2, 0.045, 0.16], [-0.36, 1.16, 0], '#e0c078'),
        ];
      }
      return [
        part('box', [1.26, 2.46, 0.05], [0, 1.23, 0], trim),
        // The gap round the door, which shows whether the hall is lit.
        part('box', [1.03, 2.31, 0.05], [0, 1.155, 0.01], light, {glow: hall}),
        ...(visitor && hall ? [-0.17, 0.17].map((k) => part('box', [0.2, 0.09, 0.05], [k, 0.045, 0.015], '#120b0a')) : []),
        part('box', [0.99, 2.2, 0.06], [x, 1.185, 0.03], c, {roll: jolt * 0.004}),
        ...[-0.23, 0.23].flatMap((k) => [
          part('box', [0.34, 0.8, 0.03], [k + x, 1.75, 0.055], inset),
          part('box', [0.34, 0.8, 0.03], [k + x, 0.68, 0.055], inset),
          part('box', [0.27, 0.72, 0.02], [k + x, 1.75, 0.066], shade(c, 0.04)),
          part('box', [0.27, 0.72, 0.02], [k + x, 0.68, 0.066], shade(c, 0.04)),
        ]),
        part('box', [0.08, 0.24, 0.03], [-0.42 + x, 1.13, 0.07], '#b9974f'),
        part('box', [0.2, 0.045, 0.05], [-0.36 + x, 1.16, 0.11], '#e0c078', {roll: -Math.abs(jolt) * 0.25}),
      ];
    }
    case 'headboard':
      return [
        part('box', [1.95, 1.35, 0.12], [0, 0.675, 0], c),
        part('box', [1.75, 0.5, 0.05], [0, 1.02, 0.06], shade(c, 0.1)),
        part('box', [0.82, 0.42, 0.26], [-0.42, 0.72, 0.22], '#e6e2ea'),
        part('box', [0.82, 0.42, 0.26], [0.42, 0.72, 0.22], '#dcd7e2'),
      ];
    case 'nightstand':
      return [
        part('box', [0.52, 0.62, 0.42], [0, 0.31, 0], c),
        part('box', [0.42, 0.22, 0.03], [0, 0.42, 0.21], shade(c, 0.12)),
        part('ball', [0.05, 0.05, 0.05], [0, 0.42, 0.24], '#d9b46a'),
        part('cylinder', [0.18, 0.05, 0.18], [0, 0.645, 0], '#3d3036'),
        part('cylinder', [0.05, 0.3, 0.05], [0, 0.78, 0], '#3d3036'),
        cubes ? part('box', [0.36, 0.3, 0.36], [0, 1.02, 0], lamp ? '#ffd99a' : '#8f8478', {glow: lamp}) : part('cone', [0.46, 0.5, 0.46], [0, 1.1, 0], lamp ? '#ffd99a' : '#8f8478', {glow: lamp}),
      ];
    case 'wardrobe':
      return [
        part('box', [1.5, 2.5, 0.7], [0, 1.25, 0], c),
        ...[-0.36, 0.36].map((k) => part('box', [0.66, 2.2, 0.04], [k, 1.27, 0.35], shade(c, 0.08))),
        ...[-0.07, 0.07].map((k) => part('box', [0.03, 0.26, 0.04], [k, 1.25, 0.39], '#d9b46a')),
      ];
    case 'picture':
      return [
        part('box', [0.74, 0.56, 0.05], [0, 2.15, 0], '#3d3036'),
        part('box', [0.64, 0.46, 0.05], [0, 2.15, 0.01], c),
        part('ball', [0.18, 0.18, 0.02], [0.12, 2.22, 0.04], '#f2d79a'),
        part('box', [0.64, 0.14, 0.02], [0, 1.99, 0.035], '#5a4a72'),
      ];
    case 'plant':
      return [
        ...[-0.5, 0, 0.5].map((k) => part('ball', [0.22, 0.95, 0.2], [k * 0.45, 0.95 - Math.abs(k) * 0.2, 0], shade(c, k * 0.2), {roll: -k * 0.9})),
        part('cylinder', [0.42, 0.46, 0.42], [0, 0.23, 0], '#b5744a'),
      ];
    case 'cottage': {
      const roof = snow ? '#f3f8ff' : '#8b8f9c';
      const trim = '#ffffff';
      const front = 1.25;
      const slopes = [-1, 1].map((k) => part('box', [2.1, 0.16, 3], [k * 0.83, 2.78, 0], roof, {roll: -k * 0.72}));
      const body = [part('box', [3, 2.2, 2.5], [0, 1.1, 0], c), part('gable', [3, 1.3, 2.48], [0, 2.85, 0], c), ...slopes];
      const windowAt = (x: number, y: number, s = 1) => [
        part('box', [0.74 * s, 0.9 * s, 0.08], [x, y, front], trim),
        part('box', [0.58 * s, 0.74 * s, 0.08], [x, y, front + 0.02], night ? '#ffd873' : '#46586b', windowOn),
        part('box', [0.05, 0.74 * s, 0.05], [x, y, front + 0.06], trim),
        part('box', [0.58 * s, 0.05, 0.05], [x, y, front + 0.06], trim),
      ];
      if (prop.simple) {
        return [...body, part('box', [0.6, 1.3, 0.08], [0, 0.65, front], '#7f9fae'), ...[-0.95, 0.95].map((x) => part('box', [0.6, 0.75, 0.08], [x, 1.25, front], night ? '#ffd873' : '#46586b', windowOn))];
      }
      return [
        ...body,
        ...Array.from({length: 8}, (_, i) => part('box', [3.03, 0.025, 2.53], [0, 0.35 + i * 0.25, 0], shade(c, -0.14))),
        part('box', [0.42, 0.9, 0.42], [0.8, 3.35, -0.5], '#b98d7a'),
        part('box', [0.5, 0.1, 0.5], [0.8, 3.82, -0.5], snow ? '#ffffff' : '#94705f'),
        part('box', [1.2, 0.16, 0.6], [0, 0.08, front + 0.3], '#c9ccd2'),
        part('box', [0.86, 1.62, 0.08], [0, 0.95, front], trim),
        part('box', [0.68, 1.5, 0.08], [0, 0.9, front + 0.02], '#7f9fae'),
        ...[0.55, 1.2].map((y) => part('box', [0.46, 0.46, 0.04], [0, y, front + 0.06], '#6f8f9e')),
        part('ball', [0.08, 0.08, 0.08], [0.25, 0.88, front + 0.09], '#e0c078'),
        ...windowAt(-0.98, 1.25),
        ...windowAt(0.98, 1.25),
        ...windowAt(0, 2.72, 0.75),
      ];
    }
    case 'clocktower': {
      // Four o'clock, unless the story says otherwise.
      const now = clock ?? 240;
      const hand = (turn: number, length: number, width: number, z: number, k: 1 | -1) =>
        part('box', [width, length, 0.05], [k * Math.sin(turn) * length * 0.44, 6.1 + Math.cos(turn) * length * 0.44, z + k * 0.11], '#2b2b33', {roll: -k * turn});
      const face = (z: number, k: 1 | -1) => [
        part('ball', [1.5, 1.5, 0.12], [0, 6.1, z], '#7a5240'),
        part('ball', [1.3, 1.3, 0.12], [0, 6.1, z + k * 0.03], '#fffaf0', windowOn),
        hand((now / 60) * 2 * Math.PI, 0.5, 0.08, z, k),
        hand((now / 720) * 2 * Math.PI, 0.38, 0.1, z, k),
        ...Array.from({length: 12}, (_, i) => part('box', [0.05, 0.1, 0.04], [Math.sin((i * Math.PI) / 6) * 0.54, 6.1 + Math.cos((i * Math.PI) / 6) * 0.54, z + k * 0.09], '#2b2b33', {roll: (-i * Math.PI) / 6})),
      ];
      return [
        part('box', [2, 7.4, 2], [0, 3.7, 0], c),
        part('box', [2.3, 0.2, 2.3], [0, 4.9, 0], shade(c, -0.18)),
        part('box', [2.3, 0.22, 2.3], [0, 7.4, 0], shade(c, -0.18)),
        cubes ? part('box', [1.8, 1.2, 1.8], [0, 8, 0], '#a3483d') : part('cone', [3, 2.3, 3], [0, 8.6, 0], snow ? '#f3f8ff' : '#a3483d'),
        part('box', [0.9, 1.7, 0.1], [0, 0.85, 1], '#6d4b3a'),
        ...face(1.02, 1),
      ];
    }
    case 'eyewindow': {
      // A window with a giant's eye pressed up to the glass. It covers a room's own window.
      const frame = '#d8d3cc';
      const cloth = '#5a4a72';
      const shut = t % 2.6 > 1.5 && t % 2.6 < 1.68;
      const look = Math.sin(t * 1.1) * 0.05;
      return [
        part('box', [1.02, 1.42, 0.04], [0, 2, 0.06], frame),
        part('box', [0.9, 1.3, 0.04], [0, 2, 0.075], c),
        ...(shut
          ? [part('box', [0.78, 0.05, 0.03], [0, 1.92, 0.11], shade(c, -0.55))]
          : [
              part('ball', [0.86, 0.76, 0.05], [0, 1.96, 0.085], shade(c, -0.5)),
              part('ball', [0.8, 0.7, 0.05], [0, 1.96, 0.1], '#ffffff'),
              part('ball', [0.46, 0.46, 0.05], [look, 1.94, 0.115], earth ? '#2f7fdc' : '#6b4a35'),
              ...(earth ? [[-0.14, 0.1, 0.13, 0.1, '#4fae5a'], [0.15, -0.03, 0.09, 0.15, '#4fae5a'], [-0.1, -0.13, 0.12, 0.06, '#4fae5a'], [0.07, 0.16, 0.14, 0.04, '#ffffff'], [-0.17, -0.03, 0.07, 0.04, '#ffffff'], [0.1, -0.17, 0.12, 0.035, '#ffffff']].map(([x, y, w, h, tint]) => part('box', [w as number, h as number, 0.02], [look + (x as number), 1.94 + (y as number), 0.145], tint as string)) : []),
              part('ball', [0.26, 0.26, 0.05], [look, 1.94, 0.13], '#15100f'),
              part('ball', [0.09, 0.09, 0.04], [look + 0.09, 2.04, 0.145], '#ffffff', {glow: true}),
            ]),
        ...(earth
          ? [-2, -1, 0, 1, 2].map((k) => part('box', [0.045, shut ? 0.16 : 0.2, 0.03], [k * 0.16, shut ? 1.83 : 2.4 - Math.abs(k) * 0.03, 0.15], '#1a1018', {roll: k * (shut ? 0.16 : -0.2)}))
          : [part('box', [0.84, 0.13, 0.04], [0, 2.5, 0.1], shade(c, -0.7), {roll: -0.12})]),
        part('box', [0.05, 1.3, 0.03], [0, 2, 0.175], frame),
        part('box', [0.9, 0.05, 0.03], [0, 2, 0.175], frame),
        ...[-1, 1].flatMap((k) => [part('box', [0.24, 1.85, 0.1], [k * 0.62, 1.92, 0.16], cloth), part('box', [0.1, 1.85, 0.1], [k * 0.56, 1.92, 0.18], shade(cloth, 0.12))]),
      ];
    }
    case 'glasswall':
      return [
        part('box', [9, 9, 0.06], [0, 4.5, 0], c, {clear: 0.3}),
        ...[[-0.75, 1.5, 1.7], [-0.5, 1.3, 1], [0.9, 2, 1.5], [-1.9, 3.4, 2.6], [2.4, 3.6, 3]].map(([x, y, h]) => part('box', [0.09, h, 0.02], [x, y, 0.05], '#ffffff', {roll: -0.6, clear: 0.6})),
      ];
    case 'snowglobe': {
      const minis: [number, number, string][] = [[-0.42, 0.05, '#f4d9c6'], [0.4, 0.12, '#cfe3ee'], [-0.16, -0.36, '#f6e7b4'], [0.34, -0.42, '#efd0d6'], [-0.52, -0.42, '#d9e8cf']];
      return [
        part('cylinder', [1.5, 0.3, 1.5], [0, 0.15, 0], c),
        part('cylinder', [1.3, 0.14, 1.3], [0, 0.36, 0], shade(c, 0.18)),
        part('ball', [1.5, 0.3, 1.5], [0, 0.6, 0], '#f3f8ff'),
        ...minis.flatMap(([x, z, tint]) => [
          part('box', [0.24, 0.2, 0.2], [x, 0.82, z], tint),
          cubes ? part('box', [0.28, 0.08, 0.24], [x, 0.96, z], '#ffffff') : part('gable', [0.32, 0.16, 0.24], [x, 1, z], '#ffffff'),
          part('box', [0.05, 0.1, 0.02], [x, 0.77, z + 0.105], '#7f9fae'),
        ]),
        part('box', [0.13, 0.5, 0.13], [0.06, 0.97, -0.1], '#e9dcc4'),
        part('cone', [0.2, 0.2, 0.2], [0.06, 1.3, -0.1], '#a3483d'),
        part('ball', [0.1, 0.1, 0.03], [0.06, 1.12, -0.03], '#fffaf0'),
        ...Array.from({length: 46}, (_, i) => {
          const a = r(0, 6.28) + t * r(0.2, 0.7);
          const y = 1 - (((r() + t * r(0.05, 0.12)) % 1) * 2 - 0.4) / 2;
          const reach = Math.sqrt(Math.max(0, 0.62 - (y - 0.5) ** 2 * 1.6)) * r(0.2, 1);
          return part('ball', [0.035, 0.035, 0.035], [Math.cos(a) * reach, 0.75 + y * 0.95, Math.sin(a) * reach], '#ffffff', {glow: true});
        }),
        part('ball', [1.9, 1.9, 1.9], [0, 1.15, 0], '#d5effb', {clear: 0.2}),
        part('ball', [0.16, 0.5, 0.05], [-0.5, 1.55, 0.6], '#ffffff', {roll: -0.6, clear: 0.75}),
      ];
    }
    case 'table':
      return [
        part('box', [2.7, 0.1, 1.25], [0, 0.75, 0], c),
        part('box', [1.5, 0.03, 1.28], [0, 0.8, 0], '#f7efe0'),
        ...[-0.45, 0, 0.45].map((x) => part('box', [0.2, 0.034, 1.29], [x, 0.8, 0], '#d9534a')),
        ...[-1.2, 1.2].flatMap((x) => [-0.5, 0.5].map((z) => part('box', [0.12, 0.72, 0.12], [x, 0.36, z], shade(c, -0.15)))),
      ];
    case 'chair':
      return [
        part('box', [0.62, 0.08, 0.6], [0, 0.48, 0], c),
        part('box', [0.62, 0.8, 0.08], [0, 0.92, -0.28], shade(c, 0.08)),
        ...[-0.26, 0.26].flatMap((x) => [-0.25, 0.25].map((z) => part('box', [0.07, 0.46, 0.07], [x, 0.23, z], shade(c, -0.15)))),
      ];
    case 'food':
      return [
        part('cylinder', [0.85, 0.05, 0.6], [0, 0.03, 0], '#ffffff'),
        part('ball', [0.6, 0.4, 0.44], [0, 0.23, 0], c),
        part('limb', [0.15, 0.3, 0.15], [0.3, 0.25, 0.1], shade(c, 0.08), {roll: -0.9}),
        part('limb', [0.15, 0.3, 0.15], [-0.3, 0.25, 0.1], shade(c, 0.08), {roll: 0.9}),
        ...[-0.95, 0.95].flatMap((x) => [part('cylinder', [0.46, 0.04, 0.46], [x, 0.02, 0.15], '#ffffff'), part('ball', [0.2, 0.12, 0.2], [x, 0.08, 0.15], '#5fae4a'), part('cylinder', [0.14, 0.24, 0.14], [x * 0.68, 0.13, -0.25], '#bfe0ee')]),
      ];
    case 'pendant':
      return [
        part('cylinder', [0.03, 2, 0.03], [0, 4, 0], '#3d3036'),
        cubes ? part('box', [0.8, 0.3, 0.8], [0, 2.9, 0], c) : part('cone', [1, 0.42, 1], [0, 2.95, 0], c),
        part('ball', [0.26, 0.2, 0.26], [0, 2.74, 0], '#fff0c0', {glow: true}),
      ];
    case 'radio':
      return [
        part('box', [0.9, 0.55, 0.32], [0, 0.3, 0], c),
        part('ball', [0.36, 0.36, 0.06], [-0.2, 0.3, 0.16], '#2e2a2c'),
        part('ball', [0.24, 0.24, 0.06], [-0.2, 0.3, 0.18], '#5a5356'),
        part('box', [0.3, 0.16, 0.04], [0.22, 0.4, 0.16], '#ffe6a8', {glow: true}),
        ...(clock === undefined ? [] : digits(clock, 0.22, 0.4, 0.187)),
        ...[0.12, 0.32].map((x) => part('ball', [0.1, 0.1, 0.07], [x, 0.18, 0.17], '#f0e2c6')),
        part('cylinder', [0.03, 0.7, 0.03], [0.36, 0.88, -0.05], '#9aa3ad', {roll: -0.3}),
      ];
    case 'tv': {
      const on = 0.5 + 0.5 * Math.sin(Math.floor(t * 9) * 2.4);
      return [
        part('box', [1.3, 1, 0.6], [0, 0.72, 0], c),
        part('box', [0.92, 0.74, 0.06], [-0.12, 0.74, 0.3], '#1e2430'),
        part('box', [0.82, 0.64, 0.06], [-0.12, 0.74, 0.32], shade('#8fb8d8', on * 0.35), {glow: true}),
        ...[0.92, 0.66].map((y) => part('ball', [0.12, 0.12, 0.08], [0.5, y, 0.31], '#e0c078')),
        ...[-0.4, 0.4].map((x) => part('box', [0.1, 0.24, 0.1], [x, 0.11, 0], shade(c, -0.25))),
        ...[-1, 1].map((k) => part('cylinder', [0.03, 0.6, 0.03], [k * 0.18, 1.48, 0], '#9aa3ad', {roll: -k * 0.5})),
      ];
    }
    case 'box':
      return [
        part('box', [0.9, 0.7, 0.9], [0, 0.35, 0], c),
        part('box', [0.18, 0.72, 0.92], [0, 0.355, 0], shade(c, 0.25)),
        part('box', [0.96, 0.08, 0.96], [0, 0.72, 0], shade(c, -0.12)),
      ];
    case 'button':
      return [
        part('box', [0.8, 0.9, 0.7], [0, 0.45, 0], '#5c6370'),
        part('box', [0.66, 0.08, 0.56], [0, 0.93, 0], '#f2c53d'),
        part('cylinder', [0.44, 0.08, 0.44], [0, 1, 0], '#2b2f38'),
        part('cylinder', [0.34, 0.18, 0.34], [0, 1.08, 0], c, {glow: true}),
      ];
    case 'car':
      return [
        part('box', [3.2, 0.7, 1.5], [0, 0.72, 0], c),
        part('box', [1.7, 0.7, 1.36], [-0.15, 1.35, 0], shade(c, 0.12)),
        ...[-0.58, 0.3].map((x) => part('box', [0.72, 0.48, 1.4], [x, 1.35, 0], night ? '#33415e' : '#bfe0ee')),
        ...[-1, 1].flatMap((x) => [part('ball', [0.68, 0.68, 0.34], [x, 0.36, 0.66], '#2a2c33'), part('ball', [0.32, 0.32, 0.36], [x, 0.36, 0.68], '#cfd4da'), part('ball', [0.68, 0.68, 0.34], [x, 0.36, -0.66], '#2a2c33')]),
        ...[-0.45, 0.45].map((z) => part('ball', [0.12, 0.24, 0.24], [1.6, 0.8, z], '#fff3c4', {glow: true})),
        part('box', [0.12, 0.16, 1.5], [1.62, 0.48, 0], '#cfd4da'),
      ];
    case 'mailbox':
      return [
        part('box', [0.12, 1, 0.12], [0, 0.5, 0], wood),
        part('box', [0.44, 0.4, 0.66], [0, 1.15, 0], c),
        part('box', [0.36, 0.3, 0.04], [0, 1.14, 0.33], shade(c, 0.2)),
        part('box', [0.05, 0.3, 0.05], [0.25, 1.35, 0.1], '#ffd23f'),
      ];
    case 'sign':
      return [
        part('box', [0.12, 1.7, 0.12], [0, 0.85, 0], wood),
        part('box', [1.5, 0.75, 0.1], [0, 1.55, 0.06], c),
        ...[1.7, 1.55, 1.4].map((y, i) => part('box', [1.1 - i * 0.2, 0.06, 0.03], [0, y, 0.12], '#5a4030')),
      ];
    case 'slab': {
      const [w, h, d] = prop.size ?? [1, 0.1, 1];
      return [part('box', [w, h, d], [0, 0, 0], c)];
    }
  }
};
