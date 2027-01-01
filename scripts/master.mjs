// Brings a finished soundtrack to one loudness, so every video plays at the same volume.
import {spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';

/** Loudness as the ear hears it, in LUFS. */
const TARGET = -16;
/** The most a quiet soundtrack is turned up, in decibels. More would turn the hush of an empty room into a roar. */
const MOST = 12;
/** Peaks above this are rounded off and never pass CEILING. */
const KNEE = 0.6;
const CEILING = 0.84;
const cli = 'node_modules/@remotion/cli/remotion-cli.js';

/** Works on any sound file. */
export const loudnessOf = (wav) => {
  const {stderr, stdout} = spawnSync(process.execPath, [cli, 'ffmpeg', '-hide_banner', '-i', wav, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {encoding: 'utf8'});
  return Number(`${stdout}${stderr}`.match(/"input_i"\s*:\s*"(-?[\d.]+)"/)?.[1]);
};

/** Changes a 16-bit WAV file in place. */
export const master = (wav) => {
  const before = loudnessOf(wav);
  // Silence has no loudness to match.
  if (!Number.isFinite(before) || before < -50) return;
  const file = readFileSync(wav);
  let at = 12;
  while (file.toString('latin1', at, at + 4) !== 'data') {
    if (file.toString('latin1', at, at + 4) === 'fmt ' && file.readUInt16LE(at + 22) !== 16) throw new Error('The soundtrack is not 16-bit.');
    at += 8 + file.readUInt32LE(at + 4);
  }
  const gain = 10 ** (Math.min(MOST, TARGET - before) / 20);
  const room = CEILING - KNEE;
  const end = Math.min(file.length, at + 8 + file.readUInt32LE(at + 4));
  for (let i = at + 8; i + 1 < end; i += 2) {
    const v = (file.readInt16LE(i) / 32768) * gain;
    const x = Math.abs(v);
    file.writeInt16LE(Math.round(Math.sign(v) * (x < KNEE ? x : KNEE + room * Math.tanh((x - KNEE) / room)) * 32767), i);
  }
  writeFileSync(wav, file);
  console.log(`Sound: ${before} LUFS, now ${loudnessOf(wav)}`);
};
