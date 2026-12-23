// Glow Grid (DESIGN-v2 §4.1; DESIGN-v4 §6.4): memory. Some tiles light up; when they go dark, tap
// every tile that was lit. 4.0: starts on a 4 × 4 board with a short flash, then a quarter turn or a
// mirror before recall (5.2: no decoys; DESIGN-v5.2 §1), a second kind of light (rings, not to be tapped) and a
// split flash. build() is pure; mount() reads time only from api.clock.
import { dailyOf } from '../daily.js';
import { pressable } from './press.js';
import { baseSpec, clamp, curve, trend, timeScale, starsFor } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { svg, box, cellBox, litBox, disc, check, tap as tapRing, goalArt, C } from './art.js';

const ID = 'glow';
export const OFFSET = 14; // d = curve(eff + 14)
export const E = { grid5: 8, grid6: 25, lit1: 25, lit2: 80, turn: 23, mirror: 60, kinds: 40, split: 100, both: 130 };
// the review's "missed" glyph: a bold ! (DESIGN-v5.2 §1.4)
const BANG = '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><rect x="9.6" y="2.5" width="4.8" height="12.5" rx="2.4"/><circle cx="12" cy="19.6" r="2.6"/></svg>';
const CROSS = '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Timings (ms)
const READY_MS = 400, TURN_MS = 500, TURN_RM_MS = 600, SPLIT_GAP = 150;
export const REVIEW_OK_MS = 700, REVIEW_MS = 2000, REVIEW_TAP_MS = 500;

export const gridFor = (e) => (e < E.grid5 ? 4 : e < E.grid6 ? 5 : 6);
export const capFor = (g) => Math.floor(0.45 * g * g);
// 5.2 (DESIGN-v5.2 §1.5): the difficulty decoys carried moves to more lit tiles and a shorter flash
export const extraLit = (e) => (e >= E.lit2 ? 2 : e >= E.lit1 ? 1 : 0);
export const meanLit = (d, e) => 2.2 + 9.5 * d + e / 100 + extraLit(e);
export const flashCut = (e) => (e >= 80 ? 0.80 : e >= 25 ? 0.86 : e >= 9 ? 0.92 : 1);
export const ringsFor = (d, e) => (e >= E.kinds ? 2 + Math.floor(3 * d) : 0);
export const showMsFor = (n, d, e = 0) => +((350 + n * (170 - 80 * d)) * flashCut(e)).toFixed(1); // to 0.1 ms, so the late curve still shows
export const recallMsFor = (n, ts) => Math.round((2 + n) * ts * 1000);
// Lit tiles per round: from mean − 1 to mean + 1, rising, capped by the grid.
export function roundCounts(d, e, g, rounds) {
  const m = meanLit(d, e), cap = capFor(g);
  return Array.from({ length: rounds }, (_, i) => clamp(Math.round(m - 1 + (2 * i) / (rounds - 1)), 2, cap));
}

// Index of cell i after rotating a g×g board 90° (dir 1 = clockwise, -1 = counter-clockwise).
export function rotateIndex(i, g, dir) {
  const r = Math.floor(i / g), c = i % g;
  return dir > 0 ? c * g + (g - 1 - r) : (g - 1 - c) * g + r;
}
// Index of cell i after a left-right mirror (its own inverse).
export function mirrorIndex(i, g) {
  const r = Math.floor(i / g), c = i % g;
  return r * g + (g - 1 - c);
}
// Where a cell ends up after a round's move: mirror first, then turn (matches the CSS transform).
export function moveIndex(i, g, round) {
  let j = round.mirror ? mirrorIndex(i, g) : i;
  if (round.turn) j = rotateIndex(j, g, round.turn);
  return j;
}

export const FEATS = {
  grid5: 'Bigger grid: 5 × 5.',
  grid6: 'Bigger grid: 6 × 6.',
  turn: 'Turn: the grid rotates a quarter turn before you answer.',
  mirror: 'Mirror: the grid flips left to right before you answer.',
  kinds: 'Two lights: only the filled tiles count. Rings with a dot do not.',
  split: 'Split flash: the pattern comes in two halves. Tap them all.',
  both: 'Turn and mirror in the same round.',
};

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const base = baseSpec(ID, level, shift);
  const e = base.eff, b = e + OFFSET;
  const spec = { ...base, d: curve(b), t: trend(b), ts: timeScale(b) };
  const { d, ts } = spec;
  // below level 1 (DESIGN-v5 §5.2): fewer tiles, a longer look, 4 rounds from 4, a 3 × 3 grid from 5
  const bl = base.below || 0;
  const g = bl >= 5 ? 3 : gridFor(e);
  const full = roundCounts(d, e, gridFor(e), bl >= 4 ? 4 : spec.boss ? 7 : 5);
  const counts = bl ? full.map((n) => clamp(n - Math.ceil(bl / 2), 3, capFor(g))) : full;
  const showOf = (i) => (bl ? Math.round(showMsFor(full[i], d) * (1 + 0.2 * bl)) : showMsFor(counts[i], d, e));
  // the middle round's lit count; not `k`, which is the shell's clock scale (DESIGN-v5.2 §1.1, B1)
  const lit = counts[Math.floor(counts.length / 2)];
  const nRings = ringsFor(d, e);
  const turn = e >= E.turn, mirror = e >= E.mirror, both = e >= E.both, split = e >= E.split;
  const all = Array.from({ length: g * g }, (_, i) => i);
  const rounds = counts.map((n, ri) => {
    const order = shuffle(all.slice(), rand);
    const cells = order.slice(0, n).sort((a, b) => a - b);
    const rest = order.slice(n);
    const rings = rest.slice(0, Math.min(nRings, rest.length)).sort((a, b) => a - b);
    const round = { cells, rings, showMs: showOf(ri), recallMs: recallMsFor(n, ts), turn: 0, mirror: false, halves: null };
    if (turn) {
      const kind = both ? ['turn', 'mirror', 'both'][Math.floor(rand() * 3)] : mirror ? (rand() < 0.5 ? 'turn' : 'mirror') : 'turn';
      const dir = rand() < 0.5 ? 1 : -1;
      if (kind !== 'mirror') round.turn = dir;
      if (kind !== 'turn') round.mirror = true;
    }
    if (split) {
      const sh = shuffle(cells.slice(), rand), h = Math.ceil(n / 2);
      round.halves = [sh.slice(0, h).sort((a, b) => a - b), sh.slice(h).sort((a, b) => a - b)];
    }
    return round;
  });
  const feats = [g >= 5 && 'grid5', g >= 6 && 'grid6', turn && 'turn', mirror && 'mirror',
    nRings > 0 && 'kinds', split && 'split', both && 'both'].filter(Boolean);
  return { ...spec, feats, g, lit, turn, mirror, both, split, ringCount: nRings, rounds };
}

// Practice (DESIGN-v4 §4.4): a 4 × 4 board, three tiles, two rounds, no clock, no twists.
export function practice() {
  const spec = build(1);
  const rand = mulberry32(hashString('glow-practice'));
  const rounds = [3, 3].map(() => ({ cells: shuffle([...Array(16).keys()], rand).slice(0, 3).sort((a, b) => a - b), rings: [], showMs: 1400, recallMs: 8000, turn: 0, mirror: false, halves: null }));
  return { ...spec, level: 1, boss: false, practice: true, untimed: true, feats: [], g: 4, lit: 3, turn: false, mirror: false, split: false, rounds };
}

// how-to scenes
const ART_LIT = [1, 6, 11, 12];
function gridArt(lit, opts = {}) {
  let h = '';
  for (let i = 0; i < 16; i++) {
    const x = 64 + (i % 4) * 28, y = 14 + Math.floor(i / 4) * 28;
    const on = lit.includes(i), ring = (opts.rings || []).includes(i), good = (opts.good || []).includes(i);
    if (on) h += litBox(x, y, 24);
    else if (good) h += box(x, y, 24, 24, C.cell, 6, C.right, 2) + `<g transform="translate(${x + 12} ${y + 12}) scale(.6)">${check(0, 0)}</g>`;
    else h += ring ? box(x, y, 24, 24, C.cell, 6, C.ink, 2.5) + disc(x + 12, y + 12, 3, C.ink) : cellBox(x, y, 24);
  }
  const tg = opts.tap != null ? tapRing(64 + (opts.tap % 4) * 28 + 12, 14 + Math.floor(opts.tap / 4) * 28 + 12) : '';
  return svg(h + tg);
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'glow', dayKey);

export default {
  id: ID,
  name: 'Glow Grid',
  skill: 'memory',
  icon: ICONS.glow,
  help: {
    steps: [
      { text: 'Some tiles light up. Remember them.', art: (f) => gridArt(f ? ART_LIT : []) },
      { text: 'When they go dark, tap every tile that was lit.', art: (f) => gridArt([], { good: f ? [1, 6] : [1], tap: f ? 11 : 6 }) },
      { text: '3 stars: every round right, no mistakes.', art: goalArt('Every round right') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  mount,
  buildDaily,
};

function mount(stage, spec, api) {
  const { g, rounds } = spec;
  const total = rounds.length;
  const root = document.createElement('div');
  root.className = 'glow-root';
  root.innerHTML = `<div class="glow-board"><div class="glow-grid" style="--g:${g}"></div><div class="glow-badge" hidden></div></div>`;
  stage.appendChild(root);
  const board = root.querySelector('.glow-board');
  const grid = root.querySelector('.glow-grid');
  const badge = root.querySelector('.glow-badge');
  grid.innerHTML = Array.from({ length: g * g }, (_, i) => `<button class="cell glow-cell" data-i="${i}" aria-label="Tile ${i + 1}"></button>`).join('');
  const cells = [...grid.children];

  let phase = 'wait'; // wait | ready | show | gap | turn | recall | review | done
  let index = 0, lives = spec.lives || 3, score = 0, perfect = 0, mistakes = 0;
  const lives0 = spec.lives || 3; // 3, plus the safety ladder's extra hearts (DESIGN-v5 §5.3)
  let phaseStart = 0, phaseLen = 0;
  let pattern = [];         // current round's cells, in current on-screen index terms
  let found = new Set();
  let wrong = new Set();     // tiles tapped this round that were not lit
  let roundClean = true;
  let reviewTap = false;    // a tap may end the review early (not on the last heart)
  let reviewPrompt = '';
  const reviews = [];       // debug: { prompt, ms } of each review, on the game clock
  let destroyed = false;
  const tileScore = Math.round(10 * (1 + spec.d));
  // Coach mode (DESIGN-v3 §7.3): round 1 recall is untimed at level 1 of the guided first workout
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  let rings = [];           // ring tiles of the current round (a tap on one is a mistake)
  let half = 0;

  function layout() {
    const r = stage.getBoundingClientRect();
    // 8 px of air above and below the grid (phone landscape, DESIGN-v3 §2.4); width is unchanged
    const side = Math.max(0, Math.floor(Math.min(r.width, r.height - 16, 480)));
    board.style.width = board.style.height = side + 'px';
  }
  layout();
  window.addEventListener('resize', layout);

  const setScore = (n) => (api.setScore ? api.setScore(n) : api.addScore && api.addScore(n));

  function clearCells() {
    for (const c of cells) { c.className = 'cell glow-cell'; c.innerHTML = ''; c.setAttribute('aria-label', `Tile ${+c.dataset.i + 1}`); }
  }

  function enter(p, len) {
    phase = p;
    phaseStart = api.clock.now();
    phaseLen = len;
    root.dataset.phase = p;
  }

  function startRound() {
    const r = rounds[index];
    pattern = r.cells.slice();
    rings = r.rings.slice();
    half = 0;
    found = new Set();
    wrong = new Set();
    roundClean = true;
    clearCells();
    grid.style.transform = '';
    api.setProgress(index + 1, total);
    api.setPrompt('Watch');
    api.setTimer(1, r.recallMs / 1000);
    enter('ready', READY_MS);
  }

  function startShow() {
    const r = rounds[index];
    const lit = r.halves ? r.halves[half] : r.cells;
    for (const i of lit) cells[i].classList.add('glow-lit');
    for (const i of r.rings) cells[i].classList.add('glow-ring');
    enter('show', r.halves ? Math.round(0.6 * r.showMs) : r.showMs);
  }

  function afterShow() {
    clearCells();
    const r = rounds[index];
    if (r.halves && half === 0) { half = 1; return enter('gap', SPLIT_GAP); }
    afterDark();
  }

  // 5.2: nothing lights between the end of the show and recall (no decoys, DESIGN-v5.2 §1.2)
  function afterDark() {
    const r = rounds[index];
    if (r.turn || r.mirror) {
      if (api.reducedMotion) {
        applyTurn();
        badge.hidden = false;
        badge.innerHTML = r.turn ? ICONS.turn : ICONS.swap;
        badge.classList.toggle('glow-ccw', r.turn < 0);
        badge.classList.toggle('glow-both', !!(r.turn && r.mirror));
        return enter('turn', TURN_RM_MS);
      }
      if (r.mirror) { badge.hidden = false; badge.innerHTML = ICONS.swap; badge.classList.add('glow-mirror-badge'); }
      return enter('turn', r.turn && r.mirror ? TURN_MS * 1.4 : TURN_MS);
    }
    startRecall();
  }

  // Move the data model so it matches the board after the turn / mirror. The DOM tiles keep their
  // on-screen data-i; dark tiles are identical, so swapping indices is visually seamless.
  function applyTurn() {
    const r = rounds[index];
    pattern = pattern.map((i) => moveIndex(i, g, r));
    rings = rings.map((i) => moveIndex(i, g, r));
    grid.style.transform = '';
  }

  function startRecall() {
    badge.hidden = true;
    badge.classList.remove('glow-mirror-badge');
    api.setPrompt('Tap the lit tiles');
    enter('recall', rounds[index].recallMs);
  }

  // The review (DESIGN-v5.2 §1.4): every round ends with it. Right = lit and tapped (green ✓),
  // missed = lit, not tapped (dashed outline, !), wrong = tapped, not lit (red ✕). Never amber.
  function endRound(timeUp = false) {
    const right = found.size, missed = pattern.filter((i) => !found.has(i));
    for (const i of found) { cells[i].className = 'cell glow-cell glow-good'; cells[i].innerHTML = ICONS.check; cells[i].setAttribute('aria-label', `Tile ${i + 1}, right`); }
    for (const i of missed) { cells[i].className = 'cell glow-cell glow-missed'; cells[i].innerHTML = BANG; cells[i].setAttribute('aria-label', `Tile ${i + 1}, missed`); }
    for (const i of wrong) cells[i].setAttribute('aria-label', `Tile ${i + 1}, wrong`);
    const clean = !missed.length && !wrong.size;
    let shown, spoken, html;
    if (clean) {
      shown = spoken = html = `All ${right} right!`;
    } else {
      const parts = [[right, '✓', 'right'], [missed.length, '!', 'missed'], [wrong.size, '✕', 'wrong']].filter(([n]) => n > 0);
      const words = [...(timeUp ? ['Time is up'] : []), ...parts.map(([n, g, w]) => `${g} ${n} ${w}`)];
      shown = words.join(' · ');
      // a long line breaks between the parts, never inside one ("! 4 missed" stays together)
      html = words.map((w, i) => `<span class="glow-part">${w}${i < words.length - 1 ? ' ·' : ''}</span>`).join(' ');
      spoken = [...(timeUp ? ['Time is up'] : []), ...parts.map(([n, , w]) => `${n} ${w}`)].join(', ');
    }
    if (clean && roundClean) { perfect++; score += 20; setScore(score); root.classList.add('glow-perfect'); }
    api.setPrompt(html);
    reviewPrompt = shown;
    if (api.say) api.say(spoken + (spoken.endsWith('!') ? '' : '.'));
    api.setTimer(0, 0); // review time is never on the clock
    reviewTap = !clean && lives > 0;
    enter('review', clean ? REVIEW_OK_MS : REVIEW_MS);
  }

  function loseLife() {
    if (!spec.practice) lives--;
    mistakes++;
    roundClean = false;
    api.setLives(lives);
  }

  function tap(i) {
    if (destroyed) return;
    // a tap on the board after the first 500 ms ends a review early; it never counts as an answer
    if (phase === 'review') { if (reviewTap && api.clock.now() - phaseStart >= REVIEW_TAP_MS) phaseLen = 0; return; }
    if (phase !== 'recall') return;
    const el = cells[i];
    if (found.has(i) || el.classList.contains('glow-bad')) return;
    if (pattern.includes(i)) {
      found.add(i);
      if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
      el.classList.add('glow-good');
      el.innerHTML = ICONS.check;
      score += tileScore;
      setScore(score);
      api.feedback('good', found.size, el);
      if (found.size === pattern.length) endRound();
    } else {
      el.classList.add('glow-bad');
      el.innerHTML = CROSS;
      wrong.add(i);
      api.feedback('bad', 0, el);
      loseLife();
      if (lives <= 0) endRound();
    }
  }

  // Show again (DESIGN-v5 §5.5): once per level during recall, the round starts over; no heart lost
  if (api.hint && !spec.practice) api.hint({ label: 'Show again', icon: 'eye', onUse() { if (phase !== 'recall' || destroyed) return false; startRound(); return true; } });
  pressable(grid);
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.glow-cell');
    if (b) tap(+b.dataset.i);
  });

  function finish() {
    phase = 'done';
    root.dataset.phase = 'done';
    api.setTimer(0, 0);
    const passed = lives > 0;
    const q = 0.5 * Math.max(0, 3 - (lives0 - lives)) / 3 + 0.5 * perfect / total;
    const stars = starsFor(passed, q);
    let tip = null;
    if (stars < 3) {
      tip = passed ? 'For 3 stars, get every round right with no mistakes.'
        : 'Picture the lit tiles as one shape, then tap that shape.';
    }
    api.finish({
      passed, q, score, progress: passed ? 1 : index / total, count: { done: passed ? total : index, of: total, unit: 'rounds' },
      near: passed ? null : `${total - index} ${total - index === 1 ? 'round' : 'rounds'} to go`,
      stats: [['Perfect rounds', `${perfect}/${total}`], ['Mistakes', String(mistakes)]],
      tip,
    });
  }

  api.setLives(lives);
  setScore(0);
  api.setProgress(1, total);
  api.setPrompt('Watch');
  api.setTimer(1, rounds[0].recallMs / 1000);
  if (coach && api.coachHint) api.coachHint('Watch the tiles … now tap the ones that lit up');

  api.onFrame(() => {
    if (destroyed || phase === 'done') return;
    const now = api.clock.now();
    if (phase === 'wait') return startRound();
    const el = now - phaseStart;
    if (phase === 'recall') {
      if ((coach && index === 0) || spec.untimed) { api.setTimer(1, phaseLen / 1000); return; }
      const left = phaseLen - el;
      api.setTimer(Math.max(0, left / phaseLen), Math.max(0, left / 1000));
      if (left <= 0) { loseLife(); endRound(true); }
      return;
    }
    if (phase === 'turn' && !api.reducedMotion) {
      const p = Math.min(1, el / phaseLen);
      const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      const r = rounds[index];
      grid.style.transform = `rotate(${r.turn * 90 * e}deg)${r.mirror ? ` scaleX(${(1 - 2 * e).toFixed(4)})` : ''}`;
    }
    if (el < phaseLen) return;
    switch (phase) {
      case 'ready': return startShow();
      case 'show': return afterShow();
      case 'gap': return startShow();
      case 'turn':
        if (!api.reducedMotion) applyTurn();
        return startRecall();
      case 'review':
        reviews.push({ prompt: reviewPrompt, ms: el });
        root.classList.remove('glow-perfect');
        if (lives <= 0) return finish();
        index++;
        if (index >= total) { index = total; return finish(); }
        return startRound();
    }
  });

  return {
    root,
    destroy() { destroyed = true; window.removeEventListener('resize', layout); root.remove(); },
    // "i" during the show: the round's show starts again on resume, no life lost (DESIGN-v4 §4.1)
    replay() { if (['ready', 'show', 'gap', 'turn'].includes(phase)) startRound(); },
    debug: {
      phase: () => phase,
      pattern: () => pattern.filter((i) => !found.has(i)),
      rings: () => rings.slice(),
      cellEl: (i) => cells[i],
      lit: () => pattern.slice(),
      found: () => [...found],
      wrong: () => [...wrong],
      reviews: () => reviews.slice(),
      holdReview: () => { if (phase === 'review') phaseLen = Infinity; }, // tests: keep the review on screen
      round: () => index,
      lives: () => lives,
    },
  };
}
