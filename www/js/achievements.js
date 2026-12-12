// Achievements (40 badges since 3.3). DESIGN-v3 §6.2. Owner: WP4. Pure module (no DOM).
// Entries: { id, name, desc, tier: 1|2|3, group, target, value: (data) => number }
// `value(data)` reads only saved data, so badges are granted retroactively and the module works
// on partial saves (e.g. `{ tutorialDone: true }` before storage defaults are merged).
import { playerLevel, focus, GAME_META, today as todayKey } from './progress.js';
import { CAMPAIGNS, STAGE } from './campaigns.js';

export const FOCUS_IDS = GAME_META.map((g) => g.id); // the ten brain games (3.3)
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const obj = (v) => (v && typeof v === 'object' ? v : {});
const game = (data, id) => obj(obj(data.games)[id]);
const gameStars = (data, id) => obj(game(data, id).stars);

// ---------------------------------------------------------------- derived counts (also used by meta.records)
// Computed from saved data directly (same rules as campaigns.js §4.3) so badges never depend on UI state.
export function nextLevel(data, id) {
  if (id === 'mahjong') return Math.max(1, num(data.level) || 1);
  if (id === 'zen') return Math.max(1, num(obj(data.hunt).level) || 1);
  return Math.max(1, num(game(data, id).level) || 1);
}
export const cleared = (data, id) => Math.min(nextLevel(data, id) - 1, CAMPAIGNS[id]);
// level -> stars per campaign; Zen Hunt stores none
const starTable = (data, id) => (id === 'mahjong' ? obj(data.stars) : id === 'zen' ? {} : gameStars(data, id));

export function levelsCleared(data) {
  return Object.keys(CAMPAIGNS).reduce((s, id) => s + cleared(data, id), 0);
}
export function totalStars(data) {
  let s = 0;
  for (const id of FOCUS_IDS) for (const v of Object.values(gameStars(data, id))) s += num(v);
  for (const v of Object.values(obj(data.stars))) s += num(v);
  return s;
}
// completed stages inside the campaigns (boss level has a star; Zen Hunt: boss level passed)
export function stagesDone(data) {
  let s = 0;
  for (const id of Object.keys(CAMPAIGNS)) {
    const stages = CAMPAIGNS[id] / STAGE;
    if (id === 'zen') { s += Math.min(stages, Math.floor((nextLevel(data, id) - 1) / STAGE)); continue; }
    const t = starTable(data, id);
    for (let k = 1; k <= stages; k++) if (num(t[k * STAGE]) > 0) s++;
  }
  return s;
}
// perfect stages (all ten levels with 3 stars), focus games + Mahjong
export function perfectStages(data) {
  let s = 0;
  for (const id of [...FOCUS_IDS, 'mahjong']) {
    const t = starTable(data, id);
    for (const b of Object.keys(t).map(Number).filter((n) => n > 0 && n % STAGE === 0)) {
      let ok = true;
      for (let n = b - STAGE + 1; n <= b && ok; n++) if (num(t[n]) < 3) ok = false;
      if (ok) s++;
    }
  }
  return s;
}
export function bossesCleared(data) {
  let s = 0;
  for (const id of [...FOCUS_IDS, 'mahjong']) {
    for (const [n, v] of Object.entries(starTable(data, id))) if (+n > 0 && +n % STAGE === 0 && num(v) > 0) s++;
  }
  return s;
}
export function focusCampaignsDone(data) {
  return FOCUS_IDS.filter((id) => nextLevel(data, id) > CAMPAIGNS[id]).length;
}
const v3 = (data) => obj(data.v3);
const counter = (data, k) => num(obj(v3(data).counters)[k]);
export function focusScore(data) {
  let f = 0;
  try { f = focus({ ...data, games: obj(data.games) }); } catch { f = 0; }
  return Math.max(num(f), num(obj(v3(data).records).focusBest));
}

// ---------------------------------------------------------------- the badges (37 in 3.0; 40 since 3.3)
// Note: the §6.2 table lists 39 ids but the spec fixes the total at 37 (acceptance: "37 unique ids").
// `stages-150` (Stage Clear IV) and `mj-1000` (Halfway There) are left out: both sit deep inside
// series that already have a gold end (stages-50, mj-2000).
const A = (group, id, name, target, tier, desc, value) => ({ id, name, desc, tier, group, target, value });
// first of a series bronze, middle silver, last gold
const series = (group, ids, names, targets, desc, value) => ids.map((id, i) =>
  A(group, id, names[i], targets[i], i === 0 ? 1 : i === ids.length - 1 ? 3 : 2, desc(targets[i]), value));
const fmt = (n) => n.toLocaleString('en-US');

export const GROUPS = ['First steps', 'Stars', 'Streak', 'Daily goal', 'Stages', 'Bosses', 'Campaigns', 'Mahjong', 'Zen', 'Level', 'Focus', 'Quests'];

export const ACHIEVEMENTS = [
  A('First steps', 'first-clear', 'First Bloom', 1, 1, 'Clear your first level in any game.', levelsCleared),
  A('First steps', 'first-workout', 'Warm-up', 1, 1, 'Finish a Mind Trail stage.', (d) => counter(d, 'workouts')),
  A('First steps', 'first-3star', 'Three for Three', 1, 1, 'Earn 3 stars on a level.', (d) => counter(d, 'threeStar')),
  A('First steps', 'all-six', 'Well Rounded', 6, 1, 'Play six different brain games.', (d) => FOCUS_IDS.filter((id) => num(game(d, id).plays) >= 1).length),
  A('First steps', 'all-ten', 'Full Bouquet', 10, 2, 'Play all ten brain games.', (d) => FOCUS_IDS.filter((id) => num(game(d, id).plays) >= 1).length),
  A('First steps', 'vine-10', 'Word Gardener', 10, 1, 'Solve 10 Word Vine words.', (d) => cleared(d, 'vine')),
  A('First steps', 'vine-2', 'Green Thumb', 1, 1, 'Solve a Word Vine word in two guesses or fewer.', (d) => counter(d, 'vineIn2')),
  ...series('Stars', ['stars-50', 'stars-250', 'stars-1000'], ['Star Gatherer I', 'Star Gatherer II', 'Star Gatherer III'],
    [50, 250, 1000], (t) => `Earn ${fmt(t)} stars across all games.`, totalStars),
  ...series('Streak', ['streak-3', 'streak-7', 'streak-30', 'streak-100'], ['Steady', 'One Week', 'One Month', 'Evergreen'],
    [3, 7, 30, 100], (t) => `Reach a ${t}-day streak.`, (d) => num(obj(d.streak).best)),
  ...series('Daily goal', ['workouts-10', 'workouts-50', 'workouts-200'], ['Regular I', 'Regular II', 'Regular III'],
    [10, 50, 200], (t) => `Reach your daily goal on ${t} days.`, (d) => counter(d, 'workouts')),
  ...series('Stages', ['stage-1', 'stages-10', 'stages-50'], ['Stage Clear I', 'Stage Clear II', 'Stage Clear III'],
    [1, 10, 50], (t) => (t === 1 ? 'Complete a stage by beating its boss level.' : `Complete ${t} stages across all campaigns.`), stagesDone),
  A('Stages', 'perfect-stage', 'Spotless', 1, 1, 'Earn 3 stars on all ten levels of a stage.', perfectStages),
  A('Stages', 'perfect-10', 'Immaculate', 10, 1, 'Make 10 stages perfect: 3 stars on every level.', perfectStages),
  ...series('Bosses', ['boss-10', 'boss-50'], ['Boss Tamer I', 'Boss Tamer II'],
    [10, 50], (t) => `Beat ${t} boss levels.`, bossesCleared),
  A('Campaigns', 'campaign-1', 'Full Bloom', 1, 1, 'Finish a 200-level brain game campaign.', focusCampaignsDone),
  A('Campaigns', 'campaign-6', 'Master Gardener', 6, 3, 'Finish six 200-level brain game campaigns.', focusCampaignsDone),
  ...series('Mahjong', ['mj-20', 'mj-100', 'mj-400', 'mj-2000'], ['First Chapter', 'Tile Hand', 'Journey I', 'Grand Master of Tiles'],
    [20, 100, 400, 2000], (t) => `Clear ${fmt(t)} Mahjong levels.`, (d) => nextLevel(d, 'mahjong') - 1),
  ...series('Zen', ['zen-10', 'zen-100'], ['Still Water', 'Deep Calm'],
    [10, 100], (t) => `Finish ${t} Zen Hunts.`, (d) => nextLevel(d, 'zen') - 1),
  ...series('Level', ['plv-10', 'plv-25', 'plv-40'], ['Bud', 'Garden', 'Grove'],
    [10, 25, 40], (t) => `Reach player level ${t}.`, (d) => playerLevel(num(d.xp)).level),
  ...series('Focus', ['focus-250', 'focus-500', 'focus-750'], ['Focused I', 'Focused II', 'Focused III'],
    [250, 500, 750], (t) => `Reach a Focus Score of ${t}.`, focusScore),
  ...series('Quests', ['quests-10', 'quests-100'], ['Helpful Habit I', 'Helpful Habit II'],
    [10, 100], (t) => `Complete ${t} daily quests.`, (d) => counter(d, 'questsDone')),
];
// singles (ids listed with a target in §6.2) are bronze, except these golds
for (const a of ACHIEVEMENTS) if (['campaign-6', 'mj-2000', 'streak-100'].includes(a.id)) a.tier = 3;

const BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
export const byId = (id) => BY_ID[id];

// → { value, target, done } (value capped at target; an earned badge stays done)
export function progressOf(data, id) {
  const a = BY_ID[id];
  if (!a) return { value: 0, target: 0, done: false };
  data = data || {};
  let value = 0;
  try { value = num(a.value(data)); } catch { value = 0; }
  const earned = !!obj(v3(data).ach)[id];
  return { value: Math.max(0, Math.min(value, a.target)), target: a.target, done: earned || value >= a.target };
}
// → ids that are done and not yet in data.v3.ach
export function evaluate(data) {
  const have = obj(v3(data || {}).ach);
  return ACHIEVEMENTS.filter((a) => !have[a.id] && progressOf(data, a.id).done).map((a) => a.id);
}
// → newly granted ids (writes data.v3.ach[id] = day)
export function grant(data, day = todayKey()) {
  const ids = evaluate(data);
  if (!ids.length) return [];
  data.v3 = data.v3 || {};
  data.v3.ach = data.v3.ach || {};
  for (const id of ids) data.v3.ach[id] = day;
  return ids;
}
