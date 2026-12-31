import {shade} from '../core/math';
import type {Cast, Feeling} from '../core/schema';
import type {Body} from '../styles/types';
import {Part} from './Part';
import {faceTexture} from './toyFace';

/** A rounded block head with a printed face and chunky moulded hair. */
export const ToyHead: React.FC<{cast: Cast; body: Body; mouth: number; feel: Feeling; blink: boolean}> = ({cast, body, mouth, feel, blink}) => {
  const h = body.head;
  const r = h / 2;
  const {hair, hairStyle: style} = cast;
  const long = style === 'long' || style === 'bun';
  const map = faceTexture({feel, mouth, blink, hair: shade(hair, -0.3), lashes: long});
  const light = shade(hair, 0.08);
  // Square locks hide more than round ones, so they stop short of the eyes.
  const cut = body.head < 0.7 ? 0.74 : 1;
  // Locks along the front, each one its own length. Messy hair hangs lower and leans about.
  const locks = Array.from({length: 7}, (_, i) => {
    const x = (i / 6 - 0.5) * h * 0.98;
    const drop = style === 'messy' ? [0.34, 0.42, 0.33, 0.44, 0.35, 0.43, 0.36][i] * cut : long ? [0.42, 0.33, 0.25, 0.2, 0.25, 0.33, 0.42][i] * cut : [0.3, 0.24, 0.27, 0.23, 0.27, 0.24, 0.3][i] * cut;
    return <Part key={i} shape="limb" size={[h * 0.21, h * drop, h * 0.19]} at={[x, h * (1.03 - drop / 2), r * 0.95]} color={i % 2 ? light : hair} roll={style === 'messy' ? (i % 2 ? 0.22 : -0.16) : (x / h) * -0.25} />;
  });
  const cap = (
    <>
      <Part shape="box" size={[h * 1.14, h * 0.3, h * 1.12]} at={[0, h * 1.0, 0]} color={hair} />
      <Part shape="box" size={[h * 1.14, h * (long ? 1.18 : 0.66), h * 0.34]} at={[0, h * (long ? 0.5 : 0.76), -r * 0.86]} color={hair} />
      {[-1, 1].map((s) => <Part key={s} shape="box" size={[h * 0.13, h * (long ? 1.1 : 0.42), h * 0.62]} at={[s * h * 0.535, h * (long ? 0.52 : 0.84), -h * 0.16]} color={light} />)}
      {[-0.32, 0, 0.32].map((x) => <Part key={x} shape="limb" size={[h * 0.3, h * 1.06, h * 0.2]} at={[x * h, h * 1.13, -h * 0.02]} color={x ? hair : light} tip={Math.PI / 2} />)}
    </>
  );
  return (
    <>
      <Part shape="box" size={[h, h * 0.98, h * 0.94]} at={[0, r, 0]} color={cast.skin} />
      <mesh position={[0, r * 0.93, h * 0.482]}>
        <planeGeometry args={[h * 0.86, h * 0.86]} />
        <meshStandardMaterial map={map} transparent roughness={0.75} envMapIntensity={0.25} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      {style === 'none' ? null : style === 'cap' ? (
        <>
          <Part shape="box" size={[h * 1.1, h * 0.34, h * 1.06]} at={[0, h * 0.98, 0]} color={hair} />
          <Part shape="box" size={[h * 0.92, h * 0.08, h * 0.5]} at={[0, h * 0.87, h * 0.66]} color={shade(hair, -0.15)} />
        </>
      ) : (
        <>
          {cap}
          {locks}
          {style === 'bun' ? <Part shape="ball" size={[h * 0.5, h * 0.46, h * 0.5]} at={[0, h * 1.36, -h * 0.05]} color={light} /> : null}
        </>
      )}
    </>
  );
};
