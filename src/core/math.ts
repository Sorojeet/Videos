import {random} from 'remotion';

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = (t: number) => smooth(0, 1, t);

const parse = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb: number[]) =>
  '#' + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

export const mix = (a: string, b: string, t: number) => {
  const [x, y] = [parse(a), parse(b)];
  return toHex(x.map((v, i) => lerp(v, y[i], t)));
};
/** Negative darkens, positive lightens. */
export const shade = (c: string, amount: number) => mix(c, amount < 0 ? '#000000' : '#ffffff', Math.abs(amount));
export const saturate = (c: string, amount: number) => {
  const rgb = parse(c);
  const grey = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
  return toHex(rgb.map((v) => lerp(grey, v, amount)));
};

/** A seeded random source: the same seed always gives the same numbers, on every frame. */
export const seeded = (seed: string) => {
  let n = 0;
  return (lo = 0, hi = 1) => lerp(lo, hi, random(`${seed}-${n++}`));
};

const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Smooth value noise, from 0 to 1. */
export const noise = (x: number, y: number, z = 0) => {
  const [xi, yi, zi] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - xi), ease(y - yi), ease(z - zi)];
  const plane = (k: number) =>
    lerp(
      lerp(hash(xi, yi, k), hash(xi + 1, yi, k), u),
      lerp(hash(xi, yi + 1, k), hash(xi + 1, yi + 1, k), u),
      v,
    );
  return lerp(plane(zi), plane(zi + 1), w);
};
