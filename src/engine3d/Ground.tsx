import {useMemo} from 'react';
import * as THREE from 'three';
import {mix, noise, saturate} from '../core/math';
import {heightAt, type Look} from '../core/places';
import type {Place} from '../core/schema';
import type {Style3D} from '../styles/types';
import {geometryFor} from './geometry';
import {groundSpeckle, materialFor} from './materials';

const TILE = 1.5;
/** Tile tops sit on steps, so props standing on them need the same rounding. */
export const groundHeight = (style: Style3D, place: Place, x: number, z: number) => {
  if (style.ground !== 'tiles') return heightAt(place, x, z);
  const snap = (v: number) => Math.round(v / TILE) * TILE;
  return Math.round(heightAt(place, snap(x), snap(z)) / 0.4) * 0.4;
};

const Tiles: React.FC<{style: Style3D; place: Place; look: Look}> = ({style, place, look}) => {
  const meshes = useMemo(() => {
    const cols = 78;
    const rows = 52;
    const spots = Array.from({length: cols * rows}, (_, k) => {
      const [i, j] = [Math.floor(k / rows), k % rows];
      return {i, j, x: (i - cols / 2) * TILE, z: (10 - j) * TILE};
    });
    const at = new THREE.Matrix4();
    const color = new THREE.Color();
    // Rounded edges only show near the stage.
    const near = ({x, z}: {x: number; z: number}) => Math.abs(x) < 9 && z > -10;
    return [true, false].map((close) => {
      const mine = spots.filter((s) => near(s) === close);
      const m = new THREE.InstancedMesh(geometryFor('cubes', 'box', [TILE, 3, TILE], !close), materialFor(style, '#ffffff'), mine.length);
      mine.forEach(({i, j, x, z}, k) => {
        at.setPosition(x, groundHeight(style, place, x, z) - 1.5, z);
        m.setMatrixAt(k, at);
        const check = (i + j) % 2 ? 0.75 : 0.25;
        m.setColorAt(k, color.set(saturate(mix(look.ground, look.ground2, check), style.saturation)));
      });
      m.receiveShadow = true;
      m.frustumCulled = false;
      return m;
    });
  }, [style, place, look.ground, look.ground2]);
  return meshes.map((mesh, i) => <primitive key={i} object={mesh} />);
};

const Sheet: React.FC<{style: Style3D; place: Place; look: Look}> = ({style, place, look}) => {
  const geometry = useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.PlaneGeometry(130, 86, 86, 58).rotateX(-Math.PI / 2).translate(0, 0, -25);
    const facets = style.ground === 'facets';
    if (facets) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [x, z] = [p.getX(i), p.getZ(i)];
        p.setX(i, x + (noise(x, z, 1) - 0.5) * 1.1);
        p.setZ(i, z + (noise(x, z, 5) - 0.5) * 1.1);
      }
    }
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(place, p.getX(i), p.getZ(i)));
    if (facets) g = g.toNonIndexed();
    const q = g.getAttribute('position');
    const colors = new Float32Array(q.count * 3);
    const c = new THREE.Color();
    const step = facets ? 3 : 1;
    for (let i = 0; i < q.count; i += step) {
      const amount = groundSpeckle(q.getX(i), q.getZ(i));
      c.set(mix(look.ground, look.ground2, facets ? amount : amount * 0.7));
      for (let k = 0; k < step; k++) c.toArray(colors, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [style, place, look.ground, look.ground2]);
  return <mesh geometry={geometry} material={materialFor(style, '#ffffff', {vertexColors: true})} receiveShadow />;
};

export const Ground: React.FC<{style: Style3D; place: Place; look: Look}> = (props) =>
  props.style.ground === 'tiles' ? <Tiles {...props} /> : <Sheet {...props} />;
