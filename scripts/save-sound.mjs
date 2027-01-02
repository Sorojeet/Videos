import {spawnSync} from 'node:child_process';
import {rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const RATE = 44100;

/** Saves samples as public/<name>.mp3, with the loudest one at `level`. */
export function save(name, audio, level) {
  const peak = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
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
