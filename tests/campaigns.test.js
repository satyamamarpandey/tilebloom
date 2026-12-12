import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../www/js/campaigns.js';

// a save shaped like storage.js defaults (only the fields campaigns.js reads)
function fresh() {
  const games = {};
  for (const id of C.FOCUS_IDS) games[id] = { level: 1, stars: {}, best: {}, plays: 0, top: [] };
  games.mahjong = { level: 1, stars: {}, best: {}, plays: 0, top: [] };
  return { level: 1, stars: {}, hunt: { level: 1, best: {} }, games };
}
const fill = (from, to, s) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, s]));

test('constants match the spec', () => {
  assert.deepEqual(C.CAMPAIGNS, { mahjong: 2000, spin: 200, glow: 200, vine: 200, sum: 200, ink: 200, drift: 200, stones: 200, odd: 200, twin: 200, nextup: 200, zen: 100 });
  assert.equal(C.STAGE, 10);
  assert.equal(C.STAGE_NAMES.length, 20);
  assert.equal(C.STAGE_NAMES[19], "Master's Garden");
  assert.deepEqual(C.AVG_SECONDS, { mahjong: 601, spin: 69, glow: 91, vine: 88, sum: 86, ink: 56, drift: 83, stones: 89, odd: 60, twin: 63, nextup: 89, zen: 482 });
  assert.deepEqual(C.CAMPAIGN_IDS, ['mahjong', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'zen']);
  assert.deepEqual(C.FOCUS_IDS, ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup']);
});

test('totals: 4,100 levels in 410 stages', () => {
  assert.deepEqual(C.totals(), { levels: 4100, stages: 410, focusLevels: 2000, focusStages: 200 });
  // the whole journey is about 390 hours (section 5.2; 3.3.0 with ten brain games)
  assert.equal(Math.round(C.totalSeconds() / 3600 / 10) * 10, 390);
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
  assert.equal(C.stageInfo('zen', 100).stages, 10);
  assert.equal(C.stageInfo('zen', 100).endless, false);
  assert.equal(C.stageInfo('zen', 101).endless, true);
});

test('Mahjong stages: chapters of 20, journeys of 400 levels', () => {
  const a = C.stageInfo('mahjong', 21);
  assert.equal(a.chapter, 1);
  assert.equal(a.chapterName, 'Jade River');
  assert.equal(a.journey, 1);
  assert.equal(a.name, 'Jade River · part 1');
  assert.equal(C.stageInfo('mahjong', 31).name, 'Jade River · part 2');
  assert.equal(C.stageInfo('mahjong', 400).journey, 1);
  assert.equal(C.stageInfo('mahjong', 401).journey, 2);
  assert.equal(C.stageInfo('mahjong', 401).chapterName, 'Bamboo Grove II');
  assert.equal(C.stageInfo('mahjong', 2000).journey, 5);
  assert.equal(C.stageInfo('mahjong', 2000).stages, 200);
  assert.equal(C.stageInfo('mahjong', 2001).endless, true);
});

test('current and cleared levels read the right fields', () => {
  const d = fresh();
  d.level = 36; d.hunt.level = 7; d.games.spin.level = 34;
  assert.equal(C.currentLevel(d, 'mahjong'), 36);
  assert.equal(C.currentLevel(d, 'zen'), 7);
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
  // Zen Hunt keeps no stars
  d.hunt.level = 23;
  const z = C.campaignProgress(d, 'zen');
  assert.equal(z.maxStars, 0);
  assert.equal(z.cleared, 22);
  assert.equal(z.stagesDone, 2);
  // Mahjong uses data.level and data.stars
  d.level = 21; d.stars = { ...fill(1, 20, 1) };
  const m = C.campaignProgress(d, 'mahjong');
  assert.equal(m.cleared, 20);
  assert.equal(m.stagesDone, 2);
  assert.equal(m.maxStars, 6000);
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
  // Zen: complete once the boss is passed, never perfect
  d.hunt.level = 11;
  assert.deepEqual(C.stageStars(d, 'zen', 0), { earned: 0, max: 0, complete: true, perfect: false });
  assert.equal(C.stageStars(d, 'zen', 1).complete, false);
});

test('overall sums the twelve campaigns and never exceeds 4,100', () => {
  const d = fresh();
  assert.deepEqual(C.overall(d), { cleared: 0, total: 4100, stagesDone: 0, stages: 410, frac: 0 });
  d.level = 101; d.stars = fill(1, 100, 2);
  d.games.spin.level = 34; d.games.spin.stars = fill(1, 33, 1);
  d.hunt.level = 5;
  const o = C.overall(d);
  assert.equal(o.cleared, 100 + 33 + 4);
  assert.equal(o.stagesDone, 10 + 3 + 0);
  // everything far into endless
  d.level = 5000; d.stars = fill(1, 5000, 3); d.hunt.level = 999;
  for (const id of C.FOCUS_IDS) { d.games[id].level = 900; d.games[id].stars = fill(1, 900, 3); }
  const e = C.overall(d);
  assert.equal(e.cleared, 4100);
  assert.equal(e.stagesDone, 410);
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
  assert.equal(C.secondsLeft(d, 'spin'), 200 * 69);
  d.games.spin.level = 201;
  assert.equal(C.secondsLeft(d, 'spin'), 0);
  assert.equal(C.formatLeft(C.secondsLeft(d, 'spin')), '');
  assert.equal(C.formatLeft(C.secondsLeft(fresh(), 'mahjong')), 'about 334 h left');
});

test('labels', () => {
  assert.equal(C.levelLabel('spin', 34), 'Level 34 of 200');
  assert.equal(C.levelLabel('spin', 214), 'Endless · Level 214');
  assert.equal(C.levelLabel('mahjong', 36), 'Level 36 of 2,000');
  assert.equal(C.stageLabel('spin', 34), 'Stage 4 of 20: Leaf');
  assert.equal(C.stageLabel('mahjong', 36), 'Chapter 2 of 100: Jade River');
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
  assert.equal(C.justCompletedCampaign(2000, 2001, 'mahjong'), true);
  assert.equal(C.justCompletedCampaign(100, 101, 'zen'), true);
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
  C.overall(d); C.campaignProgress(d, 'spin'); C.stageStars(d, 'spin', 3); C.secondsLeft(d, 'mahjong');
  assert.deepEqual(d, copy);
});
