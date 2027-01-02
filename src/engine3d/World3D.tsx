import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {memo, useLayoutEffect} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {FOV, type Shot} from '../core/camera';
import type {Lights as LightLevels} from '../core/drama';
import type {Rig} from '../core/lighting';
import {mix} from '../core/math';
import {partsOf, type Mood} from '../core/parts';
import type {Look, Prop} from '../core/places';
import type {ActorState} from '../core/pose';
import type {Cast, Place} from '../core/schema';
import type {Style3D} from '../styles/types';
import {aim, Film} from './Film';
import {Contact, Lights} from './Lights';
import {Lawn} from './Lawn';
import {Ground, groundHeight} from './Ground';
import {Part, StyleContext} from './Part';
import {Person} from './Person';

export type WorldProps<S> = {
  style: S;
  place: Place;
  look: Look;
  props: Prop[];
  shot: Shot;
  /** The camera one frame earlier, for motion blur. */
  before: Shot;
  follows: boolean;
  lights: LightLevels;
  mood: Mood;
  people: {cast: Cast; state: ActorState; blink: boolean; size: number; up: number}[];
  /** Film lights, for the styles that use them. */
  rig?: Rig;
  /** Degrees the camera is turned round its subject. */
  angle: number;
  /** Seconds, already stepped to the style's pose rate. */
  t: number;
};

const Camera: React.FC<{shot: Shot}> = ({shot}) => {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    aim(camera as THREE.PerspectiveCamera, shot);
  });
  return null;
};

/** Only these change from frame to frame, so the rest are built once. */
const live = ['cloud', 'tv', 'snowglobe', 'door', 'eyewindow'];

const PropView = memo<{style: Style3D; place: Place; prop: Prop; mood: Mood}>(
  ({style, place, prop, mood}) => {
    const drift = prop.type === 'cloud' ? mood.t * 0.25 : 0;
    const y = prop.y ?? (prop.type === 'slab' ? 0 : groundHeight(style, place, prop.x, prop.z));
    // Boxy worlds look right when things line up with the grid.
    const square = style.foliage === 'cubes' && !['house', 'cottage', 'chair', 'car', 'rocket', 'snowman'].includes(prop.type);
    return (
      <group position={[prop.x + drift, y, prop.z]} rotation={[0, square ? 0 : prop.turn, prop.flip ? Math.PI : 0]} scale={prop.scale}>
        {partsOf(prop, style.foliage, mood).map((part, i) => (
          <Part key={i} {...part} far={prop.z < -32 || prop.type === 'flower'} plain={prop.z < -16 || (prop.type === 'cottage' && Math.min(...part.size) < 0.1)} />
        ))}
      </group>
    );
  },
  (a, b) =>
    a.style === b.style && a.place === b.place && a.prop === b.prop && !live.includes(b.prop.type) &&
    a.mood.open === b.mood.open && a.mood.night === b.mood.night && a.mood.lamp === b.mood.lamp && a.mood.snow === b.mood.snow &&
    (a.mood.clock === b.mood.clock || !['clocktower', 'radio'].includes(b.prop.type)),
);

const Scenery: React.FC<{style: Style3D; place: Place; props: Prop[]; mood: Mood}> = ({props, ...rest}) => props.map((prop) => <PropView key={prop.seed} prop={prop} {...rest} />);

export const World3D: React.FC<WorldProps<Style3D>> = ({style, place, look, props, shot, before, follows, lights, people, mood, rig, angle, t}) => {
  const {width, height} = useVideoConfig();
  const n = style.pixelSize ?? 1;
  const [w, h] = [Math.round(width / n), Math.round(height / n)];
  const snowy = mood.snow;
  const [tx, , tz] = shot.target;
  const turn = (angle * Math.PI) / 180;
  const blocked = props.some((p) => p.type === 'eyewindow');
  return (
    <AbsoluteFill>
      <div style={{width: w, height: h, transform: `scale(${width / w}, ${height / h})`, transformOrigin: '0 0'}}>
        <ThreeCanvas
          width={w}
          height={h}
          flat
          shadows={{type: THREE.PCFShadowMap}}
          dpr={1}
          gl={{antialias: n === 1 && !rig, alpha: true}}
          camera={{fov: FOV, near: 0.2, far: 160}}
          style={{imageRendering: n > 1 ? 'pixelated' : 'auto'}}
        >
          <StyleContext.Provider value={style}>
            <Camera shot={shot} />
            {rig ? <Film rig={rig} shot={shot} before={before} follows={follows} /> : null}
            {rig ? <Lights rig={rig} shot={shot} turn={turn} place={place} t={t} blocked={blocked} lights={lights} night={mood.night} people={people.map((p) => [p.state.x, p.state.z])} /> : <>
            <fog attach="fog" args={[look.skyLow, 18, 95]} />
            <hemisphereLight args={[mix(look.light, '#ffffff', 0.5), look.ground2, look.ambient]} />
            <directionalLight
              // Moves with the shot so shadows stay sharp wherever the action goes.
              position={[tx + 9, 15, tz + 11]}
              intensity={look.key}
              color={look.light}
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-camera-left={-18}
              shadow-camera-right={18}
              shadow-camera-top={18}
              shadow-camera-bottom={-18}
              shadow-camera-far={60}
              shadow-bias={-0.0004}
              shadow-normalBias={0.03}
              ref={(light: THREE.DirectionalLight | null) => {
                if (!light) return;
                light.target.position.set(tx, 0, tz);
                light.target.updateMatrixWorld();
              }}
            />
            </>}
            <Ground style={style} place={place} look={look} />
            {style.ground === 'lawn' && !snowy && (place === 'meadow' || place === 'village') ? <Lawn style={style} place={place} look={look} /> : null}
            <Scenery style={style} place={place} props={props} mood={mood} />
            {rig ? people.filter((p) => p.up === 0).map((p, i) => <Contact key={i} x={p.state.x} y={groundHeight(style, place, p.state.x, p.state.z)} z={p.state.z} size={p.size * p.cast.height} />) : null}
            {people.map((p, i) => (
              <Person key={i} size={p.size} cast={p.cast} body={style.body} state={p.state} blink={p.blink} y={groundHeight(style, place, p.state.x, p.state.z) + p.up} />
            ))}
          </StyleContext.Provider>
        </ThreeCanvas>
      </div>
    </AbsoluteFill>
  );
};
