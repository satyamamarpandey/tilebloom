const KEY = 'tilebloom.v1';
const DEFAULTS = {
  // 1.x–3.x keys still read: the old Mahjong level and stars (backfill() and the theme rule, DESIGN-v4 §2.3).
  // Other legacy keys (best, daily, hunt, stats, workout, games.mahjong, v3.today ...) stay in old saves,
  // are ignored and are no longer created.
  level: 1,
  stars: {},
  settings: { sound: true, haptics: true, theme: 'cobalt', textSize: 'm', highContrast: false, adaptive: true },
  saved: null,
  // v2 (DESIGN-v2 §6)
  xp: 0,
  games: {},            // per brain game: { level, stars, best, plays, top }
  streak: { count: 0, best: 0, last: null, freezes: 0, days: {} },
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
    counters: { workouts: 0, threeStar: 0, vineIn2: 0 },
    records: { starsDay: 0, focusBest: 0, dayKey: null, dayStars: 0 },
    week: { key: null, paid: false },   // 4.x weekly goal; unused from 5.0
    goal: { day: null, n: 0 },          // 5.0 daily goal: finished games today
    daily: { day: null, slots: {}, log: {}, full: 0 },
    rcGift: false,                      // the one-time day-2 spare day gift
    campaignsDone: {},    // campaign id -> day
    rate: { asks: [], lastVersion: null },
    remind: { on: false, hour: 19, minute: 0, asked: 0, lapses: 0, lastOpen: null, paused: false, timeSet: false },
    coached: false,       // true after the guided first workout or a skip
    trail: null,          // Mind Trail (3.2): { stage, slots, prev, bonus }; null until meta.migrateTrail
    owned: null,          // 3.3: games unlocked (ids); null until meta.migrateUnlocks
    // 4.0 (DESIGN-v4 §2.3)
    gen: 3,               // 4 after meta.migrateV4; a plain marker, not a schema
    pace: {},             // §5: game id -> { shift, fr, wr, last }
    help: { seen: {}, auto: {} }, // §4: how-to seen per game; fail count at the last auto-open
    feats: {},            // §5.4: game id -> [feature keys already announced]
    word: { day: null, guesses: [], done: false, won: false, n: 0, best: 0 }, // §6.1 word of the day
    // 5.0 (DESIGN-v5 §6.11): play and display preferences; keys null = by device
    // clock ('off' Relaxed | 'on' Timed) is left out: meta.migrateV5 decides it from the save
    // appearance: 'auto' (follows the device) | 'light' | 'dark'
    prefs: { clockAsked: false, timedTip: false, patterns: false, keys: null, run: 0, appearance: 'auto' },
    warm: false,          // §4.5: warm-up round finished or skipped
    // 6.0 (DESIGN-v6 §12). `look` (6 once meta.migrateLook has run) is left out on purpose: a default
    // here would mark an old save as migrated
    days: {},             // 'YYYY-MM-DD' -> { n: games finished, sk: { memory: 2, ... } }, 14 days kept
  },
};
export const GAME_IDS = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'drift', 'ink', 'path', 'forge', 'stones', 'piece', 'odd', 'chain', 'twin', 'nextup'];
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
  if (!['m', 'l', 'xl'].includes(data.settings.textSize)) data.settings.textSize = 'm'; // 5.0: 's' (Small) is gone → Normal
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
