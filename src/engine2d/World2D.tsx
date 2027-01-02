import type {ReactNode} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Vec3} from '../core/camera';
import {clamp, mix, saturate, shade} from '../core/math';
import {partsOf, type PartSpec} from '../core/parts';
import {BACK_WALL, heightAt, isIndoors, tinted, type Prop} from '../core/places';
import type {WorldProps} from '../engine3d/World3D';
import type {Style2D} from '../styles/types';
import {drawPerson, type Pen} from './person';
import {makeProjection} from './projection';

const drawPart = (part: PartSpec, key: number, pen: Pen) => {
  const h = part.size[1];
  // Seen flat, something turning on a hinge gets narrower.
  const w = part.swing === undefined ? part.size[0] : Math.max(0.05, Math.abs(Math.cos(part.swing)) * part.size[0]);
  const [x, y] = part.at;
  const p = {
    // Half-tone shading looks wrong on something as big as a wall.
    fill: part.glow ? part.color : (w > 5 ? pen.solid : pen.fill)(part.color),
    ...(pen.ink && h > 0.05 ? {stroke: pen.ink, strokeWidth: pen.inkWidth} : {}),
    ...(part.clear === undefined ? {} : {opacity: part.clear}),
    transform: `translate(${x} ${-y}) rotate(${((-(part.roll ?? 0)) * 180) / Math.PI})`,
  };
  if (part.shape === 'ball') return <ellipse key={key} {...p} rx={w / 2} ry={h / 2} />;
  if (part.shape === 'cone' || part.shape === 'gable') return <path key={key} {...p} strokeLinejoin="round" d={`M0 ${-h / 2}L${w / 2} ${h / 2}H${-w / 2}Z`} />;
  const radius = part.shape === 'box' ? Math.min(w, h) * 0.08 : Math.min(w, h) * 0.3;
  return <rect key={key} {...p} x={-w / 2} y={-h / 2} width={w} height={h} rx={radius} />;
};

export const World2D: React.FC<WorldProps<Style2D>> = ({style, place, look, props, shot, people, mood, t}) => {
  const {width, height} = useVideoConfig();
  const view = makeProjection(shot, width, height);
  const cameraYaw = Math.atan2(shot.position[0] - shot.target[0], shot.position[2] - shot.target[2]);
  // Ink and wobble are set for 1080 lines, so other sizes look the same.
  const unit = Math.min(width, height) / 1080;

  const solid = (haze: number) => (c: string) =>
    mix(mix(saturate(tinted(c, look), style.saturation), look.skyLow, haze), '#ffffff', style.wash ?? 0);
  const gradients = new Set<string>();
  const penAt = (depth: number, perUnit: number): Pen => {
    const paint = solid(clamp((depth - 16) / 90, 0, 0.62));
    return {
      solid: paint,
      fill: (c) => {
        const v = paint(c);
        if (!style.shading) return v;
        gradients.add(v);
        return `url(#g${v.slice(1)})`;
      },
      ink: style.outline ? mix(style.outline.color, look.skyLow, clamp((depth - 12) / 70, 0, 0.7)) : undefined,
      inkWidth: ((style.outline?.width ?? 0) * unit * clamp(14 / depth, 0.4, 1.2)) / perUnit,
    };
  };

  const items: {order: number; node: ReactNode}[] = [];
  const layer = style.layers ? {filter: 'url(#lift)'} : {};
  const path = (points: {x: number; y: number}[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + 'Z';

  // The ground is a stack of ridges, each one covering the bottom of the one behind.
  const rows = isIndoors(place) ? [BACK_WALL] : place === 'beach' ? [-9.4, -5] : place === 'rooftop' ? [-62, -44, -31, -20, -5.2] : [-62, -44, -31, -22, -15, -9.5, -5.5];
  rows.forEach((z, i) => {
    const line = Array.from({length: 61}, (_, k) => (k - 30) * 3)
      .map((x) => view.point([x, heightAt(place, x, z), z]))
      .filter((p) => p.depth > 1);
    if (line.length < 2) return;
    const [first, last] = [line[0], line[line.length - 1]];
    const depth = view.point([shot.target[0], 0, z]).depth;
    const pen = penAt(depth, 1);
    const color = mix(look.ground, look.ground2, i % 2 ? 0.9 : 0.1);
    items.push({
      order: z,
      node: (
        <path
          key={`row${z}`}
          d={path([{x: -width, y: first.y}, ...line, {x: width * 2, y: last.y}, {x: width * 2, y: height * 1.5}, {x: -width, y: height * 1.5}])}
          fill={pen.solid(color)}
          stroke={pen.ink}
          strokeWidth={pen.inkWidth}
          {...layer}
        />
      ),
    });
  });

  const slab = (prop: Prop, i: number) => {
    const [w, h, d] = prop.size ?? [1, 0.1, 1];
    const base = prop.y ?? 0;
    const y = base + h / 2;
    const [x0, x1, z0, z1] = [prop.x - w / 2, prop.x + w / 2, prop.z - d / 2, prop.z + d / 2];
    const quad = (points: Vec3[]) => view.polygon(points);
    const top = quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
    const face = quad([[x0, y, z1], [x1, y, z1], [x1, prop.y === undefined ? 0 : base - h / 2, z1], [x0, prop.y === undefined ? 0 : base - h / 2, z1]]);
    if (top.length < 3) return;
    const pen = penAt(view.point([shot.target[0], 0, prop.z + d / 2]).depth, 1);
    items.push({
      order: (prop.near ? z1 : Math.min(z0, -1.4)) + i * 1e-4,
      node: (
        <g key={prop.seed}>
          {face.length > 2 ? <path d={path(face)} fill={pen.solid(shade(prop.color, -0.18))} /> : null}
          <path d={path(top)} fill={pen.solid(prop.color)} />
        </g>
      ),
    });
  };

  const shadow = (x: number, y: number, rx: number, key: string) =>
    look.stars && place !== 'moon' ? null : <ellipse key={key} cx={x} cy={y} rx={rx} ry={rx * 0.2} fill="#10142a" opacity={0.2} />;

  props.forEach((prop, i) => {
    if (prop.type === 'slab') return slab(prop, i);
    const x = prop.x + (prop.type === 'cloud' ? t * 0.25 : 0);
    const p = view.point([x, prop.y ?? heightAt(place, x, prop.z), prop.z]);
    const reach = p.perMetre * prop.scale * 3;
    if (p.depth < 2 || p.x < -reach || p.x > width + reach) return;
    const scale = p.perMetre * prop.scale;
    const pen = penAt(p.depth, scale);
    // Trees and flowers lean with the wind.
    const sways = ['tree', 'pine', 'palm', 'bush', 'flower'].includes(prop.type);
    const lean = sways ? Math.sin(t * 1.4 + prop.x) * 1.4 : 0;
    const flip = !['house', 'cottage', 'clocktower', 'sign'].includes(prop.type) && Math.cos(prop.turn) < 0 ? -1 : 1;
    items.push({
      order: prop.z,
      node: (
        <g key={prop.seed} {...layer}>
          {prop.y === undefined && prop.z > -20 ? shadow(p.x, p.y, scale * (prop.type === 'flower' ? 0.12 : prop.type === 'lamp' ? 0.3 : ['house', 'building', 'cottage', 'clocktower', 'car'].includes(prop.type) ? 1.7 : 0.8), 's') : null}
          <g transform={`translate(${p.x} ${p.y}) scale(${scale * flip} ${scale}) rotate(${prop.flip ? 180 : lean})`}>
            {partsOf(prop, 'round', mood).map((part, k) => drawPart(part, k, pen))}
          </g>
        </g>
      ),
    });
  });

  people.forEach(({cast, state, blink, size, up}, i) => {
    const p = view.point([state.x, heightAt(place, state.x, state.z) + up, state.z]);
    if (p.depth < 1) return;
    const scale = p.perMetre * cast.height * style.body.scale * size;
    const pen = penAt(p.depth, scale);
    items.push({
      order: state.z,
      node: (
        <g key={`person${i}`} {...layer}>
          {up ? null : shadow(p.x, p.y, scale * 0.42 * (1 - clamp(state.pose.lift) * 0.5), 's')}
          <g transform={`translate(${p.x} ${p.y}) scale(${scale})`}>
            {drawPerson(cast, style.body, state, cameraYaw, blink, pen)}
          </g>
        </g>
      ),
    });
  });

  items.sort((a, b) => a.order - b.order);
  const drawing = items.map((i) => i.node);
  const {rough, paper} = style;
  const redraw = rough?.boil ? Math.floor(t * 6) % 4 : 0;

  return (
    <AbsoluteFill>
      <svg width={width} height={height}>
        <defs>
          {[...gradients].map((c) => (
            <linearGradient key={c} id={`g${c.slice(1)}`} x1="0" y1="0" x2="1" y2="0.35">
              <stop offset="0.6" stopColor={c} />
              <stop offset="0.602" stopColor={shade(c, -style.shading)} />
            </linearGradient>
          ))}
          <filter id="lift" x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx={5 * unit} dy={8 * unit} stdDeviation={6 * unit} floodColor="#1c1530" floodOpacity="0.38" />
          </filter>
          {rough ? (
            <filter id="rough" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse">
              <feTurbulence type="fractalNoise" baseFrequency={rough.size / unit} numOctaves={2} seed={3 + redraw} />
              <feDisplacementMap in="SourceGraphic" scale={rough.amount * 2 * unit} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          ) : null}
        </defs>
        <g filter={rough ? 'url(#rough)' : undefined}>{drawing}</g>
      </svg>
      {paper ? <Paper {...paper} unit={unit} /> : null}
    </AbsoluteFill>
  );
};

const Paper: React.FC<{color: string; strength: number; unit: number}> = ({color, strength, unit}) => (
  <AbsoluteFill style={{mixBlendMode: 'multiply'}}>
    <svg width="100%" height="100%">
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency={0.35 / unit} numOctaves={3} seed={11} />
        <feColorMatrix values={`0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 ${strength} ${-strength * 0.42}`} />
      </filter>
      <rect width="100%" height="100%" fill={color} />
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  </AbsoluteFill>
);
