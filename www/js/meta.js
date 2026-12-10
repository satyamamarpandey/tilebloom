// Meta progress: migration, event subscriber (sessions, quests, weekly goal, stages, badges), records.
// DESIGN-v3 §6, §9.2, §9.3. Owner: WP4. SKELETON STUB: no-ops.
let env = null;

// First v3 launch (§9.2). Called once from app.js after progress.backfill. Returns true when it changed data.
export function migrate(data) { return false; }
// Subscribes to `session` and `workout` (events.js). env: { data, save, toast, sfx, events, ... }
export function init(e) { env = e; }
// → { quests: [...], badges: [...], stage: {...} | null, campaign: id | null } for the last session
export function lastOutcome() { return { quests: [], badges: [], stage: null, campaign: null }; }
// → records for the Progress screen (§3.8)
export function records(data) { return { bestStreak: 0, focusBest: 0, starsDay: 0, bestScores: {}, fastestMahjong: null }; }
export const _env = () => env;
