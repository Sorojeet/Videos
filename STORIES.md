# Writing a story

Read this before writing a story file. README.md has the other settings.

The style decides how a video is made:

| Style | How to make it |
| --- | --- |
| `blocky`, `toybox` | A narrated story. Skip the eight steps and go to "Narrated stories". |
| every other style | A film, made in the eight steps. |

If Sorojeet doesn't name a style, make a film, and choose from the other styles in step 4. If Sorojeet asks for narration in one of those styles, use "Narrated stories" for it.

# Films

A film is made in the eight steps below, in this order. Sorojeet chose this method on 1 January 2027, from pages 1 to 10 of a guide to one-minute films, and asked for it to be dynamic. So the steps stay the same, but everything inside them is decided afresh for each story: length, number of shots, sizes, moves, pace, look and cast. Two films in a row should not feel alike.

Write steps 1 to 5 in `stories/<name>.md`, next to the story file, before you write any JSON. Keep the two in step when either changes.

## The eight steps

### 1. Story: one person, one place, one change

- Pick something tiny enough for the time. "Two kingdoms at war" is too big. One letter that was never sent is right.
- Say it in one sentence: **who**, **does what**, and **the surprise**. If one sentence can't hold it, the film can't either, so make the story smaller.
- If Sorojeet gives an idea, write the sentence and carry on. If there is no clear idea yet, ask five questions about it, one at a time, then offer ten one-sentence versions, each with a person, an action and a surprise.
- Use a second person or place only when the surprise needs it.
- Invent the story. The guide's own film, about a lighthouse keeper, is an example and not ours to remake.

### 2. Script: one page at most

One page is about one minute. Write a heading for each place (`EXT. MOON - NIGHT`), then what happens there.

- Write only what we can see or hear.
- Cut every line that explains a feeling. "He feels lonely" can't be filmed. "He sets out two cups" can.
- Keep one line of speech, or none. A character says it, not a narrator.
- Check that the places, props and actions listed in "The story file" can show every line. If they can't, change the line.

### 3. Shot list: one row for each shot

| # | What we see | Size | Move | Seconds |
| --- | --- | --- | --- | --- |
| 1 | A robot finds a door standing alone on the moon | wide | push | 5 |

- One action a shot. Two actions are two shots.
- The size answers a question. `wide`: where are we? Use it to open and to end. `medium`: what are they doing? Use it for most of the action. `close`: what do they feel? Save it for the big moment.
- Let the sizes follow the feeling. Starting wide, getting closer as hope or fear grows, then going wide again is one good shape, not a rule.
- One move a shot, never two, and each move means something. `push`: the feeling grows. `pull`: we see how alone they are. `follow`: we go with them. `static`: we have to look.
- Those four carry most films. In a lively one, also use `whip`, `crash`, `crane`, `arc`, `truck` or `vertigo`, each at a moment that earns it.

Let the story set the pace. These are starting points, not limits:

| The story is | Shots a minute | Length of a shot | `camerawork` |
| --- | --- | --- | --- |
| quiet or sad | 7 to 9 | 5 to 9 seconds | `gentle` |
| warm, curious or tense | 9 to 14 | 3 to 7 seconds | `dynamic` |
| funny, or a chase | 14 to 24 | 1.5 to 5 seconds | `dynamic` |

Start from `dynamic`, and use `gentle` only for a film that is quiet all the way through. Vary the lengths inside a film too: shorter as it builds, then one long still shot for the surprise.

A minute is the usual length. A smaller idea can be shorter. For a bigger one, make up to three parts, each with its own sentence and its own surprise.

### 4. Look: chosen once

- Choose the style (any except `blocky` and `toybox`), time, weather, tone and about six colours together, to suit the feeling. The same shot in cold fog is a ghost story, and at red sunset it is an adventure.
- Write the look as one sentence in the plan, and use it in every shot. Change it only if that change is the surprise.
- Pick it for this story. Don't reuse the last film's look out of habit.

### 5. Character: one design, locked

- Write four facts that anyone would recognise them by, such as hair, coat, colours and height. Use only what `cast` offers.
- Put them in `cast` once. For a story in parts, copy that entry without changing it.
- Look at them from the front, the side and the back before filming: three shots with `face` set to `camera`, `left` and `away`.

Steps 6 to 8 stand in for pages 11 to 20 of the guide, which are missing. Only their titles come from the guide. Their contents are adapted from [an article on making a one-minute film](https://voyager.so/blog/how-to-make-an-ai-short-film), which Sorojeet agreed to on 1 January 2027, and from how the studio works. If the real pages turn up, replace these three steps with them. The article's film is also about a lighthouse keeper, and it isn't ours to remake either.

### 6. Clips: a still first, then movement

- Write the story file, then run `npm run sheet -- <name> --moments=2`. It draws the first and last frame of every shot. Check both against the shot list, and get the first frames right before anything else, because each one has to work as a picture.
- When a place comes back, give it the same props in the same spots, and keep the look the same.
- Once a still is right, change only what moves: `to`, `arrive`, `action` and the camera `move`. Check it with `npm run sheet -- <name> --scenes=3 --moments=4`.
- If a shot still doesn't work, don't keep adjusting it. Keep the part that works, and split the rest into two simpler shots, such as the hands and then the face.
- Let each shot run up to a second longer than the shot list says. Step 8 trims it. Set `arrive` on anyone who travels, so that trimming doesn't change their speed.

### 7. Sound: voice, effects, music

Build it in layers, in this order:

1. **Voice.** Record the line if there is one, and check its words as CLAUDE.md says. Time the shot around it: a beat before the line, and a beat after.
2. **Effects.** Add a sound for an action we see, at the second it happens and at its usual volume. Leave the other shots alone.
3. **Music.** Choose it last, after a rough cut (`npm run render -- <name> --draft`), to suit the film as it turned out. Use `hush` where the film should go quiet. The studio already lowers music and effects under speech.

Under all three, the studio runs the sound of each place, such as waves or wind, straight through the cuts. Change it only for a reason: give a scene its own `ambience` when the story needs a different sound, or `[]` when it needs silence. With so little talking, a film can often go without music and let the place be heard.

### 8. Cut: shorter than you think

- Trim the start and end of every shot until it holds only what it needs. Then take out any shot the film works without.
- Join shots with hard cuts. Keep fades for the opening and the end: `"enter": "fade"` on the second scene after a short `black` one, and on a closing `black` scene.
- A title card is optional: a closing `black` scene of 2 to 4 seconds with a `title`. Black stops the music, so if the music should carry on, put the `title` over the last shot.
- Check the film once without sound: is the story clear from the pictures alone, and does the light or place jump where it shouldn't? Then check it once without the picture: is every sound in time, and is every word clear?
- Fix what those two passes show, then render it in full.

## The shot list as settings

- Give each row its own scene. Set `seconds` to the length in the list, `camera.shot` to the size and `camera.move` to the move. Use `"enter": "cut"` for the story.
- The studio treats `push` as "you choose". To be sure of a push, add `"hold": true` to that camera, and set its `angle` yourself. Every other move is used as written.
- The studio still picks the side, height and lens of each shot, unless it has `hold`.
- Give the one spoken line a `who`, and a voice as under "narrator" below.

# Films and narrated stories

## How it makes people feel it

- Fewer events, more room. Never hurry through a list of things that happened. Choose the moments that matter and stay in each one until it lands.
- Let us love someone before anything goes wrong. Show one small, warm, exact thing two people do for each other, and bring it back at the end.
- Show the feeling in what a body does: someone looks at their shoes, tucks a child in, puts a finger to their lips. Don't name the feeling.
- After a line that hurts or frightens, hold on the face and say nothing.
- Every picture must show exactly what its words say. If the line says she put a finger to her lips, that person is in the shot doing it, with "action": "hush". If no action or prop can show a line, write a different line.

## The story file

Lists named in `code` are in `src/core/schema.ts`. Leave out any field you don't need.
- narrator: the voice, for narrated stories. Use one Sorojeet chose: af_heart_bella (American woman), am_michael_fenrir or am_puck (American men). When the story needs a child's voice, use kid_girl or kid_boy, and kid_girl_2 or kid_boy_2 for a second child. None of these act a feel, so let the words and punctuation carry it. When a line must be whispered or cried use act_woman or act_man, which do act the feel. The voice has to fit the narrator's age.
- cast item: {"id", "kind": person | robot, "height": 1 is an adult and 0.78 a child, "skin", "hair", "top", "bottom": hex colours like "#2f9c95", "hairStyle": one of `hairStyles`, "outfit": one of `outfits`, "voice": like narrator}
  - At most 7. Give the narrator the brightest top, and everyone clearly different colours.
- scene: one shot. In a narrated story, also one sentence of narration (sometimes two very short ones).
  - "seconds": the length in the shot list. In a narrated story use 1, because a scene grows to fit its words, and give a silent scene 1.5 to 2.5.
  - "linger": quiet seconds held after the words, 0.2 to 1.5. In a narrated story, use 0.3 for most shots, and 0.8 or more after a line that has to sink in.
  - "place": one of `places`. village has two rows of cottages and a clock tower. rooftop is a flat roof above old Delhi: keep people between z -3.6 and 1, and the city is behind them. kitchen and bedroom are indoors, and the kitchen table is at [0, -0.9], so people sit or stand behind it at z -1.8 or in front at z 0.5.
  - "time": one of `times`
  - "weather": one of `weathers` (snowy has snow on the ground but none falling)
  - "tone": one of `tones`. It is part of the look, so keep it. In a narrated story it can start natural and change with the story.
  - "camera": {"shot": one of `shotSizes`, "move": one of `cameraMoves`, "focus": a cast id, "angle": degrees around, -40 to 40, "pitch", "roll", "lens"}
    - The studio picks the side, height, lens and move of every shot by itself, to suit the feeling and to differ from the last one. In a film, give the size and move from the shot list. In a narrated story, usually give only shot and focus, and ask for a move only at a big moment: crash rushes in on a shock, vertigo stretches the world behind a still face, crane opens on a new place, whip snaps to a surprise. A bang or thud sound also makes the camera jump.
    - Leave out pitch (below 0 looks up), roll (lean, in degrees) and lens (24 isolates a face, 50 exaggerates depth) unless a shot depends on them.
    - shot frames whoever is in the scene, or only focus if you give it. To look at a thing instead, leave out shot and give "at": [x, height, z], "distance" in metres and "height" of the camera.
  - "actors": [{"who", "from": [x, z], "to": [x, z], "arrive": seconds, "travel": walk | run | back, "action": one of `actions`, "face": one of `faces`, "turn": degrees turned from face, "feel": one of `feelings`, "holds": phone (to read) | call (at the ear, for a voice call), "size": 1, "up": 0, "blinkAt": seconds, "eyes": open | closed}]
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
  - "ambience": background sounds from `ambiences`, like ["wind"]. Leave it out, because every place already has its own. Use [] for silence.
  - "says": [{"text": the spoken line, "feel": one of `deliveries`}]. feel is how the line is acted, so change it as the story turns: hushed for secrets and dread, shocked for a surprise, whisper for at most two very short lines. When two sentences feel different, make them two lines. Add "who": a cast id when that person speaks. Without it, the narrator does. In a narrated story, other speakers should be rare.

## How to shoot it

- In a narrated story, take a new shot for every sentence, and never use the same shot size twice in a row. Go wide for the rule, close for faces, extreme or low for shock.
- Keep people where they are. Someone in a room stays in that room until a shot shows them leave, or a line says they went somewhere else. Check each scene's place against the one before it for everyone in it.
- One action per shot. "I ran home and shook Dad awake" is two shots. If the picture already shows it, cut the words.
- Show the clue on screen before anything explains it. Show the reveal in the widest or the closest shot of the story.
- Most scenes have 1 to 3 actors with a feel and an action that fit the line. Several smiling people doing the same thing are unsettling.
- Everything must be shown with the places, props and actions listed here. Choose a story that they can show.
- Put a silent or nearly silent scene right after the biggest reveal.

# Narrated stories

This is how every `blocky` and `toybox` video is made. The eight steps and the plan file are not for these. Use the sections above under "Films and narrated stories" too, and the settings for calm narrated stories in CLAUDE.md.

## The shape of the story

A narrator, a child or a grown-up looking back at being one, tells a complete short story in the first person, calmly, one clear picture at a time. It is built backwards from its last line.
1. The first sentence states one strange rule about the place, as a plain fact. No greeting, no build-up. ("In my town, it snows every single day.")
2. Two or three short details follow. They sound like colour, but at least two are fair clues to the ending.
3. The narrator says who they are in about seven words, then what makes them different from everyone else.
4. They test the rule. Each try goes wrong in a more physical way: something seen, then touched, then impossible to explain.
5. A limit appears: a time, a countdown, a sound, something getting closer.
6. The turn. One line shows what is really going on, and it must explain the earlier clues, so that a second viewing feels different. Repeat an earlier clue with its real meaning ("The ground doesn't shake. Somebody shakes it.").
7. The narrator does one small, brave or human thing.
8. The last line repeats words from the opening, and now they mean something else. Stop there. No moral, no explanation.

## How the lines sound

- Spoken by a real person: contractions, plain words, 3 to 11 words a sentence. Fragments are good.
- Concrete things only: a plastic chicken, four o'clock, forty doors. Never "something felt wrong" or "little did I know".
- Don't describe what the picture already shows. Let the picture carry the shock, and keep the line flat.
- Use "..." just before a surprise, at most five times in a story.
- Write numbers as words. Don't use emoji, brackets or stage directions in lines.
- Invent everything. No brands, no real people, and no characters or plots from films, games, books or videos.
