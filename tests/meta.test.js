import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../www/js/meta.js';
import * as P from '../www/js/progress.js';
import { loadAll } from '../www/js/games/index.js';

await loadAll(); // migrateV4 reads each played game's features (app.js loads them first too)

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
  assert.equal(v.counters.threeStar, 11, 'brain-game stars only (4.0)');
  assert.equal(v.seenVersion, null);
  assert.equal(v.sessions, 15 + 50);
  assert.ok(v.records.focusBest > 0);
  for (const id of ['first-clear', 'streak-3', 'streak-7', 'first-workout', 'first-3star', 'perfect-stage', 'stage-1']) assert.equal(v.ach[id], D, id);
  assert.ok(!v.ach['streak-30'] && !v.ach['mj-20'], 'retired trophies are not granted');
  assert.deepEqual(v.achSeen, {});
  // second call is a no-op
  assert.equal(M.migrate(d), false);
});

test('migrate on fresh and tutorialDone saves', async () => {
  const f = base();
  M.migrate(f);
  assert.equal(f.v3.onboarded, false);
  assert.equal(f.v3.seenVersion, (await import('../www/js/native.js')).APP_VERSION);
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

test('session: sessions, playDays once per day, starsDay, badges (no quests in 4.0)', () => {
  const d = base(); M.migrate(d);
  d.games.sum.stars[1] = 3; d.games.sum.level = 2; d.games.sum.plays = 1;
  const xp0 = d.xp;
  const o = M.handleSession(d, sess());
  assert.equal(d.v3.sessions, 1);
  assert.equal(d.v3.playDays, 1);
  assert.equal(d.v3.lastPlayDay, D);
  assert.equal(d.v3.records.starsDay, 3);
  assert.equal(d.xp, xp0, 'no quest XP');
  assert.deepEqual(o.quests, []);
  assert.equal(d.v3.counters.threeStar, 1);
  assert.ok(o.badges.some((b) => b.id === 'first-clear'));
  assert.ok(o.badges.some((b) => b.id === 'first-3star'));
  d.games.sum.stars[2] = 3; d.games.sum.level = 3;
  const o2 = M.handleSession(d, sess({ level: 2 }));
  assert.equal(d.v3.sessions, 2);
  assert.equal(d.v3.playDays, 1);
  assert.equal(d.v3.records.starsDay, 6);
  assert.equal(o2.badges.length, 0);
  d.streak.days[D] = 1; d.streak.best = 1;
  const o3 = M.handleWorkout(d, { streak: 1, milestone: 0, xp: 55 }, D, o2);
  assert.equal(o3.bonus, 0);
  assert.equal(d.v3.counters.workouts, 1);
  assert.ok(o3.badges.some((b) => b.id === 'first-workout'));
  P.setToday(() => '2026-12-11');
  try {
    M.handleSession(d, sess({ level: 3, stars: 1 }), '2026-12-11');
    assert.equal(d.v3.playDays, 2);
    assert.equal(d.v3.records.starsDay, 6);
  } finally { P.setToday(() => D); }
});

test('5.0: no weekly goal; a goal day counts as a workout and pays nothing extra here', () => {
  const d = base(); M.migrate(d);
  for (const k of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']) d.streak.days[k] = 1;
  const xp0 = d.xp, w0 = d.v3.counters.workouts;
  const o = M.handleWorkout(d, { streak: 5 }, '2026-12-11');
  assert.equal(o.week, null);
  assert.equal(d.xp, xp0, 'the week strip and its XP are gone (DESIGN-v5 §3.2)');
  assert.equal(d.v3.counters.workouts, w0 + 1);
  assert.equal(typeof M.weekDotsHtml, 'undefined');
});

test('stage and campaign outcome', () => {
  const d = base(); M.migrate(d);
  for (let n = 1; n <= 10; n++) d.games.spin.stars[n] = 2;
  d.games.spin.level = 11;
  let o = M.handleSession(d, sess({ game: 'spin', level: 10, stars: 2 }));
  assert.equal(o.stage.name, 'Levels 1–10');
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
  assert.equal(o.stage.name, 'Levels 191–200');
  assert.equal(d.v3.campaignsDone.spin, D);
  o = M.handleSession(d, sess({ game: 'mahjong', level: 20 }));
  assert.equal(o.stage, null, 'a retired game never completes a zone');
});

test('records shape', () => {
  const d = veteran(); M.migrate(d);
  const r = M.records(d);
  assert.equal(r.bestStreak, 8);
  assert.ok(r.focusBest > 0);
  assert.ok(!('fastestMahjong' in r));
  assert.deepEqual(r.bestScores.spin, { score: 1500, level: 10 });
  assert.equal(r.bestScores.glow, null);
  assert.equal(r.totals.levelsTotal, 200 * P.GAME_META.length);
  assert.equal(r.totals.levels, 11);
  const empty = M.records({ tutorialDone: true });
  assert.equal(empty.bestStreak, 0);
  assert.equal(empty.words, 0);
});

// ---------------------------------------------------------------- Mind Trail migration (DESIGN-v3.2 §3.4)
const wslots = (done) => ['spin', 'glow', 'sum'].map((game, i) => ({ game, level: 4, done: i < done, stars: i < done ? 2 : 0, score: i < done ? 300 : 0 }));

test('migrateTrail: no workout, an old workout, today partly done, today complete; idempotent', () => {
  const none = base(); M.migrate(none);
  none.v3.counters.workouts = 4;
  assert.equal(M.migrateTrail(none, D), true);
  assert.deepEqual(none.v3.trail, { stage: 5, slots: null, prev: [], bonus: false });
  assert.equal(M.migrateTrail(none, D), false, 'second call is a no-op');

  const old = base(); M.migrate(old);
  old.v3.counters.workouts = 2;
  old.workout = { day: '2026-12-09', bonusPaid: false, slots: wslots(1) };
  M.migrateTrail(old, D);
  assert.deepEqual(old.v3.trail, { stage: 3, slots: null, prev: [], bonus: false });

  const part = base(); M.migrate(part);
  part.v3.counters.workouts = 2;
  part.workout = { day: D, bonusPaid: false, slots: wslots(2) };
  M.migrateTrail(part, D);
  assert.equal(part.v3.trail.stage, 3);
  assert.equal(part.v3.trail.bonus, false);
  assert.deepEqual(part.v3.trail.slots, wslots(2));
  assert.notEqual(part.v3.trail.slots, part.workout.slots, 'a copy');
  assert.equal(P.stageDone(part.v3.trail), 2);

  // the screenshot player: one workout ever, finished today → "Stage 1 complete · Start Stage 2"
  const shot = base(); M.migrate(shot);
  shot.v3.counters.workouts = 1;
  shot.streak = { count: 1, best: 1, last: D, freezes: 0, days: { [D]: 1 } };
  shot.workout = { day: D, bonusPaid: true, slots: wslots(3) };
  const before = JSON.stringify({ xp: shot.xp, streak: shot.streak, games: shot.games, workout: shot.workout });
  M.migrateTrail(shot, D);
  assert.deepEqual(shot.v3.trail, { stage: 1, slots: wslots(3), prev: [], bonus: true });
  assert.ok(P.stageComplete(shot.v3.trail));
  assert.equal(JSON.stringify({ xp: shot.xp, streak: shot.streak, games: shot.games, workout: shot.workout }), before, 'nothing else changes');
  assert.equal(P.tickStage(shot, 2, { stars: 3 }, D), null, 'no second bonus for the migrated stage');
  P.advanceStage(shot);
  assert.equal(shot.v3.trail.stage, 2);
  assert.deepEqual(shot.v3.trail.prev, ['spin', 'glow', 'sum']);

  // a raw fixture without v3 at all
  const raw = { streak: P.freshStreak() };
  M.migrateTrail(raw, D);
  assert.deepEqual(raw.v3.trail, { stage: 1, slots: null, prev: [], bonus: false });
});

test('the workout counter rises once per day across several stages', () => {
  const d = base(); M.migrate(d); M.migrateTrail(d, D);
  // 5.0 (DESIGN-v5 §3.2): every finished game ticks the goal; the third one of a day makes the day
  const runStage = (day) => {
    const t = P.planStage(d);
    let reached = false;
    t.slots.forEach((_, i) => {
      P.tickStage(d, i, { stars: 1 }, day);
      const g = P.tickGoal(d, day);
      if (g.reached) { reached = true; M.handleWorkout(d, { streak: g.streak, milestone: g.milestone, xp: g.xp }, day); }
    });
    P.advanceStage(d);
    return { daily: reached };
  };
  assert.equal(runStage(D).daily, true);
  assert.equal(runStage(D).daily, false);
  assert.equal(runStage(D).daily, false);
  assert.equal(d.v3.counters.workouts, 1);
  assert.equal(d.v3.trail.stage, 4);
  assert.equal(runStage('2026-12-11').daily, true);
  assert.equal(d.v3.counters.workouts, 2);
  assert.equal(d.streak.count, 2);
});

test('3.3 migrateUnlocks: fresh save gets three starters, a 3.2 veteran keeps all six, idempotent', () => {
  const f = base();
  assert.equal(M.migrateUnlocks(f), true);
  assert.deepEqual(f.v3.owned, ['spin', 'glow', 'vine']);
  assert.equal(M.migrateUnlocks(f), false);
  const v = veteran();
  M.migrate(v);
  M.migrateTrail(v);
  M.migrateUnlocks(v);
  for (const id of ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup', 'vine']) assert.ok(v.v3.owned.includes(id), id);
  const before = v.v3.owned.slice();
  M.migrateUnlocks(v);
  assert.deepEqual(v.v3.owned, before);
  assert.equal(M.ensureV3(base()).owned, null);
});

test('3.3 Green Thumb counter: a Letter Lock pass in two guesses or fewer', () => {
  const d = base();
  M.handleSession(d, { game: 'vine', mode: 'level', level: 1, passed: true, stars: 3, score: 10, guesses: 2 });
  M.handleSession(d, { game: 'vine', mode: 'level', level: 2, passed: true, stars: 2, score: 10, guesses: 4 });
  assert.equal(d.v3.counters.vineIn2, 1);
});

// ---------------------------------------------------------------- 4.0 migration (DESIGN-v4 §2.3)
// A 3.3 save from a player who mostly played Mahjong: board in progress, quests, second wind, Zen.
function mahjongEra() {
  const d = veteran();
  d.saved = { layout: 'turtle', tiles: [1, 2, 3] };
  d.hunt = { level: 14, best: { 3: 80 } };
  d.games.mahjong = { level: 45, stars: {}, best: {}, plays: 40, top: [{ n: 3, p: 900 }] };
  d.games.glow.level = 30; d.games.glow.plays = 25;
  d.games.sum.level = 6; d.games.sum.plays = 5;
  d.games.vine.level = 4; d.games.vine.plays = 3;
  d.workout = { day: '2026-12-01', slots: [] };
  M.migrate(d); M.migrateTrail(d); M.migrateUnlocks(d);
  d.v3.ach['mj-20'] = '2026-01-05';
  d.v3.counters.questsDone = 40;
  d.v3.today = { day: D, quests: ['workout'] };
  d.v3.fails = { glow: { n: 3, day: D }, ink: { n: 1, day: D } };
  return d;
}

test('migrateV4 on a Mahjong-era save keeps brain-game progress, XP, streak and owned games', () => {
  const d = mahjongEra();
  d.games.mahjong.top = [{ n: 40, p: 700 }, { n: 39, p: 650 }, { n: 38, p: 600 }];
  const before = structuredClone(d);
  const sk0 = P.skills(d), f0 = P.focus(d);
  assert.equal(M.migrateV4(d, D), true);
  assert.deepEqual(P.skills(d), sk0, 'skills unchanged: the Mahjong rating stays frozen');
  assert.equal(P.focus(d), f0);
  const v = d.v3;
  assert.equal(v.gen, 4);
  assert.equal(d.saved, null, 'the open board is dropped');
  assert.equal(d.xp, before.xp);
  assert.deepEqual(d.streak, before.streak);
  for (const id of ['spin', 'glow', 'sum', 'vine']) {
    assert.equal(d.games[id].level, before.games[id].level, id);
    assert.deepEqual(d.games[id].stars, before.games[id].stars, id);
  }
  for (const id of before.v3.owned) assert.ok(v.owned.includes(id), id);
  assert.equal(v.ach['mj-20'], '2026-01-05', 'earned retired trophies stay');
  assert.deepEqual(d.games.mahjong, before.games.mahjong, 'old keys stay, unread');
  assert.deepEqual(d.hunt, before.hunt);
  assert.ok(!('fails' in v));
  // second wind → pace; then the cushion for glow (played), not for ink
  const [lo] = P.shiftBounds(30);
  assert.equal(v.pace.glow.shift, Math.max(lo, -4 + M.CUSHION.glow));
  assert.equal(v.pace.glow.fr, 3);
  assert.equal(v.pace.ink.shift, 0);
  assert.equal(v.pace.spin.shift, Math.max(P.shiftBounds(12)[0], M.CUSHION.spin));
  assert.equal(v.pace.sum.shift, Math.max(P.shiftBounds(6)[0], M.CUSHION.sum));
  assert.equal(v.pace.twin.shift, 0, 'unplayed games get no cushion');
  for (const id of Object.keys(v.pace)) {
    const [a, b] = P.shiftBounds(d.games[id].level);
    assert.ok(v.pace[id].shift >= a && v.pace[id].shift <= b, id);
  }
  // how-to: played games are seen except Letter Lock (new controls)
  assert.equal(v.help.seen.spin, true);
  assert.equal(v.help.seen.glow, true);
  assert.ok(!v.help.seen.vine);
  assert.ok(!v.help.seen.twin);
  assert.ok(Array.isArray(v.feats.spin));
  assert.equal(v.warm, true);
  assert.equal(v.coached, true);
  // the 4.0 shell reads it without throwing
  const r = M.records(d);
  assert.equal(r.totals.levelsTotal, 200 * P.GAME_META.length);
  assert.ok(Number.isFinite(r.focusBest));
});

test('migrateV4 is idempotent and safe on fresh and raw saves', () => {
  const d = mahjongEra();
  M.migrateV4(d, D);
  const once = JSON.stringify(d);
  assert.equal(M.migrateV4(d, D), false);
  assert.equal(JSON.stringify(d), once);
  const f = base();
  M.migrate(f); M.migrateTrail(f); M.migrateUnlocks(f);
  M.migrateV4(f, D);
  assert.equal(f.v3.warm, false, 'a new player still gets the warm-up');
  assert.deepEqual(f.v3.help.seen, {});
  for (const id of Object.keys(f.v3.pace)) assert.equal(f.v3.pace[id].shift, 0);
  for (const raw of [{}, { tutorialDone: true }, { games: { mahjong: { level: 9 } }, v3: { fails: null } }]) {
    assert.equal(M.migrateV4(raw, D), true);
    assert.equal(raw.v3.gen, 4);
  }
});

test('migrateV5 (WP5): prefs are created with their defaults and keep a choice already made', async () => {
  const M = await import('../www/js/meta.js');
  const d = { v3: {} };
  M.migrateV5(d);
  assert.deepEqual(d.v3.prefs, { clock: 'off', clockAsked: false, timedTip: false, patterns: false, keys: null, run: 0, appearance: 'auto' });
  const e = { v3: { prefs: { patterns: true } } };
  M.migrateV5(e);
  M.migrateV5(e);
  assert.equal(e.v3.prefs.patterns, true, 'idempotent, choice kept');
  assert.equal(e.v3.gen, 5, 'gen 5 is written by the last step (WP17)');
});

test('migrateV5 step 2 (WP6): Relaxed for a fresh save, Timed for a save with plays; a choice is never overwritten', async () => {
  const M = await import('../www/js/meta.js');
  const fresh = { v3: {}, games: {} };
  M.migrateV5(fresh);
  assert.equal(fresh.v3.prefs.clock, 'off');
  const vet = { v3: {}, games: { spin: { level: 9, plays: 12 } } };
  M.migrateV5(vet);
  assert.deepEqual([vet.v3.prefs.clock, vet.v3.prefs.clockAsked], ['on', false]);
  vet.v3.prefs.clock = 'off'; // the player chose Relaxed
  M.migrateV5(vet);
  assert.equal(vet.v3.prefs.clock, 'off', 'the next load keeps the choice');
});

test('migrateV51 (5.1): every save plays Timed once; a later No timer choice is kept', async () => {
  const M = await import('../www/js/meta.js');
  const fresh = { v3: {}, games: {} };
  M.migrateV5(fresh);
  assert.equal(M.migrateV51(fresh), true);
  assert.deepEqual([fresh.v3.prefs.clock, fresh.v3.clock51], ['on', true]);
  const relaxed = { v3: { gen: 5, prefs: { clock: 'off', clockAsked: true, patterns: true, run: 3 } }, games: { spin: { level: 9, plays: 12 } } };
  assert.equal(M.migrateV51(relaxed), true);
  assert.equal(relaxed.v3.prefs.clock, 'on', 'Relaxed moves to Timed');
  assert.equal(relaxed.v3.prefs.patterns, true, 'other choices kept');
  assert.equal(relaxed.v3.prefs.clockAsked, true, 'never asked about Relaxed');
  relaxed.v3.prefs.clock = 'off'; // the player turns on No timer
  assert.equal(M.migrateV51(relaxed), false);
  assert.equal(relaxed.v3.prefs.clock, 'off', 'runs once');
  const raw = {};
  M.migrateV51(raw);
  assert.equal(raw.v3.prefs.clock, 'on');
});

test('migrateV5 steps 3-5 (WP9): goal and daily exist, today\'s 4.0 word and goal carry over, the rain-check gift is not paid twice', async () => {
  const M = await import('../www/js/meta.js');
  const d = { v3: { word: { day: D, done: true, won: true, guesses: ['crane', 'slate', 'plant'] } },
    streak: { count: 4, best: 6, last: D, freezes: 1, days: { [D]: 1 } }, games: {} };
  M.migrateV5(d, D);
  assert.deepEqual(d.v3.goal, { day: D, n: 3 }, 'a day done in 4.0 is the goal done (no second sheet)');
  assert.equal(d.v3.daily.slots.word.won, true);
  assert.equal(d.v3.daily.slots.word.guesses, 3);
  assert.equal(d.v3.rcGift, true, 'best ≥ 2: the day-2 gift was already had');
  assert.ok(d.v3.week, 'v3.week is left in place');
  const fresh = { v3: {}, games: {} };
  M.migrateV5(fresh, D);
  assert.deepEqual(fresh.v3.goal, { day: null, n: 0 });
  assert.deepEqual(fresh.v3.daily, { day: null, slots: {}, log: {}, full: 0 });
  assert.equal(fresh.v3.rcGift, false);
  M.migrateV5(d, D);
  assert.deepEqual(d.v3.goal, { day: D, n: 3 }, 'idempotent');
});

test('migrateV5 (WP17) on five era saves: no throw, nobody loses a game, gen 5, idempotent', () => {
  const chain = (d) => { M.migrate(d); M.migrateTrail(d); M.migrateUnlocks(d); M.migrateV4(d, D); M.migrateV5(d, D); };
  const v40 = () => { const d = mahjongEra(); M.migrateV4(d, D); d.v3.trail = { stage: 13, slots: null, prev: [], bonus: false }; d.v3.owned = P.GAME_META.map((g) => g.id).filter((id) => !['twin', 'nextup'].includes(id)); return d; };
  const v40new = () => { const d = base(); M.migrate(d); M.migrateTrail(d); M.migrateUnlocks(d); M.migrateV4(d, D); d.v3.trail = { stage: 3, slots: null, prev: [], bonus: false }; d.v3.owned = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink']; return d; };
  const eras = { fresh: base, 'raw {}': () => ({}), '3.2 veteran': veteran, '3.3 Mahjong era': mahjongEra, '4.0 veteran': v40, '4.0 two stages': v40new };
  for (const [name, make] of Object.entries(eras)) {
    const d = make();
    const before = [...(d.v3?.owned || [])];
    assert.doesNotThrow(() => chain(d), name);
    assert.equal(d.v3.gen, 5, name);
    for (const id of before) assert.ok(d.v3.owned.includes(id), `${name}: keeps ${id}`);
    const once = JSON.stringify(d);
    assert.equal(M.migrateV5(d, D), false, name);
    chain(d);
    assert.equal(JSON.stringify(d), once, `${name}: idempotent`);
  }
  // the 4.0 veteran with 12 stages done has earned everything up to stage 12 under the new table
  const d = v40(); chain(d);
  for (const id of ['stones', 'piece', 'odd']) assert.ok(d.v3.owned.includes(id), id);
  // ink was a stage-2 game in 4.0 and stays owned even though 5.0 opens it after stage 4
  const e = v40new(); chain(e);
  assert.ok(e.v3.owned.includes('ink'));
});

test('migrateLook (6.0): the old default colour moves to cobalt once; a later choice stays', async () => {
  const M = await import('../www/js/meta.js');
  for (const [had, want] of [['jade', 'cobalt'], [undefined, 'cobalt'], ['gold', 'gold'], ['ink', 'ink'], ['ocean', 'ocean']]) {
    const d = { v3: {}, settings: had ? { theme: had } : {} };
    assert.equal(M.migrateLook(d), true, `${had}: runs`);
    assert.equal(d.settings.theme, want, String(had));
    assert.equal(d.v3.look, 6);
  }
  const d = { v3: {}, settings: { theme: 'jade' } };
  M.migrateLook(d);
  d.settings.theme = 'jade'; // the player picks Jade again
  assert.equal(M.migrateLook(d), false, 'the second run does nothing');
  assert.equal(d.settings.theme, 'jade');
  // the defaults must not carry the marker, or an old save would look migrated
  const { ensureV3 } = M;
  assert.equal(ensureV3({}).look, undefined);
});
