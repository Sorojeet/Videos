// npm run voices [-- <story>]
// Records the spoken lines in the stories with Kokoro, an open text-to-speech model that runs on this computer.
// Only new or changed lines are recorded. The first run downloads the model (about 200 MB) to .models/.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const RELEASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/';
const FILES = {
  'kokoro-v1.0.fp16.onnx': 'c1610a859f3bdea01107e73e50100685af38fff88f5cd8e5c56df109ec880204',
  'voices-v1.0.bin': 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d',
};
const RATE = 24000;
const MOUTHS_PER_SECOND = 30;
const LIMIT = 400;
/** First letter of a voice name is its accent. Kokoro has other languages too, but phonemizer only knows English. */
const LANGUAGES = {a: 'en-us', b: 'en-gb'};
const MANIFEST = 'src/voices.json';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const voices = read('src/core/voices.json');
const only = process.argv[2];

const readLines = (id) => {
  const story = read(`stories/${id}.json`);
  return (story.scenes ?? []).flatMap((scene) =>
    (scene.says ?? []).map((line) => {
      const speaker = (story.cast ?? []).find((c) => c.id === line.who);
      const voice = speaker ? (speaker.voice ?? voices.character) : (story.narrator ?? voices.narrator);
      if (!voices.all.includes(voice)) {
        console.error(`stories/${id}.json: there is no voice called "${voice}".\nVoices: ${voices.all.join(', ')}`);
        process.exit(1);
      }
      return {voice, pace: speaker?.pace ?? 1, text: line.text};
    }),
  );
};
/** Must match keyOf in src/core/voice.ts. */
const keyOf = ({voice, pace, text}) => `${voice}|${pace}|${text}`;

const ids = readdirSync('stories').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
if (only && !ids.includes(only)) {
  console.error(`There is no story called "${only}". Stories: ${ids.join(', ')}`);
  process.exit(1);
}
const manifest = existsSync(MANIFEST) ? read(MANIFEST) : {};
const done = (line) => manifest[keyOf(line)] && existsSync(`public/${manifest[keyOf(line)].file}`);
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
  for (const [name, sha] of Object.entries(FILES)) {
    const file = `.models/${name}`;
    if (existsSync(file)) continue;
    console.log(`Downloading ${name}...`);
    const res = await fetch(RELEASE + name);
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
  const {phonemize} = await import('phonemizer');
  const vocab = read('scripts/kokoro-vocab.json');
  const session = await ort.InferenceSession.create('.models/kokoro-v1.0.fp16.onnx');
  const styles = loadStyles(new Set([...todo.values()].map((l) => l.voice)));
  mkdirSync('public/voices', {recursive: true});

  /** Spelling to sounds. Punctuation is kept, because Kokoro uses it for pauses and tone. */
  const sounds = async (text, voice) => {
    const clean = text.replace(/[‘’]/g, "'").replace(/[«»]/g, '"').replace(/ [-–] /g, ' — ');
    let out = '';
    for (const bit of clean.split(/(\s*[;:,.!?—…"“”()]+(?=\s|$|["”)])\s*|\s*["“(—…]\s*)/)) {
      if (!bit) continue;
      out += /[\p{L}\p{N}]/u.test(bit) ? (await phonemize(bit, LANGUAGES[voice[0]])).join(' ') : bit;
    }
    out = out.replace(/\([a-z-]+\)/g, '').replace(/ʲ/g, 'j').replace(/x/g, 'k').replace(/ɬ/g, 'l').replace(/r/g, 'ɹ').replace(/ z(?=[;:,.!?—…"“” ]|$)/g, 'z');
    return [...out.trim()].filter((c) => c in vocab).join('');
  };

  const say = async (phonemes, {voice, pace}) => {
    const tokens = [...phonemes].map((c) => vocab[c]);
    const row = Math.min(tokens.length, 510) - 1;
    const input = session.inputNames.includes('input_ids') ? 'input_ids' : 'tokens';
    const result = await session.run({
      [input]: new ort.Tensor('int64', BigInt64Array.from([0, ...tokens, 0], BigInt), [1, tokens.length + 2]),
      style: new ort.Tensor('float32', styles[voice].slice(row * 256, (row + 1) * 256), [1, 256]),
      speed: new ort.Tensor('float32', Float32Array.of(pace), [1]),
    });
    return result[session.outputNames[0]].data;
  };

  for (const [key, line] of todo) {
    const phonemes = await sounds(line.text, line.voice);
    if (!phonemes) throw new Error(`There is nothing to say in "${line.text}".`);
    // The model takes about 500 sounds at a time, so long lines are recorded sentence by sentence.
    const chunks = [''];
    for (const piece of phonemes.match(/[^.!?…;,]+[.!?…;,"” ]*|.+/g)) {
      for (let i = 0; i < piece.length; i += LIMIT) {
        const part = piece.slice(i, i + LIMIT);
        if (chunks.at(-1).length + part.length > LIMIT) chunks.push('');
        chunks[chunks.length - 1] += part;
      }
    }
    const takes = [];
    for (const chunk of chunks) takes.push(trim(await say(chunk.trim(), line)), new Float32Array(RATE * 0.12));
    const audio = join32(takes.slice(0, -1));
    const file = `voices/${createHash('sha1').update(key).digest('hex').slice(0, 12)}.mp3`;
    writeMp3(audio, `public/${file}`);
    manifest[key] = {file, seconds: round(audio.length / RATE), words: await wordTimes(line, audio.length / RATE, sounds), mouth: mouths(audio)};
    save();
    console.log(`Recorded ${line.voice}: ${line.text}`);
  }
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

/** Cuts the quiet from both ends and evens out the loudness. */
function trim(audio) {
  const peak = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  const loud = (v) => Math.abs(v) > peak * 0.02;
  const pad = RATE * 0.04;
  const from = Math.max(0, audio.findIndex(loud) - pad);
  const to = Math.min(audio.length, audio.findLastIndex(loud) + pad);
  return audio.slice(from, to).map((v) => (v / peak) * 0.89);
}

/** Estimates when each word starts from how many sounds it has, with extra time for punctuation. */
async function wordTimes(line, seconds, sounds) {
  const weights = [];
  for (const word of line.text.split(/\s+/)) {
    const said = (await sounds(word, line.voice)).replace(/[ˈˌ;:,.!?—…"“”() ]/g, '').length;
    weights.push(said + 1 + (/[.!?…]["”]?$/.test(word) ? 5 : /[,;:—]$/.test(word) ? 3 : 0));
  }
  // The pause after the last word was trimmed off.
  weights[weights.length - 1] = Math.max(1, weights.at(-1) - 5);
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  return weights.map((w) => {
    const start = round((at / total) * seconds);
    at += w;
    return start;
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
