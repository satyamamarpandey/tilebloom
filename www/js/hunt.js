// "Number Hunt": find the numbers 1..N in order inside a shape made of
// hexagonal cells. Each correct tap paints the cell.
import { shuffle, mulberry32, hashString } from './rng.js';

const SHAPES = {
  circle: (x, y) => x * x + y * y <= 1,
  heart: (x, y) => { y = -y * 1.15 + 0.25; x *= 1.15; return Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y <= 0; },
  star: (x, y) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x) + Math.PI / 2;
    const k = (Math.cos((5 * a) % (2 * Math.PI)) + 1) / 2;
    return r <= 0.5 + 0.5 * Math.pow(k, 1.6);
  },
  diamond: (x, y) => Math.abs(x) * 1.1 + Math.abs(y) <= 1,
  flower: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); return r <= 0.72 + 0.28 * Math.cos(6 * a); },
  spade: (x, y) => {
    const yy = y * 1.15 - 0.1, xx = x * 1.15;
    const leaf = Math.pow(xx * xx + yy * yy - 1, 3) - xx * xx * yy * yy * yy <= 0;
    const stem = y > 0.55 && y < 1 && Math.abs(x) < 0.12 + (y - 0.55) * 0.6;
    return leaf || stem;
  },
};
export const SHAPE_NAMES = Object.keys(SHAPES);

// Numbers on the board at a level (3.1.0): 30 at level 1, 75 at 10, 123 at 25, 159 at 50, then a slow
// climb of one number per 10 levels up to 240. Never drops from one level to the next (it used to
// depend on the shape, so a star level after a circle level had far fewer numbers, and the board
// stopped growing at level 9).
export const HUNT_MAX = 240;
export const huntTarget = (level) => Math.min(HUNT_MAX, Math.round(30 + 150 * (1 - Math.exp(-(level - 1) / 25)) + 0.1 * (level - 1)));

const R = 1, W = Math.sqrt(3) * R;
function cellsFor(shape, span) {
  const cells = [];
  const lim = Math.ceil(span) + 2;
  for (let r = -lim; r <= lim; r++) {
    for (let c = -lim; c <= lim; c++) {
      const cx = c * W + (Math.abs(r) % 2 ? W / 2 : 0), cy = r * 1.5 * R;
      const nx = cx / (span * W * 0.98), ny = cy / (span * 1.5 * 0.98);
      if (SHAPES[shape](nx, ny)) cells.push({ cx, cy });
    }
  }
  return cells;
}

export function buildHunt(level) {
  const rand = mulberry32(hashString('hunt' + level));
  const shape = SHAPE_NAMES[(level - 1) % SHAPE_NAMES.length];
  const target = huntTarget(level);
  // the smallest size of this shape that holds the target, then trim the few extra edge cells
  let span = 2, cells = cellsFor(shape, span);
  while (cells.length < target) { span += 0.05; cells = cellsFor(shape, span); }
  if (cells.length > target) {
    const nb = (a) => cells.reduce((k, b) => k + (b !== a && Math.hypot(a.cx - b.cx, a.cy - b.cy) < W * 1.05 ? 1 : 0), 0);
    const ranked = cells.map((c) => ({ c, k: nb(c), r: Math.hypot(c.cx, c.cy) }))
      .sort((a, b) => a.k - b.k || b.r - a.r || a.c.cy - b.c.cy || a.c.cx - b.c.cx);
    const drop = new Set(ranked.slice(0, cells.length - target).map((x) => x.c));
    cells = cells.filter((c) => !drop.has(c));
  }
  const nums = shuffle(cells.map((_, i) => i + 1), rand);
  cells.forEach((cell, i) => { cell.n = nums[i]; });
  return { shape, cells, R, total: cells.length };
}

export function hexPath(cx, cy, R) {
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    pts.push(`${(cx + R * Math.cos(a)).toFixed(3)},${(cy + R * Math.sin(a)).toFixed(3)}`);
  }
  return pts.join(' ');
}
