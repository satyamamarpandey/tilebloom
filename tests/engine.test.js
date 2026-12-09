import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS } from '../www/js/layouts.js';
import { Game, dealSolvable, pickGroups } from '../www/js/engine.js';
import { mulberry32 } from '../www/js/rng.js';
import { buildHunt, SHAPE_NAMES } from '../www/js/hunt.js';

function solveAll(game) {
  while (!game.isWon()) {
    const m = game.solveFirstMove(4000, 2000);
    if (!m) return false;
    assert.ok(game.match(...m), 'solver move must be legal');
  }
  return true;
}

test('every layout has an even number of tiles and no overlapping slots', () => {
  for (const l of LAYOUTS) {
    assert.equal(l.tiles.length % 2, 0, l.id);
    const keys = new Set(l.tiles.map((t) => `${t.x},${t.y},${t.z}`));
    assert.equal(keys.size, l.tiles.length, l.id);
  }
});

test('the turtle has the classic 144 tiles', () => {
  assert.equal(LAYOUTS.find((l) => l.id === 'turtle').tiles.length, 144);
});

test('every deal on every layout can be cleared', () => {
  for (const l of LAYOUTS) {
    for (let seed = 1; seed <= 8; seed++) {
      const r = mulberry32(seed * 7919);
      const { faces, solvable } = dealSolvable(l.tiles, pickGroups(l.tiles.length / 2, 36, r), r);
      assert.ok(solvable, `${l.id} seed ${seed}`);
      // replay the backwards order is guaranteed; also check our hint solver finds a line
      assert.ok(solveAll(new Game(l, faces)), `${l.id} seed ${seed} solved`);
    }
  }
});

test('blocked tiles cannot be matched; undo restores', () => {
  const l = LAYOUTS.find((x) => x.id === 'pyramid');
  const r = mulberry32(42);
  const g = new Game(l, dealSolvable(l.tiles, pickGroups(l.tiles.length / 2, 10, r), r).faces);
  const blocked = g.pos.findIndex((_, i) => !g.isFree(i));
  const other = g.pos.findIndex((_, i) => i !== blocked && g.group(i) === g.group(blocked));
  assert.equal(g.match(blocked, other), false);
  const [a, b] = g.matches()[0];
  assert.ok(g.match(a, b));
  assert.equal(g.remaining, l.tiles.length - 2);
  g.undo();
  assert.equal(g.remaining, l.tiles.length);
});

test('shuffle keeps a part-played board solvable', () => {
  const l = LAYOUTS.find((x) => x.id === 'turtle');
  for (let seed = 1; seed <= 5; seed++) {
    const r = mulberry32(seed);
    const g = new Game(l, dealSolvable(l.tiles, pickGroups(72, 36, r), r).faces);
    for (let k = 0; k < 10; k++) { const m = g.matches()[0]; if (m) g.match(...m); }
    assert.ok(g.reshuffle(r));
    assert.ok(solveAll(g), `seed ${seed}`);
  }
});

test('save/restore round trip', () => {
  const l = LAYOUTS[0];
  const r = mulberry32(3);
  const g = new Game(l, dealSolvable(l.tiles, pickGroups(l.tiles.length / 2, 8, r), r).faces);
  g.match(...g.matches()[0]);
  const copy = Game.fromState(l, JSON.parse(JSON.stringify(g.toState())));
  assert.equal(copy.remaining, g.remaining);
  assert.deepEqual(copy.faces, g.faces);
});

test('number hunt puzzles use each number exactly once', () => {
  for (let lvl = 1; lvl <= SHAPE_NAMES.length * 2; lvl++) {
    const h = buildHunt(lvl);
    const ns = h.cells.map((c) => c.n).sort((a, b) => a - b);
    assert.deepEqual(ns, Array.from({ length: h.total }, (_, i) => i + 1));
    assert.ok(h.total >= 20, `level ${lvl} has ${h.total}`);
  }
});
