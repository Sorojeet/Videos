// npm run render -- <story> [--style=toon | --style=all] [--format=portrait] [--draft]
import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync} from 'node:fs';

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
  stories: ${known.join(', ')}, style-reel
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

const story = JSON.parse(readFileSync(`stories/${reel ? 'demo' : name}.json`, 'utf8'));
for (const look of style === 'all' ? STYLES : [style ?? story.style]) {
  const file = ['out/' + name, reel ? null : look, format].filter(Boolean).join('-') + '.mp4';
  const props = {...(reel ? {} : {style: look}), ...(format ? {format} : {})};
  const remotion = ['remotion', 'render', name, file, `--props=${JSON.stringify(props)}`];
  if (args.includes('--draft')) remotion.push('--scale=0.5');
  console.log(`\n▶ ${file}`);
  const cli = 'node_modules/@remotion/cli/remotion-cli.js';
  const {status} = spawnSync(process.execPath, [cli, ...remotion.slice(1)], {stdio: 'inherit'});
  if (status !== 0) process.exit(status ?? 1);
}
