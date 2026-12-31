import * as THREE from 'three';
import {noise, saturate} from '../core/math';
import type {Style3D} from '../styles/types';

const cache = new Map<string, THREE.Material>();
const cached = <T extends THREE.Material>(key: string, make: () => T) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
};

let ramp: THREE.DataTexture | undefined;
const celRamp = () => {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([95, 175, 255, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
};

/** Surface settings for a style. `vertexColors` is for the ground, which carries its own colours. */
export const materialFor = (style: Style3D, color: string, opts: {glow?: boolean; vertexColors?: boolean; clear?: number} = {}) =>
  cached(`${style.name}|${color}|${opts.glow}|${opts.vertexColors}|${opts.clear}`, () => {
    const c = saturate(color, style.saturation);
    if (opts.glow) return new THREE.MeshBasicMaterial({color: c, fog: false, toneMapped: false, ...(opts.clear === undefined ? {} : {transparent: true, opacity: opts.clear})});
    if (opts.clear !== undefined) return new THREE.MeshStandardMaterial({color: c, transparent: true, opacity: opts.clear, roughness: 0.1, depthWrite: false});
    const base = {color: c, vertexColors: opts.vertexColors ?? false};
    switch (style.material) {
      case 'flat':
        return new THREE.MeshStandardMaterial({...base, flatShading: true, roughness: 0.9});
      case 'plastic':
        return new THREE.MeshStandardMaterial({...base, roughness: 0.42, metalness: 0.02, envMapIntensity: 0.4});
      case 'cel':
        return new THREE.MeshToonMaterial({...base, gradientMap: celRamp()});
      case 'clay': {
        const m = new THREE.MeshPhysicalMaterial({...base, roughness: 0.72, sheen: 0.4, sheenRoughness: 0.6});
        // Fingerprint-sized dents, worked out in the shader so no texture mapping is needed.
        m.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vClay;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClay = position;');
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
varying vec3 vClay;
float clayHash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float clayNoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(clayHash(i),clayHash(i+vec3(1,0,0)),f.x),mix(clayHash(i+vec3(0,1,0)),clayHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(clayHash(i+vec3(0,0,1)),clayHash(i+vec3(1,0,1)),f.x),mix(clayHash(i+vec3(0,1,1)),clayHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 q = vClay*9.; float n = clayNoise(q);
  vec3 g = vec3(clayNoise(q+vec3(.2,0,0))-n, clayNoise(q+vec3(0,.2,0))-n, clayNoise(q+vec3(0,0,.2))-n);
  normal = normalize(normal - g*.55); }`);
        };
        return m;
      }
    }
  });

/** The classic cartoon ink line: a slightly swollen copy of the shape, seen from the inside. */
export const outlineFor = (color: string, width: number) =>
  cached(`outline|${color}|${width}`, () => {
    const m = new THREE.MeshBasicMaterial({color, side: THREE.BackSide});
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`,
      );
    };
    m.customProgramCacheKey = () => `outline${width}`;
    return m;
  });

export const groundSpeckle = (x: number, z: number) => noise(x * 0.55, z * 0.55, 9);
