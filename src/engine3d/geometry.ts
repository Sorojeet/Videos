import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {noise} from '../core/math';
import type {Shape} from '../core/parts';
import type {Style3D} from '../styles/types';

type Kind = Style3D['geometry'];
const cache = new Map<string, THREE.BufferGeometry>();

/** Pushes every point in or out a little. Points in the same place move together, so nothing tears. */
const rumple = (g: THREE.BufferGeometry, amount: number, frequency: number) => {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const at = (o: number) => (noise(x * frequency + o, y * frequency + o, z * frequency + 50) - 0.5) * 2 * amount;
    p.setXYZ(i, x + at(10), y + at(30), z + at(70));
  }
  g.computeVertexNormals();
  return g;
};

const lathe = (points: [number, number][]) =>
  new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24);

/** A solid triangle, for the end of a pitched roof. */
const gable = (w: number, h: number, d: number) => {
  const outline = new THREE.Shape([new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2), new THREE.Vector2(0, h / 2)]);
  return new THREE.ExtrudeGeometry(outline, {depth: d, bevelEnabled: false}).translate(0, 0, -d / 2);
};

const build = (kind: Kind, shape: Shape, [w, h, d]: number[]): THREE.BufferGeometry => {
  const least = Math.min(w, h, d);
  if (shape === 'smile') return new THREE.TorusGeometry(w / 2, d / 2, 6, 14, Math.PI).rotateZ(Math.PI);

  if (shape === 'gable') return gable(w, h, d);

  if (kind === 'cubes') return new RoundedBoxGeometry(w, h, d, 2, Math.min(0.035, least * 0.2));

  if (kind === 'facets') {
    const g = {
      ball: () => new THREE.IcosahedronGeometry(0.5, 1),
      box: () => new THREE.BoxGeometry(1, 1, 1),
      limb: () => new THREE.CylinderGeometry(0.5, 0.42, 1, 7),
      cone: () => new THREE.ConeGeometry(0.5, 1, 7),
      cylinder: () => new THREE.CylinderGeometry(0.42, 0.5, 1, 7),
    }[shape]();
    g.scale(w, h, d);
    // Irregular facets on big round things; faces and hands stay clean.
    return shape === 'ball' && w > 0.9 ? rumple(g, w * 0.07, 3 / w) : g;
  }

  // Extra segments so that clay has points to rumple.
  const g = {
    ball: () => new THREE.SphereGeometry(0.5, 28, 20).scale(w, h, d),
    box: () => new RoundedBoxGeometry(w, h, d, kind === 'lumpy' ? 5 : 3, least * (kind === 'lumpy' ? 0.32 : 0.16)),
    limb: () => new THREE.CapsuleGeometry(w / 2, Math.max(0.001, h - w), 6, 16, 4).scale(1, 1, d / w),
    cone: () => lathe([[0, -0.5], [0.46, -0.5], [0.5, -0.45], [0.47, -0.38], [0.07, 0.44], [0.035, 0.49], [0, 0.5]]).scale(w, h, d),
    cylinder: () => lathe([[0, -0.5], [0.45, -0.5], [0.5, -0.46], [0.5, 0], [0.5, 0.46], [0.45, 0.5], [0, 0.5]]).scale(w, h, d),
  }[shape]();
  if (kind !== 'lumpy') return g;
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return rumple(mergeVertices(g, 1e-4), Math.min(0.12, least * 0.07), 2.2 / Math.max(least, 0.12));
};

/** `plain` skips the rounded edges, for boxes too far away or too thin to show them. They take hundreds of times longer to draw. */
export const geometryFor = (kind: Kind, shape: Shape, size: [number, number, number], plain = false): THREE.BufferGeometry => {
  if (plain && kind !== 'lumpy' && (shape === 'box' || (kind === 'cubes' && shape !== 'smile' && shape !== 'gable'))) return geometryFor('facets', 'box', size);
  const key = `${kind}|${shape}|${size.map((v) => v.toFixed(3)).join()}`;
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build(kind, shape, size)));
  return g;
};
