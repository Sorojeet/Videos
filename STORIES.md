# Writing a story

Read this before writing a story file. README.md has the other settings.

## How these stories work

A narrator, usually a child, tells a complete short story in the first person, calmly, one clear picture at a time. It is built backwards from its last line.
1. The first sentence states one strange rule about the place, as a plain fact. No greeting, no build-up. ("In my town, it snows every single day.")
2. Two or three short details follow. They sound like colour, but at least two are fair clues to the ending.
3. The narrator says who they are in about seven words, then what makes them different from everyone else.
4. They test the rule. Each try goes wrong in a more physical way: something seen, then touched, then impossible to explain.
5. A limit appears: a time, a countdown, a sound, something getting closer.
6. The turn. One line shows what is really going on, and it must explain the earlier clues, so that a second viewing feels different. Repeat an earlier clue with its real meaning ("The ground doesn't shake. Somebody shakes it.").
7. The narrator does one small, brave or human thing.
8. The last line repeats words from the opening, and now they mean something else. Stop there. No moral, no explanation.

## How it makes people feel it

- Fewer events, more room. Never hurry through a list of things that happened. Choose the moments that matter and stay in each one until it lands.
- Let us love someone before anything goes wrong. Show one small, warm, exact thing two people do for each other, and bring it back at the end.
- Show the feeling in what a body does: someone looks at their shoes, tucks a child in, puts a finger to their lips. Don't name the feeling.
- After a line that hurts or frightens, hold on the face and say nothing.
- Every picture must show exactly what its words say. If the line says she put a finger to her lips, that person is in the shot doing it, with "action": "hush". If no action or prop can show a line, write a different line.

## How the lines sound

- Spoken by a real person: contractions, plain words, 3 to 11 words a sentence. Fragments are good.
- Concrete things only: a plastic chicken, four o'clock, forty doors. Never "something felt wrong" or "little did I know".
- Don't describe what the picture already shows. Let the picture carry the shock, and keep the line flat.
- Use "..." just before a surprise, at most five times in a story.
- Write numbers as words. Don't use emoji, brackets or stage directions in lines.
- Invent everything. No brands, no real people, and no characters or plots from films, games, books or videos.

## The story file

Lists named in `code` are in `src/core/schema.ts`. Leave out any field you don't need.
- narrator: the voice. These can act: kid_boy, kid_girl, act_woman, act_man. Always use one that fits the narrator's age.
- cast item: {"id", "kind": person | robot, "height": 1 is an adult and 0.78 a child, "skin", "hair", "top", "bottom": hex colours like "#2f9c95", "hairStyle": one of `hairStyles`, "outfit": one of `outfits`, "voice": like narrator}
  - At most 7. Give the narrator the brightest top, and everyone clearly different colours.
- scene: one sentence of narration (sometimes two very short ones) and one shot.
  - "seconds": use 1. A scene grows to fit its words. Give a silent scene 1.5 to 2.5.
  - "linger": quiet seconds held after the words, 0.2 to 1.5. Use 0.3 for most shots, and 0.8 or more after a line that has to sink in.
  - "place": one of `places`. village has two rows of cottages and a clock tower. kitchen and bedroom are indoors, and the kitchen table is at [0, -0.9], so people sit or stand behind it at z -1.8 or in front at z 0.5.
  - "time": one of `times`
  - "weather": one of `weathers` (snowy has snow on the ground but none falling)
  - "tone": one of `tones`. Start natural, then let the colour change with the story.
  - "camera": {"shot": one of `shotSizes`, "move": one of `cameraMoves`, "focus": a cast id, "angle": degrees around, -40 to 40, "pitch", "roll", "lens"}
    - The studio picks the side, height, lens and move of every shot by itself, to suit the feeling and to differ from the last one. So usually give only shot and focus. Ask for a move only at a big moment: crash rushes in on a shock, vertigo stretches the world behind a still face, crane opens on a new place, whip snaps to a surprise. A bang or thud sound also makes the camera jump.
    - Leave out pitch (below 0 looks up), roll (lean, in degrees) and lens (24 isolates a face, 50 exaggerates depth) unless a shot depends on them.
    - shot frames whoever is in the scene, or only focus if you give it. To look at a thing instead, leave out shot and give "at": [x, height, z], "distance" in metres and "height" of the camera.
  - "actors": [{"who", "from": [x, z], "to": [x, z], "arrive": seconds, "travel": walk | run | back, "action": one of `actions`, "face": one of `faces`, "turn": degrees turned from face, "feel": one of `feelings`, "holds": phone, "size": 1, "up": 0, "blinkAt": seconds, "eyes": open | closed}]
    - hush puts one finger to the lips. pinch pinches their own arm. tuck bends down to pull the covers up over someone. lookdown stares at their own shoes. reach puts a hand out in front.
    - wavehand holds up the hand of the nearest person and waves it for them. Put the two 1.15 apart, facing the same way, the helper 0.3 behind. The other person can do anything calm, such as idle or laugh.
    - lie is lying in bed under the covers, in the bedroom only. The studio puts anyone who lies or sits on the bed or the nearest chair. The bed is on the left, so stand someone beside it at [-0.55, -1.75], turned -80.
    - rouse shakes someone awake: stand beside the bed, as for tuck, with the sleeper in it. Show them waking in the next shot.
    - Give anyone asleep "action": "lie" and "eyes": "closed".
    - x runs left to right and z towards the camera. Keep people within 3 metres of [0, 0] and at least 0.9 apart. "to" with "travel" moves them. face away shows their back.
    - Only use a giant with people who are already outdoors. For someone indoors, put {"type": "eyewindow", "at": [0.35, -3.14]} in the bedroom, or "at": [-1.7, -3.14] in the kitchen: a giant eye looks in through the window.
    - A giant beyond the hills: "from": [0, -44], "size": 24, "up": -15, seen with camera {"at": [0, 5, -8], "distance": 9, "height": 0.8}, best in snow or meadow.
  - "props": [{"type": one of `sceneProps`, "at": [x, z], "up": metres, "scale": 1, "turn": degrees, "color"}]
  - "earth": {"size": degrees wide, 9 far off to 40 huge, "to": the size it swells to, "at": seconds, "seconds": how long that takes, "up": 17, "side": 0} hangs the Earth in the sky ahead, best on the moon. "eye": true gives it a giant's lids and lashes (size 18 to 24 shows them all), and "blinkAt" and "blinkFor" shut them. Give it in every shot that looks towards it: people see it when they face away. Leave it out of shots of faces, which look the other way.
  - "shake": {"at", "seconds", "power": 0.5 to 3}
  - "clock": {"time": "6:58", "to": "6:59", "at": seconds} sets the clock tower and the radio's display, which otherwise read four o'clock and nothing. "to" and "at" are only for a clock that moves. If the story mentions a time, set it in every scene that shows a clock.
  - "hush": true drops the music to a murmur for that scene. Use it from the shock until the danger eases, at most once a story.
  - "opens": the second at which a door added with props swings open, full of light. Put the person in front of it at 1.4 metres, facing away.
  - "title": big words at the top, for the name of a part. A new line starts a new row.
  - "black": true for an empty black screen
  - "sounds": [{"sound": one of `soundIds`, "at": seconds, "volume": 0 to 1}]. At most one in three scenes. riser goes just before a reveal, bang or thud on it. Always give a sound its usual volume, so every video has the same balance: the `usual` in `src/core/sounds.json`.
  - "says": [{"text": the narration, "feel": one of `deliveries`}]. feel is how the line is acted, so change it as the story turns: hushed for secrets and dread, shocked for a surprise, whisper for at most two very short lines. When two sentences feel different, make them two lines. Add "who": a cast id only when that person speaks out loud themselves, which should be rare.

## How to shoot it

- A new shot for every sentence. Never use the same shot size twice in a row. Go wide for the rule, close for faces, extreme or low for shock.
- Keep people where they are. Someone in a room stays in that room until a shot shows them leave, or a line says they went somewhere else. Check each scene's place against the one before it for everyone in it.
- One action per shot. "I ran home and shook Dad awake" is two shots. If the picture already shows it, cut the words.
- Show the clue on screen before the words explain it. Show the reveal in the widest or the closest shot of the story.
- Most scenes have 1 to 3 actors with a feel and an action that fit the line. Several smiling people doing the same thing are unsettling.
- Everything must be shown with the places, props and actions listed here. Choose a story that they can show.
- Put a silent or nearly silent scene right after the biggest reveal.
