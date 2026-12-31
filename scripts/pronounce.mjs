// Turns English text into the sound symbols Kokoro was trained on.
// Words come from Misaki, Kokoro's own dictionary. Words it doesn't have, such as names, fall back to eSpeak.
import {readFileSync} from 'node:fs';
import {phonemize} from 'phonemizer';

const VOWEL = /^[ˈˌ]?[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ]/;
const dictionaries = {};
const load = (accent) => (dictionaries[accent] ??= ['gold', 'silver'].map((n) => JSON.parse(readFileSync(`.models/${accent}_${n}.json`, 'utf8'))));

/** eSpeak writes some sounds with two symbols where Kokoro expects one. */
const fromEspeak = (sounds, british) => {
  let s = sounds
    .replace(/aɪ/g, 'I').replace(/aʊ/g, 'W').replace(/dʒ/g, 'ʤ').replace(/eɪ/g, 'A').replace(/tʃ/g, 'ʧ').replace(/ɔɪ/g, 'Y')
    .replace(/əl(?=[^aeiouAIOWYæɑɔəɛɜɪʊʌᵻ]|$)/g, 'ᵊl').replace(/ʲ/g, '').replace(/ɚ/g, 'əɹ').replace(/r/g, 'ɹ').replace(/[xç]/g, 'k')
    .replace(/ɐ/g, 'ə').replace(/ɬ/g, 'l').replace(/ʔ/g, 't').replace(/[\u0303\u0329]/g, '').replace(/-/g, '');
  s = british
    ? s.replace(/eə/g, 'ɛː').replace(/iə/g, 'ɪə').replace(/əʊ/g, 'Q')
    : s.replace(/oʊ/g, 'O').replace(/ɜːɹ?/g, 'ɜɹ').replace(/ɪə/g, 'iə').replace(/ː/g, '').replace(/ɾ/g, 'T');
  return s.replace(/T/g, 'ɾ').replace(/e/g, 'A').replace(/o/g, 'ɔ');
};

const ending = (stem) => (/[ptkfθ]$/.test(stem) ? 's' : /[szʃʒʧʤ]$/.test(stem) ? 'ᵻz' : 'z');

const sayWord = async (word, accent, next) => {
  const british = accent === 'gb';
  const low = word.toLowerCase();
  if (low === 'a') return 'ɐ';
  if (low === 'an') return 'ɐn';
  if (word === 'I') return 'ˌI';
  if (low === 'the') return next && VOWEL.test(next) ? 'ði' : 'ðə';
  if (low === 'to' && next) return VOWEL.test(next) ? 'tʊ' : 'tə';
  const find = (w) => {
    for (const book of load(accent)) {
      const hit = book[w] ?? book[w.toLowerCase()] ?? book[w[0].toUpperCase() + w.slice(1).toLowerCase()];
      // Some small words are said in full only when nothing follows them, as in "yes, I can".
      if (hit) return typeof hit === 'string' ? hit : ((next ? undefined : hit.None) ?? hit.DEFAULT);
    }
    return undefined;
  };
  let sounds = find(word);
  const stem = !sounds && /[^s]'?s$/i.test(word) ? find(word.replace(/'?s$/i, '')) : undefined;
  if (stem) sounds = stem + ending(stem);
  sounds ??= fromEspeak((await phonemize(word, british ? 'en-gb' : 'en-us')).join(' '), british);
  // A capital letter carries a little weight.
  if (word !== low && !/[ˈˌ]/.test(sounds)) sounds = sounds.replace(/[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ]/, 'ˌ$&');
  return sounds;
};

/** One entry per written word: its sounds, with any punctuation around it. */
export const pronounce = async (text, voice) => {
  const accent = voice[0] === 'b' ? 'gb' : 'us';
  const clean = text
    .replace(/[‘’]/g, "'").replace(/[«»"]/g, '”').replace(/\.{3,}/g, '…').replace(/ [-–] /g, ' — ')
    .replace(/\bDr\.(?= [A-Z])/g, 'Doctor').replace(/\bMr\./g, 'Mister').replace(/\bMrs\./g, 'Missus').replace(/\bMs\./g, 'Miss');
  const written = clean.trim().split(/\s+/);
  const out = [];
  for (let i = written.length - 1; i >= 0; i--) {
    const [, before, middle, after] = written[i].match(/^([^\p{L}\p{N}$£]*)(.*?)([^\p{L}\p{N}%]*)$/u);
    const next = after ? undefined : out[0]?.sounds;
    const bits = /\d/.test(middle) ? [middle] : middle.split(/[-–—/]+/).filter(Boolean);
    const said = [];
    for (let k = bits.length - 1; k >= 0; k--) said.unshift(await sayWord(bits[k], accent, said[0] ?? next));
    const marks = (s) => s.replace(/[^;:,.!?—…"()“”]/g, '');
    out.unshift({text: written[i], sounds: said.join(' '), before: marks(before), after: marks(after)});
  }
  return out;
};
