import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../www/js/quests.js';
import * as P from '../www/js/progress.js';

test('plan is deterministic, 3 distinct ids, workout first, varies by day', () => {
  const plans = new Set();
  let day = '2026-12-01';
  for (let i = 0; i < 30; i++, day = P.addDays(day, 1)) {
    const p = Q.plan(day);
    assert.deepEqual(p, Q.plan(day));
    assert.equal(p.length, 3);
    assert.equal(new Set(p).size, 3);
    assert.equal(p[0], 'workout');
    for (const id of p) assert.ok(Q.questById(id), id);
    plans.add(p.join(','));
  }
  assert.ok(plans.size >= 5, `distinct plans ${plans.size}`);
  assert.equal(Q.questById('workout').text, 'Finish a Mind Trail stage', '3.2 wording; id and metric unchanged');
  assert.equal(Q.questById('workout').metric, 'workout');
});

const withPlan = (ids, fn) => { Q.__setPlan(ids); try { fn(); } finally { Q.__setPlan(null); } };
const S = (o) => ({ game: 'sum', mode: 'level', level: 1, passed: true, stars: 2, firstClear: false, ...o });

test('track + status per metric', () => {
  withPlan(['workout', 'stars6', 'three1'], () => {
    const t = Q.freshToday('2026-12-10');
    Q.track(t, S({ stars: 3 }));
    let st = Q.status(t);
    assert.deepEqual(st.map((q) => [q.id, q.value, q.done]), [['workout', 0, false], ['stars6', 3, false], ['three1', 1, true]]);
    Q.track(t, S({ stars: 3 }));
    Q.track(t, { streak: 1, milestone: 0, xp: 55 });
    st = Q.status(t);
    assert.ok(st.every((q) => q.done));
    assert.equal(st[1].value, 6);
  });
  withPlan(['clears3', 'games3', 'mahjong1'], () => {
    const t = Q.freshToday('2026-12-10');
    Q.track(t, S({ firstClear: true }));
    Q.track(t, S({ game: 'spin', passed: false, stars: 0, firstClear: false }));
    Q.track(t, { game: 'mahjong', mode: 'daily', level: 0, passed: true, stars: 2, firstClear: false });
    let st = Q.status(t);
    assert.deepEqual(st.map((q) => q.value), [1, 3, 1]);
    assert.ok(st[1].done && st[2].done && !st[0].done);
    Q.track(t, { game: 'mahjong', mode: 'level', level: 5, passed: true, stars: 1, firstClear: true });
    Q.track(t, { game: 'zen', mode: 'level', level: 3, passed: true, stars: 3, firstClear: true }); // zen does not count as a clear
    st = Q.status(t);
    assert.equal(st[0].value, 2);
    assert.equal(t.zen, 1);
    assert.equal(t.mahjong, 2);
  });
  withPlan(['workout', 'zen1', 'stars6'], () => {
    const t = Q.freshToday('2026-12-10');
    Q.track(t, { game: 'zen', mode: 'level', level: 3, passed: true, stars: 1, firstClear: true });
    assert.equal(Q.status(t)[1].done, true);
  });
});

test('claim pays each quest once (25) and the bonus once (50)', () => {
  withPlan(['workout', 'three1', 'stars6'], () => {
    const t = Q.freshToday('2026-12-10');
    assert.deepEqual(Q.claim(t), { xp: 0, newlyDone: [], allDone: false, bonus: false });
    Q.track(t, S({ stars: 3 }));
    let c = Q.claim(t);
    assert.equal(c.xp, 25); assert.deepEqual(c.newlyDone, ['three1']);
    assert.equal(Q.claim(t).xp, 0);
    Q.track(t, { kind: 'workout' });
    Q.track(t, S({ stars: 3 }));
    c = Q.claim(t);
    assert.equal(c.xp, 25 + 25 + 50);
    assert.ok(c.allDone && c.bonus);
    assert.deepEqual(c.newlyDone.sort(), ['stars6', 'workout']);
    c = Q.claim(t);
    assert.equal(c.xp, 0); assert.equal(c.bonus, false); assert.equal(c.allDone, true);
    assert.ok(Q.status(t).every((q) => q.paid));
  });
});

test('a day change resets today', () => {
  const v3 = { today: null };
  const t = Q.ensureToday(v3, '2026-12-10');
  t.stars = 4;
  assert.equal(Q.ensureToday(v3, '2026-12-10').stars, 4);
  const t2 = Q.ensureToday(v3, '2026-12-11');
  assert.equal(t2.day, '2026-12-11');
  assert.equal(t2.stars, 0);
  assert.deepEqual(t2.paid, [false, false, false]);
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
