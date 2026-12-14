// In-app review eligibility (DESIGN-v3 §8.1, WP5 acceptance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATE, DELAY, MOMENTS, eligible, recordAsk, daysBetween } from '../www/js/rate.js';

const TODAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 18, 0, 0);
const v3 = (o = {}) => ({
  onboarded: true, sessions: 6, playDays: 2, firstDay: '2026-12-01', rate: { asks: [], lastVersion: null }, ...o,
});
const ctx = (o = {}) => ({ today: TODAY, platform: 'android', moment: 'goal', lastFailAt: null, now: NOW, version: '3.0.0', ...o });
const daysAgo = (n) => { const d = new Date(Date.UTC(2026, 11, 10) - n * 86400000); return d.toISOString().slice(0, 10); };

test('thresholds match the spec', () => {
  assert.deepEqual(RATE, { minSessions: 6, minPlayDays: 2, minDaysSinceInstall: 1, cooldownDays: 60, maxPerYear: 3, noFailWithinMs: 120000 });
  assert.deepEqual(DELAY, { goal: 2000, boss3: 2500, daily5: 2500, unlock: 2500 });
  assert.deepEqual(MOMENTS, ['goal', 'boss3', 'daily5', 'unlock']);
  assert.equal(daysBetween('2026-12-01', TODAY), 9);
});

test('eligible with every condition met, on android and ios', () => {
  assert.equal(eligible(v3(), ctx()), true);
  assert.equal(eligible(v3(), ctx({ platform: 'ios' })), true);
  for (const moment of MOMENTS) assert.equal(eligible(v3(), ctx({ moment })), true, moment);
  for (const moment of ['results3', 'wdone', 'mahjong3', undefined]) assert.equal(eligible(v3(), ctx({ moment })), false, `4.0 moment ${moment}`);
});

test('never on the web', () => {
  assert.equal(eligible(v3(), ctx({ platform: 'web' })), false);
  assert.equal(eligible(v3(), ctx({ platform: undefined })), false);
});

test('session count: false with 5, true with 6', () => {
  assert.equal(eligible(v3({ sessions: 5 }), ctx()), false);
  assert.equal(eligible(v3({ sessions: 6 }), ctx()), true);
});

test('play days: false with 1, true with 2', () => {
  assert.equal(eligible(v3({ playDays: 1 }), ctx()), false);
  assert.equal(eligible(v3({ playDays: 2 }), ctx()), true);
});

test('days since install: false on the install day, true after 1; false when unknown', () => {
  assert.equal(eligible(v3({ firstDay: daysAgo(0) }), ctx()), false);
  assert.equal(eligible(v3({ firstDay: daysAgo(1) }), ctx()), true);
  assert.equal(eligible(v3({ firstDay: daysAgo(2) }), ctx()), true);
  assert.equal(eligible(v3({ firstDay: null }), ctx()), false);
});

test('cooldown: false within 60 days of the last ask', () => {
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(1)], lastVersion: '3.0.0' } }), ctx()), false);
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(59)], lastVersion: '3.0.0' } }), ctx()), false);
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(60)], lastVersion: '3.0.0' } }), ctx()), true);
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(59)], lastVersion: '2.0.0' } }), ctx()), false, 'a new version does not skip the cooldown');
});

test('yearly cap: false with 3 asks in the last 365 days', () => {
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(300), daysAgo(200), daysAgo(100)], lastVersion: '2.0.0' } }), ctx()), false);
  assert.equal(eligible(v3({ rate: { asks: [daysAgo(400), daysAgo(200), daysAgo(100)], lastVersion: '2.0.0' } }), ctx()), true);
});

test('no fail in the last 120 s: false at 60 s, true at 121 s', () => {
  assert.equal(eligible(v3(), ctx({ lastFailAt: NOW - 60000 })), false);
  assert.equal(eligible(v3(), ctx({ lastFailAt: NOW - 121000 })), true);
});

test('false while onboarding is not done or in coach mode', () => {
  assert.equal(eligible(v3({ onboarded: false }), ctx()), false);
  assert.equal(eligible(v3(), ctx({ coach: true })), false);
});

test('recordAsk keeps at most 6 entries and sets lastVersion', () => {
  const s = v3();
  for (let i = 0; i < 9; i++) recordAsk(s, daysAgo(900 - i * 100), '3.0.' + i);
  assert.equal(s.rate.asks.length, 6);
  assert.equal(s.rate.asks[5], daysAgo(100));
  assert.equal(s.rate.lastVersion, '3.0.8');
  const bare = { onboarded: true };
  recordAsk(bare, TODAY, '3.0.0');
  assert.deepEqual(bare.rate, { asks: [TODAY], lastVersion: '3.0.0' });
  // recording makes the next check fail (cooldown)
  assert.equal(eligible(recordAsk(v3(), TODAY, '3.0.0'), ctx()), false);
});

test('5.0 never rules: not in the first session, not when the player struggled this session', () => {
  assert.equal(eligible(v3(), ctx({ firstSession: true })), false);
  assert.equal(eligible(v3(), ctx({ struggled: true })), false);
  assert.equal(eligible(v3(), ctx({ firstSession: false, struggled: false })), true);
});
