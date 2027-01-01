// npm run voices [-- <story>]
// Records the spoken lines in the stories with Kokoro, an open text-to-speech model that runs on this computer.
// Voices that start with kid_ or act_ are acted by scripts/acting.mjs instead.
// Only new or changed lines are recorded. Add --again to record every line of a story afresh, or --line="some words" for only the lines with those words.
// The first run downloads the model (about 220 MB) to .models/.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {isActed, loudness, tell} from './acting.mjs';
import {pronounce} from './pronounce.mjs';

const RELEASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/';
const WORDS = 'https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/';
const FILES = {
  'kokoro-v1.0.fp16.onnx': [RELEASE, 'c1610a859f3bdea01107e73e50100685af38fff88f5cd8e5c56df109ec880204'],
  'voices-v1.0.bin': [RELEASE, 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'],
  'us_gold.json': [WORDS, 'dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f'],
  'us_silver.json': [WORDS, 'de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475'],
  'gb_gold.json': [WORDS, '29e62f4b60261c88f7f3c2c7811ca3825978948090b72d2b27d565b729282f71'],
  'gb_silver.json': [WORDS, '48131e2d92ccc41655f4543e87e0f938e71463eb5a54be7f0693bb712ebb6bce'],
};
const RATE = 24000;
const MOUTHS_PER_SECOND = 30;
const LIMIT = 300;
/** Kokoro hurries short lines. Anything faster than this many sounds a second is recorded again, slower. */
const SOUNDS_PER_SECOND = 12;
/** Seconds of silence after a sentence, and after words that trail off... */
const PAUSE = 0.32;
const TRAIL = 0.5;
/** How loud an acted line is: the average of the parts with a voice in them. */
const TALK = 0.15;
const MANIFEST = 'src/voices.json';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const voices = read('src/core/voices.json');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const redo = process.argv.find((a) => a.startsWith('--line='))?.slice(7);
const again = process.argv.includes('--again');

/** The story writer's sample is recorded too, because its page plays it. */
const SAMPLE = 'writer-sample';
const fileOf = (id) => (id === SAMPLE ? 'src/writer/screenplay.json' : `stories/${id}.json`);
const readLines = (id) => {
  const story = read(fileOf(id));
  return (story.scenes ?? []).flatMap((scene) =>
    (scene.says ?? []).map((line) => {
      const speaker = (story.cast ?? []).find((c) => c.id === line.who);
      const voice = speaker ? (speaker.voice ?? voices.character) : (story.narrator ?? voices.narrator);
      if (!voices.all.includes(voice)) {
        console.error(`${fileOf(id)}: there is no voice called "${voice}".\nVoices: ${voices.all.join(', ')}`);
        process.exit(1);
      }
      return {voice, pace: speaker ? (speaker.pace ?? 1) : (story.narratorPace ?? 1), text: line.text, effect: line.effect ?? 'none', feel: line.feel ?? 'plain'};
    }),
  );
};
/** Must match keyOf in src/core/voice.ts. */
const keyOf = ({voice, pace, text, effect, feel}) => `2|${voice}|${pace}|${text}${effect === 'none' ? '' : `|${effect}`}${feel === 'plain' ? '' : `|feel:${feel}`}`;

const ids = [SAMPLE, ...readdirSync('stories').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))];
if (only && !ids.includes(only)) {
  console.error(`There is no story called "${only}". Stories: ${ids.join(', ')}`);
  process.exit(1);
}
const manifest = existsSync(MANIFEST) ? read(MANIFEST) : {};
const done = (line) => !again && !(redo && line.text.includes(redo)) && manifest[keyOf(line)] && existsSync(`public/${manifest[keyOf(line)].file}`);
const todo = new Map((only ? [only] : ids).flatMap(readLines).filter((l) => !done(l)).map((l) => [keyOf(l), l]));
const save = () => writeFileSync(MANIFEST, `{\n${Object.keys(manifest).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(manifest[k])}`).join(',\n')}\n}\n`);

if (todo.size > 0) {
  await record().catch((error) => {
    console.error(`Could not record the voices. ${error.message ?? error}`);
    process.exit(1);
  });
}
if (!only) tidy();

/** Removes recordings of lines that no story has any more. */
function tidy() {
  const used = new Set(ids.flatMap(readLines).map(keyOf));
  const stale = Object.keys(manifest).filter((k) => !used.has(k));
  for (const key of stale) {
    rmSync(`public/${manifest[key].file}`, {force: true});
    delete manifest[key];
  }
  if (stale.length) save();
  console.log(`Voices are up to date: ${used.size} lines${stale.length ? `, ${stale.length} old ones removed` : ''}.`);
}

async function fetchModel() {
  mkdirSync('.models', {recursive: true});
  for (const [name, [from, sha]] of Object.entries(FILES)) {
    const file = `.models/${name}`;
    if (existsSync(file)) continue;
    console.log(`Downloading ${name}...`);
    const res = await fetch(from + name);
    if (!res.ok) throw new Error(`Could not download ${name}: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${file}.part`));
    const got = createHash('sha256').update(readFileSync(`${file}.part`)).digest('hex');
    if (got !== sha) {
      rmSync(`${file}.part`);
      throw new Error(`${name} did not download correctly. Please run this again.`);
    }
    renameSync(`${file}.part`, file);
  }
}

/** The voices file is an uncompressed zip of .npy arrays, each 510 styles of 256 numbers. */
function loadStyles(names) {
  const zip = readFileSync('.models/voices-v1.0.bin');
  const styles = {};
  let at = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const count = zip.readUInt16LE(at + 10);
  at = zip.readUInt32LE(at + 16);
  for (let i = 0; i < count; i++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength).replace('.npy', '');
    if (names.has(name)) {
      const head = zip.readUInt32LE(at + 42);
      const npy = head + 30 + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28);
      const data = npy + 10 + zip.readUInt16LE(npy + 8);
      styles[name] = Float32Array.from({length: 510 * 256}, (_, k) => zip.readFloatLE(data + k * 4));
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return styles;
}

async function record() {
  await fetchModel();
  const ort = await import('onnxruntime-node');
  const vocab = read('scripts/kokoro-vocab.json');
  const session = await ort.InferenceSession.create('.models/kokoro-v1.0.fp16.onnx');
  const styles = loadStyles(new Set([...todo.values()].map((l) => l.voice).filter((v) => !isActed(v))));
  mkdirSync('public/voices', {recursive: true});

  const run = async (words, voice, speed) => {
    const tokens = spell(words).map((c) => vocab[c]);
    const row = Math.min(tokens.length, 510) - 1;
    const input = session.inputNames.includes('input_ids') ? 'input_ids' : 'tokens';
    const result = await session.run({
      [input]: new ort.Tensor('int64', BigInt64Array.from([0, ...tokens, 0], BigInt), [1, tokens.length + 2]),
      style: new ort.Tensor('float32', styles[voice].slice(row * 256, (row + 1) * 256), [1, 256]),
      speed: new ort.Tensor('float32', Float32Array.of(speed), [1]),
    });
    return trim(result[session.outputNames[0]].data);
  };
  const spell = (words) => [...words.map((w) => w.before + w.sounds + w.after).join(' ')].filter((c) => c in vocab);
  const count = (words) => words.reduce((n, w) => n + sizeOf(w), 0);

  /** Records one sentence at a talking speed, whatever its length. */
  const say = async (words, line) => {
    const {voice, pace} = line;
    const first = await run(words, voice, pace);
    const rate = count(words) / (first.length / RATE);
    const limit = SOUNDS_PER_SECOND * pace;
    // Below about 0.7 the voice starts to drag.
    return rate > limit ? run(words, voice, Math.max(0.7, (pace * limit) / rate)) : first;
  };

  // Acted voices tell a story's lines together, so each one leads into the next.
  for (const id of only ? [only] : ids) {
    const lines = readLines(id).filter((l) => isActed(l.voice));
    for (const voice of new Set(lines.map((l) => l.voice))) {
      const own = lines.filter((l) => l.voice === voice);
      if (!own.some((l) => todo.has(keyOf(l)))) continue;
      console.log(`${voice} tells ${id}:`);
      const told = await tell(own, voice, RATE, (l) => todo.has(keyOf(l)), redo ? 2 : 1);
      for (const [i, line] of told.entries()) {
        const key = keyOf(own[i]);
        if (!line || !todo.delete(key)) continue;
        const {audio, words} = line;
        const from = Math.max(0, audio.findIndex((v) => Math.abs(v) > 0.006) / RATE - 0.03);
        keep(key, steady(colour(trim(audio), own[i].effect), loudness(own[i].feel)), words.map((v, k) => (k === 0 ? 0 : round(Math.max(0, v - from)))));
      }
    }
  }

  for (const [key, line] of todo) {
    const words = await pronounce(line.text, line.voice);
    if (count(words) === 0) throw new Error(`There is nothing to say in "${line.text}".`);
    const takes = [];
    const times = [];
    let length = 0;
    const sentences = split(words);
    for (const [i, sentence] of sentences.entries()) {
      const take = await say(sentence, line);
      times.push(...wordTimes(sentence, length / RATE, take.length / RATE));
      const rest = i === sentences.length - 1 ? 0 : sentence.at(-1).after.includes('…') ? TRAIL : PAUSE;
      const silence = new Float32Array(Math.round((RATE * rest) / line.pace));
      takes.push(take, silence);
      length += take.length + silence.length;
    }
    keep(key, level(colour(join32(takes), line.effect), 1), times);
    console.log(`Recorded ${line.voice}: ${line.text}`);
  }
}

function keep(key, audio, words) {
  const file = `voices/${createHash('sha1').update(key).digest('hex').slice(0, 12)}.mp3`;
  writeMp3(audio, `public/${file}`);
  manifest[key] = {file, seconds: round(audio.length / RATE), words, mouth: mouths(audio)};
  save();
}

function round(v) {
  return Math.round(v * 100) / 100;
}

function join32(parts) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Cuts the quiet from both ends, but lets the last sound die away. */
function trim(audio) {
  const loud = (v) => Math.abs(v) > 0.006;
  const from = Math.max(0, audio.findIndex(loud) - RATE * 0.03);
  const to = Math.min(audio.length, audio.findLastIndex(loud) + RATE * 0.1);
  const out = audio.slice(from, to);
  const fade = Math.min(out.length, RATE * 0.05);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

/** Same loudness for every line, without changing one sentence against another. */
function level(audio, loud) {
  const peak = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  return audio.map((v) => (v / peak) * 0.89 * loud);
}

/** Brings every acted line to one loudness as the ear hears it. Evening out the peaks instead lets lines differ by 9 decibels. */
function steady(audio, loud) {
  const step = RATE / 50;
  const power = Array.from({length: Math.floor(audio.length / step)}, (_, i) => audio.subarray(i * step, (i + 1) * step).reduce((s, v) => s + v * v, 0) / step);
  const top = power.reduce((a, b) => Math.max(a, b), 1e-9);
  const heard = power.filter((v) => v > top * 0.02);
  const gain = (TALK * loud) / Math.sqrt(heard.reduce((a, b) => a + b, 0) / heard.length);
  // The few loudest peaks are rounded off, so none of them crackle.
  return audio.map((v) => {
    const x = Math.abs(v * gain);
    return Math.sign(v) * (x < 0.6 ? x : 0.6 + 0.28 * Math.tanh((x - 0.6) / 0.28));
  });
}

/** One pass of a simple filter that keeps what is below (or above) a pitch. */
function filter(audio, hz, keep) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let low = 0;
  return audio.map((v) => {
    low += a * (v - low);
    return keep === 'below' ? low : v - low;
  });
}

/** Adds fading repeats, with room at the end for them to die away. */
function repeats(audio, list, tail) {
  const out = new Float32Array(audio.length + Math.round(RATE * tail));
  out.set(audio);
  for (const [seconds, gain] of list) audio.forEach((v, i) => (out[i + Math.round(seconds * RATE)] += v * gain));
  return out;
}

function colour(audio, effect) {
  if (effect === 'door') return repeats(filter(filter(audio, 1500, 'below'), 1500, 'below'), [[0.031, 0.35], [0.067, 0.2]], 0.1);
  if (effect === 'phone') return filter(filter(filter(audio, 450, 'above'), 350, 'above'), 3600, 'below');
  if (effect === 'echo') return repeats(audio, [[0.09, 0.4], [0.19, 0.3], [0.33, 0.2], [0.52, 0.12]], 0.55);
  return audio;
}

function sizeOf(word) {
  return word.sounds.replace(/[ˈˌː ]/g, '').length;
}

/** Splits a line into sentences. Very short ones stay with the next, because Kokoro says them better in company. */
function split(words) {
  const out = [[]];
  let size = 0;
  for (const word of words) {
    out.at(-1).push(word);
    size += sizeOf(word) + 3;
    if (word.after.includes('…') || (/[.!?]/.test(word.after) && size > 14) || size > LIMIT) {
      out.push([]);
      size = 0;
    }
  }
  return out.filter((s) => s.length > 0);
}

/** Estimates when each word of a sentence starts from how many sounds it has. */
function wordTimes(words, start, seconds) {
  const weights = words.map((w, i) => sizeOf(w) + 0.6 + (i < words.length - 1 && w.after ? (/[.!?]/.test(w.after) ? 4 : 2) : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  return weights.map((w) => {
    const time = round(start + (at / total) * seconds);
    at += w;
    return time;
  });
}

function mouths(audio) {
  const step = RATE / MOUTHS_PER_SECOND;
  const levels = Array.from({length: Math.ceil(audio.length / step)}, (_, i) => {
    const slice = audio.subarray(i * step, (i + 1) * step);
    return Math.sqrt(slice.reduce((s, v) => s + v * v, 0) / slice.length);
  });
  const top = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] || 1;
  return levels.map((v) => (v < top * 0.12 ? 0 : round(Math.min(1, v / top) ** 0.7)));
}

function writeMp3(audio, file) {
  const wav = Buffer.alloc(44 + audio.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + audio.length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(audio.length * 2, 40);
  audio.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  const tmp = join(tmpdir(), `voice-${process.pid}.wav`);
  writeFileSync(tmp, wav);
  // Remotion brings its own ffmpeg, so there is nothing extra to install.
  const {status, stderr} = spawnSync(process.execPath, ['node_modules/@remotion/cli/remotion-cli.js', 'ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-b:a', '96k', file]);
  rmSync(tmp, {force: true});
  if (status !== 0) throw new Error(`Could not save ${file}: ${stderr}`);
}
