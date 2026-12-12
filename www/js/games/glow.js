// Glow Grid (DESIGN-v2 §4.1): memory. Some tiles light up; when they go dark, tap every tile that
// was lit. Optional twists: the grid turns 90° before recall (t ≥ 0.55) and two decoy tiles
// flicker as hollow outlines (t ≥ 0.75). build() is pure; mount() reads time only from api.clock.
import { baseSpec, clamp, curve, trend, timeScale, firstLevelWith, starsFor, easeSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';

const ID = 'glow';
const TURN_T = 0.55, FLICKER_T = 0.75;
const GRID_STEPS = [[0.20, 4], [0.40, 5], [0.65, 6]];
const CROSS = '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Timings (ms)
const READY_MS = 400, FLICKER_MS = 250, TURN_MS = 500, TURN_RM_MS = 600, GOOD_MS = 350, MISS_MS = 700;

export const gridFor = (t) => (t < 0.20 ? 3 : t < 0.40 ? 4 : t < 0.65 ? 5 : 6);
// Typical lit cells per round; a 3 × 3 grid allows 4 (of 9) so levels 1..9 can still grow.
export const maxCells = (g) => (g === 3 ? 4 : Math.floor(0.4 * g * g));
// Lit cells per round for a level (3.1.0). The level's total S = round(rounds · (2.4 + 9·d)) grows
// with d, so the pattern load rises every couple of levels instead of stalling at the grid cap.
// (3.3.0: slope 9, was 8 with 2.6, so it keeps rising late where the faster curve flattens.)
// Rounds keep the familiar shape (one easier opener, one harder closer); the cells S adds beyond
// that shape go to the later rounds first. No round lights more than maxCells(g) + 1.
export function roundCounts(d, g, rounds) {
  const cap = maxCells(g);
  const S = Math.round(rounds * (2.4 + 9 * d));
  const k = clamp(Math.floor(S / rounds), 3, cap);
  const c = Array.from({ length: rounds }, (_, i) => (i === 0 ? k - 1 : i === rounds - 1 ? k + 1 : k)).map((x) => Math.max(2, x));
  let extra = S - c.reduce((a, b) => a + b, 0);
  for (let pass = 0; extra > 0 && pass < 4; pass++) {
    for (let i = rounds - 2; extra > 0 && i >= 0; i--) if (c[i] < cap + 1) { c[i]++; extra--; }
  }
  return c.sort((a, b) => a - b);
}

// Index of cell i after rotating a g×g board 90° (dir 1 = clockwise, -1 = counter-clockwise).
export function rotateIndex(i, g, dir) {
  const r = Math.floor(i / g), c = i % g;
  return dir > 0 ? c * g + (g - 1 - r) : (g - 1 - c) * g + r;
}

function newsFor(level) {
  const lines = [];
  for (const [th, g] of GRID_STEPS) if (level === firstLevelWith(th)) lines.push(`Bigger grid: ${g} × ${g}.`);
  if (level === firstLevelWith(TURN_T)) lines.push('Turn: the grid rotates a quarter turn before you answer.');
  if (level === firstLevelWith(FLICKER_T)) lines.push('Flicker: two decoy tiles outline briefly. They are not part of the pattern.');
  return lines.length ? lines.join(' ') : null;
}

export function build(level) {
  const rand = mulberry32(hashString(ID + '-' + level));
  const spec = baseSpec(ID, level);
  const d = curve(level), t = trend(level), ts = timeScale(level);
  const g = gridFor(t);
  const counts = roundCounts(d, g, spec.boss ? 7 : 5);
  const k = counts[Math.floor(counts.length / 2)];
  const turn = t >= TURN_T, flicker = t >= FLICKER_T;
  const all = Array.from({ length: g * g }, (_, i) => i);
  const rounds = counts.map((n) => {
    const order = shuffle(all.slice(), rand);
    const cells = order.slice(0, n).sort((a, b) => a - b);
    const round = {
      cells,
      showMs: Math.round(500 + n * (220 - 100 * d)),
      recallMs: Math.round((2 + 1.2 * n) * ts * 1000),
      turn: turn ? (rand() < 0.5 ? 1 : -1) : 0,
      flicker: [],
    };
    if (flicker) round.flicker = order.slice(n, n + 2).sort((a, b) => a - b);
    return round;
  });
  return { ...spec, news: newsFor(level), g, k, turn, flicker, rounds };
}

export default {
  id: ID,
  name: 'Glow Grid',
  skill: 'memory',
  icon: ICONS.glow,
  rules: ['Some tiles light up. Remember them.', 'When they go dark, tap every tile that was lit.', 'Three slips and the level ends.'],
  goal: '3 stars: a flawless run, no slips',
  build,
  ease: (spec) => easeSpec(spec),
  mount,
};

function mount(stage, spec, api) {
  const { g, rounds } = spec;
  const total = rounds.length;
  const root = document.createElement('div');
  root.className = 'glow-root';
  root.innerHTML = `<div class="glow-board"><div class="glow-grid" style="--g:${g}"></div><div class="glow-badge" hidden>${ICONS.turn}</div></div>`;
  stage.appendChild(root);
  const board = root.querySelector('.glow-board');
  const grid = root.querySelector('.glow-grid');
  const badge = root.querySelector('.glow-badge');
  grid.innerHTML = Array.from({ length: g * g }, (_, i) => `<button class="cell glow-cell" data-i="${i}" aria-label="Tile ${i + 1}"></button>`).join('');
  const cells = [...grid.children];

  let phase = 'wait'; // wait | ready | show | flicker | turn | recall | feedback | done
  let index = 0, lives = 3, score = 0, perfect = 0, slips = 0;
  let phaseStart = 0, phaseLen = 0;
  let pattern = [];         // current round's cells, in current on-screen index terms
  let found = new Set();
  let roundClean = true;
  let destroyed = false;
  const tileScore = Math.round(10 * (1 + spec.d));
  // Coach mode (DESIGN-v3 §7.3): round 1 recall is untimed at level 1 of the guided first workout
  const coach = !!api.coach && spec.level === 1;
  let coachTip = coach;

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
    for (const c of cells) { c.className = 'cell glow-cell'; c.innerHTML = ''; }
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
    found = new Set();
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
    for (const i of r.cells) cells[i].classList.add('glow-lit');
    enter('show', r.showMs);
  }

  function afterShow() {
    clearCells();
    const r = rounds[index];
    if (r.flicker.length) {
      for (const i of r.flicker) cells[i].classList.add('glow-flick');
      return enter('flicker', FLICKER_MS);
    }
    afterFlicker();
  }

  function afterFlicker() {
    clearCells();
    const r = rounds[index];
    if (r.turn) {
      if (api.reducedMotion) {
        applyTurn();
        badge.hidden = false;
        badge.classList.toggle('glow-ccw', r.turn < 0);
        return enter('turn', TURN_RM_MS);
      }
      return enter('turn', TURN_MS);
    }
    startRecall();
  }

  // Rotate the data model so it matches the board after a quarter turn. The DOM tiles keep their
  // on-screen data-i; dark tiles are identical, so swapping indices is visually seamless.
  function applyTurn() {
    const dir = rounds[index].turn;
    pattern = pattern.map((i) => rotateIndex(i, g, dir));
    grid.style.transform = '';
  }

  function startRecall() {
    badge.hidden = true;
    api.setPrompt('Tap the lit tiles');
    enter('recall', rounds[index].recallMs);
  }

  function endRound(clean, missed) {
    if (missed) {
      for (const i of pattern) if (!found.has(i)) cells[i].classList.add('glow-missed');
      enter('feedback', MISS_MS);
    } else {
      if (clean) { perfect++; score += 20; setScore(score); root.classList.add('glow-perfect'); }
      enter('feedback', GOOD_MS);
    }
  }

  function loseLife() {
    lives--;
    slips++;
    roundClean = false;
    api.setLives(lives);
  }

  function tap(i) {
    if (phase !== 'recall' || destroyed) return;
    const el = cells[i];
    if (found.has(i) || el.classList.contains('glow-bad')) return;
    if (pattern.includes(i)) {
      found.add(i);
      if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
      el.classList.add('glow-good');
      el.innerHTML = ICONS.check;
      score += tileScore;
      setScore(score);
      api.feedback('good', found.size);
      if (found.size === pattern.length) endRound(roundClean, false);
    } else {
      el.classList.add('glow-bad');
      el.innerHTML = CROSS;
      api.feedback('bad');
      loseLife();
      if (lives <= 0) endRound(false, true);
    }
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.glow-cell');
    if (b) tap(+b.dataset.i);
  });

  function finish() {
    phase = 'done';
    root.dataset.phase = 'done';
    api.setTimer(0, 0);
    const passed = lives > 0;
    const q = 0.5 * Math.max(0, lives) / 3 + 0.5 * perfect / total;
    const stars = starsFor(passed, q);
    let tip = null;
    if (stars < 3) {
      tip = passed ? '3 stars needs a flawless run: every round perfect, no slips.'
        : 'Picture the lit tiles as one shape, then tap that shape.';
    }
    api.finish({
      passed, q, score, progress: passed ? 1 : index / total,
      near: passed ? null : `${total - index} ${total - index === 1 ? 'round' : 'rounds'} to go`,
      stats: [['Perfect rounds', `${perfect}/${total}`], ['Slips', String(slips)]],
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
      if (coach && index === 0) { api.setTimer(1, phaseLen / 1000); return; }
      const left = phaseLen - el;
      api.setTimer(Math.max(0, left / phaseLen), Math.max(0, left / 1000));
      if (left <= 0) { loseLife(); endRound(false, true); }
      return;
    }
    if (phase === 'turn' && !api.reducedMotion) {
      const p = Math.min(1, el / phaseLen);
      const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      grid.style.transform = `rotate(${rounds[index].turn * 90 * e}deg)`;
    }
    if (el < phaseLen) return;
    switch (phase) {
      case 'ready': return startShow();
      case 'show': return afterShow();
      case 'flicker': return afterFlicker();
      case 'turn':
        if (!api.reducedMotion) applyTurn();
        return startRecall();
      case 'feedback':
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
    debug: {
      phase: () => phase,
      pattern: () => pattern.filter((i) => !found.has(i)),
      round: () => index,
      lives: () => lives,
    },
  };
}
