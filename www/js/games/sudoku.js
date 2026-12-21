// Mini Sudoku (DESIGN-v5 §6.1): logic, long game. Fill a 4×4 (later 6×6) grid so every row,
// column and box holds each number once; some late levels add both long diagonals. A wrong number
// is never placed: it costs a heart and the square shows a cross. build() is pure and memoised;
// mount() reads time only from api.clock.
import { dailyOf } from '../daily.js';
import { pressable } from './press.js';
import { baseSpec, clamp, starsFor, E_MAX } from '../progress.js';
import { mulberry32, hashString } from '../rng.js';
import { ICONS } from '../icons.js';
import { svg, box, txt, tap, cross, goalArt } from './art.js';
import { BOX, carve, unitsOf, techniques } from './sudoku-gen.js';
export { solveCount, techniques } from './sudoku-gen.js';

const ID = 'sudoku';
const BAD_MS = 600;

export const FEATS = {
  six: 'A bigger grid: 6 × 6, with boxes 3 wide and 2 high.',
  notes: 'Notes: switch them on to pencil in small numbers.',
  diag: 'Diagonals: both long diagonals hold each number once too.',
};

// a value that moves from a to b across levels lo..hi (rounded), and stays at b after
const lerp = (e, lo, hi, a, b) => Math.round(a + (b - a) * clamp((e - lo) / (hi - lo), 0, 1));
// The level table of §6.1 for an effective level e. 5.1: level 1 is e 9 (progress.HEAD); e 1–8 is only
// reached after misses. The clock covers the whole level (both 4×4 puzzles).
export function bandOf(e) {
  if (e < 9) return { g: 4, puzzles: 2, givens: lerp(e, 1, 8, 8, 7), allow: { hidden: false, pairs: false }, minHidden: 0, clock: 100 };
  if (e < 21) return { g: 4, puzzles: 2, givens: lerp(e, 9, 20, 6, 5), allow: { hidden: true, pairs: false }, minHidden: 0, clock: lerp(e, 9, 20, 80, 70) };
  if (e < 50) return { g: 6, puzzles: 1, givens: lerp(e, 21, 49, 17, 14), allow: { hidden: true, pairs: false }, minHidden: 0, clock: lerp(e, 21, 49, 240, 200) };
  if (e < 100) return { g: 6, puzzles: 1, givens: lerp(e, 50, 99, 14, 12), allow: { hidden: true, pairs: false }, minHidden: 4, clock: lerp(e, 50, 99, 220, 180) };
  if (e < 150) return { g: 6, puzzles: 1, givens: lerp(e, 100, 149, 11, 10), allow: { hidden: true, pairs: true }, minHidden: 0, clock: lerp(e, 100, 149, 190, 160), diag: e % 10 === 5 };
  return { g: 6, puzzles: 1, givens: lerp(e, 150, E_MAX, 10, 9), allow: { hidden: true, pairs: true }, minHidden: 0, clock: lerp(e, 150, E_MAX, 160, 140), diag: e % 2 === 1 };
}
// A plain 6×6 from this generator cannot go below 9 givens and stay unique for these techniques,
// so a boss never asks for fewer than 9 there (diagonal grids can).
export const MIN_GIVENS = { 4: 4, 6: 9, diag: 8 };

const memo = new Map();
export function build(level, shift = 0, seed = null) {
  const key = `${level}|${shift}|${seed}`;
  if (memo.has(key)) return memo.get(key);
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const band = bandOf(spec.eff);
  const bl = spec.below || 0;
  const { g } = band;
  let givens = band.givens, puzzles = band.puzzles;
  // below level 1 (§6.1): givens 9 from b 1, 10 from b 3, 11 from b 5; one puzzle from b 2
  if (bl) { givens = bl >= 5 ? 11 : bl >= 3 ? 10 : 9; if (bl >= 2) puzzles = 1; }
  // bosses: one given fewer (5.1: also on 4×4, which keeps its two puzzles), never under the floor
  let clock = band.clock;
  if (!bl && spec.boss) {
    const floor = g === 4 ? MIN_GIVENS[4] : band.diag ? MIN_GIVENS.diag : MIN_GIVENS[6];
    if (givens - 1 >= floor) givens -= 1; else clock = Math.round(clock * 0.9); // at the floor: a 10% shorter clock
  }
  const list = [];
  for (let i = 0; i < puzzles; i++) list.push(carve(rand, g, givens, { diag: !!band.diag, allow: band.allow, minHidden: band.minHidden, tries: 400 }));
  const out = {
    ...spec,
    feats: [g === 6 && 'six', g === 6 && 'notes', band.diag && 'diag'].filter(Boolean),
    g, box: BOX[g], givens, allow: band.allow, minHidden: band.minHidden, diag: !!band.diag,
    puzzles: list,
    timeMs: clock * 1000,
  };
  if (memo.size > 400) memo.clear();
  memo.set(key, out);
  return out;
}

// Practice (§6.1): a 4×4 with two empty squares.
function practice() {
  const s = build(1);
  const p = s.puzzles[0];
  const empty = p.givens.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0).slice(0, 2);
  const givens = p.solution.map((v, i) => (empty.includes(i) ? 0 : v));
  return { ...s, level: 1, boss: false, practice: true, untimed: true, feats: [], puzzles: [{ ...p, givens }] };
}

// Today's 5 puzzles (DESIGN-v5 §3.1): today's Grid puzzle
export const buildDaily = (dayKey) => dailyOf(build, ID, dayKey);

// ---------------------------------------------------------------- how-to art
// a 4×4 board on the left, number keys on the right
const B = [1, 0, 0, 4, 0, 4, 1, 0, 4, 0, 0, 1, 0, 1, 4, 0];
const SOL = [1, 2, 3, 4, 3, 4, 1, 2, 4, 3, 2, 1, 2, 1, 4, 3];
function boardArt(f, step) {
  const u = 26, x0 = 22, y0 = 18;
  let s = box(x0 - 3, y0 - 3, 4 * u + 6, 4 * u + 6, 'rgba(255,255,255,.08)', 8);
  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4), c = i % 4, x = x0 + c * u, y = y0 + r * u;
    const hl = step === 2 && f && r === 1;
    s += box(x + 1, y + 1, u - 2, u - 2, hl ? 'rgba(95,227,171,.28)' : 'rgba(255,255,255,.12)', 4);
    let v = B[i];
    if (step === 1 && f && i === 1) v = SOL[1];
    if (step === 2 && r === 1) v = SOL[i];
    if (v) s += txt(x + u / 2, y + u / 2, v, 16, '#fff', B[i] ? 800 : 600);
  }
  s += `<path d="M${x0 + 2 * u} ${y0 - 3}V${y0 + 4 * u + 3}M${x0 - 3} ${y0 + 2 * u}H${x0 + 4 * u + 3}" stroke="#fff" stroke-width="3"/>`;
  for (let n = 1; n <= 4; n++) s += box(150, 10 + (n - 1) * 30, 64, 26, 'rgba(255,255,255,.16)', 6) + txt(182, 23 + (n - 1) * 30, n, 16);
  if (step === 1) s += f ? tap(182, 53) : tap(x0 + u * 1.5, y0 + u / 2);
  if (step === 2 && !f) s += cross(x0 + u * 1.5, y0 + u * 1.5);
  return svg(s);
}

export default {
  id: ID,
  name: 'Mini Sudoku',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Fill every empty square with a number.', art: (f) => boardArt(f, 1) },
      { text: 'Each row, column and box holds each number once.', art: (f) => boardArt(f, 2) },
      { text: '3 stars: no mistakes.', art: goalArt('No mistakes') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  buildDaily,
  mount,
};

// ---------------------------------------------------------------- play
function mount(stage, spec, api) {
  const { g, puzzles } = spec;
  const [bw, bh] = spec.box;
  const total = puzzles.length;
  const root = document.createElement('div');
  root.className = 'sdk-root';
  root.innerHTML = `<div class="sdk-board" style="--g:${g}"><div class="sdk-grid" role="grid"></div></div>
    <div class="sdk-side"><div class="sdk-keys" style="--g:${g}"></div>
    <div class="sdk-bar">${g === 6 ? '<button type="button" class="sdk-notes" aria-pressed="false"><span class="sdk-sw" aria-hidden="true"></span><span>Notes</span><span class="sdk-onoff">Off</span></button>' : ''}</div></div>`;
  stage.appendChild(root);
  const boardEl = root.querySelector('.sdk-board');
  const gridEl = root.querySelector('.sdk-grid');
  const keysEl = root.querySelector('.sdk-keys');
  const notesBtn = root.querySelector('.sdk-notes');
  const barEl = root.querySelector('.sdk-bar');
  const sideEl = root.querySelector('.sdk-side');
  // box edges: thick lines drawn over the 2 px gaps between boxes
  const seps = [];
  for (let c = bw; c < g; c += bw) seps.push(`<i class="sdk-sep sdk-sep-v" style="--k:${c}"></i>`);
  for (let r = bh; r < g; r += bh) seps.push(`<i class="sdk-sep sdk-sep-h" style="--k:${r}"></i>`);
  boardEl.insertAdjacentHTML('beforeend', seps.join(''));
  const cells = Array.from({ length: g * g }, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.i = i;
    gridEl.appendChild(b);
    return b;
  });
  const keys = Array.from({ length: g }, (_, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sdk-key';
    b.dataset.n = k + 1;
    b.innerHTML = `<span class="sdk-kn">${k + 1}</span><span class="sdk-tick" aria-hidden="true">✓</span>`;
    keysEl.appendChild(b);
    return b;
  });

  const lives0 = spec.lives || 3;
  let lives = lives0, mistakes = 0, score = 0, index = 0, destroyed = false, done = false;
  let grid = [], given = [], notes = [], sel = -1, chosen = 0, notesOn = false, start = null, adj = 0;
  let solvedCells = 0;
  const totalEmpty = puzzles.reduce((a, p) => a + p.givens.filter((v) => !v).length, 0);
  // short waits (the cross, the next puzzle) run on game time, so they hold while paused
  let waits = [];
  const later = (fn, ms) => { waits.push({ at: api.clock.now() + ms, fn }); };
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  const { units } = unitsOf(g, puzzles[0].diag);
  const rowOf = (i) => Math.floor(i / g), colOf = (i) => i % g;
  const boxOf = (i) => Math.floor(rowOf(i) / bh) * (g / bw) + Math.floor(colOf(i) / bw);
  const sol = () => puzzles[index].solution;
  const timed = () => !spec.untimed && !(coach && index === 0);
  let hintCtl = null;

  // The squares tile the board with no gap (each one's hit area is its full pitch); the drawn
  // tile sits 1 px inside it. Portrait: keys and the bar (Notes, Hint) under the board, as wide as
  // it. Wide stages (phones in landscape): keys in rows of three beside the board.
  const SIDE_W = 3 * 64 + 2 * 6;
  function layout() {
    const r = stage.getBoundingClientRect();
    const land = r.width >= r.height + SIDE_W;
    root.classList.toggle('sdk-land', land);
    let side;
    if (land) {
      side = Math.floor(Math.min(r.height, r.width - SIDE_W - 16, 480) / g) * g;
      sideEl.style.width = SIDE_W + 'px';
    } else {
      const keysH = Math.max(48, keysEl.offsetHeight || 56), barH = 48, gaps = 2 * 6; // keys are 48 high on short screens
      side = Math.floor(Math.min(r.width, r.height - keysH - barH - gaps, 480) / g) * g;
      sideEl.style.width = Math.min(r.width, Math.max(side, g * 52)) + 'px'; // keys ≥ 48 px wide even on a narrow stage
    }
    side = Math.max(0, side);
    boardEl.style.width = boardEl.style.height = side + 'px';
    root.style.setProperty('--cell', (side / g) + 'px');
  }

  function loadPuzzle() {
    const p = puzzles[index];
    grid = p.givens.slice();
    given = p.givens.map((v) => !!v);
    notes = grid.map(() => new Set());
    sel = -1; chosen = 0;
    boardEl.classList.toggle('sdk-diag', !!p.diag);
    boardEl.querySelector('.sdk-lines')?.remove();
    if (p.diag) boardEl.insertAdjacentHTML('beforeend', '<svg class="sdk-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/></svg>');
    api.setProgress(index + 1, total);
    api.setPrompt(p.diag ? `Diagonals too: 1 to ${g}` : `Fill in 1 to ${g}`);
    if (hintCtl) hintCtl.enable(true);
    paint();
  }

  const isDone = (n) => grid.filter((v) => v === n).length === g;
  function paint() {
    const sr = sel >= 0 ? rowOf(sel) : -1, sc = sel >= 0 ? colOf(sel) : -1, sb = sel >= 0 ? boxOf(sel) : -1;
    const same = chosen || (sel >= 0 ? grid[sel] : 0);
    cells.forEach((b, i) => {
      const r = rowOf(i), c = colOf(i), v = grid[i];
      const cls = ['sdk-cell'];
      if (given[i]) cls.push('sdk-given'); else if (v) cls.push('sdk-entered');
      if (i === sel) cls.push('sdk-sel');
      else if (sel >= 0 && (r === sr || c === sc || boxOf(i) === sb)) cls.push('sdk-peer');
      if (same && v === same) cls.push('sdk-same');
      if (b.classList.contains('sdk-bad')) cls.push('sdk-bad');
      b.className = cls.join(' ');
      if (b.classList.contains('sdk-bad')) return;
      if (v) b.innerHTML = `<span class="sdk-v">${v}</span>`;
      else if (notes[i].size) b.innerHTML = `<span class="sdk-nt" style="--nc:${g === 6 ? 3 : 2}">${Array.from({ length: g }, (_, k) => `<i>${notes[i].has(k + 1) ? k + 1 : ''}</i>`).join('')}</span>`;
      else b.innerHTML = '';
      const what = v ? `${v}${given[i] ? '' : ', yours'}` : notes[i].size ? `empty, notes ${[...notes[i]].sort().join(' ')}` : 'empty';
      b.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: ${what}`);
    });
    keys.forEach((k, n) => {
      const full = isDone(n + 1);
      k.classList.toggle('sdk-full', full);
      k.disabled = full && !notesOn;
      k.setAttribute('aria-pressed', chosen === n + 1 ? 'true' : 'false');
      k.setAttribute('aria-label', full ? `${n + 1}, all placed` : String(n + 1));
    });
  }

  function mistake(i) {
    if (!spec.practice) lives--;
    mistakes++;
    api.setLives(lives);
    const b = cells[i];
    b.classList.add('sdk-bad');
    b.innerHTML = '<span class="sdk-x" aria-hidden="true">✕</span>';
    api.feedback('bad', 0, b);
    later(() => { b.classList.remove('sdk-bad'); paint(); if (lives <= 0) finish(false); }, BAD_MS);
    if (lives <= 0) done = true;
  }

  function put(i, n, hinted = false) {
    if (done || given[i] || grid[i]) return;
    if (notesOn && !hinted) {
      if (notes[i].has(n)) notes[i].delete(n); else notes[i].add(n);
      sel = i; paint();
      return;
    }
    if (n !== sol()[i]) { sel = i; mistake(i); paint(); return; }
    grid[i] = n;
    notes[i].clear();
    for (const u of units) if (u.includes(i)) for (const j of u) notes[j].delete(n);
    sel = i;
    solvedCells++;
    if (!hinted) { score += 10; api.setScore(score); }
    api.feedback('good', solvedCells, cells[i]);
    if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
    if (isDone(n) && chosen === n) chosen = 0;
    paint();
    if (grid.every((v) => v)) {
      score += 50; api.setScore(score);
      boardEl.classList.add('sdk-solved');
      done = true;
      later(() => {
        boardEl.classList.remove('sdk-solved');
        index++;
        if (index >= total) return finish(true);
        done = false;
        loadPuzzle();
      }, 500);
    }
  }

  function tapCell(i) {
    if (done) return;
    if (!given[i] && !grid[i] && chosen) return put(i, chosen);
    sel = sel === i && (given[i] || grid[i]) ? -1 : i;
    paint();
  }
  function tapKey(n) {
    if (done) return;
    if (sel >= 0 && !grid[sel]) return put(sel, n);
    chosen = chosen === n ? 0 : n;
    paint();
  }

  // the easiest empty square: one only one number fits, else one where a number fits only there
  function easiest() {
    const t = techniques(grid, g, puzzles[index].diag, { hidden: false, pairs: false });
    const step = t.grid.findIndex((v, i) => v && !grid[i]);
    if (step >= 0) return step;
    const t2 = techniques(grid, g, puzzles[index].diag, { hidden: true, pairs: false });
    const step2 = t2.grid.findIndex((v, i) => v && !grid[i]);
    return step2 >= 0 ? step2 : grid.findIndex((v) => !v);
  }

  pressable(root);
  gridEl.addEventListener('click', (e) => { const b = e.target.closest('.sdk-cell'); if (b) tapCell(+b.dataset.i); });
  keysEl.addEventListener('click', (e) => { const b = e.target.closest('.sdk-key'); if (b && !b.disabled) tapKey(+b.dataset.n); });
  if (notesBtn) notesBtn.addEventListener('click', () => {
    notesOn = !notesOn;
    notesBtn.setAttribute('aria-pressed', String(notesOn));
    notesBtn.querySelector('.sdk-onoff').textContent = notesOn ? 'On' : 'Off';
    paint();
  });
  const onKey = (e) => {
    if (!root.isConnected) return document.removeEventListener('keydown', onKey);
    const n = +e.key;
    if (n >= 1 && n <= g) { tapKey(n); e.preventDefault(); return; }
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -g, ArrowDown: g }[e.key];
    if (mv) { sel = sel < 0 ? 0 : clamp(sel + mv, 0, g * g - 1); paint(); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);
  // Hint (§5.5): fills the selected empty square, or the easiest one; one per puzzle
  if (api.hint && !spec.practice) hintCtl = api.hint({ host: barEl, onUse() {
    if (done) return false;
    const i = sel >= 0 && !grid[sel] ? sel : easiest();
    if (i < 0) return false;
    put(i, sol()[i], true);
    if (hintCtl) hintCtl.enable(false);
    return true;
  } });

  const T = () => api.clock.now();
  const left = () => (start == null ? spec.timeMs : Math.max(0, spec.timeMs - (T() - start) + adj));

  function finish(passed) {
    if (destroyed || finish.done) return;
    finish.done = true;
    done = true;
    api.setTimer(0, 0);
    const time = spec.timeMs;
    const q = 0.5 * Math.min(3, Math.max(0, lives)) / 3 + 0.5 * (timed() ? clamp((left() / time) / 0.3, 0, 1) : 1);
    const togo = totalEmpty - solvedCells;
    let tip = null;
    if (starsFor(passed, q) < 3) tip = passed ? '3 stars needs no mistakes.' : 'Look for a row, column or box with only one empty square.';
    api.finish({
      passed, q, score, progress: passed ? 1 : solvedCells / totalEmpty,
      count: { done: solvedCells, of: totalEmpty, unit: 'squares' },
      near: passed ? null : `${togo} ${togo === 1 ? 'square' : 'squares'} to go`,
      stats: [['Grid', `${g} × ${g}`], ['Mistakes', String(mistakes)]],
      tip,
    });
  }

  layout();
  window.addEventListener('resize', layout);
  // the HUD above can change height (a longer prompt), which resizes the stage without a window resize
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
  if (ro) ro.observe(stage);
  api.setLives(lives);
  api.setScore(0);
  api.setTimer(1, spec.timeMs / 1000);
  loadPuzzle();
  if (coach && api.coachHint) api.coachHint('Tap an empty square, then a number');

  api.onFrame(() => {
    if (destroyed || finish.done) return;
    if (start == null) start = T();
    if (waits.length) {
      const now = T(), due = waits.filter((w) => w.at <= now);
      waits = waits.filter((w) => w.at > now);
      for (const w of due) w.fn();
      if (finish.done) return;
    }
    if (!timed()) { api.setTimer(1, spec.timeMs / 1000); return; }
    const l = left();
    api.setTimer(l / spec.timeMs, l / 1000);
    if (l <= 0 && !done) finish(false);
  });

  return {
    root,
    destroy() {
      destroyed = true;
      waits = [];
      window.removeEventListener('resize', layout);
      if (ro) ro.disconnect();
      document.removeEventListener('keydown', onKey);
      root.remove();
    },
    debug: {
      solution: (i) => sol()[i],
      cellEl: (r, c) => cells[r * g + c],
      padEl: (n) => keys[n - 1],
      notesEl: () => notesBtn,
      grid: () => grid.slice(),
      given: () => given.slice(),
      puzzle: () => index,
      lives: () => lives,
      empties: () => grid.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0),
      setTimeLeft: (s) => { if (start == null) start = T(); adj = s * 1000 - spec.timeMs + (T() - start); },
    },
  };
}
