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

test('games unlock by Mind Trail stages (3.3), themes by player level', () => {
  const d = fresh();
  d.v3 = {};
  P.migrateUnlocks(d);
  for (const id of ['spin', 'glow', 'vine']) assert.ok(P.isUnlocked(id, d), id);
  for (const id of ['sum', 'sudoku', 'ink', 'drift', 'path', 'stones', 'odd', 'twin', 'nextup']) assert.ok(!P.isUnlocked(id, d), id);
  assert.ok(!P.isUnlocked('mahjong', d), 'retired in 4.0');
  assert.deepEqual(P.STARTERS, ['spin', 'glow', 'vine']);
  assert.deepEqual(P.GAME_META.map((g) => g.stage), [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 17]);
  assert.ok(P.UNLOCKS.every((u) => u.kind === 'theme'));
  assert.match(P.nextUnlock(1).text, /^Lavender colour at rank 5$/);
  assert.ok(P.nextUnlock(25).text);
  assert.deepEqual(P.nextGameUnlock(d), { id: 'sum', name: 'Math Rush', stage: 1, left: 1 });
  // grantUnlocks after stages 1-7, 9, 11, 13, 15, 17
  const got = {};
  for (let n = 1; n <= 18; n++) {
    d.v3.trail = { stage: n + 1, slots: null, prev: [], bonus: false }; // n stages finished
    assert.equal(P.stagesDone(d), n);
    const add = P.grantUnlocks(d).map((u) => u.id);
    if (add.length) got[n] = add;
  }
  assert.deepEqual(got, { 1: ['sum'], 2: ['sudoku'], 3: ['drift'], 4: ['ink'], 5: ['path'], 6: ['forge'], 7: ['stones'], 9: ['piece'], 11: ['odd'], 13: ['chain'], 15: ['twin'], 17: ['nextup'] });
  assert.equal(P.nextGameUnlock(d), null);
  // left counts the stages still to finish
  const e = fresh(); e.v3 = { owned: ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink', 'drift'], trail: { stage: 4, slots: null, prev: [], bonus: false } };
  assert.deepEqual(P.nextGameUnlock(e), { id: 'path', name: 'One Path', stage: 5, left: 2 });
  // XP no longer unlocks games
  const x = fresh(); x.v3 = { owned: ['spin', 'glow', 'vine'] }; x.xp = 99999;
  assert.ok(!P.isUnlocked('ink', x));
});

test('migrateUnlocks keeps every game an existing player has, and is idempotent', () => {
  const v = fresh(); v.xp = P.xpForLevel(4); // 3.2 player level 4: all six old games
  v.games.vine.plays = 0;
  P.migrateUnlocks(v);
  assert.deepEqual(v.v3.owned.slice().sort(), ['glow', 'ink', 'nextup', 'odd', 'spin', 'sum', 'vine']);
  const again = v.v3.owned.slice();
  P.migrateUnlocks(v);
  assert.deepEqual(v.v3.owned, again);
  const f = fresh(); P.migrateUnlocks(f);
  assert.deepEqual(f.v3.owned, ['spin', 'glow', 'vine']);
  const p = fresh(); p.games.twin.plays = 2; P.migrateUnlocks(p);
  assert.ok(p.v3.owned.includes('twin'), 'played is owned');
  const s = fresh(); s.xp = P.xpForLevel(4); s.v3 = { trail: { stage: 18, slots: null, prev: [], bonus: false } };
  P.migrateUnlocks(s);
  assert.equal(s.v3.owned.length, P.GAME_META.length, 'a veteran with 17 stages gets every game');
});

test('skills and focus: unchanged for a 3.2 save, never lower after a new game', () => {
  const d = fresh();
  d.games.mahjong = { level: 40, stars: {}, best: {}, plays: 9, top: [] }; // 3.3 save: the rating stays frozen (LEGACY)
  const tops = { spin: 420, glow: 380, sum: 510, ink: 300, odd: 260, nextup: 350, mahjong: 600 };
  for (const [id, p] of Object.entries(tops)) d.games[id].top = [{ n: 3, p }, { n: 2, p: p - 30 }, { n: 1, p: p - 60 }];
  // the 3.2 formulas: skill = mean of all its games; focus = mean of the five skills
  const r = (id) => P.rating(d.games[id]);
  const old = { attention: Math.round((r('spin') + r('odd')) / 2), memory: r('glow'), speed: r('sum'), flex: r('ink'), logic: Math.round((r('nextup') + r('mahjong')) / 2) };
  const sk = P.skills(d);
  for (const k of Object.keys(old)) assert.equal(sk[k], old[k], k);
  assert.equal(sk.words, 0);
  const oldFocus = Math.round(Object.values(old).reduce((a, b) => a + b, 0) / 5);
  assert.equal(P.focus(d), oldFocus);
  // playing a new game, even badly, can only raise the numbers
  const before = { ...sk, focus: P.focus(d) };
  for (const id of ['vine', 'drift', 'stones', 'twin']) P.record(d, { game: id, level: 1, passed: false, q: 0, progress: 0.2, score: 0 });
  P.record(d, { game: 'stones', level: 3, passed: true, q: 1, score: 9 });
  const after = P.skills(d);
  for (const k of Object.keys(before)) if (k !== 'focus') assert.ok(after[k] >= before[k], k);
  assert.ok(P.focus(d) >= before.focus);
});

test('streak transitions with rain checks', () => {
  const d = fresh();
  assert.equal(P.completeWorkoutDay(d, '2026-01-01').count, 1);
  assert.equal(P.completeWorkoutDay(d, '2026-01-01').changed, false);
  assert.equal(P.completeWorkoutDay(d, '2026-01-02').count, 2);
  assert.equal(P.completeWorkoutDay(d, '2026-01-05').count, 1, 'gap not covered');
  // 5.0 (DESIGN-v5 §3.3): the day-2 gift was used up by the first run (day 2 on 01-02)
  assert.equal(d.streak.freezes, 1, 'the gift at day 2');
  assert.equal(d.v3.rcGift, true);
  for (let i = 6; i <= 9; i++) P.completeWorkoutDay(d, `2026-01-${String(i).padStart(2, '0')}`);
  assert.equal(d.streak.count, 5);
  assert.equal(d.streak.freezes, 2, 'the 5th day earns one; no second gift');
  assert.equal(P.completeWorkoutDay(d, '2026-01-12').count, 6, 'two missed days covered');
  assert.equal(d.streak.freezes, 0);
  assert.deepEqual([d.streak.days['2026-01-10'], d.streak.days['2026-01-11']], [2, 2]);
  assert.equal(P.shownStreak(d, '2026-01-13'), 6);
  assert.equal(P.shownStreak(d, '2026-01-14'), 0);
  assert.equal(P.completeWorkoutDay(d, '2026-01-10').count, 7, 'clock moved back counts as next day');
  const m = fresh();
  ['2026-02-01', '2026-02-02'].forEach((k) => P.completeWorkoutDay(m, k));
  const r3 = P.completeWorkoutDay(m, '2026-02-03');
  assert.equal(r3.milestone, 3);
  assert.equal(r3.rain, false);
  // cap 3 rain checks, and they cover 3 missed days in a row
  const c = fresh();
  for (let i = 0; i < 28; i++) P.completeWorkoutDay(c, P.addDays('2026-03-01', i));
  assert.equal(c.streak.freezes, 3);
  assert.equal(P.completeWorkoutDay(c, P.addDays('2026-03-28', 4)).count, 29, 'three missed days covered');
  assert.equal(c.streak.freezes, 0);
  const g = fresh();
  for (let i = 0; i < 8; i++) P.completeWorkoutDay(g, P.addDays('2026-05-01', i));
  assert.equal(P.completeWorkoutDay(g, P.addDays('2026-05-08', 5)).count, 1, 'four missed days are too many');
});

test('rain checks: gift at day 2 once, +1 every 5th day, the rain flag says when one was earned', () => {
  const d = fresh();
  const r = [];
  for (let i = 0; i < 10; i++) r.push(P.completeWorkoutDay(d, P.addDays('2026-06-01', i)).rain);
  assert.deepEqual(r, [false, true, false, false, true, false, false, false, false, true]);
  assert.equal(d.streak.freezes, 3);
  // a new run after a break: no second gift
  P.completeWorkoutDay(d, P.addDays('2026-06-10', 9));
  assert.equal(P.completeWorkoutDay(d, P.addDays('2026-06-10', 10)).rain, false);
  // a save that already had the gift (a veteran, migrateV5 step 5)
  const v = fresh(); v.v3 = { rcGift: true };
  P.completeWorkoutDay(v, '2026-06-01');
  assert.equal(P.completeWorkoutDay(v, '2026-06-02').rain, false);
});

test('days are kept for 400 days', () => {
  const d = fresh();
  P.completeWorkoutDay(d, '2025-01-01');
  P.completeWorkoutDay(d, P.addDays('2025-01-01', 399));
  assert.equal(d.streak.days['2025-01-01'], 1);
  P.completeWorkoutDay(d, P.addDays('2025-01-01', 401));
  assert.equal(d.streak.days['2025-01-01'], undefined);
});

test('tickGoal: 3 finished games make the day, once; a new day starts at 0', () => {
  const d = fresh(); d.v3 = {};
  const D = '2026-08-03';
  assert.equal(P.goalOf(d, D), 0);
  assert.deepEqual([P.tickGoal(d, D).reached, P.tickGoal(d, D).reached], [false, false]);
  assert.equal(P.goalOf(d, D), 2);
  const xp0 = d.xp || 0;
  const t = P.tickGoal(d, D);
  assert.equal(t.reached, true);
  assert.equal(t.n, 3);
  assert.equal(t.streak, 1);
  assert.equal(t.xp, 55);
  assert.equal((d.xp || 0) - xp0, 55);
  assert.ok(P.dailyDone(d, D));
  const t4 = P.tickGoal(d, D);
  assert.equal(t4.reached, false, 'reached exactly once');
  assert.equal(t4.n, 4);
  assert.equal(P.goalOf(d, P.addDays(D, 1)), 0);
  P.tickGoal(d, P.addDays(D, 1));
  assert.deepEqual(d.v3.goal, { day: P.addDays(D, 1), n: 1 });
  // a day already marked done (migrated from 4.0) is not paid again
  const m = fresh(); m.v3 = {};
  P.completeWorkoutDay(m, D);
  for (let i = 0; i < 3; i++) assert.equal(P.tickGoal(m, D).reached, false);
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

test('planStage: stage 1 is Spin Hunt, Glow Grid, Word Vine; deterministic per stage number', () => {
  const d = trailData(0);
  const t = P.planStage(d);
  assert.equal(t.stage, 1);
  assert.deepEqual(t.slots.map((s) => s.game), ['spin', 'glow', 'vine']);
  for (const s of t.slots) assert.deepEqual({ ...s, game: 0 }, { game: 0, level: 1, done: false, stars: 0, score: 0 });
  assert.deepEqual(P.planStage(trailData(0)).slots, t.slots);
  assert.equal(P.planStage(d), t, 'a planned stage is kept');
  // stage 2 opens with the newly unlocked Sum Sprint
  for (const id of ['spin', 'glow', 'vine']) d.games[id].plays = 1;
  finishStage(d, '2026-07-01');
  const s2 = P.advanceStage(d).slots.map((s) => s.game);
  assert.equal(s2[0], 'sum');
  assert.equal(s2.length, 3);
  // the same stage number plans the same games
  const orders = new Set();
  for (let n = 2; n <= 12; n++) {
    const x = trailData(0);
    x.v3.owned = ['spin', 'glow', 'vine'];
    for (const id of x.v3.owned) x.games[id].plays = 1;
    P.ensureTrail(x).stage = n;
    const g = P.planStage(x).slots.map((s) => s.game);
    assert.deepEqual(g.slice().sort(), ['glow', 'spin', 'vine']);
    orders.add(g.join());
  }
  assert.ok(orders.size > 1, 'the seeded order varies with the stage number');
  // never a locked game
  const y = trailData(0);
  for (let n = 1; n <= 10; n++) { finishStage(y, '2026-07-01'); for (const s of y.v3.trail.slots) y.games[s.game].plays++; P.advanceStage(y); }
  assert.ok(P.ensureTrail(y).slots.every((s) => P.isUnlocked(s.game, y)));
});

test('planStage: an unplayed game is slot 1, one per stage', () => {
  const d = trailData(0);
  d.v3.owned = P.GAME_META.map((g) => g.id);
  for (const id of ['spin', 'glow', 'vine', 'sum', 'ink', 'odd', 'nextup']) d.games[id].plays = 3;
  P.ensureTrail(d).stage = 20;
  const seen = [];
  for (let n = 0; n < 8; n++) {
    const games = P.planStage(d).slots.map((s) => s.game);
    const unplayed = games.filter((g) => !d.games[g].plays);
    assert.equal(unplayed.length, 1, `stage ${d.v3.trail.stage}: ${games}`);
    assert.equal(games[0], unplayed[0]);
    seen.push(games[0]);
    finishStage(d, '2026-07-01');
    for (const g of games) d.games[g].plays++;
    P.advanceStage(d);
  }
  assert.deepEqual(seen, ['sudoku', 'drift', 'path', 'forge', 'stones', 'piece', 'chain', 'twin']);
  assert.ok(P.planStage(d).slots.every((s) => d.games[s.game].plays > 0));
});

test('planStage: with all ten unlocked the next stage never repeats the previous one', () => {
  const d = trailData(5000);
  d.v3.owned = P.GAME_META.map((g) => g.id);
  for (const id of d.v3.owned) d.games[id].plays = 1;
  let prev = null;
  for (let n = 1; n <= 8; n++) {
    const t = P.planStage(d);
    const games = t.slots.map((s) => s.game);
    assert.equal(new Set(games).size, 3);
    assert.equal(new Set(games.map((g) => P.gameMeta(g).skill)).size, 3, 'distinct skills');
    if (prev) for (const g of games) assert.ok(!prev.includes(g), `stage ${t.stage} repeats ${g}`);
    prev = games;
    finishStage(d, '2026-07-01');
    P.advanceStage(d);
  }
  // with four unlocked: one fresh game plus two from the previous stage
  const f = trailData(0);
  f.v3.owned = ['spin', 'glow', 'vine', 'sum'];
  for (const id of f.v3.owned) f.games[id].plays = 1;
  P.ensureTrail(f).stage = 3;
  const s1 = P.planStage(f).slots.map((s) => s.game);
  finishStage(f, '2026-07-01');
  f.v3.owned = ['spin', 'glow', 'vine', 'sum'];
  const s2 = P.advanceStage(f).slots.map((s) => s.game);
  assert.equal(s2.length, 3);
  assert.equal(s2.filter((g) => !s1.includes(g)).length, 1);
});

test('planStage: weakest skill first', () => {
  const d = trailData(0);
  d.v3.owned = ['spin', 'glow', 'vine', 'sum'];
  for (const id of ['spin', 'glow', 'vine']) P.record(d, { game: id, level: 1, passed: true, q: 1, score: 1 });
  d.games.sum.plays = 1;
  P.ensureTrail(d).stage = 4;
  assert.equal(P.planStage(d).slots[0].game, 'sum');
});

test('tickStage: 15 XP per stage, no double pay (5.0: the goal makes the day)', () => {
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
  // 5.0 (§3.2): a stage pays its flat bonus; the day's goal is ticked by the games themselves
  assert.deepEqual({ ...s1, unlocked: null, levelUp: null }, { stage: 1, daily: false, streak: 0, milestone: 0, xp: 15, unlocked: null, levelUp: null, games: [{ kind: 'game', id: 'sum', label: 'Math Rush' }] });
  assert.equal(d.xp - xp0, 15);
  assert.equal(P.dailyDone(d, D), false);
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
  assert.equal(s2.stage, 2);
  assert.ok(d.xp - xp1 >= 15);
  // the next day's stage pays the same flat bonus
  P.advanceStage(d);
  const s3 = finishStage(d, '2026-07-02');
  assert.equal(s3.daily, false);
  assert.equal(s3.xp, 15);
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

test('easeSpec scales every clock by k and leaves build() untouched', async () => {
  const { GAMES, loadAll } = await import('../www/js/games/index.js');
  await loadAll();
  for (const g of GAMES) {
    assert.equal(g.ease, undefined, `${g.id}: per-game ease removed in 4.0`);
    for (const n of [1, 37, 120]) {
      const s = g.build(n), e = P.easeSpec(s, 1.3);
      assert.deepEqual(g.build(n), s, `${g.id} ${n}: build unchanged`);
      assert.equal(e.eased, true);
      for (const k of ['deadlineMs', 'limit', 'timeMs', 'perLetterMs', 'recallMs']) {
        if (typeof s[k] === 'number') assert.ok(Math.abs(e[k] - s[k] * 1.3) < 0.01, `${g.id} ${n} ${k}`);
      }
      (s.rounds || []).forEach((r, i) => { if (r.recallMs) assert.ok(Math.abs(e.rounds[i].recallMs - r.recallMs * 1.3) < 0.01); });
    }
  }
});

test('5.1 clockFactor: more time after misses in a row, less after strong wins, within limits', () => {
  const f = (fr, wr, k) => P.clockFactor({ shift: 0, fr, wr }, k);
  assert.equal(f(0, 0), 1);
  assert.deepEqual([1, 2, 3, 4, 7].map((n) => f(n, 0)), [1.1, 1.2, 1.3, 1.4, 1.4]);
  assert.deepEqual([1, 2, 3, 4, 9].map((n) => f(0, n)), [1, 0.92, 0.92, 0.85, 0.85]);
  assert.equal(f(4, 0, 1.48), P.CLOCK_LIMITS[1], 'capped');
  assert.equal(f(0, 0, 1.3), 1.3, 'k below level 1 still stretches');
  assert.equal(P.clockFactor(null), 1);
  for (let fr = 0; fr < 8; fr++) for (let wr = 0; wr < 8; wr++) for (const k of [1, 1.18, 1.48]) {
    const v = f(fr, wr, k);
    assert.ok(v >= P.CLOCK_LIMITS[0] && v <= P.CLOCK_LIMITS[1]);
    assert.ok(f(fr + 1, wr, k) >= v, 'a miss never shortens the clock');
    assert.ok(f(fr, wr + 1, k) <= v, 'a win never lengthens it');
  }
});

test('5.1: every game has a clock at every level, and easeSpec reaches it', async () => {
  const { GAMES, loadAll } = await import('../www/js/games/index.js');
  await loadAll();
  const clocks = (s) => JSON.stringify([s.deadlineMs, s.limit, s.timeMs, s.perLetterMs, s.recallMs, (s.rounds || []).map((r) => r.recallMs), (s.trials || []).map((t) => t.deadlineMs)]);
  for (const g of GAMES) {
    for (const n of [1, 2, 10, 24, 50, 150]) {
      const s = g.build(n);
      assert.ok(!s.untimed, `${g.id} ${n}`);
      assert.notEqual(clocks(P.easeSpec(s, 0.85)), clocks(s), `${g.id} ${n}: the pace reaches its clock`);
    }
  }
});

// ---------------------------------------------------------------- adaptive pace (DESIGN-v4 §5)
test('baseSpec with shift: eff, k, boss and tag by the real level', () => {
  const a = P.baseSpec('spin', 20, -5);
  // 5.1: eff = level + shift + HEAD from level 1 up
  assert.deepEqual([a.level, a.shift, a.eff, a.boss, a.tag, a.k], [20, -5, 15 + P.HEAD, true, 'Boss', 1]);
  assert.equal(a.d, P.curve(23));
  assert.equal(a.t, P.trend(23));
  assert.equal(a.ts, P.timeScale(23));
  const b = P.baseSpec('glow', 3, -8);
  assert.deepEqual([b.eff, b.k, b.boss, b.below], [2, 1.36, false, 6]);
  assert.deepEqual(P.baseSpec('sum', 7), { ...P.baseSpec('sum', 7, 0) });
  assert.equal(P.baseSpec('sum', 7).shift, 0);
});

test('shiftBounds, effLevel, clockScale', () => {
  assert.deepEqual(P.shiftBounds(1), [-8, 3]);
  assert.deepEqual(P.shiftBounds(6), [-13, 5]);
  assert.deepEqual(P.shiftBounds(40), [-30, 16]);
  assert.deepEqual(P.shiftBounds(51), [-30, 20]);
  assert.deepEqual(P.shiftBounds(500), [-30, 20]);
  assert.equal(P.HEAD, 8);
  assert.equal(P.E_MAX, 208);
  assert.equal(P.effLevel(6, -12), 1);
  assert.equal(P.effLevel(6, 3), 17);
  assert.equal(P.effLevel(1, 0), 9, 'level 1 plays the old level 9');
  // below level 1 the head start fades out: b 0..7 → e 9, 8, 7, 6, 4, 3, 2, 1, so the floor is unchanged
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => P.effLevel(1, -b)), [9, 8, 7, 6, 4, 3, 2, 1]);
  assert.equal(P.clockScale(6, 0), 1);
  assert.equal(P.clockScale(6, -5), 1);
  assert.equal(P.clockScale(6, -6), 1.06);
  assert.equal(P.clockScale(1, -8), 1.48);
});

const pass = (stars, q = 0.6) => ({ passed: true, stars, q });
const fail = (progress = 0.3) => ({ passed: false, stars: 0, q: 0, progress });
// Applies results like the shell does: the level rises after a pass. → [{ level, shift, eff, k }] after each
function run(results, level = 6, pace = P.freshPace()) {
  const out = [];
  for (const r of results) {
    pace = P.nextPace(pace, r, level);
    if (r.passed) level += 1;
    out.push({ level, shift: pace.shift, eff: P.effLevel(level, pace.shift), k: P.clockScale(level, pace.shift), pace });
  }
  return out;
}

test('nextPace: every row of the table', () => {
  const f0 = P.freshPace();
  assert.deepEqual(P.nextPace(f0, fail(), 6), { shift: -2, fr: 1, wr: 0, last: null });
  assert.deepEqual(P.nextPace({ ...f0, fr: 1, shift: -2 }, fail(), 6), { shift: -6, fr: 2, wr: 0, last: null });
  assert.deepEqual(P.nextPace({ ...f0, fr: 2, shift: -6 }, fail(), 6), { shift: -12, fr: 3, wr: 0, last: null });
  assert.equal(P.nextPace({ ...f0, fr: 5, shift: 0 }, fail(), 60).shift, -6, 'every further fail is 6');
  // near miss: halved, rounded up
  assert.equal(P.nextPace(f0, fail(0.8), 20).shift, -1);
  assert.equal(P.nextPace({ ...f0, fr: 1 }, fail(0.75), 20).shift, -2);
  assert.equal(P.nextPace({ ...f0, fr: 2 }, fail(0.9), 20).shift, -3);
  // 1 star: shift unchanged, both counters reset
  assert.deepEqual(P.nextPace({ shift: -4, fr: 2, wr: 3, last: null }, pass(1), 10), { shift: -4, fr: 0, wr: 0, last: null });
  // 2 stars: +1 only below zero, wr unchanged
  assert.deepEqual(P.nextPace({ shift: -4, fr: 1, wr: 1, last: null }, pass(2), 10), { shift: -3, fr: 0, wr: 1, last: null });
  assert.equal(P.nextPace({ shift: 2, fr: 0, wr: 0, last: null }, pass(2), 10).shift, 2);
  // 3 stars: +1, then +2, +3 with lots of time left
  assert.deepEqual(P.nextPace(f0, pass(3), 10), { shift: 1, fr: 0, wr: 1, last: null });
  assert.equal(P.nextPace({ ...f0, wr: 1 }, pass(3, 0.9), 10).shift, 2);
  assert.equal(P.nextPace({ ...f0, wr: 1 }, pass(3, 0.95), 10).shift, 3);
  assert.equal(P.nextPace(f0, pass(3, 0.99), 10).shift, 1, 'first 3-star is +1 even when quick');
  // day is stored
  assert.equal(P.nextPace(f0, pass(1), 3, '2026-12-10').last, '2026-12-10');
  assert.deepEqual(f0, P.freshPace(), 'does not mutate');
});

test('nextPace: clamps', () => {
  assert.equal(P.nextPace({ ...P.freshPace(), shift: -12, fr: 3 }, fail(), 6).shift, -13, 'lo at level 6');
  assert.equal(P.nextPace({ ...P.freshPace(), shift: 3, wr: 5 }, pass(3, 1), 1).shift, 3, 'hi after level 1 is 3');
  assert.equal(P.nextPace({ ...P.freshPace(), shift: 19, wr: 5 }, pass(3, 1), 100).shift, 20);
  assert.equal(P.nextPace({ ...P.freshPace(), shift: -30, fr: 3 }, fail(), 100).shift, -30);
});

test('nextPace: the worked examples (level 6, shift 0)', () => {
  const pick = (r) => r.map((x) => [x.level, x.shift, x.eff, x.k]);
  const fff = run([fail(), fail(), fail()]);
  assert.deepEqual(pick(fff), [[6, -2, 12, 1], [6, -6, 8, 1.06], [6, -12, 1, 1.42]]);
  const then2 = run([fail(), fail(), fail(), pass(2)]);
  assert.deepEqual(pick(then2).at(-1), [7, -11, 3, 1.3]);
  const then33 = run([fail(), fail(), fail(), pass(2), pass(3), pass(3)]);
  assert.deepEqual(pick(then33).slice(-2), [[8, -10, 6, 1.18], [9, -8, 9, 1]]);
  const up = run([pass(3), pass(3), pass(3)]);
  assert.deepEqual(pick(up).map((x) => x.slice(0, 3)), [[7, 1, 16], [8, 3, 19], [9, 5, 22]]);
  const near = P.nextPace({ ...P.freshPace(), shift: 4 }, fail(0.8), 40);
  assert.equal(near.shift, 3);
  assert.equal(P.effLevel(40, near.shift), 43 + P.HEAD);
});

// mulberry32, local so the test does not depend on the game RNG
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function randomResult(r) {
  if (r() < 0.4) return fail(r());
  const stars = 1 + Math.floor(r() * 3);
  return pass(stars, r());
}

test('nextPace properties 1-5 over 500 seeded sequences', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const r = rng(seed);
    let level = 1 + Math.floor(r() * 150), pace = P.freshPace();
    for (let i = 0; i < 40; i++) {
      const res = randomResult(r);
      const next = P.nextPace(pace, res, level);
      // 1. deterministic
      assert.deepEqual(P.nextPace(pace, res, level), next);
      const nl = res.passed ? level + 1 : level;
      // 4. within bounds
      const [lo, hi] = P.shiftBounds(nl);
      assert.ok(next.shift >= lo && next.shift <= hi, `seed ${seed} step ${i}`);
      if (res.passed) {
        // 2. a pass never makes it easier
        assert.ok(P.effLevel(nl, next.shift) >= P.effLevel(level, pace.shift), `seed ${seed} step ${i} pass eff`);
        assert.ok(P.clockScale(nl, next.shift) <= P.clockScale(level, pace.shift), `seed ${seed} step ${i} pass clock`);
      } else {
        // 3. a fail is strictly easier unless at lo
        const before = level + pace.shift;
        assert.ok(level + next.shift < before || next.shift === lo, `seed ${seed} step ${i} fail`);
      }
      pace = next; level = nl;
    }
  }
  // 5. two fails from 0 lower the effective level by 6, three by 12
  for (const L of [20, 60, 150]) {
    const r = run([fail(), fail(), fail()], L);
    assert.equal(r[1].shift, -6);
    assert.equal(r[2].shift, -12);
  }
});

test('nextPace property 6: 1-star passes forever leave shift unchanged', () => {
  for (const start of [-5, 0, 4]) {
    let pace = { ...P.freshPace(), shift: start }, level = 30;
    for (let i = 0; i < 200; i++) { pace = P.nextPace(pace, pass(1, 0.1), level); level++; }
    assert.equal(pace.shift, start);
  }
});

test('rested: 14 days away starts 3 easier, once', () => {
  const p = { ...P.freshPace(), shift: 2, last: '2026-11-01' };
  assert.equal(P.rested(p, 20, '2026-11-14').shift, 2);
  const r = P.rested(p, 20, '2026-11-15');
  assert.equal(r.shift, -1);
  assert.equal(r.last, '2026-11-15');
  assert.equal(P.rested(r, 20, '2026-11-15').shift, -1, 'once');
  assert.equal(P.rested({ ...p, shift: -12 }, 3, '2026-12-30').shift, -10, 'clamped to lo');
  assert.deepEqual(P.rested(P.freshPace(), 5, '2026-12-30'), P.freshPace());
  const d = { v3: { pace: { spin: { shift: -3 } } } };
  assert.deepEqual(P.paceOf(d, 'spin'), { shift: -3, fr: 0, wr: 0, last: null });
  assert.deepEqual(P.paceOf({}, 'glow'), P.freshPace());
});

test('record in daily mode: 30 XP for a solve, 5 for a miss, no level change', () => {
  const d = fresh(); d.v3 = {};
  const xp0 = d.xp;
  const r = P.record(d, { game: 'vine', mode: 'daily', day: '2026-12-10', passed: true, guesses: 4, stars: 2, q: 0.5, score: 4 });
  assert.equal(r.daily, true);
  assert.equal(d.xp - xp0, 30);
  assert.equal(d.games.vine.level, 1, 'the campaign is untouched');
  assert.equal(d.v3.word.n, 1);
  assert.equal(d.v3.word.best, 4);
  assert.equal(d.v3.word.done, true);
  assert.equal(d.v3.word.won, true);
  const e = fresh(); e.v3 = {};
  P.record(e, { game: 'vine', mode: 'daily', day: '2026-12-10', passed: false, guesses: 6, stars: 0, q: 0, score: 0 });
  assert.equal(e.xp, 5);
  assert.equal(e.v3.word.n, 0);
  assert.equal(e.v3.word.won, false);
});

test('relaxedQ (DESIGN-v5 §2.8): stars from slips only; q never above 0.85', () => {
  const R = (r, g = 'glow') => P.relaxedQ({ passed: true, ...r }, g);
  assert.equal(R({ mistakes: 0 }), 0.85);
  assert.equal(R({ mistakes: 1 }), 0.65);
  assert.equal(R({ mistakes: 0, hint: true }), 0.65);
  assert.equal(R({ mistakes: 2 }), 0.4);
  assert.equal(R({ mistakes: 3, hint: true }), 0.4);
  assert.deepEqual([R({ mistakes: 0 }), R({ mistakes: 1 }), R({ mistakes: 2 })].map((q) => P.starsFor(true, q)), [3, 2, 1]);
  // Spin Hunt: 0 wrong taps = 3 stars, 1-2 = 2, 3-4 = 1
  assert.deepEqual([0, 1, 2, 3, 4].map((w) => P.starsFor(true, R({ mistakes: w }, 'spin'))), [3, 2, 2, 1, 1]);
  // Letter Lock keeps its guess rule, capped
  assert.equal(R({ q: 1 }, 'vine'), 0.85);
  assert.equal(R({ q: 0.6 }, 'vine'), 0.6);
  // a fail keeps its q
  assert.equal(P.relaxedQ({ passed: false, q: 0.3, mistakes: 3 }, 'glow'), 0.3);
  for (const g of ['glow', 'spin', 'vine', 'sum']) for (const slips of [0, 1, 2, 5]) assert.ok(R({ slips, q: 1 }, g) <= 0.85);
});

test('nextPace never takes the q >= 0.95 step from a Relaxed result', () => {
  for (const slips of [0, 1, 2]) {
    const q = P.relaxedQ({ passed: true, slips }, 'sum');
    const stars = P.starsFor(true, q);
    const fast = P.nextPace(P.freshPace(), { passed: true, stars, q: 0.99, progress: 1 }, 40, '2026-03-02');
    const relaxed = P.nextPace(P.freshPace(), { passed: true, stars, q, progress: 1 }, 40, '2026-03-02');
    if (stars === 3) assert.ok(relaxed.shift <= fast.shift, `relaxed ${relaxed.shift} vs timed ${fast.shift}`);
    assert.ok(q < 0.95);
  }
});

// ---------------------------------------------------------------- 5.0: the safety ladder (DESIGN-v5 §5.3)
test('ladder: extra hearts 0, 0, 0, 1, 2, 2…; a free hint at 2 misses; practice from 4', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(P.heartBonus), [0, 0, 0, 1, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3, 4].map(P.freeHint), [false, false, true, false, false]);
  assert.deepEqual([0, 1, 2, 3, 4, 8].map(P.offerPractice), [false, false, false, false, true, true]);
  assert.equal(P.hintCap(0.85, true), 0.65);
  assert.equal(P.hintCap(1, false), 0.79);
  assert.equal(P.starsFor(true, P.hintCap(1, false)), 2);
  assert.equal(P.starsFor(true, P.hintCap(0.85, true)), 2);
});

test('ladder: five misses in a row from any level ≤ 10 reach the floor with two extra hearts', () => {
  for (let level = 1; level <= 10; level++) {
    for (const start of [-3, 0, 2]) {
      let pace = { ...P.freshPace(), shift: Math.max(P.shiftBounds(level)[0], Math.min(P.shiftBounds(level)[1], start)) };
      for (let k = 0; k < 5; k++) pace = P.nextPace(pace, { passed: false, progress: 0 }, level);
      assert.equal(pace.fr, 5);
      assert.equal(P.belowOf(level, pace.shift), 7, `level ${level} from ${start}: below ${P.belowOf(level, pace.shift)}`);
      assert.equal(P.heartBonus(pace.fr), 2);
    }
  }
});

test('ladder: below never exceeds 7, and a pass never makes the next try harder than the pace table allows', () => {
  const rnd = rng(55);
  for (let run = 0; run < 300; run++) {
    let pace = P.freshPace(), level = 1 + Math.floor(rnd() * 30);
    for (let k = 0; k < 40; k++) {
      const passed = rnd() < 0.5;
      const stars = passed ? 1 + Math.floor(rnd() * 3) : 0;
      const next = P.nextPace(pace, { passed, stars, q: stars === 3 ? 0.9 + rnd() * 0.1 : 0.6, progress: rnd() }, level);
      assert.ok(P.belowOf(level, next.shift) <= 7);
      if (passed) assert.ok(next.shift - pace.shift <= 3, `a pass moves the shift by ${next.shift - pace.shift}`);
      if (passed) level++;
      pace = next;
    }
  }
});

test('startShift: the rounded mean shift of games with 3+ plays, within ±6; 0 with fewer than two', () => {
  const d = (games) => ({ games: Object.fromEntries(Object.entries(games).map(([id, [plays]]) => [id, { plays }])),
    v3: { pace: Object.fromEntries(Object.entries(games).map(([id, [, shift]]) => [id, { shift }])) } });
  assert.equal(P.startShift({}), 0);
  assert.equal(P.startShift(d({ spin: [5, -4] })), 0, 'one game is not enough');
  assert.equal(P.startShift(d({ spin: [5, -4], glow: [3, -2] })), -3);
  assert.equal(P.startShift(d({ spin: [5, -4], glow: [2, -20], vine: [9, -2] })), -3, 'games under 3 plays do not count');
  assert.equal(P.startShift(d({ spin: [5, -20], glow: [3, -14] })), -6);
  assert.equal(P.startShift(d({ spin: [5, 9], glow: [3, 12] })), 6);
  assert.equal(P.startShift(d({ spin: [5, 1], glow: [3, 2] })), 2, 'rounds 1.5 up');
  assert.equal(Object.is(P.startShift(d({ spin: [5, -1], glow: [3, 0] })), -0), false, 'never −0');
});

test('planStage (WP17): at most one long game per stage, over many stages', () => {
  const d = trailData(5000);
  d.v3.owned = P.GAME_META.map((g) => g.id);
  P.ensureTrail(d).stage = 20;
  const long = new Set(P.GAME_META.filter((g) => g.long).map((g) => g.id));
  assert.deepEqual([...long].sort(), ['forge', 'path', 'sudoku', 'vine']);
  for (let n = 0; n < 40; n++) {
    const games = P.planStage(d).slots.map((s) => s.game);
    assert.equal(new Set(games).size, 3, `${games}`);
    assert.ok(games.filter((g) => long.has(g)).length <= 1, `stage ${d.v3.trail.stage}: ${games}`);
    finishStage(d, '2026-07-01');
    for (const g of games) d.games[g].plays++;
    P.advanceStage(d);
  }
});
