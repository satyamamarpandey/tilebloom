// Letter Drift (DESIGN-v3.3 §2.2): letters drift in a tray; tap them in order to make a word.
// Trial runner game. Any valid word that uses the right tiles counts (STALE, LEAST and STEAL all
// do). A non-word is a soft miss: the tiles slide back and the deadline runs on. build() is pure.
import { dailyOf } from '../daily.js';
import { baseSpec, firstLevelWith, trend } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { isWord, validOf } from '../words/valid.js';
import { answersOf } from '../words/answers.js';
import { runTrials, GOAL, GOAL_TIMED, practiceOf } from './trials.js';
import { svg, txt, box, C, cellBox, tileBox, tap, timer, goalArt } from './art.js';

const ID = 'drift';
export const TIER_T = [0.30, 0.50, 0.70, 0.80]; // tier k+2 starts at t >= TIER_T[k]
export const NEWS = {
  2: 'Five-letter words join in.',
  3: 'Six-letter words join in.',
  4: 'New: one letter does not belong.',
  5: 'Rarer words join in.',
};
// [top kind, rest kind] per tier; a kind is { len, decoy, pool }
const K = (len, decoy = false, pool = 'a') => ({ len, decoy, pool });
const KINDS = {
  1: [K(4), K(3)],
  2: [K(5), K(4)],
  3: [K(6), K(5)],
  4: [K(6, true), K(6)],
  5: [K(6, true, 'b'), K(6, true)],
};
const DECOYS = 'etaoinsrhldcumfpgwybvk'; // never q, x, z, j

// feature keys (DESIGN-v4 §5.4): one per tier above the tier level 1 starts in
export const FEATS = Object.fromEntries(Object.entries(NEWS).map(([k, v]) => [`tier${k}`, v.replace(/^New: /, '')]));
export const featsFor = (tier) => Object.keys(NEWS).filter((k) => +k > tierFor(trend(1)) && +k <= tier).map((k) => `tier${k}`);

export function tierFor(t) {
  let tier = 1;
  for (const th of TIER_T) if (t >= th) tier++;
  return tier;
}

// Share of trials of the tier's top kind: 0.6 -> 0.85 across a tier, then to 1.0 by level 200.
export function topShare(level, tier = tierFor(trend(level))) {
  const start = tier > 1 ? firstLevelWith(TIER_T[tier - 2]) : 1;
  if (tier <= TIER_T.length) {
    const end = firstLevelWith(TIER_T[tier - 1]);
    return +(0.6 + 0.25 * (level - start) / (end - start)).toFixed(4);
  }
  return +(0.6 + 0.4 * Math.min(1, (level - start) / Math.max(1, 200 - start))).toFixed(4);
}

export const perLetterFor = (spec) => Math.round((3.6 - 1.4 * spec.d) * 1000 * spec.ts * (spec.boss ? 0.9 : 1));

// ---------------------------------------------------------------- anagrams
const keyOf = (letters) => [...letters].sort().join('');
const anagramCache = new Map();
function anagrams(len) {
  if (!anagramCache.has(len)) {
    const m = new Map();
    for (const w of validOf(len)) {
      const k = keyOf(w);
      if (m.has(k)) m.get(k).push(w); else m.set(k, [w]);
    }
    anagramCache.set(len, m);
  }
  return anagramCache.get(len);
}

// Every valid word of length len that can be made from the given tiles (each tile used once).
export function solutions(letters, len = letters.length) {
  const tiles = [...letters].join('').split('');
  if (len > tiles.length || len < 3) return [];
  const map = anagrams(len);
  const out = new Set();
  const seen = new Set();
  const walk = (start, picked) => {
    if (picked.length === len) {
      const k = keyOf(picked.join(''));
      if (seen.has(k)) return;
      seen.add(k);
      for (const w of map.get(k) || []) out.add(w);
      return;
    }
    for (let i = start; i <= tiles.length - (len - picked.length); i++) walk(i + 1, [...picked, tiles[i]]);
  };
  walk(0, []);
  return [...out].sort();
}

// Does this value spell a valid word from the trial's tiles?
export function accepts(trial, value) {
  const w = String(value);
  if (w.length !== trial.len || !isWord(w)) return false;
  const left = {};
  for (const c of trial.letters) left[c] = (left[c] || 0) + 1;
  for (const c of w) { if (!left[c]) return false; left[c]--; }
  return true;
}

// ---------------------------------------------------------------- build
const pools = new Map();
const poolOf = (len, tier) => {
  const k = len + tier;
  if (!pools.has(k)) pools.set(k, answersOf(len, tier));
  return pools.get(k);
};

function pickDecoy(rand, word) {
  const map = anagrams(word.length);
  const opts = shuffle(DECOYS.split('').filter((c) => !word.includes(c)), rand);
  for (const c of opts) {
    // with the decoy in, removing any word tile must leave no valid word
    let ok = true;
    for (let i = 0; i < word.length && ok; i++) {
      if (map.has(keyOf(word.slice(0, i) + word.slice(i + 1) + c))) ok = false;
    }
    if (ok) return c;
  }
  return null;
}

function makeTrial(rand, kind, used, perLetterMs) {
  const pool = poolOf(kind.len, kind.pool);
  for (let tries = 0; ; tries++) {
    const word = pool[Math.floor(rand() * pool.length)];
    if (used.has(keyOf(word)) && tries < 200) continue;
    const decoy = kind.decoy ? pickDecoy(rand, word) : null;
    if (kind.decoy && !decoy) continue;
    const tiles = decoy ? [...word, decoy] : [...word];
    let letters;
    for (let s = 0; s < 30; s++) {
      letters = shuffle(tiles.slice(), rand);
      const shown = letters.join('');
      if (!isWord(shown) && (decoy || !isWord(shown.slice(0, kind.len)))) break;
    }
    const shown = letters.join('');
    if (isWord(shown)) continue; // (practically never: retry with another word)
    used.add(keyOf(word));
    return { letters, len: kind.len, answer: word, decoy, deadlineMs: kind.len * perLetterMs };
  }
}

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const tier = tierFor(spec.t);
  const pTop = topShare(spec.eff, tier);
  // below level 1 (DESIGN-v5 §5.2): 3 letters only from 1, 5 words from 3, first letter placed from 4
  const bl = spec.below || 0;
  const n = bl >= 3 ? 5 : spec.boss ? 8 : 6;
  const perLetterMs = perLetterFor(spec);
  const used = new Set();
  const trials = [];
  for (let i = 0; i < n; i++) trials.push(makeTrial(rand, bl >= 1 ? K(3) : KINDS[tier][rand() < pTop ? 0 : 1], used, perLetterMs));
  return {
    ...spec,
    placed: bl >= 4 ? 1 : 0,
    feats: featsFor(tier),
    tier,
    pTop,
    perLetterMs,
    deadlineMs: Math.max(...trials.map((tr) => tr.deadlineMs)),
    trials,
  };
}

// ---------------------------------------------------------------- mount
const esc = (c) => c.toUpperCase();

function mount(stage, spec, api) {
  const rm = !!api.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let cur = null; // { trial, slots: tileIndex[], slotsEl, tilesEl, choose }
  let backAt = 0; // soft miss: when the tiles slide back
  let msgUntil = 0;

  const filled = () => cur.slots.filter((x) => x >= 0).length;
  const word = () => cur.slots.map((x) => (x >= 0 ? cur.trial.letters[x] : '')).join('');

  function paintSlots() {
    const { slots, slotsEl, trial } = cur;
    slotsEl.querySelectorAll('.drift-slot').forEach((b, i) => {
      const ti = slots[i];
      b.textContent = ti >= 0 ? esc(trial.letters[ti]) : '';
      b.classList.toggle('drift-full', ti >= 0);
      b.setAttribute('aria-label', `slot ${i + 1} of ${trial.len}, ${ti >= 0 ? trial.letters[ti].toUpperCase() : 'empty'}`);
    });
    cur.tilesEl.querySelectorAll('.drift-tile').forEach((b) => {
      const used = slots.includes(+b.dataset.i);
      b.classList.toggle('drift-used', used);
      b.disabled = used;
    });
  }

  function tapTile(i) {
    if (!cur || backAt) return;
    if (cur.slots.includes(i)) return;
    const at = cur.slots.indexOf(-1);
    if (at < 0) return;
    cur.slots[at] = i;
    api.sound && api.sound('tap');
    paintSlots();
    if (filled() === cur.trial.len) cur.choose(word(), cur.slotsEl);
  }

  function tapSlot(k) {
    if (!cur || backAt || cur.slots[k] < 0 || k < cur.fixed) return;
    // the tile goes home; later letters close the gap
    cur.slots.splice(k, 1);
    cur.slots.push(-1);
    paintSlots();
  }

  // Put the answer's next letter in place and keep it there (placed letters and hints): letters after
  // the right start go home first.
  function placeNext() {
    const { trial } = cur;
    const w = word();
    let keep = 0;
    while (keep < w.length && w[keep] === trial.answer[keep]) keep++;
    cur.slots = cur.slots.map((x, k) => (k < keep ? x : -1));
    if (keep >= trial.len) return;
    const i = trial.letters.findIndex((c, j) => c === trial.answer[keep] && !cur.slots.includes(j));
    if (i < 0) return;
    cur.slots[keep] = i;
    cur.fixed = keep + 1;
  }
  // Hint (DESIGN-v5 §5.5): places the next correct letter; 1 per word, 2 per level
  let hintsLeft = spec.practice ? 0 : 2;
  const hint = api.hint && !spec.practice ? api.hint({
    label: 'Hint',
    onUse() {
      if (!cur || backAt || cur.hinted || hintsLeft <= 0) return false;
      cur.hinted = true; hintsLeft--;
      placeNext();
      paintSlots();
      hint.enable(false);
      if (filled() === cur.trial.len) cur.choose(word(), cur.slotsEl);
      return true;
    },
  }) : null;

  function say(text, ms = 1100) {
    if (!cur) return;
    cur.msgEl.textContent = text;
    cur.msgEl.classList.toggle('on', !!text);
    msgUntil = text ? api.clock.now() + ms : 0;
  }

  function shuffleTiles() {
    if (!cur) return;
    const row = cur.tilesEl;
    const tiles = [...row.querySelectorAll('.drift-tile')];
    let order = tiles.map((_, i) => i);
    for (let s = 0; s < 6; s++) {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (order.some((v, i) => v !== i)) break;
    }
    layoutTiles(order.map((i) => tiles[i]));
  }

  function layoutTiles(tiles) {
    const rows = cur.tilesEl.querySelectorAll('.drift-row');
    const top = Math.ceil(tiles.length / 2);
    tiles.forEach((t, k) => {
      t.style.setProperty('--dy', `${[0, 4, -2, 3, -3, 2, -1][k % 7]}px`);
      t.style.setProperty('--bob', `${(k * 0.37) % 1.4}s`);
      rows[k < top ? 0 : 1].appendChild(t);
    });
  }

  const handle = runTrials(stage, spec, api, {
    deadlineMs: spec.deadlineMs,
    prompt: () => 'Make a word', // 5.2: every game has a prompt
    deadlineFor: (tr) => tr.deadlineMs,
    accept: accepts,
    renderStimulus(trial, el) {
      el.innerHTML = `<div class="drift-card">
        <div class="drift-slots" style="--n:${trial.len}">${Array.from({ length: trial.len }, (_, i) => `<button class="drift-slot" data-s="${i}" type="button"></button>`).join('')}</div>
        <div class="drift-msg" role="status" aria-live="polite"></div></div>`;
      const slotsEl = el.querySelector('.drift-slots');
      slotsEl.onclick = (e) => { const b = e.target.closest('.drift-slot'); if (b) tapSlot(+b.dataset.s); };
      cur = { trial, slots: Array(trial.len).fill(-1), slotsEl, msgEl: el.querySelector('.drift-msg'), tilesEl: null, choose: null, fixed: 0, hinted: false };
    },
    renderPad(trial, el, choose) {
      el.classList.add('drift-pad');
      if (!rm) el.classList.add('drift-bob');
      el.innerHTML = `<div class="drift-water"><div class="drift-row"></div><div class="drift-row"></div></div>
        <div class="drift-tools"><button class="drift-clear" type="button">Clear</button><button class="drift-shuffle" type="button" aria-label="Shuffle the letters">${ICONS.shuffle || '⟲'}<span>Shuffle</span></button></div>`;
      cur.tilesEl = el.querySelector('.drift-water');
      cur.choose = choose;
      layoutTiles(trial.letters.map((c, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'drift-tile';
        b.dataset.i = i;
        b.dataset.k = c;
        b.setAttribute('aria-label', c.toUpperCase());
        b.innerHTML = `<span>${esc(c)}</span>`;
        return b;
      }));
      cur.tilesEl.onclick = (e) => { const b = e.target.closest('.drift-tile'); if (b) tapTile(+b.dataset.i); };
      el.querySelector('.drift-shuffle').onclick = shuffleTiles;
      // take every placed letter back (a placed letter alone goes back with a tap on its slot)
      el.querySelector('.drift-clear').onclick = () => { if (!cur || backAt) return; cur.slots = cur.slots.map((x, k) => (k < cur.fixed ? x : -1)); paintSlots(); };
      // below level 4 the first letter is already in place (DESIGN-v5 §5.2)
      if (spec.placed) placeNext();
      paintSlots();
      if (hint) hint.enable(hintsLeft > 0);
    },
    softMiss(trial, value) {
      say('Not a word: try another order');
      cur.slotsEl.classList.remove('drift-no'); void cur.slotsEl.offsetWidth; cur.slotsEl.classList.add('drift-no');
      backAt = api.clock.now() + 380;
      return true;
    },
    onMiss(trial) {
      // timeout: show the word in the slots
      cur.slots = Array(trial.len).fill(-1);
      const used = new Set();
      [...trial.answer].forEach((c, k) => {
        const i = trial.letters.findIndex((x, j) => x === c && !used.has(j));
        used.add(i);
        cur.slots[k] = i;
      });
      paintSlots();
      cur.slotsEl.classList.add('is-answer');
      say(`The word: ${trial.answer.toUpperCase()}`, 900);
    },
    answerEl(trial) {
      // the next tile to tap to spell the answer (or a wrong slot to send back)
      if (!cur || !cur.tilesEl) return null;
      const w = word();
      if (!trial.answer.startsWith(w)) return cur.slotsEl.querySelectorAll('.drift-slot')[w.length - 1];
      if (w.length === trial.len) return cur.slotsEl;
      const c = trial.answer[w.length];
      return [...cur.tilesEl.querySelectorAll('.drift-tile')].find((b) => b.dataset.k === c && !b.disabled) || null;
    },
  });

  api.onFrame(() => {
    const now = api.clock.now();
    if (backAt && now >= backAt) {
      backAt = 0;
      if (cur) { cur.slots.fill(-1); paintSlots(); cur.slotsEl.classList.remove('drift-no'); }
    }
    if (msgUntil && now >= msgUntil && cur) { msgUntil = 0; cur.msgEl.classList.remove('on'); }
  });

  handle.debug.tiles = () => (cur && cur.tilesEl ? [...cur.tilesEl.querySelectorAll('.drift-tile')] : []);
  handle.debug.word = () => (cur ? word() : '');
  handle.debug.tapTile = tapTile;
  return handle;
}

// the slots on top fill with the picked letters; the tiles they came from leave the tray
const driftArt = (letters, picked, f) => svg(timer(f ? 0.6 : 0.85)
  + letters.map((_, i) => { const x = 44 + i * 40, c = picked[i] == null ? null : letters[picked[i]];
    return c ? tileBox(x, 30, 32, 34) + txt(x + 16, 47, c, 17, C.tileInk) : cellBox(x, 30, 32, 34, 8); }).join('')
  + box(14, 74, 212, 58, C.cell, 10, C.grid, 1)
  + letters.map((c, i) => { const x = 27 + i * 49, y = 84 + (i % 2 ? 2 : -2) * (f ? -1 : 1);
    return picked.includes(i) ? '' : tileBox(x, y, 38, 38) + txt(x + 19, y + 19, c, 18, C.tileInk); }).join('')
  + (f && picked.length && picked.length < letters.length ? tap(46 + [...letters.keys()].find((i) => !picked.includes(i)) * 49, 105) : ''));

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'drift', dayKey);

export default {
  id: ID,
  name: 'Letter Drift',
  skill: 'words',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Letters drift in the tray.', art: (f) => driftArt(['T', 'A', 'C', 'O'], [], f) },
      { text: 'Tap them in order to make a real word.', art: (f) => driftArt(['C', 'A', 'T', 'S'], f ? [0, 1] : [0], f) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice: () => practiceOf(build(1)),
  build,
  mount,
  buildDaily,
};
