import {clamp, mix, noise, seeded, smooth} from './math';
import type {Actor, Cast, Place, Scene, SceneProp, Time, Weather} from './schema';

export type PropType =
  | 'tree' | 'pine' | 'palm' | 'rock' | 'bush' | 'flower' | 'house' | 'building'
  | 'lamp' | 'cloud' | 'mountain' | 'snowman' | 'umbrella' | 'crater' | 'rocket' | 'slab'
  | 'wall' | 'window' | 'door' | 'headboard' | 'nightstand' | 'wardrobe' | 'picture' | 'plant'
  | 'cottage' | 'clocktower' | 'glasswall' | 'snowglobe' | 'table' | 'chair' | 'radio' | 'tv' | 'box' | 'button' | 'car' | 'mailbox' | 'sign' | 'food' | 'pendant' | 'eyewindow'
  | 'tomb' | 'minaret' | 'watertank' | 'stringlights';

export type Prop = {
  type: PropType;
  x: number;
  z: number;
  scale: number;
  turn: number;
  color: string;
  seed: string;
  /** Height above the ground, for clouds. */
  y?: number;
  /** Slabs only: width, height and depth in metres. */
  size?: [number, number, number];
  /** Slabs only: stands in front of whoever is behind its near edge, like a duvet. */
  near?: boolean;
  /** Doors only: this one swings open when the scene says so. */
  opens?: boolean;
  /** Hangs upside down from its `y`. */
  flip?: boolean;
  /** Draw fewer parts, for things a long way off. */
  simple?: boolean;
};

export type Look = {
  skyTop: string;
  skyLow: string;
  ground: string;
  ground2: string;
  sun: string;
  light: string;
  ambient: number;
  key: number;
  stars: boolean;
  /** 2D styles have no lights, so they tint colours by this much instead. */
  tint: string;
  tintAmount: number;
};

const skies: Record<Time, Omit<Look, 'ground' | 'ground2'>> = {
  day: {skyTop: '#3fa7f0', skyLow: '#cdeefc', sun: '#fff3b8', light: '#fff4dc', ambient: 1.5, key: 2.6, stars: false, tint: '#ffffff', tintAmount: 0},
  sunset: {skyTop: '#5a4a9c', skyLow: '#ffb27a', sun: '#ffe08a', light: '#ffc79a', ambient: 1.25, key: 2.7, stars: false, tint: '#ff8a5c', tintAmount: 0.18},
  night: {skyTop: '#0b1238', skyLow: '#33508f', sun: '#f3f0dc', light: '#a9c2ff', ambient: 0.95, key: 1.5, stars: true, tint: '#1a2a66', tintAmount: 0.42},
};

const grounds: Record<Place, [string, string]> = {
  meadow: ['#74c044', '#5aa63a'],
  city: ['#a9b0b8', '#969ea8'],
  beach: ['#f2d79a', '#e6c582'],
  snow: ['#f1f6fc', '#d8e5f3'],
  moon: ['#a7a5b5', '#8d8a9f'],
  bedroom: ['#7d5a48', '#7d5a48'],
  village: ['#6fbf45', '#5cab3c'],
  kitchen: ['#c08a5a', '#c08a5a'],
  rooftop: ['#b98368', '#a8735b'],
};

export const isIndoors = (place: Place) => place === 'bedroom' || place === 'kitchen';

export const lookOf = (place: Place, time: Time, weather: Weather = 'clear'): Look => {
  const [ground, ground2] = (weather === 'snowy' || weather === 'snowing') && !isIndoors(place) && place !== 'moon' ? grounds.snow : grounds[place];
  const sky = skies[time];
  if (place === 'moon') {
    return {...sky, ground, ground2, skyTop: '#05060f', skyLow: '#1d1b3a', stars: true, sun: '#fff8dd', light: '#ffffff', ambient: 0.9, key: 2.6, tintAmount: 0.05, tint: '#1d1b3a'};
  }
  return {...sky, ground, ground2};
};

/** The bedroom's layout, which the lighting needs too. An actor in bed sits at x -1.55, z -2.5. */
export const BACK_WALL = -3.2;
export const BED_X = -1.55;
export const DOOR_X = 1.75;
export const LAMP: [number, number, number] = [-0.3, 1.02, -2.75];
export const WINDOW: [number, number, number] = [0.35, 2, BACK_WALL];

/** How far the street is below the rooftop, and where the roof ends. */
const STREET = -9;
const ROOF = {x: 9, back: -5.3};

/** Ground height. Flat where actors perform, rolling further back. */
export const heightAt = (place: Place, x: number, z: number) => {
  // The sand dips under the sea.
  if (place === 'beach') return -0.6 * smooth(8.5, 14, -z);
  if (place === 'rooftop') return Math.abs(x) < ROOF.x && z > ROOF.back ? 0 : STREET;
  const size = {meadow: 3.4, city: 0, snow: 4, moon: 2.2, bedroom: 0, village: 1.6, kitchen: 0, rooftop: 0}[place];
  const away = clamp(smooth(3.5, 15, -z) + smooth(8, 20, Math.abs(x)) * 0.35);
  return size === 0 ? 0 : away * size * noise(x * 0.09 + 40, z * 0.09 + 40);
};

const leaves = ['#4caf3f', '#6cc24a', '#3b9a4a', '#8bcf4a'];
const petals = ['#ff6fa3', '#ffd23f', '#ffffff', '#b57bff'];
const paints = ['#ef6f5e', '#f7b84b', '#5fb7c9', '#8f7fd6', '#7cc27a'];

export const propsFor = (place: Place, seed: string): Prop[] => {
  const r = seeded(`${place}-${seed}`);
  const pick = (list: string[]) => list[Math.floor(r(0, list.length - 0.001))];
  const out: Prop[] = [];
  const add = (type: PropType, x: number, z: number, scale: number, color: string, extra: Partial<Prop> = {}) =>
    out.push({type, x, z, scale, color, turn: r(0, Math.PI * 2), seed: `${seed}-${out.length}`, ...extra});
  /** Spreads props over a band of ground, one per slot, so they never bunch up. */
  const row = (n: number, width: number, z: [number, number], put: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i++) put(((i + r(0.15, 0.85)) / n - 0.5) * width, r(...z), i);
  };
  const clouds = (n: number) =>
    row(n, 80, [-52, -36], (x, z) => add('cloud', x, z, r(1.6, 3), '#ffffff', {y: r(11, 18), turn: 0}));

  if (place === 'meadow') {
    row(6, 110, [-62, -54], (x, z) => add('mountain', x, z, r(6, 10), '#7f9bb8'));
    row(16, 64, [-30, -18], (x, z) => add('tree', x, z, r(1.2, 1.8), pick(leaves)));
    row(8, 34, [-14, -7], (x, z) => add(r() > 0.35 ? 'tree' : 'pine', x, z, r(0.9, 1.3), pick(leaves)));
    row(9, 26, [-7, -2.6], (x, z) => add('bush', x, z, r(0.6, 1), pick(leaves)));
    row(5, 24, [-6, -2.5], (x, z) => add('rock', x, z, r(0.4, 0.9), '#9aa3ad'));
    row(26, 22, [-6, 2.6], (x, z) => Math.abs(z) > 0.9 && add('flower', x, z, r(0.8, 1.2), pick(petals)));
    add('house', 9, -15, 1.25, '#f3e3c3', {turn: -0.35});
    clouds(6);
  }
  if (place === 'city') {
    add('slab', 0, 1, 1, '#50565f', {turn: 0, size: [90, 0.04, 5.2]});
    for (let i = -14; i <= 14; i++) add('slab', i * 3, 1, 1, '#f4d35e', {turn: 0, size: [1.4, 0.07, 0.14]});
    add('slab', 0, -2.1, 1, '#d5d9de', {turn: 0, size: [90, 0.16, 0.5]});
    row(15, 72, [-24, -20], (x, z) => add('building', x, z, r(1.5, 2.4), pick(['#7d8fb3', '#6c7fa3', '#8b9cc0']), {turn: 0}));
    row(9, 44, [-10.5, -9], (x, z) => add('building', x, z, r(0.9, 1.35), pick(paints), {turn: 0}));
    for (let i = -4; i <= 4; i++) {
      add('lamp', i * 5 + 1.5, -3.2, 1, '#3b4252', {turn: 0});
      add('tree', i * 5 - 1, -4.6, 0.75, pick(leaves));
    }
    clouds(4);
  }
  if (place === 'beach') {
    add('slab', 0, -48, 1, '#2fb3cf', {turn: 0, size: [190, 0.1, 78]});
    add('slab', 0, -8.7, 1, '#eafcff', {turn: 0, size: [190, 0.14, 0.7]});
    row(6, 34, [-6.8, -4], (x, z) => add('palm', x, z, r(0.9, 1.3), '#4fae4a'));
    row(4, 22, [-4.5, -2.8], (x, z) => add('umbrella', x, z, 1, pick(['#ff5d5d', '#ffc93f', '#4fb0ff']), {turn: 0}));
    row(6, 24, [-5, -2], (x, z) => add('rock', x, z, r(0.25, 0.6), '#b59f86'));
    row(3, 90, [-70, -62], (x, z) => add('mountain', x, z, r(5, 8), '#6fae8c'));
    clouds(6);
  }
  if (place === 'snow') {
    row(7, 110, [-60, -50], (x, z) => add('mountain', x, z, r(7, 12), '#8fa9cc'));
    row(18, 66, [-30, -17], (x, z) => add('pine', x, z, r(1.3, 2), pick(['#3f7f6a', '#4f927a'])));
    row(8, 32, [-13, -6], (x, z) => add('pine', x, z, r(0.9, 1.3), pick(['#3f7f6a', '#4f927a'])));
    add('snowman', 3.6, -3.2, 1, '#ffffff', {turn: -0.3});
    add('house', -9, -14, 1.2, '#b5744a', {turn: 0.4});
    row(5, 24, [-6, -3], (x, z) => add('rock', x, z, r(0.4, 0.8), '#b7c3d3'));
  }
  if (place === 'moon') {
    row(8, 100, [-55, -42], (x, z) => add('mountain', x, z, r(5, 9), '#77738f'));
    row(14, 40, [-20, -4], (x, z) => add('crater', x, z, r(0.7, 2), '#8d8a9f'));
    row(9, 26, [-9, -2.5], (x, z) => add('rock', x, z, r(0.4, 1.1), '#8a879b'));
    add('rocket', -4.4, -5, 1.3, '#f4f4f8', {turn: 0.4});
  }
  if (place === 'bedroom') {
    const still = {turn: 0};
    add('wall', 0, BACK_WALL, 1, '#6f7f9c', still);
    for (let i = -9; i <= 9; i++) add('slab', i * 0.62, 1.4, 1, '#5f4235', {...still, size: [0.025, 0.012, 9.2]});
    add('slab', 0.7, -0.6, 1, '#8c3f4c', {...still, size: [2.5, 0.03, 1.9]});
    add('slab', 0.7, -0.6, 1, '#a65560', {...still, size: [2.2, 0.036, 1.6]});
    add('window', 0.35, BACK_WALL + 0.06, 1, '#d8d3cc', still);
    add('door', DOOR_X, BACK_WALL + 0.06, 1, '#8a5f45', still);
    add('picture', -1.75, BACK_WALL + 0.06, 1, '#c98a5a', still);
    add('wardrobe', -3.9, BACK_WALL + 0.45, 1, '#6d4b3a', still);
    add('plant', 3.35, BACK_WALL + 0.5, 1, '#4f8a5b', still);
    add('nightstand', LAMP[0], LAMP[2], 1, '#7a5240', still);
    add('headboard', BED_X, BACK_WALL + 0.2, 1, '#5d3f33', still);
    add('slab', BED_X, -1.95, 1, '#d9d4dc', {...still, size: [1.75, 0.9, 2.1]});
    add('slab', BED_X, -1.52, 1, '#4c6a9c', {...still, near: true, size: [1.84, 1.08, 1.3]});
    add('slab', BED_X, -2.12, 1, '#c9d3e6', {...still, near: true, size: [1.86, 1.14, 0.26]});
  }
  if (place === 'village') {
    // Two rows of cottages face each other across a green, with more behind them as far as you can see.
    const pastel = ['#f4d9c6', '#cfe3ee', '#f6e7b4', '#d9e8cf', '#efd0d6', '#e4dcf0'];
    for (let i = 0; i < 12; i++) {
      for (const side of [-1, 1]) {
        const z = 9 - i * 5.4;
        add('cottage', side * (5.1 + r(-0.3, 0.3)), z, 1, pick(pastel), {turn: -side * r(0.95, 1.2), simple: z < -20 || z > 6});
        add('cottage', side * (11.4 + r(-0.6, 0.6)), z - 2.4, 1.05, pick(pastel), {turn: -side * r(0.2, 0.9), simple: true});
        if (z < 2) add('cottage', side * (18 + r(-1, 1)), z - 1, 1.1, pick(pastel), {turn: r(-0.6, 0.6), simple: true});
        if (i % 2 === 0) add('lamp', side * 2.8, z - 2.6, 1, '#4a5160', {turn: 0});
      }
    }
    add('clocktower', 0, -27, 1.5, '#e9dcc4', {turn: 0});
    row(8, 60, [-60, -54], (x, z) => add('mountain', x, z, r(5, 8), '#8fa6bd', {turn: 0}));
  }
  if (place === 'kitchen') {
    const still = {turn: 0};
    add('wall', 0, BACK_WALL, 1, '#e8d59a', still);
    for (let i = -9; i <= 9; i++) add('slab', i * 0.62, 1.4, 1, '#a06f45', {...still, size: [0.025, 0.012, 9.2]});
    add('window', -1.7, BACK_WALL + 0.06, 1, '#f6f2e8', still);
    add('door', 1.75, BACK_WALL + 0.06, 1, '#7f9fae', still);
    add('picture', 0.15, BACK_WALL + 0.06, 1, '#c98a5a', still);
    add('pendant', 0, -1, 1, '#d9534a', still);
    add('table', 0, -0.9, 1, '#a9683c', still);
    add('food', 0, -0.8, 1, '#c97b2f', {...still, y: 0.8});
    add('chair', -1.75, -1, 1, '#8a5534', {turn: Math.PI / 2});
    add('chair', 1.75, -1, 1, '#8a5534', {turn: -Math.PI / 2});
    add('plant', 3.2, BACK_WALL + 0.5, 1, '#4f8a5b', still);
  }
  if (place === 'rooftop') {
    // A flat roof in Delhi, with the old city spread out below it.
    for (const [x, z, w, d] of [[0, -4.9, 18, 0.3], [-8.6, 1, 0.3, 12], [8.6, 1, 0.3, 12]]) {
      add('slab', x, z, 1, '#d8b79a', {turn: 0, size: [w, 1.9, d]});
      add('slab', x, z, 1, '#efd9c2', {turn: 0, size: [w + 0.16, 0.14, d + 0.16], y: 0.98});
    }
    add('watertank', -6.6, -3.6, 1, '#2b2f3a', {turn: 0});
    add('stringlights', 0, -4.7, 1, '#ffcf7a', {turn: 0});
    for (const x of [-4.4, -3.5, 4.6, 5.6]) add('plant', x, -4.2, 0.8, pick(leaves), {turn: 0});
    out.push(...skyline(seed));
  }
  return out;
};

/** The old city round the rooftop: flat-roofed houses, a tomb with its dome, and minarets. */
const skyline = (seed: string): Prop[] => {
  const r = seeded(`skyline-${seed}`);
  const walls = ['#c9825e', '#d9a679', '#b56a55', '#e0bd94', '#9f7f8e', '#7f86a8'];
  const out: Prop[] = [];
  const add = (type: PropType, x: number, z: number, scale: number, color: string) => out.push({type, x, z, y: STREET, scale, turn: 0, color, seed: `${seed}-skyline-${out.length}`});
  const rows: [number, number, number, [number, number]][] = [[9, 62, -17, [1.1, 1.7]], [13, 96, -28, [1.3, 2.1]], [14, 130, -41, [1.6, 2.5]]];
  rows.forEach(([n, width, z, size], row) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + r(0.3, 0.7)) / n - 0.5) * width;
      const color = walls[Math.floor(r(0, walls.length - 0.001))];
      const [deep, scale] = [r(-1.5, 1.5), r(...size)];
      // Room for the tomb, straight ahead on the left.
      if (row > 0 && Math.abs(x + 9) < 8) continue;
      add('building', x, z + deep, scale, color);
    }
  });
  add('tomb', -9, -34, 1.5, '#c4705a');
  add('minaret', 9.5, -24, 1.35, '#c98468');
  add('minaret', 27, -36, 1.5, '#d9a679');
  return out;
};

/** The city that hangs in the sky while the worlds touch: another one like it, upside down. */
export const hangingCity = (seed: string): Prop[] =>
  skyline(`${seed}-other`).map((p) => ({...p, x: -p.x * 0.8, z: p.z * 0.9 - 4, y: 27 + ((Math.abs(p.x) * 7) % 5), flip: true, seed: `${p.seed}-hanging`}));

const usual: Partial<Record<PropType, string>> = {
  tree: '#4caf3f', pine: '#3f7f6a', palm: '#4fae4a', rock: '#9aa3ad', bush: '#5fb84a', flower: '#ff6fa3', house: '#f3e3c3', cottage: '#f2ede2', building: '#7d8fb3', lamp: '#4a5160', mountain: '#7f9bb8',
  snowman: '#ffffff', umbrella: '#ff5d5d', rocket: '#f4f4f8', clocktower: '#e9dcc4', glasswall: '#cfeaf7', snowglobe: '#8a5534', table: '#a9683c', chair: '#8a5534', radio: '#b5533c', tv: '#6b4a3a', box: '#c99a62',
  button: '#e5342e', car: '#4f9e94', mailbox: '#d8453b', sign: '#e8c98c', food: '#c97b2f', eyewindow: '#d9a27c', door: '#7f9fae', plant: '#4f8a5b', tomb: '#c4705a', minaret: '#c98468', watertank: '#2b2f3a', stringlights: '#ffcf7a',
};

/** The props a scene adds, as the places describe theirs. */
export const placed = (list: SceneProp[], place: Place, seed: string): Prop[] =>
  list.map((p, i) => ({
    type: p.type,
    x: p.at[0],
    z: p.at[1],
    scale: p.scale,
    turn: (p.turn * Math.PI) / 180,
    color: p.color ?? usual[p.type] ?? '#ffffff',
    seed: `${seed}-extra-${i}`,
    ...(p.type === 'door' ? {opens: true} : {}),
    ...(p.up ? {y: heightAt(place, p.at[0], p.at[1]) + p.up} : {}),
  }));

export const tinted = (color: string, look: Look) => mix(color, look.tint, look.tintAmount);

const MATTRESS = 0.45;
/** Puts anyone who sits or lies down on the nearest bed or chair, so nobody ever sits on air. */
export const settled = <S extends Scene>(scene: S, cast: Cast[]): S => {
  const low = scene.actors.some((a) => (a.action === 'sit' || a.action === 'lie') && a.seat === undefined);
  if (!low) return scene;
  const chairs = [
    ...(scene.place === 'kitchen' ? [{x: -1.75, z: -1, turn: Math.PI / 2}, {x: 1.75, z: -1, turn: -Math.PI / 2}] : []),
    ...scene.props.filter((p) => p.type === 'chair').map((p) => ({x: p.at[0], z: p.at[1], turn: (p.turn * Math.PI) / 180})),
  ];
  return {...scene, actors: scene.actors.map((a): Actor => {
    if ((a.action !== 'sit' && a.action !== 'lie') || a.seat !== undefined) return a;
    const [x, z] = a.to ?? a.from;
    const tall = cast.find((c) => c.id === a.who)?.height ?? 1;
    // Hips have some thickness of their own, so the pose is lifted a little less than the seat is high.
    const on = (seat: number) => Math.max(0, seat / tall - 0.06);
    const chair = chairs.map((c) => ({...c, far: Math.hypot(c.x - x, c.z - z)})).sort((p, q) => p.far - q.far)[0];
    if (a.action === 'sit' && chair && chair.far < 1.6) return {...a, from: a.to ? a.from : [chair.x, chair.z], ...(a.to ? {to: [chair.x, chair.z] as [number, number]} : {}), seat: on(0.52), turn: a.turn ?? (chair.turn * 180) / Math.PI};
    if (scene.place === 'bedroom') {
      const inBed = Math.abs(x - BED_X) < 0.5 && z < -1.9 && z > -2.8;
      return {...a, to: undefined, from: inBed && a.action === 'sit' ? [x, z] : [BED_X, a.action === 'lie' ? -2.3 : -2.35], seat: on(MATTRESS)};
    }
    return {...a, seat: 0.02};
  })};
};

/** The covers bulge over the legs of whoever is in bed. */
export const covers = (scene: Scene, cast: Cast[], legWidth: number): Prop[] =>
  scene.place !== 'bedroom' ? [] : scene.actors.flatMap((a, i) => {
    const z = a.from[1];
    if ((a.action !== 'sit' && a.action !== 'lie') || Math.abs(a.from[0] - BED_X) > 0.5 || z > -1.9) return [];
    const tall = cast.find((c) => c.id === a.who)?.height ?? 1;
    const top = MATTRESS + 0.1 + legWidth * 0.95 * tall;
    const [back, front] = [z + 0.2, -0.95];
    return [{type: 'slab', x: a.from[0], z: (back + front) / 2, scale: 1, turn: 0, color: '#4c6a9c', seed: `covers-${i}`, near: true, size: [Math.max(0.9, legWidth * 2.6 * tall), top * 2, front - back]}];
  });
