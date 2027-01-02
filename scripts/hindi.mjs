// The Hindi voices: Indic-TTS by AI4Bharat, trained on native Hindi speakers.
// The model says how high and how long to say every letter before it speaks, so a feeling is played by changing those.
import {createHash} from 'node:crypto';
import {closeSync, copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeSync} from 'node:fs';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createInflateRaw} from 'node:zlib';
import {breathe, resample} from './acting.mjs';

const MODEL = 'https://github.com/AI4Bharat/Indic-TTS/releases/download/v1-checkpoints-release/hi.zip';
const SHA = '97837585b45ebe9454845fe98004a01f8311692016ec5b14bfbc046bda6b1203';
const DIR = '.models/hindi';
const RATE = 22050;
/** Sound samples in a frame, and the frames the model adds before the first letter. */
const FRAME = 256;
const LEAD = 5;
/** The model counts pitch from this note, in steps of this many Hz. */
const [NOTE, STEP] = [160, 73];

/** Their number in the model, and how hard to push for a feeling: the man's pitch moves less than it is asked to. */
const speakers = {hi_woman: {id: 0, push: 1.2}, hi_man: {id: 1, push: 1.8}};
export const isHindi = (voice) => voice in speakers;

/**
 * lift: pitch, in semitones from the plain voice. swing: how far the pitch travels up and down. quick: how fast.
 * rest: seconds of quiet after a sentence. loud: in decibels against a plain line. air: how much of the voice is breath.
 */
const feelings = {
  plain: {lift: 0, swing: 1, quick: 1, rest: 0.35, loud: 0},
  warm: {lift: 0.5, swing: 1.2, quick: 0.95, rest: 0.4, loud: 0},
  excited: {lift: 3, swing: 1.6, quick: 1.12, rest: 0.22, loud: 1.5},
  proud: {lift: 1, swing: 1.4, quick: 0.95, rest: 0.35, loud: 1},
  shocked: {lift: 4, swing: 1.7, quick: 1.05, rest: 0.3, loud: 2},
  scared: {lift: 2.5, swing: 1.1, quick: 1.15, rest: 0.25, loud: -0.5, air: 0.12},
  sad: {lift: -2, swing: 0.6, quick: 0.82, rest: 0.55, loud: -2},
  hushed: {lift: -1.5, swing: 0.8, quick: 0.92, rest: 0.45, loud: -2.5, air: 0.15},
  whisper: {lift: -1, swing: 0.7, quick: 0.9, rest: 0.45, loud: -3, air: 0.45},
};
/** How loud a feeling is against a plain line, as a multiplier. */
export const hindiLoudness = (feel) => 10 ** (feelings[feel].loud / 20);

/** What is wrong with a line, or undefined. The model silently skips letters it doesn't know, so they are caught here. */
export const hindiProblem = (text) => {
  const odd = text.match(/[^\u0900-\u0965\u200c\u200d\s.,!?;:'"“”‘’…()–—-]+/g);
  if (odd) return `Write Hindi letters only, and numbers as words. It can't say: ${odd.join(' ')}`;
  return /[\u0904-\u0939]/.test(text) ? undefined : 'There is nothing to say.';
};

/** The files in a zip: {name: {at, size, packed}}. */
const listZip = (fd, size) => {
  const read = (at, length) => {
    const part = Buffer.alloc(length);
    readSync(fd, part, 0, length, at);
    return part;
  };
  const tail = read(Math.max(0, size - 65557), Math.min(size, 65557));
  const end = tail.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const list = read(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12));
  const files = {};
  for (let i = 0; i < list.length && list.readUInt32LE(i) === 0x02014b50; ) {
    const [name, extra, note] = [28, 30, 32].map((k) => list.readUInt16LE(i + k));
    const head = list.readUInt32LE(i + 42);
    const local = read(head, 30);
    files[list.toString('utf8', i + 46, i + 46 + name)] = {at: head + 30 + local.readUInt16LE(26) + local.readUInt16LE(28), size: list.readUInt32LE(i + 20), packed: list.readUInt16LE(i + 10) === 8};
    i += 46 + name + extra + note;
  }
  return files;
};

/** Copies the numbers the two graphs need out of AI4Bharat's files, which also hold everything used in training. */
const copyWeights = (weights, file) => {
  const out = openSync(file, 'w');
  for (const part of ['fastpitch', 'hifigan']) {
    const path = `${DIR}/${part}.pth`;
    const fd = openSync(path, 'r');
    const files = listZip(fd, statSync(path).size);
    for (const weight of weights.filter((w) => w.file === part)) {
      const count = weight.shape.reduce((a, b) => a * b, 1);
      const [first, second] = weight.from.map(([name, skip], i) => {
        // A weight kept as a size and a direction: the size has one number for each row.
        const bytes = Buffer.alloc(4 * (weight.from.length === 2 && i === 0 ? weight.shape[0] : count));
        readSync(fd, bytes, 0, bytes.length, files[name].at + skip);
        return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
      });
      let numbers = second ?? first;
      if (second) {
        const width = count / weight.shape[0];
        numbers = Float32Array.from(second);
        for (let r = 0; r < weight.shape[0]; r++) {
          const row = numbers.subarray(r * width, (r + 1) * width);
          const long = Math.sqrt(row.reduce((s, v) => s + v * v, 0));
          row.forEach((v, i) => (row[i] = (v / long) * first[r]));
        }
      }
      if (weight.turned) {
        const [rows, columns] = weight.shape.slice(-2);
        const from = numbers;
        numbers = Float32Array.from({length: count}, (_, i) => from[(i % columns) * rows + Math.floor(i / columns)]);
      }
      writeSync(out, new Uint8Array(numbers.buffer, numbers.byteOffset, count * 4), 0, count * 4, weight.at);
    }
    closeSync(fd);
  }
  closeSync(out);
};

const fetchModel = async () => {
  mkdirSync(DIR, {recursive: true});
  for (const graph of ['read.onnx', 'speak.onnx']) copyFileSync(`scripts/hindi/${graph}`, `${DIR}/${graph}`);
  const {size, letters, weights} = JSON.parse(readFileSync('scripts/hindi/weights.json', 'utf8'));
  const file = `${DIR}/hindi-weights.bin`;
  if (existsSync(file) && statSync(file).size === size) return letters;
  console.log('Downloading the Hindi voices (1.5 GB, of which 270 MB is kept)...');
  const zip = `${DIR}/hi.zip`;
  const res = await fetch(MODEL);
  if (!res.ok) throw new Error(`Could not download the Hindi voices: ${res.status}`);
  const hash = createHash('sha256');
  const check = new Transform({transform: (chunk, _, next) => (hash.update(chunk), next(null, chunk))});
  await pipeline(Readable.fromWeb(res.body), check, createWriteStream(zip));
  if (hash.digest('hex') !== SHA) {
    rmSync(zip);
    throw new Error('The Hindi voices did not download correctly. Please run this again.');
  }
  const fd = openSync(zip, 'r');
  const files = listZip(fd, statSync(zip).size);
  closeSync(fd);
  for (const part of ['fastpitch', 'hifigan']) {
    const {at, size: length, packed} = files[`hi/${part}/best_model.pth`];
    await pipeline(createReadStream(zip, {start: at, end: at + length - 1}), ...(packed ? [createInflateRaw()] : []), createWriteStream(`${DIR}/${part}.pth`));
  }
  rmSync(zip);
  copyWeights(weights, file);
  for (const part of ['fastpitch', 'hifigan']) rmSync(`${DIR}/${part}.pth`);
  return letters;
};

let loaded;
const load = async () => {
  const letters = await fetchModel();
  const ort = await import('onnxruntime-node');
  const [read, speak] = [await ort.InferenceSession.create(`${DIR}/read.onnx`), await ort.InferenceSession.create(`${DIR}/speak.onnx`)];
  return {ort, read, speak, ids: new Map(letters.map((letter, i) => [letter, i]))};
};

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const join32 = (parts) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** Says one sentence. Gives the sound, and the second at which each letter starts. */
const saySentence = async (text, {id, push}, {lift, swing, quick}) => {
  const {ort, read, speak, ids} = loaded;
  const letters = [...text];
  const numbers = (list) => new ort.Tensor('int64', BigInt64Array.from(list, BigInt), [list.length]);
  const made = await read.run({letters: new ort.Tensor('int64', BigInt64Array.from(letters, (l) => BigInt(ids.get(l))), [1, letters.length]), speaker: numbers([id])});

  const frames = Array.from(made.hold.data, (v) => Math.max(1, Math.round((Math.exp(v) - 1) / quick)));
  const starts = [];
  let at = LEAD;
  for (const f of frames) {
    starts.push((at * FRAME) / RATE);
    at += f;
  }
  const notes = Array.from(made.pitch.data, (v) => NOTE + v * STEP);
  const usual = middle(notes.filter((_, i) => /\p{L}/u.test(letters[i])));
  const pitch = Float32Array.from(notes, (hz) => (usual * 2 ** ((lift * push) / 12) * (Math.max(40, hz) / usual) ** swing - NOTE) / STEP);
  const {sound} = await speak.run({hidden: made.hidden, pitch: new ort.Tensor('float32', pitch, made.pitch.dims), letter_at: numbers(frames.flatMap((f, i) => new Array(f).fill(i)))});
  return {audio: sound.data, starts};
};

/** Says a line with a feeling. Gives {audio, words}, where words are the seconds at which its words start. */
export const sayHindi = async ({text, voice, pace, feel}, rate) => {
  loaded ??= await load();
  const how = feelings[feel];
  const sentences = [[]];
  for (const word of text.trim().split(/\s+/)) {
    sentences.at(-1).push(word);
    if (/[।.!?…]["'”’)]*$/.test(word)) sentences.push([]);
  }
  const parts = [];
  const words = [];
  let length = 0;
  for (const sentence of sentences.filter((s) => s.length > 0)) {
    const spoken = sentence.map((w) => w.normalize('NFC').replace(/[।…]|\.{2,}/g, '.').replace(/[–—]/g, ',').replace(/["'“”‘’()]/g, ''));
    const line = spoken.join(' ');
    if (!/\p{L}/u.test(line)) {
      words.push(...sentence.map(() => length / RATE));
      continue;
    }
    const {audio, starts} = await saySentence(line, speakers[voice], {...how, quick: how.quick * pace});
    const loud = (v) => Math.abs(v) > 0.01;
    const from = Math.max(0, audio.findIndex(loud) - Math.round(RATE * 0.02));
    const to = Math.min(audio.length, audio.findLastIndex(loud) + Math.round(RATE * 0.06));
    let letter = 0;
    for (const word of spoken) {
      words.push((length + Math.max(0, (starts[letter] ?? 0) * RATE - from)) / RATE);
      letter += [...word].length + 1;
    }
    const quiet = new Float32Array(Math.round((RATE * how.rest) / pace));
    parts.push(audio.slice(from, to), quiet);
    length += to - from + quiet.length;
  }
  parts.pop();
  const audio = resample(join32(parts), RATE / rate);
  return {audio: how.air ? breathe(audio, rate, how.air) : audio, words};
};
