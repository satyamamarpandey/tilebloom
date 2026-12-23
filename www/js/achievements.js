// Achievements. DESIGN-v3 §6.2; 4.0 (DESIGN-v4 §2.4): Mahjong, Zen and Quests trophies are retired (kept
// when earned, never granted again) and a Words group joins. Pure module (no DOM).
// Entries: { id, name, desc, tier: 1|2|3, group, target, value: (data) => number }
// `value(data)` reads only saved data, so badges are granted retroactively and the module works
// on partial saves (e.g. `{ tutorialDone: true }` before storage defaults are merged).
import { playerLevel, focus, GAME_META, today as todayKey, daysBetween } from './progress.js';
import { CAMPAIGNS, STAGE } from './campaigns.js';

export const FOCUS_IDS = GAME_META.map((g) => g.id); // the ten brain games (3.3)
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const obj = (v) => (v && typeof v === 'object' ? v : {});
const game = (data, id) => obj(obj(data.games)[id]);
const gameStars = (data, id) => obj(game(data, id).stars);

// ---------------------------------------------------------------- derived counts (also used by meta.records)
// Computed from saved data directly (same rules as campaigns.js §4.3) so badges never depend on UI state.
export function nextLevel(data, id) {
  return Math.max(1, num(game(data, id).level) || 1);
}
export const cleared = (data, id) => Math.min(nextLevel(data, id) - 1, CAMPAIGNS[id]);
const starTable = (data, id) => gameStars(data, id);

export function levelsCleared(data) {
  return Object.keys(CAMPAIGNS).reduce((s, id) => s + cleared(data, id), 0);
}
export function totalStars(data) {
  let s = 0;
  for (const id of FOCUS_IDS) for (const v of Object.values(gameStars(data, id))) s += num(v);
  return s;
}
// completed zones inside the campaigns (boss level has a star)
export function stagesDone(data) {
  let s = 0;
  for (const id of Object.keys(CAMPAIGNS)) {
    const stages = CAMPAIGNS[id] / STAGE;
    const t = starTable(data, id);
    for (let k = 1; k <= stages; k++) if (num(t[k * STAGE]) > 0) s++;
  }
  return s;
}
// perfect zones (all ten levels with 3 stars)
export function perfectStages(data) {
  let s = 0;
  for (const id of FOCUS_IDS) {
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
  for (const id of FOCUS_IDS) {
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

// ---------------------------------------------------------------- the badges (36 active in 4.0)
// Note: the §6.2 table lists 39 ids but the spec fixes the total at 37 (acceptance: "37 unique ids").
// `stages-150` (Stage Clear IV) and `mj-1000` (Halfway There) are left out: both sit deep inside
// series that already have a gold end (stages-50, mj-2000).
const A = (group, id, name, target, tier, desc, value) => ({ id, name, desc, tier, group, target, value });
// first of a series bronze, middle silver, last gold
const series = (group, ids, names, targets, desc, value) => ids.map((id, i) =>
  A(group, id, names[i], targets[i], i === 0 ? 1 : i === ids.length - 1 ? 3 : 2, desc(targets[i]), value));
const fmt = (n) => n.toLocaleString('en-US');

export const GROUPS = ['First steps', 'Words', 'Daily', 'Stars', 'Streak', 'Daily goal', 'Stages', 'Bosses', 'Campaigns', 'Level', 'Focus'];
// retired groups (4.0): listed under "Classic" only when earned
export const RETIRED_GROUPS = ['Mahjong', 'Zen', 'Quests'];
const word = (data) => obj(v3(data).word);
// the longest run of goal days in a row (rain-check days do not count as goal days), DESIGN-v5 §3.1
export function goalRun(data) {
  const keys = Object.keys(obj(obj(data.streak).days)).filter((k) => obj(data.streak).days[k] === 1).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) {
    run = prev != null && daysBetween(prev, k) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

export const ACHIEVEMENTS = [
  A('First steps', 'first-clear', 'First Bloom', 1, 1, 'Clear your first level in any game.', levelsCleared),
  A('First steps', 'first-workout', 'Warm-up', 1, 1, 'Finish a stage.', (d) => counter(d, 'workouts')),
  A('First steps', 'first-3star', 'Three for Three', 1, 1, 'Earn 3 stars on a level.', (d) => counter(d, 'threeStar')),
  A('First steps', 'all-six', 'Well Rounded', 6, 1, 'Play six different brain games.', (d) => FOCUS_IDS.filter((id) => num(game(d, id).plays) >= 1).length),
  A('First steps', 'all-ten', 'Full Bouquet', 10, 2, 'Play ten different brain games.', (d) => FOCUS_IDS.filter((id) => num(game(d, id).plays) >= 1).length),
  A('First steps', 'all-15', 'Full House', 15, 3, 'Play all fifteen brain games.', (d) => FOCUS_IDS.filter((id) => num(game(d, id).plays) >= 1).length),
  A('First steps', 'vine-10', 'Word Gardener', 10, 1, 'Solve 10 Letter Lock words.', (d) => cleared(d, 'vine')),
  A('First steps', 'vine-2', 'Green Thumb', 1, 1, 'Solve a Letter Lock word in two guesses or fewer.', (d) => counter(d, 'vineIn2')),
  A('Words', 'dw-1', 'First Word', 1, 1, 'Solve the word of the day.', (d) => num(word(d).n)),
  A('Words', 'dw-7', 'Word Week', 7, 2, 'Solve the word of the day 7 times.', (d) => num(word(d).n)),
  A('Words', 'dw-30', 'Word Month', 30, 3, 'Solve the word of the day 30 times.', (d) => num(word(d).n)),
  A('Words', 'dw-2', 'Two and Through', 1, 1, 'Solve the word of the day in two guesses.', (d) => (num(word(d).best) > 0 && num(word(d).best) <= 2 ? 1 : 0)),
  A('Daily', 'day-1', 'First Bloom', 1, 1, 'Solve all five daily puzzles in one day.', (d) => num(obj(v3(d).daily).full)),
  A('Daily', 'day-7', 'Seven Blooms', 7, 2, 'Solve all five daily puzzles on 7 days.', (d) => num(obj(v3(d).daily).full)),
  A('Daily', 'day-30', 'Garden of Blooms', 30, 3, 'Solve all five daily puzzles on 30 days.', (d) => num(obj(v3(d).daily).full)),
  A('Daily', 'week-7', 'Full Week', 7, 2, 'Reach the day\'s goal seven days in a row.', goalRun),
  ...series('Stars', ['stars-50', 'stars-250', 'stars-1000'], ['Star Gatherer I', 'Star Gatherer II', 'Star Gatherer III'],
    [50, 250, 1000], (t) => `Earn ${fmt(t)} stars across all games.`, totalStars),
  ...series('Streak', ['streak-3', 'streak-7', 'streak-30', 'streak-100'], ['Steady', 'One Week', 'One Month', 'Evergreen'],
    [3, 7, 30, 100], (t) => `Reach a ${t}-day streak.`, (d) => num(obj(d.streak).best)),
  ...series('Daily goal', ['workouts-10', 'workouts-50', 'workouts-200'], ['Regular I', 'Regular II', 'Regular III'],
    [10, 50, 200], (t) => `Reach your daily goal on ${t} days.`, (d) => counter(d, 'workouts')),
  ...series('Stages', ['stage-1', 'stages-10', 'stages-50'], ['Stage Clear I', 'Stage Clear II', 'Stage Clear III'],
    [1, 10, 50], (t) => (t === 1 ? 'Beat a boss level: every tenth level is one.' : `Beat ${t} boss levels across all games.`), stagesDone),
  A('Stages', 'perfect-stage', 'Spotless', 1, 1, 'Earn 3 stars on all ten levels up to a boss.', perfectStages),
  A('Stages', 'perfect-10', 'Immaculate', 10, 1, 'Do that 10 times: 3 stars on every level.', perfectStages),
  ...series('Bosses', ['boss-10', 'boss-50'], ['Boss Tamer I', 'Boss Tamer II'],
    [10, 50], (t) => `Beat ${t} boss levels.`, bossesCleared),
  A('Campaigns', 'campaign-1', 'Full Bloom', 1, 1, 'Finish a 200-level brain game campaign.', focusCampaignsDone),
  A('Campaigns', 'campaign-6', 'Master Gardener', 6, 3, 'Finish six 200-level brain game campaigns.', focusCampaignsDone),
  ...series('Mahjong', ['mj-20', 'mj-100', 'mj-400', 'mj-2000'], ['First Chapter', 'Tile Hand', 'Journey I', 'Grand Master of Tiles'],
    [20, 100, 400, 2000], (t) => `Cleared ${fmt(t)} Mahjong levels.`, () => 0),
  ...series('Zen', ['zen-10', 'zen-100'], ['Still Water', 'Deep Calm'],
    [10, 100], (t) => `Finished ${t} Zen Hunts.`, () => 0),
  ...series('Level', ['plv-10', 'plv-25', 'plv-40'], ['Rank 10', 'Rank 25', 'Rank 40'],
    [10, 25, 40], (t) => `Reach rank ${t}.`, (d) => playerLevel(num(d.xp)).level),
  ...series('Focus', ['focus-250', 'focus-500', 'focus-750'], ['Focused I', 'Focused II', 'Focused III'],
    [250, 500, 750], (t) => `Reach an overall score of ${t}.`, focusScore),
  ...series('Quests', ['quests-10', 'quests-100'], ['Helpful Habit I', 'Helpful Habit II'],
    [10, 100], (t) => `Completed ${t} daily quests.`, () => 0),
];
for (const a of ACHIEVEMENTS) if (RETIRED_GROUPS.includes(a.group)) a.retired = true;
export const ACTIVE = ACHIEVEMENTS.filter((a) => !a.retired);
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
// → ids that are done and not yet in data.v3.ach (a retired trophy is never granted)
export function evaluate(data) {
  const have = obj(v3(data || {}).ach);
  return ACTIVE.filter((a) => !have[a.id] && progressOf(data, a.id).done).map((a) => a.id);
}
// → trophies to show: every active one, then the retired ones already earned
export function shown(data) {
  const have = obj(v3(data || {}).ach);
  return [...ACTIVE, ...ACHIEVEMENTS.filter((a) => a.retired && have[a.id])];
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
