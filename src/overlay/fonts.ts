import {loadFont} from '@remotion/fonts';
import baloo from '@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2';
import bangers from '@fontsource/bangers/files/bangers-latin-400-normal.woff2';
import fredoka from '@fontsource/fredoka/files/fredoka-latin-600-normal.woff2';
import luckiest from '@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff2';
import outfit from '@fontsource/outfit/files/outfit-latin-700-normal.woff2';
import oswald from '@fontsource/oswald/files/oswald-latin-600-normal.woff2';
import patrick from '@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2';
import pixelify from '@fontsource/pixelify-sans/files/pixelify-sans-latin-600-normal.woff2';

const fonts: Record<string, string> = {
  'Baloo 2': baloo,
  Bangers: bangers,
  Fredoka: fredoka,
  'Luckiest Guy': luckiest,
  Oswald: oswald,
  Outfit: outfit,
  'Patrick Hand': patrick,
  'Pixelify Sans': pixelify,
};
// One weight per family, so the browser never fakes a bold.
Object.entries(fonts).forEach(([family, url]) => loadFont({family, url, format: 'woff2'}));
