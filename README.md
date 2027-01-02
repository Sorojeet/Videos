# Motion Studio

Write a story once, then render it as a video in any of ten looks.

| Style | Look |
| --- | --- |
| `lowpoly` | Faceted 3D shapes, bright and clean |
| `blocky` | Block characters and a tiled world, in the spirit of Roblox-style games |
| `clay` | Lumpy stop-motion clay, 12 poses a second |
| `toon` | 3D cartoon with ink outlines and flat shadows |
| `pixel` | Chunky retro game pixels |
| `flat` | Clean 2D vector shapes |
| `paper` | 2D cut-out card with soft shadows |
| `sketch` | Hand-drawn 2D lines that wobble |
| `noir` | Dark, cinematic 2D for mystery and suspense |
| `toybox` | 3D toy figures with big printed faces, for fast narrated stories |

## Start

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm run studio
```

The studio opens in your browser. Pick a video on the left, press play, and change its style, words or colours in the panel on the right.

## Make a video

```sh
npm run new -- my-video toon                    # copies a short starter to stories/my-video.json
npm run render -- my-video                      # writes out/my-video-toon.mp4
npm run render -- my-video --style=clay         # same story, another look
npm run render -- my-video --style=all --draft  # every look, half size, to compare
npm run render -- my-video --format=portrait    # for Shorts, Reels and TikTok
npm run render -- style-reel                    # one scene that runs through every style
```

## Write a story

`STORIES.md` explains how to come up with the story: narrated for `blocky` and `toybox`, and an eight-step film for every other style. This section covers the file itself.

A story is one JSON file in `stories/`: a cast, then a list of scenes.

```json
{
  "style": "lowpoly",
  "format": "landscape",
  "music": "sunny.mp3",
  "cast": [{"id": "mia", "hairStyle": "long", "top": "#ff6b4a"}],
  "scenes": [
    {
      "seconds": 4,
      "place": "beach",
      "time": "sunset",
      "camera": {"move": "push", "distance": 7},
      "actors": [{"who": "mia", "from": [-3, 0], "to": [0, 0], "arrive": 2, "action": "wave"}],
      "caption": "Hello from the beach"
    }
  ]
}
```

| Setting | Choices |
| --- | --- |
| `format` | `landscape`, `portrait`, `square` |
| `kind` (cast) | `person`, `robot` |
| `hairStyle` (cast) | `short`, `messy`, `long`, `bun`, `cap`, `none` |
| `outfit` (cast) | `plain`, `hoodie`, `coat` |
| `place` | `meadow`, `city`, `beach`, `snow`, `moon`, `bedroom`, `village`, `kitchen`, `rooftop` |
| `time` | `day`, `sunset`, `night` |
| `sky` | `plain`, `fireworks` |
| `action` | `idle`, `walk`, `run`, `wave`, `jump`, `dance`, `cheer`, `talk`, `sit`, `reach`, `tremble`, `laugh`, `point`, `brace`, `lookup`, `lookdown`, `knock`, `hush` (a finger on the lips), `pinch`, `lie` (in bed), `tuck`, `wavehand` (waves the nearest person's hand for them), `rouse` (shakes a sleeper awake) |
| `feel` | `happy`, `calm`, `scared`, `sinister`, `shocked`, `sad` |
| `holds` | `nothing`, `phone` (reading it), `call` (at the ear) |
| `travel` | `walk`, `run`, `back` (how an actor gets from `from` to `to`) |
| `face` | `camera`, `left`, `right`, `away` |
| `enter` (story or scene) | `wipe`, `fade`, `cut` |
| camera `move` | `static`, `push`, `pull`, `orbit`, `pan`, `rise`, `follow`, `arc`, `crane`, `truck`, `whip`, `crash`, `vertigo` |

Positions are `[x, z]` in metres. `x` runs left to right, `z` runs towards the camera, and `[0, 0]` is centre stage. Keep actors within about 5 metres of the centre.

`title` is large text at the top of the frame. `caption` is a line at the bottom that appears word by word.

## How shots are filmed

You say what a shot is of, and the studio films it. `src/core/director.ts` picks a side, a height, a lens and a move for each shot, to suit the feeling and to differ from the shot before. Frightened people are seen from above, threatening ones from below, and a `bang` or `thud` makes the camera jump.

Anything you set yourself wins:

- `camera.move`: any move except `push`, which counts as "you choose".
- `camera.angle`: beyond 16 degrees either way.
- `camera.pitch`: how far the camera looks down, in degrees. Below 0 it looks up.
- `camera.roll`: how far it leans. `camera.lens`: 24 isolates a face, 50 exaggerates depth. `camera.drift`: how much it sways, where 1 is noticeable.
- `camera.hold: true` films one shot exactly as written. `"camerawork": "steady"` does that for the whole story.

Styles with `cinematic: true` (`blocky` and `toybox`) also get film lights, a soft background behind the subject, motion blur, contact shadows and glow. That finish is in `src/engine3d/Film.tsx`.

`"camerawork": "gentle"` is the calm alternative: one plain move per shot, and only for a reason. It moves closer as a feeling grows, pulls back from someone frightened or sad in a wide shot, follows whoever moves, and stays still when there is something to look at.

## Give characters a voice

Add `says` to a scene. Speech comes from [Kokoro](https://github.com/hexgrad/kokoro), a free, open voice model that runs on your computer.

```json
{
  "narrator": "am_michael_fenrir",
  "cast": [{"id": "mia", "voice": "af_heart_bella"}],
  "scenes": [
    {
      "seconds": 4,
      "actors": [{"who": "mia", "action": "talk"}],
      "says": [
        {"text": "One sunny morning..."},
        {"who": "mia", "text": "Hi there!"}
      ]
    }
  ]
}
```

- Lines without `who` belong to the narrator. Add `at` to start a line at a set second.
- The speaker's mouth follows the sound, subtitles follow the words, the music gets quieter, and a scene gets longer if the speech needs it. A scene with its own `caption` shows that instead of subtitles.
- Write the way people talk: contractions ("I've", "let's"), short sentences, and `...` for a beat of thought. Set `pause` on a line to change the gap before it (0.35 seconds by default).
- `npm run render` records new or changed lines by itself. Before a preview in the studio, run `npm run voices`. Until a line is recorded, the studio plays it silently.
- Everyone keeps one voice. An acted voice always talks like its own clips in `scripts/people`, and `scripts/acting.mjs` says how far each feeling moves its pitch, loudness and speed from a plain line. To record a whole story afresh, use `npm run voices -- <story> --again`, and for one line, `--line="some of its words"`.
- Every sound has a usual volume in `src/core/sounds.json`. Use it, so that one video doesn't rumble louder than the next. Effects step back while someone speaks.
- `npm run render` finishes each video at the same overall loudness, about -16 LUFS (`scripts/master.mjs`).
- The first recording downloads about 470 MB to `.models/` (Hindi is separate, below). Finished recordings are saved in `public/voices/`, so nobody has to record them again.
- Two voices can act: `act_woman` and `act_man`. Give a line a `feel` for them to play: `plain`, `warm`, `excited`, `proud`, `shocked`, `scared`, `sad`, `hushed` or `whisper`. Each voice has a clip of itself being that feeling, and the actor copies it. Lines with the same feeling are told in one breath, at least ten times over, and the clearest take that suits the feeling is kept, so this is slow: about half a minute a line. The two models it needs are about 270 MB, and unpacking them needs `tar` and `bzip2`.
- To add an acted voice, give it an entry in `scripts/make-people.mjs` and `scripts/acting.mjs`, then run `node scripts/make-people.mjs <voice>`. Only use invented voices. Don't copy a real person without their permission.
- There are three Kokoro voices: `af_heart_bella` (an American woman, used for characters unless you say otherwise), `am_michael_fenrir` (an American man, the usual narrator) and `am_puck` (an American man). The first two are blends, and `blends` in `src/core/voices.json` says how much of each voice goes in. Kokoro says a speaker's lines a few at a time in one go, so they flow, and a listening model finds where to cut them apart. At `pace` 1 they speak at a calm storytelling speed. They don't act a `feel`.
- The child voices, `kid_girl`, `kid_girl_2` (higher), `kid_boy` and `kid_boy_2`, are Kokoro voices on helium: played faster so they sound higher and smaller, after being said slower to keep the speed. `helium` in `src/core/voices.json` says which voice each comes from and how strong the effect is (`lift`: 1 is none).

### Hindi

`hi_man` and `hi_woman` speak Hindi. They come from [Indic-TTS](https://github.com/AI4Bharat/Indic-TTS) by AI4Bharat, which was trained on native speakers.

```json
{
  "narrator": "hi_man",
  "scenes": [{"seconds": 4, "says": [{"text": "अरे देखो! एक तारा आ रहा है!", "feel": "excited"}]}]
}
```

- Write the line in Hindi letters, with numbers as words. The recorder stops if it meets anything else, because the model would skip it without a word. Captions and titles show Hindi in every style.
- Give a line a `feel`, from the same list as the acted voices. The model chooses how high and how long to say each letter, and `scripts/hindi.mjs` changes those, along with the pauses, loudness and breath. So the feelings are heard in the tune and speed of the voice. It can't laugh, cry or shout.
- The first Hindi recording downloads 1.5 GB and keeps 270 MB of it in `.models/hindi`. `scripts/hindi` holds the shape of the model without its weights, and `make-graphs.py` there made it.

## Tell a story in fast cuts

These settings make a one-minute narrated story with a new shot for every sentence, and they work in every style. `STORIES.md` explains how to write one, under "Narrated stories".

- `"captions": "words"` shows one big word at a time as it is spoken. `"cuts": "quick"` ends each scene with its words.
- `"captions": "small"` shows film subtitles: small, with no background.
- camera `shot` frames whoever is in the scene: `wide`, `full`, `medium`, `close`, `extreme`, `low` or `overhead`. It replaces `distance` and `height`, and suits a child or a giant.
- `clock` sets the clock tower and the radio's display, like `{"time": "6:58"}`. Add `"to": "6:59"` and `"at": 0.5` to make it move at that second.
- `earth` hangs the Earth in the sky ahead: `{"size": 10}`, in degrees. Add `"to": 38`, `"at": 1` and `"seconds": 2` to make it swell. `up` and `side` move it. `"eye": true` shows the lids and lashes of the giant it belongs to, and `blinkAt` and `blinkFor` make it blink. An `eyewindow` in a scene with `earth` has the Earth for an iris.
- An actor with `"eyes": "closed"` is asleep, or not looking.
- `moons` hangs moons in the sky in place of the usual one: `[{"size": 13, "up": 19, "side": -20}]`, in degrees. Add `"reddensAt": 2` and `"reddensFor": 3` to make one turn an eerie, glowing red.
- `rift` makes the sky flash and shows a second city hanging upside down: `{"at": 2, "seconds": 0.8}`. It suits the `rooftop`, a flat roof above old Delhi, whose own city it mirrors.
- `"titleStyle": "film"` fades a title in slowly in the middle of the frame, for a serious film. Use it on a `black` scene.
- `weather` is `clear`, `snowy` (on the ground only), `snowing` or `rain`. `tone` colours the picture: `natural`, `golden`, `bleak`, `cold` or `dread`.
- `shake` shakes the ground: `{"at": 1, "seconds": 2, "power": 1.5}`.
- `props` adds things to a place: `{"type": "snowglobe", "at": [0, 0], "up": 0.8, "scale": 0.5}`. The types are listed as `sceneProps` in `src/core/schema.ts`.
- An actor's `size` makes a giant or a miniature, `up` raises or sinks them, and `blinkAt` times one slow blink.

`npm run sheet -- <story>` draws one small frame from every scene, to check a whole story at a glance.

## Film lighting

The `toybox` style is lit like a film set: key, fill, rim, kicker, top, bounce and eye lights, with fog, mist, light beams and a glow around bright things. The lights follow the camera's angle and change with the scene's `place`, `time` and `tone`, so a `dread` scene gets a cold blue edge and a red kicker without any extra settings.

Every light's colour and strength is in `src/core/lighting.ts`. To light another 3D style this way, add `cinematic: true` to it in `src/styles/index.ts`.

## Tell it calmly, in parts

These settings suit one story told in up to three videos of about 50 seconds each.

- `"narratorPace": 0.86` slows the narrator down. Record the voices again after changing it.
- `linger` holds the picture for some quiet seconds after the last word of a scene.
- `sit` and `lie` put someone on the nearest bed or chair, whatever position you give. In bed, the covers go over them.
- `"hush": true` drops the music to a murmur for a scene, so a heartbeat or a shock stands out. It comes back slowly afterwards.
- `opens` is the second at which a door from `props` swings open, with light behind it.
- A `title` can have several rows. Use one on the first scene for the part's name, and one on a last `black` scene for the next part.

## Tell a suspense story

These settings work in every style.

```json
{
  "seconds": 5,
  "place": "bedroom",
  "time": "night",
  "visitor": true,
  "lights": "on",
  "lightsOutAt": 4,
  "sounds": [{"sound": "knock", "at": 1}, {"sound": "powercut", "at": 4}],
  "camera": {"at": [1.75, 1.2, -3.1], "distance": 4}
}
```

- `lights` is `on`, `low` (lamp off, light under the door) or `out`. They only affect the bedroom at night. `lightsOutAt` cuts the power at a set second.
- `visitor` puts the shadow of someone's feet under the door.
- `sounds` can be `knock`, `pound`, `bang`, `buzz`, `heartbeat`, `powercut`, `rumble`, `whoosh`, `chime`, `thud`, `tick`, `riser`, `steps`, `laughman` or `laughwoman`, each with `at` and `volume`. Knocks shake the door, and anyone whose `action` is `laugh` laughs in time with a laugh.
- `phone` fills the frame with a phone: `{"from": "Unknown number", "messages": [{"text": "Hello?"}]}`. A message buzzes in just before the line with the same text is spoken. Add `earlier` for older messages, and `becomes` with `becomesAt` to change the sender's name.
- `black` shows an empty black screen and stops the music.
- A spoken line can have an `effect` (`door`, `phone` or `echo`) and its own `subtitle`. Use `""` for no subtitle.
- camera `at` is an exact point to look at: `[x, height, z]`. In the bedroom, the bed is on the left, the window in the middle and the door on the right.

## Background sounds

Every place has its own quiet background sound, in every style: waves at the beach, birds in the meadow by day and crickets at night, traffic in the city, wind in the snow, and rain wherever it rains. You don't have to ask for it. It runs on through every shot in the same place, melts into the next place, and steps back under speech.

To choose for one scene, set `"ambience": ["wind", "crickets"]`, or `[]` for silence. The sounds are `breeze`, `wind`, `waves`, `traffic`, `birds`, `crickets`, `rain`, `raininside`, `room`, `fridge` and `space`. A `black` scene is silent unless it has its own `ambience`, which lets a place be heard before it is seen.

Which place gets which sound, and how loud, is in `src/core/ambience.ts`. The files are made by `scripts/make-ambience.mjs`.

## Music

Four music loops are included. `sunny.mp3` and `calm.mp3` are made by `scripts/make-music.mjs`, and `suspense.mp3`, `musicbox.mp3` and the sound effects by `scripts/make-sounds.mjs`. Put your own files in `public/music/`.

## Add a style

Styles live in `src/styles/index.ts`. Add the name to `styleIds` in `src/core/schema.ts` and to `STYLES` in `scripts/render.mjs`, then copy the closest style and change its shapes, surface, ground, body and text. Every story works in it straight away.

## Without a graphics card

On a server, set `STUDIO_GL=swangle`. Expect the 3D styles to render slowly: about a second a frame for `blocky` and `toybox`. The video is made in parts, so if a render is cut short, run it again with `--resume`. Add `--frames=0-299` to try only a piece of it.

## Licences

The Kokoro model is under the Apache 2.0 licence, which allows commercial use. The Hindi voices, AI4Bharat's Indic-TTS, are under the MIT licence, which allows it too. The acted voices are spoken by [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) by Kyutai, whose model is under the CC BY 4.0 licence: commercial use is allowed if you credit Kyutai. The invented voices it starts from come from [Supertonic](https://github.com/supertone-inc/supertonic), whose model is under the OpenRAIL-M licence, which allows commercial use but not a list of harmful ones.

The two laughs are real people, recorded for [freesound.org](https://freesound.org) by Eneasz and sagetyrtle and given to the public domain (CC0). `scripts/make-laughs.mjs` prepares them.

Videos are made with [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md), which is free for individuals and for companies of up to three people. Larger companies need a paid licence. The `blocky` style is original artwork and isn't connected to Roblox.
