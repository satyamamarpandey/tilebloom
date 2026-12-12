// Builds the bundled English word data for Letter Lock and Letter Drift (DESIGN-v3.3 §3, DESIGN-v4 §6.1).
//
//   node tools/build-words.mjs          writes www/js/words/valid.js, answers.js and guess.js
//   node tools/build-words.mjs --list   also prints the answer list, one length per block, for review
//
// Run by hand after changing tools/words/*.txt or the devDependencies; the output is committed.
// Inputs: wordlist-english@1.2.1 (SCOWL, see tools/words/SCOWL-Copyright.txt), cuss@2.2.0 (MIT, used
// as a build-time filter only: none of its data is shipped), tools/words/deny.txt, deny-hard.txt,
// allow.txt. Read the whole answer list once before a release, and the diff after every regeneration.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { cuss } from 'cuss';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const wlDir = path.dirname(require.resolve('wordlist-english/package.json'));
const LENGTHS = [3, 4, 5, 6, 7];
const WORD = /^[a-z]{3,7}$/;
// Letter Lock's guess list adds SCOWL size 70 for these lengths (DESIGN-v4 §6.1)
const GUESS_LENGTHS = [4, 5, 6, 7];
const GUESS_SIZES = [70];

const readList = (dialect, size) => JSON.parse(fs.readFileSync(path.join(wlDir, `${dialect}-words-${size}.json`), 'utf8'));
// one word per line; '#' starts a comment
const readTxt = (name) => new Set(fs.readFileSync(path.join(root, 'tools/words', name), 'utf8').split('\n')
  .map((l) => l.replace(/#.*/, '').trim().toLowerCase()).filter(Boolean));

const deny = readTxt('deny.txt');
const denyHard = readTxt('deny-hard.txt');
const allow = readTxt('allow.txt');
const cussAny = new Set(Object.keys(cuss).filter((w) => /^[a-z]+$/.test(w)));
const cussSure = new Set(Object.keys(cuss).filter((w) => /^[a-z]+$/.test(w) && cuss[w] >= 2));

// ---------------------------------------------------------------- valid list
const VALID_SIZES = [10, 20, 35, 40, 50, 55, 60];
const DIALECTS = ['english', 'american', 'british', 'canadian', 'australian'];
const valid = new Set();
for (const d of DIALECTS) for (const s of VALID_SIZES) for (const w of readList(d, s)) if (WORD.test(w)) valid.add(w);
for (const w of [...valid]) if ((cussSure.has(w) && !allow.has(w)) || denyHard.has(w)) valid.delete(w);
for (const w of allow) if (WORD.test(w) && !denyHard.has(w)) valid.add(w);

// ---------------------------------------------------------------- guess list (Letter Lock)
// Extra words a Letter Lock player may type: SCOWL size 70, same block lists, not in the valid list.
const guessExtra = new Set();
for (const d of DIALECTS) for (const s of GUESS_SIZES) for (const w of readList(d, s)) {
  if (!WORD.test(w) || !GUESS_LENGTHS.includes(w.length) || valid.has(w)) continue;
  if ((cussSure.has(w) && !allow.has(w)) || denyHard.has(w) || deny.has(w)) continue;
  guessExtra.add(w);
}

// ---------------------------------------------------------------- answer list
// Words in SCOWL up to size 35 (any dialect): used to recognise inflected forms.
const common = new Set();
for (const d of DIALECTS) for (const s of [10, 20, 35]) for (const w of readList(d, s)) if (/^[a-z]+$/.test(w)) common.add(w);
const has = (w) => w.length >= 3 && common.has(w);
const undouble = (s) => (s.length >= 3 && s[s.length - 1] === s[s.length - 2] ? s.slice(0, -1) : null);
// candidate stems of an inflected form (-s, -es, -ed, -ies, -ied, -ing, -ier, -est)
export function stems(w) {
  const out = [];
  const add = (s) => { if (s) out.push(s); };
  if (/ies$/.test(w) || /ied$/.test(w) || /ier$/.test(w)) add(w.slice(0, -3) + 'y');
  if (/iest$/.test(w)) add(w.slice(0, -4) + 'y');
  if (/es$/.test(w)) add(w.slice(0, -2));
  if (/s$/.test(w) && !/ss$/.test(w)) add(w.slice(0, -1));
  // "+e" only after a consonant (hoped → hope, but feed is not fee + d)
  const e = (s) => (/[^aeiou]$/.test(s) ? s + 'e' : null);
  if (/ed$/.test(w)) {
    const s = w.slice(0, -2);
    add(s); add(e(s)); add(undouble(s));
    if (w.length >= 5) add(w.slice(0, -1)); // agreed → agree, issued → issue (but not feed → fee)
  }
  if (/ing$/.test(w)) { const s = w.slice(0, -3); add(s); add(e(s)); add(undouble(s)); }
  // -est only when the comparative exists too (finest → finer, but not forest → forer)
  if (/est$/.test(w)) {
    const s = w.slice(0, -3);
    for (const c of [s, e(s), undouble(s)]) if (c && common.has(c + (c.endsWith('e') ? 'r' : 'er'))) add(c);
  }
  return out.filter((s) => s !== w);
}
const inflected = (w) => stems(w).some(has);
const cussy = (w) => cussAny.has(w) || stems(w).some((s) => cussAny.has(s));

const tierOf = new Map();
for (const [tier, size] of [['a', 10], ['b', 20]]) {
  for (const d of ['english', 'american']) for (const w of readList(d, size)) if (WORD.test(w) && !tierOf.has(w)) tierOf.set(w, tier);
}
const answers = { a: {}, b: {} };
for (const L of LENGTHS) { answers.a[L] = []; answers.b[L] = []; }
const dropped = { inflected: [], cuss: [], deny: [], invalid: [] };
for (const [w, tier] of [...tierOf].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
  if (deny.has(w) || denyHard.has(w)) { dropped.deny.push(w); continue; }
  if (cussy(w)) { dropped.cuss.push(w); continue; }
  if (inflected(w)) { dropped.inflected.push(w); continue; }
  if (!valid.has(w)) { dropped.invalid.push(w); continue; }
  answers[tier][w.length].push(w);
}

// ---------------------------------------------------------------- output
const byLen = (set) => Object.fromEntries(LENGTHS.map((L) => [L, [...set].filter((w) => w.length === L).sort()]));
const validBy = byLen(valid);
const q = (s) => `'${s}'`;
const header = (what) => `// Generated by tools/build-words.mjs from wordlist-english 1.2.1 (SCOWL, Copyright 2000-2016 by
// Kevin Atkinson; see licenses.html) filtered with cuss 2.2.0. Do not edit by hand: change
// tools/words/*.txt and run \`node tools/build-words.mjs\`. ${what}
// Each string holds the sorted words of one length joined with no separator (fixed width).
`;
const lookup = `
// Binary search on the fixed-width slices of a sorted string.
export function inSorted(str, w) {
  const L = w.length;
  let lo = 0, hi = str.length / L - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const x = str.substr(mid * L, L);
    if (x === w) return true;
    if (x < w) lo = mid + 1; else hi = mid - 1;
  }
  return false;
}
// Words of a sorted fixed-width string, as an array.
export function split(str, L) {
  const out = [];
  for (let i = 0; i < str.length; i += L) out.push(str.substr(i, L));
  return out;
}
`;
const validJs = header('Valid guesses: every word a player may type.')
  + `export const VALID = {\n${LENGTHS.map((L) => `  ${L}: ${q(validBy[L].join(''))},`).join('\n')}\n};\n`
  + lookup
  + `export const isWord = (w) => typeof w === 'string' && !!VALID[w.length] && /^[a-z]+$/.test(w) && inSorted(VALID[w.length], w);
export const validOf = (len) => split(VALID[len] || '', len);
`;
const answersJs = header('Answers: common words the games may ask for. Tier a = SCOWL size 10, b = size 20.')
  + `import { inSorted, split } from './valid.js';\n\nexport const ANSWERS = {\n${LENGTHS.map((L) => `  ${L}: { a: ${q(answers.a[L].join(''))}, b: ${q(answers.b[L].join(''))} },`).join('\n')}\n};
// → sorted answer words of one length; tier 'a', 'b', or 'ab' (both, sorted)
export function answersOf(len, tier = 'ab') {
  const e = ANSWERS[len];
  if (!e) return [];
  if (tier === 'a' || tier === 'b') return split(e[tier], len);
  return [...split(e.a, len), ...split(e.b, len)].sort();
}
export const isAnswer = (w) => typeof w === 'string' && !!ANSWERS[w.length] && (inSorted(ANSWERS[w.length].a, w) || inSorted(ANSWERS[w.length].b, w));
`;

const guessBy = Object.fromEntries(GUESS_LENGTHS.map((L) => [L, [...guessExtra].filter((w) => w.length === L).sort()]));
const guessJs = header('Letter Lock guesses: SCOWL size 70 words beyond the valid list.')
  + `import { inSorted, isWord } from './valid.js';\n\nexport const EXTRA = {\n${GUESS_LENGTHS.map((L) => `  ${L}: ${q(guessBy[L].join(''))},`).join('\n')}\n};
// a word Letter Lock accepts as a guess: the valid list plus the extra list
export const isGuess = (w) => isWord(w) || (typeof w === 'string' && !!EXTRA[w.length] && /^[a-z]+$/.test(w) && inSorted(EXTRA[w.length], w));
`;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const out = path.join(root, 'www/js/words');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'valid.js'), validJs);
  fs.writeFileSync(path.join(out, 'answers.js'), answersJs);
  fs.writeFileSync(path.join(out, 'guess.js'), guessJs);
  console.log(`guess   +${guessExtra.size} words (${GUESS_LENGTHS.map((L) => `${L}: ${guessBy[L].length}`).join(', ')}), ${(guessJs.length / 1024).toFixed(1)} KB`);
  const count = (o) => LENGTHS.map((L) => `${L}: ${o[L].length}`).join(', ');
  console.log(`valid   ${valid.size} words (${count(validBy)}), ${(validJs.length / 1024).toFixed(1)} KB`);
  console.log(`answers a ${count(answers.a)}; b ${count(answers.b)}; ${(answersJs.length / 1024).toFixed(1)} KB`);
  console.log(`dropped: inflected ${dropped.inflected.length}, cuss ${dropped.cuss.length}, deny ${dropped.deny.length}, not valid ${dropped.invalid.length}`);
  if (process.argv.includes('--list')) {
    for (const t of ['a', 'b']) for (const L of LENGTHS) console.log(`\n## tier ${t}, ${L} letters (${answers[t][L].length})\n${answers[t][L].join(' ')}`);
  }
  if (process.argv.includes('--dropped')) for (const [k, v] of Object.entries(dropped)) console.log(`\n## dropped ${k} (${v.length})\n${v.join(' ')}`);
}
