// Twin Turn (DESIGN-v3.3 §2.4): shape helpers, one twin per trial, tiers and deadlines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import twin, { build, canon, mirror, isChiral, connected, normalise, rotate90, TIERS, tierFor, topShare } from '../www/js/games/twin.js';
import { trend as trendE, effLevel } from '../www/js/progress.js';
// the curve a level plays at (5.1: level n is effective level n + HEAD)
const trend = (n) => trendE(effLevel(n));

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SPECS = range(1, 220).map((n) => build(n));
const L = [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0]];
const T = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 1, 0]];

test('twin: module contract, deterministic and JSON-serialisable', () => {
  assert.equal(twin.id, 'twin');
  assert.equal(twin.name, 'Twin Turn');
  assert.equal(twin.skill, 'logic');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof twin[k], 'function');
  for (const n of [1, 10, 54, 200, 1000]) {
    const s = build(n);
    assert.deepEqual(s, build(n));
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.equal(s.trials.length, s.boss ? 12 : 10);
  }
});

test('twin: canon, mirror, isChiral', () => {
  assert.equal(canon(L), canon(rotate90(L)));
  assert.equal(canon(L), canon(rotate90(rotate90(rotate90(L)))));
  assert.notEqual(canon(L), canon(mirror(L)));
  assert.ok(isChiral(L));
  assert.ok(!isChiral(T));
  assert.ok(connected(L) && !connected([[0, 0, 0], [2, 0, 0]]));
  // hollow marks count
  const H = L.map((c, i) => [c[0], c[1], i === 0 ? 1 : 0]);
  assert.notEqual(canon(H), canon(L));
  assert.equal(canon(H), canon(rotate90(H)));
  assert.deepEqual(normalise([[3, 4, 0], [4, 4, 0]]), [[0, 0, 0], [1, 0, 0]]);
});

test('twin: exactly one option is the target turned; all options differ; shapes connected', () => {
  for (const s of SPECS) {
    for (const tr of s.trials) {
      const where = `level ${s.level} tier ${tr.tier}`;
      const target = canon(tr.cells);
      assert.ok(connected(tr.cells), where);
      if (tr.tier >= 2) assert.ok(isChiral(tr.cells), `${where}: chiral`);
      assert.equal(tr.options.length, 4);
      const twins = tr.options.map((o, i) => (canon(o.cells) === target ? i : -1)).filter((i) => i >= 0);
      assert.deepEqual(twins, [tr.answer], where);
      assert.equal(new Set(tr.options.map((o) => canon(o.cells))).size, 4, `${where}: options differ`);
      for (const o of tr.options) {
        assert.ok(connected(o.cells), where);
        assert.equal(o.angle % TIERS[tr.tier].step, 0, where);
        assert.equal(o.cells.length, tr.cells.length, where);
      }
      assert.notEqual(tr.options[tr.answer].angle % 360, tr.angle % 360, `${where}: twin is turned`);
      const T6 = TIERS[tr.tier];
      assert.ok(tr.cells.length >= T6.cells[0] && tr.cells.length <= T6.cells[1]);
      assert.equal(tr.cells.filter((c) => c[2]).length, T6.hollow);
      if (!T6.turnTarget) assert.equal(tr.angle, 0);
      // mirror images are wrong options from tier 2
      if (tr.tier >= 2) assert.ok(tr.options.some((o) => canon(o.cells) === canon(mirror(tr.cells))), `${where}: has a mirror`);
    }
    assert.ok(s.trials.every((tr) => tr.tier === s.tier || tr.tier === Math.max(1, s.tier - 1)));
  }
});

test('twin: tiers and the measured table (§2.4)', () => {
  // 5.1: level 1 is e 9, in tier 2 (five blocks); tier 1 is only reached below level 1
  const first = (tier) => SPECS.find((s) => s.tier === tier).level;
  assert.deepEqual([2, 3, 4, 5, 6].map(first), [1, 5, 18, 46, 74]);
  assert.equal(build(1, -4).tier, 1);
  for (const s of SPECS) assert.equal(s.tier, tierFor(trend(s.level)));
  const row = (n) => { const s = build(n); return [s.tier, Math.round(s.pTop * 100 + 1e-6) / 100, +(s.deadlineMs / 1000).toFixed(1), s.trials.length]; };
  assert.deepEqual(row(1), [2, 0.68, 7.8, 10]);
  assert.deepEqual(row(10), [3, 0.7, 6.6, 12]);
  assert.deepEqual(row(25), [4, 0.66, 6.7, 10]);
  assert.deepEqual(row(50), [5, 0.64, 5.4, 12]);
  assert.deepEqual(row(100), [6, 0.69, 4.8, 12]);
  assert.deepEqual(row(200), [6, 1, 4.5, 12]);
  assert.equal(topShare(200), 1);
  assert.deepEqual(SPECS.filter((s, i) => s.level <= 200 && s.feats.length > (i ? SPECS[i - 1].feats.length : 0)).map((s) => s.level), [1, 5, 18, 46, 74]);
});
