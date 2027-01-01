// npm run writer
// Builds the story writer page into out/writer, ready to publish as an artifact on claude.ai.
// To try it on this computer: npx serve out/writer (Claude only answers when the page is open on claude.ai).
import {build} from 'esbuild';
import {copyFileSync, cpSync, mkdirSync, readFileSync, rmSync} from 'node:fs';

const out = 'out/writer';
rmSync(out, {recursive: true, force: true});
mkdirSync(`${out}/voices`, {recursive: true});
await build({
  entryPoints: ['src/writer/main.tsx'],
  outfile: `${out}/writer.js`,
  bundle: true,
  minify: true,
  format: 'iife',
  jsx: 'automatic',
  target: 'es2022',
  loader: {'.woff2': 'dataurl'},
  define: {'process.env.NODE_ENV': '"production"'},
  logLevel: 'warning',
});
copyFileSync('src/writer/index.html', `${out}/index.html`);
cpSync('src/writer/looks', `${out}/looks`, {recursive: true});
for (const dir of ['music', 'sounds']) cpSync(`public/${dir}`, `${out}/${dir}`, {recursive: true});
// The sample story comes with its recorded voices.
const recordings = JSON.parse(readFileSync('src/voices.json', 'utf8'));
const sample = JSON.parse(readFileSync('src/writer/screenplay.json', 'utf8'));
for (const {text} of sample.scenes.flatMap((s) => s.says ?? [])) {
  const {file} = Object.entries(recordings).find(([key]) => key.includes(`|${text}`))[1];
  copyFileSync(`public/${file}`, `${out}/${file}`);
}
console.log(`${out}/index.html`);
