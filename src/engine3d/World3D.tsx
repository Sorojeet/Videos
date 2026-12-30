import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {memo, useLayoutEffect} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {FOV, type Shot} from '../core/camera';
import {mix} from '../core/math';
import {partsOf} from '../core/parts';
import type {Look, Prop} from '../core/places';
import type {ActorState} from '../core/pose';
import type {Cast, Place} from '../core/schema';
import type {Style3D} from '../styles/types';
import {Ground, groundHeight} from './Ground';
import {Part, StyleContext} from './Part';
import {Person} from './Person';

export type WorldProps<S> = {
  style: S;
  place: Place;
  look: Look;
  props: Prop[];
  shot: Shot;
  people: {cast: Cast; state: ActorState; blink: boolean}[];
  /** Seconds, already stepped to the style's pose rate. */
  t: number;
};

const Camera: React.FC<{shot: Shot}> = ({shot}) => {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    camera.position.set(...shot.position);
    camera.lookAt(...shot.target);
    camera.updateMatrixWorld();
  });
  return null;
};

const Scenery = memo<{style: Style3D; place: Place; props: Prop[]; night: boolean; t: number}>(({style, place, props, night, t}) => (
  <>
    {props.map((prop) => {
      const drift = prop.type === 'cloud' ? t * 0.25 : 0;
      const y = prop.y ?? (prop.type === 'slab' ? 0 : groundHeight(style, place, prop.x, prop.z));
      // Boxy worlds look right when things line up with the grid.
      const square = style.foliage === 'cubes' && !['house', 'rocket', 'snowman'].includes(prop.type);
      const turn = square ? 0 : prop.turn;
      return (
        <group key={prop.seed} position={[prop.x + drift, y, prop.z]} rotation={[0, turn, 0]} scale={prop.scale}>
          {partsOf(prop, style.foliage, night).map((part, i) => (
            <Part key={i} {...part} far={prop.z < -32 || prop.type === 'flower'} />
          ))}
        </group>
      );
    })}
  </>
));

export const World3D: React.FC<WorldProps<Style3D>> = ({style, place, look, props, shot, people, t}) => {
  const {width, height} = useVideoConfig();
  const n = style.pixelSize ?? 1;
  const [w, h] = [Math.round(width / n), Math.round(height / n)];
  const [tx, , tz] = shot.target;
  const night = look.stars;
  return (
    <AbsoluteFill>
      <div style={{width: w, height: h, transform: `scale(${width / w}, ${height / h})`, transformOrigin: '0 0'}}>
        <ThreeCanvas
          width={w}
          height={h}
          flat
          shadows={{type: THREE.PCFShadowMap}}
          dpr={1}
          gl={{antialias: n === 1, alpha: true}}
          camera={{fov: FOV, near: 0.1, far: 160}}
          style={{imageRendering: n > 1 ? 'pixelated' : 'auto'}}
        >
          <StyleContext.Provider value={style}>
            <Camera shot={shot} />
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
            <Ground style={style} place={place} look={look} />
            <Scenery style={style} place={place} props={props} night={night} t={t} />
            {people.map((p) => (
              <Person key={p.cast.id} cast={p.cast} body={style.body} state={p.state} blink={p.blink} y={groundHeight(style, place, p.state.x, p.state.z)} />
            ))}
          </StyleContext.Provider>
        </ThreeCanvas>
      </div>
    </AbsoluteFill>
  );
};
