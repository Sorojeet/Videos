import {useMemo} from 'react';
import * as THREE from 'three';
import type {Shot} from '../core/camera';
import type {Rig} from '../core/lighting';
import {heightAt, isIndoors, WINDOW} from '../core/places';
import type {Place} from '../core/schema';

const paint = (size: [number, number], draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas to draw light on');
  draw(g, ...size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};
const once = <T,>(make: () => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};
/** A soft round spot that fades to nothing. */
export const softSpot = once(() => paint([128, 128], (g, w) => {
  const fade = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  for (const [at, a] of [[0, 1], [0.2, 0.62], [0.45, 0.24], [0.7, 0.07], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, w, w);
}));
/** A bank of mist: thick in the middle, gone at every edge. */
const bank = once(() => paint([256, 64], (g, w, h) => {
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const across = Math.sin((x / (w - 1)) * Math.PI) ** 0.8 * (0.75 + 0.25 * Math.sin(x * 0.11) * Math.sin(x * 0.047 + 1));
      const up = Math.sin((y / (h - 1)) * Math.PI) ** 1.6;
      image.data.set([255, 255, 255, 255 * across * up], (y * w + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
}));
/** A beam: strongest where it enters, softer at its sides. */
const beam = once(() => paint([64, 128], (g, w, h) => {
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) image.data.set([255, 255, 255, 255 * Math.sin((x / (w - 1)) * Math.PI) ** 0.7 * (1 - y / (h - 1)) ** 1.2], (y * w + x) * 4);
  }
  g.putImageData(image, 0, 0);
}));

/** What shiny plastic reflects: a sky, a floor and two big soft boxes in the colours of the key and the rim. */
const surroundings = (rig: Rig) => {
  const [w, h] = [64, 32];
  const data = new Float32Array(w * h * 4);
  const [sky, floor, key, rim, out] = [rig.sky.color, rig.bounce.color, rig.key.color, rig.rim.color, '#000000'].map((c) => new THREE.Color(c));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const up = y / (h - 1);
      out.copy(floor).multiplyScalar(0.45).lerp(sky, THREE.MathUtils.smoothstep(up, 0.4, 0.6));
      const box = (cx: number, cy: number) => Math.exp(-((((x / w - cx) / 0.07) ** 2 + ((up - cy) / 0.13) ** 2) ** 2));
      const [a, b] = [box(0.87, 0.74) * 4, box(0.35, 0.7) * 3];
      data.set([out.r + key.r * a + rim.r * b, out.g + key.g * a + rim.g * b, out.b + key.b * a + rim.b * b, 1], (y * w + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

const Directional: React.FC<{lamp: Rig['key']; from: [number, number, number]; at: [number, number]; turn: number; shadow?: boolean}> = ({lamp, from: [x, y, z], at: [tx, tz], turn, shadow}) => (
  <directionalLight
    // Turns with the camera's angle, so every shot is lit from the same sides, and moves with it to keep the shadows sharp.
    position={[tx + x * Math.cos(turn) + z * Math.sin(turn), y, tz - x * Math.sin(turn) + z * Math.cos(turn)]}
    intensity={lamp.power}
    color={lamp.color}
    castShadow={shadow}
    shadow-mapSize={[2048, 2048]}
    shadow-camera-left={-15}
    shadow-camera-right={15}
    shadow-camera-top={15}
    shadow-camera-bottom={-15}
    shadow-camera-far={60}
    shadow-bias={-0.0004}
    shadow-normalBias={0.03}
    shadow-radius={3.2}
    ref={(light: THREE.DirectionalLight | null) => {
      if (!light) return;
      light.target.position.set(tx, 0.8, tz);
      light.target.updateMatrixWorld();
    }}
  />
);

/** The whole lighting crew: key, fill, rim, kicker, top, bounce and eye light, with fog, mist and window beams. */
export const Lights: React.FC<{rig: Rig; shot: Shot; turn: number; place: Place; t: number; blocked: boolean}> = ({rig, shot, turn, place, t, blocked}) => {
  const reflections = useMemo(() => surroundings(rig), [rig]);
  const at: [number, number] = [shot.target[0], shot.target[2]];
  const inside = isIndoors(place);
  const windowX = place === 'kitchen' ? -1.7 : WINDOW[0];
  return (
    <>
      <primitive attach="environment" object={reflections} />
      <fog attach="fog" args={[rig.fog.color, rig.fog.near, rig.fog.far]} />
      <hemisphereLight args={[rig.sky.color, rig.bounce.color, rig.sky.power + rig.bounce.power]} />
      <Directional lamp={rig.key} from={[12, 11, 8]} at={at} turn={turn} shadow />
      <Directional lamp={rig.fill} from={[-11, 5, 9]} at={at} turn={turn} />
      <Directional lamp={rig.rim} from={[-13, 4, -5]} at={at} turn={turn} />
      <Directional lamp={rig.kicker} from={[13, 2.6, -4]} at={at} turn={turn} />
      <Directional lamp={rig.top} from={[0, 16, -4]} at={at} turn={turn} />
      <Directional lamp={rig.bounce} from={[2, -6, 8]} at={at} turn={turn} />
      <Directional lamp={rig.eye} from={[shot.position[0] - at[0], shot.position[1], shot.position[2] - at[1]]} at={at} turn={0} />
      {inside ? <Practical place={place} rig={rig} /> : null}
      {inside && !blocked
        ? [-0.24, 0.24].map((k, i) => (
            // Slanted sheets of light, from the two halves of the window down to the floor.
            <mesh key={k} position={[windowX + k + 0.55, 1.15, -1.75]} rotation={[0.72, 0.2, 0.3]} renderOrder={5}>
              <planeGeometry args={[0.62, 3.6]} />
              <meshBasicMaterial map={beam()} color={rig.beams.color} transparent opacity={rig.beams.power * (0.34 + 0.05 * Math.sin(t * 0.7 + i * 2))} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} />
            </mesh>
          ))
        : null}
      {rig.fog.mist > 0
        ? [-4.5, -9, -15, -23, -34].map((z, i) => (
            <mesh key={z} position={[Math.sin(t * 0.12 + i * 1.9) * 2.5 + (i % 2 ? 3 : -3), heightAt(place, 0, z) + 0.7 + i * 0.35, z]} renderOrder={2}>
              <planeGeometry args={[34 + i * 12, 3 + i * 1.1]} />
              <meshBasicMaterial map={bank()} color={rig.fog.color} transparent opacity={rig.fog.mist * (0.42 + i * 0.07)} depthWrite={false} fog={false} />
            </mesh>
          ))
        : null}
    </>
  );
};

/** The lamp you can see in the room really lights it. */
const Practical: React.FC<{place: Place; rig: Rig}> = ({place, rig}) => {
  const power = rig.key.power;
  return place === 'kitchen' ? (
    <pointLight position={[0, 2.5, -0.9]} color="#ffcf8f" intensity={power * 2.2} distance={7} decay={1.8} />
  ) : (
    <pointLight position={[-0.3, 1.3, -2.3]} color="#ffb56b" intensity={power * 1.5} distance={5} decay={1.8} />
  );
};

/** A soft halo around something that is lit from inside. */
export const Halo: React.FC<{size: number; color: string; power?: number}> = ({size, color, power = 0.5}) => (
  <sprite scale={size} renderOrder={6}>
    <spriteMaterial map={softSpot()} color={color} transparent opacity={power} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
  </sprite>
);

/** Darkens the ground right under someone, so they stand on it. */
export const Contact: React.FC<{x: number; y: number; z: number; size: number}> = ({x, y, z, size}) => (
  <mesh position={[x, y + 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
    <planeGeometry args={[size * 1.5, size * 1.15]} />
    <meshBasicMaterial map={softSpot()} color="#1a1830" transparent opacity={0.62} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
  </mesh>
);
