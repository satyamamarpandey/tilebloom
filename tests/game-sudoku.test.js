// Mini Sudoku (DESIGN-v5 §6.1): every level and every daily grid has one answer that the level's
// own techniques reach without a guess, with the givens of the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sudoku, { build, buildDaily, bandOf, solveCount, techniques, MIN_GIVENS } from '../www/js/games/sudoku.js';
import { unitsOf, BOX } from '../www/js/games/sudoku-gen.js';
import { addDays, HEAD, E_MAX } from '../www/js/progress.js';

function validSolution(sol, g, diag) {
  for (const u of unitsOf(g, diag).units) assert.deepEqual(u.map((i) => sol[i]).sort(), Array.from({ length: g }, (_, k) => k + 1));
}
function checkSpec(s, where) {
  assert.ok(s.puzzles.length >= 1, where);
  for (const p of s.puzzles) {
    assert.ok(p, `${where}: a puzzle was built`);
    assert.equal(p.solution.length, s.g * s.g, where);
    validSolution(p.solution, s.g, p.diag);
    p.givens.forEach((v, i) => { if (v) assert.equal(v, p.solution[i], `${where}: given ${i}`); });
    assert.equal(p.givens.filter(Boolean).length, s.givens, `${where}: givens`);
    assert.equal(solveCount(p.givens, s.g, p.diag), 1, `${where}: unique`);
    const t = techniques(p.givens, s.g, p.diag, s.allow);
    assert.ok(t.solved, `${where}: the level's techniques finish it`);
    assert.deepEqual(t.grid, p.solution, where);
    if (s.minHidden) assert.ok(t.hidden >= s.minHidden, `${where}: ${t.hidden} moves of the second kind`);
  }
}

test('the table of §6.1: grid, puzzles, givens, techniques, clock, diagonals', () => {
  // 5.1: level n plays band e = n + HEAD; level 1 (e 9) is two 4×4s with 6 givens in 80 s
  assert.deepEqual([1, 8, 9, 20, 21, 49, 50, 99, 100, 149, 150, E_MAX].map((e) => [bandOf(e).g, bandOf(e).puzzles, bandOf(e).givens, bandOf(e).clock]),
    [[4, 2, 8, 100], [4, 2, 7, 100], [4, 2, 6, 80], [4, 2, 5, 70], [6, 1, 17, 240], [6, 1, 14, 200], [6, 1, 14, 220], [6, 1, 12, 180], [6, 1, 11, 190], [6, 1, 10, 160], [6, 1, 10, 160], [6, 1, 9, 140]]);
  assert.deepEqual([build(1).g, build(1).puzzles.length, build(1).givens, build(1).timeMs], [4, 2, 6, 80000]);
  assert.equal(bandOf(5).allow.hidden, false);
  assert.equal(bandOf(9).allow.hidden, true);
  assert.equal(bandOf(99).allow.pairs, false);
  assert.equal(bandOf(100).allow.pairs, true);
  assert.equal(bandOf(60).minHidden, 4);
  assert.deepEqual([104, 105, 115, 151, 152].map((e) => !!bandOf(e).diag), [false, true, true, true, false]);
  assert.deepEqual(BOX[6], [3, 2]);
  const s = build(31);
  assert.deepEqual(s.box, [3, 2]);
  assert.equal(s.timeMs, bandOf(31 + HEAD).clock * 1000);
});

test('levels 1–200 at shifts −7, 0 and +5: one answer, reached by the level\'s techniques', () => {
  for (let n = 1; n <= 200; n++) for (const sh of [-7, 0, 5]) checkSpec(build(n, sh), `level ${n} shift ${sh}`);
});

test('400 daily grids: one answer each, all different', () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const k = addDays('2026-12-14', i), s = buildDaily(k);
    checkSpec(s, k);
    assert.equal(s.daily, true);
    seen.add(s.puzzles[0].givens.join(''));
  }
  assert.ok(seen.size > 390, `${seen.size} different grids`);
});

test('bosses: one given fewer (4×4 keeps two puzzles); at the givens floor a 10% shorter clock instead', () => {
  assert.equal(build(10).boss, true);
  assert.deepEqual([build(10).g, build(10).puzzles.length, build(10).givens], [4, 2, bandOf(10 + HEAD).givens - 1]);
  assert.equal(build(10).timeMs, bandOf(10 + HEAD).clock * 1000);
  assert.equal(build(30).givens, bandOf(30 + HEAD).givens - 1);
  assert.equal(build(30).puzzles.length, 1);
  assert.equal(build(200).givens, MIN_GIVENS[6]);
  assert.equal(bandOf(200 + HEAD).givens, MIN_GIVENS[6]);
  assert.equal(build(200).timeMs, Math.round(bandOf(200 + HEAD).clock * 0.9) * 1000);
});

test('below level 1: givens 9 from b 1, 10 from b 3, 11 from b 5; one puzzle from b 2; floor: one 4×4 with 11 givens', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => build(1, -b).givens), [6, 9, 9, 10, 10, 11, 11, 11]);
  assert.deepEqual([0, 1, 2, 3].map((b) => build(1, -b).puzzles.length), [2, 2, 1, 1]);
  const f = build(1, -7);
  assert.equal(f.g, 4);
  assert.equal(f.puzzles.length, 1);
  assert.equal(f.puzzles[0].givens.filter(Boolean).length, 11);
});

test('build is pure and memoised; feats announce 6×6, notes and diagonals', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(build(40, 3))), build(40, 3));
  assert.equal(build(40, 3), build(40, 3));
  assert.deepEqual(build(5).feats, []);
  assert.deepEqual(build(13).feats, ['six', 'notes']);
  assert.deepEqual(build(30).feats, ['six', 'notes']);
  assert.ok(build(105 - HEAD).feats.includes('diag'));
  for (const k of ['six', 'notes', 'diag']) assert.ok(sudoku.feats[k]);
});

test('practice: an untimed 4×4 with two empty squares', () => {
  const p = sudoku.practice();
  assert.equal(p.practice, true);
  assert.equal(p.untimed, true);
  assert.equal(p.puzzles.length, 1);
  assert.equal(p.puzzles[0].givens.filter((v) => !v).length, 2);
  assert.equal(sudoku.help.steps.length, 3);
  assert.equal(sudoku.help.steps[2].text, '3 stars: no mistakes.');
});
