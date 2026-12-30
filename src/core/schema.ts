import {z} from 'zod';
import sounds from './sounds.json';
import voiceList from './voices.json';

export const styleIds = ['lowpoly', 'blocky', 'clay', 'toon', 'pixel', 'flat', 'paper', 'sketch', 'noir'] as const;
export const actions = ['idle', 'walk', 'run', 'wave', 'jump', 'dance', 'cheer', 'talk', 'sit', 'reach', 'tremble', 'laugh'] as const;
export const places = ['meadow', 'city', 'beach', 'snow', 'moon', 'bedroom'] as const;
export const times = ['day', 'sunset', 'night'] as const;
export const cameraMoves = ['static', 'push', 'pull', 'orbit', 'pan', 'rise', 'follow'] as const;
export const faces = ['camera', 'left', 'right', 'away'] as const;
export const feelings = ['happy', 'calm', 'scared', 'sinister'] as const;
export const voiceEffects = ['none', 'door', 'phone', 'echo'] as const;
export const enters = ['wipe', 'fade', 'cut'] as const;
export const soundIds = Object.keys(sounds) as [SoundId, ...SoundId[]];
export type SoundId = keyof typeof sounds;
export const formats = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080],
} as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #ff8800');
/** Ground position in metres: x is left/right, z is towards the camera. */
const spot = z.tuple([z.number(), z.number()]);

export const castSchema = z.object({
  id: z.string(),
  kind: z.enum(['person', 'robot']).default('person'),
  skin: hex.default('#f0b48a'),
  hair: hex.default('#4a2c20'),
  hairStyle: z.enum(['short', 'long', 'cap', 'none']).default('short'),
  top: hex.default('#ff6b4a'),
  bottom: hex.default('#2f4b7c'),
  height: z.number().min(0.4).max(2).default(1),
  /** Kokoro voice for this character's lines. */
  voice: z.enum(voiceList.all as [string, ...string[]]).default(voiceList.character),
  /** Talking speed. 1 is normal. */
  pace: z.number().min(0.5).max(2).default(1),
});

export const lineSchema = z.object({
  /** Cast id of the speaker. Leave out for the narrator. */
  who: z.string().optional(),
  text: z.string().min(1),
  /** Seconds of silence before the line. Short for a quick reply, long for a beat of thought. */
  pause: z.number().min(0).max(5).default(0.35),
  /** Seconds into the scene. Default: after the line before it, plus `pause`. */
  at: z.number().min(0).optional(),
  /** door: muffled, through a door. phone: thin, like a small speaker. echo: in a dark room. */
  effect: z.enum(voiceEffects).default('none'),
  /** Shown instead of the spoken words. Use "" for no subtitle. */
  subtitle: z.string().optional(),
});

export const actorSchema = z.object({
  who: z.string(),
  from: spot.default([0, 0]),
  /** If set, the actor travels here first, then does `action`. */
  to: spot.optional(),
  travel: z.enum(['walk', 'run', 'back']).default('walk'),
  /** Seconds into the scene when the actor gets to `to`. Default: the end of the scene. */
  arrive: z.number().positive().optional(),
  action: z.enum(actions).default('idle'),
  face: z.enum(faces).default('camera'),
  feel: z.enum(feelings).default('happy'),
  holds: z.enum(['nothing', 'phone']).default('nothing'),
});

/** A phone that fills the frame, with messages arriving on it. */
export const phoneSchema = z.object({
  from: z.string(),
  clock: z.string().default('2:13'),
  /** Messages that are already there when the scene opens. */
  earlier: z.array(z.string()).default([]),
  /** Each one arrives with a buzz, just before the line with the same text is spoken, or at a set second. */
  messages: z.array(z.object({text: z.string().min(1), at: z.number().min(0).optional(), buzz: z.boolean().default(true)})).default([]),
  /** The sender's name changes to this... */
  becomes: z.string().optional(),
  /** ...at this second. */
  becomesAt: z.number().min(0).default(1),
});

export const sceneSchema = z.object({
  seconds: z.number().min(0.5).max(120),
  place: z.enum(places).default('meadow'),
  time: z.enum(times).default('day'),
  /** Something extra in the sky, in every style. */
  sky: z.enum(['plain', 'fireworks']).default('plain'),
  /** Indoors at night. on: lamp lit. low: lamp off, light under the door. out: power cut. */
  lights: z.enum(['on', 'low', 'out']).default('on'),
  /** Second at which the power fails. */
  lightsOutAt: z.number().min(0).optional(),
  /** Someone's feet block the light under the door. */
  visitor: z.boolean().default(false),
  /** Show nothing but black and any words. The music stops too. */
  black: z.boolean().default(false),
  /** How this scene starts. Default: the story's `enter`. */
  enter: z.enum(enters).optional(),
  sounds: z.array(z.object({sound: z.enum(soundIds), at: z.number().min(0).default(0), volume: z.number().min(0).max(1).default(1)})).default([]),
  phone: phoneSchema.optional(),
  camera: z
    .object({
      move: z.enum(cameraMoves).default('push'),
      /** Cast id to look at. Default: the middle of everyone in the scene. */
      focus: z.string().optional(),
      /** An exact point to look at instead: x, height, z. */
      at: z.tuple([z.number(), z.number(), z.number()]).optional(),
      distance: z.number().min(2).max(40).default(8),
      height: z.number().min(0.2).max(20).default(2),
      /** Degrees around the subject. 0 is straight on. */
      angle: z.number().min(-80).max(80).default(0),
    })
    .prefault({}),
  actors: z.array(actorSchema).default([]),
  /** Spoken lines. The scene gets longer if the speech needs more time. */
  says: z.array(lineSchema).default([]),
  title: z.string().optional(),
  caption: z.string().optional(),
});

export const storySchema = z
  .object({
    style: z.enum(styleIds),
    format: z.enum(['landscape', 'portrait', 'square']).default('landscape'),
    seed: z.string().default('studio'),
    /** File name in public/music, or leave out for silence. */
    music: z.string().optional(),
    /** How scenes follow each other, unless a scene says otherwise. */
    enter: z.enum(enters).default('wipe'),
    narrator: z.enum(voiceList.all as [string, ...string[]]).default(voiceList.narrator),
    cast: z.array(castSchema).min(1),
    scenes: z.array(sceneSchema).min(1),
  })
  .superRefine((story, ctx) => {
    const ids = new Set(story.cast.map((c) => c.id));
    story.scenes.forEach((scene, i) => {
      const check = (id: string | undefined, where: string) => {
        if (id !== undefined && !ids.has(id)) {
          ctx.addIssue({code: 'custom', message: `Scene ${i + 1} ${where}: nobody in the cast is called "${id}"`});
        }
      };
      scene.actors.forEach((a) => check(a.who, 'actor'));
      check(scene.camera.focus, 'camera focus');
      scene.says.forEach((line) => check(line.who, 'line'));
    });
  });

export type StyleId = (typeof styleIds)[number];
export type Action = (typeof actions)[number];
export type Place = (typeof places)[number];
export type Time = (typeof times)[number];
export type Cast = z.infer<typeof castSchema>;
export type Feeling = (typeof feelings)[number];
export type Phone = z.infer<typeof phoneSchema>;
export type Actor = z.infer<typeof actorSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Story = z.infer<typeof storySchema>;
