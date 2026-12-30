// Writes the two built-in music loops. They are generated here from scratch, so there is nothing to license.
// Needs ffmpeg. Run: node scripts/make-music.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const RATE = 44100;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

const tracks = {
  sunny: {bpm: 120, chords: [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]], tune: [0, null, 1, 2, null, 1, 2, 3], drums: true, soft: 5},
  calm: {bpm: 76, chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], tune: [0, null, 2, null, 1, null, 3, null], drums: false, soft: 1.8},
};

mkdirSync('public/music', {recursive: true});
for (const [name, {bpm, chords, tune, drums, soft}] of Object.entries(tracks)) {
  const beat = 60 / bpm;
  const length = Math.round(beat * 4 * chords.length * 2 * RATE);
  const out = new Float32Array(length);
  let seed = 7;
  const hiss = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  // Notes wrap round the end, so the loop has no gap.
  const play = (at, seconds, level, wave) => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < seconds * RATE; i++) {
      const t = i / RATE;
      out[(start + i) % length] += wave(t) * level * Math.min(1, t * 200) * Math.min(1, (seconds - t) * 30);
    }
  };
  const bell = (f) => (t) => (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(8 * Math.PI * f * t) * Math.exp(-t * 14)) * Math.exp(-t * soft);
  const pad = (f) => (t) => Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t + 1);

  for (let bar = 0; bar < chords.length * 2; bar++) {
    const chord = chords[bar % chords.length];
    const at = bar * beat * 4;
    chord.forEach((n) => play(at, beat * 4, 0.035, pad(hz(n))));
    [0, 1.5, 2, 3.5].forEach((b) => play(at + b * beat, beat * 0.6, 0.2, (t) => pad(hz(chord[0] - 24))(t) * Math.exp(-t * 4)));
    tune.forEach((step, i) => {
      if (step === null) return;
      const n = step < 3 ? chord[(step + (bar % 2)) % 3] + 12 : chord[0] + 24;
      play(at + (i * beat) / 2, 1.2, 0.15, bell(hz(n)));
    });
    if (!drums) continue;
    for (let b = 0; b < 4; b++) {
      if (b % 2 === 0) play(at + b * beat, 0.25, 0.45, (t) => Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 14));
      else play(at + b * beat, 0.15, 0.12, (t) => hiss() * Math.exp(-t * 28));
      play(at + (b + 0.5) * beat, 0.05, 0.05, (t) => hiss() * Math.exp(-t * 80));
    }
  }

  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const wav = Buffer.alloc(44 + length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(length * 2, 40);
  out.forEach((v, i) => wav.writeInt16LE(Math.round((v / peak) * 0.8 * 32767), 44 + i * 2));
  const tmp = join(tmpdir(), `${name}.wav`);
  writeFileSync(tmp, wav);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-b:a', '128k', `public/music/${name}.mp3`]);
  rmSync(tmp);
  console.log(`public/music/${name}.mp3`);
}
