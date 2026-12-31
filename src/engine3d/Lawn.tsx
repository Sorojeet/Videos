import {useMemo} from 'react';
import * as THREE from 'three';
import {mix, saturate, seeded} from '../core/math';
import {heightAt, type Look} from '../core/places';
import type {Place} from '../core/schema';
import type {Style3D} from '../styles/types';

const BLADES = 7000;

/** Short grass around the stage, drawn in one go. */
export const Lawn: React.FC<{style: Style3D; place: Place; look: Look}> = ({style, place, look}) => {
  const mesh = useMemo(() => {
    const blade = new THREE.ConeGeometry(0.028, 0.17, 3).translate(0, 0.07, 0);
    const m = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({roughness: 0.8}), BLADES);
    const r = seeded(`lawn-${place}`);
    const at = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < BLADES; i++) {
      // Thicker near the middle, where the camera gets close.
      const reach = r() ** 0.7 * 13;
      const a = r(0, Math.PI * 2);
      const [x, z] = [Math.cos(a) * reach, Math.sin(a) * reach + 0.5];
      at.position.set(x, heightAt(place, x, z), z);
      at.rotation.set(r(-0.35, 0.35), r(0, 3), r(-0.35, 0.35));
      at.scale.setScalar(r(0.7, 1.35));
      at.updateMatrix();
      m.setMatrixAt(i, at.matrix);
      m.setColorAt(i, color.set(saturate(mix(mix(look.ground, look.ground2, r()), '#d9f07a', r(0, 0.22)), style.saturation)));
    }
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }, [style, place, look.ground, look.ground2]);
  return <primitive object={mesh} />;
};
