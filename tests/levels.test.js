import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel, levelInfo, difficulty, TOTAL_LEVELS } from '../www/js/levels.js';
import { Game } from '../www/js/engine.js';
import { LAYOUTS, proceduralLayout } from '../www/js/layouts.js';
import { dealSolvable, pickGroups } from '../www/js/engine.js';
import { mulberry32 } from '../www/js/rng.js';

test('levels are deterministic', () => {
  for (const n of [1, 17, 250]) assert.deepEqual(buildLevel(n).faces, buildLevel(n).faces);
});

test('a sample of levels across the whole range can be cleared', () => {
  const sample = [1, 2, 3, 5, 9, 10, 12, 30, 47, 100, 150, 199, 333, 500, 999, 1500, TOTAL_LEVELS];
  for (const n of sample) {
    const L = buildLevel(n);
    const g = new Game(L.layout, L.faces);
    while (!g.isWon()) {
      const m = g.solveFirstMove(4000, 3000);
      assert.ok(m, `level ${n} solvable`);
      g.match(...m);
    }
  }
});

test('difficulty rises over time with a sawtooth', () => {
  const avg = (a, b) => { let s = 0; for (let n = a; n < b; n++) s += difficulty(n); return s / (b - a); };
  assert.ok(avg(1, 21) < avg(41, 61) && avg(41, 61) < avg(201, 221) && avg(201, 221) < avg(801, 821));
  for (let n = 10; n <= 200; n += 10) assert.ok(levelInfo(n).boss && difficulty(n) > difficulty(n - 1), `boss ${n}`);
  assert.ok(difficulty(5) < difficulty(4), 'breather after the first spike');
  assert.ok(difficulty(1) >= 0.2, 'first level is not trivial');
});

test('harder levels measure as harder for random play', () => {
  let early = 0, late = 0;
  for (let n = 1; n <= 10; n++) early += buildLevel(n).measuredWinRate;
  for (let n = 400; n <= 409; n++) late += buildLevel(n).measuredWinRate;
  assert.ok(late < early, `late ${late} early ${early}`);
});

test('generated boards are valid and dealable', () => {
  for (let s = 1; s <= 60; s++) {
    const r = mulberry32(s);
    const L = proceduralLayout(s, 40 + (s % 10) * 10, r);
    if (!L) continue;
    assert.equal(L.tiles.length % 2, 0);
    assert.equal(new Set(L.tiles.map((t) => `${t.x},${t.y},${t.z}`)).size, L.tiles.length);
    assert.ok(dealSolvable(L.tiles, pickGroups(L.tiles.length / 2, 20, r), r).solvable, `seed ${s}`);
  }
});

test('all named boards deal solvably', () => {
  for (const l of LAYOUTS) {
    const r = mulberry32(l.tiles.length);
    assert.ok(dealSolvable(l.tiles, pickGroups(l.tiles.length / 2, 30, r), r).solvable, l.id);
  }
});
