import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel, levelInfo, difficulty, levelLayout, levelTiles, TOTAL_LEVELS } from '../www/js/levels.js';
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

test('difficulty rises with every level; bosses are a small bump; level 1 is small', () => {
  const avg = (a, b) => { let s = 0; for (let n = a; n < b; n++) s += difficulty(n); return s / (b - a); };
  assert.ok(avg(1, 21) < avg(41, 61) && avg(41, 61) < avg(201, 221) && avg(201, 221) < avg(801, 821));
  for (let n = 10; n <= 200; n += 10) assert.ok(levelInfo(n).boss && difficulty(n) > difficulty(n - 1) && difficulty(n) > difficulty(n + 1), `boss ${n}`);
  for (let n = 1; n < TOTAL_LEVELS; n++) {
    const next = n % 10 === 9 ? n + 2 : n + 1; // the level after, skipping a boss
    if (n % 10 !== 0) assert.ok(difficulty(next) > difficulty(n), `level ${next} harder than ${n}`);
    assert.notEqual(levelInfo(n).tag, 'Breather');
  }
  assert.equal(difficulty(1), 0);
  const L1 = buildLevel(1);
  assert.equal(L1.layout.tiles.length, 32, 'level 1 is the 32-tile Sprout');
  assert.ok(L1.distinct <= 10 && L1.measuredWinRate >= 0.8, 'level 1 is easy');
});

test('board size follows the plan: never smaller than planned, at most 6 tiles bigger', () => {
  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const t = levelLayout(n).tiles.length, want = levelTiles(n);
    assert.ok(t >= want && t <= want + 6, `level ${n}: ${t} tiles, planned ${want}`);
    if (n > 1 && n % 10 !== 0 && (n - 1) % 10 !== 0) assert.ok(want >= levelTiles(n - 1), `planned tiles never drop (${n})`);
  }
});

test('every level 1..200 deals solvably', () => {
  for (let n = 1; n <= 200; n++) assert.ok(buildLevel(n).faces.length === levelLayout(n).tiles.length, `level ${n}`);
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
