// Results words (DESIGN-v5 §2.6.6, DESIGN-v6 §6.9): one fixed line per case, one new thing in a fixed order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultLine, bannerFor, resultTitle, progressWords, phaseHint, countWord } from '../www/js/flowcopy.js';

test('resultLine: one fixed sentence per case', () => {
  assert.equal(resultLine({ passed: true }, { stars: 3 }), 'No mistakes.');
  // the line agrees with the Mistakes count in the strip under it
  assert.equal(resultLine({ passed: true }, { stars: 2, misses: 0 }), 'No mistakes.');
  assert.equal(resultLine({ passed: true }, { stars: 2, misses: 1 }), 'One mistake. No mistakes earns 3 stars.');
  assert.equal(resultLine({ passed: true }, { stars: 2, misses: 3 }), '3 mistakes. Fewer mistakes earn more stars.');
  assert.equal(resultLine({ passed: true }, { stars: 3, misses: 1 }), 'One mistake.');
  assert.equal(resultLine({ passed: true }, { stars: 2 }), 'One mistake. No mistakes earns 3 stars.');
  assert.equal(resultLine({ passed: true }, { stars: 1 }), 'You made it. Fewer mistakes earn more stars.');
  assert.equal(resultLine({ passed: true, hint: true }, { stars: 2 }), 'Solved with a hint: 2 stars at most.');
  assert.equal(resultLine({ passed: false }, { eased: true }), 'The next try will be a little gentler.');
  assert.equal(resultLine({ passed: false, count: { done: 4, of: 5, unit: 'rounds' } }), 'One more round to go. Try once more?');
  assert.equal(resultLine({ passed: false, count: { done: 2, of: 5, unit: 'rounds' } }), '3 more rounds to go. Try once more?');
  assert.equal(resultLine({ passed: false }), 'Try once more?');
  for (const s of [resultLine({ passed: true }, { stars: 2 }), resultLine({ passed: false, count: { done: 1, of: 9, unit: 'numbers' } })]) {
    assert.ok(s.split(/\s+/).length <= 12, s);
  }
});

test('bannerFor: a new game first, then a trophy; null when nothing new (a new rank shows on the rank row)', () => {
  const all = { games: [{ id: 'sum', name: 'Math Rush' }], badges: [{ id: 'first-clear', name: 'First Bloom' }] };
  assert.deepEqual(bannerFor(all), { kind: 'game', id: 'sum', name: 'Math Rush', sub: 'New game' });
  assert.deepEqual(bannerFor({ ...all, games: [] }), { kind: 'trophy', id: 'first-clear', name: 'First Bloom', sub: 'New trophy' });
  assert.equal(bannerFor({ rankUp: 5 }), null);
  assert.equal(bannerFor({}), null);
});

test('the phase line and what a round is called', () => {
  assert.equal(phaseHint('glow', 'Watch'), 'Remember the lit tiles');
  assert.equal(phaseHint('glow', 'Tap the lit tiles'), '', 'keeps its room');
  assert.equal(phaseHint('spin', 'Find 4'), null);
  assert.deepEqual(['glow', 'sudoku', 'spin'].map(countWord), ['Round', 'Board', 'Found']);
});

test('resultTitle and progress words', () => {
  assert.equal(resultTitle({ passed: true, level: 34 }), 'Level complete');
  assert.equal(resultTitle({ passed: true, mode: 'daily' }), 'Puzzle complete');
  assert.equal(resultTitle({ passed: true, mode: 'daily', guesses: 3 }), 'Solved in 3');
  assert.equal(resultTitle({ passed: false, progress: 0.8 }), 'Not this time');
  assert.equal(resultTitle({ passed: false }, { livesOut: true }), 'Out of lives');
  assert.equal(resultTitle({ passed: false, progress: 0.2, timeUp: true }), 'Out of time');
  assert.equal(resultTitle({ passed: false, progress: 0.2, timeUp: true }, { timed: false }), 'Not this time');
  assert.equal(progressWords({ count: { done: 4, of: 5, unit: 'rounds' } }), '4 of 5 rounds done');
  assert.equal(progressWords({}), null);
});

test('results words never use a percent sign (DESIGN-v5 §2.9)', () => {
  const cases = [];
  for (const passed of [true, false]) for (const progress of [0, 0.4, 0.8, 1]) for (const stars of [0, 1, 2, 3]) {
    const r = { passed, progress, level: 7, count: { done: Math.round(progress * 5), of: 5, unit: 'rounds' } };
    cases.push(resultTitle(r), resultTitle(r, { timed: true }), resultLine(r, { stars }), progressWords(r) || '');
  }
  for (const t of cases) assert.ok(!t.includes('%'), t);
});
