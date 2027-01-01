// npm run render -- <story> [--style=toon | --style=all] [--format=portrait] [--draft] [--frames=0-299] [--resume]
import {bundle} from '@remotion/bundler';
import {selectComposition} from '@remotion/renderer';
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {cpus} from 'node:os';
import {resolve} from 'node:path';
import {master} from './master.mjs';

const STYLES = ['lowpoly', 'blocky', 'clay', 'toon', 'pixel', 'flat', 'paper', 'sketch', 'noir', 'toybox'];
const FORMATS = ['landscape', 'portrait', 'square'];
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--'));
const option = (key) => args.find((a) => a.startsWith(`--${key}=`))?.split('=')[1];
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const known = readdirSync('stories').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const usage = `Usage: npm run render -- <story> [--style=<style>|all] [--format=<format>] [--draft]
  stories: ${[...known, 'style-reel'].join(', ')}
  styles:  ${STYLES.join(', ')}
  formats: ${FORMATS.join(', ')}`;
if (!name) fail(usage);
const reel = name === 'style-reel';
if (!reel && !existsSync(`stories/${name}.json`)) fail(`There is no story called "${name}".\n${usage}`);

const style = option('style');
const format = option('format');
if (style && style !== 'all' && !STYLES.includes(style)) fail(`There is no style called "${style}".\n${usage}`);
if (format && !FORMATS.includes(format)) fail(`There is no format called "${format}".\n${usage}`);
if (reel && style) fail('The style reel already shows every style, so it takes no --style.');

// Record any new or changed lines first, so the video is never silent by accident.
if (!reel) {
  const {status} = spawnSync(process.execPath, ['scripts/voices.mjs', name], {stdio: 'inherit'});
  if (status !== 0) process.exit(status ?? 1);
}

const cli = 'node_modules/@remotion/cli/remotion-cli.js';
const run = (words, quiet) => new Promise((done) => {
  const child = spawn(process.execPath, [cli, ...words], {stdio: quiet ? ['ignore', 'pipe', 'inherit'] : 'inherit'});
  let said = '';
  child.stdout?.on('data', (d) => (said += d));
  child.on('close', (code) => (code === 0 ? done(said) : fail(`${said.slice(-2000)}\nRemotion stopped with code ${code}.`)));
});

/**
 * Without a graphics card, a browser draws 3D on one processor core however many tabs it has.
 * So the video is cut into parts that render in a browser each, and joined afterwards. The sound is made in one piece, so it has no seams.
 */
const inParts = async (id, file, extra, range, inputProps) => {
  const dir = `${file}.parts`;
  // --resume keeps the parts of a render that was cut short. Only use it if nothing has changed since.
  if (!args.includes('--resume')) rmSync(dir, {recursive: true, force: true});
  mkdirSync(dir, {recursive: true});
  const site = await bundle({entryPoint: 'src/index.ts', outDir: resolve(dir, 'site')});
  const {durationInFrames: total} = await selectComposition({serveUrl: site, id, inputProps, chromiumOptions: {gl: 'swangle'}, browserExecutable: process.env.STUDIO_BROWSER ?? null, logLevel: 'error'});
  const [from, to] = range ?? [0, total - 1];
  const workers = cpus().length;
  // More parts than workers, because some scenes take longer than others.
  const count = Math.min(workers * 4, Math.ceil((to - from + 1) / 12));
  const edge = (i) => from + Math.round(((to - from + 1) * i) / count);
  const queue = Array.from({length: count}, (_, i) => i);
  let made = 0;
  const work = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      const part = `${dir}/${i}.mp4`;
      if (!existsSync(part)) {
        await run(['render', site, id, `${dir}/making-${i}.mp4`, ...extra, `--frames=${edge(i)}-${edge(i + 1) - 1}`, '--muted', '--concurrency=1', '--log=error'], true);
        renameSync(`${dir}/making-${i}.mp4`, part);
      }
      console.log(`${++made} of ${count} parts`);
    }
  };
  const sound = run(['render', site, id, `${dir}/sound.wav`, ...extra, `--frames=${from}-${to}`, '--codec=wav', '--concurrency=1', '--log=error'], true);
  await Promise.all([sound, ...Array.from({length: workers}, work)]);
  master(`${dir}/sound.wav`);
  writeFileSync(`${dir}/list.txt`, Array.from({length: count}, (_, i) => `file '${i}.mp4'`).join('\n'));
  await run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${dir}/list.txt`, '-i', `${dir}/sound.wav`, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', file]);
  rmSync(dir, {recursive: true, force: true});
};

const story = JSON.parse(readFileSync(reel ? 'src/starter.json' : `stories/${name}.json`, 'utf8'));
for (const look of style === 'all' ? STYLES : [style ?? story.style]) {
  const file = ['out/' + name, reel ? null : look, format].filter(Boolean).join('-') + '.mp4';
  const props = {...(reel ? {} : {style: look}), ...(format ? {format} : {})};
  const extra = [`--props=${JSON.stringify(props)}`, ...(args.includes('--draft') ? ['--scale=0.5'] : [])];
  console.log(`\n▶ ${file}`);
  const range = option('frames')?.split('-').map(Number);
  if (process.env.STUDIO_GL === 'swangle') await inParts(name, file, extra, range, props);
  else {
    const some = range ? [`--frames=${range.join('-')}`] : [];
    await run(['render', name, `${file}.raw.mp4`, ...extra, ...some]);
    await run(['render', name, `${file}.wav`, ...extra, ...some, '--codec=wav', '--log=error']);
    master(`${file}.wav`);
    await run(['ffmpeg', '-y', '-loglevel', 'error', '-i', `${file}.raw.mp4`, '-i', `${file}.wav`, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', file]);
    rmSync(`${file}.raw.mp4`);
    rmSync(`${file}.wav`);
  }
}
