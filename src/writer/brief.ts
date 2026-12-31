import example from '../../stories/it-snows-every-day.json';
import {actions, cameraMoves, deliveries, faces, feelings, hairStyles, outfits, places, sceneProps, shotSizes, soundIds, times, tones, weathers} from '../core/schema';

/** How the story writer works. Read this before writing a story by hand too. */

export const feels = {
  creepy: {name: 'Creepy mystery', music: 'musicbox.mp3', guide: 'Quietly unsettling, never gory. Everything looks cheerful and something is wrong. The answer is stranger than the question.'},
  funny: {name: 'Funny', music: 'sunny.mp3', guide: 'Deadpan and absurd. The narrator takes a silly rule completely seriously. The answer is a joke that was set up in the first line.'},
  warm: {name: 'Heartwarming', music: 'calm.mp3', guide: 'Something looks sad or odd, and turns out to be an act of love. Aim for a lump in the throat, not a lecture.'},
  brave: {name: 'Adventure', music: 'sunny.mp3', guide: 'A small person, a big problem and a ticking clock. They win by noticing something that others missed.'},
  dark: {name: 'Thriller', music: 'suspense.mp3', guide: 'Tight, breathless and close to the narrator. The danger was near them all along. Keep violence off screen.'},
} as const;
export type Feel = keyof typeof feels;

export const lengths = {
  30: {words: '75 to 90', scenes: '13 to 16'},
  60: {words: '155 to 180', scenes: '26 to 31'},
  90: {words: '230 to 260', scenes: '38 to 45'},
} as const;
export type Length = keyof typeof lengths;

const craft = `HOW THESE STORIES WORK
A narrator, usually a child, tells a complete short story in the first person over fast cuts. It is built backwards from its last line.
1. The first sentence states one strange rule about the place, as a plain fact. No greeting, no build-up. ("In my town, it snows every single day.")
2. Two or three short details follow. They sound like colour, but at least two are fair clues to the ending.
3. The narrator says who they are in about seven words, then what makes them different from everyone else.
4. They test the rule. Each try goes wrong in a more physical way: something seen, then touched, then impossible to explain.
5. A limit appears: a time, a countdown, a sound, something getting closer.
6. The turn. One line shows what is really going on, and it must explain the earlier clues, so that a second viewing feels different. Repeat an earlier clue with its real meaning ("The ground doesn't shake. Somebody shakes it.").
7. The narrator does one small, brave or human thing.
8. The last line repeats words from the opening, and now they mean something else. Stop there. No moral, no explanation.

HOW THE LINES SOUND
- Spoken by a real person: contractions, plain words, 3 to 11 words a sentence. Fragments are good.
- Concrete things only: a plastic chicken, four o'clock, forty doors. Never "something felt wrong" or "little did I know".
- Don't describe what the picture already shows. Let the picture carry the shock, and keep the line flat.
- Use "..." just before a surprise, at most five times in a story.
- Write numbers as words. Don't use emoji, brackets or stage directions in lines.
- Invent everything. No brands, no real people, and no characters or plots from films, games, books or videos.`;

const list = (values: readonly string[]) => values.join(' | ');

const format = `THE STORY FILE
Return one JSON object: {"title", "narrator", "cast": [...], "scenes": [...]}. Leave out any field you don't need.
narrator: the voice. These can act: kid_boy, kid_girl, act_woman, act_man. Always use one that fits the narrator's age.
cast item: {"id", "kind": person | robot, "height": 1 is an adult and 0.78 a child, "skin", "hair", "top", "bottom": hex colours like "#2f9c95", "hairStyle": ${list(hairStyles)}, "outfit": ${list(outfits)}, "voice": like narrator}
  At most 7. Give the narrator the brightest top, and everyone clearly different colours.
scene: one sentence of narration (sometimes two very short ones) and one shot.
  "seconds": use 1. A scene grows to fit its words. Give a silent scene 1.5 to 2.5.
  "place": ${list(places)}. village has two rows of cottages and a clock tower. kitchen and bedroom are indoors, and the kitchen table is at [0, -0.9], so people sit or stand behind it at z -1.8 or in front at z 0.5.
  "time": ${list(times)}    "weather": ${list(weathers)} (snowy has snow on the ground but none falling)
  "tone": ${list(tones)}. Start natural, then let the colour change with the story.
  "camera": {"shot": ${list(shotSizes)}, "move": ${list(cameraMoves)}, "focus": a cast id, "angle": degrees around, -40 to 40, "pitch", "roll", "lens"}
     The studio picks the side, height, lens and move of every shot by itself, to suit the feeling and to differ from the last one. So usually give only shot and focus. Ask for a move only at a big moment: crash rushes in on a shock, vertigo stretches the world behind a still face, crane opens on a new place, whip snaps to a surprise. A bang or thud sound also makes the camera jump.
     Leave out pitch (below 0 looks up), roll (lean, in degrees) and lens (24 isolates a face, 50 exaggerates depth) unless a shot depends on them.
     shot frames whoever is in the scene, or only focus if you give it. To look at a thing instead, leave out shot and give "at": [x, height, z], "distance" in metres and "height" of the camera.
  "actors": [{"who", "from": [x, z], "to": [x, z], "arrive": seconds, "travel": walk | run | back, "action": ${list(actions)}, "face": ${list(faces)}, "turn": degrees turned from face, "feel": ${list(feelings)}, "holds": phone, "size": 1, "up": 0, "blinkAt": seconds, "eyes": open | closed}]
     Give anyone asleep "eyes": "closed".
     x runs left to right and z towards the camera. Keep people within 3 metres of [0, 0] and at least 0.9 apart. "to" with "travel" moves them. face away shows their back.
     Only use a giant with people who are already outdoors. For someone indoors, put {"type": "eyewindow", "at": [0.35, -3.14]} in the bedroom, or "at": [-1.7, -3.14] in the kitchen: a giant eye looks in through the window.
     A giant beyond the hills: "from": [0, -44], "size": 24, "up": -15, seen with camera {"at": [0, 5, -8], "distance": 9, "height": 0.8}, best in snow or meadow.
  "props": [{"type": ${list(sceneProps)}, "at": [x, z], "up": metres, "scale": 1, "turn": degrees, "color"}]
  "shake": {"at", "seconds", "power": 0.5 to 3}    "clock": {"time": "6:58", "to": "6:59", "at": seconds} sets the clock tower and the radio's display, which otherwise read four o'clock and nothing. "to" and "at" are only for a clock that moves. If the story mentions a time, set it in every scene that shows a clock.
  "black": true for an empty black screen
  "sounds": [{"sound": ${list(soundIds)}, "at": seconds, "volume": 0 to 1}]. At most one in three scenes. riser goes just before a reveal, bang or thud on it.
  "says": [{"text": the narration, "feel": ${list(deliveries)}}]. feel is how the line is acted, so change it as the story turns: hushed for secrets and dread, shocked for a surprise, whisper for at most two very short lines. When two sentences feel different, make them two lines. Add "who": a cast id only when that person speaks out loud themselves, which should be rare.

HOW TO SHOOT IT
- A new shot for every sentence. Never use the same shot size twice in a row. Go wide for the rule, close for faces, extreme or low for shock.
- Keep people where they are. Someone in a room stays in that room until a shot shows them leave, or a line says they went somewhere else. Check each scene's place against the one before it for everyone in it.
- Show the clue on screen before the words explain it. Show the reveal in the widest or the closest shot of the story.
- Most scenes have 1 to 3 actors with a feel and an action that fit the line. Several smiling people doing the same thing are unsettling.
- Everything must be shown with the places, props and actions listed here. Choose a story that they can show.
- Put a silent or nearly silent scene right after the biggest reveal.`;

/** The example is sent without the settings that the studio fills in. */
const sample = JSON.stringify({title: 'It snows every day', narrator: example.narrator, cast: example.cast, scenes: example.scenes});

type Ask = {idea: string; feel: Feel; length: Length};
const wish = ({idea, feel, length}: Ask) => `THE REQUEST
Idea: ${idea.trim() || 'Surprise me. Choose something nobody would expect.'}
Mood: ${feels[feel].name}. ${feels[feel].guide}
Length: about ${length} seconds, which is ${lengths[length].words} words of narration in ${lengths[length].scenes} scenes.`;

export const pitchPrompt = (ask: Ask, seen: string[]) => `You write very short animated stories for a vertical video studio.

${craft}

The studio can show these places: ${places.join(', ')}. And these props: ${sceneProps.join(', ')}. Giants and tiny people work well.

${wish(ask)}

Think of three very different stories for this request.${seen.length ? ` Don't repeat these: ${seen.join('; ')}.` : ''}
Return only JSON: [{"title": 2 to 5 words, "opening": the first line of narration, "twist": what is really going on, in one sentence, "last": the last line of narration}]`;

export const storyPrompt = (ask: Ask, pitch?: {title: string; opening: string; twist: string; last: string}) => `You write and direct very short animated stories for a vertical video studio.

${craft}

${format}

A FINISHED EXAMPLE, for the format and the level of craft. Don't reuse its plot, people or lines.
${sample}

${wish(ask)}
${pitch ? `\nWrite this story:\nTitle: ${pitch.title}\nOpening: ${pitch.opening}\nTwist: ${pitch.twist}\nLast line: ${pitch.last}\n` : ''}
Return only the JSON object, without indentation or any text around it.`;

export const changePrompt = (story: object, change: string) => `You write and direct very short animated stories for a vertical video studio.

${craft}

${format}

THE STORY SO FAR
${JSON.stringify(story)}

THE CHANGE TO MAKE
${change}

Make that change, and keep everything it doesn't touch exactly as it is. If the change breaks a clue or the ending, repair them. Return only the whole JSON object, without indentation or any text around it.`;
