// npm run sheet -- <story> [--style=toon] [--scenes=3,7] [--moments=4]
// Draws one small frame from every scene of a story, to check a whole video at a glance.
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith('--'));
const option = (key) => args.find((a) => a.startsWith(`--${key}=`))?.split('=')[1];
if (!id) {
  console.error('Usage: npm run sheet -- <story> [--style=<style>] [--scenes=3,7] [--moments=4] [--scale=0.25]');
  process.exit(1);
}
const story = JSON.parse(readFileSync(`stories/${id}.json`, 'utf8'));
const inputProps = option('style') ? {style: option('style')} : {};
const chromiumOptions = {gl: process.env.STUDIO_GL ?? 'angle'};
const browserExecutable = process.env.STUDIO_BROWSER ?? null;
const serveUrl = await bundle({entryPoint: 'src/index.ts'});
const browser = await openBrowser('chrome', {chromiumOptions, browserExecutable});
const composition = await selectComposition({serveUrl, id, inputProps, chromiumOptions, puppeteerInstance: browser});
// The video says where its scenes start, because spoken lines decide how long they are.
const starts = composition.props.sceneFrames;
const wanted = option('scenes')?.split(',').map((n) => n - 1) ?? story.scenes.map((_, i) => i);
const missing = wanted.find((i) => !starts[i]);
if (missing !== undefined) {
  console.error(`There is no scene ${missing + 1}. "${id}" has ${starts.length}.`);
  process.exit(1);
}
const dir = `out/sheet-${id}`;
rmSync(dir, {recursive: true, force: true});
mkdirSync(dir, {recursive: true});
// Several moments from each scene show how the camera moves.
const moments = Number(option('moments') ?? 1);
const shots = wanted.flatMap((scene) => Array.from({length: moments}, (_, m) => ({scene, at: moments === 1 ? 0.62 : m / (moments - 1)})));
const queue = shots.map((shot, k) => ({...shot, k}));
const work = async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const {start, frames} = starts[job.scene];
    await renderStill({serveUrl, composition, inputProps: composition.props, puppeteerInstance: browser, chromiumOptions, scale: Number(option("scale") ?? 0.25), frame: start + Math.min(frames - 1, Math.floor(frames * job.at)), output: `${dir}/${String(job.k).padStart(3, '0')}.png`});
  }
};
await Promise.all([work(), work(), work(), work()]);
await browser.close({silent: true});
const tiles = shots.map(({scene}, k) => `<figure><img src="${String(k).padStart(3, '0')}.png"><figcaption>${scene + 1}</figcaption></figure>`).join('');
writeFileSync(`${dir}/index.html`, `<!doctype html><title>${id}</title><style>body{display:flex;flex-wrap:wrap;gap:8px;background:#222;color:#fff;font:14px sans-serif}figure{margin:0}img{height:300px}</style>${tiles}`);
console.log(`${dir}/index.html`);
