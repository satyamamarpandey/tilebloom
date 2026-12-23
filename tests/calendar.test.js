// Month calendar (DESIGN-v5 §3.4): cells, marks, labels and the month limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../www/js/calendar.js';

const D = '2026-12-14'; // a Monday
const save = (extra = {}) => ({
  streak: { count: 5, best: 9, last: '2026-12-13', freezes: 2, days: { '2026-12-01': 1, '2026-12-02': 1, '2026-12-03': 1, '2026-12-05': 2, '2026-12-06': 1 } },
  v3: { firstDay: '2026-06-20', daily: { log: { '2026-12-03': '32133', '2026-12-06': '31-33' } }, ...extra },
});

test('monthGrid: Monday first, padded to whole weeks, one cell per day', () => {
  const g = C.monthGrid(2026, 11, save(), D);
  assert.equal(g.title, 'December 2026');
  assert.equal(g.cells.length % 7, 0);
  // 1 December 2026 is a Tuesday: one pad cell
  assert.equal(g.cells[0], null);
  assert.equal(g.cells[1].n, 1);
  const real = g.cells.filter(Boolean);
  assert.equal(real.length, 31);
  assert.equal(real[30].key, '2026-12-31');
});

test('monthGrid marks: played, all 5 puzzles, spare day, today; a plain number otherwise', () => {
  const g = C.monthGrid(2026, 11, save(), D);
  const at = (n) => g.cells.find((c) => c && c.n === n);
  assert.equal(at(1).mark, 'goal');
  assert.equal(at(3).mark, 'flower', 'goal day with all five solved');
  assert.equal(at(6).mark, 'goal', 'one miss: not a flower');
  assert.equal(at(5).mark, 'rain');
  assert.equal(at(4).mark, null);
  assert.equal(at(14).today, true);
  assert.equal(at(20).future, true);
  assert.equal(at(3).label, 'Thursday 3 December: played, all 5 puzzles');
  assert.equal(at(5).label, 'Saturday 5 December: spare day');
  assert.equal(at(4).label, 'Friday 4 December: not played');
  assert.equal(at(14).label, 'Monday 14 December, today: not played yet');
  assert.equal(at(20).label, 'Sunday 20 December');
});

test('month limits: back to the month of firstDay, at most 12 months shown; no next in the current month', () => {
  let g = C.monthGrid(2026, 11, save(), D);
  assert.equal(g.next, null);
  assert.deepEqual(g.prev, { year: 2026, month: 10 });
  g = C.monthGrid(2026, 5, save(), D);
  assert.equal(g.prev, null, 'June 2026 holds firstDay');
  assert.deepEqual(g.next, { year: 2026, month: 6 });
  const old = save({ firstDay: '2024-01-05' });
  const lim = C.limits(old, D);
  assert.deepEqual(lim.min, { year: 2026, month: 0 }, 'January 2026: the current month and 11 before it');
  assert.equal(C.monthGrid(2026, 0, old, D).prev, null);
  assert.deepEqual(C.limits({ streak: {}, v3: {} }, D).min, { year: 2026, month: 11 }, 'a new player: this month only');
});

test('the summary line: streak, best and spare days', () => {
  assert.equal(C.streakLine(save(), D), '5 days in a row · best 9');
  assert.equal(C.streakLine({ streak: { count: 0, best: 3 } }, D), 'No streak yet · best 3');
  assert.equal(C.summaryLine(save(), D), '5 days in a row · best 9 · 2 spare days');
  assert.equal(C.summaryLine({ streak: { count: 0, best: 3, freezes: 1 } }, D), 'No streak yet · best 3 · 1 spare day');
  assert.match(C.summaryLine({ streak: { count: 0, best: 3, freezes: 9 } }, D), / · 3 spare days$/, 'never more than the cap');
});
