import {isIndoors} from '../core/places';
import type {Line, Scene, Story} from '../core/schema';

/** Reads a story as a screenplay: headings, action, and who says what, and how. */

const manners: Record<Line['feel'], string> = {plain: '', warm: 'warmly', excited: 'excited', proud: 'proudly', shocked: 'shocked', scared: 'scared', sad: 'sadly', hushed: 'quietly', whisper: 'whispering'};

/** Stories that a narrator tells have no directions, and are shown as plain lines. */
export const isScreenplay = (story: Story) => story.scenes.some((s) => s.directions || s.heading);

/** The heading above a shot, or '' while the same scene goes on. */
export const headingOf = (story: Story, i: number): string => {
  const [scene, before] = [story.scenes[i], story.scenes[i - 1]] as [Scene, Scene | undefined];
  if (scene.black) return '';
  if (scene.heading) return scene.heading.toUpperCase();
  if (before && !before.black && before.place === scene.place && before.time === scene.time) return '';
  return `${isIndoors(scene.place) ? 'INT.' : 'EXT.'} ${scene.place} - ${scene.time}`.toUpperCase();
};

/** What we see in a shot. */
export const directionsOf = (scene: Scene) => scene.directions ?? (scene.black ? 'Black screen.' : '');

const nameOf = (story: Story, id: string) => (story.cast.find((c) => c.id === id)?.name ?? id).toUpperCase();

/** The name above a line, and how it is said. */
export const cueOf = (story: Story, scene: Scene, line: Line): {name: string; manner: string} => {
  const manner = manners[line.feel];
  if (line.who === undefined) {
    // Voice-over in the voice of one of the people is that person, telling their own story.
    const teller = story.cast.find((c) => c.voice === story.narrator);
    return {name: `${teller ? nameOf(story, teller.id) : 'NARRATOR'} (V.O.)`, manner};
  }
  const seen = !scene.black && line.effect !== 'phone' && line.effect !== 'door' && scene.actors.some((a) => a.who === line.who);
  return {name: `${nameOf(story, line.who)}${seen ? '' : line.effect === 'phone' ? ' (ON PHONE)' : ' (O.S.)'}`, manner};
};

/** The whole script as plain text, laid out as screenplays are. */
export const scriptText = (title: string, story: Story): string => {
  const blocks = story.scenes.flatMap((scene, i) => [
    headingOf(story, i),
    directionsOf(scene),
    ...scene.says.map((line) => {
      const {name, manner} = cueOf(story, scene, line);
      return [`${' '.repeat(20)}${name}`, ...(manner ? [`${' '.repeat(15)}(${manner})`] : []), `${' '.repeat(10)}${line.text}`].join('\n');
    }),
  ]);
  return `${[title.toUpperCase(), ...blocks].filter(Boolean).join('\n\n')}\n`;
};
