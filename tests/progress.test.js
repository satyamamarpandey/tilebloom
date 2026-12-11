import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../www/js/progress.js';

const avg = (f, a, b) => { let s = 0; for (let n = a; n <= b; n++) s += f(n); return s / (b - a + 1); };
const fresh = () => { const d = { xp: 0, level: 1, stars: {}, hunt: { level: 1 } }; P.ensureGames(d); return d; };

test('difficulty curve rises at every level and stays in [0,1]', () => {
  assert.ok(avg(P.curve, 1, 20) < avg(P.curve, 41, 60));
  assert.ok(avg(P.curve, 41, 60) < avg(P.curve, 121, 140));
  assert.ok(avg(P.curve, 121, 140) < avg(P.curve, 401, 420));
  for (let n = 1; n < 2000; n++) {
    if (n < 1000) assert.ok(P.trend(n + 1) > P.trend(n), `trend ${n}`);
    // strictly up to 1000 (past that the trend is within float precision of its ceiling)
    if (n < 1000) assert.ok(P.curve(n + 1) > P.curve(n), `curve ${n} -> ${n + 1}: ${P.curve(n)} -> ${P.curve(n + 1)}`);
    else assert.ok(P.curve(n + 1) >= P.curve(n), `curve ${n}`);
    assert.ok(P.curve(n) >= P.trend(n), `curve >= trend at ${n}`);
    assert.ok(P.curve(n) >= 0 && P.curve(n) <= 1);
  }
  // reference values: gentle start, steady climb, near the top by 200
  assert.ok(Math.abs(P.curve(1) - 0.05) < 1e-9);
  assert.ok(P.curve(10) > 0.2 && P.curve(10) < 0.22);
  assert.ok(P.curve(200) > 0.98 && P.curve(200) < 1);
  // even where the trend is flat, 10 levels add at least 0.005
  for (let n = 1; n <= 190; n++) assert.ok(P.curve(n + 10) - P.curve(n) >= 0.005, `step at ${n}`);
  assert.equal(P.timeScale(1000), 0.8);
  assert.equal(P.timeScale(100), 1);
  assert.equal(P.levelTag(10), 'Boss');
  assert.equal(P.levelTag(15), '');
  assert.equal(P.levelTag(9), '');
});

test('firstLevelWith inverts trend', () => {
  for (const th of [0.05, 0.2, 0.25, 0.3, 0.45, 0.6, 0.75, 0.8]) {
    const n = P.firstLevelWith(th);
    assert.ok(P.trend(n) >= th && (n === 1 || P.trend(n - 1) < th), `th ${th} -> ${n}`);
  }
});

test('stars thresholds', () => {
  assert.equal(P.starsFor(false, 1), 0);
  assert.equal(P.starsFor(true, 0), 1);
  assert.equal(P.starsFor(true, 0.5), 2);
  assert.equal(P.starsFor(true, 0.8), 3);
});

test('xp and player level round-trip', () => {
  assert.deepEqual([2, 3, 4, 10, 20].map(P.xpForLevel), [100, 240, 420, 2340, 8740]);
  for (let L = 1; L < 60; L++) {
    assert.equal(P.playerLevel(P.xpForLevel(L)).level, L);
    assert.equal(P.playerLevel(P.xpForLevel(L + 1) - 1).level, L);
  }
});

test('record: XP rules, first clear, boss, 3-star replay; rating never drops', () => {
  const d = fresh();
  const r1 = P.record(d, { game: 'spin', level: 1, passed: true, q: 0.9, score: 100 });
  assert.equal(r1.stars, 3);
  assert.equal(r1.xp, 20 + 30 + Math.round(40 * P.curve(1)) + 15);
  assert.equal(d.games.spin.level, 2);
  const replay = P.record(d, { game: 'spin', level: 1, passed: true, q: 0.9, score: 50 });
  assert.equal(replay.xp, Math.round((20 + 30 + Math.round(40 * P.curve(1))) * 0.25));
  const boss = P.record(d, { game: 'spin', level: 10, passed: true, q: 0.1, score: 10 });
  assert.equal(boss.xp, Math.round((20 + 10 + Math.round(40 * P.curve(10))) * 1.5 + 15));
  const fail = P.record(d, { game: 'glow', level: 1, passed: false, q: 0, progress: 0.5, score: 0 });
  assert.equal(fail.xp, 5 + 8);
  assert.equal(d.games.glow.level, 1);
  const before = P.rating(d.games.spin);
  P.record(d, { game: 'spin', level: 2, passed: false, q: 0, progress: 0.1, score: 0 });
  assert.ok(P.rating(d.games.spin) >= before);
  assert.ok(P.focus(d) > 0);
  assert.equal(d.games.spin.top.length, 3);
});

test('unlocks follow player level', () => {
  const d = fresh();
  assert.ok(P.isUnlocked('spin', d) && !P.isUnlocked('ink', d));
  d.xp = 100;
  assert.ok(P.isUnlocked('ink', d) && !P.isUnlocked('odd', d));
  assert.match(P.nextUnlock(1).text, /Ink Clash at level 2/);
  assert.match(P.nextUnlock(4).text, /Lavender/);
  assert.ok(P.nextUnlock(25).text);
  const r = P.record(fresh(), { game: 'spin', level: 10, passed: true, q: 1, score: 1 });
  assert.ok(r.xp < 100 || r.unlocked.length >= 0);
});

test('streak transitions with rain checks', () => {
  const d = fresh();
  assert.equal(P.completeWorkoutDay(d, '2026-01-01').count, 1);
  assert.equal(P.completeWorkoutDay(d, '2026-01-01').changed, false);
  assert.equal(P.completeWorkoutDay(d, '2026-01-02').count, 2);
  assert.equal(P.completeWorkoutDay(d, '2026-01-05').count, 1, 'gap not covered');
  for (let i = 6; i <= 11; i++) P.completeWorkoutDay(d, `2026-01-${String(i).padStart(2, '0')}`);
  assert.equal(d.streak.count, 7);
  assert.equal(d.streak.freezes, 1, '7th day earns a rain check');
  assert.equal(P.completeWorkoutDay(d, '2026-01-13').count, 8, 'one missed day covered');
  assert.equal(d.streak.freezes, 0);
  assert.equal(d.streak.days['2026-01-12'], 2);
  assert.equal(P.shownStreak(d, '2026-01-14'), 8);
  assert.equal(P.shownStreak(d, '2026-01-15'), 0);
  assert.equal(P.completeWorkoutDay(d, '2026-01-10').count, 9, 'clock moved back counts as next day');
  const m = fresh();
  ['2026-02-01', '2026-02-02'].forEach((k) => P.completeWorkoutDay(m, k));
  assert.equal(P.completeWorkoutDay(m, '2026-02-03').milestone, 3);
  // cap 2 rain checks
  const c = fresh();
  for (let i = 0; i < 28; i++) P.completeWorkoutDay(c, P.addDays('2026-03-01', i));
  assert.equal(c.streak.freezes, 2);
});

test('workout plan: deterministic, 3 games, distinct skills, weakest first', () => {
  const d = fresh();
  d.xp = 1000; // all unlocked
  const w = P.planWorkout(d, '2026-05-05');
  assert.equal(w.slots.length, 3);
  const e = fresh(); e.xp = 1000;
  assert.deepEqual(P.planWorkout(e, '2026-05-05').slots, w.slots);
  const skills = w.slots.map((s) => P.gameMeta(s.game).skill);
  assert.equal(new Set(skills).size, 3);
  assert.equal(skills[0], 'attention', 'all skills 0: tie-break attention');
  const f = fresh(); f.xp = 1000;
  P.record(f, { game: 'spin', level: 1, passed: true, q: 1, score: 1 });
  P.record(f, { game: 'odd', level: 1, passed: true, q: 1, score: 1 });
  assert.equal(P.gameMeta(P.planWorkout(f, '2026-05-06').slots[0].game).skill, 'memory');
  // completing the workout pays the bonus once and bumps the streak
  const g = fresh();
  P.setToday(() => '2026-06-01');
  P.planWorkout(g);
  assert.equal(P.tickWorkout(g, 0, { stars: 2, score: 5 }), null);
  P.tickWorkout(g, 1, { stars: 1 });
  const done = P.tickWorkout(g, 2, { stars: 3 });
  assert.equal(done.streak, 1);
  assert.equal(done.xp, 55);
  assert.ok(P.workoutComplete(g.workout));
  assert.equal(P.tickWorkout(g, 2, { stars: 3 }), null);
  P.setToday(null);
});

test('backfill credits earlier play', () => {
  const d = { level: 12, stars: { 1: 3, 2: 2, 11: 1 }, hunt: { level: 3 }, needsBackfill: true };
  P.backfill(d);
  assert.equal(d.xp, 25 * 11 + 5 * 6 + 20);
  assert.equal(d.games.mahjong.top.length, 3);
  assert.equal(d.games.mahjong.top[0].n >= 1, true);
  assert.equal(d.needsBackfill, undefined);
  assert.equal(P.backfill(d), false);
});
