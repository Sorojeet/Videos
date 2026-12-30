# Motion Studio

Story JSON in `stories/` + a style from `src/styles/index.ts` = a video. See README.md for every setting.

- To make a video, write or edit a story file. Don't add code for one video.
- Any new place, prop, action or character must work in both engines: `src/engine3d` and `src/engine2d`. Props are shared part lists in `src/core/parts.ts`, and poses are shared in `src/core/pose.ts`, so adding to those covers both.
- Everything must depend only on the time passed in. Never use `Math.random`, `Date` or `useFrame`, because frames render out of order. Use `seeded` from `src/core/math.ts`.
- Style names are listed in both `src/core/schema.ts` and `scripts/render.mjs`.
- Spoken lines are recorded by `scripts/voices.mjs` into `public/voices` and `src/voices.json`. Both are generated, so commit them but don't edit them. The recording key is built in both that script and `src/core/voice.ts`, so keep the two the same.
- Sound names and knock times live in `src/core/sounds.json`, which `scripts/make-sounds.mjs` and the shaking door both read. After changing it, run that script.
- `blocky` is original. Don't add Roblox logos, characters or assets.

Check work with `npm run check`, then look at frames: `npx remotion still <story> out/frame.png --frame=60 --scale=0.5`.

In a container with no graphics card, set `STUDIO_GL=swangle`. If Remotion can't download its browser, point `STUDIO_BROWSER` at a Chrome headless shell.
