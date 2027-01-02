import {createContext, useContext} from 'react';
import type {PartSpec} from '../core/parts';
import type {Style3D} from '../styles/types';
import {geometryFor} from './geometry';
import {Halo} from './Lights';
import {materialFor, outlineFor} from './materials';

export const StyleContext = createContext<Style3D | null>(null);

export const Part: React.FC<PartSpec & {tip?: number; far?: boolean; plain?: boolean; /** Lights itself but nothing round it. */ bare?: boolean}> = ({shape, size, at, color, roll = 0, swing = 0, tip = 0, glow, clear, far, plain, bare}) => {
  const style = useContext(StyleContext);
  if (!style) throw new Error('Part needs a StyleContext');
  const geometry = geometryFor(style.geometry, shape, size, plain);
  const tiny = Math.max(...size) < 0.17 || shape === 'smile' || clear !== undefined;
  return (
    <group position={at} rotation={[tip, swing, roll]}>
      <mesh geometry={geometry} material={materialFor(style, color, {glow, clear})} castShadow={!far && !tiny && !glow} receiveShadow={!far && !tiny} />
      {glow && !bare && style.cinematic && clear === undefined && Math.max(...size) > 0.14 && Math.max(...size) < 1.2 ? <Halo size={Math.max(...size) * 3.4} color={color} power={0.42} /> : null}
      {style.outline && !tiny && !far ? (
        <mesh geometry={geometry} material={outlineFor(style.outline.color, style.outline.width)} />
      ) : null}
    </group>
  );
};
