const KEY = 'tilebloom.v1';
const DEFAULTS = {
  level: 1,
  stars: {},            // level -> best stars
  best: {},             // layoutId -> best seconds
  daily: {},            // yyyy-mm-dd -> seconds
  hunt: { level: 1, best: {} },
  stats: { played: 0, won: 0, matches: 0, streak: 0, lastDaily: null },
  settings: { sound: true, haptics: true, freeHighlight: true, cornerIndex: true, theme: 'jade', textSize: 'm', highContrast: false },
  saved: null,          // in-progress mahjong game
  // v2 (DESIGN-v2 §6)
  xp: 0,
  games: {},            // per focus game: { level, stars, best, plays, top }
  streak: { count: 0, best: 0, last: null, freezes: 0, days: {} },
  workout: null,
  focusLog: {},
  seen: {},
  // v3 (DESIGN-v3 §9.1); schema stays 2, merged two levels deep in load()
  v3: {
    rev: 1,
    onboarded: false,
    firstDay: null,       // set to today on the first v3 load (meta.migrate)
    seenVersion: null,
    sessions: 0,          // finished sessions, all modes, pass or fail
    playDays: 0, lastPlayDay: null,
    ach: {},              // id -> day earned
    achSeen: {},          // id -> true once viewed in Trophies
    counters: { workouts: 0, threeStar: 0, questsDone: 0, vineIn2: 0 },
    records: { starsDay: 0, focusBest: 0 },
    today: null,          // quests.freshToday(day)
    week: { key: null, paid: false },
    campaignsDone: {},    // campaign id -> day
    rate: { asks: [], lastVersion: null },
    remind: { on: false, hour: 19, minute: 0, asked: 0 },
    coached: false,       // true after the guided first workout or a skip
    trail: null,          // Mind Trail (3.2): { stage, slots, prev, bonus }; null until meta.migrateTrail
    owned: null,          // 3.3: games unlocked (ids); null until meta.migrateUnlocks
    fails: {},            // 3.3 second wind: game id -> { level, n } fails in a row on that level
  },
};
const GAME_IDS = ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'mahjong'];
const prefersHighContrast = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-contrast: more)').matches); } catch { return false; }
};
const prefersReducedMotion = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
};

let data = null;
export function load() {
  if (data) return data;
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { data = {}; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
  // high contrast follows the system setting until the player chooses (DESIGN-v3 §8.5)
  const firstHighContrast = !data.settings || data.settings.highContrast === undefined;
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(v));
    else if (v && typeof v === 'object' && !Array.isArray(v)) data[k] = { ...JSON.parse(JSON.stringify(v)), ...data[k] };
  }
  // second level for v3: nested objects (counters, records, week, rate, remind, ...) keep new keys
  for (const [k, v] of Object.entries(DEFAULTS.v3)) {
    const cur = data.v3[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)) data.v3[k] = { ...JSON.parse(JSON.stringify(v)), ...cur };
    else if (cur === undefined || (v && typeof v === 'object' && (cur === null || typeof cur !== 'object'))) data.v3[k] = JSON.parse(JSON.stringify(v));
  }
  if (firstHighContrast) data.settings.highContrast = prefersHighContrast();
  if (!['s', 'm', 'l', 'xl'].includes(data.settings.textSize)) data.settings.textSize = 'm';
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
