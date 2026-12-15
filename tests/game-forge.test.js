// Number Forge (DESIGN-v5 §6.5): the stored joins reach the target; the target is no shortcut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import forge, { build, buildDaily, join, joinWhy, reachable, solve, replay, bandOf, SIGNS } from '../www/js/games/forge.js';
import { addDays } from '../www/js/progress.js';

function checkBoard(b, s, where) {
  const { tiles, target, sol } = b;
  assert.equal(tiles.length, s.nTiles, `${where}: tiles`);
  assert.equal(sol.length, s.steps, `${where}: joins`);
  assert.ok(!tiles.includes(target), `${where}: the target is not a starting tile`);
  assert.ok(tiles.every((v) => Number.isInteger(v) && v >= 1 && v <= 100));
  // replay the stored joins with the public join()
  let t = tiles;
  for (const [i, op, j] of sol) {
    assert.ok(s.signs.includes(op), `${where}: sign ${op} allowed`);
    const n = join(t, i, op, j);
    assert.ok(n, `${where}: ${t[i]} ${op} ${t[j]} is allowed`);
    assert.equal(n.length, t.length - 1);
    t = n;
  }
  assert.ok(t.includes(target), `${where}: the joins make ${target}`);
  if (b.useAll) assert.deepEqual(t, [target], `${where}: every tile used`);
  if (s.steps >= 3) assert.equal(reachable(tiles, target, s.steps - 2, s.signs), false, `${where}: no shortcut`);
}
const checkSpec = (s, where) => s.boards.forEach((b, i) => checkBoard(b, s, `${where} #${i}`));

test('join(): whole numbers from 1 to 999, exact division, the second tile becomes the result', () => {
  assert.deepEqual(join([3, 5, 2], 0, '+', 1), [8, 2]);
  assert.deepEqual(join([3, 5, 2], 1, '×', 2), [3, 10]);
  assert.deepEqual(join([9, 3], 0, '÷', 1), [3]);
  assert.deepEqual(join([9, 3], 0, '−', 1), [6]);
  assert.equal(join([3, 9], 0, '−', 1), null, 'below 1');
  assert.equal(join([3, 3], 0, '−', 1), null, '0 is below 1');
  assert.equal(join([7, 2], 0, '÷', 1), null, 'not even');
  assert.equal(join([100, 75], 0, '×', 1), null, 'over 999');
  assert.equal(join([4, 5], 0, '+', 0), null, 'one tile with itself');
  assert.equal(joinWhy(7, '÷', 2).error, 'That does not divide evenly');
  assert.equal(joinWhy(2, '−', 5).error, 'That would go below 1');
  assert.equal(joinWhy(50, '×', 25).error, 'That would go over 999');
  assert.equal(reachable([2, 3, 5], 8, 1), true);
  assert.equal(reachable([2, 3, 5], 31, 2), false);
  assert.deepEqual(replay([2, 3, 5], solve([2, 3, 5], 25, 2)).at(-1).includes(25), true);
});

test('levels 1–200 at shifts −7 … +5 and 400 daily boards: the stored joins reach the target', () => {
  for (let n = 1; n <= 200; n++) for (let sh = -7; sh <= 5; sh++) checkSpec(build(n, sh), `level ${n} shift ${sh}`);
  for (let i = 0; i < 400; i++) { const k = addDays('2026-12-14', i); checkSpec(buildDaily(k), k); }
});

test('the table of §6.5 (5.1: level 1 is e 9 and needs ×; the clock is per board)', () => {
  assert.deepEqual([1, 8, 9, 16, 24, 25, 50, 75, 100, 150, 175].map((e) => { const b = bandOf(e); return [b.tiles, b.steps, b.signs, b.boards, b.clock]; }),
    [[4, 2, 2, 3, 50], [4, 2, 2, 3, 50], [5, 3, 3, 3, 55], [5, 3, 3, 3, 53], [5, 3, 3, 3, 50], [5, 3, 4, 2, 65], [5, 3, 4, 2, 70], [5, 4, 4, 2, 65], [6, 4, 4, 1, 100], [6, 4, 4, 1, 95], [6, 5, 4, 1, 86]]);
  for (const n of [1, 12, 33, 61, 111, 161]) {
    const s = build(n), b = bandOf(s.eff);
    for (const bd of s.boards) assert.ok(bd.target >= b.lo && bd.target <= b.hi, `level ${n}: target ${bd.target}`);
  }
  assert.deepEqual(build(1, -1).signs, ['+', '−']);
  assert.deepEqual(build(1).signs, ['+', '−', '×']);
  assert.deepEqual(build(30).signs, SIGNS);
  assert.equal(build(1).timeMs, 55000);
  assert.equal(build(1).perBoard, true);
  assert.equal(build(200).timeMs, Math.round(75000 * 0.9), 'a boss at the top: 10% less time');
  // six tiles from e 100: four small and two big
  for (const bd of build(120).boards) assert.equal(bd.tiles.filter((v) => v >= 25).length, 2);
  // levels 1–16 (e 9–24): five tiles, and no board can be made with + and − alone
  for (let n = 1; n <= 16; n++) for (const bd of build(n).boards) {
    assert.equal(bd.tiles.length, 5);
    assert.equal(reachable(bd.tiles, bd.target, 4, ['+', '−']), false, `level ${n}: ${bd.tiles} → ${bd.target} needs ×`);
    assert.ok(bd.sol.some(([, op]) => op === '×'), `level ${n}: the stored joins use ×`);
  }
});

test('levels ending in 5 from e 150: every tile must be used', () => {
  for (const n of [145, 155, 165, 175, 185, 195]) {
    const s = build(n);
    assert.equal(s.useAll, true);
    assert.equal(s.steps, 5);
    assert.ok(s.boards.every((b) => b.useAll));
    assert.ok(s.feats.includes('useAll'));
  }
  assert.equal(build(135).useAll, false, 'level 135 is e 143');
  assert.equal(build(156).useAll, false);
});

test('below 1 and the floor: 2 boards from b 2, one join from b 3, 3 tiles from b 5', () => {
  const at = (b) => build(1, -b);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b).boards.length), [3, 3, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b).steps), [3, 2, 2, 1, 1, 1, 1, 1]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b).nTiles), [5, 4, 4, 4, 4, 3, 3, 3]);
  const f = at(7);
  for (const b of f.boards) { assert.equal(b.tiles.length, 3); assert.equal(b.sol.length, 1); assert.ok(['+', '−'].includes(b.sol[0][1])); }
});

test('build is fast: under 20 ms a level on average', () => {
  const t0 = performance.now();
  for (let n = 1; n <= 200; n++) build(n, 0, `speed-${n}`);
  const avg = (performance.now() - t0) / 200;
  assert.ok(avg < 20, `${avg.toFixed(1)} ms`);
});

test('feats, practice, help, purity', () => {
  assert.deepEqual(build(1, -1).feats, []);
  assert.deepEqual(build(1).feats, ['times']);
  assert.deepEqual(build(30).feats, ['times', 'divide']);
  assert.deepEqual(build(155).feats, ['times', 'divide', 'six', 'useAll']);
  for (const k of ['times', 'divide', 'six', 'useAll']) assert.ok(forge.feats[k]);
  const p = forge.practice();
  assert.deepEqual(p.boards.map((b) => [b.tiles, b.target]), [[[2, 3, 5], 8]]);
  assert.deepEqual(replay(p.boards[0].tiles, p.boards[0].sol).at(-1), [2, 8]);
  assert.deepEqual(forge.help.steps.map((s) => s.text), ['Tap a number, a sign, then another number.', 'They join into one. Make the target number.', '3 stars: no hint and at most 2 undos.']);
  assert.deepEqual(JSON.parse(JSON.stringify(build(77))), build(77));
});
