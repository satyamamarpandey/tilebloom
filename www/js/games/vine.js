// Letter Lock (DESIGN-v4 §6.1; replaces Word Vine on the same id `vine`): find the hidden word. Type a
// guess on the on-screen keyboard; every letter is marked Locked (right letter, right place), Close
// (in the word, other place) or Out (not in the word). Marks are an edge plus a corner tick
// or dot, never colour alone (DESIGN-v6 §7.2). build() is pure and deterministic; mount() reads time only from
// api.clock. The word of the day (buildDaily) is the same for every player on a day.
import { pressable } from './press.js';
import { baseSpec, clamp, curve } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { answersOf, isAnswer } from '../words/answers.js';
import { isGuess } from '../words/guess.js';
import { svg, txt, disc, box, C, tap as tapRing, goalArt } from './art.js';

const ID = 'vine';
export const MAX_LEVELS = 200;

// ---------------------------------------------------------------- bands (by effective level e)
// lengths cycle by the real level: lens[level % lens.length]
export const BANDS = [
  { from: 1, to: 3, lens: [5], G: 6, H: 1, tierB: false, repeatsFrom: Infinity, clock: [210, 200], keep: false },
  { from: 4, to: 24, lens: [5], G: 6, H: 0, tierB: false, repeatsFrom: Infinity, clock: [190, 160], keep: false },
  { from: 25, to: 49, lens: [5, 6], G: 6, H: 0, tierB: false, repeatsFrom: 40, clock: [160, 140], keep: false },
  { from: 50, to: 99, lens: [5, 6, 4, 6], G: 5, H: 0, tierB: true, repeatsFrom: 50, clock: [170, 130], keep: false },
  { from: 100, to: 149, lens: [6, 5, 7, 4], G: 5, H: 0, tierB: true, repeatsFrom: 100, clock: [150, 120], keep: true },
  { from: 150, to: 200, lens: [6, 7, 6, 5, 7, 4], G: 4, H: 0, tierB: true, repeatsFrom: 150, clock: [120, 90], keep: true },
];
export const bandFor = (e) => BANDS.find((b) => e >= b.from && e <= b.to) || BANDS[BANDS.length - 1];
// 5.1: a whole-puzzle clock for the word of the day, generous but real
export const DAILY_CLOCK = 300; // s

// The rules a level plays by: length, guesses, hint, pool, repeats, clock (s; 5.1: every band), keep.
export function rulesFor(level, e, boss = level % 10 === 0) {
  const b = bandFor(e);
  const len = b.lens[level % b.lens.length];
  const d0 = curve(b.from), d1 = curve(b.to + 1), d = curve(Math.min(e, 200));
  const f = clamp((d - d0) / Math.max(1e-9, d1 - d0), 0, 1);
  let clock = b.clock[0] + (b.clock[1] - b.clock[0]) * f;
  if (boss) clock *= 0.8;
  return { len, guesses: b.G, hint: boss ? 0 : b.H, tierB: b.tierB, repeats: e >= b.repeatsFrom, clock, keep: b.keep };
}

export const FEATS = {
  six: 'Six-letter words join in.',
  clock: 'A clock: solve it before the time runs out.',
  repeats: 'A letter can appear twice.',
  four: 'Four-letter words join in, with five guesses.',
  rare: 'Less common words join in.',
  keep: 'Keep your locks: every guess reuses the locked letters.',
  seven: 'Seven-letter words join in.',
  g4: 'Four guesses from now on.',
};
function featsOf(e, r) {
  const f = [];
  if (e >= 25) f.push('six');
  if (r.repeats) f.push('repeats');
  if (e >= 50) f.push('four', 'rare');
  if (e >= 100) f.push('keep', 'seven');
  if (e >= 150) f.push('g4');
  return f;
}

// ---------------------------------------------------------------- marks
// 'lock' = right letter, right place; 'close' = in the word, other place; 'out' = not in the word.
// Repeated letters: locks first, then close left to right, limited by how often the letter occurs.
export function mark(guess, answer) {
  const out = Array(guess.length).fill('out');
  const left = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) out[i] = 'lock';
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (out[i] === 'lock') continue;
    if (left[guess[i]] > 0) { out[i] = 'close'; left[guess[i]]--; }
  }
  return out;
}
// mark() as one number (base 3: 0 out, 1 close, 2 lock), allocation-free for the solver
const CNT = new Int8Array(26);
export function markCode(g, a) {
  const L = g.length;
  CNT.fill(0);
  let code = 0;
  for (let i = 0; i < L; i++) if (g.charCodeAt(i) !== a.charCodeAt(i)) CNT[a.charCodeAt(i) - 97]++;
  for (let i = 0; i < L; i++) {
    const c = g.charCodeAt(i);
    let v = 0;
    if (c === a.charCodeAt(i)) v = 2;
    else if (CNT[c - 97] > 0) { v = 1; CNT[c - 97]--; }
    code = code * 3 + v;
  }
  return code;
}
// "Keep your locks": a guess must reuse every locked letter in its place.
// Hint (DESIGN-v5 §5.5): the first place, from the left, whose letter no guess has locked yet and that
// is not shown already; -1 when there is none.
export function hintLetter(answer, history = [], shown = []) {
  for (let i = 0; i < answer.length; i++) {
    if (shown.includes(i)) continue;
    if (history.some((h) => h.word[i] === answer[i])) continue;
    return i;
  }
  return -1;
}
export function keepsLocks(word, history) {
  for (const h of history) for (let i = 0; i < h.word.length; i++) if (h.marks[i] === 'lock' && word[i] !== h.word[i]) return false;
  return true;
}
const distinct = (w) => new Set(w).size === w.length;

// ---------------------------------------------------------------- solver gate
// A plain strategy: candidates = the answer list of that length (in a fixed order: words with more
// distinct common letters first), keep those consistent with every mark (and the hint), guess the
// first. Returns the guesses used, or 0 when it does not solve within G.
const SCORE = Object.fromEntries([...'etaoinsrhldcumfpgwybvkxjqz'].map((c, i) => [c, 26 - i]));
const rank = (w) => [...new Set(w)].reduce((a, c) => a + SCORE[c], 0);
const rankedCache = new Map();
function ranked(len) {
  if (!rankedCache.has(len)) rankedCache.set(len, answersOf(len).map((w) => [w, rank(w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]));
  return rankedCache.get(len);
}
export function solve(answer, G, rules = {}) {
  let cands = ranked(answer.length);
  if (rules.hint) cands = cands.filter((w) => w[0] === answer[0]);
  if (!cands.includes(answer)) cands = [...cands, answer];
  for (let used = 1; used <= G; used++) {
    const g = cands[0];
    if (g === answer) return used;
    const m = markCode(g, answer);
    cands = cands.filter((w) => w !== g && markCode(g, w) === m);
    if (!cands.length) return 0;
  }
  return 0;
}

// ---------------------------------------------------------------- answers per level
// For each length a seeded shuffle of the tier A and tier B pools. Level n owns the entries at
// indices ≡ n − 1 (mod 200) of both pools, so two levels never share a word, whatever their length
// or pace. A level takes the first owned word that meets its rules and passes the solver gate.
const pools = new Map();
function poolOf(len) {
  if (!pools.has(len)) {
    pools.set(len, {
      a: shuffle(answersOf(len, 'a'), mulberry32(hashString(`lock-pool-a-${len}`))),
      b: shuffle(answersOf(len, 'b'), mulberry32(hashString(`lock-pool-b-${len}`))),
    });
  }
  return pools.get(len);
}
const owned = (list, n) => { const out = []; for (let i = (n - 1) % MAX_LEVELS; i < list.length; i += MAX_LEVELS) out.push(list[i]); return out; };
const memo = new Map();
export function answerFor(level, rules) {
  const key = `${level}|${rules.len}|${rules.guesses}|${rules.hint}|${rules.tierB}|${rules.repeats}`;
  if (memo.has(key)) return memo.get(key);
  const p = poolOf(rules.len);
  const n = level > MAX_LEVELS ? ((level - 1) % MAX_LEVELS) + 1 : level;
  const A = owned(p.a, n), B = owned(p.b, n);
  // tier B comes in alongside tier A: even levels try B first; tier-A bands fall back to B only
  const order = rules.tierB && n % 2 === 0 ? [...B, ...A] : [...A, ...B];
  const ok = (w) => (rules.repeats || distinct(w)) && solve(w, rules.guesses, rules) > 0;
  let w = order.find(ok);
  // rare: no owned word of this length fits (6 or 7 letters with no repeated letter); the level then
  // plays its owned 5-letter word instead, so the rules still hold and no word repeats
  if (!w && rules.len !== 5) w = answerFor(level, { ...rules, len: 5 });
  if (!w) w = order.find((x) => rules.repeats || distinct(x)) || order[0];
  memo.set(key, w);
  return w;
}

// ---------------------------------------------------------------- build
export function build(level, shift = 0) {
  const spec = baseSpec(ID, level, shift);
  const bl = spec.below || 0;
  let r = rulesFor(level, spec.eff, spec.boss);
  // below level 1 (DESIGN-v5 §5.2): first letter given from 1, first and last from 3, everyday words
  // from 5, four letters at 7
  if (bl) r = { ...r, hint: 1, tierB: false, repeats: bl >= 5 ? false : r.repeats, len: bl >= 7 ? 4 : r.len };
  const answer = answerFor(level, r);
  const timeMs = r.clock ? Math.round(r.clock * spec.ts) * 1000 : null;
  const hints = !r.hint ? [] : bl >= 3 ? [0, answer.length - 1] : [0];
  return {
    ...spec, feats: featsOf(spec.eff, r), len: answer.length, hints, guesses: r.guesses,
    repeats: r.repeats, strict: true, keep: r.keep, tierB: r.tierB, timeMs, answer,
  };
}

// ---------------------------------------------------------------- word of the day
// One word a day, the same for everyone: 5 letters, 6 guesses, no hint, a whole-puzzle clock (5.1), no repeated
// letters. The days walk a fixed seeded order of the distinct 5-letter answers (tier A first, then
// tier B), so a word never comes back within a year (the order is longer than 365 days).
export const DAILY_EPOCH = '2026-01-01';
let dailyList = null;
export function dailyOrder() {
  if (!dailyList) {
    const a = answersOf(5, 'a').filter(distinct), b = answersOf(5, 'b').filter(distinct);
    dailyList = [...shuffle(a, mulberry32(hashString('daily-word-a'))), ...shuffle(b, mulberry32(hashString('daily-word-b')))]
      .filter((w) => solve(w, 6) > 0);
  }
  return dailyList;
}
const dayNumber = (key) => Math.round((Date.parse(key + 'T00:00:00Z') - Date.parse(DAILY_EPOCH + 'T00:00:00Z')) / 86400000);
export function dailyAnswer(dayKey) {
  const list = dailyOrder();
  const start = hashString('daily-word-' + DAILY_EPOCH) % list.length;
  return list[(((start + dayNumber(dayKey)) % list.length) + list.length) % list.length];
}
export function buildDaily(dayKey) {
  const spec = baseSpec(ID, 1);
  return {
    ...spec, level: 1, boss: false, tag: '', daily: true, day: dayKey, feats: [], len: 5, hints: [], guesses: 6,
    repeats: false, strict: true, keep: false, tierB: false, timeMs: DAILY_CLOCK * 1000, answer: dailyAnswer(dayKey),
  };
}
// Share rows: one line per guess, ● locked, ◐ close, ○ out (our marks, not coloured squares).
const SHARE = { lock: '●', close: '◐', out: '○' };
export function shareRows(guesses, answer) {
  return guesses.map((g) => mark(g, answer).map((m) => SHARE[m]).join('')).join('\n');
}

// Practice (DESIGN-v4 §4.4): a 4-letter word with two letters locked, no clock.
export function practice() {
  const spec = baseSpec(ID, 1);
  return { ...spec, level: 1, boss: false, practice: true, untimed: true, feats: [], len: 4, hints: [0, 3], guesses: 6, repeats: false, strict: true, keep: false, timeMs: null, answer: 'mint' };
}

// ---------------------------------------------------------------- stars and score
export function quality(spec, used, leftMs) {
  const G = spec.guesses;
  const need = G >= 5 ? 2 : 1;
  const guessPart = clamp((G - used) / need, 0, 1);
  const base = 0.45 + 0.55 * guessPart;
  if (!spec.timeMs) return { q: base, guessPart };
  return { q: 0.85 * base + 0.15 * clamp(leftMs / spec.timeMs / 0.3, 0, 1), guessPart };
}
export const scoreOf = (spec, guessPart, leftMs) => Math.round((100 * spec.len + 400 * guessPart + (spec.timeMs ? 300 * leftMs / spec.timeMs : 150)) * (1 + spec.d));

// ---------------------------------------------------------------- how-to scenes
// letters: an array of 5 ('' = empty dial); marks: null or per-dial marks
function dialsArt(letters, marks, y = 46) {
  const w = 38, gap = 44, x0 = 120 - ((letters.length - 1) * gap) / 2;
  let h = '';
  letters.forEach((c, i) => {
    const m = marks ? marks[i] : null, x = x0 + i * gap - w / 2, top = y - w / 2;
    const edge = { lock: [C.right, 2.5], close: [C.hint, 2.5], out: ['none', 0] }[m] || [C.edge, 1.5];
    h += box(x, top, w, w, m === 'out' ? C.cell : C.tile, 9, edge[0], edge[1]);
    if (c) h += txt(x + w / 2, y + (m === 'lock' || m === 'close' ? 2 : 0), c.toUpperCase(), 18, m === 'out' ? C.muted : C.tileInk);
    if (m === 'lock') h += `<path d="M${x + w - 12} ${top + 8} l2.5 2.5 l4.5 -5" fill="none" stroke="${C.right}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (m === 'close') h += disc(x + w - 8, top + 8, 3, C.hint);
  });
  return h;
}
const kbArt = (hi) => [...'QWERTYUIOP'].map((c, i) => box(11 + i * 22, 100, 20, 28, c === hi ? C.lit : C.tile, 5, c === hi ? 'none' : C.edge, 1.25)
  + txt(21 + i * 22, 114, c, 12, c === hi ? C.litInk : C.tileInk)).join('');
const STONE = ['lock', 'out', 'close', 'out', 'lock'];

export default {
  id: ID,
  name: 'Letter Lock',
  skill: 'words',
  icon: ICONS.vine,
  help: {
    steps: [
      { text: 'Find the hidden word. Type a guess, then Enter.', art: (f) => svg(dialsArt(f ? ['s', 't', 'o', 'n', 'e'] : ['s', 't', '', '', ''], null) + kbArt(f ? 'E' : 'O') + tapRing(f ? 65.5 : 197.5, 114)) },
      { text: 'Tick: right place. Dot: in the word, other place.', art: (f) => svg(dialsArt(['s', 't', 'o', 'n', 'e'], f ? STONE : null) + dialsArt(f ? ['s', '', '', '', 'e'] : ['', '', '', '', ''], f ? ['lock', null, null, null, 'lock'] : null, 100)) },
      { text: '3 stars: solve it with 2 guesses to spare.', art: goalArt('Solve it early') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  buildDaily,
  shareRows,
  mount,
};

// ---------------------------------------------------------------- mount
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LABEL = { lock: 'locked', close: 'in the word, other place', out: 'not in the word' };
const RANK = { out: 1, close: 2, lock: 3 };
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
// Two keyboards (DESIGN-v5 §2.7.3): 'az' = big keys, five rows of six, A to Z, with Delete and Enter
// two keys wide on the last row; 'qwerty' = 10 / 9 / 7 with Enter and Delete beside the last row.
export function keyRows(layout) {
  if (layout === 'az') {
    const abc = 'abcdefghijklmnopqrstuvwxyz';
    return [abc.slice(0, 6), abc.slice(6, 12), abc.slice(12, 18), abc.slice(18, 24)].map((r) => [...r]).concat([['y', 'z', 'del', 'enter']]);
  }
  return [[...ROWS[0]], [...ROWS[1]], ['enter', ...ROWS[2], 'del']];
}
// 'az' on phones, 'qwerty' on tablets, unless the player chose (prefs.keys)
export const keysFor = (pref, width) => (pref === 'az' || pref === 'qwerty' ? pref : width >= 600 ? 'qwerty' : 'az');
const REVEAL_STEP = 120, REVEAL_END_MS = 1400, SHAKE_MS = 400;
const DEL_SVG = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9l5 6M17 9l-5 6"/></svg>';
const ENTER_SVG = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v7a3 3 0 0 1-3 3H5"/><path d="M9 11l-4 4 4 4"/></svg>';

function mount(stage, spec, api) {
  const { len, guesses: G, answer, timeMs } = spec;
  const rm = !!api.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
    || document.body.classList.contains('reduce-motion');
  const root = document.createElement('div');
  root.className = `lock-root${rm ? ' lock-rm' : ''}`;
  root.style.setProperty('--len', len);
  const dial = (i) => `<span class="lock-dial" data-i="${i}"><b></b></span>`;
  const rowHtml = (r) => `<div class="lock-row" data-r="${r}" role="group">${Array.from({ length: len }, (_, i) => dial(i)).join('')}</div>`;
  let layoutName = keysFor(api.keys ? api.keys() : null, typeof innerWidth === 'number' ? innerWidth : 360);
  const keyHtml = (c, az) => (c === 'enter'
    ? `<button type="button" class="lock-key lock-enter" data-k="enter" aria-label="Enter" disabled><span>${az ? 'Enter' : ENTER_SVG}</span></button>`
    : c === 'del'
      ? `<button type="button" class="lock-key lock-del" data-k="del" aria-label="Delete"><span>${az ? 'Delete' : DEL_SVG}</span></button>`
      : `<button type="button" class="lock-key" data-k="${c}" aria-label="${c.toUpperCase()}"><span>${c.toUpperCase()}</span></button>`);
  const kbHtml = (name) => keyRows(name).map((r, k) => `<div class="lock-krow lock-krow${k}">${r.map((c) => keyHtml(c, name === 'az')).join('')}</div>`).join('');
  const other = (name) => (name === 'az' ? 'QWERTY' : 'ABC');
  root.innerHTML = `<div class="lock-board" aria-label="Guesses"><button type="button" class="lock-earlier" hidden></button>${Array.from({ length: G }, (_, r) => rowHtml(r)).join('')}</div>
    <div class="lock-bar"><div class="lock-msg" role="status" aria-live="polite"></div><button type="button" class="lock-layout" aria-label="${other(layoutName)} keyboard">${other(layoutName)}</button></div>
    <div class="lock-kb" role="group" aria-label="Keyboard" data-layout="${layoutName}">${kbHtml(layoutName)}</div>`;
  stage.appendChild(root);
  const board = root.querySelector('.lock-board');
  const rowsEl = [...root.querySelectorAll('.lock-row')];
  const msg = root.querySelector('.lock-msg');
  const keys = {};
  const readKeys = () => {
    for (const k of Object.keys(keys)) delete keys[k];
    for (const b of root.querySelectorAll('.lock-key')) keys[b.dataset.k] = b;
    btnEnter = keys.enter; btnDel = keys.del;
  };
  let btnEnter, btnDel;
  readKeys();
  const earlier = root.querySelector('.lock-earlier');
  let showAll = false; // the collapsed board (A to Z on short screens) can open the earlier guesses

  let row = Array(len).fill('');
  let given = Array(len).fill(false); // hint letters shown locked before any guess
  let used = 0, bestLocks = 0, phase = 'play', destroyed = false, started = false;
  let shakeUntil = 0, revealUntil = 0, msgUntil = 0;
  const learned = {};
  const history = [];
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  const untimed = !timeMs || !!spec.untimed;
  let waiting = coach, tOff = 0;
  const elapsed = () => { const raw = api.clock.now(); if (waiting) tOff = raw; return raw - tOff; };
  const timeLeft = () => (untimed ? Infinity : Math.max(0, timeMs - elapsed()));

  for (const i of spec.hints) { row[i] = answer[i]; given[i] = true; }
  // letters that stay in place on every row: the ladder's extra letter (3 misses in a row, §5.3) and
  // the hint (§5.5)
  const kept = [];
  const keep = (i) => { if (i < 0 || kept.includes(i)) return; kept.push(i); row[i] = answer[i]; given[i] = true; };
  if ((spec.bonus || 0) >= 1 && !spec.daily) keep(hintLetter(answer, [], spec.hints));
  let hintLeft = spec.practice ? 0 : 1;
  const hint = api.hint && !spec.practice ? api.hint({
    label: 'Hint',
    host: root.querySelector('.lock-bar'),
    onUse() {
      if (phase !== 'play' || hintLeft <= 0) return false;
      const i = hintLetter(answer, history, [...kept, ...spec.hints.filter(() => used === 0)]);
      if (i < 0) return false;
      hintLeft--;
      keep(i);
      paintActive();
      say(`Letter ${i + 1} is ${answer[i].toUpperCase()}`, 2200);
      return true;
    },
  }) : null;

  const dialsOf = (r) => [...rowsEl[r].querySelectorAll('.lock-dial')];
  function paintActive() {
    rowsEl.forEach((r, k) => r.classList.toggle('lock-active', k === used && phase === 'play'));
    btnEnter.disabled = row.some((c) => !c) || phase !== 'play';
    if (used >= G || phase !== 'play') return;
    const ds = dialsOf(used);
    const next = row.findIndex((c) => !c);
    ds.forEach((d, i) => {
      const c = row[i];
      d.querySelector('b').textContent = c ? c.toUpperCase() : '';
      d.className = `lock-dial${c ? ' lock-filled' : ''}${given[i] ? ' mk-lock' : ''}${i === next ? ' lock-next' : ''}`;
      d.setAttribute('aria-label', c ? `${c.toUpperCase()}${given[i] ? ', locked' : ''}` : `letter ${i + 1}, empty`);
    });
  }
  function paintKeys() {
    for (const [c, b] of Object.entries(keys)) {
      if (c.length !== 1) continue;
      const m = learned[c];
      b.classList.remove('mk-lock', 'mk-close', 'mk-out');
      if (m) b.classList.add(`mk-${m}`);
      b.setAttribute('aria-label', `${c.toUpperCase()}${m ? `, ${LABEL[m]}` : ''}`);
    }
  }
  function hud() {
    // 5.2: one counter only (the prompt's "Guess 2 of 6"); #p-progress stays empty
    api.setPrompt(phase === 'play' ? `Guess <b>${Math.min(G, used + 1)}</b> of ${G}` : phase === 'won' ? 'Unlocked!' : `The word was <b>${esc(answer.toUpperCase())}</b>`);
  }
  function say(text, ms = 1600) {
    msg.textContent = text;
    msg.classList.toggle('on', !!text);
    msgUntil = text ? api.clock.now() + ms : 0;
  }
  function shake() {
    api.feedback('soft');
    if (rm || !rowsEl[used]) return;
    const r = rowsEl[used];
    r.classList.remove('lock-shake'); void r.offsetWidth; r.classList.add('lock-shake');
    shakeUntil = api.clock.now() + SHAKE_MS;
  }

  function type(c) {
    if (phase !== 'play') return;
    const i = row.findIndex((x) => !x);
    if (i < 0) return;
    row[i] = c;
    given[i] = false;
    paintActive();
  }
  function clearFrom(i) {
    if (phase !== 'play') return;
    for (let k = i; k < len; k++) if (!given[k]) row[k] = '';
    paintActive();
  }
  function del() {
    if (phase !== 'play') return;
    for (let i = len - 1; i >= 0; i--) if (row[i] && !given[i]) { row[i] = ''; return paintActive(); }
    for (let i = len - 1; i >= 0; i--) if (row[i]) { row[i] = ''; given[i] = false; return paintActive(); }
  }

  function paintRow(r, word, marks, instant) {
    dialsOf(r).forEach((d, i) => {
      const apply = () => {
        d.className = `lock-dial lock-filled mk-${marks[i]}`;
        d.querySelector('b').textContent = word[i].toUpperCase();
        d.setAttribute('aria-label', `${word[i].toUpperCase()}, ${LABEL[marks[i]]}`);
      };
      if (instant || rm) apply();
      else {
        d.querySelector('b').textContent = word[i].toUpperCase();
        // the marks come in one after another; the class goes again, so a row shown later does not replay it
        setTimeout(() => { if (destroyed) return; apply(); d.classList.add('lock-turn'); setTimeout(() => d.classList.remove('lock-turn'), 260); }, i * REVEAL_STEP + 90);
      }
    });
    rowsEl[r].setAttribute('aria-label', `Guess ${r + 1}: ${word.toUpperCase()}`);
  }

  function accept(word, instant = false) {
    showAll = false;
    const marks = mark(word, answer);
    paintRow(used, word, marks, instant);
    used++;
    for (let i = 0; i < len; i++) if (!learned[word[i]] || RANK[marks[i]] > RANK[learned[word[i]]]) learned[word[i]] = marks[i];
    const locks = marks.filter((m) => m === 'lock').length, close = marks.filter((m) => m === 'close').length;
    bestLocks = Math.max(bestLocks, locks);
    history.push({ word, marks });
    paintKeys();
    return { locks, close };
  }

  function enter() {
    if (phase !== 'play') return;
    if (row.some((c) => !c)) { shake(); return; }
    const word = row.join('');
    if (!isGuess(word) && !isAnswer(word)) { say('Not in the word list'); shake(); return; }
    if (spec.keep && !keepsLocks(word, history)) { say('Keep the locked letters'); shake(); return; }
    if (waiting) { waiting = false; if (api.coachDone) api.coachDone(); }
    const { locks, close } = accept(word);
    if (api.guessMade) api.guessMade(word, history.map((h) => h.word));
    say(`${locks} locked, ${close} close`, 2200);
    if (word === answer) {
      phase = 'won';
      msg.textContent = `${answer.toUpperCase()}: unlocked in ${used} ${used === 1 ? 'guess' : 'guesses'}`;
      msg.classList.add('on');
      msgUntil = 0;
      api.feedback('good', used); // the dials carry the marks
      hud();
      paintActive();
      revealUntil = api.clock.now() + (rm ? 300 : len * REVEAL_STEP + 500);
      return;
    }
    api.feedback('bad', 0);
    if (used >= G) return lose();
    row = Array(len).fill('');
    given = Array(len).fill(false);
    for (const i of kept) { row[i] = answer[i]; given[i] = true; }
    paintActive();
    hud();
    layout(); // a collapsed board shows the new row
  }

  function lose() {
    phase = 'lost';
    msg.textContent = `The word was ${answer.toUpperCase()}`;
    msg.classList.add('on', 'lock-reveal');
    msgUntil = 0;
    paintActive();
    hud();
    revealUntil = api.clock.now() + REVEAL_END_MS;
  }

  function end(passed) {
    if (phase === 'done') return;
    const leftMs = passed && !untimed ? timeLeft() : 0;
    const { q, guessPart } = passed ? quality(untimed ? { ...spec, timeMs: 0 } : spec, used, leftMs) : { q: 0, guessPart: 0 };
    const score = passed ? scoreOf(spec, guessPart, leftMs) : Math.round(40 * bestLocks * (1 + spec.d));
    api.setScore(score);
    phase = 'done';
    btnEnter.disabled = true;
    const stars = !passed ? 0 : q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1;
    let tip = null;
    if (passed && stars < 3) tip = used >= G ? '3 stars needs guesses to spare: try words that test new letters.' : '3 stars needs a quicker solve with a guess to spare.';
    api.finish({
      passed, q: +q.toFixed(4), score, progress: passed ? 1 : bestLocks / len, guesses: used, count: passed ? null : { done: bestLocks, of: len, unit: 'letters' }, timeUp: !passed && !untimed && elapsed() >= timeMs,
      near: passed ? null : `${bestLocks} of ${len} letters locked`,
      stats: [['Guesses', `${used}/${G}`], ...(untimed ? [] : [['Time', `${Math.round(Math.min(timeMs, elapsed()) / 1000)} s`]]), ...(passed ? [] : [['The word', answer.toUpperCase()]])],
      tip,
      word: answer,
      history: history.map((h) => h.word),
    });
  }

  // ---- layout: dial size from the space left above the keyboard; short stages scroll the board
  // The board fills what the keyboard leaves (DESIGN-v5 §2.7.3): dial = min(width, height share),
  // capped at 72 px. When six rows cannot be 36 px high, only four rows (or fewer) show: the last
  // guesses and the active row, under a line "N earlier guesses" that opens the rest in place.
  function layout() {
    if (destroyed) return;
    const W = stage.clientWidth, H = stage.clientHeight;
    const kbEl = root.querySelector('.lock-kb');
    root.classList.remove('lock-tight');
    let kbH = kbEl.getBoundingClientRect().height || 156;
    const barH = root.querySelector('.lock-bar').getBoundingClientRect().height || 34;
    let avail = H - kbH - barH - 20; // the gaps and the padding
    // a short stage (Extra large text on a small phone): the keys give up some height, never below
    // 36 px, so at least one row of dials stays in view
    if (avail < 44) {
      const k0 = (kbEl.querySelector('.lock-key') || kbEl).getBoundingClientRect().height;
      const n = kbEl.querySelectorAll('.lock-krow').length || 3;
      root.style.setProperty('--kh', Math.max(36, Math.floor(k0 - (44 - avail) / n)) + 'px');
      root.classList.add('lock-tight');
      kbH = kbEl.getBoundingClientRect().height || kbH;
      avail = H - kbH - barH - 20;
    }
    let byW = Math.floor((Math.min(W, 640) - 24 - (len - 1) * 6) / len);
    let byH = Math.floor((avail - (G - 1) * 6) / G);
    const small = byH < 36 && G > 4;
    const collapse = small && !showAll;
    // a phone held sideways has width to spare and no height: "N earlier guesses" stands beside the rows
    const side = collapse && typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
    const at = Math.min(used, G - 1); // the active row
    let shown = G, hidden = Math.max(0, at - 3);
    if (collapse) {
      // four rows, or three or two when four would be under 34 px (Extra large text on a small phone)
      for (shown = 4; ; shown--) {
        hidden = Math.max(0, at - shown + 1);
        byH = Math.floor((avail - (hidden > 0 && !side ? 54 : 0) - (shown - 1) * 6) / shown);
        if (byH >= (side ? 40 : 34) || shown === 2) break;
      }
      if (side && hidden > 0) byW = Math.floor((Math.min(W, 640) - 88 - 8 - (len - 1) * 6) / len);
    } else if (small) byH = 44; // opened: every guess at a readable size, the board scrolls
    board.classList.toggle('lock-side', side && hidden > 0);
    root.classList.toggle('lock-large', side || (small && showAll));
    rowsEl.forEach((r, k) => r.classList.toggle('lock-hide', collapse && (k < hidden || k >= hidden + shown)));
    earlier.hidden = !(collapse && hidden > 0) && !(showAll && small);
    earlier.textContent = showAll ? 'Show fewer guesses' : `${hidden} earlier ${hidden === 1 ? 'guess' : 'guesses'}`;
    root.style.setProperty('--dial', Math.max(28, Math.min(72, byW, byH)) + 'px');
    root.classList.toggle('lock-scroll', byH < 28 || showAll);
    scrollActive();
  }
  earlier.addEventListener('click', () => { showAll = !showAll; layout(); });
  // the ABC / QWERTY switch on the keyboard: re-draws the keys, keeps their marks, remembers the choice
  root.querySelector('.lock-layout').addEventListener('click', (e) => {
    layoutName = layoutName === 'az' ? 'qwerty' : 'az';
    const kb = root.querySelector('.lock-kb');
    kb.dataset.layout = layoutName;
    kb.innerHTML = kbHtml(layoutName);
    e.currentTarget.textContent = other(layoutName);
    e.currentTarget.setAttribute('aria-label', `${other(layoutName)} keyboard`);
    readKeys();
    paintKeys();
    paintActive();
    if (api.setKeys) api.setKeys(layoutName);
    layout();
  });
  function scrollActive() {
    const r = rowsEl[Math.min(used, G - 1)];
    if (r && board.scrollHeight > board.clientHeight) board.scrollTop = Math.max(0, r.offsetTop - board.clientHeight + r.offsetHeight + 4);
  }
  let ro = null;
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(layout); ro.observe(stage); ro.observe(root.querySelector('.lock-bar')); }

  // ---- input: buttons only (no text input, so the system keyboard never opens)
  const press = (b) => {
    b.classList.add('lock-press');
    setTimeout(() => b.classList.remove('lock-press'), 160);
  };
  const unpress = pressable(root.querySelector('.lock-kb'));
  root.addEventListener('click', (e) => {
    const k = e.target.closest('.lock-key');
    if (k) {
      if (k.disabled) return;
      press(k);
      if (k.dataset.k === 'enter') return enter();
      if (k.dataset.k === 'del') return del();
      return type(k.dataset.k);
    }
    const d = e.target.closest('.lock-active .lock-dial');
    if (d) return clearFrom(+d.dataset.i);
  });
  const onKey = (e) => {
    if (destroyed || phase !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!root.isConnected || root.getClientRects().length === 0) return;
    const ht = document.querySelector('#howto:not(.hidden)'); // the how-to sheet has the keyboard
    if (ht) return;
    const k = e.key.toLowerCase();
    if (k === 'backspace') { e.preventDefault(); del(); } else if (k === 'enter') { e.preventDefault(); enter(); } else if (/^[a-z]$/.test(k)) type(k);
  };
  document.addEventListener('keydown', onKey);

  api.onStart(() => { started = true; });
  api.onFrame(() => {
    if (destroyed) return;
    const now = api.clock.now();
    if (shakeUntil && now >= shakeUntil) { rowsEl.forEach((r) => r.classList.remove('lock-shake')); shakeUntil = 0; }
    if (msgUntil && now >= msgUntil && phase === 'play') { msg.textContent = ''; msg.classList.remove('on'); msgUntil = 0; }
    if (phase === 'won' || phase === 'lost') { if (started && now >= revealUntil) end(phase === 'won'); return; }
    if (phase !== 'play' || !started || untimed) return;
    const left = timeLeft();
    api.setTimer(left / timeMs, left / 1000);
    if (left <= 0) lose();
  });

  // word of the day: replay the guesses already made today (DESIGN-v4 §6.1)
  for (const w of spec.prior || []) {
    if (phase !== 'play' || used >= G) break;
    accept(w, true);
    if (w === answer) { phase = 'won'; revealUntil = 0; } else if (used >= G) { phase = 'lost'; revealUntil = 0; }
  }

  api.setTimer(1, untimed ? 0 : timeMs / 1000);
  const tb = document.getElementById('p-timer');
  if (tb) tb.classList.toggle('p-timer-off', untimed);
  api.setScore(0);
  paintActive();
  paintKeys();
  hud();
  if (coach && api.coachHint) api.coachHint(spec.practice ? 'Type the missing letters, then Enter' : 'Type a word, then Enter');
  layout();
  requestAnimationFrame(layout);

  return {
    root,
    destroy() {
      destroyed = true;
      document.removeEventListener('keydown', onKey);
      unpress();
      if (ro) ro.disconnect();
      if (tb) tb.classList.remove('p-timer-off');
      root.remove();
    },
    debug: {
      answer: () => answer,
      row: () => row.join(''),
      rows: () => history.map((h) => ({ word: h.word, marks: h.marks.slice() })),
      used: () => used,
      phase: () => phase,
      keyEl: (c) => keys[c] || null,
      dialEl: (r, i) => (rowsEl[r] ? dialsOf(r)[i] || null : null),
      enterEl: () => btnEnter,
      delEl: () => btnDel,
      layout: () => layoutName,
      timeLeft,
      setTimeLeft: (ms) => { tOff = elapsed() - (timeMs - ms) + tOff; },
    },
  };
}
