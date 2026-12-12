import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../www/js/quests.js';

test('4.0: daily quests are gone, only the week helpers stay', () => {
  assert.deepEqual(Object.keys(Q).sort(), ['TUNING', 'weekDays', 'weekDots', 'weekKey', 'weekProgress']);
});

test('week maths', () => {
  assert.equal(Q.weekKey('2026-12-10'), '2026-12-07');
  assert.equal(Q.weekKey('2026-12-07'), '2026-12-07');
  assert.equal(Q.weekKey('2026-12-13'), '2026-12-07');
  assert.equal(Q.weekKey('2026-12-14'), '2026-12-14');
  assert.equal(Q.weekKey('2027-01-01'), '2026-12-28');
  const days = Q.weekDays('2026-12-10');
  assert.equal(days.length, 7);
  assert.equal(days[0], '2026-12-07'); assert.equal(days[6], '2026-12-13');
  const data = { streak: { days: { '2026-12-06': 1, '2026-12-07': 1, '2026-12-08': 2, '2026-12-09': 1, '2026-12-14': 1 } }, v3: { week: { key: null, paid: false } } };
  assert.deepEqual(Q.weekProgress(data, '2026-12-10'), { done: 2, target: 5, paid: false });
  data.v3.week = { key: '2026-12-07', paid: true };
  assert.equal(Q.weekProgress(data, '2026-12-10').paid, true);
  assert.equal(Q.weekProgress(data, '2026-12-14').paid, false);
  const dots = Q.weekDots(data, '2026-12-10');
  assert.deepEqual(dots.map((d) => d.state), ['done', 'rain', 'done', 'today', 'future', 'future', 'future']);
});
