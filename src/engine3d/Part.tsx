import {createContext, useContext} from 'react';
import type {PartSpec} from '../core/parts';
import type {Style3D} from '../styles/types';
import {geometryFor} from './geometry';
import {materialFor, outlineFor} from './materials';

export const StyleContext = createContext<Style3D | null>(null);

export const Part: React.FC<PartSpec & {tip?: number; far?: boolean}> = ({shape, size, at, color, roll = 0, tip = 0, glow, clear, far}) => {
  const style = useContext(StyleContext);
  if (!style) throw new Error('Part needs a StyleContext');
  const geometry = geometryFor(style.geometry, shape, size);
  const tiny = Math.max(...size) < 0.17 || shape === 'smile' || clear !== undefined;
  return (
    <group position={at} rotation={[tip, 0, roll]}>
      <mesh geometry={geometry} material={materialFor(style, color, {glow, clear})} castShadow={!far && !tiny && !glow} receiveShadow={!far && !tiny} />
      {style.outline && !tiny && !far ? (
        <mesh geometry={geometry} material={outlineFor(style.outline.color, style.outline.width)} />
      ) : null}
    </group>
  );
};
