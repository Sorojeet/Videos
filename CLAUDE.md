# Motion Studio

Story JSON in `stories/` + a style from `src/styles/index.ts` = a video. See README.md for every setting.

- To make a video, write or edit a story file. Don't add code for one video.
- `src/starter.json` is what `npm run new` copies, and what the style reel shows. `src/writer/screenplay.json` is the story writer's sample, which its page plays. `src/writer/example.json` is only the example of a narrated story that Claude is shown. The tools need all three.
- Before you write a story, read `src/writer/brief.ts`. It explains the story shape and the shot settings. Never reuse the plot or characters of a video someone sends as a reference.
- The story writer page is `src/writer`. It is published at https://claude.ai/artifact/EfVHqAbZBETiURdvYtSoJQ. After a change to the engine, the schema or the brief, run `npm run writer` and publish `out/writer` to the same artifact. Saved stories are in its database, in the `stories` collection, with the story file as text in `story`.
- "Make my video" on that page saves the story and sends Claude a comment that names it, like `stories/<id>`. That is Sorojeet asking for the video: read the story from the database, put it in `stories/`, and render it in its own `style` and `format`. Keep the lines as they are, and fix staging freely.
- Sorojeet wants stories made as screenplays: scene headings, action we see, and characters who speak for themselves, with voice-over only as a last resort. Put `heading` on the first shot of each scene, `directions` on each shot, a `name` on each cast member, and `who` on each line. Every speaker needs a voice of their own. Make a narrated story only when asked.
- The page shows a picture of every style from `src/writer/looks`. After adding or changing a style, run `node scripts/make-looks.mjs <style>`.
- Any new place, prop, action or character must work in both engines: `src/engine3d` and `src/engine2d`. Props are shared part lists in `src/core/parts.ts`, and poses are shared in `src/core/pose.ts`, so adding to those covers both.
- Everything must depend only on the time passed in. Never use `Math.random`, `Date` or `useFrame`, because frames render out of order. Use `seeded` from `src/core/math.ts`.
- Styles with `cinematic: true` take their lights, fog and glow from `src/core/lighting.ts`. Change them there. `Film.tsx` holds the one allowed `useFrame`: it takes over drawing and never reads the clock.
- Style names are listed in both `src/core/schema.ts` and `scripts/render.mjs`.
- Spoken lines are recorded by `scripts/voices.mjs` into `public/voices` and `src/voices.json`. Both are generated, so commit them but don't edit them. The recording key is built in both that script and `src/core/voice.ts`, so keep the two the same.
- The voices that can act (`kid_` and `act_`) are in `scripts/acting.mjs`, and a line's `feel` picks how, by copying the clip for that feeling in `scripts/people`. Narrators should use one of these: Sorojeet found the plain Kokoro voices robotic.
- Sorojeet wants dialogue and sound to be consistent from line to line and part to part. Sorojeet also wants the voice to sound natural, with no stops between words, and full of emotion. Keep one set of clips for each voice, set feelings apart in `scripts/acting.mjs`, give sounds their `usual` volume from `src/core/sounds.json`, and let `scripts/master.mjs` set the overall loudness. After recording, compare the pitch, loudness and longest stop of every line, and have a listening model write down each line to check its words.
- Sound names and knock times live in `src/core/sounds.json`, which `scripts/make-sounds.mjs` and the shaking door both read. After changing it, run that script.
- What people do must match the words. Seats and beds are found by `settled` in `src/core/places.ts`, and a hand that must land on an exact spot uses `touch` in `src/core/pose.ts`.
- Sorojeet wants calm, detailed stories: about 50 seconds a part, at most three parts or a series, `narratorPace` 0.86, and `linger` after lines that matter.
- For a calm part, set `camerawork` to `gentle`, show one action per shot, and cut any words the picture already says. Also use `"captions": "words"`, `"cuts": "quick"`, and a `linger` of 0.3 to 1.5 on each shot.
- Camera choices belong in `src/core/director.ts`, not in stories.
- `blocky` is original. Don't add Roblox logos, characters or assets.

Check work with `npm run check`, then look at frames: `npm run sheet -- <story>` for one frame of every scene, or `npx remotion still <story> out/frame.png --frame=60 --scale=0.5`.

In a container with no graphics card, set `STUDIO_GL=swangle`. If Remotion can't download its browser, point `STUDIO_BROWSER` at a Chrome headless shell.
