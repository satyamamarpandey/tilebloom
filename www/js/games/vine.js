// Word Vine (DESIGN-v3.3 §2.1): find the hidden word from a small tray of letters before the clock
// runs out. Our own design: a tray of letter keys (no keyboard, no grid of squares), leaf-shaped
// slots on a stem, feedback by fill and shape in one hue, roots that carry up into the next guess.
// build() is pure and deterministic; mount() reads time only from api.clock.
import { baseSpec, clamp, firstLevelWith, easeSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { isWord, validOf } from '../words/valid.js';
import { answersOf } from '../words/answers.js';

const ID = 'vine';
// feature thresholds on t = trend(level) (levels under the 3.3 curve in brackets)
export const LEN5_T = 0.30;   // [10] 5 letters
export const LEN6_T = 0.60;   // [38] 6 letters
export const STRICT_T = 0.30; // [10] every guess must be a real word (3.3 decision: from level 10)
export const TIER_B_T = 0.50; // [26] answers also from the less common tier
export const REPEAT_T = 0.70; // [54] a letter can appear twice
export const G5_T = 0.45, G4_T = 0.75; // [21] 5 guesses, [65] 4 guesses
const HINT_BANDS = [[0, 0.25], [0.30, 0.45], [0.60, 0.70]]; // one starting hint early in each length band
const ENDLESS = 200; // levels 1..200 never repeat an answer

export const lenFor = (t) => (t < LEN5_T ? 4 : t < LEN6_T ? 5 : 6);
export const guessesFor = (t) => (t < G5_T ? 6 : t < G4_T ? 5 : 4);
export const hintsFor = (t, boss) => (!boss && HINT_BANDS.some(([a, b]) => t >= a && t < b) ? 1 : 0);
export const traySize = (len, t) => Math.min(15, len + 3 + Math.floor(7 * t));
export const bitsFor = (len, H, T) => (len - H) * Math.log2(T);
export function timeFor(spec) {
  const s = (30 + 3.4 * spec.bits) * (1.12 - 0.42 * spec.d) * spec.ts * (spec.boss ? 0.8 : 1);
  return Math.round(s * 100) * 10; // ms, rounded to 10 ms
}
const distinct = (w) => new Set(w).size === w.length;

// ---------------------------------------------------------------- feedback
// 'root' = right letter, right place; 'loose' = in the word, other place; 'bare' = not in the word.
// Repeated letters: roots first, then loose left to right, limited by how often the letter occurs.
export function mark(guess, answer) {
  const out = Array(guess.length).fill('bare');
  const left = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) out[i] = 'root';
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (out[i] === 'root') continue;
    if (left[guess[i]] > 0) { out[i] = 'loose'; left[guess[i]]--; }
  }
  return out;
}

// ---------------------------------------------------------------- tray
const DECOYS = 'etaoinsrhldcumfpgwybvk'; // common letters first; never q, x, z, j as decoys
const VOWELS = 'aeiou';
// letters as a 26-bit mask: a word can be typed from the tray when its mask is inside the tray's
const maskOf = (w) => { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97); return m; };
const validCache = new Map();
const validWords = (len) => {
  if (!validCache.has(len)) { const ws = validOf(len); validCache.set(len, { ws, ms: Int32Array.from(ws, maskOf) }); }
  return validCache.get(len);
};
// valid words of length len that can be typed from the tray (keys can be used more than once)
export function spellableWords(tray, len) {
  const t = maskOf(tray.join('')), { ws, ms } = validWords(len), out = [];
  for (let i = 0; i < ws.length; i++) if ((ms[i] & ~t) === 0) out.push(ws[i]);
  return out;
}
export function spellable(tray, len) {
  const t = maskOf(tray.join('')), { ms } = validWords(len);
  let n = 0;
  for (let i = 0; i < ms.length; i++) if ((ms[i] & ~t) === 0) n++;
  return n;
}

function weightedPick(rand, letters) {
  const w = letters.map((c) => DECOYS.length - DECOYS.indexOf(c));
  let r = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < letters.length; i++) { r -= w[i]; if (r < 0) return letters[i]; }
  return letters[letters.length - 1];
}
function drawTray(rand, answer, T) {
  const tray = [...new Set(answer)];
  const needV = T <= 8 ? 2 : 3;
  const pool = [...DECOYS].filter((c) => !tray.includes(c));
  const take = (from) => { const c = weightedPick(rand, from); tray.push(c); pool.splice(pool.indexOf(c), 1); };
  while (tray.length < T && tray.filter((c) => VOWELS.includes(c)).length < needV) take(pool.filter((c) => VOWELS.includes(c)));
  while (tray.length < T) take(pool);
  return shuffle(tray, rand);
}

// ---------------------------------------------------------------- answers per level
// A pure, memoised table for levels 1..200: per length band a seeded shuffle of that length's pool;
// each level takes the first unused word that meets its rules. Endless levels walk the 6-letter pool.
let TABLE = null;
const rulesOf = (level) => {
  const s = baseSpec(ID, level);
  return { len: lenFor(s.t), tierB: s.t >= TIER_B_T, repeats: s.t >= REPEAT_T };
};
function answerTable() {
  if (TABLE) return TABLE;
  TABLE = [null];
  const pools = {};
  const used = new Set();
  for (let n = 1; n <= ENDLESS; n++) {
    const r = rulesOf(n);
    if (!pools[r.len]) pools[r.len] = { a: shuffle(answersOf(r.len, 'a'), mulberry32(hashString(`vine-pool-a-${r.len}`))), b: shuffle(answersOf(r.len, 'b'), mulberry32(hashString(`vine-pool-b-${r.len}`))) };
    const p = pools[r.len];
    // tier B words come in alongside tier A: alternate which pool is tried first
    const order = r.tierB && n % 2 === 0 ? [p.b, p.a] : r.tierB ? [p.a, p.b] : [p.a];
    let w = null;
    for (const list of order) { w = list.find((x) => !used.has(x) && (r.repeats || distinct(x)) && fair(x, n)); if (w) break; }
    used.add(w);
    TABLE.push(w);
  }
  return TABLE;
}
let ENDLESS_POOL = null;
export function answerFor(level) {
  if (level <= ENDLESS) return answerTable()[level];
  if (!ENDLESS_POOL) ENDLESS_POOL = shuffle(answersOf(6), mulberry32(hashString('vine-endless')));
  return ENDLESS_POOL[(level - ENDLESS - 1) % ENDLESS_POOL.length];
}

// ---------------------------------------------------------------- build
function rawSpec(level, answer) {
  const spec = baseSpec(ID, level);
  const { t, boss } = spec;
  const len = lenFor(t);
  const H = hintsFor(t, boss);
  const T = traySize(len, t);
  const strict = t >= STRICT_T;
  const rand = mulberry32(hashString(ID + '-' + level));
  let tray = drawTray(rand, answer, T);
  if (strict) {
    for (let k = 0; k < 40 && spellable(tray, len) < 30; k++) tray = drawTray(rand, answer, T);
  }
  const bits = +bitsFor(len, H, T).toFixed(4);
  const out = {
    ...spec, news: newsFor(level), len, hints: H ? [0] : [], tray, guesses: guessesFor(t), strict,
    repeats: t >= REPEAT_T, answer, bits,
  };
  out.timeMs = timeFor(out);
  return out;
}
// Every level 1..200 must be solvable by a plain player strategy within its guesses (see solve()).
function fair(answer, level) {
  if (rulesOf(level).len !== answer.length) return false;
  const s = rawSpec(level, answer);
  return solve(s).solved;
}
export function build(level) {
  return rawSpec(level, answerFor(level));
}

function newsFor(level) {
  const lines = [];
  if (level === firstLevelWith(LEN5_T)) lines.push('Words now have 5 letters, and every guess must be a real word.');
  if (level === firstLevelWith(G5_T)) lines.push('Five guesses from now on.');
  if (level === firstLevelWith(TIER_B_T)) lines.push('Less common words join in.');
  if (level === firstLevelWith(LEN6_T)) lines.push('Words now have 6 letters.');
  if (level === firstLevelWith(REPEAT_T)) lines.push('A letter can appear twice.');
  if (level === firstLevelWith(G4_T)) lines.push('Four guesses from now on.');
  return lines.length ? lines.join(' ') : null;
}

// ---------------------------------------------------------------- reference solver (tests, fairness)
// A plain strategy: keep the spellable valid words that agree with every mark so far (and with the
// starting hint), guess the first of them in a fixed order (words with more distinct common letters
// first). Returns { solved, used }.
const SCORE = Object.fromEntries([...'etaoinsrhldcumfpgwybvkxjqz'].map((c, i) => [c, 26 - i]));
const rank = (w) => [...new Set(w)].reduce((a, c) => a + SCORE[c], 0);
// mark() as one number (base 3: 0 bare, 1 loose, 2 root), allocation-free for the solver's inner loop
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
const ranked = new Map(); // len -> valid words in solver order
function rankedWords(len) {
  if (!ranked.has(len)) {
    const { ws } = validWords(len);
    const r = ws.map((w) => [w, rank(w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]);
    ranked.set(len, { ws: r, ms: Int32Array.from(r, maskOf) });
  }
  return ranked.get(len);
}
export function solve(spec, guesses = spec.guesses) {
  const t = maskOf(spec.tray.join('')), { ws, ms } = rankedWords(spec.len);
  let cands = [];
  for (let i = 0; i < ws.length; i++) if ((ms[i] & ~t) === 0) cands.push(ws[i]);
  if (!cands.includes(spec.answer)) cands.push(spec.answer);
  for (const i of spec.hints) cands = cands.filter((w) => w[i] === spec.answer[i]);
  for (let used = 1; used <= guesses; used++) {
    const g = cands[0];
    if (g === spec.answer) return { solved: true, used };
    const m = markCode(g, spec.answer);
    cands = cands.filter((w) => w !== g && markCode(g, w) === m);
  }
  return { solved: false, used: guesses };
}

// ---------------------------------------------------------------- stars and score
export function quality(spec, used, leftMs) {
  const G = spec.guesses;
  const need = G >= 5 ? 2 : 1;
  const guessPart = clamp((G - used) / need, 0, 1);
  const timePart = clamp(leftMs / spec.timeMs / 0.35, 0, 1);
  return { q: 0.6 * guessPart + 0.4 * timePart, guessPart };
}
export const scoreOf = (spec, guessPart, leftMs) => Math.round((100 * spec.len + 400 * guessPart + 300 * leftMs / spec.timeMs) * (1 + spec.d));

export function ease(spec) {
  const s = easeSpec(spec);
  s.guesses += 1;
  return s;
}

export default {
  id: ID,
  name: 'Word Vine',
  skill: 'words',
  icon: ICONS.vine,
  rules: (spec) => [
    'Find the hidden word. Tap letters from the tray, then Check.',
    'Filled leaf: right letter, right place. Dashed leaf: in the word, another place. Faded: not in it.',
    spec && spec.strict ? 'Every guess must be a real word. Beat the clock.' : 'Any letters will do as a guess. Beat the clock.',
  ],
  goal: '3 stars: guesses to spare and time on the clock',
  build,
  ease,
  mount,
};

// ---------------------------------------------------------------- mount
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LABEL = { root: 'right place', loose: 'in the word, other place', bare: 'not in the word' };
const RANK = { bare: 1, loose: 2, root: 3 };
const REVEAL_MS = 1400, SHAKE_MS = 400;

function mount(stage, spec, api) {
  const { len, guesses: G, answer, timeMs } = spec;
  const rm = !!api.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
    || document.body.classList.contains('reduce-motion');
  const root = document.createElement('div');
  root.className = `vine-root${rm ? ' vine-rm' : ''}`;
  root.style.setProperty('--len', len);
  const cols = spec.tray.length <= 8 ? 4 : 5;
  root.innerHTML = `<div class="vine-hist" aria-label="Earlier guesses"></div>
    <div class="vine-msg" role="status" aria-live="polite"></div>
    <div class="vine-row vine-active" role="group" aria-label="Your guess"><i class="vine-stem" aria-hidden="true"></i>${
  Array.from({ length: len }, (_, i) => `<button class="vine-slot vine-leaf${i % 2 ? ' vine-alt' : ''}" data-i="${i}" aria-label="slot ${i + 1} of ${len}, empty"></button>`).join('')}</div>
    <div class="vine-tray" style="--cols:${cols}">${spec.tray.map((c) => `<button class="vine-key" data-k="${c}" aria-label="${c.toUpperCase()}">${c.toUpperCase()}</button>`).join('')}</div>
    <div class="vine-actions"><button class="vine-btn vine-del" aria-label="Delete">${ICONS.back}<span>Delete</span></button><button class="vine-btn vine-check" disabled>Check</button></div>`;
  stage.appendChild(root);
  const hist = root.querySelector('.vine-hist');
  const msg = root.querySelector('.vine-msg');
  const slots = [...root.querySelectorAll('.vine-active .vine-slot')];
  const keys = Object.fromEntries([...root.querySelectorAll('.vine-key')].map((b) => [b.dataset.k, b]));
  const btnCheck = root.querySelector('.vine-check');
  const btnDel = root.querySelector('.vine-del');

  let row = Array(len).fill('');  // letters in the active row
  let carried = Array(len).fill(false); // pre-filled rooted letters (hint or carried up)
  let used = 0, bestRoots = 0, phase = 'play', destroyed = false, started = false;
  let shakeUntil = 0, revealUntil = 0, msgUntil = 0;
  const learned = {}; // letter -> best mark seen
  const history = [];
  // Coach mode (§2.1): the clock waits for the first checked guess at level 1 of the guided stage.
  const coach = !!api.coach && spec.level === 1;
  let waiting = coach, tOff = 0;
  const elapsed = () => { const raw = api.clock.now(); if (waiting) tOff = raw; return raw - tOff; };
  const timeLeft = () => Math.max(0, timeMs - elapsed());

  for (const i of spec.hints) { row[i] = answer[i]; carried[i] = true; }

  function paintRow() {
    slots.forEach((el, i) => {
      const c = row[i];
      el.textContent = c ? c.toUpperCase() : '';
      el.classList.toggle('vine-filled', !!c);
      el.classList.toggle('mk-root', !!c && carried[i]);
      el.setAttribute('aria-label', c ? `${c.toUpperCase()}${carried[i] ? ', right place' : ''}, slot ${i + 1} of ${len}` : `slot ${i + 1} of ${len}, empty`);
    });
    btnCheck.disabled = row.some((c) => !c) || phase !== 'play';
  }
  function paintKeys() {
    for (const [c, b] of Object.entries(keys)) {
      const m = learned[c];
      b.classList.remove('mk-root', 'mk-loose', 'mk-bare');
      if (m) b.classList.add(`mk-${m}`);
      b.setAttribute('aria-label', `${c.toUpperCase()}${m ? `, ${LABEL[m]}` : ''}`);
    }
  }
  function hud() {
    api.setProgress(used, G);
    api.setPrompt(phase === 'play' ? `Guess <b>${Math.min(G, used + 1)}</b> of ${G}` : phase === 'won' ? 'Found it!' : `The word was <b>${esc(answer.toUpperCase())}</b>`);
  }
  function say(text, ms = 1600) {
    msg.textContent = text;
    msg.classList.toggle('on', !!text);
    msgUntil = text ? api.clock.now() + ms : 0;
  }

  function type(c) {
    if (phase !== 'play') return;
    const i = row.findIndex((x) => !x);
    if (i < 0) return;
    row[i] = c;
    carried[i] = false;
    if (!rm) { slots[i].classList.remove('vine-pop'); void slots[i].offsetWidth; slots[i].classList.add('vine-pop'); }
    paintRow();
  }
  function clearAt(i) {
    if (phase !== 'play' || !row[i]) return;
    row[i] = '';
    carried[i] = false;
    paintRow();
  }
  function del() {
    if (phase !== 'play') return;
    for (let i = len - 1; i >= 0; i--) if (row[i]) return clearAt(i);
  }

  function addHistory(word, marks) {
    const el = document.createElement('div');
    el.className = 'vine-row vine-old';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', `Guess ${history.length + 1}: ${word.toUpperCase()}`);
    el.innerHTML = `<i class="vine-stem" aria-hidden="true"></i>${[...word].map((c, i) =>
      `<span class="vine-leaf mk-${marks[i]}${i % 2 ? ' vine-alt' : ''}" aria-label="${c.toUpperCase()}, ${LABEL[marks[i]]}"><b>${c.toUpperCase()}</b></span>`).join('')}`;
    hist.appendChild(el);
    history.push({ word, marks });
    fitHistory();
  }

  function check() {
    if (phase !== 'play' || row.some((c) => !c)) return;
    const word = row.join('');
    if (spec.strict && !isWord(word)) {
      say('Not in the word list');
      api.feedback('soft');
      if (!rm) { root.classList.remove('vine-shake'); void root.offsetWidth; root.classList.add('vine-shake'); shakeUntil = api.clock.now() + SHAKE_MS; }
      return;
    }
    const marks = mark(word, answer);
    used++;
    if (waiting) { waiting = false; if (api.coachDone) api.coachDone(); }
    for (let i = 0; i < len; i++) if (!learned[word[i]] || RANK[marks[i]] > RANK[learned[word[i]]]) learned[word[i]] = marks[i];
    const roots = marks.filter((m) => m === 'root').length;
    bestRoots = Math.max(bestRoots, roots);
    addHistory(word, marks);
    paintKeys();
    const rootsN = roots, looseN = marks.filter((m) => m === 'loose').length;
    if (word === answer) {
      phase = 'won';
      say('');
      msg.textContent = `${answer.toUpperCase()}: found in ${used} ${used === 1 ? 'guess' : 'guesses'}`;
      api.feedback('good', used);
      hud();
      return end(true);
    }
    api.feedback('bad');
    say(`${rootsN} in the right place, ${looseN} in another place`, 2200);
    if (used >= G) return lose();
    // roots carry up into the next guess
    row = marks.map((m, i) => (m === 'root' ? word[i] : ''));
    carried = marks.map((m) => m === 'root');
    paintRow();
    hud();
  }

  function lose() {
    phase = 'lost';
    say('');
    msg.textContent = `The word was ${answer.toUpperCase()}`;
    msg.classList.add('on', 'vine-reveal');
    row = [...answer];
    carried = Array(len).fill(true);
    paintRow();
    slots.forEach((s) => s.classList.add('vine-answer'));
    hud();
    revealUntil = api.clock.now() + REVEAL_MS;
  }

  function end(passed) {
    const leftMs = passed ? timeLeft() : 0;
    const { q, guessPart } = passed ? quality(spec, used, leftMs) : { q: 0, guessPart: 0 };
    const score = passed ? scoreOf(spec, guessPart, leftMs) : Math.round(40 * bestRoots * (1 + spec.d));
    api.setScore(score);
    phase = passed ? 'won' : 'done';
    btnCheck.disabled = true;
    const stars = !passed ? 0 : q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1;
    let tip = null;
    if (passed && stars < 3) tip = used >= G ? '3 stars needs guesses to spare: try words that test new letters.' : '3 stars needs a quicker solve with a guess or two to spare.';
    api.finish({
      passed, q: +q.toFixed(4), score, progress: passed ? 1 : bestRoots / len, guesses: used,
      near: passed ? null : `${bestRoots} of ${len} letters in the right place`,
      stats: [['Guesses', `${used}/${G}`], ['Time', `${Math.round(Math.min(timeMs, elapsed()) / 1000)} s`], ...(passed ? [] : [['The word', answer.toUpperCase()]])],
      tip,
    });
  }

  // ---- layout: older rows shrink, and only the last few show when the stage is short
  function fitHistory() {
    const rows = [...hist.children];
    root.classList.remove('vine-tight');
    rows.forEach((r) => { r.hidden = false; });
    const over = () => root.scrollHeight > stage.clientHeight + 1;
    if (!over()) return;
    root.classList.add('vine-tight');
    for (let k = 0; k < rows.length - 1 && over(); k++) rows[k].hidden = true;
    if (rows.length > 3) for (let k = 0; k < rows.length - 3; k++) rows[k].hidden = true;
  }
  window.addEventListener('resize', fitHistory);

  // ---- input
  root.addEventListener('click', (e) => {
    const k = e.target.closest('.vine-key');
    if (k) return type(k.dataset.k);
    const s = e.target.closest('.vine-active .vine-slot');
    if (s) return clearAt(+s.dataset.i);
    if (e.target.closest('.vine-del')) return del();
    if (e.target.closest('.vine-check')) return check();
  });
  const onKey = (e) => {
    if (destroyed || phase !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!document.getElementById('play') || document.getElementById('play').classList.contains('hidden')) return;
    const k = e.key.toLowerCase();
    if (k === 'backspace') { e.preventDefault(); del(); } else if (k === 'enter') { e.preventDefault(); check(); } else if (k.length === 1 && keys[k]) type(k);
  };
  document.addEventListener('keydown', onKey);

  api.onStart(() => { started = true; });
  api.onFrame(() => {
    if (destroyed) return;
    const now = api.clock.now();
    if (shakeUntil && now >= shakeUntil) { root.classList.remove('vine-shake'); shakeUntil = 0; }
    if (msgUntil && now >= msgUntil && phase === 'play') { msg.textContent = ''; msg.classList.remove('on'); msgUntil = 0; }
    if (phase === 'lost') { if (now >= revealUntil) end(false); return; }
    if (phase !== 'play' || !started) return;
    const left = timeLeft();
    api.setTimer(left / timeMs, left / 1000);
    if (left <= 0) lose();
  });

  api.setTimer(1, timeMs / 1000);
  api.setScore(0);
  paintRow();
  paintKeys();
  hud();
  if (coach && api.coachHint) api.coachHint('Tap letters, then Check. Filled leaf = right place.');
  requestAnimationFrame(fitHistory);

  return {
    root,
    destroy() { destroyed = true; document.removeEventListener('keydown', onKey); window.removeEventListener('resize', fitHistory); root.remove(); },
    debug: {
      answer: () => answer,
      tray: () => spec.tray.slice(),
      row: () => row.join(''),
      used: () => used,
      phase: () => phase,
      keyEl: (c) => keys[c] || null,
      slotEl: (i) => slots[i] || null,
      checkEl: () => btnCheck,
      delEl: () => btnDel,
      timeLeft,
      setTimeLeft: (ms) => { tOff = elapsed() - (timeMs - ms) + tOff; },
    },
  };
}
