import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ACH from '../www/js/achievements.js';
import * as P from '../www/js/progress.js';

const fresh = () => { const d = { xp: 0, level: 1, stars: {}, hunt: { level: 1, best: {} }, streak: P.freshStreak(), v3: { ach: {}, counters: {} } }; P.ensureGames(d); return d; };

test('49 trophies: 41 active (36 of 4.0, the four Daily ones and Full House), the Mahjong / Zen / Quests ones retired', () => {
  assert.equal(ACH.ACHIEVEMENTS.length, 49);
  assert.equal(ACH.ACTIVE.length, 41);
  assert.equal(new Set(ACH.ACHIEVEMENTS.map((a) => a.id)).size, 49);
  for (const a of ACH.ACHIEVEMENTS) {
    assert.ok([1, 2, 3].includes(a.tier), a.id);
    assert.ok(ACH.GROUPS.includes(a.group) || ACH.RETIRED_GROUPS.includes(a.group), a.id);
    assert.ok(a.target > 0 && a.name && a.desc, a.id);
    assert.equal(!!a.retired, ACH.RETIRED_GROUPS.includes(a.group), a.id);
  }
  for (const id of ['mj-20', 'mj-2000', 'zen-10', 'zen-100', 'quests-10', 'quests-100']) assert.ok(ACH.byId(id).retired, id);
  const tier = (id) => ACH.byId(id).tier;
  assert.equal(tier('stars-50'), 1); assert.equal(tier('stars-250'), 2); assert.equal(tier('stars-1000'), 3);
  assert.equal(tier('streak-100'), 3); assert.equal(tier('campaign-6'), 3);
  assert.equal(tier('campaign-1'), 1); assert.equal(tier('first-clear'), 1);
  assert.ok(ACH.GROUPS.includes('Words'));
  for (const id of ['dw-1', 'dw-7', 'dw-30', 'dw-2']) assert.equal(ACH.byId(id).group, 'Words', id);
  assert.equal(ACH.byId('workouts-10').desc, 'Reach your daily goal on 10 days.');
  for (const a of ACH.ACTIVE) assert.doesNotMatch(a.desc, /workout|mahjong|zen/i, a.id);
});

test('retired trophies are never granted but stay shown when earned', () => {
  const d = fresh();
  d.level = 2001; d.hunt.level = 500; d.v3.counters = { questsDone: 500 };
  const e = ACH.evaluate(d);
  for (const id of ['mj-20', 'zen-10', 'quests-10']) assert.ok(!e.includes(id), id);
  assert.ok(!ACH.shown(d).some((a) => a.retired));
  d.v3.ach['mj-20'] = '2025-03-01';
  const s = ACH.shown(d).map((a) => a.id);
  assert.ok(s.includes('mj-20') && !s.includes('mj-100'));
  assert.equal(s.length, 42);
});

test('daily word trophies read data.v3.word', () => {
  const d = fresh();
  d.v3.word = { n: 7, best: 2 };
  const e = ACH.evaluate(d);
  for (const id of ['dw-1', 'dw-7', 'dw-2']) assert.ok(e.includes(id), id);
  assert.ok(!e.includes('dw-30'));
  d.v3.word = { n: 3, best: 3 };
  assert.ok(!ACH.evaluate(d).includes('dw-2'));
});

test('every value is a finite number for a fresh save and for { tutorialDone: true }', () => {
  for (const d of [fresh(), { tutorialDone: true }, {}]) {
    for (const a of ACH.ACHIEVEMENTS) {
      const v = a.value(d);
      assert.ok(Number.isFinite(v), `${a.id} -> ${v}`);
      const p = ACH.progressOf(d, a.id);
      assert.ok(Number.isFinite(p.value) && p.target === a.target, a.id);
    }
    assert.deepEqual(ACH.evaluate(d), []);
  }
});

test('grant is idempotent and writes the day', () => {
  const d = fresh();
  d.streak.best = 7;
  const g1 = ACH.grant(d, '2026-12-10');
  assert.ok(g1.includes('streak-3') && g1.includes('streak-7'));
  assert.ok(!g1.includes('streak-30'));
  assert.equal(d.v3.ach['streak-7'], '2026-12-10');
  assert.deepEqual(ACH.grant(d, '2026-12-11'), []);
  assert.equal(d.v3.ach['streak-7'], '2026-12-10');
  assert.deepEqual(ACH.progressOf(d, 'streak-30'), { value: 7, target: 30, done: false });
});

test('campaigns, stars, stages, bosses, perfect', () => {
  const d = fresh();
  d.level = 21; d.stars = { 1: 3, 2: 3 };
  assert.ok(!ACH.evaluate(d).includes('first-clear'), 'Mahjong levels no longer count');
  d.games.spin.level = 201;
  assert.ok(ACH.evaluate(d).includes('first-clear'));
  assert.ok(ACH.evaluate(d).includes('campaign-1'));
  assert.ok(!ACH.evaluate(d).includes('campaign-6'));
  d.games.spin.level = 1;
  for (let n = 1; n <= 10; n++) d.games.sum.stars[n] = 3;
  d.games.sum.level = 11;
  assert.equal(ACH.totalStars(d), 30);
  assert.equal(ACH.perfectStages(d), 1);
  assert.equal(ACH.bossesCleared(d), 1);
  assert.equal(ACH.stagesDone(d), 1);
  const e = ACH.evaluate(d);
  for (const id of ['stage-1', 'perfect-stage']) assert.ok(e.includes(id), id);
  assert.ok(!e.includes('stars-50') && !e.includes('boss-10') && !e.includes('stages-10'));
  assert.equal(ACH.levelsCleared(d), 10);
});

test('counters, player level, focus best and quests', () => {
  const d = fresh();
  d.v3.counters = { workouts: 10, threeStar: 1, questsDone: 10 };
  d.xp = P.xpForLevel(10);
  d.v3.records = { focusBest: 260 };
  const e = ACH.evaluate(d);
  for (const id of ['first-workout', 'workouts-10', 'first-3star', 'plv-10', 'focus-250']) assert.ok(e.includes(id), id);
  assert.ok(!e.includes('quests-10') && !e.includes('plv-25') && !e.includes('workouts-50') && !e.includes('focus-500'));
  for (const id of ['spin', 'glow', 'sum', 'ink', 'odd']) d.games[id].plays = 1;
  assert.equal(ACH.progressOf(d, 'all-six').value, 5);
  d.games.nextup.plays = 2;
  assert.ok(ACH.evaluate(d).includes('all-six'));
});

test('3.3 trophies: all-six still earned by a 3.2 save; all-ten, Word Gardener, Green Thumb', () => {
  const games = {};
  for (const id of ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup']) games[id] = { level: 3, plays: 2, stars: { 1: 2, 2: 2 } };
  const old = { xp: 500, games, v3: { counters: {} } };
  const e = ACH.evaluate(old);
  assert.ok(e.includes('all-six'));
  assert.ok(!e.includes('all-ten') && !e.includes('vine-10') && !e.includes('vine-2'));
  assert.equal(ACH.byId('all-six').desc, 'Play six different brain games.');
  assert.equal(ACH.byId('all-ten').name, 'Full Bouquet');
  for (const id of ['vine', 'drift', 'stones', 'twin']) games[id] = { level: 2, plays: 1, stars: { 1: 1 } };
  games.vine.level = 11;
  old.v3.counters.vineIn2 = 1;
  const f = ACH.evaluate(old);
  for (const id of ['all-ten', 'vine-10', 'vine-2']) assert.ok(f.includes(id), id);
  assert.equal(ACH.FOCUS_IDS.length, P.GAME_META.length); // 5.0: the new games join as they ship
});

test('week-7 Full Week: seven goal days in a row; a rain-check day breaks the run', () => {
  const d = fresh();
  const days = {};
  for (let i = 1; i <= 6; i++) days[`2026-12-0${i}`] = 1;
  d.streak = { ...P.freshStreak(), count: 6, best: 6, days };
  assert.equal(ACH.goalRun(d), 6);
  assert.ok(!ACH.grant(d, '2026-12-06').includes('week-7'));
  d.streak.days['2026-12-07'] = 2; d.streak.days['2026-12-08'] = 1;
  assert.equal(ACH.goalRun(d), 6, 'covered, not met');
  d.streak.days['2026-12-07'] = 1;
  assert.equal(ACH.goalRun(d), 8);
  assert.ok(ACH.grant(d, '2026-12-08').includes('week-7'));
  assert.equal(ACH.byId('week-7').group, 'Daily');
});

test('Daily trophies: First Bloom, 7 and 30 full days (any days) from v3.daily.full', () => {
  const d = fresh();
  d.v3.daily = { full: 1 };
  let e = ACH.evaluate(d);
  assert.ok(e.includes('day-1') && !e.includes('day-7'));
  d.v3.daily.full = 30;
  e = ACH.evaluate(d);
  for (const id of ['day-1', 'day-7', 'day-30']) assert.ok(e.includes(id), id);
  for (const id of ['day-1', 'day-7', 'day-30', 'week-7']) assert.equal(ACH.byId(id).group, 'Daily', id);
});

test('Full House (WP17): all fifteen brain games played', () => {
  const d = fresh();
  const ids = P.GAME_META.map((g) => g.id);
  assert.equal(ids.length, 15);
  for (const id of ids.slice(0, 14)) d.games[id].plays = 1;
  assert.ok(!ACH.evaluate(d).includes('all-15'));
  assert.ok(ACH.evaluate(d).includes('all-ten'));
  d.games[ids[14]].plays = 1;
  assert.ok(ACH.evaluate(d).includes('all-15'));
  assert.equal(ACH.byId('all-15').tier, 3);
});
