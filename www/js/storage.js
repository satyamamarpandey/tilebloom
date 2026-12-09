const KEY = 'tilebloom.v1';
const DEFAULTS = {
  level: 1,
  stars: {},            // level -> best stars
  best: {},             // layoutId -> best seconds
  daily: {},            // yyyy-mm-dd -> seconds
  hunt: { level: 1, best: {} },
  stats: { played: 0, won: 0, matches: 0, streak: 0, lastDaily: null },
  settings: { sound: true, haptics: true, freeHighlight: true, cornerIndex: true, theme: 'jade' },
  saved: null,          // in-progress mahjong game
  // v2 (DESIGN-v2 §6)
  xp: 0,
  games: {},            // per focus game: { level, stars, best, plays, top }
  streak: { count: 0, best: 0, last: null, freezes: 0, days: {} },
  workout: null,
  focusLog: {},
  seen: {},
};
const GAME_IDS = ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup', 'mahjong'];
const prefersReducedMotion = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
};

let data = null;
export function load() {
  if (data) return data;
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { data = {}; }
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(v));
    else if (v && typeof v === 'object' && !Array.isArray(v)) data[k] = { ...JSON.parse(JSON.stringify(v)), ...data[k] };
  }
  for (const id of GAME_IDS) data.games[id] = { level: 1, stars: {}, best: {}, plays: 0, top: [], ...(data.games[id] || {}) };
  if (data.schema !== 2) {
    data.schema = 2;
    data.needsBackfill = true; // progress.backfill() credits XP for earlier play
    if (data.settings.reduceMotion === undefined) data.settings.reduceMotion = prefersReducedMotion();
  }
  return data;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or disabled */ }
}
export function reset() { data = null; localStorage.removeItem(KEY); return load(); }
