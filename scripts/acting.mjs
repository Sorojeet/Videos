// The acted voices: Pocket TTS, an open text-to-speech model that talks like a clip it is given.
// It tells several lines in one breath, as a person would, so words run together and nothing sounds read out.
// A listening model then finds where each word falls, so the telling can be cut back into lines, and bad takes dropped.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const RELEASES = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const TALKER = {name: 'sherpa-onnx-pocket-tts-2026-01-26', from: 'tts-models', sha: 'cb2eab02aa70db813129d6d601cd5134ab0fcf55b557d0ee12460f2332200321'};
const LISTENER = {name: 'sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8', from: 'asr-models', sha: '17f945007b52ccd8b7200ffc7c5652e9e8e961dfdf479cefcabd06cf5703630b'};
/** Tellings of each passage. Each line is taken from the one that suits it best. */
const TAKES = 10;
/** Lines told in one breath, after a lead-in that is thrown away. */
const TOGETHER = 4;

/**
 * Nobody real is copied: each person is an invented voice, made by scripts/make-people.mjs, with one clip for every feeling in scripts/people.
 * The actor copies the feeling of the clip as well as the voice. The number is the highest note to listen for, in Hz.
 */
export const people = {kid_boy: 550, kid_girl: 550, act_woman: 450, act_man: 260};
/** Letters a second at pace 1, in a plain line. */
const LETTERS = 16.5;

/**
 * How each feeling is played.
 * into: said first, to get the actor into the feeling, and then thrown away. end: how the sentence is punctuated.
 * lift: pitch, in semitones from this person's plain voice. loud: in decibels against a plain line. quick: how fast, against a plain line. air: how much of the voice is breath, 0 to 1.
 */
export const feelings = {
  plain: {into: 'Let me tell you about it.', lift: 0, loud: 0, quick: 1},
  warm: {into: 'I love my dad so much!', lift: 0.3, loud: 0, quick: 0.97},
  excited: {into: 'Yes, this is the best day ever!', end: '!', lift: 2, loud: 1.5, quick: 1.08},
  proud: {into: 'I did it all by myself!', lift: 0.5, loud: 1, quick: 1},
  shocked: {into: "Oh my gosh, I can't believe it!", end: '!', lift: 2.5, loud: 2, quick: 1.03},
  scared: {into: "Oh no, please, I'm so scared!", end: '!', lift: 1.5, loud: 0.5, quick: 1.08},
  sad: {into: 'I miss him so much.', lift: -1.8, loud: -2, quick: 0.9},
  hushed: {into: "Shh, listen. Don't make a sound.", lift: -1.5, loud: -2, quick: 0.95},
  whisper: {into: "Shh, be very quiet. It's a secret.", lift: -1, loud: -3, quick: 0.93, air: 0.2},
};

const unpack = async ({name, from, sha}) => {
  const dir = `.models/${name}`;
  if (existsSync(dir)) return dir;
  console.log(`Downloading ${name}...`);
  const zip = `${dir}.tar.bz2`;
  mkdirSync('.models', {recursive: true});
  const res = await fetch(`${RELEASES}/${from}/${name}.tar.bz2`);
  if (!res.ok) throw new Error(`Could not download ${name}: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
  if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== sha) {
    rmSync(zip);
    throw new Error(`${name} did not download correctly. Please run this again.`);
  }
  mkdirSync(`${dir}.part`, {recursive: true});
  if (spawnSync('tar', ['xjf', zip, '-C', `${dir}.part`]).status !== 0) throw new Error(`Could not unpack ${name}. This needs tar and bzip2.`);
  renameSync(`${dir}.part/${name}`, dir);
  rmSync(`${dir}.part`, {recursive: true});
  rmSync(zip);
  return dir;
};

/** A model that writes down what it hears: the letters, with the second each was heard at. */
export const listen = async () => {
  const dir = await unpack(LISTENER);
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
  const listener = new sherpa.OfflineRecognizer({
    featConfig: {sampleRate: 16000, featureDim: 80},
    modelConfig: {nemoCtc: {model: `${dir}/model.int8.onnx`}, tokens: `${dir}/tokens.txt`, numThreads: 4},
  });
  return (samples, sampleRate) => {
    const stream = listener.createStream();
    stream.acceptWaveform({sampleRate: 16000, samples: sampleRate === 16000 ? samples : resample(samples, sampleRate / 16000)});
    listener.decode(stream);
    const {tokens, timestamps} = listener.getResult(stream);
    return tokens.flatMap((token, i) => [...letters(token)].map((letter) => ({letter, at: timestamps[i]})));
  };
};

let loaded;
export const load = async () => {
  const [talk, hear] = [await unpack(TALKER), await listen()];
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
  const at = (file) => `${talk}/${file}`;
  const talker = new sherpa.OfflineTts({
    model: {
      pocket: {
        lmFlow: at('lm_flow.onnx'), lmMain: at('lm_main.onnx'), encoder: at('encoder.onnx'), decoder: at('decoder.onnx'),
        textConditioner: at('text_conditioner.onnx'), vocabJson: at('vocab.json'), tokenScoresJson: at('token_scores.json'), voiceEmbeddingCacheCapacity: 50,
      },
      numThreads: 4,
    },
  });
  const clips = {};
  return {
    clip: (voice, feel) => (clips[`${voice}-${feel}`] ??= sherpa.readWave(`scripts/people/${voice}-${feel}.wav`, false)),
    say: (text, {samples, sampleRate}, seed) => {
      return talker.generate({text, enableExternalBuffer: false, generationConfig: {speed: 1, referenceAudio: samples, referenceSampleRate: sampleRate, numSteps: 8, extra: {max_reference_audio_len: 20, temperature: 1, seed}}});
    },
    hear,
  };
};

const digits = {0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine'};
export const letters = (text) => text.toLowerCase().replace(/\d/g, (d) => digits[d]).replace(/[^a-z]/g, '');

/** Matches the script's letters to the ones heard. Gives each the second it was heard at, or undefined if it wasn't. */
export const match = (script, heard) => {
  const [n, m] = [script.length, heard.length];
  const cost = Array.from({length: n + 1}, (_, i) => Uint16Array.from({length: m + 1}, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i][j] = Math.min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + (script[i - 1] === heard[j - 1].letter ? 0 : 1));
  const times = new Array(n);
  /** Letters heard that aren't in the script, by where they were heard. */
  const extra = new Array(n + 1).fill(0);
  let [i, j] = [n, m];
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && cost[i][j] === cost[i - 1][j - 1] + (script[i - 1] === heard[j - 1].letter ? 0 : 1)) {
      if (script[i - 1] === heard[j - 1].letter) times[i - 1] = heard[j - 1].at;
      i--;
      j--;
    } else if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) i--;
    else {
      extra[i]++;
      j--;
    }
  }
  return {times, extra};
};

const STEP = 0.01;
export const levels = (audio, rate) => {
  const size = Math.round(rate * STEP);
  return Array.from({length: Math.floor(audio.length / size)}, (_, i) => Math.sqrt(audio.subarray(i * size, (i + 1) * size).reduce((s, v) => s + v * v, 0) / size));
};
/** The quietest moment between two seconds, to cut at. */
export const quietest = (level, from, to) => {
  let best = Math.max(3, Math.round(from / STEP));
  let least = Infinity;
  for (let i = best; i <= Math.min(level.length - 4, Math.round(to / STEP)); i++) {
    const sum = level.slice(i - 3, i + 4).reduce((a, b) => a + b, 0);
    if (sum < least) [best, least] = [i, sum];
  }
  return best * STEP;
};
/** Rounds off both ends, so a cut never clicks. */
const soften = (audio, rate) => {
  const fade = Math.round(rate * 0.008);
  for (let i = 0; i < fade; i++) {
    audio[i] *= i / fade;
    audio[audio.length - 1 - i] *= i / fade;
  }
  return audio;
};
/** The longest stop inside a line, in seconds. */
const longestStop = (level) => {
  const top = level.reduce((a, b) => Math.max(a, b), 1e-6);
  const loud = level.map((v) => v > top * 0.05);
  let [longest, run] = [0, 0];
  for (const on of loud.slice(loud.indexOf(true), loud.lastIndexOf(true))) {
    run = on ? 0 : run + 1;
    longest = Math.max(longest, run);
  }
  return longest * STEP;
};

export const isActed = (voice) => voice in people;
/** How loud a feeling is against a plain line, as a multiplier. */
export const loudness = (feel) => 10 ** (feelings[feel].loud / 20);

/**
 * Tells lines that follow each other, all by one person: [{text, feel, pace}].
 * tries asks for that many times the usual number of takes.
 * Gives {audio, words} for each, or undefined for a turn with no line that is wanted, where words are the seconds at which its words start.
 */
export const tell = async (lines, voice, rate, wanted = () => true, tries = 1) => {
  loaded ??= await load();
  const top = people[voice];
  const out = [];
  while (out.length < lines.length) {
    // Lines that follow each other with the same feeling are told together.
    const from = out.length;
    const {feel} = lines[from];
    const turn = lines.slice(from, from + TOGETHER).findIndex((l) => l.feel !== feel);
    const passage = [{text: feelings[feel].into}, ...lines.slice(from, turn < 0 ? from + TOGETHER : from + turn)];
    if (!passage.slice(1).some(wanted)) {
      out.push(...passage.slice(1).map(() => undefined));
      continue;
    }
    const how = feelings[feel];
    const clip = loaded.clip(voice, feel);
    const plain = loaded.clip(voice, 'plain');
    const aim = tune(plain.samples, plain.sampleRate, top).pitch + how.lift;
    const best = passage.map(() => undefined);
    for (let take = 0; take < TAKES * 3 * tries; take++) {
      // Go on past the usual number only while a line hasn't come out clearly.
      if (take >= TAKES * tries && best.every((b, i) => i === 0 || !wanted(passage[i]) || (b && b.wrong <= 0.05))) break;
      // When a first word won't come out clearly, the line before it helps the actor into it.
      const before = take >= TAKES && take % 2 === 0 && from > 0 ? ` ${lines[from - 1].text}` : '';
      const told = [{text: how.into + before}, ...passage.slice(1)];
      // Dots make the actor stop dead, and a comma is enough of a beat.
      const spoken = told.map(({text}) => {
        const calm = text.replace(/\s*(\.\.\.|…)\s*(?=\S)/g, ', ').replace(/(\.\.\.|…)$/, '.');
        return how.end ? calm.replace(/[.](?=\s|$)/g, how.end) : calm;
      });
      const words = told.map(({text}) => text.split(/\s+/).map(letters));
      const script = words.flat().join('');
      const {samples, sampleRate} = loaded.say(spoken.join(' '), clip, from * 100 + take + 1);
      const level = levels(samples, sampleRate);
      const {times, extra} = match(script, loaded.hear(samples, sampleRate));
      const firsts = [];
      let at = 0;
      for (const line of words) {
        const length = line.join('').length;
        const known = times.slice(at, at + length);
        firsts.push({at, length, known, first: known.find((v) => v !== undefined), last: known.findLast((v) => v !== undefined)});
        at += length;
      }
      const end = samples.length / sampleRate;
      const cuts = [0, ...firsts.slice(1).map(({first}, i) => (first === undefined || firsts[i].last === undefined ? undefined : quietest(level, firsts[i].last, first + 0.06))), end];
      firsts.forEach((line, i) => {
        if (i === 0 || cuts[i] === undefined || cuts[i + 1] === undefined || line.first === undefined) return;
        const audio = soften(samples.slice(Math.round(cuts[i] * sampleRate), Math.round(cuts[i + 1] * sampleRate)), sampleRate);
        const together = (line.length - line.known.filter((v) => v !== undefined).length + extra.slice(line.at, line.at + line.length).reduce((a, b) => a + b, 0)) / line.length;
        // It has to be clear on its own too, without the sentence before it to help, or its first word was cut into.
        const quiet = new Float32Array(audio.length + sampleRate);
        quiet.set(audio, sampleRate / 2);
        const own = words[i].join('');
        const alone = match(own, loaded.hear(quiet, sampleRate));
        const apart = (own.length - alone.times.filter((v) => v !== undefined).length + alone.extra.reduce((a, b) => a + b, 0)) / own.length;
        const wrong = Math.max(together, apart);
        const {pitch, range} = tune(audio, sampleRate, top);
        const stop = longestStop(levels(audio, sampleRate));
        const miss = wrong * 30 + Math.abs(pitch - aim) * 0.6 + Math.max(0, 5 - range) * 0.6 + Math.max(0, stop - 0.2) * 12;
        if (best[i] && best[i].miss <= miss) return;
        let k = line.at;
        const starts = words[i].map((word) => {
          const own = times.slice(k, k + word.length).find((v) => v !== undefined);
          k += word.length;
          return own === undefined ? undefined : Math.max(0, own - cuts[i] - 0.04);
        });
        best[i] = {audio, sampleRate, pitch, starts, miss, wrong, stop, range};
      });
    }
    best.forEach((b, i) => {
      if (i === 0) return;
      if (!b) throw new Error(`"${passage[i].text}" could not be told clearly.`);
      const line = passage[i];
      // A small step towards the pitch of the feeling, too small to change the size of their body.
      const off = b.pitch ? 2 ** (Math.max(-1, Math.min(1, aim - b.pitch)) / 12) : 1;
      out.push({...b, off, text: line.text, feel: line.feel, pace: line.pace});
      console.log(`  ${line.text} (${feel}, misheard ${Math.round(b.wrong * 100)}%, longest stop ${b.stop.toFixed(2)} s)`);
    });
  }
  return out.map((told) => {
    if (!told) return undefined;
    const {audio, sampleRate, off, starts, feel, text, pace} = told;
    const heard = levels(audio, sampleRate);
    const loudest = heard.reduce((a, b) => Math.max(a, b), 1e-6);
    const active = (heard.filter((v) => v > loudest * 0.05).length * STEP) / off;
    // Most of the way to the usual speed for this feeling, so lines match but keep some of how they were played.
    const usual = LETTERS * pace * feelings[feel].quick;
    const speed = Math.max(0.78, Math.min(1.1, (usual / (letters(text).length / active)) ** 0.7));
    const moved = resample(audio, (sampleRate * off) / rate);
    const paced = stretch(moved, speed, rate);
    const loud = paced.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
    const level = paced.map((v) => (v / loud) * 0.8);
    const {air} = feelings[feel];
    const length = paced.length / rate;
    const words = starts.map((v) => (v === undefined ? undefined : v / off / speed));
    return {audio: air ? breathe(level, rate, air) : level, words: words.map((v, i) => v ?? (i === 0 ? 0 : between(words, i, length)))};
  });
};

/** A word that wasn't heard clearly starts between its neighbours. */
export const between = (words, i, end) => {
  const a = words.findLastIndex((v, k) => k < i && v !== undefined);
  const b = words.findIndex((v, k) => k > i && v !== undefined);
  const [x, y] = [a < 0 ? 0 : words[a], b < 0 ? end : words[b]];
  return x + ((y - x) * (i - a)) / ((b < 0 ? words.length : b) - a);
};

/** Changes the speed without changing the pitch, by overlapping short pieces where their waves line up. */
const stretch = (audio, speed, rate) => {
  if (Math.abs(speed - 1) < 0.01) return audio;
  const [size, seek] = [Math.round(rate * 0.04), Math.round(rate * 0.01)];
  const hop = size / 2;
  const out = new Float32Array(Math.round(audio.length / speed) + size);
  const fade = Float32Array.from({length: size}, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  let last = 0;
  for (let at = 0; at + size < out.length; at += hop) {
    const aim = Math.round(at * speed);
    let best = aim;
    if (at > 0) {
      // The piece that carries on most smoothly from the one before it.
      let most = -Infinity;
      for (let d = -seek; d <= seek; d++) {
        let [sum, power] = [0, 1e-9];
        for (let i = 0; i < hop; i += 2) {
          const v = audio[aim + d + i] ?? 0;
          sum += v * (audio[last + hop + i] ?? 0);
          power += v * v;
        }
        const like = sum / Math.sqrt(power);
        if (like > most) [most, best] = [like, aim + d];
      }
    }
    for (let i = 0; i < size; i++) out[at + i] += (audio[best + i] ?? 0) * (at === 0 && i < hop ? 1 : fade[i]);
    last = best;
  }
  return out.subarray(0, Math.round(audio.length / speed));
};

/** Reads the sound `step` samples at a time, without letting high notes fold back. */
export const resample = (audio, step) => {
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
export const tune = (audio, rate, top) => {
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
