// The floor specs (DESIGN-v5 §5.2): build(1, −7) is the easiest thing each game can ever build. Checked
// value by value against the table, plus the "Below 1" steps of §5.6 that lead there. 5.1: level 1 has
// a head start of 8 levels that fades out below level 1; the floor itself is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build as spinBuild } from '../www/js/games/spin.js';
import { build as glowBuild } from '../www/js/games/glow.js';
import { build as vineBuild } from '../www/js/games/vine.js';
import sum from '../www/js/games/sum.js';
import { build as inkBuild } from '../www/js/games/ink.js';
import { build as driftBuild } from '../www/js/games/drift.js';
import { build as stonesBuild } from '../www/js/games/stones.js';
import { build as oddBuild } from '../www/js/games/odd.js';
import { build as twinBuild, canon, mirror } from '../www/js/games/twin.js';
import nextup from '../www/js/games/nextup.js';
import { baseSpec, belowOf } from '../www/js/progress.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('below = clamp(1 − (level + shift), 0, 7)', () => {
  assert.equal(baseSpec('x', 1, 0).below, 0);
  assert.equal(baseSpec('x', 1, -1).below, 1);
  assert.equal(baseSpec('x', 3, -5).below, 3);
  assert.equal(baseSpec('x', 1, -7).below, 7);
  assert.equal(belowOf(1, -30), 7);
  assert.equal(belowOf(50, -10), 0);
});

test('Spin Hunt floor: 6 numbers, upright, one colour, all rings one way at 13°/s', () => {
  const s = spinBuild(1, -7);
  assert.equal(s.N, 6);
  assert.equal(s.ghosts, 0);
  assert.ok(s.tokens.every((tk) => tk.base === 0), 'upright');
  assert.ok(s.tokens.every((tk) => tk.color === null), 'one colour');
  assert.deepEqual(s.mul, [0, 1, 1, 1]);
  near(s.omega, 13, 0.1, 'speed');
  // the steps: numbers max(6, N(e) − b), with e falling from 9 to 1 as the 5.1 head start fades out;
  // tumble off from 2; one colour from 3; one way from 4
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => spinBuild(1, -b).N), [15, 14, 13, 12, 10, 9, 8, 6]);
  assert.equal(spinBuild(1, -1).f.tumble, true);
  assert.equal(spinBuild(1, -2).f.tumble, false);
  assert.equal(spinBuild(1, -2).f.colors, true);
  assert.equal(spinBuild(1, -3).f.colors, false);
  assert.notDeepEqual(spinBuild(1, -3).mul, [0, 1, 1, 1]);
});

test('Glow Grid floor: 3 × 3, 3 tiles lit for 2.5 s, 4 rounds', () => {
  const s = glowBuild(1, -7);
  assert.equal(s.g, 3);
  assert.equal(s.rounds.length, 4);
  assert.ok(s.rounds.every((r) => r.cells.length === 3));
  near(s.rounds[0].showMs, 2500, 60, 'first look');
  assert.equal(glowBuild(1, -1).rounds[0].cells.length, 5, '6 at e 8, − ceil(1 / 2)');
  assert.equal(glowBuild(1, -3).rounds.length, 5);
  assert.equal(glowBuild(1, -4).rounds.length, 4);
  assert.equal(glowBuild(1, -4).g, 4);
  assert.equal(glowBuild(1, -5).g, 3);
});

test('Letter Lock floor: a 4-letter everyday word, first and last letters given, 6 guesses', () => {
  const s = vineBuild(1, -7);
  assert.equal(s.answer.length, 4);
  assert.equal(s.len, 4);
  assert.deepEqual(s.hints, [0, 3]);
  assert.equal(s.guesses, 6);
  assert.equal(s.tierB, false);
  assert.deepEqual(vineBuild(1, -1).hints, [0]);
  assert.deepEqual(vineBuild(1, -3).hints, [0, vineBuild(1, -3).len - 1]);
  assert.equal(vineBuild(1, -6).len, 5);
});

test('Math Rush floor: 12 questions, + and − within 10, 3 answer buttons', () => {
  const s = sum.build(1, -7);
  assert.equal(s.trials.length, 12);
  for (const tr of s.trials) {
    assert.match(tr.text, /^\d+ [+−] \d+ = \?$/);
    const [a, , b] = tr.text.split(' ');
    assert.ok(+a <= 10 && +b <= 10 && tr.answer <= 10, tr.text);
    assert.equal(tr.options.length, 3);
    assert.ok(tr.options.includes(tr.answer));
  }
  assert.equal(sum.build(1, -2).trials.length, 16);
  assert.equal(sum.build(1, -3).trials[0].options.length, 4);
});

test('Ink Clash floor: 14 cards, 3 colours, three in four cards match', () => {
  const s = inkBuild(1, -7);
  assert.equal(s.trials.length, 14);
  assert.equal(s.colours, 3);
  assert.equal(s.match, 0.75);
  assert.equal(inkBuild(1, -2).match, 0.5);
  assert.equal(inkBuild(1, -2).trials.length, 20);
});

test('Letter Drift floor: 5 words of 3 letters, the first letter already placed', () => {
  const s = driftBuild(1, -7);
  assert.equal(s.trials.length, 5);
  assert.ok(s.trials.every((tr) => tr.len === 3 && tr.answer.length === 3));
  assert.equal(s.placed, 1);
  assert.ok(driftBuild(1, -1).trials.every((tr) => tr.len === 3));
  assert.equal(driftBuild(1, -2).trials.length, 6);
  assert.equal(driftBuild(1, -3).placed, 0);
});

test('Stepping Stones floor: 4 stones, paths of 2, each step shown for 1.4 s', () => {
  const s = stonesBuild(1, -7);
  assert.equal(s.N, 4);
  assert.equal(s.stones.length, 4);
  assert.ok(s.rounds.every((r) => r.path.length === 2));
  near(s.stepMs, 1400, 40, 'step');
  assert.equal(stonesBuild(1, -2).N, 5);
  assert.equal(stonesBuild(1, -1).N, 7, 'e 8 (5.1 head start)');
});

test('Odd Bloom floor: 8 boards of 3 × 3, the odd bloom has 3 more petals and is 15% bigger', () => {
  const s = oddBuild(1, -7);
  assert.equal(s.trials.length, 8);
  for (const tr of s.trials) {
    assert.equal(tr.rows, 3);
    assert.equal(tr.cols, 3);
    assert.equal(tr.odd.n - tr.base.n, 3);
    assert.equal(tr.noise[tr.oddIndex].s, 1.15);
  }
  assert.equal(oddBuild(1, -3).trials.length, 10);
});

test('Twin Turn floor: 8 questions, 3 options, the wrong ones are other shapes (no mirror images)', () => {
  const s = twinBuild(1, -7);
  assert.equal(s.trials.length, 8);
  for (const tr of s.trials) {
    assert.equal(tr.options.length, 3);
    const target = canon(tr.cells), mirrored = canon(mirror(tr.cells));
    tr.options.forEach((o, i) => {
      if (i === tr.answer) assert.equal(canon(o.cells), target);
      else { assert.notEqual(canon(o.cells), target); assert.notEqual(canon(o.cells), mirrored); }
    });
  }
  assert.equal(twinBuild(1, -2).trials[0].options.length, 3);
});

test('Next Up floor: 8 questions, counting by 1, 2, 5 or 10, 3 options', () => {
  const s = nextup.build(1, -7);
  assert.equal(s.trials.length, 8);
  for (const tr of s.trials) {
    const shown = tr.terms.filter((v) => v != null);
    const k = shown[1] - shown[0];
    assert.ok([1, 2, 5, 10].includes(k), `step ${k}`);
    assert.equal(tr.answer, shown[shown.length - 1] + k);
    assert.equal(tr.options.length, 3);
  }
  assert.equal(nextup.build(1, -1).trials[0].options.length, 4);
});

test('Mini Sudoku floor: one 4×4 with 11 of 16 squares given', async () => {
  const { build } = await import('../www/js/games/sudoku.js');
  const s = build(1, -7);
  assert.equal(s.g, 4);
  assert.equal(s.puzzles.length, 1);
  assert.equal(s.puzzles[0].givens.filter(Boolean).length, 11);
});

test('Missing Piece floor: 6 grids, one "same along the row" rule, 3 options', async () => {
  const { build } = await import('../www/js/games/piece.js');
  const s = build(1, -7);
  assert.equal(s.trials.length, 6);
  for (const t of s.trials) {
    assert.deepEqual(t.rules.map((r) => [r.kind, r.axis]), [['same', 'row']]);
    assert.equal(t.options.length, 3);
  }
});

test('Number Chain floor: 5 rounds of 2 steps, ± 1–5 only, cards 2.05× as long, step 1 kept on screen', async () => {
  const { build } = await import('../www/js/games/chain.js');
  const s = build(1, -7);
  assert.equal(s.rounds.length, 5);
  assert.equal(s.keepFirst, true);
  for (const r of s.rounds) {
    assert.equal(r.steps.length, 2);
    assert.ok(r.steps.every((st) => (st.op === '+' || st.op === '−') && st.n <= 5));
  }
});

test('Number Forge floor: 2 boards of 3 tiles, one + or − makes the target', async () => {
  const { build } = await import('../www/js/games/forge.js');
  const s = build(1, -7);
  assert.equal(s.boards.length, 2);
  for (const b of s.boards) {
    assert.equal(b.tiles.length, 3);
    assert.equal(b.sol.length, 1);
    assert.ok(['+', '−'].includes(b.sol[0][1]));
  }
});
