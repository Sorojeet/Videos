// Makes the clips in scripts/people that the acted voices talk like, one for each feeling. Run it only to add a person: node scripts/make-people.mjs <voice>
// First an invented voice reads a few sentences. Then the actor, talking like that voice, says something it would only say with that feeling.
// The clips come from Supertonic, an open text-to-speech model with invented voices, so nobody real is copied.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {feelings, letters, load as loadActor, match, people as tops, resample, tune} from './acting.mjs';

const NAME = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11';
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;
const SHA = '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427';
const TAKES = 8;

/**
 * sid: which of the model's own voices. small: how much smaller than the speaker's this body is, which lifts the pitch and the tone together.
 * home: the pitch to aim for, in semitones above 1 Hz.
 */
const people = {
  kid_boy: {sid: 2, small: 1.24, home: 93.4},
  kid_girl: {sid: 3, small: 1.2, home: 95},
  act_woman: {sid: 2, small: 1, home: 90.7},
  act_man: {sid: 5, small: 1, home: 82},
};
const load = async () => {
  const dir = `.models/${NAME}`;
  if (!existsSync(dir)) {
    console.log('Downloading the acted voices (about 130 MB)...');
    const zip = `${dir}.tar.bz2`;
    mkdirSync('.models', {recursive: true});
    const res = await fetch(URL);
    if (!res.ok) throw new Error(`Could not download the acted voices: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
    if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== SHA) {
      rmSync(zip);
      throw new Error('The acted voices did not download correctly. Please run this again.');
    }
    mkdirSync(`${dir}.part`, {recursive: true});
    if (spawnSync('tar', ['xjf', zip, '-C', `${dir}.part`]).status !== 0) throw new Error('Could not unpack the acted voices. This needs tar and bzip2.');
    renameSync(`${dir}.part/${NAME}`, dir);
    rmSync(`${dir}.part`, {recursive: true});
    rmSync(zip);
  }
  const {OfflineTts} = createRequire(import.meta.url)('sherpa-onnx-node');
  const at = (file) => `${dir}/${file}`;
  return new OfflineTts({
    model: {
      supertonic: {
        durationPredictor: at('duration_predictor.int8.onnx'), textEncoder: at('text_encoder.int8.onnx'), vectorEstimator: at('vector_estimator.int8.onnx'),
        vocoder: at('vocoder.int8.onnx'), ttsJson: at('tts.json'), unicodeIndexer: at('unicode_indexer.bin'), voiceStyle: at('voice.bin'),
      },
      numThreads: 4,
    },
  });
};

/** What each clip says. Long sentences without commas, because the actor copies the flow of the clip as well as the voice. */
const SPEECH = ['So I ran to the edge of the moon and my hands hit the glass.', 'Dad always waves my hand for me because I never remember to do it.', 'I told everybody what I saw but nobody wanted to believe me.'];
const RATE = 24000;

/** What is said for each feeling. Nothing here belongs to a story. */
const sayings = {
  scared: "Oh no, it's looking right at me! I have to run, I have to run right now! Please, please don't let it get me, I'm so scared!",
  shocked: "Oh my gosh, look at that! It moved! It really moved! I can't believe it, it's right there, and it's huge!",
  sad: "He didn't wake up. I waited and waited, but nobody came. I miss him so much, and it just isn't fair.",
  warm: "I love my dad. He's so funny, and he gives the best hugs in the whole world! And every single night, he tells me a story.",
  hushed: "Shh, listen. Don't make a sound. Something is out there in the dark, and it can hear us if we talk too loud.",
  whisper: "Shh, be very, very quiet. It's a secret, and you can't tell anybody, not ever.",
  excited: "Yes! We did it, we really did it! I can't wait to tell everybody, this is the best day of my whole life!",
  proud: 'I did it all by myself! Nobody helped me, not even a little. And Dad said I was the bravest girl he ever met.',
  plain: 'I live on the moon with my dad. We have a small house with one round window, and every night we sit there and look at the stars.',
};

const voice = process.argv[2];
if (!people[voice]) {
  console.error(`Usage: node scripts/make-people.mjs <voice>\nVoices: ${Object.keys(people).join(', ')}`);
  process.exit(1);
}
const {sid, small, home} = people[voice];
const top = tops[voice];
const model = await load();
const parts = SPEECH.flatMap((text) => {
  const takes = Array.from({length: TAKES}, () => {
    const {samples, sampleRate} = model.generate({text, generationConfig: {sid, numSteps: 12, speed: 0.97 / small, extra: {lang: 'en'}}, enableExternalBuffer: false});
    const audio = resample(samples, (sampleRate * small) / RATE);
    return {audio, ...tune(audio, RATE, top)};
  });
  return [takes.reduce((a, b) => (Math.abs(b.pitch - home) < Math.abs(a.pitch - home) ? b : a)).audio, new Float32Array(RATE / 6)];
});
const clip = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
let at = 0;
for (const part of parts) {
  clip.set(part, at);
  at += part.length;
}

mkdirSync('scripts/people', {recursive: true});
const {writeWave} = createRequire(import.meta.url)('sherpa-onnx-node');
const actor = await loadActor();
let calm;
for (const feel of Object.keys(feelings)) {
  const script = letters(sayings[feel]);
  const takes = Array.from({length: TAKES}, (_, i) => {
    const {samples, sampleRate} = actor.say(sayings[feel], {samples: clip, sampleRate: RATE}, i + 1);
    const {times, extra} = match(script, actor.hear(samples, sampleRate));
    const wrong = times.filter((v) => v === undefined).length + extra.reduce((a, b) => a + b, 0);
    const {pitch, range} = tune(samples, sampleRate, top);
    return {samples, sampleRate, pitch, miss: (wrong / script.length) * 30 + (calm ? Math.abs(pitch - calm - feelings[feel].lift) : 0) - range * 0.2};
  });
  const best = takes.reduce((a, b) => (b.miss < a.miss ? b : a));
  calm ??= best.pitch;
  writeWave(`scripts/people/${voice}-${feel}.wav`, {samples: best.samples, sampleRate: best.sampleRate});
  console.log(`${voice} ${feel}: ${(best.samples.length / best.sampleRate).toFixed(1)} s`);
}
