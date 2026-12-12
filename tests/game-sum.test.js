import { test } from 'node:test';
import assert from 'node:assert/strict';
import sum, { evaluate } from '../www/js/games/sum.js';

const NS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const avg = (a, b, f) => { let s = 0; for (let n = a; n <= b; n++) s += f(sum.build(n)); return s / (b - a + 1); };

test('sum: build is deterministic and JSON-serialisable', () => {
  for (const n of NS) {
    const spec = sum.build(n);
    assert.deepEqual(spec, sum.build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(spec)), spec, `level ${n} JSON`);
    assert.equal(spec.id, 'sum');
    assert.equal(spec.trials.length, spec.boss ? 25 : 20);
    assert.ok(spec.deadlineMs > 0);
    assert.ok('news' in spec);
  }
});

test('sum: evaluator agrees, options are valid', () => {
  for (let n = 1; n <= 300; n++) {
    for (const tr of sum.build(n).trials) {
      assert.equal(evaluate(tr.text), tr.answer, `level ${n}: ${tr.text}`);
      assert.ok(Number.isInteger(tr.answer) && tr.answer >= 0 && tr.answer <= 999);
      assert.equal(tr.options.length, 4);
      assert.equal(new Set(tr.options).size, 4, `distinct ${tr.options}`);
      assert.equal(tr.options.filter((v) => v === tr.answer).length, 1);
      assert.ok(tr.options.every((v) => Number.isInteger(v) && v >= 0));
      assert.ok(!/[*/]|(\d) - /.test(tr.text), `real glyphs: ${tr.text}`);
    }
  }
});

test('sum: evaluate handles every form', () => {
  assert.equal(evaluate('17 + 8 = ?'), 25);
  assert.equal(evaluate('20 − 7 = ?'), 13);
  assert.equal(evaluate('7 × 8 + 5 = ?'), 61);
  assert.equal(evaluate('40 + 12 − 30 = ?'), 22);
  assert.equal(evaluate('56 ÷ 7 = ?'), 8);
  assert.equal(evaluate('? × 7 = 56'), 8);
  assert.equal(evaluate('45 − ? = 12'), 33);
});

test('sum: deadline falls and tier rises on average', () => {
  const dl = [[1, 20], [41, 60], [121, 140]].map(([a, b]) => avg(a, b, (s) => s.deadlineMs));
  const tier = [[1, 20], [41, 60], [121, 140]].map(([a, b]) => avg(a, b, (s) => s.tier));
  assert.ok(dl[0] > dl[1] && dl[1] > dl[2], `deadline ${dl}`);
  assert.ok(tier[0] < tier[1] && tier[1] < tier[2], `tier ${tier}`);
});

test('sum: news only on the first level of each tier', () => {
  const withNews = [];
  for (let n = 1; n <= 200; n++) if (sum.build(n).news) withNews.push(n);
  assert.deepEqual(withNews, [10, 21, 38, 65]); // level 1 is tier 2 since 3.3.0: no news there
});
