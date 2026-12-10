// Daily quests and the weekly goal. DESIGN-v3 §6.3, §6.4. Owner: WP4. Pure module. SKELETON STUB.
export const QUEST_POOL = [
  { id: 'workout', text: "Finish today's Focus Workout", target: 1, metric: 'workout' },
  { id: 'stars6', text: 'Earn 6 stars', target: 6, metric: 'stars' },
  { id: 'three1', text: 'Get a 3-star clear', target: 1, metric: 'threeStar' },
  { id: 'clears3', text: 'Clear 3 new levels', target: 3, metric: 'clears' },
  { id: 'games3', text: 'Play 3 different games', target: 3, metric: 'games' },
  { id: 'mahjong1', text: 'Clear a Mahjong board', target: 1, metric: 'mahjong' },
  { id: 'zen1', text: 'Finish a Zen Hunt', target: 1, metric: 'zen' },
];
// → 3 quest ids for the day
export function plan(day) { return []; }
export function freshToday(day) {
  return { day, stars: 0, clears: 0, threeStar: 0, sessions: 0, games: [], mahjong: 0, zen: 0, workout: false, paid: [false, false, false], bonus: false };
}
// mutates counters from a session or workout event
export function track(today, event) {}
// → [{ id, text, value, target, done, paid }]
export function status(today) { return []; }
// → { xp, newlyDone: [ids], allDone } and marks paid
export function claim(today) { return { xp: 0, newlyDone: [], allDone: false }; }
// → '<Monday date>' for the week containing day
export function weekKey(day) { return null; }
// → 7 day keys, Monday..Sunday
export function weekDays(day) { return []; }
// → { done, target, paid }
export function weekProgress(data, day) { return { done: 0, target: 5, paid: false }; }
// test hook: force today's plan
export function __setPlan(ids) {}
