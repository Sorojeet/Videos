// The acted voices: Supertonic, an open text-to-speech model, played with a feeling.
// A line is recorded several times, and the take that best fits its feeling is kept.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const NAME = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11';
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;
const SHA = '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427';
const TAKES = 8;

/**
 * sid: which of the model's own voices. small: how much smaller than the speaker's this body is, which lifts the pitch and the tone together.
 * home: the pitch this person talks at, in semitones above 1 Hz. Every line starts from it, so they sound like one person from line to line and video to video.
 * top: the highest note to listen for, in Hz.
 */
const people = {
  kid_boy: {sid: 2, small: 1.24, home: 93.4, top: 550},
  kid_girl: {sid: 3, small: 1.2, home: 95, top: 550},
  act_woman: {sid: 2, small: 1, home: 90.7, top: 450},
  act_man: {sid: 5, small: 1, home: 82, top: 260},
};
/** Letters a second in a plain line at pace 1. The model hurries some lines and drags others, so each is brought close to this. */
const LETTERS = 16.5;
/** How many semitones a voice travels in an ordinary sentence. */
const TRAVEL = 7;

/**
 * How each feeling is played. They are small steps away from the same calm voice, never a different one.
 * end: how the sentence is punctuated for the actor. speed: of talking. lift: pitch, in semitones from home.
 * loud: in decibels against a plain line. air: how much of the voice is breath, 0 to 1. wide: how far the pitch travels, against an ordinary sentence.
 */
const feelings = {
  plain: {speed: 1, lift: 0, loud: 0, wide: 1},
  warm: {speed: 0.96, lift: 0.3, loud: -0.5, wide: 1},
  excited: {end: '!', speed: 1.05, lift: 1.5, loud: 1, wide: 1.3},
  proud: {end: '!', speed: 0.98, lift: 0.5, loud: 0.5, wide: 1.2},
  shocked: {end: '!', speed: 0.97, lift: 1.8, loud: 1, wide: 1.3},
  scared: {speed: 1, lift: 1, loud: -0.5, air: 0.08, wide: 0.9},
  sad: {speed: 0.92, lift: -0.9, loud: -1.5, air: 0.06, wide: 0.7},
  hushed: {speed: 0.94, lift: -0.6, loud: -1.5, air: 0.14, wide: 0.9},
  whisper: {speed: 0.92, lift: -0.4, loud: -2.5, air: 0.45, wide: 0.9},
};

let model;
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

export const isActed = (voice) => voice in people;
/** How loud a feeling is against a plain line, as a multiplier. */
export const loudness = (feel) => 10 ** (feelings[feel].loud / 20);

/** Seconds that hold a voice, without the gaps. */
const spoken = (audio, rate) => {
  const step = Math.round(rate / 100);
  const levels = Array.from({length: Math.floor(audio.length / step)}, (_, i) => Math.sqrt(audio.subarray(i * step, (i + 1) * step).reduce((s, v) => s + v * v, 0) / step));
  const top = levels.reduce((a, b) => Math.max(a, b), 1e-6);
  return levels.filter((v) => v > top * 0.1).length / 100;
};

/** Says one sentence with a feeling, at `rate` samples a second. */
export const act = async (text, {voice, pace, feel}, rate) => {
  model ??= await load();
  const {sid, small, home, top} = people[voice];
  const how = feelings[feel];
  const words = how.end ? text.replace(/[.!?]+(?=\s|$)/g, (m) => (m.length > 2 ? m : how.end)) : text;
  const aim = home + how.lift;
  const say = (speed) => {
    const {samples, sampleRate} = model.generate({text: words, generationConfig: {sid, numSteps: 12, speed: speed / small, extra: {lang: 'en'}}, enableExternalBuffer: false});
    return resample(samples, (sampleRate * small) / rate);
  };
  // A line always takes the model the same time at the same speed, so one try shows how far off it is.
  const want = LETTERS * how.speed * pace;
  const first = text.replace(/[^a-z]/gi, '').length / spoken(say(how.speed * pace), rate);
  // Two or three words are too few to judge, and slowed down the model stutters over them.
  const few = text.trim().split(/\s+/).length < 4;
  const speed = how.speed * pace * (few ? 1 : Math.min(1.2, Math.max(0.84, (want / first) ** 0.8)));
  const takes = Array.from({length: TAKES}, () => {
    const audio = say(speed);
    return {audio, ...tune(audio, rate, top)};
  });
  // Keep the take nearest to how this person talks.
  const miss = (t) => Math.abs(t.pitch - aim) + Math.abs(t.range - TRAVEL * how.wide) * 0.25;
  const best = takes.reduce((a, b) => (miss(b) < miss(a) ? b : a));
  // What is still off is put right by ear-sized steps, too small to change the size of the body.
  const off = best.pitch ? Math.max(-1.2, Math.min(1.2, aim - best.pitch)) : 0;
  const audio = Math.abs(off) > 0.15 ? resample(best.audio, 2 ** (off / 12)) : best.audio;
  return how.air ? breathe(audio, rate, how.air) : audio;
};

/** Reads the sound `step` samples at a time, without letting high notes fold back. */
const resample = (audio, step) => {
  const cut = Math.min(1, 1 / step) * 0.95;
  const reach = Math.ceil(16 / cut);
  return Float32Array.from({length: Math.floor(audio.length / step)}, (_, i) => {
    const at = i * step;
    let sum = 0;
    for (let k = Math.max(0, Math.ceil(at - reach)); k <= Math.min(audio.length - 1, at + reach); k++) {
      const d = k - at;
      const x = Math.PI * d * cut;
      sum += audio[k] * (d === 0 ? 1 : Math.sin(x) / x) * cut * (0.5 + 0.5 * Math.cos((Math.PI * d) / reach));
    }
    return sum;
  });
};

const SIZE = 1024;
/** In-place Fourier transform of SIZE numbers. */
const fourier = (re, im, back = false) => {
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let n = 2; n <= SIZE; n *= 2) {
    const turn = ((back ? 2 : -2) * Math.PI) / n;
    for (let k = 0; k < n / 2; k++) {
      const [c, s] = [Math.cos(turn * k), Math.sin(turn * k)];
      for (let a = k; a < SIZE; a += n) {
        const b = a + n / 2;
        const [x, y] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c];
        [re[b], im[b], re[a], im[a]] = [re[a] - x, im[a] - y, re[a] + x, im[a] + y];
      }
    }
  }
  if (back) for (let i = 0; i < SIZE; i++) [re[i], im[i]] = [re[i] / SIZE, im[i] / SIZE];
};
const hann = Float64Array.from({length: SIZE}, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));

/** The middle pitch of a take, and how far it travels, in semitones. */
const tune = (audio, rate, top) => {
  const notes = [];
  const loudest = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  // Half-length frames padded with silence, so the correlation doesn't wrap round.
  for (let at = 0; at + SIZE / 2 < audio.length; at += Math.round(rate * 0.012)) {
    const re = new Float64Array(SIZE);
    const im = new Float64Array(SIZE);
    let energy = 0;
    for (let i = 0; i < SIZE / 2; i++) {
      re[i] = audio[at + i] * hann[i * 2];
      energy += re[i] ** 2;
    }
    if (Math.sqrt(energy / (SIZE / 2)) < loudest * 0.04) continue;
    fourier(re, im);
    for (let i = 0; i < SIZE; i++) [re[i], im[i]] = [re[i] ** 2 + im[i] ** 2, 0];
    fourier(re, im);
    let best = Math.round(rate / top);
    for (let lag = best; lag < rate / 90; lag++) if (re[lag] > re[best]) best = lag;
    if (re[best] > re[0] * 0.4) notes.push(12 * Math.log2(rate / best));
  }
  if (notes.length < 5) return {pitch: 0, range: 0};
  notes.sort((a, b) => a - b);
  const part = (p) => notes[Math.floor((notes.length - 1) * p)];
  return {pitch: part(0.5), range: part(0.9) - part(0.1)};
};

/** Swaps some of the voice for breath: noise in the shape the mouth makes. All of it is a whisper. */
const breathe = (audio, rate, amount) => {
  const breath = new Float64Array(audio.length + SIZE);
  const hop = SIZE / 4;
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let at = -SIZE + hop; at < audio.length; at += hop) {
    const re = Float64Array.from(hann, (w, i) => (audio[at + i] ?? 0) * w);
    const im = new Float64Array(SIZE);
    fourier(re, im);
    // Smooth over the separate notes of the voice, about 330 Hz wide, and keep only the shape.
    const power = re.map((v, i) => v * v + im[i] * im[i]);
    const width = Math.round((165 * SIZE) / rate);
    for (let k = 0; k <= SIZE / 2; k++) {
      let sum = 0;
      for (let d = -width; d <= width; d++) sum += power[Math.abs(k + d) % SIZE];
      const hz = (k * rate) / SIZE;
      // A whisper has almost nothing low, and more on top.
      const tilt = Math.min(1, (hz / 700) ** 1.5) * Math.min(3, Math.max(1, (hz / 1000) ** 0.6));
      const size = Math.sqrt(sum / (width * 2 + 1)) * tilt;
      const angle = random() * 2 * Math.PI;
      const [x, y] = k === 0 || k === SIZE / 2 ? [0, 0] : [size * Math.cos(angle), size * Math.sin(angle)];
      [re[k], im[k]] = [x, y];
      if (k > 0 && k < SIZE / 2) [re[SIZE - k], im[SIZE - k]] = [x, -y];
    }
    fourier(re, im, true);
    for (let i = 0; i < SIZE; i++) if (at + i >= 0) breath[at + i] += (re[i] * hann[i]) / 1.5;
  }
  const power = (list) => Math.sqrt(list.reduce((s, v) => s + v * v, 0) / list.length) || 1;
  const match = power(audio) / power(breath.subarray(0, audio.length));
  return audio.map((v, i) => v * Math.sqrt(1 - amount) + breath[i] * match * (amount === 1 ? 1 : amount * 0.8));
};
