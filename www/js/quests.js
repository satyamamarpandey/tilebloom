// Daily quests and the weekly goal. DESIGN-v3 §6.3, §6.4. Owner: WP4. Pure module (no DOM).
import { mulberry32, hashString, shuffle } from './rng.js';
import { addDays } from './progress.js';

export const TUNING = { questXp: 25, bonusXp: 50, weekTarget: 5, weekXp: 150 };

export const QUEST_POOL = [
  { id: 'workout', text: "Finish today's Focus Workout", target: 1, metric: 'workout' },
  { id: 'stars6', text: 'Earn 6 stars', target: 6, metric: 'stars' },
  { id: 'three1', text: 'Get a 3-star clear', target: 1, metric: 'threeStar' },
  { id: 'clears3', text: 'Clear 3 new levels', target: 3, metric: 'clears' },
  { id: 'games3', text: 'Play 3 different games', target: 3, metric: 'games' },
  { id: 'mahjong1', text: 'Clear a Mahjong board', target: 1, metric: 'mahjong' },
  { id: 'zen1', text: 'Finish a Zen Hunt', target: 1, metric: 'zen' },
];
const POOL = Object.fromEntries(QUEST_POOL.map((q) => [q.id, q]));
export const questById = (id) => POOL[id];

let forced = null; // test hook (__setPlan)

// → 3 quest ids for the day: 'workout' first, then 2 from the rest (seeded shuffle)
export function plan(day) {
  if (forced) return forced.slice();
  const rest = shuffle(QUEST_POOL.filter((q) => q.id !== 'workout').map((q) => q.id), mulberry32(hashString('quests-' + day)));
  return ['workout', rest[0], rest[1]];
}
export function freshToday(day) {
  return { day, stars: 0, clears: 0, threeStar: 0, sessions: 0, games: [], mahjong: 0, zen: 0, workout: false, paid: [false, false, false], bonus: false };
}

// Mutates counters from a `session` or `workout` event payload (§9.3). A session payload has `game`;
// a workout payload has `streak`. `{ kind: 'session' | 'workout' }` may be given explicitly.
export function track(today, event) {
  if (!today || !event) return today;
  const kind = event.kind || (event.game != null ? 'session' : 'workout');
  if (kind === 'workout') { today.workout = true; return today; }
  today.sessions = (today.sessions || 0) + 1;
  today.games = today.games || [];
  if (event.game && !today.games.includes(event.game)) today.games.push(event.game);
  if (!event.passed) return today;
  const stars = +event.stars || 0;
  today.stars += stars;
  if (stars === 3) today.threeStar += 1;
  // first clears of focus levels and Mahjong levels (not daily or free boards, not Zen)
  if (event.firstClear && event.game !== 'zen' && (event.game !== 'mahjong' || (event.mode || 'level') === 'level')) today.clears += 1;
  if (event.game === 'mahjong') today.mahjong += 1; // level, daily and free-board wins
  if (event.game === 'zen') today.zen += 1;
  return today;
}

function valueOf(today, metric) {
  if (metric === 'workout') return today.workout ? 1 : 0;
  if (metric === 'games') return (today.games || []).length;
  return +today[metric] || 0;
}
// → [{ id, text, value, target, done, paid }] for plan(today.day)
export function status(today) {
  if (!today) return [];
  return plan(today.day).map((id, i) => {
    const q = POOL[id];
    const value = Math.min(valueOf(today, q.metric), q.target);
    return { id, text: q.text, value, target: q.target, done: value >= q.target, paid: !!(today.paid && today.paid[i]) };
  });
}
// Pays every completed, unpaid quest (25 XP) and the all-three bonus (50 XP) once.
// → { xp, newlyDone: [ids], allDone, bonus } and marks paid
export function claim(today) {
  const out = { xp: 0, newlyDone: [], allDone: false, bonus: false };
  if (!today) return out;
  today.paid = today.paid || [false, false, false];
  const st = status(today);
  st.forEach((q, i) => {
    if (q.done && !today.paid[i]) { today.paid[i] = true; out.xp += TUNING.questXp; out.newlyDone.push(q.id); }
  });
  out.allDone = st.length > 0 && st.every((q) => q.done);
  if (out.allDone && !today.bonus) { today.bonus = true; out.xp += TUNING.bonusXp; out.bonus = true; }
  return out;
}
// day change check: returns today's record, replacing a stale one (unfinished quests simply disappear)
export function ensureToday(v3, day) {
  if (!v3.today || v3.today.day !== day) v3.today = freshToday(day);
  return v3.today;
}

// ---------------------------------------------------------------- weekly goal (§6.4)
const weekday = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
// → '<Monday date>' for the week containing day
export function weekKey(day) {
  if (!day) return null;
  return addDays(day, -((weekday(day) + 6) % 7));
}
// → 7 day keys, Monday..Sunday
export function weekDays(day) {
  const mon = weekKey(day);
  return mon ? Array.from({ length: 7 }, (_, i) => addDays(mon, i)) : [];
}
// → { done, target, paid }
export function weekProgress(data, day) {
  const days = ((data && data.streak) || {}).days || {};
  const done = weekDays(day).filter((d) => days[d] === 1).length;
  const w = (data && data.v3 && data.v3.week) || {};
  return { done, target: TUNING.weekTarget, paid: w.key === weekKey(day) && !!w.paid };
}
// → 7 entries { day, state: 'done' | 'rain' | 'today' | 'future' | 'past', today } for the week dots
export function weekDots(data, day) {
  const days = ((data && data.streak) || {}).days || {};
  return weekDays(day).map((d) => {
    const v = days[d];
    const state = v === 1 ? 'done' : v === 2 ? 'rain' : d === day ? 'today' : d > day ? 'future' : 'past';
    return { day: d, state, today: d === day };
  });
}

// test hook: force today's plan (null restores the seeded plan)
export function __setPlan(ids) {
  forced = Array.isArray(ids) && ids.length ? ids.filter((id) => POOL[id]).slice(0, 3) : null;
}
