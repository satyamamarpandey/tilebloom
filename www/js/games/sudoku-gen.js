// Mini Sudoku generator and solvers (DESIGN-v5 §6.1). Pure: no DOM. A grid is a flat array of g·g
// numbers, row by row, 0 for an empty square. Boxes are `box = [w, h]` (2×2 on 4×4, 3 wide and 2
// high on 6×6). Diagonal puzzles add both long diagonals as units.
import { shuffle } from '../rng.js';

export const BOX = { 4: [2, 2], 6: [3, 2] };
const UNITS = new Map();
// every unit (rows, columns, boxes, and the two diagonals when diag) as lists of cell indexes
export function unitsOf(g, diag = false) {
  const key = g + (diag ? 'd' : '');
  if (UNITS.has(key)) return UNITS.get(key);
  const [bw, bh] = BOX[g];
  const u = [];
  for (let r = 0; r < g; r++) u.push(Array.from({ length: g }, (_, c) => r * g + c));
  for (let c = 0; c < g; c++) u.push(Array.from({ length: g }, (_, r) => r * g + c));
  for (let br = 0; br < g; br += bh) for (let bc = 0; bc < g; bc += bw) {
    const b = [];
    for (let r = br; r < br + bh; r++) for (let c = bc; c < bc + bw; c++) b.push(r * g + c);
    u.push(b);
  }
  if (diag) {
    u.push(Array.from({ length: g }, (_, i) => i * g + i));
    u.push(Array.from({ length: g }, (_, i) => i * g + (g - 1 - i)));
  }
  const peers = Array.from({ length: g * g }, () => new Set());
  for (const unit of u) for (const a of unit) for (const b of unit) if (a !== b) peers[a].add(b);
  const out = { units: u, peers: peers.map((s) => [...s]) };
  UNITS.set(key, out);
  return out;
}

const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const low = (m) => 31 - Math.clz32(m & -m); // index of the lowest set bit

// candidates of every square for the filled squares of `grid` (bit d-1 = number d)
function candidates(grid, g, peers) {
  const all = (1 << g) - 1;
  return grid.map((v, i) => {
    if (v) return 0;
    let m = all;
    for (const p of peers[i]) if (grid[p]) m &= ~(1 << (grid[p] - 1));
    return m;
  });
}

// How many solutions (stops at cap). Backtracking, fewest candidates first.
export function solveCount(givens, g = Math.sqrt(givens.length), diag = false, cap = 2) {
  const { peers } = unitsOf(g, diag);
  const grid = givens.slice();
  let count = 0;
  const go = () => {
    let best = -1, bm = 0, bn = 99;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) continue;
      let m = (1 << g) - 1;
      for (const p of peers[i]) if (grid[p]) m &= ~(1 << (grid[p] - 1));
      const n = bits(m);
      if (n === 0) return;
      if (n < bn) { bn = n; best = i; bm = m; if (n === 1) break; }
    }
    if (best < 0) { count++; return; }
    while (bm && count < cap) {
      const d = low(bm); bm &= bm - 1;
      grid[best] = d + 1;
      go();
      grid[best] = 0;
    }
  };
  go();
  return count;
}

// A solver that uses only the allowed techniques: `naked` (only one number fits the square),
// `hidden` (only one square fits the number in a row, column, box or diagonal) and `pairs` (two
// squares of a unit that can hold only the same two numbers take them from the rest of the unit).
// Naked singles are tried first, so `hidden` counts the moves that needed the second kind.
// → { solved, naked, hidden, pairs, grid }
export function techniques(givens, g = Math.sqrt(givens.length), diag = false, allow = { hidden: true, pairs: true }) {
  const { units, peers } = unitsOf(g, diag);
  const grid = givens.slice();
  const cand = candidates(grid, g, peers);
  const out = { solved: false, naked: 0, hidden: 0, pairs: 0, grid };
  const place = (i, d) => {
    grid[i] = d; cand[i] = 0;
    for (const p of peers[i]) cand[p] &= ~(1 << (d - 1));
  };
  for (;;) {
    if (grid.every((v) => v)) { out.solved = true; return out; }
    if (cand.some((m, i) => !grid[i] && !m)) return out; // a dead end: the givens contradict
    let moved = false;
    for (let i = 0; i < grid.length && !moved; i++) if (!grid[i] && bits(cand[i]) === 1) { place(i, low(cand[i]) + 1); out.naked++; moved = true; }
    if (moved) continue;
    if (allow.hidden) {
      for (const unit of units) {
        for (let d = 1; d <= g && !moved; d++) {
          if (unit.some((i) => grid[i] === d)) continue;
          const at = unit.filter((i) => !grid[i] && cand[i] & (1 << (d - 1)));
          if (at.length === 1) { place(at[0], d); out.hidden++; moved = true; }
        }
        if (moved) break;
      }
      if (moved) continue;
    }
    if (allow.pairs) {
      for (const unit of units) {
        const two = unit.filter((i) => !grid[i] && bits(cand[i]) === 2);
        for (let a = 0; a < two.length && !moved; a++) for (let b = a + 1; b < two.length && !moved; b++) {
          const m = cand[two[a]];
          if (cand[two[b]] !== m) continue;
          for (const i of unit) if (i !== two[a] && i !== two[b] && !grid[i] && cand[i] & m) { cand[i] &= ~m; moved = true; }
        }
        if (moved) { out.pairs++; break; }
      }
      if (moved) continue;
    }
    return out;
  }
}

// A solved grid: the base pattern with seeded symmetries, or a seeded backtracking fill for diagonals.
export function solvedGrid(rand, g, diag = false) {
  const [bw, bh] = BOX[g];
  if (diag) {
    const { peers } = unitsOf(g, true);
    for (;;) {
      const grid = Array(g * g).fill(0);
      const fill = (i) => {
        if (i === grid.length) return true;
        let m = (1 << g) - 1;
        for (const p of peers[i]) if (grid[p]) m &= ~(1 << (grid[p] - 1));
        const ds = shuffle(Array.from({ length: g }, (_, k) => k + 1).filter((d) => m & (1 << (d - 1))), rand);
        for (const d of ds) { grid[i] = d; if (fill(i + 1)) return true; }
        grid[i] = 0;
        return false;
      };
      if (fill(0)) return grid;
    }
  }
  // rows of a band are bh, columns of a stack bw
  let grid = [];
  for (let r = 0; r < g; r++) for (let c = 0; c < g; c++) grid.push(((bw * (r % bh)) + Math.floor(r / bh) + c) % g + 1);
  const perm = shuffle(Array.from({ length: g }, (_, k) => k + 1), rand);
  grid = grid.map((v) => perm[v - 1]);
  const order = (n, size) => shuffle(Array.from({ length: n / size }, (_, k) => k), rand)
    .flatMap((b) => shuffle(Array.from({ length: size }, (_, k) => b * size + k), rand));
  const rows = order(g, bh), cols = order(g, bw);
  let out = [];
  for (const r of rows) for (const c of cols) out.push(grid[r * g + c]);
  if (g === 4 && rand() < 0.5) out = out.map((_, i) => out[(i % g) * g + Math.floor(i / g)]);
  return out;
}

// Remove squares in a seeded order while the answer stays unique and the allowed techniques still
// finish it, until `target` givens are left. Retries with a new grid and order when a pass stops
// short. → { givens, solution, diag } or null after `tries`.
export function carve(rand, g, target, { diag = false, allow, minHidden = 0, tries = 60 } = {}) {
  for (let t = 0; t < tries; t++) {
    const solution = solvedGrid(rand, g, diag);
    const givens = solution.slice();
    let left = g * g;
    for (const i of shuffle(Array.from({ length: g * g }, (_, k) => k), rand)) {
      if (left === target) break;
      const v = givens[i];
      givens[i] = 0;
      if (techniques(givens, g, diag, allow).solved) left--; // solved by sound steps alone = unique
      else givens[i] = v;
    }
    if (left !== target) continue;
    if (minHidden && !needHidden(rand, givens, solution, g, diag, allow, minHidden)) continue;
    return { givens, solution, diag };
  }
  return null;
}

// Swap one given for another (seeded) while the grid stays solvable, keeping a swap when it does not
// lower the number of "only one square fits" moves, until there are at least `min` of them.
function needHidden(rand, givens, solution, g, diag, allow, min) {
  let have = techniques(givens, g, diag, allow).hidden;
  for (let k = 0; k < 120 && have < min; k++) {
    const on = givens.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    const off = givens.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const a = on[Math.floor(rand() * on.length)], b = off[Math.floor(rand() * off.length)];
    givens[a] = 0; givens[b] = solution[b];
    const t = techniques(givens, g, diag, allow);
    if (t.solved && t.hidden >= have) have = t.hidden;
    else { givens[a] = solution[a]; givens[b] = 0; }
  }
  return have >= min;
}
