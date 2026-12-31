import type {Foliage} from '../core/parts';

/** Body measurements in metres. */
export type Body = {
  head: number;
  headShape: 'ball' | 'box';
  torso: [number, number, number];
  arm: number;
  armWidth: number;
  leg: number;
  legWidth: number;
  /** Straight limbs with no elbows, knees or neck, like a toy figure. */
  stiff: boolean;
  scale: number;
  /** printed: a detailed face painted on the front of a block head. */
  face?: 'printed';
};

export type TextLook = {
  font: string;
  color: string;
  /** Outline around the letters. */
  edge?: string;
  /** Panel behind captions. */
  panel: string;
  radius: number;
  accent: string;
  uppercase?: boolean;
  /** Title size, for fonts with wide letters. Default 1. */
  titleScale?: number;
  tilt?: number;
  /** Words fade in instead of bouncing. */
  calm?: boolean;
  /** Extra space above the letters, for fonts that sit high in their line. */
  drop?: number;
};

type Base = {
  name: string;
  /** Poses update this many times a second. 12 gives a stop-motion feel. */
  posesPerSecond: number;
  body: Body;
  foliage: Foliage;
  text: TextLook;
  /** Full film lighting: key, fill, rim and more, with fog, light beams and glow. 3D styles only. */
  cinematic?: boolean;
  /** Darkens the edges of the frame, 0 to 1. */
  vignette?: number;
  /** Colour strength: 1 leaves the story's colours alone. */
  saturation: number;
};

export type Style3D = Base & {
  engine: '3d';
  geometry: 'facets' | 'cubes' | 'lumpy' | 'smooth';
  material: 'flat' | 'plastic' | 'clay' | 'cel';
  /** lawn: smooth, with blades of grass outdoors. */
  ground: 'facets' | 'tiles' | 'smooth' | 'lawn';
  outline?: {color: string; width: number};
  /** Draw at 1/n of the size and scale up with hard edges. */
  pixelSize?: number;
};

export type Style2D = Base & {
  engine: '2d';
  outline?: {color: string; width: number};
  /** Half-tone shading on one side of each shape. */
  shading: number;
  /** Drop shadow behind each layer, like cut card. */
  layers?: boolean;
  /** Wobble the edges by this many pixels; `boil` redraws the wobble over time. */
  rough?: {amount: number; size: number; boil: boolean};
  /** Mix this much white into every colour, like thin watercolour. */
  wash?: number;
  paper?: {color: string; strength: number};
};

export type Style = Style3D | Style2D;
