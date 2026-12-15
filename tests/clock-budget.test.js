// 5.1: every game has a clock at every level, and the clock is real but fair. For levels 1–200 at
// shifts −7, 0 and +5, and two weeks of daily puzzles, the budget left after the tightest pace factor
// (CLOCK_LIMITS[0], after a run of strong wins) still meets a per-step minimum that a focused adult can
// keep up. The generators' own tests check that each puzzle is solvable; this checks that it is
// solvable in time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeSpec, CLOCK_LIMITS, addDays } from '../www/js/progress.js';

const ask = (s, t) => (t.deadlineMs || s.deadlineMs) / 1000;
// → [[seconds, steps], ...] for one spec; min: the fewest seconds a step may have
const GAMES = {
  spin: { min: 1.25, unit: 'number', parts: (s) => [[s.limit, s.N]] },
  glow: { min: 0.8, unit: 'lit cell', parts: (s) => s.rounds.map((r) => [r.recallMs / 1000, r.cells.length]) },
  vine: { min: 2, unit: 'letter typed over every guess', parts: (s) => [[s.timeMs / 1000, s.guesses * s.len]] },
  sum: { min: 2.5, unit: 'question', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
  sudoku: { min: 2.5, unit: 'empty square', parts: (s) => [[s.timeMs / 1000, s.puzzles.reduce((a, p) => a + p.givens.filter((v) => !v).length, 0)]] },
  drift: { min: 1.5, unit: 'letter', parts: (s) => s.trials.map((t) => [t.deadlineMs / 1000, t.len]) },
  ink: { min: 1.4, unit: 'card', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
  path: { min: 1.5, unit: 'square', parts: (s) => [[s.timeMs / 1000, s.boards.length * s.g * s.g]] },
  forge: { min: 10, unit: 'join (the clock is per board)', parts: (s) => s.boards.map(() => [s.timeMs / 1000, s.steps]) },
  stones: { min: 1, unit: 'stone', parts: (s) => s.rounds.map((r) => [r.recallMs / 1000, r.path.length]) },
  piece: { min: 11, unit: 'grid', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
  odd: { min: 2.5, unit: 'board', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
  chain: { min: 3, unit: 'answer', parts: (s) => s.rounds.map(() => [s.recallMs / 1000, 1]) },
  twin: { min: 3.5, unit: 'question', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
  nextup: { min: 6, unit: 'question', parts: (s) => s.trials.map((t) => [ask(s, t), 1]) },
};
const mods = Object.fromEntries(await Promise.all(Object.keys(GAMES).map(async (id) => [id, await import(`../www/js/games/${id}.js`)])));

function check(id, spec, where) {
  const { min, unit, parts } = GAMES[id];
  assert.ok(!spec.untimed, `${id} ${where}: on the clock`);
  for (const [secs, steps] of parts(spec)) assert.ok(secs > 0 && steps > 0, `${id} ${where}: a clock and some work`);
  for (const [secs, steps] of parts(easeSpec(spec, CLOCK_LIMITS[0]))) {
    assert.ok(secs / steps >= min, `${id} ${where}: ${(secs / steps).toFixed(2)} s per ${unit} at the tightest pace (min ${min})`);
  }
}

for (const id of Object.keys(GAMES)) {
  test(`${id}: levels 1–200 at shifts −7, 0, +5 and 14 dailies leave enough time per step`, () => {
    const g = mods[id].default, daily = mods[id].buildDaily;
    for (let n = 1; n <= 200; n++) for (const sh of [-7, 0, 5]) check(id, g.build(n, sh), `level ${n}/${sh}`);
    if (daily) for (let i = 0; i < 14; i++) { const k = addDays('2026-12-14', i); check(id, daily(k), `daily ${k}`); }
  });
}

test('the tightest pace factor is 0.85 and the most generous 1.6', () => {
  assert.deepEqual(CLOCK_LIMITS, [0.85, 1.6]);
});
