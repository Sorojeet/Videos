import {useMemo} from 'react';
import * as THREE from 'three';
import type {Shot} from '../core/camera';
import type {Lights as LightLevels} from '../core/drama';
import type {Rig} from '../core/lighting';
import {BACK_WALL, DOOR_X, heightAt, isIndoors, LAMP, WINDOW} from '../core/places';
import {mix, smooth} from '../core/math';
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

/**
 * The soft lights have no shadows or highlights worth drawing, so they are added up once into a light probe.
 * That looks the same as separate lights and draws about twice as fast.
 */
const softLight = (rig: Rig, turn: number) => {
  const probe = new THREE.LightProbe();
  const color = new THREE.Color();
  const basis = new Array<number>(9);
  const add = (lamp: Rig['key'], [x, y, z]: [number, number, number], power = 1) => {
    const from = new THREE.Vector3(x * Math.cos(turn) + z * Math.sin(turn), y, -x * Math.sin(turn) + z * Math.cos(turn)).normalize();
    THREE.SphericalHarmonics3.getBasisAt(from, basis);
    color.set(lamp.color).multiplyScalar(lamp.power * power);
    probe.sh.coefficients.forEach((c, i) => c.add(new THREE.Vector3(color.r, color.g, color.b).multiplyScalar(basis[i])));
  };
  add(rig.fill, [-11, 5, 9]);
  add(rig.top, [0, 16, -4]);
  add(rig.bounce, [2, -6, 8]);
  add(rig.eye, [0, 2, 9]);
  // The sky from above and the ground from below, each spread over four directions.
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    add(rig.sky, [x, 1, z], 0.42);
    add(rig.bounce, [x, -1, z], 0.42);
  }
  return probe;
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

const unlit = (rig: Rig, room: number): Rig => {
  const dim = (lamp: Rig['key'], power: number, color = lamp.color) => ({color, power: lamp.power * power});
  return {
    ...rig,
    key: dim(rig.key, 0.34 + 0.4 * room, mix('#7f9cf0', rig.key.color, 0.3 + 0.4 * room)),
    fill: dim(rig.fill, 0.7 + 0.3 * room),
    kicker: dim(rig.kicker, 0.15 + 0.85 * room),
    sky: dim(rig.sky, 0.6 + 0.4 * room),
    bounce: dim(rig.bounce, 0.4 + 0.6 * room),
  };
};

/** The whole lighting crew: key, fill, rim, kicker, top, bounce and eye light, with fog, mist and window beams. */
export const Lights: React.FC<{rig: Rig; shot: Shot; turn: number; place: Place; t: number; blocked: boolean; lights: LightLevels; night: boolean; /** Where people stand: x, z. */ people: [number, number][]}> = ({rig: full, shot, turn, place, t, blocked, lights, night, people}) => {
  const inside = isIndoors(place);
  const {room, hall} = lights;
  // In a room at night the lamp is the key. When it goes out, only moonlight is left.
  const rig = useMemo(() => (inside && night ? unlit(full, room) : full), [full, inside, night, room]);
  const reflections = useMemo(() => surroundings(rig), [rig]);
  const soft = useMemo(() => softLight(rig, turn), [rig, turn]);
  const at: [number, number] = [shot.target[0], shot.target[2]];
  // A beam is a flat sheet, and it would cut a hard line across anyone standing in it. So it fades as they come near.
  const clear = people.reduce((q, [x, z]) => Math.min(q, smooth(1.5, 2.4, Math.hypot(x - (place === 'kitchen' ? -1.7 : WINDOW[0]) - 0.55, z + 1.75))), 1);
  const windowX = place === 'kitchen' ? -1.7 : WINDOW[0];
  return (
    <>
      <primitive attach="environment" object={reflections} />
      <fog attach="fog" args={[rig.fog.color, rig.fog.near, rig.fog.far]} />
      <primitive object={soft} />
      <Directional lamp={rig.key} from={[13, 10, 5]} at={at} turn={turn} shadow />
      <Directional lamp={rig.rim} from={[-13, 4, -5]} at={at} turn={turn} />
      <Directional lamp={rig.kicker} from={[13, 2.6, -4]} at={at} turn={turn} />
      {rig.face ? <Directional lamp={rig.face} from={[-3, 3, 12]} at={at} turn={turn} /> : null}
      {inside ? <Practical place={place} power={full.key.power * (night ? room : 1)} night={night} /> : null}
      {place === 'bedroom' && night && hall > 0 ? <pointLight position={[DOOR_X, 0.12, BACK_WALL + 0.5]} color="#ff9d4a" intensity={hall * 2.4} distance={3.4} decay={1.7} /> : null}
      {inside && !blocked && clear > 0
        ? [-0.24, 0.24].map((k, i) => (
            // Slanted sheets of light, from the two halves of the window down to the floor.
            <mesh key={k} position={[windowX + k + 0.55, 1.15, -1.75]} rotation={[0.72, 0.2, 0.3]} renderOrder={5}>
              <planeGeometry args={[0.62, 3.6]} />
              <meshBasicMaterial map={beam()} color={rig.beams.color} transparent opacity={clear * rig.beams.power * (0.34 + 0.05 * Math.sin(t * 0.7 + i * 2))} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} />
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
const Practical: React.FC<{place: Place; power: number; night: boolean}> = ({place, power, night}) => {
  return place === 'kitchen' ? (
    <pointLight position={[0, 2.5, -0.9]} color="#ffcf8f" intensity={power * 2.2} distance={7} decay={1.8} />
  ) : (
    <pointLight position={[LAMP[0], LAMP[1] + 0.1, LAMP[2] + 0.35]} color="#ffa552" intensity={power * (night ? 4.2 : 1.5)} distance={7} decay={1.7} />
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
