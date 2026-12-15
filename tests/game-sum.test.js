// Math Rush (DESIGN-v4 §6.3, was Sum Sprint): nine tiers on the effective level, + − × ÷, missing
// numbers, two steps, "which sign", order of operations, typed answers, percent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sum, { build, practice, evaluate, tierFor, signWorks, TIER_E, SIGNS, featsFor } from '../www/js/games/sum.js';
import { effLevel } from '../www/js/progress.js';

const NS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];

test('sum: module shape, deterministic and JSON-serialisable', () => {
  assert.equal(sum.id, 'sum');
  assert.equal(sum.name, 'Math Rush');
  assert.equal(sum.skill, 'speed');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof sum[k], 'function', k);
  for (const n of NS) {
    const spec = build(n);
    assert.deepEqual(spec, build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(spec)), spec, `level ${n} JSON`);
    assert.equal(spec.trials.length, spec.boss ? 25 : 20);
    assert.ok(spec.deadlineMs > 0);
    assert.ok(Array.isArray(spec.feats));
  }
});

test('sum: tiers by effective level, the table', () => {
  assert.deepEqual(TIER_E, [1, 4, 8, 15, 25, 40, 60, 80, 120]);
  const row = (n) => { const s = build(n); return [s.tier, s.deadlineMs, s.trials.filter((t) => t.typed).length]; };
  // 5.1: level n plays e = n + HEAD, so level 1 already mixes + − × ÷
  assert.deepEqual(row(1), [3, 5003, 0]);
  assert.deepEqual(row(4), [3, 4907, 0]);
  assert.deepEqual(row(10), [4, 4735, 0]);
  assert.deepEqual(row(25), [5, 4399, 0]);
  assert.deepEqual(row(50), [6, 4043, 0]);
  assert.deepEqual(row(100), [8, 3714, 5]);
  assert.deepEqual(row(200), [9, 3455, 13]);
  for (let e = 1; e <= 200; e++) assert.ok(tierFor(e + 1) >= tierFor(e));
  for (const n of [1, 30, 77, 150]) for (const sh of [-5, 5]) assert.equal(build(n, sh).tier, tierFor(effLevel(n, sh)));
  // ×/÷ from tier 2/3
  assert.ok(build(1).trials.some((t) => t.text.includes('×')));
  assert.ok(build(1).trials.some((t) => t.text.includes('÷')));
  assert.deepEqual(featsFor(9), ['mul', 'div', 'table', 'missing', 'twostep', 'sign', 'order', 'typed', 'percent']);
  for (const k of featsFor(9)) assert.ok(sum.feats[k], k);
});

test('sum: every trial 1..200 at shifts −5, 0, 5 is right by the independent evaluator', () => {
  let signs = 0, typed = 0, orderAlt = 0;
  for (let n = 1; n <= 200; n++) {
    for (const sh of [-5, 0, 5]) {
      for (const tr of build(n, sh).trials) {
        const where = `level ${n}/${sh}: ${tr.text}`;
        assert.ok(tr.deadlineMs > 0, where);
        if (tr.sign) {
          signs++;
          assert.deepEqual(signWorks(tr.a, tr.b, tr.c), [tr.answer], `${where}: exactly one sign works`);
          assert.deepEqual(tr.options, SIGNS);
          assert.equal(tr.typed, false);
          continue;
        }
        assert.equal(evaluate(tr.text), tr.answer, where);
        assert.ok(Number.isInteger(tr.answer) && tr.answer >= 0, `${where}: whole and ≥ 0`);
        assert.ok(!/[*/]|(\d) - /.test(tr.text), `real glyphs: ${tr.text}`);
        if (tr.typed) { typed++; assert.equal(tr.options, null, `${where}: typed has no options`); continue; }
        const nOpt = build(n, sh).below >= 4 ? 3 : 4; // 5.0: 3 buttons from below 4 (§5.2)
        assert.equal(tr.options.length, nOpt);
        assert.equal(new Set(tr.options).size, nOpt, `${where}: distinct ${tr.options}`);
        assert.equal(tr.options.filter((v) => v === tr.answer).length, 1);
        assert.ok(tr.options.every((v) => Number.isInteger(v) && v >= 0));
        // order of operations: the left-to-right result is one of the options
        if (tr.steps === 3 && /[+−] \d+ [×÷]|[×÷] \d+ [+−]|\(/.test(tr.text) && tr.alt !== tr.answer && tr.alt >= 0 && Number.isInteger(tr.alt)) {
          orderAlt++;
          assert.ok(tr.options.includes(tr.alt), `${where}: distractor ${tr.alt} in ${tr.options}`);
        }
      }
    }
  }
  assert.ok(signs > 100 && typed > 100 && orderAlt > 100, `${signs} sign, ${typed} typed, ${orderAlt} order trials`);
});

test('sum: division is exact; evaluate handles brackets, precedence, percent and squares', () => {
  for (let n = 1; n <= 200; n++) {
    for (const tr of build(n).trials) {
      const m = tr.text.match(/^(\d+) ÷ (\d+) = \?$/);
      if (m) assert.equal(+m[1] % +m[2], 0, tr.text);
    }
  }
  assert.equal(evaluate('(8 + 4) × 6 = ?'), 72);
  assert.equal(evaluate('8 + 4 × 6 = ?'), 32);
  assert.equal(evaluate('30 − 4 × 5 = ?'), 10);
  assert.equal(evaluate('6 × 7 − 12 ÷ 4 = ?'), 39);
  assert.equal(evaluate('25% of 240 = ?'), 60);
  assert.equal(evaluate('13² = ?'), 169);
  assert.equal(evaluate('? × 7 = 56'), 8);
  assert.equal(evaluate('45 − ? = 17'), 28);
  assert.equal(evaluate('? ÷ 4 = 9'), 36);
});

test('sum: deadlines stretch for two and three steps and typed answers', () => {
  const s = build(200);
  for (const tr of s.trials) {
    let want = s.deadlineMs * (tr.steps >= 3 ? 1.7 : tr.steps === 2 ? 1.35 : 1) + (tr.typed ? 2500 : 0);
    assert.equal(tr.deadlineMs, Math.round(want));
  }
  // typed trials come last (the final 5 in tier 8, the second half in tier 9)
  const t8 = build(100).trials.map((t) => t.typed);
  assert.deepEqual(t8.slice(-5), [true, true, true, true, true]);
  assert.ok(t8.slice(0, -5).every((x) => !x));
});

test('sum: practice is three untimed sums', () => {
  const p = practice();
  assert.equal(p.practice, true);
  assert.ok(p.untimed);
  assert.equal(p.trials.length, 3);
  for (const tr of p.trials) assert.equal(evaluate(tr.text), tr.answer);
});
