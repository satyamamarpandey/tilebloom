// One Path (DESIGN-v5 §6.2): the stored path of every board is a solution, and the tap rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path, { build, buildDaily, bandOf, valid, run, step, hamiltonian, makeBoard } from '../www/js/games/path.js';
import { mulberry32 } from '../www/js/rng.js';
import { addDays, HEAD } from '../www/js/progress.js';

const adj = (g, a, b) => Math.abs(a - b) === g || (Math.abs(a - b) === 1 && Math.floor(a / g) === Math.floor(b / g));
function checkBoard(b, where) {
  const { g, sol, dots, walls } = b;
  assert.equal(sol.length, g * g, `${where}: every square`);
  assert.equal(new Set(sol).size, g * g, `${where}: once each`);
  for (let i = 1; i < sol.length; i++) assert.ok(adj(g, sol[i - 1], sol[i]), `${where}: step ${i}`);
  assert.equal(dots[0], sol[0], `${where}: 1 is the start`);
  assert.equal(dots[dots.length - 1], sol[sol.length - 1], `${where}: the last number is the end`);
  const order = dots.map((d) => sol.indexOf(d));
  assert.deepEqual(order, order.slice().sort((a, c) => a - c), `${where}: numbers in order`);
  const used = new Set(sol.slice(1).map((c, i) => [sol[i], c].sort((x, y) => x - y).join('-')));
  for (const [a, c] of walls) { assert.ok(adj(g, a, c), `${where}: a wall between neighbours`); assert.ok(!used.has(`${a}-${c}`), `${where}: no wall on the path`); }
  assert.equal(valid(b, sol).ok, true, `${where}: valid`);
}
function checkSpec(s, where) {
  for (const b of s.boards) {
    checkBoard(b, where);
    assert.equal(b.dots.length, s.nDots, `${where}: numbers`);
    assert.equal(b.walls.length, s.nWalls, `${where}: walls`);
  }
}

test('the table of §6.2', () => {
  assert.deepEqual([1, 7, 8, 14, 15, 24, 25, 49, 50, 99, 100, 149, 150, 200].map((e) => { const b = bandOf(e); return [b.g, b.boards, b.dots, b.walls, b.clock]; }),
    [[4, 2, 5, 0, 90], [4, 2, 5, 0, 90], [4, 2, 5, 0, 90], [5, 2, 5, 0, 93], [5, 2, 5, 0, 91], [5, 1, 4, 2, 50], [5, 1, 4, 3, 60], [5, 1, 4, 5, 50],
      [6, 1, 6, 4, 110], [6, 1, 5, 6, 90], [6, 1, 4, 6, 100], [6, 1, 4, 8, 85], [6, 1, 3, 8, 90], [6, 1, 3, 10, 77]]);
  // 5.1: level n plays band e = n + HEAD, so level 1 is already a 5×5 with two boards
  assert.deepEqual([build(1).g, build(1).boards.length, build(1).nDots, build(1).timeMs], [5, 2, 6, 100000]);
});

test('levels 1–200 at shifts −7, 0, +5 and 400 daily boards: the stored path solves each board', () => {
  for (let n = 1; n <= 200; n++) for (const sh of [-7, 0, 5]) checkSpec(build(n, sh), `level ${n} shift ${sh}`);
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const k = addDays('2026-12-14', i), s = buildDaily(k); checkSpec(s, k); seen.add(JSON.stringify(s.boards)); }
  assert.ok(seen.size > 390);
});

test('hamiltonian paths vary with the seed and cover the grid', () => {
  const a = hamiltonian(mulberry32(1), 6), b = hamiltonian(mulberry32(2), 6);
  assert.notDeepEqual(a, b);
  assert.equal(new Set(a).size, 36);
});

test('valid rejects a skipped square, a crossed wall and numbers out of order', () => {
  const b = makeBoard(mulberry32(7), 4, 4, 2);
  const s = b.sol;
  assert.deepEqual(valid(b, s.slice(0, 5)), { ok: false, covered: 5, nextDot: valid(b, s.slice(0, 5)).nextDot });
  assert.equal(valid(b, s.slice(0, 5)).ok, false, 'not every square yet');
  const skip = s.slice(0, 3).concat(s.slice(4));
  assert.equal(valid(b, skip).ok, false, 'a skipped square');
  // a wall on an edge the line uses
  const walled = { ...b, walls: [[Math.min(s[0], s[1]), Math.max(s[0], s[1])]] };
  assert.equal(valid(walled, s).ok, false, 'a crossed wall');
  // swap two numbers' order
  const swapped = { ...b, dots: [b.dots[0], b.dots[2], b.dots[1], b.dots[3]] };
  assert.equal(valid(swapped, s).ok, false, 'numbers out of order');
});

test('run: straight runs, blocked runs, cut back', () => {
  // a 4×4 with 1 at the top left and 2 at the bottom left; a wall under square 5
  const b = { g: 4, dots: [0, 12, 3], walls: [[5, 9]], sol: [] };
  assert.deepEqual(run(b, [0], 2), [0, 1, 2], 'straight along the row');
  assert.deepEqual(run(b, [0, 1, 2], 1), [0, 1], 'tap on the line cuts back');
  assert.equal(run(b, [0], 5), null, 'not in line with the end');
  assert.equal(step(b, [0], 5).error, 'Pick a square in line with the end');
  assert.equal(step(b, [0, 1], 9).error, 'A wall is in the way');
  assert.equal(step(b, [0, 1, 2, 6, 5, 4], 0).error, undefined, 'cut back to the start');
  assert.equal(step(b, [0, 1, 5, 4], 0).line.length, 1);
  assert.equal(step(b, [0], 3).error, 'Next is 2', 'the run would pass 3 before 2');
  assert.equal(step({ ...b, dots: [0, 3] }, [0], 3).error, 'Save 2 for the end');
  assert.equal(step(b, [0, 4, 5, 1], 2).line.length, 5, 'one step over');
  assert.equal(step(b, [0, 4, 5, 6, 2, 1], 0).line.length, 1);
  assert.equal(step(b, [0, 1, 2, 6, 5, 4], 8).line.length, 7);
  assert.equal(step(b, [0, 4], 6).error, undefined);
  assert.equal(step({ ...b, dots: [0, 12, 2, 3] }, [0], 2).error, 'Next is 2');
  assert.equal(step(b, [0, 1, 5, 4], 6).error, 'That square is taken');
  assert.equal(step(b, [], 5).error, 'Start on 1');
});

test('below 1 and the floor: 6 numbers from b 2, 8 from b 4, one board from b 2, a 3×3 with 5 numbers from b 6', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => build(1, -k).nDots), [6, 5, 6, 6, 8, 8, 5, 5]);
  assert.deepEqual([0, 1, 2].map((k) => build(1, -k).boards.length), [2, 2, 1]);
  const f = build(1, -7);
  assert.equal(f.g, 3);
  assert.equal(f.boards.length, 1);
  assert.equal(f.boards[0].dots.length, 5);
});

test('bosses, feats, practice and help', () => {
  assert.equal(build(10).nDots, bandOf(10 + HEAD).dots - 1);
  assert.equal(build(30).nWalls, bandOf(30 + HEAD).walls + 2);
  assert.deepEqual(build(1, -1).feats, []);
  assert.deepEqual(build(3).feats, ['five']);
  assert.deepEqual(build(30).feats, ['five', 'walls']);
  assert.deepEqual(build(60).feats, ['six', 'walls']);
  for (const k of ['five', 'six', 'walls']) assert.ok(path.feats[k]);
  const p = path.practice();
  assert.equal(p.practice, true);
  assert.equal(p.g, 3);
  assert.equal(p.boards[0].dots.length, 4);
  assert.equal(path.help.steps[2].text, '3 stars: no hint and at most one fresh start.');
  assert.deepEqual(JSON.parse(JSON.stringify(build(77))), build(77));
});
