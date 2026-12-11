import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../www/js/meta.js';
import * as Q from '../www/js/quests.js';
import * as P from '../www/js/progress.js';

const D = '2026-12-10';
P.setToday(() => D);
const base = () => { const d = { xp: 0, level: 1, stars: {}, best: {}, daily: {}, hunt: { level: 1, best: {} }, stats: { played: 0 }, streak: P.freshStreak() }; P.ensureGames(d); return d; };
function veteran() {
  const d = base();
  d.tutorialDone = true;
  d.level = 45; d.xp = 5000;
  for (let n = 1; n <= 44; n++) d.stars[n] = n % 2 ? 3 : 2;
  d.games.spin.level = 12; d.games.spin.plays = 15;
  for (let n = 1; n <= 11; n++) d.games.spin.stars[n] = 3;
  d.games.spin.best = { 3: 900, 10: 1500 };
  d.games.spin.top = [{ n: 10, p: 300 }, { n: 9, p: 280 }, { n: 8, p: 260 }];
  d.stats.played = 50;
  d.streak = { count: 7, best: 8, last: '2026-12-09', freezes: 1, days: { '2026-12-03': 1, '2026-12-04': 1, '2026-12-05': 1, '2026-12-06': 1, '2026-12-07': 1, '2026-12-08': 2, '2026-12-09': 1 } };
  d.best = { turtle: 400, fort: 312 };
  return d;
}

test('migrate on a veteran save: onboarded, counters, records, silent badges, sessions', () => {
  const d = veteran();
  assert.equal(M.migrate(d), true);
  const v = d.v3;
  assert.equal(v.firstDay, D);
  assert.equal(v.onboarded, true);
  assert.equal(v.counters.workouts, 6);
  assert.equal(v.counters.threeStar, 22 + 11);
  assert.equal(v.seenVersion, null);
  assert.equal(v.sessions, 15 + 50);
  assert.ok(v.records.focusBest > 0);
  for (const id of ['first-clear', 'mj-20', 'streak-3', 'streak-7', 'first-workout', 'first-3star', 'perfect-stage', 'stage-1', 'stars-50']) assert.equal(v.ach[id], D, id);
  assert.ok(!v.ach['streak-30']);
  assert.deepEqual(v.achSeen, {});
  // second call is a no-op
  assert.equal(M.migrate(d), false);
});

test('migrate on fresh and tutorialDone saves', () => {
  const f = base();
  M.migrate(f);
  assert.equal(f.v3.onboarded, false);
  assert.equal(f.v3.seenVersion, '3.1.0');
  assert.deepEqual(f.v3.ach, {});
  const t = { ...base(), tutorialDone: true };
  M.migrate(t);
  assert.equal(t.v3.onboarded, true);
  assert.equal(t.v3.seenVersion, null);
  const done = base(); done.games.glow.level = 201;
  M.migrate(done);
  assert.equal(done.v3.campaignsDone.glow, D);
  assert.equal(done.v3.ach['campaign-1'], D);
});

const sess = (o) => ({ game: 'sum', mode: 'level', level: 1, passed: true, stars: 3, score: 900, firstClear: true, newBest: false, levelUp: 0, unlocked: [], inWorkout: false, coach: false, ...o });

test('session: sessions, playDays once per day, starsDay, quests paid via grantXp, badges', () => {
  Q.__setPlan(['workout', 'three1', 'stars6']);
  try {
    const d = base(); M.migrate(d);
    d.games.sum.stars[1] = 3; d.games.sum.level = 2; d.games.sum.plays = 1;
    const xp0 = d.xp;
    const o = M.handleSession(d, sess());
    assert.equal(d.v3.sessions, 1);
    assert.equal(d.v3.playDays, 1);
    assert.equal(d.v3.lastPlayDay, D);
    assert.equal(d.v3.records.starsDay, 3);
    assert.equal(d.xp - xp0, 25);
    assert.deepEqual(o.quests.map((q) => q.id), ['three1']);
    assert.equal(d.v3.counters.questsDone, 1);
    assert.equal(d.v3.counters.threeStar, 1);
    assert.ok(o.badges.some((b) => b.id === 'first-clear'));
    assert.ok(o.badges.some((b) => b.id === 'first-3star'));
    // second session same day
    d.games.sum.stars[2] = 3; d.games.sum.level = 3;
    const o2 = M.handleSession(d, sess({ level: 2 }));
    assert.equal(d.v3.sessions, 2);
    assert.equal(d.v3.playDays, 1);
    assert.equal(d.v3.records.starsDay, 6);
    assert.deepEqual(o2.quests.map((q) => q.id), ['stars6']);
    assert.equal(o2.badges.length, 0);
    // workout completes the plan: workout quest + bonus, counter, badge
    d.streak.days[D] = 1; d.streak.best = 1;
    const o3 = M.handleWorkout(d, { streak: 1, milestone: 0, xp: 55 }, D, o2);
    assert.deepEqual(o3.quests.map((q) => q.id), ['stars6', 'workout']);
    assert.equal(o3.bonus, 50);
    assert.equal(d.v3.counters.workouts, 1);
    assert.ok(o3.badges.some((b) => b.id === 'first-workout'));
    // next day: playDays increments, today resets
    P.setToday(() => '2026-12-11');
    M.handleSession(d, sess({ level: 3, stars: 1 }), '2026-12-11');
    assert.equal(d.v3.playDays, 2);
    assert.equal(d.v3.today.day, '2026-12-11');
    assert.equal(d.v3.today.stars, 1);
    assert.equal(d.v3.records.starsDay, 6);
  } finally { Q.__setPlan(null); P.setToday(() => D); }
});

test('weekly goal pays 150 XP once per week', () => {
  const d = base(); M.migrate(d);
  for (const k of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) d.streak.days[k] = 1;
  let o = M.handleWorkout(d, { streak: 4 }, D);
  assert.equal(o.week, null);
  d.streak.days['2026-12-11'] = 1;
  const xp0 = d.xp;
  o = M.handleWorkout(d, { streak: 5 }, '2026-12-11');
  assert.equal(o.week.xp, 150);
  assert.ok(d.xp - xp0 >= 150);
  assert.deepEqual(d.v3.week, { key: '2026-12-07', paid: true });
  o = M.handleSession(d, sess({ passed: false, stars: 0, firstClear: false }), '2026-12-12');
  assert.equal(o.week, null);
});

test('stage and campaign outcome', () => {
  const d = base(); M.migrate(d);
  for (let n = 1; n <= 10; n++) d.games.spin.stars[n] = 2;
  d.games.spin.level = 11;
  let o = M.handleSession(d, sess({ game: 'spin', level: 10, stars: 2 }));
  assert.equal(o.stage.name, 'Seed');
  assert.equal(o.stage.number, 1);
  assert.equal(o.stage.earned, 20);
  assert.equal(o.stage.max, 30);
  assert.equal(o.campaign, null);
  assert.ok(o.badges.some((b) => b.id === 'stage-1'));
  o = M.handleSession(d, sess({ game: 'spin', level: 10, firstClear: false }));
  assert.equal(o.stage, null);
  d.games.spin.stars[200] = 1; d.games.spin.level = 201;
  o = M.handleSession(d, sess({ game: 'spin', level: 200, stars: 1 }));
  assert.equal(o.campaign, 'spin');
  assert.equal(o.stage.campaignComplete, true);
  assert.equal(o.stage.name, "Master's Garden");
  assert.equal(d.v3.campaignsDone.spin, D);
  d.stars[20] = 3; d.level = 21;
  o = M.handleSession(d, sess({ game: 'mahjong', level: 20 }));
  assert.equal(o.stage.name, 'Bamboo Grove · part 2');
});

test('records shape', () => {
  const d = veteran(); M.migrate(d);
  const r = M.records(d);
  assert.equal(r.bestStreak, 8);
  assert.ok(r.focusBest > 0);
  assert.equal(r.fastestMahjong, 312);
  assert.deepEqual(r.bestScores.spin, { score: 1500, level: 10 });
  assert.equal(r.bestScores.glow, null);
  assert.equal(r.totals.levelsTotal, 3300);
  assert.equal(r.totals.levels, 44 + 11);
  const empty = M.records({ tutorialDone: true });
  assert.equal(empty.bestStreak, 0);
  assert.equal(empty.fastestMahjong, null);
});
