// Finite campaigns: lengths, stages, progress and time estimates. DESIGN-v3 §4, §5.
// Owner: WP3. Pure module (no DOM). SKELETON STUB: constants are final, functions return empty values.
export const CAMPAIGNS = { mahjong: 2000, spin: 200, glow: 200, sum: 200, ink: 200, odd: 200, nextup: 200, zen: 100 };
export const STAGE = 10;
export const STAGE_NAMES = ['Seed', 'Sprout', 'Shoot', 'Leaf', 'Stem', 'Bud', 'Bloom', 'Petal', 'Dew', 'Meadow',
  'Grove', 'Orchard', 'Canopy', 'Brook', 'Ridge', 'Summit', 'Aurora', 'Comet', 'Zenith', "Master's Garden"];
export const AVG_SECONDS = { mahjong: 583, spin: 65, glow: 86, sum: 85, ink: 51, odd: 59, nextup: 88, zen: 450 };

// → { levels: 3300, stages: 330, focusLevels: 1200, focusStages: 120 }
export function totals() { return { levels: 0, stages: 0, focusLevels: 0, focusStages: 0 }; }
// → 0-based stage index (level 1..10 → 0)
export function stageOf(level) { return 0; }
// → { stage, name, first, last, inStage, stages, endless } (+ { chapter, chapterName, journey } for mahjong)
export function stageInfo(id, level) { return { stage: 0, name: '', first: 1, last: STAGE, inStage: 1, stages: 0, endless: false }; }
// → next level to clear
export function currentLevel(data, id) { return 1; }
// → min(currentLevel − 1, CAMPAIGNS[id])
export function clearedLevels(data, id) { return 0; }
// → { cleared, total, frac, stagesDone, stages, complete, stars, maxStars }
export function campaignProgress(data, id) { return { cleared: 0, total: 0, frac: 0, stagesDone: 0, stages: 0, complete: false, stars: 0, maxStars: 0 }; }
// → { earned, max: 30, complete, perfect }
export function stageStars(data, id, stage) { return { earned: 0, max: 30, complete: false, perfect: false }; }
// → { cleared, total: 3300, stagesDone, stages: 330, frac }
export function overall(data) { return { cleared: 0, total: 0, stagesDone: 0, stages: 0, frac: 0 }; }
// → (total − cleared) × AVG_SECONDS[id]
export function secondsLeft(data, id) { return 0; }
// → "about 3 h left" | "about 40 min left" | ""
export function formatLeft(seconds) { return ''; }
// → { stage, name } | null when `after` completed a stage that `before` had not (used by meta.js)
export function justCompletedStage(before, after, id) { return null; }
