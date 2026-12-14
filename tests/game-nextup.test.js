import { test } from 'node:test';
import assert from 'node:assert/strict';
import nextup, { fits } from '../www/js/games/nextup.js';

const NS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const avg = (a, b, f) => { let s = 0; for (let n = a; n <= b; n++) s += f(nextup.build(n)); return s / (b - a + 1); };

test('nextup: build is deterministic and JSON-serialisable', () => {
  for (const n of NS) {
    const spec = nextup.build(n);
    assert.deepEqual(spec, nextup.build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(spec)), spec, `level ${n} JSON`);
    assert.equal(spec.id, 'nextup');
    assert.equal(spec.trials.length, spec.boss ? 12 : 10);
    assert.ok(spec.deadlineMs > 0);
    assert.ok(Array.isArray(spec.feats));
  }
});

test('nextup: gap is unique, options valid, values in range', () => {
  for (const n of [...NS, ...Array.from({ length: 40 }, (_, i) => 60 + i * 3)]) {
    for (const tr of nextup.build(n).trials) {
      assert.equal(tr.terms[tr.gapIndex], null);
      assert.equal(tr.terms.filter((v) => v === null).length, 1);
      assert.ok([4, 5, 6].includes(tr.terms.length));
      assert.deepEqual(fits(tr.terms, tr.gapIndex), [tr.answer], `level ${n} ${tr.family} ${tr.terms}`);
      for (const v of [...tr.terms.filter((x) => x !== null), tr.answer, ...tr.options]) {
        assert.ok(Number.isInteger(v) && v >= 0 && v <= 999, `value ${v}`);
      }
      assert.equal(tr.options.length, 4);
      assert.equal(new Set(tr.options).size, 4);
      assert.equal(tr.options.filter((v) => v === tr.answer).length, 1);
    }
  }
});

test('nextup: fits finds ambiguity', () => {
  // 1, 2, 4, ? could double (8) or grow its steps by one (7)
  assert.deepEqual(fits([1, 2, 4, null], 3), [7, 8]);
  assert.deepEqual(fits([3, 6, 9, null], 3), [12]);
});

test('nextup: tier rises and deadline falls on average', () => {
  const tier = [[1, 20], [41, 60], [121, 140]].map(([a, b]) => avg(a, b, (s) => s.tier));
  const dl = [[1, 20], [41, 60], [121, 140]].map(([a, b]) => avg(a, b, (s) => s.deadlineMs));
  assert.ok(tier[0] < tier[1] && tier[1] < tier[2], `tier ${tier}`);
  assert.ok(dl[0] > dl[1] && dl[1] > dl[2], `deadline ${dl}`);
});

// DESIGN-v5 §5.5: the hint shows the step between each pair of shown neighbours
import { steps as nextupSteps } from '../www/js/games/nextup.js';
test('steps: "+3, +3, +3", skipping the gap', () => {
  assert.equal(nextupSteps([2, 5, 8, 11, null]), '+3, +3, +3');
  assert.equal(nextupSteps([9, 8, 7, null]), '−1, −1');
  assert.equal(nextupSteps([4, 9, null, 19]), '+5');
  assert.equal(nextupSteps([1, 3, 2, 4, null]), '+2, −1, +2');
});
