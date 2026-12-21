import { test } from 'node:test';
import { GAME_META } from '../www/js/progress.js';
import assert from 'node:assert/strict';
import * as C from '../www/js/campaigns.js';

// a save shaped like storage.js defaults (only the fields campaigns.js reads)
function fresh() {
  const games = {};
  for (const id of C.FOCUS_IDS) games[id] = { level: 1, stars: {}, best: {}, plays: 0, top: [] };
  return { games };
}
const fill = (from, to, s) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, s]));

test('constants match the spec', () => {
  // 200 levels for every game, in GAME_META order (5.0 adds the new games as they ship)
  const ids = GAME_META.map((g) => g.id);
  assert.deepEqual(C.CAMPAIGNS, Object.fromEntries(ids.map((id) => [id, 200])));
  assert.equal(C.STAGE, 10);
  assert.equal(C.STAGE_NAMES.length, 20);
  assert.equal(C.STAGE_NAMES[19], "Master's Garden");
  assert.deepEqual(Object.keys(C.AVG_SECONDS), ids);
  for (const [id, v] of Object.entries({ spin: 72, glow: 111, vine: 123, sum: 112, ink: 56, drift: 83, stones: 89, odd: 60, twin: 63, nextup: 89 })) assert.equal(C.AVG_SECONDS[id], v, id);
  assert.deepEqual(C.CAMPAIGN_IDS, ids);
  assert.equal(C.NAMES.vine, 'Letter Lock');
  assert.equal(C.NAMES.sum, 'Math Rush');
  assert.ok(!('mahjong' in C.CAMPAIGNS) && !('zen' in C.CAMPAIGNS));
  assert.deepEqual(C.FOCUS_IDS, ids);
});

test('totals: 200 levels a game, 3,000 across the fifteen', () => {
  assert.equal(C.CAMPAIGN_IDS.length, 15);
  assert.deepEqual(C.CAMPAIGN_IDS, GAME_META.map((g) => g.id));
  const L = 200 * GAME_META.length;
  assert.equal(L, 3000);
  assert.deepEqual(C.totals(), { levels: L, stages: L / 10, focusLevels: L, focusStages: L / 10 });
  // about 3.5 to 7 hours a game (5.0's long puzzle games and Number Chain raise the average)
  const h = C.totalSeconds() / 3600 / GAME_META.length;
  assert.ok(h > 3.5 && h < 7, `${h.toFixed(1)} h a game`);
});

test('stage maths for focus games', () => {
  assert.equal(C.stageOf(1), 0);
  assert.equal(C.stageOf(10), 0);
  assert.equal(C.stageOf(11), 1);
  assert.equal(C.stageInfo('spin', 1).stage, 0);
  assert.equal(C.stageInfo('spin', 1).name, 'Seed');
  assert.equal(C.stageInfo('spin', 10).inStage, 10);
  assert.equal(C.stageInfo('spin', 11).name, 'Sprout');
  assert.equal(C.stageInfo('spin', 11).inStage, 1);
  assert.equal(C.stageInfo('spin', 34).first, 31);
  assert.equal(C.stageInfo('spin', 34).last, 40);
  assert.equal(C.stageInfo('spin', 34).name, 'Leaf');
  assert.equal(C.stageInfo('spin', 200).stage, 19);
  assert.equal(C.stageInfo('spin', 200).name, "Master's Garden");
  assert.equal(C.stageInfo('spin', 200).endless, false);
  assert.equal(C.stageInfo('spin', 201).endless, true);
  assert.equal(C.stageInfo('spin', 1).stages, 20);
});

test('current and cleared levels read the right fields', () => {
  const d = fresh();
  d.games.spin.level = 34;
  assert.equal(C.currentLevel(d, 'spin'), 34);
  assert.equal(C.currentLevel(d, 'glow'), 1);
  assert.equal(C.currentLevel({}, 'odd'), 1, 'missing game state counts as level 1');
  assert.equal(C.clearedLevels(d, 'spin'), 33);
  d.games.spin.level = 260;
  assert.equal(C.clearedLevels(d, 'spin'), 200, 'capped at the campaign length');
});

test('campaignProgress: fresh save, mid campaign, complete', () => {
  const d = fresh();
  const p0 = C.campaignProgress(d, 'spin');
  assert.deepEqual(p0, { cleared: 0, total: 200, frac: 0, stagesDone: 0, stages: 20, complete: false, stars: 0, maxStars: 600 });
  d.games.spin.level = 34;
  d.games.spin.stars = { ...fill(1, 33, 2), 10: 3 };
  const p1 = C.campaignProgress(d, 'spin');
  assert.equal(p1.cleared, 33);
  assert.equal(p1.stagesDone, 3);
  assert.equal(p1.stars, 67);
  assert.equal(p1.complete, false);
  d.games.spin.level = 201;
  d.games.spin.stars = fill(1, 200, 3);
  const p2 = C.campaignProgress(d, 'spin');
  assert.equal(p2.complete, true);
  assert.equal(p2.cleared, 200);
  assert.equal(p2.frac, 1);
  assert.equal(p2.stagesDone, 20);
  assert.equal(p2.stars, 600);
  // endless levels do not push it past the end
  d.games.spin.level = 450;
  assert.equal(C.campaignProgress(d, 'spin').cleared, 200);
});

test('stageStars: complete when the boss has a star, perfect at 30 / 30', () => {
  const d = fresh();
  d.games.sum.level = 11;
  d.games.sum.stars = fill(1, 9, 3);
  let s = C.stageStars(d, 'sum', 0);
  assert.deepEqual(s, { earned: 27, max: 30, complete: false, perfect: false });
  d.games.sum.stars[10] = 1;
  s = C.stageStars(d, 'sum', 0);
  assert.equal(s.complete, true);
  assert.equal(s.perfect, false);
  assert.equal(s.earned, 28);
  d.games.sum.stars[10] = 3;
  s = C.stageStars(d, 'sum', 0);
  assert.equal(s.perfect, true);
  assert.equal(s.earned, 30);
  assert.deepEqual(C.stageStars(d, 'sum', 1), { earned: 0, max: 30, complete: false, perfect: false });
});

test('overall sums the campaigns and never exceeds their total', () => {
  const d = fresh();
  assert.deepEqual(C.overall(d), { cleared: 0, total: 200 * GAME_META.length, stagesDone: 0, stages: 20 * GAME_META.length, frac: 0 });
  // Mahjong-era fields are ignored
  d.level = 101; d.stars = fill(1, 100, 2); d.hunt = { level: 5 };
  d.games.spin.level = 34; d.games.spin.stars = fill(1, 33, 1);
  const o = C.overall(d);
  assert.equal(o.cleared, 33);
  assert.equal(o.stagesDone, 3);
  // everything far into endless
  for (const id of C.FOCUS_IDS) { d.games[id].level = 900; d.games[id].stars = fill(1, 900, 3); }
  const e = C.overall(d);
  assert.equal(e.cleared, 200 * GAME_META.length);
  assert.equal(e.stagesDone, 20 * GAME_META.length);
  assert.equal(e.frac, 1);
});

test('time left and formatLeft boundaries', () => {
  assert.equal(C.formatLeft(0), '');
  assert.equal(C.formatLeft(-5), '');
  assert.equal(C.formatLeft(2400), 'about 40 min left');
  assert.equal(C.formatLeft(10000), 'about 3 h left');
  assert.equal(C.formatLeft(60), 'about 10 min left');
  assert.equal(C.formatLeft(4200), 'about 1 h 10 min left');
  assert.equal(C.formatLeft(3600), 'about 1 h left');
  assert.equal(C.formatLeft(7200), 'about 2 h left');
  assert.equal(C.formatLeft(12600), 'about 3.5 h left');
  const d = fresh();
  assert.equal(C.secondsLeft(d, 'spin'), 200 * 72);
  d.games.spin.level = 201;
  assert.equal(C.secondsLeft(d, 'spin'), 0);
  assert.equal(C.formatLeft(C.secondsLeft(d, 'spin')), '');
  assert.equal(C.formatLeft(C.secondsLeft(fresh(), 'spin')), 'about 4 h left');
});

test('labels', () => {
  assert.equal(C.levelLabel('spin', 34), 'Level 34 of 200');
  assert.equal(C.levelLabel('spin', 214), 'Endless · Level 214');
  assert.equal(C.stageLabel('spin', 34), 'Levels 31 to 40: Leaf');
  assert.equal(C.stageLabel('spin', 201), '');
});

test('justCompletedStage / justCompletedCampaign', () => {
  // level numbers
  assert.equal(C.justCompletedStage(10, 11, 'spin').stage, 0);
  assert.equal(C.justCompletedStage(10, 11, 'spin').name, 'Seed');
  assert.equal(C.justCompletedStage(9, 10, 'spin'), null);
  assert.equal(C.justCompletedStage(11, 11, 'spin'), null);
  const end = C.justCompletedStage(200, 201, 'spin');
  assert.equal(end.stage, 19);
  assert.equal(end.campaign, true);
  assert.equal(C.justCompletedStage(210, 211, 'spin').endless, true);
  assert.equal(C.justCompletedCampaign(200, 201, 'spin'), true);
  assert.equal(C.justCompletedCampaign(201, 202, 'spin'), false);
  // save snapshots
  const before = fresh();
  before.games.ink.level = 20; before.games.ink.stars = fill(1, 19, 2);
  const after = structuredClone(before);
  after.games.ink.level = 21; after.games.ink.stars[20] = 1;
  const s = C.justCompletedStage(before, after, 'ink');
  assert.equal(s.stage, 1);
  assert.equal(s.name, 'Sprout');
  assert.equal(s.campaign, false);
  // replaying a cleared level completes nothing
  const again = structuredClone(after); again.games.ink.stars[5] = 3;
  assert.equal(C.justCompletedStage(after, again, 'ink'), null);
});

test('campaigns.js is pure (does not mutate the save)', () => {
  const d = fresh(); d.games.spin.level = 50;
  const copy = structuredClone(d);
  C.overall(d); C.campaignProgress(d, 'spin'); C.stageStars(d, 'spin', 3); C.secondsLeft(d, 'glow');
  assert.deepEqual(d, copy);
});
