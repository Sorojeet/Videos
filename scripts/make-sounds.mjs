// Writes the sound effects, the suspense music and the music box. They are generated here from scratch, so there is nothing to license.
// Run: node scripts/make-sounds.mjs
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const RATE = 44100;
const TAU = Math.PI * 2;
/** When each knock lands. The door on screen moves at the same moments. */
const {knock, pound, bang} = JSON.parse(readFileSync('src/core/sounds.json', 'utf8'));
const {sin, exp, min, max, abs} = Math;

let seed = 11;
const hiss = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

const make = (seconds, loop = false) => {
  const out = new Float32Array(Math.round(seconds * RATE));
  /** Adds a sound that starts at a second. In a loop, what runs past the end carries on at the start. */
  const add = (at, length, wave) => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < length * RATE; i++) {
      const k = loop ? (start + i) % out.length : start + i;
      if (k < out.length) out[k] += wave(i / RATE) * min(1, (length - i / RATE) * 40);
    }
  };
  return {out, add};
};

/** Knuckles on wood: a click, the ring of the panel, and the thud of the door in its frame. */
const rap = (add, at, weight, deep = 1) => {
  let low = 0;
  add(at, 0.09, (t) => ((low += 0.35 * (hiss() - low)), low * exp(-t * 90) * 1.1 * weight));
  for (const [hz, level, fade] of [[172, 0.7, 26], [291, 0.42, 34], [437, 0.25, 48], [688, 0.12, 70]]) {
    add(at, 0.4, (t) => sin(TAU * hz * deep * t) * exp(-t * fade) * level * weight);
  }
  add(at, 0.5, (t) => sin(TAU * (62 * deep * t + 2.2 * (1 - exp(-t * 26)))) * exp(-t * 13) * 0.9 * weight);
};
const room = (out, list) => {
  const dry = out.slice();
  for (const [seconds, gain] of list) {
    const d = Math.round(seconds * RATE);
    for (let i = d; i < out.length; i++) out[i] += dry[i - d] * gain;
  }
};
const beat = (add, at, level) => {
  // lub, then a lighter dub
  for (const [late, hz, gain] of [[0, 52, 1], [0.27, 64, 0.62]]) {
    add(at + late, 0.4, (t) => (sin(TAU * (hz * t + 0.9 * (1 - exp(-t * 40)))) + 0.4 * sin(TAU * hz * 2.02 * t)) * min(1, t * 160) * exp(-t * 15) * level * gain);
  }
};

mkdirSync('public/sounds', {recursive: true});
{
  const {out, add} = make(1.7);
  knock.raps.forEach((at, i) => rap(add, at, 0.85 + i * 0.07));
  room(out, [[0.037, 0.2], [0.083, 0.13], [0.15, 0.07]]);
  save('sounds/knock', out, 0.8);
}
{
  const {out, add} = make(2.2);
  pound.raps.forEach((at, i) => rap(add, at, 0.9 + (i % 3) * 0.1, 0.8));
  room(out, [[0.041, 0.3], [0.09, 0.2], [0.17, 0.12]]);
  save('sounds/pound', out.map((v) => Math.tanh(v * 1.5)), 0.92);
}
{
  const {out, add} = make(3);
  for (const at of bang.raps) {
    rap(add, at, 1.6, 0.62);
    add(at, 2.4, (t) => sin(TAU * (38 * t + 1.6 * (1 - exp(-t * 20)))) * exp(-t * 2.4) * 0.9);
  }
  room(out, [[0.053, 0.4], [0.12, 0.3], [0.23, 0.22], [0.41, 0.15], [0.66, 0.09]]);
  save('sounds/bang', out.map((v) => Math.tanh(v * 1.8)), 0.98);
}
{
  const {out, add} = make(0.8);
  for (const at of [0, 0.3]) {
    add(at, 0.22, (t) => Math.tanh(3 * sin(TAU * 158 * t)) * (0.7 + 0.3 * sin(TAU * 27 * t)) * min(1, t * 90) * min(1, (0.22 - t) * 60) * 0.5 + sin(TAU * 316 * t) * 0.15);
  }
  save('sounds/buzz', out, 0.5);
}
{
  const {out, add} = make(9);
  for (let i = 0, at = 0.02; at < 8.3; i++, at += max(0.62, 0.92 - i * 0.03)) beat(add, at, 1);
  save('sounds/heartbeat', out.map((v) => Math.tanh(v * 1.3)), 0.9);
}
{
  const {out, add} = make(2.4);
  add(0, 0.05, (t) => hiss() * exp(-t * 120));
  add(0, 2.2, (t) => (sin(TAU * (30 * t + 38 * (1 - exp(-t * 2.4)))) + 0.4 * sin(TAU * (61 * t + 78 * (1 - exp(-t * 2.4))))) * exp(-t * 1.7) * 0.9);
  save('sounds/powercut', out, 0.85);
}
{
  // A low drone that swells and sours, with a slow heartbeat underneath. Every part repeats a whole number of times.
  const seconds = 32;
  const {out, add} = make(seconds, true);
  const whole = (hz) => Math.round(hz * seconds) / seconds;
  const slow = (turns, shift = 0) => (t) => 0.5 - 0.5 * Math.cos((TAU * turns * t) / seconds + shift);
  const layers = [
    [36.7, 0.5, () => 1], [36.95, 0.4, () => 1], [73.4, 0.32, slow(2)], [73.9, 0.26, slow(3, 1)], [110.1, 0.13, slow(2, 2)],
    [146.8, 0.1, slow(1)], [155.6, 0.09, slow(1)], [233.1, 0.05, slow(3, 2.4)], [622.3, 0.016, slow(2, 3)], [659.3, 0.014, slow(2, 3.4)],
  ];
  for (const [hz, level, swell] of layers) {
    const f = whole(hz);
    for (let i = 0; i < out.length; i++) out[i] += sin(TAU * f * (i / RATE)) * level * swell(i / RATE) * 0.6;
  }
  for (let i = 0; i < 28; i++) beat(add, (i * seconds) / 28, 0.62);
  // Something metal, far away.
  for (const [at, hz] of [[5, 523], [13.5, 494], [21, 554], [28.2, 466]]) {
    for (const [k, g] of [[1, 1], [2.76, 0.5], [5.4, 0.2]]) add(at, 4.5, (t) => sin(TAU * hz * k * t) * min(1, t * 30) * exp(-t * 1.5) * 0.035 * g);
  }
  save('music/suspense', out, 0.8);
}

{
  // The ground shaking, with things rattling on shelves.
  const {out, add} = make(3.2);
  let low = 0;
  add(0, 3.2, (t) => ((low += 0.02 * (hiss() - low)), (low * 9 + sin(TAU * 31 * t) * 0.35 + sin(TAU * 43 * t + 1) * 0.2) * min(1, t * 5) * min(1, (3.2 - t) * 1.3)));
  for (let i = 0; i < 26; i++) add(0.25 + i * 0.095 + (i % 3) * 0.02, 0.09, (t) => sin(TAU * (1900 + (i % 5) * 310) * t) * exp(-t * 70) * 0.09);
  save('sounds/rumble', out.map((v) => Math.tanh(v * 1.4)), 0.9);
}
{
  const {out, add} = make(0.7);
  let low = 0;
  add(0, 0.7, (t) => ((low += (0.03 + 0.35 * sin(Math.PI * min(1, t / 0.6))) * (hiss() - low)), low * sin(Math.PI * min(1, t / 0.65)) ** 2));
  save('sounds/whoosh', out, 0.55);
}
{
  const {out, add} = make(2.6);
  for (const [at, hz] of [[0, 1046.5], [0.09, 1318.5], [0.18, 1568], [0.27, 2093]]) for (const [k, g] of [[1, 1], [2.76, 0.3]]) add(at, 2.2, (t) => sin(TAU * hz * k * t) * exp(-t * 3.2) * g);
  save('sounds/chime', out, 0.5);
}
{
  // A forehead against thick glass.
  const {out, add} = make(1.6);
  add(0, 0.4, (t) => sin(TAU * (70 * t + 2.5 * (1 - exp(-t * 30)))) * exp(-t * 14));
  for (const [hz, g] of [[820, 0.35], [1490, 0.2], [2310, 0.12]]) add(0, 1.5, (t) => sin(TAU * hz * t) * exp(-t * 5) * g);
  save('sounds/thud', out, 0.85);
}
{
  const {out, add} = make(4);
  for (let i = 0; i < 8; i++) add(i * 0.5, 0.06, (t) => (hiss() * 0.3 + sin(TAU * (i % 2 ? 1700 : 2200) * t)) * exp(-t * 110));
  save('sounds/tick', out, 0.45);
}
{
  // Climbs for two seconds and stops dead, just before a reveal.
  const {out, add} = make(2.1);
  add(0, 2, (t) => (sin(TAU * (90 * t + 95 * t * t)) * 0.5 + sin(TAU * (91.5 * t + 96 * t * t)) * 0.5 + hiss() * 0.25 * (t / 2)) * (t / 2) ** 2);
  save('sounds/riser', out, 0.6);
}
{
  // A wind-up music box in a minor key, with a low hum that keeps it from feeling safe. 12 bars of 3.
  const beatLength = 0.42;
  const {out, add} = make(beatLength * 36, true);
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const pin = (at, n, level) => add(at, 2.2, (t) => (sin(TAU * hz(n) * t) + 0.45 * sin(TAU * hz(n) * 3.01 * t) * exp(-t * 9) + 0.2 * sin(TAU * hz(n) * 5.4 * t) * exp(-t * 22)) * exp(-t * 2.6) * min(1, t * 900) * level);
  const roots = [57, 57, 53, 53, 50, 50, 52, 52, 57, 53, 52, 57];
  const tune = [[76, 81, 84], [83, 81, null], [77, 81, 84], [86, 84, null], [74, 77, 81], [82, 81, null], [76, 80, 83], [86, 83, 80], [84, 81, 76], [77, 81, 77], [76, 80, 76], [81, null, null]];
  roots.forEach((root, bar) => {
    const at = bar * 3 * beatLength;
    pin(at, root + 12, 0.35);
    pin(at + beatLength, root + 19, 0.2);
    pin(at + beatLength * 2, root + 24, 0.2);
    tune[bar].forEach((n, i) => n !== null && pin(at + i * beatLength, n, 0.55));
    add(at, beatLength * 3.2, (t) => (sin(TAU * hz(root - 24) * t) + 0.5 * sin(TAU * hz(root - 12) * 1.003 * t)) * min(1, t * 3) * min(1, max(0, beatLength * 3.2 - t) * 3) * 0.32);
  });
  save('music/musicbox', out, 0.75);
}
{
  // Small shoes running on dust.
  const {out, add} = make(4);
  for (let i = 0; i < 12; i++) {
    let low = 0;
    const weight = i % 2 ? 0.8 : 1;
    add(0.05 + i * 0.32, 0.16, (t) => ((low += 0.22 * (hiss() - low)), (low * 1.2 + sin(TAU * 84 * t) * 0.5) * min(1, t * 200) * exp(-t * 34) * weight));
  }
  save('sounds/steps', out, 0.6);
}

function save(name, audio, level) {
  const peak = audio.reduce((m, v) => max(m, abs(v)), 1e-6);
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
  audio.forEach((v, i) => wav.writeInt16LE(Math.round((v / peak) * level * 32767), 44 + i * 2));
  const tmp = join(tmpdir(), `sound-${process.pid}.wav`);
  writeFileSync(tmp, wav);
  const {status, stderr} = spawnSync(process.execPath, ['node_modules/@remotion/cli/remotion-cli.js', 'ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-b:a', '128k', `public/${name}.mp3`]);
  rmSync(tmp, {force: true});
  if (status !== 0) throw new Error(`Could not save ${name}: ${stderr}`);
  console.log(`public/${name}.mp3`);
}
