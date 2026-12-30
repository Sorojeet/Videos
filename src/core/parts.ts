import {seeded, shade} from './math';
import type {Prop} from './places';

export type Shape = 'ball' | 'box' | 'limb' | 'cone' | 'cylinder' | 'smile';
/** One primitive. Props are lists of these; every style draws the same list its own way. */
export type PartSpec = {
  shape: Shape;
  size: [number, number, number];
  /** Centre of the part. */
  at: [number, number, number];
  color: string;
  /** Rotation in the plane facing the camera. */
  roll?: number;
  /** Lit from inside: windows, lamps, flames. */
  glow?: boolean;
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
  night: boolean;
  /** Is the bedroom lamp lit? */
  lamp: boolean;
  /** Is there light on the other side of the door? */
  hall: boolean;
  /** How far a knock is pushing the door, -1 to 1. */
  jolt: number;
  visitor: boolean;
};

export const partsOf = (prop: Prop, foliage: Foliage, {night, lamp, hall, jolt, visitor}: Mood): PartSpec[] => {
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
        cubes ? part('box', [3.5, 0.5, 2.9], [0, 2.2, 0], '#c8553d') : part('cone', [4.5, 1.6, 4], [0, 2.75, 0], '#c8553d'),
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
    case 'slab': {
      const [w, h, d] = prop.size ?? [1, 0.1, 1];
      return [part('box', [w, h, d], [0, 0, 0], c)];
    }
  }
};
