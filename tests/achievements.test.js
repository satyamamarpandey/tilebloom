import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ACH from '../www/js/achievements.js';
import * as P from '../www/js/progress.js';

const fresh = () => { const d = { xp: 0, level: 1, stars: {}, hunt: { level: 1, best: {} }, streak: P.freshStreak(), v3: { ach: {}, counters: {} } }; P.ensureGames(d); return d; };

test('40 unique achievements with tiers, groups and targets (37 + three in 3.3)', () => {
  assert.equal(ACH.ACHIEVEMENTS.length, 40);
  assert.equal(new Set(ACH.ACHIEVEMENTS.map((a) => a.id)).size, 40);
  for (const a of ACH.ACHIEVEMENTS) {
    assert.ok([1, 2, 3].includes(a.tier), a.id);
    assert.ok(ACH.GROUPS.includes(a.group), a.id);
    assert.ok(a.target > 0 && a.name && a.desc, a.id);
  }
  const tier = (id) => ACH.byId(id).tier;
  assert.equal(tier('stars-50'), 1); assert.equal(tier('stars-250'), 2); assert.equal(tier('stars-1000'), 3);
  assert.equal(tier('streak-100'), 3); assert.equal(tier('mj-2000'), 3); assert.equal(tier('campaign-6'), 3);
  assert.equal(tier('campaign-1'), 1); assert.equal(tier('first-clear'), 1); assert.equal(tier('mj-400'), 2);
  // 3.2: Mind Trail wording; the group "Workouts" is now "Daily goal" (ids unchanged)
  assert.ok(ACH.GROUPS.includes('Daily goal') && !ACH.GROUPS.includes('Workouts'));
  assert.equal(ACH.byId('workouts-10').group, 'Daily goal');
  assert.equal(ACH.byId('workouts-10').desc, 'Reach your daily goal on 10 days.');
  assert.equal(ACH.byId('first-workout').desc, 'Finish a Mind Trail stage.');
  assert.equal(ACH.byId('streak-7').desc, 'Reach a 7-day streak.');
  for (const a of ACH.ACHIEVEMENTS) assert.doesNotMatch(a.desc, /workout/i, a.id);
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

test('mahjong, campaigns, zen, stars, stages, bosses, perfect', () => {
  const d = fresh();
  d.level = 21;
  assert.ok(ACH.evaluate(d).includes('mj-20'));
  assert.ok(ACH.evaluate(d).includes('first-clear'));
  d.games.spin.level = 201;
  assert.ok(ACH.evaluate(d).includes('campaign-1'));
  assert.ok(!ACH.evaluate(d).includes('campaign-6'));
  d.hunt.level = 11;
  assert.ok(ACH.evaluate(d).includes('zen-10'));
  // stars: 10 focus levels with 3 stars + Mahjong 20 levels with 3 → 90 stars, one perfect focus stage
  for (let n = 1; n <= 10; n++) d.games.sum.stars[n] = 3;
  for (let n = 1; n <= 20; n++) d.stars[n] = 3;
  assert.equal(ACH.totalStars(d), 90);
  assert.equal(ACH.perfectStages(d), 3); // sum 1-10, mahjong 1-10, 11-20
  assert.equal(ACH.bossesCleared(d), 3);
  // stages: sum stage 1, mahjong stages 1-2, zen stage 1 (hunt level 11)
  assert.equal(ACH.stagesDone(d), 4);
  const e = ACH.evaluate(d);
  for (const id of ['stars-50', 'stage-1', 'perfect-stage']) assert.ok(e.includes(id), id);
  assert.ok(!e.includes('boss-10') && !e.includes('stages-10'));
  // levels cleared caps each campaign at its length
  assert.equal(ACH.levelsCleared(d), 20 + 200 + 10);
});

test('counters, player level, focus best and quests', () => {
  const d = fresh();
  d.v3.counters = { workouts: 10, threeStar: 1, questsDone: 10 };
  d.xp = P.xpForLevel(10);
  d.v3.records = { focusBest: 260 };
  const e = ACH.evaluate(d);
  for (const id of ['first-workout', 'workouts-10', 'first-3star', 'quests-10', 'plv-10', 'focus-250']) assert.ok(e.includes(id), id);
  assert.ok(!e.includes('plv-25') && !e.includes('workouts-50') && !e.includes('focus-500'));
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
  assert.equal(ACH.FOCUS_IDS.length, 10);
});
