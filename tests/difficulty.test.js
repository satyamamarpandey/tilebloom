// "It should become hard with every level" (3.1.0). For every game, a difficulty measure read
// from the level's own build() output must never go down from one level to the next, and must
// strictly go up at least every few levels (no flat stretches, no walls hidden by a sawtooth).
//
// Boss levels (every 10th) are the one allowed exception: they are a spike. A boss must be harder
// than the level before it, and the level after a boss is compared with the level before the boss.
import { test } from 'node:test';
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
import { levelParams, levelTiles, levelLayout } from '../www/js/levels.js';
import { buildHunt, huntTarget, HUNT_MAX } from '../www/js/hunt.js';

// measure(level) -> number; higher = harder. Each one combines how much there is to do with how
// little time there is to do it.
const GAMES = {
  // targets per second of the clock, times how fast the rings turn
  spin: { build: spinBuild, m: (s) => (s.N / s.limit) * s.omega, every: 2 },
  // lit cells over the level, per second of an average round's viewing time, times the grid area
  glow: {
    build: glowBuild,
    m: (s) => (s.g * s.g * s.rounds.reduce((a, r) => a + r.cells.length, 0)) / (s.rounds.reduce((a, r) => a + r.showMs, 0) / s.rounds.length),
    every: 2,
  },
  // colours in play per second of deadline (rule switching and shuffles ride on the same t)
  ink: { build: inkBuild, m: (s) => (s.colours * 1000) / s.deadlineMs, every: 2 },
  // grid cells per second of deadline
  odd: { build: oddBuild, m: (s) => (s.trials[0].rows * s.trials[0].cols * 1000) / s.deadlineMs, every: 2 },
  // tier (plus the share of top-tier trials) per second of deadline
  sum: { build: sum.build, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 3 },
  nextup: { build: nextup.build, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 3 },
  // 3.3.0. Word Vine: bits to find, per second of the clock, times bits, per guess allowed
  vine: { build: vineBuild, m: (s) => (s.bits * (s.bits / (s.timeMs / 1000)) * 6) / s.guesses, every: 2 },
  // Letter Drift: tier (plus top share) per second of time per letter
  drift: { build: driftBuild, m: (s) => ((s.tier + s.pTop) * 1000) / s.perLetterMs, every: 2 },
  // Stepping Stones: stones on the pond times steps to recall, per ms of each step
  stones: { build: stonesBuild, m: (s) => (s.N * s.rounds.reduce((a, r) => a + r.path.length, 0)) / s.stepMs, every: 2 },
  // Twin Turn: tier (plus top share) per second of deadline
  twin: { build: twinBuild, m: (s) => ((s.tier + s.pTop) * 1000) / s.deadlineMs, every: 2 },
};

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
    checkMonotone(id, m, 1, 200, g.every);
    assert.ok(m(200) > 2 * m(1), `${id}: level 200 is much harder than level 1 (${m(1)} -> ${m(200)})`);
  });
}

test('mahjong: board size, tile designs and deal trappiness rise with every level (1..2000)', () => {
  // the plan behind each deal: tiles, distinct designs, and how rarely random play may win
  const m = (n) => {
    const p = levelParams(n);
    return levelTiles(n) * 1e4 + p.distinct * 100 + (1 - p.wantWinRate) * 10 + p.d;
  };
  checkMonotone('mahjong', m, 1, 2000, 2);
  // the boards dealt follow the plan: never smaller, at most 6 tiles over
  for (let n = 1; n <= 200; n++) {
    const t = levelLayout(n).tiles.length;
    assert.ok(t >= levelTiles(n) && t <= levelTiles(n) + 6, `mahjong level ${n}: ${t} tiles for a plan of ${levelTiles(n)}`);
  }
  assert.equal(levelTiles(1), 32, 'level 1 is a small board');
});

test('zen hunt: more numbers with every level until the cap, never fewer (1..1000)', () => {
  const m = (n) => huntTarget(n);
  checkMonotone('zen hunt', m, 1, 600, 10, () => false);
  for (let n = 600; n <= 1000; n++) assert.ok(huntTarget(n) <= HUNT_MAX && huntTarget(n) >= huntTarget(n - 1));
  // the boards really hold that many numbers, whatever their shape
  for (let n = 1; n <= 60; n++) assert.equal(buildHunt(n).total, huntTarget(n), `hunt level ${n}`);
  for (const n of [100, 150, 200, 400]) assert.equal(buildHunt(n).total, huntTarget(n), `hunt level ${n}`);
  assert.equal(huntTarget(1), 30);
});

// The content itself (not only the clock) must keep growing where the old curve stalled.
test('glow: the lit pattern grows every few levels from level 1 (was flat over 1..9)', () => {
  const cells = (n) => glowBuild(n).rounds.reduce((a, r) => a + r.cells.length, 0);
  checkMonotone('glow cells', cells, 1, 200, 30);
  checkMonotone('glow cells 1..60', cells, 1, 60, 5);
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
  assert.ok(inkBuild(1).deadlineMs > 2700); // 3.3.0 curve: level 1 starts higher
});
