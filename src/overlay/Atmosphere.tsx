import type {ReactNode} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {noise, seeded, smooth} from '../core/math';
import type {Scene, Tone, Weather} from '../core/schema';

/** How far the ground is shaking the picture now, as a share of the frame. */
export const shakeAt = (scene: Scene, t: number) => {
  if (!scene.shake) return {x: 0, y: 0, turn: 0};
  const {at, seconds, power} = scene.shake;
  const on = smooth(at, at + 0.12, t) * (1 - smooth(at + seconds - 0.35, at + seconds, t)) * power;
  const wave = (o: number, speed: number) => (noise(t * speed + o, o) - 0.5) * 2;
  return {x: wave(3, 13) * 0.014 * on, y: wave(9, 17) * 0.017 * on, turn: wave(21, 9) * 0.9 * on};
};

const grades: Record<Tone, {filter?: string; wash?: string; blend?: React.CSSProperties['mixBlendMode']}> = {
  natural: {},
  golden: {filter: 'saturate(1.06) sepia(0.18)', wash: 'linear-gradient(200deg, rgba(255,196,92,.62), rgba(255,170,90,.22))', blend: 'soft-light'},
  bleak: {filter: 'saturate(0.5) contrast(0.96)', wash: 'linear-gradient(180deg, rgba(150,155,150,.35), rgba(110,115,105,.3))', blend: 'multiply'},
  cold: {filter: 'saturate(0.72)', wash: 'linear-gradient(180deg, rgba(96,140,220,.55), rgba(70,100,190,.42))', blend: 'multiply'},
  dread: {filter: 'saturate(0.55) contrast(1.12) brightness(1.12)', wash: 'linear-gradient(180deg, rgba(72,84,140,.72), rgba(110,70,120,.5))', blend: 'multiply'},
};

/** Gentler grades for pictures whose lights already carry the tone. */
const lightGrades: typeof grades = {
  natural: {filter: 'contrast(1.03) saturate(1.05)'},
  golden: {filter: 'contrast(1.04) saturate(1.1)', wash: 'linear-gradient(205deg, rgba(255,190,96,.5), rgba(255,150,90,.12))', blend: 'soft-light'},
  bleak: {filter: 'saturate(0.62) contrast(1.02)'},
  cold: {filter: 'saturate(0.88) contrast(1.05)', wash: 'linear-gradient(180deg, rgba(120,165,240,.42), rgba(90,120,210,.3))', blend: 'multiply'},
  dread: {filter: 'saturate(0.85) contrast(1.1)', wash: 'linear-gradient(180deg, rgba(88,96,170,.45), rgba(130,70,120,.3))', blend: 'multiply'},
};

/** Moves and colours the picture, and leaves the words over it alone. */
export const Atmosphere: React.FC<{scene: Scene; t: number; lit?: boolean; children: ReactNode}> = ({scene, t, lit, children}) => {
  const {filter, wash, blend} = (lit ? lightGrades : grades)[scene.tone];
  const {x, y, turn} = shakeAt(scene, t);
  // Zoomed in a little while shaking, so the edges of the picture stay out of sight.
  const zoom = scene.shake ? 1.03 + scene.shake.power * 0.02 : 1;
  return (
    <AbsoluteFill style={{filter, transform: scene.shake ? `translate(${x * 100}%, ${y * 100}%) rotate(${turn}deg) scale(${zoom})` : undefined}}>
      {children}
      {wash ? <AbsoluteFill style={{background: wash, mixBlendMode: blend}} /> : null}
    </AbsoluteFill>
  );
};

/** Falling snow or rain in three depths. Drawn over the picture, so it suits every style. */
export const Falling: React.FC<{weather: Weather; t: number}> = ({weather, t}) => {
  const {width, height} = useVideoConfig();
  if (weather !== 'snowing' && weather !== 'rain') return null;
  const unit = Math.min(width, height) / 1080;
  const r = seeded('falling');
  const wet = weather === 'rain';
  return (
    <AbsoluteFill>
      <svg width={width} height={height}>
        {Array.from({length: 190}, (_, i) => {
          const near = i % 13 === 0 ? 3 : i % 3 === 0 ? 1.6 : 0.9;
          const speed = (wet ? 1500 : 150) * unit * near * r(0.8, 1.2);
          const span = height + 80 * unit;
          const y = ((r(0, span) + t * speed) % span) - 40 * unit;
          const x = r(0, width) + (wet ? 0 : Math.sin(t * r(0.6, 1.5) + i) * 26 * unit * near);
          return wet ? (
            <path key={i} d={`M${x} ${y}l${-5 * unit * near} ${46 * unit * near}`} stroke="#dcebfa" strokeWidth={2.2 * unit * near} opacity={0.42} strokeLinecap="round" />
          ) : (
            <circle key={i} cx={x} cy={y} r={5.5 * unit * near} fill="#ffffff" opacity={near > 2 ? 0.55 : 0.92} />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
