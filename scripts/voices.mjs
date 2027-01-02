// npm run voices [-- <story>]
// Records the spoken lines in the stories with Kokoro, an open text-to-speech model that runs on this computer.
// Voices that start with act_ are acted by scripts/acting.mjs instead, and the ones that start with hi_ speak Hindi with scripts/hindi.mjs.
// Only new or changed lines are recorded. Add --again to record every line of a story afresh, or --line="some words" for only the lines with those words.
// The first run downloads the models it needs to .models/.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {between, isActed, letters, levels, listen, loudness, match, quietest, resample, tell} from './acting.mjs';
import {hindiLoudness, hindiProblem, isHindi, sayHindi} from './hindi.mjs';
import {pronounce} from './pronounce.mjs';

const RELEASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/';
const WORDS = 'https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/';
const FILES = {
  'kokoro-v1.0.onnx': [RELEASE, '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5'],
  'voices-v1.0.bin': [RELEASE, 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'],
  'us_gold.json': [WORDS, 'dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f'],
  'us_silver.json': [WORDS, 'de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475'],
};
const RATE = 24000;
const MOUTHS_PER_SECOND = 30;
/** Kokoro's speed at pace 1. Sorojeet chose the voices at this speed. */
const SPEED = 0.9;
/** Kokoro sounds most natural saying a few sentences in one go, of about this many sounds. It can't say more than MOST. */
const TOGETHER = 150;
const MOST = 500;
/** Kokoro hurries a very short line said alone. Faster than this many sounds a second, it is said again, slower. */
const SHORT = 40;
const SOUNDS_PER_SECOND = 12;
/** How loud a line is: the average of the parts with a voice in them. */
const TALK = 0.15;
const MANIFEST = 'src/voices.json';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const voices = read('src/core/voices.json');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const redo = process.argv.find((a) => a.startsWith('--line='))?.slice(7);
const again = process.argv.includes('--again');

const fileOf = (id) => `stories/${id}.json`;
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
      const problem = isHindi(voice) ? hindiProblem(line.text) : /[\u0900-\u097f]/.test(line.text) ? 'Only the hi_ voices can say Hindi.' : undefined;
      if (problem) {
        console.error(`${fileOf(id)}: "${line.text}" can't be said by ${voice}. ${problem}`);
        process.exit(1);
      }
      return {voice, pace: speaker ? (speaker.pace ?? 1) : (story.narratorPace ?? 1), text: line.text, effect: line.effect ?? 'none', feel: line.feel ?? 'plain'};
    }),
  );
};
/** Must match keyOf in src/core/voice.ts. */
const keyOf = ({voice, pace, text, effect, feel}) => `2|${voice}|${pace}|${text}${effect === 'none' ? '' : `|${effect}`}${feel === 'plain' ? '' : `|feel:${feel}`}`;

const ids = readdirSync('stories').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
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
  mkdirSync('public/voices', {recursive: true});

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
        const from = leadOf(audio);
        keep(key, steady(colour(trim(audio), own[i].effect), loudness(own[i].feel)), words.map((v, k) => (k === 0 ? 0 : round(Math.max(0, v - from)))));
      }
    }
  }

  for (const [key, line] of todo) {
    if (!isHindi(line.voice)) continue;
    const {audio, words} = await sayHindi(line, RATE);
    const from = leadOf(audio);
    keep(key, steady(colour(trim(audio), line.effect), hindiLoudness(line.feel)), words.map((v, k) => (k === 0 ? 0 : round(Math.max(0, v - from)))));
    todo.delete(key);
    console.log(`Recorded ${line.voice}: ${line.text} (${line.feel})`);
  }

  if (todo.size > 0) await speak();
}

/** Seconds of quiet that trim takes off the front. */
function leadOf(audio) {
  return Math.max(0, audio.findIndex((v) => Math.abs(v) > 0.006) / RATE - 0.03);
}

/** Records the lines of the Kokoro voices. */
async function speak() {
  await fetchModel();
  const ort = await import('onnxruntime-node');
  const vocab = read('scripts/kokoro-vocab.json');
  const session = await ort.InferenceSession.create('.models/kokoro-v1.0.onnx');
  const hear = await listen();
  /** A child is a grown-up's voice on helium. */
  const helium = (voice) => voices.helium[voice] ?? {from: voice, lift: 1};
  const recipe = (voice) => voices.blends[helium(voice).from] ?? {[helium(voice).from]: 1};
  const styles = loadStyles(new Set([...todo.values()].flatMap((l) => Object.keys(recipe(l.voice)))));
  const input = session.inputNames.includes('input_ids') ? 'input_ids' : 'tokens';

  const spell = (words) => [...words.map((w) => w.before + w.sounds + w.after).join(' ')].filter((c) => c in vocab);
  const count = (words) => words.reduce((n, w) => n + sizeOf(w), 0);
  const run = async (words, voice, speed) => {
    const tokens = spell(words).map((c) => vocab[c]);
    const row = (tokens.length - 1) * 256;
    const {lift} = helium(voice);
    const style = new Float32Array(256);
    for (const [name, part] of Object.entries(recipe(voice))) for (let i = 0; i < 256; i++) style[i] += styles[name][row + i] * part;
    const result = await session.run({
      [input]: new ort.Tensor('int64', BigInt64Array.from([0, ...tokens, 0], BigInt), [1, tokens.length + 2]),
      style: new ort.Tensor('float32', style, [1, 256]),
      speed: new ort.Tensor('float32', Float32Array.of(speed / lift), [1]),
    });
    // Helium plays the voice faster, which makes it higher and smaller. It was said slower to make up for that.
    const audio = result[session.outputNames[0]].data;
    return trim(lift === 1 ? audio : resample(audio, lift));
  };

  /** Says lines in one go, then cuts them apart where the listening model hears each one start. Gives undefined for a line that can't be cut out cleanly. */
  const say = async (lines) => {
    const {voice, pace} = lines[0];
    const words = lines.flatMap((l) => l.words);
    let audio = await run(words, voice, SPEED * pace);
    const rate = count(words) / (audio.length / RATE);
    const limit = SOUNDS_PER_SECOND * pace;
    // Below about 0.7 the voice starts to drag.
    if (count(words) < SHORT && rate > limit) audio = await run(words, voice, Math.max(0.7, (SPEED * pace * limit) / rate));

    // A little silence on both sides helps the model hear the first and last words.
    const quiet = new Float32Array(audio.length + RATE);
    quiet.set(audio, RATE / 2);
    const script = lines.map((l) => l.words.map((w) => letters(w.text)));
    const {times} = match(script.flat().join(''), hear(quiet, RATE).map((h) => ({...h, at: Math.max(0, h.at - 0.5)})));
    const loud = levels(audio, RATE);
    let at = 0;
    const heard = script.map((line) => {
      const starts = line.map((word) => times.slice(at, (at += word.length)).find((v) => v !== undefined));
      const own = times.slice(at - line.join('').length, at);
      return {starts, first: own[0], last: own.at(-1), missed: own.filter((v) => v === undefined).length / own.length};
    });
    const cuts = [0, ...heard.slice(1).map(({first}, i) => (first === undefined || heard[i].last === undefined ? undefined : quietest(loud, heard[i].last, first + 0.06))), audio.length / RATE];
    return heard.map(({starts, missed}, i) => {
      const [from, to] = [cuts[i], cuts[i + 1]];
      if (lines.length > 1 && (from === undefined || to === undefined || missed > 0.1)) return undefined;
      const piece = audio.slice(Math.round(from * RATE), Math.round(to * RATE));
      const lead = leadOf(piece);
      const clean = trim(piece);
      const known = starts.map((v) => (v === undefined ? undefined : Math.max(0, v - from - lead - 0.04)));
      return {audio: clean, missed, words: known.map((v, k) => round(k === 0 ? 0 : (v ?? between(known, k, clean.length / RATE))))};
    });
  };

  // Each speaker's lines are said together, a few at a time, so that one leads into the next.
  for (const id of only ? [only] : ids) {
    const lines = readLines(id).filter((l) => !isActed(l.voice) && !isHindi(l.voice));
    for (const voice of new Set(lines.map((l) => l.voice))) {
      const passages = [];
      let size = Infinity;
      for (const line of lines.filter((l) => l.voice === voice)) {
        const words = await pronounce(line.text);
        if (count(words) === 0) throw new Error(`There is nothing to say in "${line.text}".`);
        if (spell(words).length > MOST) throw new Error(`This line is too long to say in one go. Split it into two: "${line.text}"`);
        if (size + count(words) > TOGETHER || passages.at(-1)[0].pace !== line.pace) {
          passages.push([]);
          size = 0;
        }
        passages.at(-1).push({...line, words});
        size += count(words);
      }
      for (const passage of passages) {
        if (!passage.some((l) => todo.has(keyOf(l)))) continue;
        const said = await say(passage);
        for (const [i, line] of passage.entries()) {
          const key = keyOf(line);
          if (!todo.delete(key)) continue;
          const {audio, words, missed} = said[i] ?? (await say([line]))[0];
          keep(key, steady(colour(audio, line.effect), 1), words);
          console.log(`Recorded ${voice}: ${line.text} (misheard ${Math.round(missed * 100)}%${said[i] ? '' : ', said alone'})`);
        }
      }
    }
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

/** Brings every line to one loudness as the ear hears it. Evening out the peaks instead lets lines differ by 9 decibels. */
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
