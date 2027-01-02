# Motion Studio

Story JSON in `stories/` + a style from `src/styles/index.ts` = a video. See README.md for every setting.

- To make a video, write or edit a story file. Don't add code for one video.
- `src/starter.json` is what `npm run new` copies, and what the style reel shows. The tools need it.
- Before you write a story, read `STORIES.md`. The style decides the method: `blocky` and `toybox` videos are narrated stories, and Sorojeet wants them kept out of the eight steps.
- Make a video in any other style with the eight steps in `STORIES.md`, in order: story, script, shot list, look, character, clips, sound, cut. Write the first five in `stories/<name>.md` before the JSON. Sorojeet chose this method and wants it dynamic: decide the length, shots, moves, pace and look afresh for each story, and never fill in the same template twice. Never reuse the plot or characters of a video someone sends as a reference.
- Any new place, prop, action or character must work in both engines: `src/engine3d` and `src/engine2d`. Props are shared part lists in `src/core/parts.ts`, and poses are shared in `src/core/pose.ts`, so adding to those covers both.
- Everything must depend only on the time passed in. Never use `Math.random`, `Date` or `useFrame`, because frames render out of order. Use `seeded` from `src/core/math.ts`.
- Styles with `cinematic: true` take their lights, fog and glow from `src/core/lighting.ts`. Change them there. `Film.tsx` holds the one allowed `useFrame`: it takes over drawing and never reads the clock.
- Style names are listed in both `src/core/schema.ts` and `scripts/render.mjs`.
- Spoken lines are recorded by `scripts/voices.mjs` into `public/voices` and `src/voices.json`. Both are generated, so commit them but don't edit them. The recording key is built in both that script and `src/core/voice.ts`, so keep the two the same.
- The voices that can act (`act_woman` and `act_man`) are in `scripts/acting.mjs`, and a line's `feel` picks how, by copying the clip for that feeling in `scripts/people`.
- Sorojeet chose three Kokoro voices by ear, for every style, `blocky` and `toybox` included: `af_heart_bella`, `am_michael_fenrir` and `am_puck`. Use these for narrators and characters. Leave `pace` and `narratorPace` out, because 1 is the speed Sorojeet heard. For a child, use `kid_girl` or `kid_boy`, and `kid_girl_2` or `kid_boy_2` for a second child: Sorojeet asked for child voices to be these same Kokoro voices with a helium effect, set by `helium` in `src/core/voices.json`. Use an `act_` voice only when a line has to be whispered or cried. Kokoro can't do either, and ignores `feel`. The other Kokoro voices were deleted because Sorojeet found them robotic and choppy, so don't bring them back.
- Sorojeet chose two Hindi voices by ear for the accent: `hi_man` and `hi_woman` (`scripts/hindi.mjs`). Use them for every Hindi video, with lines in Hindi letters, and give most lines a `feel`, because Sorojeet wants emotion in them. Kokoro's and Supertonic's Hindi voices were turned down for their accent.
- Sorojeet wants dialogue and sound to be consistent from line to line and part to part. Sorojeet also wants the voice to sound natural, with no stops between words, and full of emotion. Keep one set of clips for each voice, set feelings apart in `scripts/acting.mjs`, give sounds their `usual` volume from `src/core/sounds.json`, and let `scripts/master.mjs` set the overall loudness. After recording, compare the pitch, loudness and longest stop of every line, and have a listening model write down each line to check its words.
- Sound names and knock times live in `src/core/sounds.json`, which `scripts/make-sounds.mjs` and the shaking door both read. After changing it, run that script.
- Background sounds play by themselves in every style, `blocky` and `toybox` included, because Sorojeet asked for that. `src/core/ambience.ts` picks them from a scene's place, time and weather, so a new place needs an entry there. The files come from `scripts/make-ambience.mjs`.
- What people do must match the words. Seats and beds are found by `settled` in `src/core/places.ts`, and a hand that must land on an exact spot uses `touch` in `src/core/pose.ts`.
- Narrated stories (every `blocky` and `toybox` video) are calm and detailed: about 50 seconds a part, at most three parts or a series, `narratorPace` 0.86 for an `act_` narrator, and `linger` after lines that matter.
- For a calm narrated part, set `camerawork` to `gentle`, show one action per shot, and cut any words the picture already says. Also use `"captions": "words"`, `"cuts": "quick"`, and a `linger` of 0.3 to 1.5 on each shot.
- For The Last Universe (`stories/the-last-universe-*.json`), Sorojeet asked for 9:16 (`"format": "portrait"`), voice calls instead of video calls (`"holds": "call"`), and small captions with no background (`"captions": "small"`).
- When people laugh, Sorojeet wants to hear it. No voice here can laugh, so give the scene a `laughman` or `laughwoman` sound.
- Never let a see-through sheet or a halo of light pass through a person: it cuts a hard pale line across their face, which Sorojeet noticed at once. Use `bare` on a glowing part held near a face.
- Camera choices belong in `src/core/director.ts`, not in stories. The one exception is a film made with the eight steps, which names the size and move of each shot.
- `blocky` is original. Don't add Roblox logos, characters or assets.

Check work with `npm run check`, then look at frames: `npm run sheet -- <story>` for one frame of every scene, or `npx remotion still <story> out/frame.png --frame=60 --scale=0.5`.

In a container with no graphics card, set `STUDIO_GL=swangle`. If Remotion can't download its browser, point `STUDIO_BROWSER` at a Chrome headless shell.
