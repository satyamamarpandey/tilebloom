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

export function buildHunt(level) {
  const rand = mulberry32(hashString('hunt' + level));
  const shape = SHAPE_NAMES[(level - 1) % SHAPE_NAMES.length];
  const span = Math.min(4 + Math.floor((level - 1) / 2), 8); // cells across the radius
  const R = 1, w = Math.sqrt(3) * R;
  const cells = [];
  for (let r = -span - 2; r <= span + 2; r++) {
    for (let c = -span - 2; c <= span + 2; c++) {
      const cx = c * w + (Math.abs(r) % 2 ? w / 2 : 0), cy = r * 1.5 * R;
      const nx = cx / (span * w * 0.98), ny = cy / (span * 1.5 * 0.98);
      if (SHAPES[shape](nx, ny)) cells.push({ cx, cy });
    }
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
