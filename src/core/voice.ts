import recordings from '../voices.json';
import {clamp} from './math';
import type {Scene, Story} from './schema';

type Recording = {
  file: string;
  seconds: number;
  /** Second at which each word starts. */
  words: number[];
  /** How open the mouth is, 0 to 1, 30 times a second. */
  mouth: number[];
};

export type SpokenLine = {who?: string; text: string; start: number; end: number; file?: string; words?: number[]; mouth?: number[]; subtitle?: string};
export type SpokenScene = Scene & {lines: SpokenLine[]};

/** Must match keyOf in scripts/voices.mjs. */
const keyOf = (voice: string, pace: number, text: string, effect: string, feel: string) => `2|${voice}|${pace}|${text}${effect === 'none' ? '' : `|${effect}`}${feel === 'plain' ? '' : `|feel:${feel}`}`;

/** Places every spoken line in time, and makes scenes long enough to hold them. */
export const voiced = (story: Story): Omit<Story, 'scenes'> & {scenes: SpokenScene[]} => ({
  ...story,
  scenes: story.scenes.map((scene) => {
    const quick = story.cuts === 'quick';
    let next = quick ? 0 : 0.15;
    const lines = scene.says.map((line): SpokenLine => {
      const speaker = story.cast.find((c) => c.id === line.who);
      const key = keyOf(speaker?.voice ?? story.narrator, speaker ? speaker.pace : story.narratorPace, line.text, line.effect, line.feel);
      const found = (recordings as Record<string, Recording>)[key];
      const start = line.at ?? next + line.pause * (quick ? 0.35 : 1);
      // Not recorded yet: hold roughly the right amount of time, in silence.
      const end = start + (found?.seconds ?? line.text.split(/\s+/).length * 0.36 + 0.3);
      next = end;
      return {who: line.who, text: line.text, subtitle: line.subtitle, start, end, file: found?.file, words: found?.words, mouth: found?.mouth};
    });
    return {...scene, lines, seconds: Math.max(scene.seconds, ...lines.map((l) => l.end + (quick ? 0.05 : 0.6) + scene.linger))};
  }),
});

/** undefined means this actor has no lines here, so their action decides. */
export const mouthAt = (lines: SpokenLine[], who: string, t: number) => {
  const own = lines.filter((l) => l.who === who);
  if (own.length === 0) return undefined;
  const line = own.find((l) => t >= l.start && t < l.end);
  if (!line) return 0;
  if (!line.mouth) return clamp(0.45 + Math.sin(t * 17) * 0.4);
  return line.mouth[Math.floor((t - line.start) * 30)] ?? 0;
};

/** The subtitle to show now, and when it should be gone. */
export const activeLine = (scene: SpokenScene, t: number) => {
  const i = scene.lines.findLastIndex((l) => l.start <= t);
  if (i < 0) return undefined;
  const line = scene.lines[i];
  const following = scene.lines[i + 1]?.start ?? scene.seconds;
  const until = Math.min(line.end + 0.6, following);
  return t < until ? {...line, until} : undefined;
};
