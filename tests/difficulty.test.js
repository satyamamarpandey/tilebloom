// "It should become hard with every level" (3.1.0). 4.0: plain build(level) (shift 0) keeps this
// contract; adaptive pace moves the effective level, so every measure must also be non-decreasing in
// shift (DESIGN-v4 §5.3). For every game, a difficulty measure read
// from the level's own build() output must never go down from one level to the next, and must
// strictly go up at least every few levels (no flat stretches, no walls hidden by a sawtooth).
//
// Boss levels (every 10th) are the one allowed exception: they are a spike. A boss must be harder
// than the level before it, and the level after a boss is compared with the level before the boss.
import { test } from 'node:test';
import { effLevel } from '../www/js/progress.js';
import assert from 'node:assert/strict';
import { build as spinBuild } from '../www/js/games/spin.js';
import { build as glowBuild } from '../www/js/games/glow.js';
import { build as inkBuild } from '../www/js/games/ink.js';
import { build as oddBuild } from '../www/js/games/odd.js';
import sum from '../www/js/games/sum.js';
import nextup from '../www/js/games/nextup.js';
import { build as vineBuild } from '../www/js/games/vine.js';
import { build as driftBuild } from '../www/js/games/drift.js';
import { build as stonesBuild } from '../www/js/games/stones.js';
import { build as twinBuild } from '../www/js/games/twin.js';
import { build as sudokuBuild } from '../www/js/games/sudoku.js';
import { build as pathBuild } from '../www/js/games/path.js';
import { build as pieceBuild } from '../www/js/games/piece.js';
import { build as chainBuild } from '../www/js/games/chain.js';
import { build as forgeBuild } from '../www/js/games/forge.js';

// measure(level) -> number; higher = harder. Each one combines how much there is to do with how
// little time there is to do it.
const GAMES = {
  // targets per second of the clock, times how fast the rings turn (4.0: count-down and times-table
  // levels need no bonus: they already sit on the rising line)
  spin: { build: spinBuild, m: (s) => (s.N / s.limit) * s.omega, every: 2 },
  // lit cells over the level, per second of an average round's viewing time, times the grid area
  glow: {
    build: glowBuild,
    m: (s) => (s.g * s.g * s.rounds.reduce((a, r) => a + r.cells.length, 0)) / (s.rounds.reduce((a, r) => a + r.showMs, 0) / s.rounds.length),
    every: 3, // 4.0: near level 200 the recall clock reaches its cap; rings and twists add the rest
  },
  // colours in play per second of deadline (rule switching and shuffles ride on the same t)
  ink: { build: inkBuild, m: (s) => (s.colours * 1000) / s.deadlineMs, every: 2 },
  // grid cells per second of deadline
  odd: { build: oddBuild, m: (s) => (s.trials[0].rows * s.trials[0].cols * 1000) / s.deadlineMs, every: 2 },
  // tier (plus the share of top-tier trials) per second of deadline
  sum: { build: sum.build, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 3 },
  nextup: { build: nextup.build, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 3 },
  // 4.0 Letter Lock: difficulty comes in bands (DESIGN-v4 §6.1): fewer guesses, no hint, tier B words,
  // repeated letters, strict and keep rules, and a clock that shortens inside each band. The word
  // length changes level to level by design and is not part of the measure. Levels 4..24 have no clock
  // (only their bosses do), hence the 25-level window.
  vine: {
    build: vineBuild,
    m: (s) => (7 - s.guesses) + (s.hints ? 0 : 0.5) + (s.tierB ? 0.5 : 0) + (s.repeats ? 0.25 : 0) + (s.strict ? 0.25 : 0) + (s.keep ? 0.25 : 0) + (s.timeMs ? 100000 / s.timeMs : 0),
    every: 25,
  },
  // Letter Drift: tier (plus top share) per second of time per letter
  drift: { build: driftBuild, m: (s) => ((s.tier + s.pTop) * 1000) / s.perLetterMs, every: 2 },
  // Stepping Stones: stones on the pond times steps to recall, per ms of each step
  stones: { build: stonesBuild, m: (s) => (s.N * s.rounds.reduce((a, r) => a + r.path.length, 0)) / s.stepMs, every: 2 },
  // Twin Turn: tier (plus top share) per second of deadline
  twin: { build: twinBuild, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 2 },
  // Mini Sudoku (DESIGN-v5 §6.1): empties · (g / 4)² · techniqueWeight, a little more for each extra
  // puzzle, per second of the level clock
  sudoku: { build: sudokuBuild, m: (s) => sudokuContent(s) * 150000 / s.timeMs, every: 4 },
  // One Path (§6.2): g² · (g² / K) · (1 + walls / 10), plus a little for a shorter clock
  path: { build: pathBuild, m: (s) => pathContent(s) + 100000 / s.timeMs, every: 8 },
  // Missing Piece (§6.3): (tier + pTop) · options / 4; tier 1 (levels 1–7) is one flat band
  piece: { build: pieceBuild, m: (s) => ((s.tier + s.pTop) * s.nOpt) / 4, every: 8 },
  // Number Chain (§6.4): k · opsWeight · 1000 / stepMs · (typed ? 1.3 : 1), per round (bosses have 8)
  // Number Forge (§6.5): tiles · joins · signs / 4, weighted by the size of the target, plus a little
  // for a shorter clock (the clock steps back up at e 50 and 150, where the targets grow)
  forge: { build: forgeBuild, m: (s) => forgeContent(s) * (1 + Math.log10(s.targetHi) / 4) * (s.useAll ? 1.1 : 1) + 20000 / s.timeMs, every: 8,
    // like bosses, the "every tile" levels (ending in 5 from 150) stand above their neighbours
    special: (n) => n % 10 === 0 || (effLevel(n) >= 150 && n % 10 === 5) },
  chain: { build: chainBuild, m: (s) => chainM(s) * s.rounds.length / 6, every: 4 },
};
function chainM(s) { return s.nSteps * s.opsWeight * 1000 / s.stepMs * (s.typed ? 1.3 : 1); }
const forgeContent = (s) => (s.nTiles * s.steps * s.signs.length / 4) * (1 + 0.1 * (s.boards.length - 1));
const pathContent = (s) => s.g ** 2 * (s.g ** 2 / s.nDots) * (1 + s.nWalls / 10);
function sudokuContent(s) {
  const w = s.allow.pairs ? 2 : s.minHidden ? 1.75 : s.allow.hidden ? 1.5 : 1;
  return (s.g * s.g - s.givens) * (s.g / 4) ** 2 * w * (1 + 0.1 * (s.puzzles.length - 1));
}

function checkMonotone(name, m, from, to, every, isBoss = (n) => n % 10 === 0) {
  let lastRise = from, prevN = from;
  for (let n = from + 1; n <= to; n++) {
    if (isBoss(n)) {
      assert.ok(m(n) > m(n - 1), `${name}: boss level ${n} (${m(n)}) is harder than level ${n - 1} (${m(n - 1)})`);
      continue;
    }
    const a = m(prevN), b = m(n);
    assert.ok(b >= a - 1e-12, `${name}: level ${n} (${b}) is easier than level ${prevN} (${a})`);
    if (b > a + 1e-12) lastRise = n;
    assert.ok(n - lastRise < every, `${name}: no rise for ${n - lastRise + 1} levels up to ${n} (measure ${b})`);
    prevN = n;
  }
}

for (const [id, g] of Object.entries(GAMES)) {
  test(`${id}: difficulty never drops and keeps rising over levels 1..200`, () => {
    const cache = new Map();
    const m = (n) => { if (!cache.has(n)) cache.set(n, g.m(g.build(n))); return cache.get(n); };
    checkMonotone(id, m, 1, 200, g.every, g.special);
    assert.ok(m(200) > 2 * m(1), `${id}: level 200 is much harder than level 1 (${m(1)} -> ${m(200)})`);
  });
}

for (const [id, g] of Object.entries(GAMES)) {
  test(`${id}: the measure never drops as shift rises (levels 5, 40, 120; shift -10..10)`, () => {
    for (const L of [5, 40, 120]) {
      let prev = -Infinity;
      for (let sh = -10; sh <= 10; sh++) {
        const spec = g.build(L, sh);
        assert.equal(spec.level, L, `${id} ${L}/${sh}: level number unchanged`);
        assert.equal(spec.eff, effLevel(L, sh)); // 5.1: with the head start
        const v = g.m(spec);
        assert.ok(v >= prev - 1e-12, `${id} level ${L}: shift ${sh} (${v}) is easier than ${sh - 1} (${prev})`);
        prev = v;
      }
      assert.deepEqual(g.build(L, 0), g.build(L), `${id} ${L}: shift 0 is the plain build`);
    }
  });
}

test('Spin Hunt level 1 plays like the old level 23 (pinned; 5.1 head start of 8)', () => {
  const s = spinBuild(1);
  assert.equal(s.eff, 9);
  assert.equal(s.N, 15);
  assert.ok(Math.abs(s.limit - 37.012) < 1e-3, `limit ${s.limit}`);
  assert.ok(Math.abs(s.omega - 32.523) < 1e-3, `omega ${s.omega}`);
});

// The content itself (not only the clock) must keep growing where the old curve stalled.
test('glow: the lit pattern grows every few levels from level 1 (was flat over 1..9)', () => {
  const cells = (n) => glowBuild(n).rounds.reduce((a, r) => a + r.cells.length, 0);
  checkMonotone('glow cells', cells, 1, 200, 30);
  // 4.0: level 1 already lights 29 cells (old level 15); the pattern then grows every 10 levels or
  // sooner while decoys, rings, turns and mirrors add the rest
  checkMonotone('glow cells 1..60', cells, 1, 60, 10);
  assert.ok(cells(9) > cells(1) + 3, `level 9 lights more than level 1 (${cells(1)} -> ${cells(9)})`);
});

test('sum and next up: the mix gets harder every level, also past the last tier at 65 (was flat to 200)', () => {
  for (const [name, g] of [['sum', sum], ['nextup', nextup]]) {
    const c = (n) => { const s = g.build(n); return s.tier + s.pTop; };
    checkMonotone(`${name} content`, c, 1, 200, 2, () => false);
    checkMonotone(`${name} content 65..200`, c, 65, 200, 2, () => false);
    assert.equal(g.build(200).pTop, 1);
  }
});

test('ink: the deadline softens instead of hitting a 1.3 s wall', () => {
  assert.ok(inkBuild(200).deadlineMs >= 1650, `level 200: ${inkBuild(200).deadlineMs} ms`);
  assert.ok(inkBuild(1).deadlineMs > 2600); // 3.3.0 curve: level 1 starts higher (5.1: 8 levels on)
});

// 5.0 (DESIGN-v5 §5.7): below level 1 every game simplifies its content, so a content measure never
// rises as `below` goes from 0 to 7 (for levels 1, 2, 3, 5 and 9 pushed down by their shift).
const BELOW = {
  spin: (s) => s.N * s.omega * (1 + (s.f.tumble ? 1 : 0) + (s.f.colors ? 1 : 0) + (s.mul.some((m) => m < 0) ? 1 : 0)),
  glow: (s) => (s.g * s.g * s.rounds.reduce((a, r) => a + r.cells.length, 0)) / (s.rounds.reduce((a, r) => a + r.showMs, 0) / s.rounds.length),
  vine: (s) => s.len - s.hints.length + (s.tierB ? 1 : 0) + (7 - s.guesses),
  sum: (s) => s.trials.reduce((a, tr) => a + (tr.options ? tr.options.length : 4) * (tr.tier === 0 ? 10 : 20 * tr.tier), 0), // tier 0: within 10
  ink: (s) => s.trials.length * s.colours * (1 - s.match),
  drift: (s) => s.trials.reduce((a, tr) => a + tr.len, 0) - s.placed * s.trials.length,
  stones: (s) => (s.N * s.rounds.reduce((a, r) => a + r.path.length, 0)) / s.stepMs,
  odd: (s) => s.trials.reduce((a, tr) => a + (tr.rows * tr.cols) / (tr.kind === 'petal+3' ? 3 : 2) / tr.noise[tr.oddIndex].s, 0),
  twin: (s) => s.trials.reduce((a, tr) => a + tr.options.length * tr.tier, 0),
  nextup: (s) => s.trials.reduce((a, tr) => a + tr.options.length * (tr.family === 'add' ? 1 : 2), 0),
  sudoku: (s) => sudokuContent(s),
  path: (s) => pathContent(s),
  forge: (s) => forgeContent(s),
  chain: (s) => chainM(s) * s.rounds.length * (s.keepFirst ? 0.8 : 1),
  piece: (s) => s.trials.reduce((a, tr) => a + tr.options.length, 0) + (s.trials.every((tr) => tr.rules.every((r) => r.kind === 'same')) ? 0 : s.trials.length),
};
for (const [id, m] of Object.entries(BELOW)) {
  test(`${id}: content never gets harder as below goes 0 → 7`, () => {
    for (const level of [1, 2, 3, 5, 9]) {
      let prev = Infinity;
      for (let b = 0; b <= 7; b++) {
        const s = GAMES[id].build(level, -(level - 1) - b);
        assert.equal(s.below, b);
        const v = m(s);
        assert.ok(v <= prev + 1e-9, `${id} level ${level}: below ${b} (${v}) is harder than below ${b - 1} (${prev})`);
        prev = v;
      }
      assert.ok(m(GAMES[id].build(level, -(level - 1) - 7)) < m(GAMES[id].build(level, -(level - 1))), `${id} level ${level}: the floor is easier`);
    }
  });
}
