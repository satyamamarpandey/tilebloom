import { test } from 'node:test';
import assert from 'node:assert/strict';
import odd, { build, glyphSvg, shapeKey, cellGlyph, tierFor, petal, leaf, gap } from '../www/js/games/odd.js';
import { trend as trendE, curve as curveE, timeScale as timeScaleE, effLevel } from '../www/js/progress.js';
// the curve a level plays at (5.1: level n is effective level n + HEAD)
const trend = (n) => trendE(effLevel(n)), curve = (n) => curveE(effLevel(n)), timeScale = (n) => timeScaleE(effLevel(n));

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;

test('module contract', () => {
  assert.equal(odd.id, 'odd');
  assert.equal(odd.name, 'Odd Bloom');
  assert.equal(odd.skill, 'attention');
});

test('deterministic and JSON round-trips', () => {
  for (const n of LEVELS) {
    const s = build(n);
    assert.deepEqual(s, build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} json`);
    assert.equal(s.trials.length, n % 10 === 0 ? 15 : 12);
  }
});

test('exactly one index differs, in shape, and the answer is that index', () => {
  for (const n of [...LEVELS, ...range(1, 150)]) {
    const s = build(n);
    for (const tr of s.trials) {
      const cells = tr.rows * tr.cols;
      assert.equal(tr.noise.length, cells);
      assert.ok(tr.oddIndex >= 0 && tr.oddIndex < cells);
      assert.equal(tr.answer, tr.oddIndex);
      const keys = range(0, cells - 1).map((i) => shapeKey(cellGlyph(tr, i)));
      const differing = keys.map((k, i) => (k !== shapeKey(tr.base) ? i : -1)).filter((i) => i >= 0);
      assert.deepEqual(differing, [tr.oddIndex], `level ${n}`);
      // shape parameters differ, not only tint (tint/size live only in noise)
      assert.notEqual(shapeKey(tr.odd), shapeKey(tr.base));
      assert.ok(!('tint' in tr.odd) && !('tint' in tr.base));
      assert.notEqual(glyphSvg(tr.odd), glyphSvg(tr.base));
    }
  }
});

test('tier table: grid size and difference kinds', () => {
  for (let n = 1; n <= 300; n++) {
    const s = build(n), t = trend(n);
    const size = t < 0.2 ? 3 : t < 0.4 ? 4 : t < 0.65 ? 5 : 6;
    assert.equal(tierFor(t).size, size);
    for (const tr of s.trials) {
      assert.equal(tr.rows, size); assert.equal(tr.cols, size);
      const { base: b, odd: o } = tr;
      assert.equal(b.f, o.f);
      const da = (x, y) => { const d = Math.abs(x - y) % 360; return Math.min(d, 360 - d); };
      if (size === 3) assert.ok(b.f === 'petal' && o.n === b.n + 2 && o.dot === b.dot);
      if (size === 4) assert.ok((b.f === 'petal' && o.n === b.n + 1) || (b.f === 'gap' && da(b.angle, o.angle) === 90));
      if (size === 5) {
        assert.ok((b.f === 'leaf' && o.mirrored !== b.mirrored && o.angle === b.angle)
          || (b.f === 'gap' && da(b.angle, o.angle) === 45) || (b.f === 'petal' && b.dot && !o.dot && b.n === o.n));
      }
      if (size === 6) {
        assert.ok((b.f === 'leaf' && da(b.angle, o.angle) === 20 && o.mirrored === b.mirrored)
          || (b.f === 'gap' && da(b.angle, o.angle) === 30) || (b.f === 'petal' && b.n >= 7 && o.n === b.n + 1));
      }
    }
  }
});

test('noise from t >= 0.50 only, rotation from t >= 0.80', () => {
  for (const n of [1, 30, 34, 35, 60, 97, 98, 250]) {
    const s = build(n), t = trend(n);
    const noisy = s.trials.some((tr) => tr.noise.some((z) => z.s !== 1 || z.tint !== 0));
    assert.equal(noisy, t >= 0.5, `noise at ${n}`);
    for (const tr of s.trials) for (const z of tr.noise) assert.ok(z.s >= 0.9 && z.s <= 1.1 && [0, 1, 2].includes(z.tint));
    assert.equal(s.rotate, t >= 0.8);
  }
});

test('grid cells rise and the deadline falls across windows', () => {
  const cells = (a, b) => avg(range(a, b).map((n) => { const tr = build(n).trials[0]; return tr.rows * tr.cols; }));
  // 5.1: with the head start the grids reach 6 × 6 by about level 40
  assert.ok(cells(1, 20) < cells(21, 40) && cells(21, 40) < cells(41, 60));
  for (const n of LEVELS) assert.ok(Math.abs(build(n).deadlineMs - (7000 - 3500 * curve(n)) * timeScale(n)) < 1e-9);
});

test('glyphSvg is pure and parametric', () => {
  for (const g of [petal(5, true), petal(9, false), leaf(30, false), leaf(30, true), gap(0), gap(90)]) {
    const a = glyphSvg(g);
    assert.equal(a, glyphSvg(g));
    assert.match(a, /^<svg[^>]*viewBox="-50 -50 100 100"/);
  }
  assert.notEqual(glyphSvg(leaf(30, false)), glyphSvg(leaf(30, true)));
  assert.equal((glyphSvg(petal(7, false)).match(/<ellipse/g) || []).length, 7);
});
