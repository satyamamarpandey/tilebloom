// Number Forge (DESIGN-v5 §6.5): logic, long game. A target and 3–6 number tiles; join two tiles with
// + − × or ÷ into one new tile until a tile shows the target. Results are whole numbers from 1 to
// 999. No hearts: Timed ends on the clock (5.1: one clock per board), Play without a clock when solved or with Give up. build(), join() and
// reachable() are pure; mount() reads time only from api.clock.
import { dailyOf } from '../daily.js';
import { baseSpec, clamp, E_MAX } from '../progress.js';
import { mulberry32, hashString } from '../rng.js';
import { ICONS } from '../icons.js';
import { svg, box, txt, C, tileBox, tap, goalArt, fitBar } from './art.js';

const ID = 'forge';
export const MAX = 999;
export const SIGNS = ['+', '−', '×', '÷'];
const SAY = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };

export const FEATS = {
  times: 'Times joins in: × makes big numbers fast.',
  divide: 'Divide joins in. It must come out even.',
  six: 'Six tiles, with two big ones.',
  useAll: 'On levels ending in 5, every tile must be used.',
};

// one join: a op b, or why not
export function joinWhy(a, op, b) {
  let v;
  if (op === '+') v = a + b;
  else if (op === '−') v = a - b;
  else if (op === '×') v = a * b;
  else if (op === '÷') { if (b === 0 || a % b !== 0) return { error: 'That does not divide evenly' }; v = a / b; }
  else return { error: 'Pick a sign' };
  if (v < 1) return { error: 'That would go below 1' };
  if (v > MAX) return { error: 'That would go over 999' };
  return { v };
}
// tiles i and j joined as tiles[i] op tiles[j]: j becomes the result, i leaves. null when not allowed.
export function join(tiles, i, op, j) {
  if (i === j || i < 0 || j < 0 || i >= tiles.length || j >= tiles.length) return null;
  const r = joinWhy(tiles[i], op, tiles[j]);
  if (r.error) return null;
  const out = tiles.slice();
  out[j] = r.v;
  out.splice(i, 1);
  return out;
}
// every distinct next board (commutative signs once; − and ÷ big by small), as [tiles, [i, op, j]]
function* moves(tiles, signs) {
  const seen = new Set();
  for (let i = 0; i < tiles.length; i++) for (let j = 0; j < tiles.length; j++) {
    if (i === j) continue;
    for (const op of signs) {
      if ((op === '+' || op === '×') && tiles[i] > tiles[j]) continue;
      const t = join(tiles, i, op, j);
      if (!t) continue;
      const k = t.slice().sort((a, b) => a - b).join(',');
      if (seen.has(k)) continue;
      seen.add(k);
      yield [t, [i, op, j]];
    }
  }
}
// can a tile show `target` within `depth` joins?
export function reachable(tiles, target, depth, signs = SIGNS) {
  if (tiles.includes(target)) return true;
  if (depth <= 0 || tiles.length < 2) return false;
  const memo = new Set();
  const go = (t, d) => {
    if (t.includes(target)) return true;
    if (d === 0 || t.length < 2) return false;
    const key = d + ':' + t.slice().sort((a, b) => a - b).join(',');
    if (memo.has(key)) return false;
    memo.add(key);
    for (const [n] of moves(t, signs)) if (go(n, d - 1)) return true;
    return false;
  };
  return go(tiles, depth);
}
// a sequence of joins from `tiles` that shows `target` (with every tile used when useAll), or null
export function solve(tiles, target, depth, { signs = SIGNS, useAll = false } = {}) {
  const memo = new Set();
  const go = (t, d) => {
    if (useAll ? t.length === 1 && t[0] === target : t.includes(target)) return [];
    if (d === 0 || t.length < 2) return null;
    const key = d + ':' + t.slice().sort((a, b) => a - b).join(',');
    if (memo.has(key)) return null;
    memo.add(key);
    for (const [n, mv] of moves(t, signs)) { const r = go(n, d - 1); if (r) return [mv, ...r]; }
    return null;
  };
  return go(tiles, depth);
}
// replays a stored solution → the tiles after each join (index 0: the start)
export function replay(tiles, sol) {
  const out = [tiles.slice()];
  let t = tiles;
  for (const [i, op, j] of sol) { t = join(t, i, op, j); if (!t) return null; out.push(t); }
  return out;
}

// ---------------------------------------------------------------- the table of §6.5
const lerp = (e, lo, hi, a, b) => Math.round(a + (b - a) * clamp((e - lo) / Math.max(1, hi - lo), 0, 1));
// 5.1: level 1 is e 9 (progress.HEAD) and already needs ×; e 1–8 is only reached after misses.
// clock: seconds per board (5.1; the clock starts again on each board).
export function bandOf(e) {
  if (e < 9) return { tiles: 4, big: 0, steps: 2, signs: 2, lo: 5, hi: 30, boards: 3, clock: 50 };
  if (e < 25) return { tiles: 5, big: 0, steps: 3, signs: 3, lo: 20, hi: lerp(e, 9, 24, 60, 99), needTimes: true, boards: 3, clock: lerp(e, 9, 24, 55, 50) };
  if (e < 50) return { tiles: 5, big: 1, bigPool: [25, 50], steps: 3, signs: 4, lo: 30, hi: 200, boards: 2, clock: lerp(e, 25, 49, 65, 55) };
  if (e < 100) return { tiles: 5, big: 1, bigPool: [25, 50], steps: e < 75 ? 3 : 4, signs: 4, lo: 50, hi: 300, boards: 2, clock: lerp(e, 50, 99, 70, 60) };
  if (e < 150) return { tiles: 6, big: 2, bigPool: [25, 50, 75, 100], steps: 4, signs: 4, lo: 100, hi: 600, boards: 1, clock: lerp(e, 100, 149, 100, 85) };
  return { tiles: 6, big: 2, bigPool: [25, 50, 75, 100], steps: e < 175 ? 4 : 5, signs: 4, lo: 200, hi: 999, boards: 1, clock: lerp(e, 150, E_MAX, 95, 75) };
}

const pickI = (rand, n) => Math.floor(rand() * n);
function makeBoard(rand, { tiles: nT, big, bigPool, steps, signs, lo, hi, useAll, needTimes }) {
  const S = SIGNS.slice(0, signs);
  for (let guard = 0; guard < 4000; guard++) {
    const pool = bigPool ? bigPool.slice() : [];
    const tiles = [];
    for (let k = 0; k < nT - big; k++) tiles.push(1 + pickI(rand, 10));
    for (let k = 0; k < big; k++) tiles.push(pool.splice(pickI(rand, pool.length), 1)[0]);
    // shuffle the tiles so the big ones are not always last
    for (let k = tiles.length - 1; k > 0; k--) { const r = pickI(rand, k + 1); [tiles[k], tiles[r]] = [tiles[r], tiles[k]]; }
    // a seeded run of joins, each one using the tile the last one made
    let t = tiles, last = -1, ok = true;
    const sol = [];
    for (let s = 0; s < steps; s++) {
      const opts = [];
      for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++) {
        if (i === j || (last >= 0 && i !== last && j !== last)) continue;
        for (const op of S) {
          if ((op === '×' || op === '÷') && (t[i] === 1 || t[j] === 1)) continue; // no × 1 or ÷ 1
          if (join(t, i, op, j)) opts.push([i, op, j]);
        }
      }
      if (!opts.length) { ok = false; break; }
      const mv = opts[pickI(rand, opts.length)];
      sol.push(mv);
      const [i, , j] = mv;
      t = join(t, ...mv);
      last = i < j ? j - 1 : j; // where the new tile sits after i leaves
    }
    if (!ok) continue;
    const target = t[last];
    if (target < lo || target > hi || tiles.includes(target)) continue;
    if (useAll && t.length !== 1) continue;
    if (steps >= 3 && reachable(tiles, target, steps - 2, S)) continue;
    // 5.1: from level 1 the target cannot be made with + and − alone
    if (needTimes && reachable(tiles, target, nT - 1, ['+', '−'])) continue;
    return { tiles, target, sol, useAll: !!useAll };
  }
  throw new Error('forge: no board');
}

const memo = new Map();
export function build(level, shift = 0, seed = null) {
  const key = `${level}|${shift}|${seed}`;
  if (memo.has(key)) return memo.get(key);
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const e = spec.eff, bl = spec.below || 0;
  const b = { ...bandOf(e) };
  // levels ending in 5 from e 150: every tile must be used (so the joins are tiles − 1)
  const useAll = e >= 150 && level % 10 === 5;
  if (useAll) b.steps = b.tiles - 1;
  // bosses: one more join where the tiles allow it, else a 10% shorter clock
  let timeMs = b.clock * 1000;
  if (spec.boss && !useAll) { if (b.steps < b.tiles - 1 && e >= 9) b.steps++; else timeMs = Math.round(timeMs * 0.9); }
  // below level 1 (§6.5): 2 boards from b 2, one join from b 3, 3 tiles from b 5
  if (bl >= 2) b.boards = 2;
  if (bl >= 3) { b.steps = 1; b.lo = 5; b.hi = 19; b.needTimes = false; }
  if (bl >= 5) b.tiles = 3;
  const boards = Array.from({ length: b.boards }, () => makeBoard(rand, { ...b, useAll }));
  const out = {
    ...spec,
    feats: [e >= 9 && 'times', e >= 25 && 'divide', e >= 100 && 'six', useAll && 'useAll'].filter(Boolean),
    nTiles: b.tiles, steps: b.steps, targetHi: b.hi, signs: SIGNS.slice(0, b.signs), useAll,
    // 5.1: timeMs is the clock of each board
    boards, timeMs, perBoard: true,
  };
  memo.set(key, out);
  return out;
}

function practice() {
  const s = build(1);
  return { ...s, level: 1, boss: false, practice: true, untimed: true, feats: [], nTiles: 3, steps: 1,
    boards: [{ tiles: [2, 3, 5], target: 8, sol: [[1, '+', 2]], useAll: false }] };
}
// Today's 5 puzzles (DESIGN-v5 §3.1): today's Forge puzzle
export const buildDaily = (dayKey) => dailyOf(build, ID, dayKey);

// how-to scenes: tiles 3, 5, 2 and the target 16
function forgeArt(f, step) {
  const tile = (x, v, on) => (on ? box(x, 62, 50, 40, C.lit, 8) : tileBox(x, 62, 50, 40)) + txt(x + 25, 82, v, 18, on ? C.litInk : C.tileInk);
  const used = (x, v) => box(x, 62, 50, 40, C.cell, 8) + txt(x + 25, 82, v, 18, C.muted, 500)
    + `<path d="M${x + 36} 71 l2.5 2.5 l4.5 -5" fill="none" stroke="${C.muted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const sign = (o, on) => box(107, 110, 26, 24, on ? C.lit : C.tile, 6, on ? 'none' : C.edge, 1.25) + txt(120, 122, o, 16, on ? C.litInk : C.tileInk);
  let s = box(80, 8, 80, 42, 'var(--panel)', 10, 'var(--panel-line)', 1) + txt(120, 29, '16', 24, 'var(--panel-ink)', 650);
  if (step === 1) s += tile(30, 3, f) + tile(95, 5, false) + tile(160, 2, false) + sign('+', false) + (f ? tap(55, 82) : '');
  else s += used(30, 3) + tile(95, 8, !f) + tile(160, 2, false) + sign('×', !f) + (f ? tap(185, 82) : '');
  return svg(s);
}

export default {
  id: ID,
  name: 'Number Forge',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Tap a number, a sign, then another number.', art: (f) => forgeArt(f, 1) },
      { text: 'They join into one. Make the target number.', art: (f) => forgeArt(f, 2) },
      { text: '3 stars: no hint and at most 2 undos.', art: goalArt('No hint') },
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
  const boards = spec.boards, total = boards.length;
  const root = document.createElement('div');
  root.className = 'fg-root';
  root.innerHTML = `<div class="fg-top"><div class="fg-target" role="status"><span class="fg-make">Make</span><b class="fg-tnum"></b></div></div>
    <div class="fg-tiles"></div>
    <div class="fg-signs">${spec.signs.map((op) => `<button type="button" class="fg-op" data-op="${op}" aria-label="${SAY[op]}">${op}</button>`).join('')}</div>
    <p class="fg-msg" role="status" aria-live="polite"></p>
    <div class="fg-bar"><button type="button" class="btn fg-undo">Undo</button><button type="button" class="btn fg-again">Clear</button></div>`;
  stage.appendChild(root);
  const tilesEl = root.querySelector('.fg-tiles');
  const tnum = root.querySelector('.fg-tnum');
  const msgEl = root.querySelector('.fg-msg');
  const barEl = root.querySelector('.fg-bar');
  const undoBtn = root.querySelector('.fg-undo');
  const againBtn = root.querySelector('.fg-again');
  const opEls = Object.fromEntries([...root.querySelectorAll('.fg-op')].map((b) => [b.dataset.op, b]));

  let index = 0, slots = [], history = [], sel = -1, op = null, undos = 0, restarts = 0, solvedBoards = 0;
  let destroyed = false, done = false, start = null, adj = 0, hintCtl = null, msgUntil = 0;
  const fracs = []; // 5.1: the share of each board's clock left when it was solved
  const board = () => boards[index];
  const timed = () => !spec.untimed;
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  const T = () => api.clock.now();
  // the tiles still on the board, in slot order, and the slot of each
  const live = () => slots.map((v, s) => [v, s]).filter(([v]) => v != null);
  const compact = () => live().map(([v]) => v);
  const slotOf = (i) => (live()[i] || [])[1];

  function loadBoard() {
    const b = board();
    slots = b.tiles.slice(); history = []; sel = -1; op = null;
    // 5.1: every board has its own clock
    if (start != null) { start = T(); adj = 0; }
    tnum.textContent = String(b.target);
    root.querySelector('.fg-target').setAttribute('aria-label', `Make ${b.target}${b.useAll ? ', using every tile' : ''}`);
    root.classList.toggle('fg-all', !!b.useAll);
    tilesEl.style.setProperty('--n', String(b.tiles.length === 4 ? 2 : Math.min(3, b.tiles.length)));
    tilesEl.innerHTML = b.tiles.map((_, s) => `<button type="button" class="fg-tile" data-s="${s}"></button>`).join('');
    api.setPrompt(b.useAll ? 'Use every tile' : 'Make the number'); // 5.2: the counter says which board
    api.setProgress(index + 1, total);
    if (hintCtl) hintCtl.enable(true);
    say('');
    paint();
  }
  const say = (t, ms = 0) => { msgEl.textContent = t; msgUntil = ms ? T() + ms : 0; };
  // the number a used tile showed before its join
  const lastOf = (s) => { for (let k = history.length - 1; k >= 0; k--) if (history[k][s] != null) return history[k][s]; return ''; };
  function paint() {
    const els = tilesEl.querySelectorAll('.fg-tile');
    els.forEach((el, s) => {
      const v = slots[s];
      const was = v == null ? lastOf(s) : null; // a used tile keeps its place and its number
      el.disabled = v == null;
      el.textContent = String(v == null ? was : v);
      el.classList.toggle('fg-used', v == null);
      el.classList.toggle('fg-sel', s === sel);
      el.classList.toggle('fg-win', v === board().target);
      el.setAttribute('aria-label', v == null ? `${was}, used` : `${v}${s === sel ? ', picked' : ''}`);
      el.setAttribute('aria-pressed', s === sel ? 'true' : 'false');
    });
    for (const [o, b] of Object.entries(opEls)) { b.classList.toggle('fg-sel', o === op); b.setAttribute('aria-pressed', o === op ? 'true' : 'false'); }
    undoBtn.disabled = !history.length || done;
    againBtn.disabled = !history.length || done;
  }
  const clearHint = () => root.querySelectorAll('.fg-hint').forEach((x) => x.classList.remove('fg-hint'));
  function nod(el, text) {
    el.classList.remove('fg-nod'); void el.offsetWidth;
    el.classList.add('fg-nod');
    say(text, 2500);
    api.feedback('soft', 0, el);
  }

  function tapTile(s) {
    if (done || slots[s] == null) return;
    clearHint();
    if (sel < 0 || (op == null && s !== sel)) { sel = s; op = null; say(''); return paint(); }
    if (s === sel) { sel = -1; op = null; return paint(); } // let go
    const r = joinWhy(slots[sel], op, slots[s]);
    if (r.error) { nod(opEls[op], r.error); op = null; return paint(); }
    history.push(slots.slice());
    slots = slots.slice();
    slots[s] = r.v;
    slots[sel] = null;
    sel = -1; op = null;
    say('');
    const el = tilesEl.querySelector(`[data-s="${s}"]`);
    el.classList.remove('fg-new'); void el.offsetWidth; el.classList.add('fg-new');
    if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
    paint();
    const b = board(), c = compact();
    if (b.useAll ? c.length === 1 && c[0] === b.target : c.includes(b.target)) solved();
    else if (b.useAll && c.length === 1) say('Every tile is used, but not the target. Undo and try again.', 4000);
  }
  function tapOp(o) {
    if (done) return;
    clearHint();
    if (sel < 0) { nod(opEls[o], 'Tap a number first'); return; }
    op = op === o ? null : o;
    paint();
  }
  function solved() {
    done = true;
    solvedBoards++;
    fracs.push(left() / spec.timeMs);
    paint();
    api.feedback('good', index + 1); // the tile that shows the target carries the tick
    root.classList.add('fg-solved');
    say(`${board().target}!`);
    later(() => {
      root.classList.remove('fg-solved');
      if (index + 1 >= total) return finish(true);
      index++;
      done = false;
      loadBoard();
    }, 700);
  }

  let waits = [];
  const later = (fn, ms) => { waits.push({ at: T() + ms, fn }); };

  tilesEl.addEventListener('click', (e) => { const b = e.target.closest('.fg-tile'); if (b) tapTile(+b.dataset.s); });
  root.querySelector('.fg-signs').addEventListener('click', (e) => { const b = e.target.closest('.fg-op'); if (b) tapOp(b.dataset.op); });
  undoBtn.addEventListener('click', () => { if (done || !history.length) return; slots = history.pop(); undos++; sel = -1; op = null; clearHint(); say(''); paint(); });
  againBtn.addEventListener('click', () => {
    if (done || !history.length) return;
    slots = board().tiles.slice(); history = []; restarts++; sel = -1; op = null; clearHint(); say(''); paint();
  });

  // the next join toward the target from the tiles on the board: the stored solution while the board
  // matches one of its steps, else a fresh search; null when no way is left
  function nextMove() {
    const b = board(), c = compact();
    const key = (t) => t.slice().sort((x, y) => x - y).join(',');
    const states = replay(b.tiles, b.sol);
    const k = states.findIndex((t) => key(t) === key(c));
    let mv = null, from = null;
    if (k >= 0 && k < b.sol.length) { mv = b.sol[k]; from = states[k]; }
    else {
      const path = solve(c, b.target, Math.min(c.length - 1, 4), { signs: spec.signs, useAll: b.useAll });
      if (path && path.length) { mv = path[0]; from = c; }
    }
    if (!mv) return null;
    // map the move's tiles (by value) onto the board's slots
    const [i, o, j] = mv, used = new Set();
    const find = (v) => { const s = slots.findIndex((x, n) => x === v && !used.has(n)); used.add(s); return s; };
    const si = find(from[i]), sj = find(from[j]);
    return si >= 0 && sj >= 0 ? { si, op: o, sj } : null;
  }
  // Hint (§5.5): rings the two tiles and the sign of the next join; once per board
  if (api.hint && !spec.practice) hintCtl = api.hint({ host: barEl, onUse() {
    if (done) return false;
    const m = nextMove();
    if (!m) { say('Undo once, then try this', 3000); return false; }
    sel = -1; op = null; paint();
    tilesEl.querySelector(`[data-s="${m.si}"]`).classList.add('fg-hint');
    tilesEl.querySelector(`[data-s="${m.sj}"]`).classList.add('fg-hint');
    opEls[m.op].classList.add('fg-hint');
    say(`${slots[m.si]} ${m.op} ${slots[m.sj]}`);
    if (hintCtl) hintCtl.enable(false);
    return true;
  } });

  const left = () => (start == null ? spec.timeMs : Math.max(0, spec.timeMs - (T() - start) + adj));
  function finish(passed) {
    if (destroyed || finish.done) return;
    finish.done = true;
    done = true;
    paint();
    api.setTimer(0, 0);
    const q = timed() ? clamp((fracs.length ? fracs.reduce((a, b) => a + b, 0) / fracs.length : 0) / 0.35, 0, 1) : 1;
    const togo = total - solvedBoards;
    const oneAway = !passed && reachable(compact(), board().target, 1, spec.signs);
    // Relaxed stars (§2.8): 3 with no hint and at most 2 undos (a fresh start counts as one)
    const mistakes = Math.max(0, undos + restarts - 2);
    api.finish({
      passed, q, score: solvedBoards * 100 + (passed ? 100 : 0), mistakes,
      progress: solvedBoards / total,
      count: { done: solvedBoards, of: total, unit: total === 1 ? 'board' : 'boards' },
      near: passed ? null : oneAway ? '1 join away' : 'Not this time',
      stats: [['Tiles', String(spec.nTiles)], ['Undos', String(undos + restarts)]],
      tip: passed ? (undos + restarts > 2 ? '3 stars: no hint and at most 2 undos.' : null) : 'Work back from the target: what two numbers make it?',
    });
  }

  // large text on a small phone: the tiles and sign keys give up height (down to 48 px) until it fits
  function layout() {
    const r = stage.getBoundingClientRect();
    const short = typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
    root.classList.toggle('fg-short', short); // a phone held sideways: the signs beside the tiles
    root.classList.toggle('fg-land', !short && innerWidth > innerHeight && r.width > r.height * 1.25);
    root.style.removeProperty('--fg-th'); root.style.removeProperty('--fg-op');
    fitBar(barEl);
    if (root.classList.contains('fg-land')) return;
    const need = () => { const kids = [...root.children].filter((k) => k.offsetParent !== null); const gap = parseFloat(getComputedStyle(root).rowGap) || 0; return kids.reduce((a, k) => a + k.offsetHeight, 0) + gap * (kids.length - 1) + 12; };
    if (short) {
      // target, two or three rows of tiles, the message and the bar: the tiles take what is left
      const rows = Math.ceil(board().tiles.length / (board().tiles.length === 4 ? 2 : 3));
      const rest = ['.fg-top', '.fg-msg', '.fg-bar'].reduce((a, q) => a + root.querySelector(q).offsetHeight, 0) + 4 * 8;
      const each = Math.floor((root.clientHeight - rest - (rows - 1) * 8) / rows);
      root.style.setProperty('--fg-th', Math.max(48, Math.min(72, each)) + 'px');
      return;
    }
    let th = 72, op = 56;
    while (need() > root.clientHeight && th > 48) { th -= 4; op = Math.max(48, op - 4); root.style.setProperty('--fg-th', th + 'px'); root.style.setProperty('--fg-op', op + 'px'); }
  }
  window.addEventListener('resize', layout);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
  if (ro) ro.observe(stage);
  api.setScore(0);
  api.setTimer(1, spec.timeMs / 1000);
  loadBoard();
  layout();
  if (coach && api.coachHint) api.coachHint('Tap a number, a sign, then another number');

  api.onFrame(() => {
    if (destroyed || finish.done) return;
    if (start == null) start = T();
    const now = T();
    if (waits.length) {
      const due = waits.filter((w) => w.at <= now);
      waits = waits.filter((w) => w.at > now);
      for (const w of due) w.fn();
      if (finish.done) return;
    }
    if (msgUntil && now >= msgUntil) say('');
    if (!timed()) { api.setTimer(1, spec.timeMs / 1000); return; }
    if (done) return; // a solved board: its clock stops while the next one comes in
    const l = left();
    api.setTimer(l / spec.timeMs, l / 1000);
    if (l <= 0) finish(false);
  });

  return {
    root,
    destroy() { destroyed = true; waits = []; window.removeEventListener('resize', layout); if (ro) ro.disconnect(); root.remove(); },
    // Give up (pause sheet): the level ends as a miss
    giveUp() { if (!finish.done) finish(false); },
    debug: {
      sol: (i) => board().sol[i],
      solution: () => board().sol.map((m) => m.slice()),
      tiles: () => compact(),
      target: () => board().target,
      tileEl: (i) => tilesEl.querySelector(`[data-s="${slotOf(i)}"]`),
      opEl: (o) => opEls[o],
      board: () => index,
      msg: () => msgEl.textContent,
      undoEl: () => undoBtn,
      againEl: () => againBtn,
      setTimeLeft: (s) => { if (start == null) start = T(); adj = s * 1000 - spec.timeMs + (T() - start); },
    },
  };
}
