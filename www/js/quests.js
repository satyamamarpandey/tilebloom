// The weekly goal (DESIGN-v3 §6.4). 4.0 (DESIGN-v4 §2.1): daily quests were removed; only the week
// helpers stay. Pure module (no DOM).
import { addDays } from './progress.js';

export const TUNING = { weekTarget: 5, weekXp: 150 };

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
