import { test } from 'node:test';
import assert from 'node:assert/strict';
import glow, { build, gridFor, rotateIndex, maxCells } from '../www/js/games/glow.js';
import { trend } from '../www/js/progress.js';

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('module contract', () => {
  assert.equal(glow.id, 'glow');
  assert.equal(glow.name, 'Glow Grid');
  assert.equal(glow.skill, 'memory');
  assert.equal(typeof glow.build, 'function');
  assert.equal(typeof glow.mount, 'function');
});

test('determinism and JSON round-trip', () => {
  for (const n of LEVELS) {
    const s = build(n);
    assert.deepEqual(s, build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} JSON`);
    assert.equal(s.level, n);
    assert.equal(s.rounds.length, n % 10 === 0 ? 7 : 5);
  }
});

test('rounds: cells unique, in range, within cap; flicker cells disjoint', () => {
  for (const n of [...range(1, 300), 500, 999, 1000]) {
    const s = build(n);
    const cap = maxCells(s.g) + 1; // 3 × 3 allows 5 (3.1.0), larger grids floor(0.4·g²) + 1
    assert.equal(maxCells(s.g), s.g === 3 ? 4 : Math.floor(0.4 * s.g * s.g));
    for (const r of s.rounds) {
      assert.equal(new Set(r.cells).size, r.cells.length, `level ${n} unique`);
      assert.ok(r.cells.length >= 2 && r.cells.length <= cap, `level ${n} count ${r.cells.length} cap ${cap}`);
      for (const i of r.cells) assert.ok(Number.isInteger(i) && i >= 0 && i < s.g * s.g, `level ${n} range`);
      assert.ok(r.showMs > 0 && r.recallMs > 0);
      assert.equal(r.flicker.length, s.t >= 0.75 ? 2 : 0);
      for (const i of r.flicker) assert.ok(!r.cells.includes(i) && i >= 0 && i < s.g * s.g);
      assert.equal(r.turn !== 0, s.t >= 0.55);
    }
  }
});

test('cell counts rise on average across level windows', () => {
  const avg = (a, b) => {
    const xs = range(a, b).flatMap((n) => build(n).rounds.map((r) => r.cells.length));
    return xs.reduce((x, y) => x + y, 0) / xs.length;
  };
  const w1 = avg(1, 20), w2 = avg(41, 60), w3 = avg(121, 140);
  assert.ok(w1 < w2 && w2 < w3, `${w1} < ${w2} < ${w3}`);
});

test('grid size follows the trend thresholds', () => {
  for (const n of range(1, 400)) {
    const t = trend(n);
    const want = t < 0.20 ? 3 : t < 0.40 ? 4 : t < 0.65 ? 5 : 6;
    assert.equal(build(n).g, want, `level ${n}`);
    assert.equal(gridFor(t), want);
  }
  // 3.3.0 curve (DESIGN-v3.3 §4.1)
  assert.equal(build(3).g, 3);
  assert.equal(build(4).g, 4);
  assert.equal(build(16).g, 4);
  assert.equal(build(17).g, 5);
  assert.equal(build(44).g, 5);
  assert.equal(build(45).g, 6);
  assert.equal(build(1000).g, 6);
});

test('news appears on feature levels only', () => {
  for (const n of [4, 17, 31, 45, 65]) assert.ok(build(n).news, `level ${n}`);
  for (const n of [1, 2, 5, 16, 30, 32, 66, 81]) assert.equal(build(n).news, null, `level ${n}`);
});

test('rotateIndex is a quarter turn', () => {
  for (const g of [3, 4, 5, 6]) {
    const all = range(0, g * g - 1);
    const cw = all.map((i) => rotateIndex(i, g, 1));
    assert.equal(new Set(cw).size, g * g);
    assert.equal(rotateIndex(0, g, 1), g - 1); // top-left -> top-right
    for (const i of all) {
      assert.equal(rotateIndex(rotateIndex(i, g, 1), g, -1), i);
      let j = i;
      for (let k = 0; k < 4; k++) j = rotateIndex(j, g, 1);
      assert.equal(j, i);
    }
  }
});
