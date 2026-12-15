// Glow Grid (DESIGN-v4 §6.4): level 1 starts at the old level 15 (d on e + 14) on a 4 × 4 board;
// decoys, rings, turns, mirrors and split flashes keyed on the effective level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import glow, { build, practice, gridFor, capFor, rotateIndex, mirrorIndex, moveIndex, E, OFFSET } from '../www/js/games/glow.js';
import { HEAD } from '../www/js/progress.js';

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('module contract', () => {
  assert.equal(glow.id, 'glow');
  assert.equal(glow.name, 'Glow Grid');
  assert.equal(glow.skill, 'memory');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof glow[k], 'function', k);
  assert.equal(OFFSET, 14);
});

test('determinism and JSON round-trip', () => {
  for (const n of LEVELS) {
    for (const sh of [-6, 0, 5]) {
      const s = build(n, sh);
      assert.deepEqual(s, build(n, sh), `level ${n}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} JSON`);
      assert.equal(s.level, n);
      assert.equal(s.rounds.length, s.below >= 4 ? 4 : n % 10 === 0 ? 7 : 5); // 5.0: 4 rounds from below 4
    }
  }
});

test('the §6.4 table (levels 1, 10, 25, 50, 100, 200)', () => {
  const row = (n) => {
    const s = build(n), c = s.rounds.map((r) => r.cells.length);
    return [s.g, Math.min(...c), Math.max(...c), s.decoys, s.feats.join(',')];
  };
  // 5.1: level n plays e = n + HEAD, so level 1 is a 5×5 with a decoy
  assert.deepEqual(row(1), [5, 6, 8, 1, 'grid5,decoy']);
  assert.deepEqual(row(10), [5, 7, 9, 1, 'grid5,decoy,turn']);
  assert.deepEqual(row(25), [6, 8, 10, 2, 'grid5,grid6,decoy,turn']);
  assert.deepEqual(row(50), [6, 9, 11, 2, 'grid5,grid6,decoy,turn,kinds']);
  assert.deepEqual(row(100), [6, 11, 13, 3, 'grid5,grid6,decoy,turn,mirror,kinds,split']);
  assert.deepEqual(row(200), [6, 13, 15, 3, 'grid5,grid6,decoy,turn,mirror,kinds,split,both']);
  assert.equal(build(1).rounds[2].showMs, 1268.9, "middle round");
  assert.equal(build(50).ringCount, 4);
  for (let n = 1; n <= 200; n++) for (const k of build(n).feats) assert.ok(glow.feats[k], `${n}: ${k}`);
});

test('rounds: lit ≤ cap; decoys and rings never overlap the pattern or each other; halves partition it', () => {
  for (const n of [...range(1, 220), 500, 1000]) {
    const s = build(n);
    assert.equal(s.g, gridFor(s.eff));
    for (const r of s.rounds) {
      const all = r.cells.length + r.rings.length + r.flicker.length;
      assert.equal(new Set([...r.cells, ...r.rings, ...r.flicker]).size, all, `level ${n}: overlap`);
      assert.ok(r.cells.length >= 2 && r.cells.length <= capFor(s.g), `level ${n}: ${r.cells.length} lit`);
      for (const i of [...r.cells, ...r.rings, ...r.flicker]) assert.ok(Number.isInteger(i) && i >= 0 && i < s.g * s.g);
      assert.equal(r.flicker.length, s.decoys);
      assert.equal(r.rings.length, s.ringCount);
      assert.ok(r.showMs > 0 && r.recallMs > 0);
      if (s.split) {
        assert.deepEqual([...r.halves[0], ...r.halves[1]].sort((a, b) => a - b), r.cells, `level ${n}: halves`);
        assert.ok(r.halves[0].length >= r.halves[1].length && r.halves[1].length >= 1);
      } else assert.equal(r.halves, null);
      if (!s.turn) assert.ok(r.turn === 0 && !r.mirror);
      if (!s.mirror) assert.ok(!r.mirror);
      if (!s.both) assert.ok(!(r.turn && r.mirror), `level ${n}: both before ${E.both}`);
    }
  }
  assert.ok(range(130, 200).some((n) => build(n).rounds.some((r) => r.turn && r.mirror)));
});

test('rotateIndex, mirrorIndex and moveIndex', () => {
  for (const g of [4, 5, 6]) {
    for (let i = 0; i < g * g; i++) {
      assert.equal(rotateIndex(rotateIndex(i, g, 1), g, -1), i);
      let j = i;
      for (let k = 0; k < 4; k++) j = rotateIndex(j, g, 1);
      assert.equal(j, i, 'four quarter turns');
      assert.equal(mirrorIndex(mirrorIndex(i, g), g), i, 'a mirror is its own inverse');
      assert.equal(moveIndex(i, g, { turn: 0, mirror: false }), i);
      assert.equal(moveIndex(i, g, { turn: 1, mirror: true }), rotateIndex(mirrorIndex(i, g), g, 1));
    }
    // a mirror is a permutation that keeps rows
    const m = Array.from({ length: g * g }, (_, i) => mirrorIndex(i, g));
    assert.equal(new Set(m).size, g * g);
    assert.ok(m.every((v, i) => Math.floor(v / g) === Math.floor(i / g)));
  }
  assert.equal(rotateIndex(0, 4, 1), 3);
  assert.equal(mirrorIndex(0, 4), 3);
});

test('practice: a 4 × 4 board, three tiles, no clock', () => {
  const p = practice();
  assert.equal(p.practice, true);
  assert.equal(p.g, 4);
  assert.ok(p.untimed);
  assert.ok(p.rounds.every((r) => r.cells.length === 3 && !r.turn && !r.mirror && r.rings.length === 0));
});

test('shift changes the board, not the seeded level number', () => {
  const a = build(40, -10), b = build(40), c = build(40, 10);
  assert.ok(a.g <= b.g && b.g <= c.g);
  assert.ok(a.decoys <= b.decoys && b.decoys <= c.decoys);
  assert.deepEqual([a.level, b.level, c.level], [40, 40, 40]);
  assert.equal(b.eff, 40 + HEAD);
  assert.equal(c.eff, 50 + HEAD);
});
