// Stepping Stones (DESIGN-v3.3 §2.3): stones, paths, features and timings by level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import stones, { build, pathLengths, placeOf, expected, stonesFor, COLS, ROWS } from '../www/js/games/stones.js';
import { trend, curve, firstLevelWith, HEAD } from '../www/js/progress.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SPECS = range(1, 250).map((n) => build(n));

test('stones: module contract, deterministic and JSON-serialisable', () => {
  assert.equal(stones.id, 'stones');
  assert.equal(stones.name, 'Stepping Stones');
  assert.equal(stones.skill, 'memory');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof stones[k], 'function');
  for (const n of [1, 10, 65, 200, 1000]) {
    const s = build(n);
    assert.deepEqual(s, build(n));
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.equal(s.rounds.length, s.boss ? 7 : 5);
    assert.ok(Array.isArray(s.feats));
  }
});

test('stones: N by level, paths valid, never longer than 8, no stone twice in a path', () => {
  // 5.1: thresholds are on the effective level e = level + HEAD; level 1 (e 9) has 7 stones
  const firstN = (n) => SPECS.find((s) => s.N === n)?.eff;
  assert.deepEqual([6, 7, 8, 9, 10].map(firstN), [undefined, 1 + HEAD, 13, 26, 54]);
  assert.equal(stonesFor(trend(1)), 6);
  for (const s of SPECS) {
    assert.equal(s.N, stonesFor(trend(s.eff)));
    assert.equal(s.stones.length, s.N);
    const lens = s.rounds.map((r) => r.path.length);
    assert.deepEqual(lens, pathLengths(s.d, s.rounds.length));
    for (let i = 1; i < lens.length; i++) assert.ok(lens[i] >= lens[i - 1], `level ${s.level} rising ${lens}`);
    for (const r of s.rounds) {
      assert.ok(r.path.length >= 3 && r.path.length <= 8 && r.path.length <= s.N);
      assert.equal(new Set(r.path).size, r.path.length);
      assert.ok(r.path.every((i) => i >= 0 && i < s.N));
      assert.equal(r.recallMs, Math.round((2 + r.path.length) * s.ts * 1000));
      for (const rp of r.ripples) assert.ok(!r.path.includes(rp.stone) && rp.step < r.path.length);
    }
  }
});

test('stones: places stay on the pond and apart (>= 64 px at a 304 px wide board)', () => {
  const cell = 304 / COLS;
  for (const s of SPECS) {
    for (const r of s.rounds) {
      for (const off of [r.offset, r.drift].filter(Boolean)) {
        const ps = s.stones.map((st) => placeOf(st, off));
        for (const p of ps) assert.ok(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1, `level ${s.level}`);
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
          const dx = (ps[i].x - ps[j].x) * COLS * cell, dy = (ps[i].y - ps[j].y) * ROWS * cell;
          assert.ok(Math.hypot(dx, dy) >= 64, `level ${s.level}: stones ${i},${j} ${Math.hypot(dx, dy)}`);
        }
      }
      if (r.drift) assert.ok(Math.max(Math.abs(r.drift[0] - r.offset[0]), Math.abs(r.drift[1] - r.offset[1])) === 1);
    }
  }
});

test('stones: features start where §2.3 says', () => {
  const first = (key) => SPECS.find((s) => s[key]).eff;
  assert.equal(first('reverse'), firstLevelWith(0.45));
  assert.equal(first('reverse'), 21);
  assert.equal(first('ripples'), 38);
  assert.equal(first('drifting'), 65);
  for (const s of SPECS) {
    if (!s.reverse) assert.ok(s.rounds.every((r) => !r.reverse));
    if (!s.ripples) assert.ok(s.rounds.every((r) => r.ripples.length === 0));
    else assert.ok(s.rounds.every((r) => r.ripples.length >= 1 && r.ripples.length <= 2));
    assert.ok(s.rounds.every((r) => !!r.drift === s.drifting));
  }
  const news = SPECS.filter((s, i) => s.feats.length > (i ? SPECS[i - 1].feats.length : 0)).map((s) => s.eff);
  assert.deepEqual(news, [21, 38, 65]);
  for (const k of build(200).feats) assert.ok(stones.feats[k], k);
  const reversed = SPECS.filter((s) => s.reverse).flatMap((s) => s.rounds).filter((r) => r.reverse).length;
  assert.ok(reversed > 100, `reverse rounds ${reversed}`);
  const r = { path: [3, 1, 4], reverse: true };
  assert.deepEqual(expected(r), [4, 1, 3]);
  assert.deepEqual(expected({ ...r, reverse: false }), [3, 1, 4]);
});

test('stones: measured table (§2.3)', () => {
  const row = (n) => { const s = build(n); return [s.N, s.rounds.length, s.rounds[0].path.length, s.rounds.at(-1).path.length, Math.round(s.stepMs)]; };
  assert.deepEqual(row(1), [7, 5, 3, 6, 625]);
  assert.deepEqual(build(1).rounds.map((r) => r.path.length), [3, 4, 4, 4, 6]);
  assert.deepEqual(row(10), [8, 7, 3, 6, 584]);
  assert.deepEqual(row(25), [9, 5, 4, 7, 533]);
  assert.deepEqual(row(50), [10, 7, 5, 8, 480]);
  assert.deepEqual(row(100), [10, 7, 5, 8, 431]);
  assert.deepEqual(row(200), [10, 7, 7, 8, 401]);
  // step time falls every level
  for (let n = 2; n <= 200; n++) assert.ok(build(n).stepMs < build(n - 1).stepMs || curve(n + HEAD) === curve(n + HEAD - 1));
});

test('stones: practice is untimed with short paths; shift changes difficulty, not the level', () => {
  const p = stones.practice();
  assert.equal(p.practice, true);
  assert.ok(p.rounds.every((r) => r.path.length === 3));
  const a = build(40, -10), c = build(40, 10);
  assert.ok(a.stepMs >= build(40).stepMs && build(40).stepMs >= c.stepMs);
  assert.equal(a.level, 40);
});
