import {loadFont} from '@remotion/fonts';
import baloo from '@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2';
import hindi from '@fontsource/baloo-2/files/baloo-2-devanagari-800-normal.woff2';
import bangers from '@fontsource/bangers/files/bangers-latin-400-normal.woff2';
import fredoka from '@fontsource/fredoka/files/fredoka-latin-600-normal.woff2';
import luckiest from '@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff2';
import outfit from '@fontsource/outfit/files/outfit-latin-700-normal.woff2';
import outfitLight from '@fontsource/outfit/files/outfit-latin-300-normal.woff2';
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
  'Outfit Light': outfitLight,
  'Patrick Hand': patrick,
  'Pixelify Sans': pixelify,
};
// One weight per family, so the browser never fakes a bold.
Object.entries(fonts).forEach(([family, url]) => {
  loadFont({family, url, format: 'woff2'});
  // None of them but Baloo 2 has Hindi letters, so every style borrows those.
  loadFont({family, url: hindi, format: 'woff2', unicodeRange: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20B9, U+25CC, U+A8E0-A8FF'});
});
