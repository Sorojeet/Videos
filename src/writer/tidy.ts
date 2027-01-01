import {storySchema, type Story} from '../core/schema';
import {feels, type Feel, type Series, type Telling} from './brief';

/** `sample`: the page's own example, not yet anything of the viewer's. */
export type Draft = {title: string; story: Story; series?: Series; sample?: boolean};
/** What the viewer picks. Without a narrator, Claude chooses one. */
export type Look = {style: Story['style']; format: Story['format']; narrator?: Story['narrator']};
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

/** Plainer voices for when two people were given the same one. A conversation needs voices that can be told apart. */
const spares: Record<string, string[]> = {kid_boy: ['am_puck', 'am_liam'], kid_girl: ['af_sky', 'af_bella'], act_woman: ['af_sarah', 'bf_emma'], act_man: ['am_michael', 'bm_george']};
const apart = (cast: Json[], scenes: Json[]): Json[] => {
  const speakers = new Set(scenes.flatMap((s) => (s.says as Json[]).map((l) => l.who)));
  const used = new Set(cast.filter((c) => speakers.has(c.id)).map((c) => c.voice));
  const met = new Set<unknown>();
  return cast.map((c) => {
    if (!speakers.has(c.id)) return c;
    const voice = met.has(c.voice) ? (spares[String(c.voice)] ?? []).find((v) => !used.has(v)) ?? c.voice : c.voice;
    met.add(voice);
    used.add(voice);
    return {...c, voice};
  });
};

/** Turns what Claude wrote into a story the studio can play. Anything it got wrong is dropped, and the default is used. */
export const tidy = (raw: unknown, feel: Feel, look: Look, telling: Telling): Draft => {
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
    ...(telling === 'screenplay' ? {camerawork: 'gentle'} : {}),
    ...data,
    ...look,
    enter: 'cut',
    captions: 'words',
    cuts: 'quick',
    seed: slug(title),
    cast: cast.length ? (telling === 'screenplay' ? apart(cast, scenes) : cast) : [{id: 'me'}],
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

export const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Cuts a pasted story into parts of about the same length. Parts end with a sentence, and with a paragraph where one ends nearby. */
export const splitStory = (text: string, parts: number): string[] => {
  const pieces = text.trim().match(/[^.!?…।\n]*(?:[.!?…।]+["'”’)]*|\n+|$)\s*/g)?.filter(Boolean) ?? [];
  const sentences = pieces.reduce<string[]>((all, piece) => {
    const before = all.at(-1);
    // "Mr. Tovey" is one sentence, and so are "Who's there?" he said and anything without a word of its own.
    if (before !== undefined && ((/["”’]\s*$/.test(before) && /^\p{Ll}/u.test(piece)) || /\b(?:Mr|Mrs|Ms|Dr|St)\.\s*$/.test(before) || !/[\p{L}\p{N}]/u.test(piece))) all[all.length - 1] += piece;
    else all.push(piece);
    return all;
  }, []);
  const total = wordsIn(text);
  const size = total / parts;
  const ends = sentences.map(((n) => (s: string) => (n += wordsIn(s)))(0));
  const cuts: number[] = [];
  for (let k = 1; k < parts; k++) {
    // A paragraph's end is worth going a fifth of a part out of the way for.
    const cost = (i: number) => Math.abs(ends[i] - size * k) - (/\n\s*$/.test(sentences[i]) ? size / 5 : 0);
    const choices = sentences.map((_, i) => i).filter((i) => i > (cuts.at(-1) ?? -1) && i < sentences.length - 1);
    if (choices.length) cuts.push(choices.reduce((a, b) => (cost(b) < cost(a) ? b : a)));
  }
  return [...cuts, sentences.length - 1].map((end, i) => sentences.slice((cuts[i - 1] ?? -1) + 1, end + 1).join('').trim()).filter(Boolean);
};

/** The words that people say in quotes, which a screenplay must keep. */
export const quotesIn = (text: string) => [...text.matchAll(/"([^"\n]+)"|“([^”\n]+)”/g)].map((m) => m[1] ?? m[2]).join(' ');

/** How much of a pasted story was kept word for word and in order, from 0 to 1. */
export const keptOf = (source: string, narration: string): number => {
  const list = (s: string) => s.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const [a, b] = [list(source), list(narration)];
  let row = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next[j] = word === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return a.length ? row[b.length] / a.length : 1;
};

export const slug = (title: string) => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';
