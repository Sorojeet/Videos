// npm run new -- <name> [style]
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const [name, style] = process.argv.slice(2);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) {
  console.error('Usage: npm run new -- <name> [style]\nUse small letters, numbers and dashes, such as "my-first-video".');
  process.exit(1);
}
const file = `stories/${name}.json`;
if (existsSync(file)) {
  console.error(`${file} already exists.`);
  process.exit(1);
}
const story = JSON.parse(readFileSync('src/starter.json', 'utf8'));
writeFileSync(file, JSON.stringify({...story, style: style ?? story.style, seed: name}, null, 2) + '\n');
console.log(`Created ${file}, a short starter story to edit. Preview it with: npm run studio`);
