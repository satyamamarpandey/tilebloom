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
};

let data = null;
export function load() {
  if (data) return data;
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { data = {}; }
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(v));
    else if (v && typeof v === 'object' && !Array.isArray(v)) data[k] = { ...JSON.parse(JSON.stringify(v)), ...data[k] };
  }
  return data;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or disabled */ }
}
export function reset() { data = null; localStorage.removeItem(KEY); return load(); }
