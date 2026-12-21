// Results words (DESIGN-v5 §2.6.6): one fixed sentence per case, one banner in a fixed order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultLine, bannerFor, resultTitle, progressWords } from '../www/js/flowcopy.js';

test('resultLine: one fixed sentence per case', () => {
  assert.equal(resultLine({ passed: true }, { stars: 3 }), 'No mistakes. Lovely.');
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

test('bannerFor: a new game first, then a trophy, then a rank; null when nothing happened', () => {
  const all = { games: [{ id: 'sum', name: 'Math Rush' }], badges: [{ id: 'first-clear', name: 'First Bloom' }], rankUp: 5 };
  assert.deepEqual(bannerFor(all), { kind: 'game', id: 'sum', text: 'New game: Math Rush' });
  assert.equal(bannerFor({ ...all, games: [] }).kind, 'trophy');
  assert.equal(bannerFor({ ...all, games: [] }).text, 'New trophy: First Bloom');
  assert.equal(bannerFor({ rankUp: 5 }).text, 'New rank! Rank 5');
  assert.equal(bannerFor({}), null);
});

test('resultTitle and progress words', () => {
  assert.equal(resultTitle({ passed: true, level: 34 }), 'Level 34 done!');
  assert.equal(resultTitle({ passed: true, level: 40, boss: true }), 'Level 40 done!'); // 5.2
  assert.equal(resultTitle({ passed: false, progress: 0.8 }), 'So close!');
  assert.equal(resultTitle({ passed: false, progress: 0.2 }), 'Not this time');
  assert.equal(resultTitle({ passed: false, progress: 0.2, timeUp: true }), 'Time ran out');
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
