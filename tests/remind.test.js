// Daily reminder schedule (DESIGN-v3 §8.2, WP5 acceptance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, NOTIF_IDS, COPY, parseTime, timeValue } from '../www/js/remind.js';

const H = 3600000;
const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min, 0, 0);

function check(list, now, hour, minute) {
  assert.equal(list.length, 7);
  for (const t of list) {
    assert.ok(t instanceof Date);
    assert.equal(t.getHours(), hour);
    assert.equal(t.getMinutes(), minute);
    assert.ok(t.getTime() > now.getTime(), 'in the future');
  }
  for (let i = 1; i < list.length; i++) {
    const gap = list[i] - list[i - 1];
    assert.ok(Math.abs(gap - 24 * H) <= H, `24 h apart (±1 h for DST), got ${gap / H} h`); // exact outside DST changes
  }
}

test('ids 1001–1007 and calm copy', () => {
  assert.deepEqual(NOTIF_IDS, [1001, 1002, 1003, 1004, 1005, 1006, 1007]);
  assert.equal(COPY.title, 'Your next Mind Trail stage is ready');
  assert.doesNotMatch(COPY.title + COPY.body, /streak|lose|miss|!/i);
});

test('plan: 7 times at the chosen time, starting today when it is still ahead', () => {
  const now = at(2026, 12, 10, 9, 30);
  const list = plan(now, { hour: 19, minute: 0 }, false);
  check(list, now, 19, 0);
  assert.equal(list[0].getDate(), 10);
  assert.equal(list[6].getDate(), 16);
  for (let i = 1; i < 7; i++) assert.equal(list[i] - list[i - 1], 24 * H);
});

test('plan: skips today when the workout is done', () => {
  const now = at(2026, 12, 10, 9, 30);
  const list = plan(now, { hour: 19, minute: 0 }, true);
  check(list, now, 19, 0);
  assert.equal(list[0].getDate(), 11);
});

test('plan: skips today when the time has passed (or is now)', () => {
  const now = at(2026, 12, 10, 19, 45);
  const list = plan(now, { hour: 19, minute: 30 }, false);
  check(list, now, 19, 30);
  assert.equal(list[0].getDate(), 11);
  const exact = at(2026, 12, 10, 7, 15);
  assert.equal(plan(exact, { hour: 7, minute: 15 }, false)[0].getDate(), 11);
});

test('plan: crosses month and year ends', () => {
  const now = at(2026, 12, 29, 22, 0);
  const list = plan(now, { hour: 8, minute: 5 }, false);
  check(list, now, 8, 5);
  assert.equal(list[0].getDate(), 30);
  assert.equal(list[6].getFullYear(), 2027);
  assert.equal(list[6].getMonth(), 0);
  assert.equal(list[6].getDate(), 5);
});

test('time helpers', () => {
  assert.deepEqual(parseTime('07:05'), { hour: 7, minute: 5 });
  assert.equal(parseTime('nope'), null);
  assert.equal(timeValue({ hour: 7, minute: 5 }), '07:05');
});
