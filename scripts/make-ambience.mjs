// Writes the background sounds of each place. They are generated here from scratch, so there is nothing to license.
// Run: node scripts/make-ambience.mjs [name...]
import {mkdirSync} from 'node:fs';
import {loudnessOf} from './master.mjs';
import {RATE, save} from './save-sound.mjs';

/** Long enough that nobody notices a repeat. The video overlaps the copies, so a file needn't loop by itself. */
const SECONDS = 32;
/** Every file is saved at this loudness, in LUFS. How loud each plays is set in src/core/ambience.ts. */
const LOUDNESS = -26;
const TAU = Math.PI * 2;
const {sin, exp, min, max} = Math;

let seed = 1;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hiss = () => chance() * 2 - 1;
const between = (a, b) => a + (b - a) * chance();

/** A filter whose pitch can move. Returns what is below, around and above `hz`. */
const filter = (ring = 0.7) => {
  let low = 0, band = 0;
  return (v, hz) => {
    const g = Math.tan((Math.PI * hz) / RATE);
    const high = (v - (ring + g) * band - low) / (1 + g * (g + ring));
    const mid = g * high + band;
    const under = g * mid + low;
    band = g * high + mid;
    low = g * mid + under;
    return {low: under, band: mid * ring, high};
  };
};
/** Wanders between 0 and 1, never in a pattern you can follow. */
const wander = (speed) => {
  const parts = [1, 1.73, 2.9].map((k) => [k * speed * between(0.85, 1.15), between(0, TAU), 1 / k]);
  const total = parts.reduce((s, [, , a]) => s + a, 0);
  return (t) => 0.5 + 0.5 * (parts.reduce((s, [f, o, a]) => s + sin(TAU * f * t + o) * a, 0) / total);
};
const fill = (wave) => Float32Array.from({length: SECONDS * RATE}, (_, i) => wave(i / RATE));
const add = (out, at, length, wave) => {
  const start = Math.round(at * RATE);
  for (let i = 0; i < length * RATE && start + i < out.length; i++) out[start + i] += wave(i / RATE);
};
/** Blurs a sound with distance. */
const far = (out, list) => {
  const dry = out.slice();
  for (const [seconds, gain] of list) {
    const d = Math.round(seconds * RATE);
    for (let i = d; i < out.length; i++) out[i] += dry[i - d] * gain;
  }
  return out;
};

const beds = {
  /** Soft air, with leaves that stir in the gusts. */
  breeze: () => {
    const [air, leaves, gust, flutter] = [filter(1), filter(1), wander(0.07), wander(0.9)];
    return fill((t) => {
      const g = gust(t);
      return air(hiss(), 260 + 260 * g).low * (0.35 + 0.65 * g) + leaves(hiss(), 3400).band * g * g * (0.5 + 0.5 * flutter(t)) * 0.16;
    });
  },
  /** Cold wind that rises, falls and nearly whistles. */
  wind: () => {
    const [body, howl, rise, pitch] = [filter(1), filter(0.16), wander(0.09), wander(0.16)];
    return fill((t) => {
      const g = rise(t);
      return body(hiss(), 200 + 240 * g).low * (0.4 + 0.6 * g) + howl(hiss(), 330 + 420 * pitch(t) * (0.4 + 0.6 * g)).band * g * 1.1;
    });
  },
  /** Each wave swells, breaks and drags back down the sand. */
  waves: () => {
    const deep = filter(1);
    const out = fill(() => deep(hiss(), 130).low * 0.5);
    for (const [first, every, weight] of [[-4, 8.1, 1], [0.5, 11.3, 0.6]]) {
      for (let at = first; at < SECONDS; at += every * between(0.88, 1.12)) {
        const [foam, size] = [filter(1), weight * between(0.75, 1)];
        const late = max(0, -at);
        add(out, at + late, 9 - late, (s) => {
          const t = s + late;
          const level = t < 2.6 ? (t / 2.6) ** 2.4 : exp(-(t - 2.6) * 0.62) * min(1, (9 - t) * 2);
          return foam(hiss(), 320 + 2500 * level).low * level * size * 1.5;
        });
      }
    }
    return out;
  },
  /** A town a few streets away, with a car now and then. */
  traffic: () => {
    const [low, hum] = [filter(1), wander(0.05)];
    const out = fill((t) => low(hiss(), 170).low * (0.7 + 0.3 * hum(t)) * 1.4);
    for (let at = 1; at < SECONDS - 7; at += between(5, 9)) {
      const [tyres, size] = [filter(0.9), between(0.2, 0.42)];
      add(out, at, 6.5, (t) => tyres(hiss(), 620 - 150 * Math.tanh((t - 3.2) * 1.5)).band * exp(-(((t - 3.2) / 1.15) ** 2)) * size);
    }
    return out;
  },
  /** A few small birds, some near and some far, with room between the calls. */
  birds: () => {
    const out = new Float32Array(SECONDS * RATE);
    const singers = [[3300, 0.5, 'peep'], [4300, 0.3, 'trill'], [2700, 0.4, 'fall'], [3800, 0.16, 'peep'], [4900, 0.14, 'fall']];
    for (const [hz, level, song] of singers) {
      for (let at = between(0.3, 4); at < SECONDS - 2; at += between(3.5, 8.5)) {
        const notes = song === 'trill' ? 7 + Math.floor(chance() * 5) : 2 + Math.floor(chance() * 3);
        const gap = song === 'trill' ? 0.075 : between(0.17, 0.26);
        for (let n = 0; n < notes; n++) {
          const long = song === 'trill' ? 0.055 : between(0.09, 0.15);
          const base = hz * between(0.96, 1.05) * (song === 'fall' ? 1 - n * 0.07 : 1);
          const slide = song === 'peep' ? 900 : song === 'trill' ? -1400 : -700;
          const loud = level * between(0.7, 1);
          add(out, at + n * gap, long, (t) => sin(TAU * (base * t + (slide * t * t) / (2 * long) * 0.6)) * sin((Math.PI * t) / long) ** 2 * loud);
        }
      }
    }
    return far(out, [[0.061, 0.22], [0.113, 0.16], [0.197, 0.1], [0.31, 0.06]]);
  },
  /** Night insects, each keeping its own time. */
  crickets: () => {
    const out = new Float32Array(SECONDS * RATE);
    for (const [hz, every, level, pulses] of [[4250, 0.74, 0.42, 3], [4620, 0.91, 0.25, 4], [3980, 1.13, 0.16, 3], [4850, 0.58, 0.1, 2]]) {
      for (let at = between(0, 0.8); at < SECONDS - 0.3; at += every * between(0.96, 1.05)) {
        // Now and then one goes quiet.
        if (chance() < 0.05) at += between(1, 2.5);
        const loud = level * between(0.8, 1);
        for (let n = 0; n < pulses; n++) add(out, at + n * 0.042, 0.028, (t) => sin(TAU * hz * t) * sin((Math.PI * t) / 0.028) * loud);
      }
    }
    return far(out, [[0.047, 0.18], [0.089, 0.1]]);
  },
  /** Steady rain on the ground, with nearer drops. */
  rain: () => {
    const [thin, soft, heavy] = [filter(1), filter(1), wander(0.06)];
    const out = fill((t) => {
      const v = thin(hiss(), 900).high;
      return soft(v, 5200).low * (0.8 + 0.2 * heavy(t)) * 0.5;
    });
    for (let i = 0; i < SECONDS * 34; i++) {
      const [hz, loud] = [between(1400, 4200), between(0.05, 0.3) ** 1.5];
      add(out, chance() * SECONDS, 0.03, (t) => sin(TAU * hz * t) * exp(-t * 210) * loud * 2);
    }
    return out;
  },
  /** The same rain from indoors: dull, with taps on the glass. */
  raininside: () => {
    const [wall, heavy] = [filter(1), wander(0.06)];
    const out = fill((t) => wall(hiss(), 480).low * (0.8 + 0.2 * heavy(t)) * 0.8);
    for (let i = 0; i < SECONDS * 9; i++) {
      const [hz, loud] = [between(700, 1900), between(0.05, 0.3)];
      add(out, chance() * SECONDS, 0.05, (t) => sin(TAU * hz * t) * exp(-t * 130) * min(1, t * 2000) * loud * 0.5);
    }
    return out;
  },
  /** The sound a quiet room makes. */
  room: () => {
    const [air, drift] = [filter(1), wander(0.05)];
    return fill((t) => air(hiss(), 210).low * (0.85 + 0.15 * drift(t)));
  },
  /** An old fridge. */
  fridge: () => {
    const [air, drift] = [filter(1), wander(0.08)];
    return fill((t) => air(hiss(), 300).low * 0.5 + [[100, 0.2], [200, 0.1], [300, 0.05], [400, 0.02]].reduce((s, [hz, g]) => s + sin(TAU * hz * t) * g, 0) * (0.7 + 0.3 * drift(t)));
  },
  /** Nothing makes a sound on the moon, so this is only a feeling: low, slow and very far away. */
  space: () => {
    const [air, swell, other] = [filter(1), wander(0.05), wander(0.07)];
    return fill((t) => sin(TAU * 65.4 * t) * 0.3 * (0.5 + 0.5 * swell(t)) + sin(TAU * 98.3 * t) * 0.2 * other(t) + sin(TAU * 131.2 * t) * 0.1 * swell(t) + air(hiss(), 240).low * 0.35);
  },
};

mkdirSync('public/ambience', {recursive: true});
const wanted = process.argv.slice(2);
Object.entries(beds).forEach(([name, make], i) => {
  // Each has its own seed, so changing one leaves the others alone.
  seed = 7001 + i * 977;
  for (let k = 0; k < 9; k++) chance();
  if (wanted.length && !wanted.includes(name)) return;
  const audio = make();
  save(`ambience/${name}`, audio, 0.5);
  const level = 0.5 * 10 ** ((LOUDNESS - loudnessOf(`public/ambience/${name}.mp3`)) / 20);
  save(`ambience/${name}`, audio, min(0.95, level));
  console.log(`  ${loudnessOf(`public/ambience/${name}.mp3`)} LUFS${level > 0.95 ? ', as loud as it goes' : ''}`);
});
