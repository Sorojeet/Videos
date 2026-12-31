import {storySchema, type Story} from '../core/schema';
import {feels, type Feel, type Series} from './brief';

export type Draft = {title: string; story: Story; series?: Series};
type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Finds the JSON in an answer, with or without a code fence or words around it. */
export const readJson = (text: string): unknown => {
  const from = text.search(/[[{]/);
  const to = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (from < 0 || to < from) throw new Error('no JSON');
  return JSON.parse(text.slice(from, to + 1));
};

/** What Claude means to happen in the parts still to come. */
export const planOf = (raw: unknown) => (isObject(raw) && typeof raw.plan === 'string' ? raw.plan : '');
export const narrationOf = (story: Story) => story.scenes.flatMap((s) => s.says).map((l) => l.text).join(' ');

/** Turns what Claude wrote into a story the studio can play. Anything it got wrong is dropped, and the default is used. */
export const tidy = (raw: unknown, feel: Feel, style: Story['style']): Draft => {
  if (!isObject(raw)) throw new Error('not a story');
  const data = structuredClone(raw);
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Untitled story';
  delete data.title;
  delete data.plan;
  const cast = Array.isArray(data.cast) ? data.cast.filter(isObject) : [];
  const ids = new Set(cast.map((c) => c.id));
  const scenes = (Array.isArray(data.scenes) ? data.scenes.filter(isObject) : []).map((scene): Json => {
    const known = (v: unknown) => (Array.isArray(v) ? v.filter((a) => isObject(a) && ids.has(a.who)) : []);
    const camera = isObject(scene.camera) ? {...scene.camera} : {};
    if (!ids.has(camera.focus)) delete camera.focus;
    // An unknown speaker becomes the narrator.
    const says = (Array.isArray(scene.says) ? scene.says : []).filter(isObject).map(({who, ...line}) => (ids.has(who) ? {who, ...line} : line));
    return {...scene, seconds: typeof scene.seconds === 'number' ? scene.seconds : 1, linger: typeof scene.linger === 'number' ? scene.linger : 0.3, actors: known(scene.actors), camera, says};
  });
  let story: unknown = {
    music: feels[feel].music,
    narratorPace: 0.86,
    ...data,
    style,
    format: 'portrait',
    enter: 'cut',
    captions: 'words',
    cuts: 'quick',
    seed: slug(title),
    cast: cast.length ? cast : [{id: 'me'}],
    scenes,
  };
  for (let tries = 0; tries < 200; tries++) {
    const result = storySchema.safeParse(story);
    if (result.success) return {title, story: result.data};
    const path = result.error.issues[0].path as (string | number)[];
    if (path.length === 0) break;
    story = without(story, path);
  }
  throw new Error('not a story');
};

/** Removes a bad value. If it is already missing, whatever needed it goes instead. */
const without = (root: unknown, path: (string | number)[]): unknown => {
  const copy = structuredClone(root);
  for (let depth = path.length; depth > 0; depth--) {
    const parent = path.slice(0, depth - 1).reduce<unknown>((v, k) => (v as Json | undefined)?.[k], copy);
    const key = path[depth - 1];
    if (Array.isArray(parent) && Number(key) < parent.length) {
      parent.splice(Number(key), 1);
      return copy;
    }
    if (isObject(parent) && key in parent) {
      delete parent[key];
      return copy;
    }
  }
  return copy;
};

export const slug = (title: string) => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';
