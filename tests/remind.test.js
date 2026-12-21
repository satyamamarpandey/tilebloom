// Daily reminder v2 (DESIGN-v5 §4): five per plan on days 0, 1, 2, 4, 6; texts by position; the
// time picker's range; pausing after two long absences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../www/js/remind.js';

const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min, 0, 0);
const day = (t) => `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`;
const ALL_TEXT = Object.values(R.TEXTS);

function check(list, hour, minute) {
  assert.equal(list.length, 5, 'five at most');
  assert.deepEqual(list.map((n) => n.id), [1001, 1002, 1003, 1004, 1005]);
  const days = list.map((n) => day(n.at));
  assert.equal(new Set(days).size, 5, 'never two on one day');
  for (const n of list) {
    assert.equal(n.at.getHours(), hour);
    assert.equal(n.at.getMinutes(), minute);
    const m = n.at.getHours() * 60 + n.at.getMinutes();
    assert.ok(m >= 7 * 60 && m <= 21 * 60, 'within 07:00–21:00');
  }
}
const offsets = (list) => list.map((n) => Math.round((n.at - list[0].at) / 864e5));

test('plan: today when the time is ahead and the goal is not done; offsets 0, 1, 2, 4, 6', () => {
  const list = R.plan(at(2026, 12, 10, 9, 30), { hour: 18, minute: 30 }, { goalDoneToday: false });
  check(list, 18, 30);
  assert.equal(list[0].at.getDate(), 10);
  assert.deepEqual(offsets(list), [0, 1, 2, 4, 6]);
  assert.equal(list[4].at.getDate(), 16);
});

test('plan: tomorrow when the goal is done or the time has passed (or is now)', () => {
  assert.equal(R.plan(at(2026, 12, 10, 9, 30), { hour: 18, minute: 30 }, { goalDoneToday: true })[0].at.getDate(), 11);
  assert.equal(R.plan(at(2026, 12, 10, 19, 45), { hour: 19, minute: 30 }, {})[0].at.getDate(), 11);
  assert.equal(R.plan(at(2026, 12, 10, 7, 30), { hour: 7, minute: 30 }, {})[0].at.getDate(), 11);
  const y = R.plan(at(2026, 12, 29, 22, 0), { hour: 8, minute: 0 }, {});
  check(y, 8, 0);
  assert.deepEqual([y[4].at.getFullYear(), y[4].at.getMonth(), y[4].at.getDate()], [2027, 0, 5]);
});

test('plan: a stored time outside the range is clamped', () => {
  check(R.plan(at(2026, 12, 10, 5, 0), { hour: 23, minute: 30 }, {}), 21, 0);
  check(R.plan(at(2026, 12, 10, 5, 0), { hour: 5, minute: 0 }, {}), 7, 0);
});

test('texts by position: A rotates (A4 only from streak 2), B1 needs streak 2 and a rain check, then C, D, E', () => {
  const keys = (ctx) => R.plan(at(2026, 12, 10, 6, 0), { hour: 9, minute: 0 }, ctx).map((n) => n.key);
  assert.deepEqual(keys({ streak: 0, rainChecks: 0, dayNum: 0 }), ['A1', 'B2', 'C', 'D', 'E']);
  assert.deepEqual(keys({ streak: 1, rainChecks: 1, dayNum: 1 }), ['A2', 'B2', 'C', 'D', 'E']);
  assert.deepEqual(keys({ streak: 5, rainChecks: 0, dayNum: 2 }), ['A3', 'B2', 'C', 'D', 'E']);
  assert.deepEqual(keys({ streak: 5, rainChecks: 1, dayNum: 3 }), ['A4', 'B1', 'C', 'D', 'E']);
  const firsts = (streak) => new Set(Array.from({ length: 12 }, (_, d) => R.textFor(0, { streak, dayNum: d }).key));
  assert.deepEqual([...firsts(0)].sort(), ['A1', 'A2', 'A3']);
  assert.deepEqual([...firsts(1)].sort(), ['A1', 'A2', 'A3']);
  assert.deepEqual([...firsts(2)].sort(), ['A1', 'A2', 'A3', 'A4']);
  assert.equal(R.textFor(0, { streak: 5, dayNum: 3 }).title, 'Day 6 of your streak');
});

test('tone rules (§4.5): no exclamation marks, no loss words, short, nothing about health, memory or age', () => {
  for (const t of ALL_TEXT) {
    assert.ok(t.title.length <= 40, t.title);
    assert.ok(t.body.length <= 90, t.body);
    const s = `${t.title} ${t.body}`;
    assert.doesNotMatch(s, /!/);
    assert.doesNotMatch(s, /\b(lose|lost|miss|don't|don’t|hurry up|last chance|streak will)\b/i, s);
    assert.doesNotMatch(s, /health|memory|brain age|dementia|aging|ageing|years old/i, s);
  }
});

test('the time picker: presets, ± 30 min stops at 07:00 and 21:00, first-offer default', () => {
  assert.deepEqual(R.PRESETS.map(([n, h, m]) => `${n} ${R.timeValue({ hour: h, minute: m })}`), ['Morning 09:00', 'Midday 12:30', 'Evening 18:30', 'Night 20:00']);
  assert.deepEqual(R.stepTime({ hour: 20, minute: 30 }, 30), { hour: 21, minute: 0 });
  assert.deepEqual(R.stepTime({ hour: 21, minute: 0 }, 30), { hour: 21, minute: 0 });
  assert.deepEqual(R.stepTime({ hour: 7, minute: 0 }, -30), { hour: 7, minute: 0 });
  assert.deepEqual(R.stepTime({ hour: 7, minute: 30 }, -30), { hour: 7, minute: 0 });
  assert.deepEqual(R.clampTime({ hour: 23, minute: 59 }), { hour: 21, minute: 0 });
  assert.deepEqual(R.defaultTime(at(2026, 12, 10, 14, 10)), { hour: 14, minute: 0 });
  assert.deepEqual(R.defaultTime(at(2026, 12, 10, 14, 20)), { hour: 14, minute: 30 });
  assert.deepEqual(R.defaultTime(at(2026, 12, 10, 6, 0)), { hour: 8, minute: 0 });
  assert.deepEqual(R.defaultTime(at(2026, 12, 10, 23, 40)), { hour: 20, minute: 30 });
  assert.deepEqual(R.parseTime('07:05'), { hour: 7, minute: 5 });
  assert.equal(R.parseTime('nope'), null);
});

test('lapses: two absences of 8 days or more pause the reminder; seven goal days reset them', () => {
  const r = { on: true, lastOpen: '2026-11-01', lapses: 0 };
  assert.deepEqual(R.noteOpen(r, '2026-11-08'), { paused: false }, '7 days: not a lapse');
  assert.equal(r.lapses, 0);
  R.noteOpen(r, '2026-11-16');
  assert.deepEqual([r.lapses, r.on], [1, true]);
  R.noteGoal(r, 6);
  assert.equal(r.lapses, 1);
  assert.deepEqual(R.noteOpen(r, '2026-11-30'), { paused: true });
  assert.deepEqual([r.lapses, r.on, r.paused, r.lastOpen], [2, false, true, '2026-11-30']);
  const s = { on: true, lastOpen: '2026-11-01', lapses: 1 };
  R.noteGoal(s, 7);
  assert.equal(s.lapses, 0);
  const off = { on: false, lastOpen: '2026-01-01', lapses: 0 };
  R.noteOpen(off, '2026-11-30');
  assert.equal(off.lapses, 0, 'only counts while reminders are on');
});

// 5.2 (DESIGN-v5.2 §2.9): the question is its own sheet after the goal sheet; the offer rule is the same
test('the reminder question: at most twice (the first goal day, then streak day 3), and its words', async () => {
  const R = await import('../www/js/remind.js');
  assert.equal(R.shouldOffer({ asked: 0 }, 1, true), true, 'the first goal day');
  assert.equal(R.shouldOffer({ asked: 0 }, 1, false), false, 'not on a later goal day before the first');
  assert.equal(R.shouldOffer({ asked: 1 }, 2, false), false, 'streak day 2: no');
  assert.equal(R.shouldOffer({ asked: 1 }, 3, false), true, 'once more at streak day 3');
  assert.equal(R.shouldOffer({ asked: 2 }, 9, true), false, 'never a third time');
  assert.equal(R.shouldOffer({ asked: 0, on: true }, 1, true), false, 'not when it is on');
  assert.equal(R.MAX_OFFERS, 2);
  const q = R.offerText({ hour: 18, minute: 30 }, 'en-US');
  assert.equal(q.title, 'Want a reminder tomorrow?');
  assert.equal(q.body, 'One reminder a day, at 6:30 PM. You can change the time in Settings.');
});
