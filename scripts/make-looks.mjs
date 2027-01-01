// node scripts/make-looks.mjs [style...]
// Draws the picture of each style that the story writer shows, into src/writer/looks.
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {readFileSync} from 'node:fs';

const names = /styleIds = \[([^\]]+)\]/.exec(readFileSync('src/core/schema.ts', 'utf8'))[1].match(/\w+/g);
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : names;
// Every setting is written out, because nothing fills in the defaults here.
const actor = {size: 1, up: 0, travel: 'walk', face: 'camera', feel: 'happy', eyes: 'open', holds: 'nothing'};
const scene = {
  seconds: 4,
  place: 'village',
  time: 'day',
  weather: 'clear',
  tone: 'natural',
  sky: 'plain',
  lights: 'on',
  camera: {shot: 'medium', hold: true, move: 'static', angle: 12, distance: 8, height: 2},
  actors: [{...actor, who: 'mia', from: [-0.55, 0], action: 'wave'}, {...actor, who: 'leo', from: [0.55, -0.2], action: 'laugh'}],
  props: [],
  sounds: [],
  says: [],
  linger: 0,
};
const cast = [
  {id: 'mia', kind: 'person', height: 0.85, skin: '#e8a87c', hair: '#5b3424', hairStyle: 'long', outfit: 'hoodie', top: '#ff6b4a', bottom: '#2f4b7c'},
  {id: 'leo', kind: 'person', height: 1, skin: '#8f5c40', hair: '#2a2024', hairStyle: 'short', outfit: 'plain', top: '#2f9c95', bottom: '#3a3f63'},
];
const chromiumOptions = {gl: process.env.STUDIO_GL ?? 'angle'};
const serveUrl = await bundle({entryPoint: 'src/index.ts'});
const browser = await openBrowser('chrome', {chromiumOptions, browserExecutable: process.env.STUDIO_BROWSER ?? null});
for (const style of wanted) {
  const inputProps = {style, format: 'square', music: undefined, cast, scenes: [scene]};
  const composition = await selectComposition({serveUrl, id: `style-${style}`, inputProps, chromiumOptions, puppeteerInstance: browser});
  await renderStill({serveUrl, composition, inputProps: composition.props, puppeteerInstance: browser, chromiumOptions, imageFormat: 'jpeg', jpegQuality: 82, scale: 1 / 3, frame: 45, output: `src/writer/looks/${style}.jpg`});
  console.log(style);
}
await browser.close({silent: true});
