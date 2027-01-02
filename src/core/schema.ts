import {z} from 'zod';
import sounds from './sounds.json';
import voiceList from './voices.json';

export const styleIds = ['lowpoly', 'blocky', 'clay', 'toon', 'pixel', 'flat', 'paper', 'sketch', 'noir', 'toybox'] as const;
export const actions = ['idle', 'walk', 'run', 'wave', 'jump', 'dance', 'cheer', 'talk', 'sit', 'reach', 'tremble', 'laugh', 'point', 'brace', 'lookup', 'knock', 'hush', 'pinch', 'lie', 'tuck', 'lookdown', 'wavehand', 'rouse'] as const;
export const places = ['meadow', 'city', 'beach', 'snow', 'moon', 'bedroom', 'village', 'kitchen', 'rooftop'] as const;
export const times = ['day', 'sunset', 'night'] as const;
export const weathers = ['clear', 'snowy', 'snowing', 'rain'] as const;
export const tones = ['natural', 'golden', 'bleak', 'cold', 'dread'] as const;
export const shotSizes = ['wide', 'full', 'medium', 'close', 'extreme', 'low', 'overhead'] as const;
export const hairStyles = ['short', 'messy', 'long', 'bun', 'cap', 'none'] as const;
export const outfits = ['plain', 'hoodie', 'coat'] as const;
/** Props a scene can add to its place. */
export const sceneProps = [
  'tree', 'pine', 'palm', 'rock', 'bush', 'flower', 'house', 'cottage', 'building', 'lamp', 'mountain', 'snowman', 'umbrella', 'rocket',
  'clocktower', 'glasswall', 'snowglobe', 'table', 'chair', 'radio', 'tv', 'box', 'button', 'car', 'mailbox', 'sign', 'food', 'door', 'plant', 'eyewindow',
  'tomb', 'minaret', 'watertank', 'stringlights',
] as const;
/** arc: swings round while closing in. crane: sweeps down from above. truck: slides past. whip: snaps round to the subject. crash: rushes in. vertigo: the background stretches away behind a still face. */
export const cameraMoves = ['static', 'push', 'pull', 'orbit', 'pan', 'rise', 'follow', 'arc', 'crane', 'truck', 'whip', 'crash', 'vertigo'] as const;
export const faces = ['camera', 'left', 'right', 'away'] as const;
export const feelings = ['happy', 'calm', 'scared', 'sinister', 'shocked', 'sad'] as const;
export const voiceEffects = ['none', 'door', 'phone', 'echo'] as const;
/** How a line is acted. Only the acted voices (act_) and the Hindi ones (hi_) can do it. */
export const deliveries = ['plain', 'warm', 'excited', 'proud', 'shocked', 'scared', 'sad', 'hushed', 'whisper'] as const;
export const enters = ['wipe', 'fade', 'cut'] as const;
export const soundIds = Object.keys(sounds) as [SoundId, ...SoundId[]];
export type SoundId = keyof typeof sounds;
/** Background sounds, made by scripts/make-ambience.mjs. */
export const ambiences = ['breeze', 'wind', 'waves', 'traffic', 'birds', 'crickets', 'rain', 'raininside', 'room', 'fridge', 'space'] as const;
export type AmbienceId = (typeof ambiences)[number];
export const formats = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080],
} as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #ff8800');
const clockTime = z.string().regex(/^([1-9]|1[0-2]):[0-5][0-9]$/, 'Use a time like 6:58');
/** Ground position in metres: x is left/right, z is towards the camera. */
const spot = z.tuple([z.number(), z.number()]);

export const castSchema = z.object({
  id: z.string(),
  kind: z.enum(['person', 'robot']).default('person'),
  skin: hex.default('#f0b48a'),
  hair: hex.default('#4a2c20'),
  hairStyle: z.enum(hairStyles).default('short'),
  outfit: z.enum(outfits).default('plain'),
  top: hex.default('#ff6b4a'),
  bottom: hex.default('#2f4b7c'),
  height: z.number().min(0.4).max(2).default(1),
  /** Voice for this character's lines. hi_ voices speak Hindi, written in Hindi letters. */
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
  /** How the line is acted, by a voice that can act. */
  feel: z.enum(deliveries).default('plain'),
  /** Shown instead of the spoken words. Use "" for no subtitle. */
  subtitle: z.string().optional(),
});

export const actorSchema = z.object({
  who: z.string(),
  /** 1 is life size. 15 is a giant who can lean over a village. */
  size: z.number().min(0.05).max(40).default(1),
  /** Metres above the ground, or below it: a giant at -8 only shows from the chest up. */
  up: z.number().min(-40).max(40).default(0),
  from: spot.default([0, 0]),
  /** If set, the actor travels here first, then does `action`. */
  to: spot.optional(),
  travel: z.enum(['walk', 'run', 'back']).default('walk'),
  /** Seconds into the scene when the actor gets to `to`. Default: the end of the scene. */
  arrive: z.number().positive().optional(),
  action: z.enum(actions).default('idle'),
  face: z.enum(faces).default('camera'),
  /** Degrees turned from `face`, positive to the right of the picture. */
  turn: z.number().min(-180).max(180).optional(),
  feel: z.enum(feelings).default('happy'),
  /** closed: asleep, or not looking. */
  eyes: z.enum(['open', 'closed']).default('open'),
  /** A slow, deliberate blink at this second. */
  blinkAt: z.number().min(0).optional(),
  holds: z.enum(['nothing', 'phone']).default('nothing'),
  /** Height of what they sit or lie on, in metres. The studio finds the nearest bed or chair by itself. */
  seat: z.number().min(0).max(3).optional(),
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

export const scenePropSchema = z.object({
  type: z.enum(sceneProps),
  at: spot,
  /** Metres above the ground. */
  up: z.number().min(-5).max(30).default(0),
  scale: z.number().min(0.05).max(12).default(1),
  /** Degrees. */
  turn: z.number().min(-360).max(360).default(0),
  color: hex.optional(),
});

export const sceneSchema = z.object({
  seconds: z.number().min(0.5).max(120),
  place: z.enum(places).default('meadow'),
  time: z.enum(times).default('day'),
  /** snowy: snow lies on the ground, but none is falling. */
  weather: z.enum(weathers).default('clear'),
  /** Colours the whole picture: golden for warmth, bleak and cold as hope fades, dread for the worst moment. */
  tone: z.enum(tones).default('natural'),
  /** What the clock tower and the radio's display read. `to` is the time they change to, at second `at`. */
  clock: z.object({time: clockTime, to: clockTime.optional(), at: z.number().min(0).default(0.5)}).optional(),
  /** Earth hangs in the sky ahead, in place of the sun. Sizes are how many degrees wide it looks: 9 is far off, 40 fills a tall frame. `to` is the size it swells to, from second `at`. `eye` shows the lids and lashes of the giant it belongs to, which close at `blinkAt` for `blinkFor` seconds. */
  earth: z.object({size: z.number().min(1).max(90).default(9), to: z.number().min(1).max(90).optional(), at: z.number().min(0).default(0), seconds: z.number().min(0.05).default(1), up: z.number().min(-20).max(80).default(17), side: z.number().min(-60).max(60).default(0), eye: z.boolean().default(false), blinkAt: z.number().min(0).optional(), blinkFor: z.number().min(0.05).max(5).default(0.25)}).optional(),
  /** Moons, in place of the usual one. `size` is how many degrees wide it looks: 5 is far off, 16 is huge. `up` and `side` are where it hangs, in degrees. From second `bleedAt` it turns red and runs, over `bleedFor` seconds. */
  moons: z.array(z.object({size: z.number().min(1).max(60).default(7), up: z.number().min(-20).max(80).default(18), side: z.number().min(-70).max(70).default(0), bleedAt: z.number().min(0).optional(), bleedFor: z.number().min(0.1).max(20).default(3)})).default([]),
  /** The sky flashes, and for `seconds` a second city hangs upside down above this one. */
  rift: z.object({at: z.number().min(0), seconds: z.number().min(0.1).max(10).default(0.7)}).optional(),
  /** The ground shakes. Power 1 is a rumble you feel, 3 throws people about. */
  shake: z.object({at: z.number().min(0).default(0), seconds: z.number().min(0.1).default(1), power: z.number().min(0).max(4).default(1)}).optional(),
  /** Things to add to the place. */
  props: z.array(scenePropSchema).default([]),
  /** Something extra in the sky, in every style. */
  sky: z.enum(['plain', 'fireworks']).default('plain'),
  /** Indoors at night. on: lamp lit. low: lamp off, light under the door. out: power cut. */
  lights: z.enum(['on', 'low', 'out']).default('on'),
  /** Second at which the power fails. */
  lightsOutAt: z.number().min(0).optional(),
  /** Someone's feet block the light under the door. */
  visitor: z.boolean().default(false),
  /** Second at which a door added with `props` swings open, letting out light. */
  opens: z.number().min(0).optional(),
  /** Quiet seconds to hold the picture after the last word, so that a moment can be felt. */
  linger: z.number().min(0).max(6).default(0),
  /** Show nothing but black and any words. The music stops too. */
  black: z.boolean().default(false),
  /** The music drops to a murmur for this scene, so a small sound or a shock can land. */
  hush: z.boolean().default(false),
  /** How this scene starts. Default: the story's `enter`. */
  enter: z.enum(enters).optional(),
  sounds: z.array(z.object({sound: z.enum(soundIds), at: z.number().min(0).default(0), volume: z.number().min(0).max(1).default(1)})).default([]),
  /** Background sounds for this scene, in place of the ones its place, time and weather bring. Use [] for none. */
  ambience: z.array(z.enum(ambiences)).optional(),
  phone: phoneSchema.optional(),
  /** The shot is what a video call shows: the other person's name, and how long the call has lasted when the scene opens. `flips`: the scene opens as they turn their camera round. */
  call: z.object({name: z.string(), since: z.string().regex(/^[0-9]{1,2}:[0-5][0-9]$/, 'Use minutes and seconds like 12:40').default('0:00'), flips: z.boolean().default(false)}).optional(),
  camera: z
    .object({
      move: z.enum(cameraMoves).default('push'),
      /** A ready-made framing of the subject. It sets the distance and height, so those are ignored. */
      shot: z.enum(shotSizes).optional(),
      /** Cast id to look at. Default: the middle of everyone in the scene. */
      focus: z.string().optional(),
      /** An exact point to look at instead: x, height, z. */
      at: z.tuple([z.number(), z.number(), z.number()]).optional(),
      distance: z.number().min(0.8).max(60).default(8),
      height: z.number().min(0.1).max(60).default(2),
      /** Degrees around the subject. 0 is straight on. */
      angle: z.number().min(-180).max(180).default(0),
      /** Degrees the camera looks down on the subject. Below 0 it looks up at them. Replaces `height`. */
      pitch: z.number().min(-40).max(85).optional(),
      /** Degrees the camera leans to one side, for unease. */
      roll: z.number().min(-30).max(30).optional(),
      /** Degrees the lens sees from top to bottom: 24 flattens and isolates a face, 50 exaggerates depth. The subject stays the same size. */
      lens: z.number().min(15).max(75).optional(),
      /** How much the camera sways as if held by hand. 1 is noticeable. */
      drift: z.number().min(0).max(4).optional(),
      /** Film this shot exactly as written, with no choices made by the studio. */
      hold: z.boolean().default(false),
    })
    .prefault({}),
  actors: z.array(actorSchema).default([]),
  /** Spoken lines. The scene gets longer if the speech needs more time. */
  says: z.array(lineSchema).default([]),
  title: z.string().optional(),
  /** pop: words bounce in at the top. film: wide letters fade in slowly in the middle, for a serious film. */
  titleStyle: z.enum(['pop', 'film']).default('pop'),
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
    /** lines: a subtitle that fills in. words: one big word at a time, as it is spoken. */
    captions: z.enum(['lines', 'words']).default('lines'),
    /** dynamic: the studio picks a side, height, lens and move for every shot. gentle: one plain move per shot, chosen for what it means. steady: shots are filmed exactly as written. */
    camerawork: z.enum(['dynamic', 'gentle', 'steady']).default('dynamic'),
    /** quick: scenes end as soon as their words do, for a story told in fast cuts. */
    cuts: z.enum(['roomy', 'quick']).default('roomy'),
    narrator: z.enum(voiceList.all as [string, ...string[]]).default(voiceList.narrator),
    /** Talking speed of the narrator. 1 is brisk, 0.85 gives a story time to sink in. */
    narratorPace: z.number().min(0.5).max(2).default(1),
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
export type Weather = (typeof weathers)[number];
export type Tone = (typeof tones)[number];
export type SceneProp = z.infer<typeof scenePropSchema>;
export type Time = (typeof times)[number];
export type Cast = z.infer<typeof castSchema>;
export type Feeling = (typeof feelings)[number];
export type Moon = z.infer<typeof sceneSchema>['moons'][number];
export type Call = NonNullable<z.infer<typeof sceneSchema>['call']>;
export type Phone = z.infer<typeof phoneSchema>;
export type Actor = z.infer<typeof actorSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Story = z.infer<typeof storySchema>;
