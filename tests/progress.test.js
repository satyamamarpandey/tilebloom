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
  // 3.3.0 (DESIGN-v3.3 §4.1): starts at 0.16 (about old level 7) and climbs faster
  assert.equal(P.trend(1), 0.16);
  assert.ok(Math.abs(P.curve(1) - 0.16) < 1e-9);
  assert.ok(P.curve(10) > 0.30 && P.curve(10) < 0.32);
  assert.ok(Math.abs(P.trend(1000) - 0.9) < 1e-9, 'same ceiling');
  for (const [th, L] of [[0.25, 7], [0.30, 10], [0.35, 13], [0.45, 21], [0.50, 26], [0.60, 38], [0.75, 65]]) assert.equal(P.firstLevelWith(th), L, `first level with t ${th}`);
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

// ---------------------------------------------------------------- Mind Trail (DESIGN-v3.2 §3)
const trailData = (xp = 0) => { const d = fresh(); d.xp = xp; d.v3 = {}; d.streak = P.freshStreak(); return d; };
const finishStage = (d, D) => { const t = P.planStage(d); let out = null; t.slots.forEach((_, i) => { out = P.tickStage(d, i, { stars: 2, score: 10 }, D) || out; }); return out; };

test('planStage: three unlocked games, deterministic per stage number', () => {
  const d = trailData(0); // player level 1: spin, glow, sum
  const t = P.planStage(d);
  assert.equal(t.stage, 1);
  assert.equal(t.slots.length, 3);
  assert.deepEqual(t.slots.map((s) => s.game).sort(), ['glow', 'spin', 'sum']);
  for (const s of t.slots) assert.deepEqual({ ...s, game: 0 }, { game: 0, level: 1, done: false, stars: 0, score: 0 });
  const e = trailData(0);
  assert.deepEqual(P.planStage(e).slots, t.slots);
  assert.equal(P.planStage(d), t, 'a planned stage is kept');
  // a different stage number can give a different order, but always the same three games
  const orders = new Set();
  for (let n = 1; n <= 12; n++) {
    const x = trailData(0);
    P.ensureTrail(x).stage = n;
    const g = P.planStage(x).slots.map((s) => s.game);
    assert.deepEqual(g.slice().sort(), ['glow', 'spin', 'sum']);
    orders.add(g.join());
  }
  assert.ok(orders.size > 1, 'the seeded order varies with the stage number');
  // never a locked game
  const y = trailData(0);
  for (let n = 1; n <= 10; n++) { finishStage(y, "2026-07-01"); y.xp = 0; P.advanceStage(y); }
  assert.ok(P.ensureTrail(y).slots.every((s) => P.isUnlocked(s.game, y)));
});

test('planStage: with all six unlocked the next stage never repeats the previous one', () => {
  const d = trailData(5000);
  let prev = null;
  for (let n = 1; n <= 8; n++) {
    const t = P.planStage(d);
    const games = t.slots.map((s) => s.game);
    assert.equal(new Set(games).size, 3);
    if (prev) for (const g of games) assert.ok(!prev.includes(g), `stage ${t.stage} repeats ${g}`);
    prev = games;
    finishStage(d, '2026-07-01');
    P.advanceStage(d);
  }
  // with four unlocked: one fresh game plus two from the previous stage
  const f = trailData(P.xpForLevel(2)); // spin, glow, sum, ink
  const s1 = P.planStage(f).slots.map((s) => s.game);
  finishStage(f, '2026-07-01');
  const s2 = P.advanceStage(f).slots.map((s) => s.game);
  assert.equal(s2.length, 3);
  assert.equal(s2.filter((g) => !s1.includes(g)).length, 1);
});

test('planStage: weakest skill first', () => {
  const d = trailData(0);
  for (const id of ['spin', 'glow']) P.record(d, { game: id, level: 1, passed: true, q: 1, score: 1 });
  d.xp = 0; // keep Ink Clash locked
  assert.equal(P.planStage(d).slots[0].game, 'sum');
});

test('tickStage: daily bonus and streak once per day, 15 XP after, no double pay', () => {
  const D = '2026-07-01';
  const d = trailData(0);
  P.planStage(d);
  assert.equal(P.tickStage(d, 0, { stars: 2, score: 5 }, D), null);
  assert.equal(P.tickStage(d, 0, { stars: 1, score: 9 }, D), null, 'ticking a slot twice is safe');
  assert.deepEqual([d.v3.trail.slots[0].stars, d.v3.trail.slots[0].score], [2, 9]);
  assert.equal(P.tickStage(d, 1, { stars: 1 }, D), null);
  assert.equal(P.stageDone(d.v3.trail), 2);
  const xp0 = d.xp;
  const s1 = P.tickStage(d, 2, { stars: 3 }, D);
  assert.deepEqual({ ...s1, unlocked: null, levelUp: null }, { stage: 1, daily: true, streak: 1, milestone: 0, xp: 55, unlocked: null, levelUp: null });
  assert.equal(d.xp - xp0, 55);
  assert.ok(P.dailyDone(d, D));
  assert.ok(P.stageComplete(d.v3.trail));
  assert.equal(P.tickStage(d, 2, { stars: 3 }, D), null, 'a completed stage pays once');
  // stage 2, same day: flat 15 XP, streak unchanged
  P.advanceStage(d);
  assert.equal(d.v3.trail.stage, 2);
  assert.equal(d.v3.trail.bonus, false);
  const xp1 = d.xp;
  const s2 = finishStage(d, D);
  assert.equal(s2.daily, false);
  assert.equal(s2.xp, 15);
  assert.equal(s2.streak, 1);
  assert.equal(s2.stage, 2);
  assert.equal(d.streak.count, 1);
  assert.ok(d.xp - xp1 >= 15);
  // next day: the first stage pays the daily bonus again and extends the streak
  P.advanceStage(d);
  const s3 = finishStage(d, '2026-07-02');
  assert.equal(s3.daily, true);
  assert.equal(s3.streak, 2);
  assert.equal(s3.xp, 60);
});

test('advanceStage only when complete; a stage survives a day change', () => {
  const d = trailData(0);
  P.setToday(() => '2026-08-01');
  try {
    const t = P.planStage(d);
    const games = t.slots.map((s) => s.game);
    P.tickStage(d, 0, { stars: 1 });
    P.advanceStage(d);
    assert.equal(d.v3.trail.stage, 1, 'not complete: no advance');
    P.setToday(() => '2026-08-02');
    assert.equal(P.planStage(d).slots[0].done, true, 'half-finished stage is still there tomorrow');
    assert.deepEqual(d.v3.trail.slots.map((s) => s.game), games);
    P.tickStage(d, 1, {}); P.tickStage(d, 2, {});
    P.advanceStage(d);
    assert.equal(d.v3.trail.stage, 2);
    assert.deepEqual(d.v3.trail.prev, games);
    assert.equal(P.stageDone(d.v3.trail), 0);
    assert.equal(d.v3.trail.slots.length, 3);
  } finally { P.setToday(null); }
});

test('second wind: easeSpec scales every clock by 1.25 and leaves build() untouched', async () => {
  const { GAMES } = await import('../www/js/games/index.js');
  for (const g of GAMES) {
    assert.equal(typeof g.ease, 'function', `${g.id} exports ease`);
    for (const n of [1, 37, 120]) {
      const s = g.build(n), e = g.ease(s);
      assert.deepEqual(g.build(n), s, `${g.id} ${n}: build unchanged`);
      assert.equal(e.eased, true);
      for (const k of ['deadlineMs', 'limit', 'timeMs', 'perLetterMs', 'recallMs']) {
        if (typeof s[k] === 'number') assert.ok(Math.abs(e[k] - s[k] * P.EASE) < 0.01, `${g.id} ${n} ${k}`);
      }
      (s.rounds || []).forEach((r, i) => { if (r.recallMs) assert.ok(Math.abs(e.rounds[i].recallMs - r.recallMs * 1.25) < 0.01); });
    }
  }
});
