// Turns the recorded laughs in scripts/laughs into sound effects. Run: node scripts/make-laughs.mjs
// Both are real people, from freesound.org, given to the public domain (CC0) by the people who recorded them. They came by way of ESC-50, github.com/karolpiczak/ESC-50.
//   man.wav: "Male Laughter.wav" by Eneasz, sound 119459. woman.wav: "0524laugh.wav" by sagetyrtle, sound 73123.
// It also prints when each "ha" lands, for `raps` in src/core/sounds.json, which the laughing mouth follows.
import {readFileSync} from 'node:fs';
import {RATE, save} from './save-sound.mjs';

// The man's laugh is brought down a little, to sit nearer the voices of the men.
const laughs = {man: 0.9, woman: 0.92};
for (const [who, pitch] of Object.entries(laughs)) {
  const wav = readFileSync(`scripts/laughs/${who}.wav`);
  const from = wav.indexOf('data') + 8;
  const count = (wav.length - from) >> 1;
  const heard = (i) => (i < count ? wav.readInt16LE(from + i * 2) / 32768 : 0);
  // Played a little slower, a laugh is lower too.
  const audio = Float32Array.from({length: Math.floor(count / pitch)}, (_, i) => {
    const [whole, part] = [Math.floor(i * pitch), (i * pitch) % 1];
    return heard(whole) * (1 - part) + heard(whole + 1) * part;
  });
  // Squeezes the loudest breaths, so that every "ha" is heard.
  const step = Math.round(RATE * 0.01);
  const levels = Array.from({length: Math.floor(audio.length / step)}, (_, i) => Math.sqrt(audio.subarray(i * step, (i + 1) * step).reduce((s, v) => s + v * v, 0) / step));
  const smooth = levels.map((_, i) => levels.slice(Math.max(0, i - 3), i + 4).reduce((a, b) => a + b, 0) / levels.slice(Math.max(0, i - 3), i + 4).length);
  const top = Math.max(...smooth);
  const out = audio.map((v, i) => v * (top / Math.max(top * 0.08, smooth[Math.min(smooth.length - 1, Math.floor(i / step))])) ** 0.6);
  save(`sounds/laugh${who}`, out, 0.75);
  const hits = smooth.map((v, i) => [v, i]).filter(([v, i]) => v > top * 0.1 && smooth.slice(Math.max(0, i - 7), i + 8).every((w) => w <= v)).map(([, i]) => Number((i * 0.01).toFixed(2)));
  console.log(who, (audio.length / RATE).toFixed(2), 'seconds, raps', JSON.stringify(hits));
}
