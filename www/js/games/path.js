// One Path (DESIGN-v5 §6.2): logic, long game. Draw one line from 1 through the numbers in order to
// the last number that fills every square; thick edges are walls. Taps only: tap a square in line
// with the head and the line runs straight to it. No hearts: Timed ends on the clock, Relaxed when
// solved or with Give up. build(), valid() and run() are pure; mount() reads time only from api.clock.
import { dailyOf } from '../daily.js';
import { baseSpec, clamp, E_MAX } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { svg, cellBox, txt, disc, tap, goalArt, fitBar, C } from './art.js';

const ID = 'path';

export const FEATS = {
  five: 'Bigger boards: 5 × 5.',
  walls: 'Walls: the line cannot cross a thick edge.',
  six: 'The biggest boards: 6 × 6.',
};

const lerp = (e, lo, hi, a, b) => Math.round(a + (b - a) * clamp((e - lo) / (hi - lo), 0, 1));
// The level table of §6.2 for an effective level e. 5.1: level 1 is e 9 (progress.HEAD); e 1–8 is only
// reached after misses. The clock covers the whole level.
export function bandOf(e) {
  if (e < 9) return { g: 4, boards: 2, dots: 5, walls: 0, clock: 90 };
  if (e < 17) return { g: 5, boards: 2, dots: lerp(e, 9, 16, 6, 5), walls: 0, clock: lerp(e, 9, 16, 100, 90) };
  if (e < 25) return { g: 5, boards: 1, dots: lerp(e, 17, 24, 5, 4), walls: lerp(e, 17, 24, 0, 2), clock: lerp(e, 17, 24, 55, 50) };
  if (e < 50) return { g: 5, boards: 1, dots: 4, walls: lerp(e, 25, 49, 3, 5), clock: lerp(e, 25, 49, 60, 50) };
  if (e < 100) return { g: 6, boards: 1, dots: lerp(e, 50, 99, 6, 5), walls: lerp(e, 50, 99, 4, 6), clock: lerp(e, 50, 99, 110, 90) };
  if (e < 150) return { g: 6, boards: 1, dots: 4, walls: lerp(e, 100, 149, 6, 8), clock: lerp(e, 100, 149, 100, 85) };
  return { g: 6, boards: 1, dots: 3, walls: lerp(e, 150, E_MAX, 8, 10), clock: lerp(e, 150, E_MAX, 90, 75) };
}

// ---------------------------------------------------------------- grid helpers
const nbrs = (g, i) => {
  const r = Math.floor(i / g), c = i % g, out = [];
  if (r > 0) out.push(i - g);
  if (r < g - 1) out.push(i + g);
  if (c > 0) out.push(i - 1);
  if (c < g - 1) out.push(i + 1);
  return out;
};
const edge = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// A seeded random Hamiltonian path: a serpentine, then 20·g² backbite moves at either end.
export function hamiltonian(rand, g) {
  let p = [];
  for (let r = 0; r < g; r++) for (let c = 0; c < g; c++) p.push(r * g + (r % 2 ? g - 1 - c : c));
  const n = g * g;
  for (let k = 0; k < 20 * n; k++) {
    if (rand() < 0.5) p.reverse();
    const head = p[n - 1];
    const opts = nbrs(g, head).filter((x) => x !== p[n - 2]);
    const x = opts[Math.floor(rand() * opts.length)];
    const i = p.indexOf(x);
    p = p.slice(0, i + 1).concat(p.slice(i + 1).reverse());
  }
  return p;
}

// One board: the stored path, numbered squares along it, walls on edges it never crosses.
export function makeBoard(rand, g, K, W) {
  const sol = hamiltonian(rand, g);
  const n = g * g;
  const at = [0];
  for (let k = 1; k < K - 1; k++) {
    const base = Math.round((k * (n - 1)) / (K - 1));
    at.push(clamp(base + Math.floor(rand() * 3) - 1, at[k - 1] + 1, n - 1 - (K - 1 - k)));
  }
  at.push(n - 1);
  const dots = at.map((i) => sol[i]);
  const used = new Set();
  for (let i = 1; i < n; i++) used.add(edge(sol[i - 1], sol[i]));
  const free = [];
  for (let i = 0; i < n; i++) for (const j of nbrs(g, i)) if (i < j && !used.has(edge(i, j))) free.push([i, j]);
  const walls = shuffle(free, rand).slice(0, W).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { g, dots, walls, sol };
}

const memo = new Map();
export function build(level, shift = 0, seed = null) {
  const key = `${level}|${shift}|${seed}`;
  if (memo.has(key)) return memo.get(key);
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const band = bandOf(spec.eff);
  const bl = spec.below || 0;
  let { g, boards, dots, walls } = band;
  // below level 1 (§6.2): numbers 6 from b 2, 8 from b 4; one board from b 2; a 3×3 with 5 numbers from b 6
  if (bl >= 6) { g = 3; dots = 5; boards = 1; } else if (bl >= 2) { dots = bl >= 4 ? 8 : 6; boards = 1; }
  // bosses: two more walls, or one number fewer on boards without walls
  else if (!bl && spec.boss) { if (walls) walls += 2; else dots -= 1; }
  const list = Array.from({ length: boards }, () => makeBoard(rand, g, dots, walls));
  const out = {
    ...spec,
    feats: [g === 5 && 'five', g === 6 && 'six', walls > 0 && 'walls'].filter(Boolean),
    g, nDots: dots, nWalls: walls,
    boards: list,
    timeMs: band.clock * 1000,
  };
  if (memo.size > 400) memo.clear();
  memo.set(key, out);
  return out;
}

// ---------------------------------------------------------------- rules (pure)
const wallSet = (board) => new Set(board.walls.map(([a, b]) => edge(a, b)));
// → { ok, covered, nextDot }: nextDot is the number (1-based) the line must reach next
export function valid(board, line) {
  const { g, dots } = board;
  const ws = wallSet(board);
  const seen = new Set();
  let next = 0;
  for (let k = 0; k < line.length; k++) {
    const c = line[k];
    if (seen.has(c)) return { ok: false, covered: k, nextDot: next + 1 };
    if (k && (!nbrs(g, line[k - 1]).includes(c) || ws.has(edge(line[k - 1], c)))) return { ok: false, covered: k, nextDot: next + 1 };
    const d = dots.indexOf(c);
    if (d >= 0) { if (d !== next) return { ok: false, covered: k, nextDot: next + 1 }; next++; }
    else if (k === 0) return { ok: false, covered: 0, nextDot: 1 };
    seen.add(c);
  }
  const ok = line.length === g * g && next === dots.length && line[line.length - 1] === dots[dots.length - 1];
  return { ok, covered: line.length, nextDot: Math.min(next + 1, dots.length) };
}

const OFF_LINE = 'Pick a square in line with the end'; // the longest message
// The tap rule: → { line } or { error } (a short line for the player).
export function step(board, line, cell) {
  const { g, dots } = board;
  if (!line.length) return cell === dots[0] ? { line: [cell] } : { error: 'Start on 1' };
  const at = line.indexOf(cell);
  if (at >= 0) return { line: line.slice(0, at + 1) };       // cut back
  const head = line[line.length - 1];
  if (head === dots[dots.length - 1]) return { error: `The line ends on ${dots.length}` };
  const hr = Math.floor(head / g), hc = head % g, r = Math.floor(cell / g), c = cell % g;
  if (hr !== r && hc !== c) return { error: OFF_LINE };
  const d = hr === r ? (c > hc ? 1 : -1) : (r > hr ? g : -g);
  const ws = wallSet(board);
  const out = line.slice();
  let next = dots.filter((x) => line.includes(x)).length;
  for (let x = head; x !== cell;) {
    const y = x + d;
    if (ws.has(edge(x, y))) return { error: 'A wall is in the way' };
    if (out.includes(y)) return { error: 'That square is taken' };
    const k = dots.indexOf(y);
    if (k >= 0) {
      if (k !== next) return { error: `Next is ${next + 1}` };
      if (k === dots.length - 1 && out.length + 1 < g * g) return { error: `Save ${dots.length} for the end` };
      next++;
    }
    out.push(y);
    x = y;
  }
  return { line: out };
}
export const run = (board, line, cell) => step(board, line, cell).line || null;

// Practice (§6.2): a 3×3 with 4 numbers.
function practice() {
  const rand = mulberry32(hashString('path-practice'));
  return { ...build(1), level: 1, boss: false, practice: true, untimed: true, feats: [], g: 3, nDots: 4, nWalls: 0, boards: [makeBoard(rand, 3, 4, 0)] };
}

export const buildDaily = (dayKey) => dailyOf(build, ID, dayKey);

// ---------------------------------------------------------------- how-to art
// a 3×3 board: 1 top left, 2 bottom left, 3 bottom right; the line snakes through
const ART = [0, 1, 2, 5, 4, 3, 6, 7, 8], ART_DOTS = { 0: 1, 6: 2, 8: 3 };
function pathArt(f, upto) {
  const u = 34, x0 = 69, y0 = 18;
  const cxy = (i) => [x0 + (i % 3) * u + u / 2, y0 + Math.floor(i / 3) * u + u / 2];
  let s = '';
  for (let i = 0; i < 9; i++) s += cellBox(x0 + (i % 3) * u + 1.5, y0 + Math.floor(i / 3) * u + 1.5, u - 3);
  const n = f ? upto : Math.max(1, upto - 3);
  const pts = ART.slice(0, n).map(cxy);
  if (pts.length > 1) s += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${C.lit}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const [x, y] of pts) s += disc(x, y, 6, C.lit);
  for (const [i, v] of Object.entries(ART_DOTS)) { const [x, y] = cxy(+i); s += disc(x, y, 11, C.ink) + txt(x, y, v, 15, 'var(--surface)', 650); }
  if (f) { const [x, y] = cxy(ART[n - 1]); s += tap(x, y); }
  return svg(s);
}

export default {
  id: ID,
  name: 'One Path',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Tap squares to draw one line from 1 to the last number.', art: (f) => pathArt(f, 3) },
      { text: 'Pass the numbers in order and fill every square.', art: (f) => pathArt(f, 9) },
      { text: '3 stars: no hint and at most one fresh start.', art: goalArt('No hint') },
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
  const { g, boards } = spec;
  const total = boards.length;
  const root = document.createElement('div');
  root.className = 'path-root';
  root.innerHTML = `<div class="path-board" style="--g:${g}"><div class="path-grid"></div><svg class="path-line" aria-hidden="true"><polyline/><circle r="0"/></svg></div>
    <p class="path-msg" role="status" aria-live="polite"></p>
    <div class="path-bar"><button type="button" class="btn path-undo">Undo</button><button type="button" class="btn path-again">Clear</button></div>`;
  stage.appendChild(root);
  const boardEl = root.querySelector('.path-board');
  const gridEl = root.querySelector('.path-grid');
  const lineSvg = root.querySelector('.path-line');
  const msgEl = root.querySelector('.path-msg');
  const barEl = root.querySelector('.path-bar');
  const undoBtn = root.querySelector('.path-undo');
  const againBtn = root.querySelector('.path-again');
  const cells = Array.from({ length: g * g }, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'path-cell';
    b.dataset.i = i;
    gridEl.appendChild(b);
    return b;
  });

  let index = 0, line = [], history = [], restarts = 0, solvedSquares = 0, destroyed = false, done = false, start = null, adj = 0;
  let cell = 0, hintCtl = null;
  const board = () => boards[index];
  const timed = () => !spec.untimed;
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;

  function layout() {
    const r = stage.getBoundingClientRect();
    // the bar's text shrinks a little, then wraps to two rows, when its words do not fit (large text on a narrow phone)
    barEl.style.width = Math.min(r.width, 480) + 'px';
    fitBar(barEl);
    // the room the longest message needs is always kept, so the board never moves when one shows
    const probe = document.createElement('p');
    probe.className = 'path-msg';
    probe.textContent = OFF_LINE;
    probe.style.cssText = 'position:absolute;visibility:hidden';
    root.appendChild(probe);
    const msgH = Math.max(20, probe.offsetHeight);
    probe.remove();
    msgEl.style.minHeight = msgH + 'px';
    const barH = barEl.offsetHeight || 48, gaps = 2 * 8;
    const side = Math.max(0, Math.floor(Math.min(r.width, r.height - barH - msgH - gaps, 480) / g) * g);
    cell = side / g;
    boardEl.style.width = boardEl.style.height = side + 'px';
    root.style.setProperty('--cell', cell + 'px');
    drawLine();
  }

  function loadBoard() {
    const b = board();
    line = [b.dots[0]]; history = [];
    boardEl.querySelectorAll('.path-wall').forEach((w) => w.remove());
    for (const [a, c] of b.walls) {
      const v = c === a + 1; // a wall between left and right squares is a vertical line
      const r = Math.floor(c / g), col = c % g;
      boardEl.insertAdjacentHTML('beforeend', `<i class="path-wall ${v ? 'path-wall-v' : 'path-wall-h'}" style="--r:${r};--c:${col}"></i>`);
    }
    // 5.2 (DESIGN-v5.2 §2.8): one prompt, one counter (boards)
    api.setProgress(index + 1, total);
    api.setPrompt(`Draw one line from 1 to ${b.dots.length}`);
    if (hintCtl) hintCtl.enable(true);
    say('');
    paint();
  }

  const say = (t) => { msgEl.textContent = t; };
  function paint() {
    const b = board();
    const on = new Set(line);
    const head = line[line.length - 1];
    cells.forEach((el, i) => {
      const d = b.dots.indexOf(i);
      el.className = 'path-cell' + (on.has(i) ? ' path-on' : '') + (i === head ? ' path-head' : '') + (d >= 0 ? ' path-dot' : '');
      el.innerHTML = d >= 0 ? `<span class="path-n">${d + 1}</span>` : on.has(i) ? '<span class="path-pip" aria-hidden="true"></span>' : '';
      el.setAttribute('aria-label', `Row ${Math.floor(i / g) + 1}, column ${(i % g) + 1}${d >= 0 ? `, number ${d + 1}` : ''}${on.has(i) ? ', on the line' : ''}${i === head ? ', end of the line' : ''}`);
    });
    undoBtn.disabled = !history.length;
    againBtn.disabled = line.length <= 1;
    drawLine();
  }
  function drawLine() {
    if (!line.length || !cell) return;
    const pts = line.map((i) => `${((i % g) + 0.5) * cell},${(Math.floor(i / g) + 0.5) * cell}`);
    lineSvg.setAttribute('viewBox', `0 0 ${cell * g} ${cell * g}`);
    lineSvg.querySelector('polyline').setAttribute('points', pts.join(' '));
    lineSvg.querySelector('polyline').style.strokeWidth = '8px';
    const h = line[line.length - 1], c = lineSvg.querySelector('circle');
    c.setAttribute('cx', ((h % g) + 0.5) * cell);
    c.setAttribute('cy', (Math.floor(h / g) + 0.5) * cell);
    c.setAttribute('r', Math.min(14, cell * 0.22));
  }

  function nod(i, text) {
    const el = cells[i];
    el.classList.remove('path-nod'); void el.offsetWidth;
    el.classList.add('path-nod');
    say(text);
    api.feedback('soft', 0, el);
  }

  function tapCell(i, quiet = false) {
    if (done) return;
    const r = step(board(), line, i);
    if (r.error) { if (!quiet) nod(i, r.error); return; }
    if (r.line.length === line.length && r.line.every((x, k) => x === line[k])) return;
    history.push(line);
    line = r.line;
    say('');
    if (coachTip && line.length > 1) { coachTip = false; if (api.coachDone) api.coachDone(); }
    paint();
    if (valid(board(), line).ok) solved();
  }

  function solved() {
    done = true;
    solvedSquares += g * g;
    api.feedback('good', index + 1, boardEl);
    boardEl.classList.add('path-solved');
    later(() => {
      boardEl.classList.remove('path-solved');
      index++;
      if (index >= total) return finish(true);
      done = false;
      loadBoard();
    }, 600);
  }

  let waits = [];
  const later = (fn, ms) => { waits.push({ at: api.clock.now() + ms, fn }); };

  // taps (and a drag, read as a series of taps; never needed)
  let dragging = false, lastDrag = -1;
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('.path-cell'); return b && gridEl.contains(b) ? +b.dataset.i : -1; };
  gridEl.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    dragging = true; lastDrag = i;
    tapCell(i);
  });
  gridEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === lastDrag) return;
    lastDrag = i;
    tapCell(i, true);
  });
  const endDrag = () => { dragging = false; };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  // keyboard and assistive tech: a click with no pointer (detail 0)
  gridEl.addEventListener('click', (e) => { if (e.detail > 0) return; const b = e.target.closest('.path-cell'); if (b) tapCell(+b.dataset.i); });
  undoBtn.addEventListener('click', () => { if (done || !history.length) return; line = history.pop(); say(''); paint(); });
  againBtn.addEventListener('click', () => {
    if (done || line.length <= 1) return;
    history.push(line);
    line = [board().dots[0]];
    restarts++;
    say('');
    paint();
  });
  // Hint (§5.5): back to the longest start of the line that follows the stored path, then its next 3 squares
  if (api.hint && !spec.practice) hintCtl = api.hint({ host: barEl, onUse() {
    if (done) return false;
    const sol = board().sol;
    let k = 0;
    while (k < line.length && line[k] === sol[k]) k++;
    const next = sol.slice(0, Math.min(sol.length, Math.max(k, 1) + 3));
    if (next.length <= line.length && next.every((x, j) => x === line[j])) return false;
    history.push(line);
    line = next;
    say('');
    paint();
    if (hintCtl) hintCtl.enable(false);
    if (valid(board(), line).ok) solved();
    return true;
  } });

  const T = () => api.clock.now();
  const left = () => (start == null ? spec.timeMs : Math.max(0, spec.timeMs - (T() - start) + adj));

  function finish(passed) {
    if (destroyed || finish.done) return;
    finish.done = true;
    done = true;
    api.setTimer(0, 0);
    const q = timed() ? clamp((left() / spec.timeMs) / 0.4, 0, 1) : 1;
    const covered = passed ? solvedSquares : solvedSquares + line.length;
    const all = total * g * g;
    const togo = all - covered;
    api.finish({
      passed, q, score: covered * 10 + (passed ? 100 : 0),
      progress: covered / all,
      // Relaxed stars (§2.8): 3 with no hint and at most one fresh start
      mistakes: Math.max(0, restarts - 1),
      count: { done: covered, of: all, unit: 'squares' },
      near: passed ? null : `${togo} ${togo === 1 ? 'square' : 'squares'} to go`,
      stats: [['Board', `${g} × ${g}`], ['Fresh starts', String(restarts)]],
      tip: passed ? (restarts > 1 ? '3 stars: at most one fresh start.' : null) : 'Corners and edges have few ways in: fill them early.',
    });
  }

  layout();
  window.addEventListener('resize', layout);
  // the HUD above can change height (a longer prompt), which resizes the stage without a window resize
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
  if (ro) ro.observe(stage);
  api.setScore(0);
  api.setTimer(1, spec.timeMs / 1000);
  loadBoard();
  if (coach && api.coachHint) api.coachHint('Tap a square in line with 1 to draw');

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
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      root.remove();
    },
    // Give up (pause sheet): the level ends as a miss
    giveUp() { if (!finish.done) finish(false); },
    debug: {
      sol: (i) => board().sol[i],
      solution: () => board().sol.slice(),
      cellEl: (i) => cells[i],
      line: () => line.slice(),
      board: () => index,
      msg: () => msgEl.textContent,
      undoEl: () => undoBtn,
      againEl: () => againBtn,
      setTimeLeft: (s) => { if (start == null) start = T(); adj = s * 1000 - spec.timeMs + (T() - start); },
    },
  };
}
