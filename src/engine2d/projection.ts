import * as THREE from 'three';
import {type Shot, type Vec3} from '../core/camera';

const NEAR = 0.6;
export type Projected = {x: number; y: number; perMetre: number; depth: number};

export const makeProjection = (shot: Shot, width: number, height: number) => {
  const camera = new THREE.PerspectiveCamera(shot.fov, width / height, 0.1, 200);
  camera.position.set(...shot.position);
  camera.lookAt(...shot.target);
  camera.rotateZ((shot.roll * Math.PI) / 180);
  camera.updateMatrixWorld();
  const toView = camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  const focal = height / 2 / Math.tan((shot.fov * Math.PI) / 360);
  const view = (p: Vec3) => new THREE.Vector3(...p).applyMatrix4(toView);
  const flatten = (v: THREE.Vector3): Projected => {
    const depth = Math.max(NEAR, -v.z);
    return {x: width / 2 + (v.x * focal) / depth, y: height / 2 - (v.y * focal) / depth, perMetre: focal / depth, depth: -v.z};
  };
  return {
    point: (p: Vec3) => flatten(view(p)),
    /** Projects a polygon, cutting off whatever is behind the camera. */
    polygon: (points: Vec3[]) => {
      const vs = points.map(view);
      const out: THREE.Vector3[] = [];
      vs.forEach((a, i) => {
        const b = vs[(i + 1) % vs.length];
        const [inA, inB] = [-a.z >= NEAR, -b.z >= NEAR];
        if (inA) out.push(a);
        if (inA !== inB) out.push(a.clone().lerp(b, (-NEAR - a.z) / (b.z - a.z)));
      });
      return out.map(flatten);
    },
  };
};
