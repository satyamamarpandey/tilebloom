// Finite campaigns: lengths, stages, progress and time estimates. DESIGN-v3 §4, §5.
// Owner: WP3. Pure module: no DOM, no storage. Every function takes the save (`data`) as an argument
// and never mutates it.

export const CAMPAIGNS = { spin: 200, glow: 200, vine: 200, sum: 200, sudoku: 200, drift: 200, ink: 200, path: 200, forge: 200, stones: 200, piece: 200, odd: 200, chain: 200, twin: 200, nextup: 200 };
export const STAGE = 10;
export const STAGE_NAMES = ['Seed', 'Sprout', 'Shoot', 'Leaf', 'Stem', 'Bud', 'Bloom', 'Petal', 'Dew', 'Meadow',
  'Grove', 'Orchard', 'Canopy', 'Brook', 'Ridge', 'Summit', 'Aurora', 'Comet', 'Zenith', "Master's Garden"];
// Average seconds per level including retries and screens (section 5.2; re-measured for 4.0.0 with
// tools/time-estimate.mjs; 5.0 adds the five new games, measured the same way; 5.1 re-measured for the
// harder levels and tighter clocks).
export const AVG_SECONDS = { spin: 72, glow: 111, vine: 123, sum: 112, sudoku: 199, drift: 83, ink: 56, path: 107, forge: 102, stones: 89, piece: 119, odd: 60, chain: 161, twin: 63, nextup: 89 };

// Display order and player-facing names (4.0: brain games only; Mahjong and Zen Hunt were retired).
export const CAMPAIGN_IDS = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'drift', 'ink', 'path', 'forge', 'stones', 'piece', 'odd', 'chain', 'twin', 'nextup'];
export const FOCUS_IDS = CAMPAIGN_IDS;
export const NAMES = {
  spin: 'Spin Hunt', glow: 'Glow Grid', sum: 'Math Rush', ink: 'Ink Clash', odd: 'Odd Bloom', nextup: 'Next Up',
  vine: 'Letter Lock', drift: 'Letter Drift', stones: 'Stepping Stones', twin: 'Twin Turn', sudoku: 'Mini Sudoku', path: 'One Path', piece: 'Missing Piece', chain: 'Number Chain', forge: 'Number Forge',
};

const fmt = (n) => Number(n).toLocaleString('en-US');
const total = (id) => CAMPAIGNS[id] || 0;

// → { levels: 2000, stages: 200, focusLevels: 2000, focusStages: 200 }
export function totals() {
  const levels = CAMPAIGN_IDS.reduce((a, id) => a + total(id), 0);
  const focusLevels = FOCUS_IDS.reduce((a, id) => a + total(id), 0);
  return { levels, stages: levels / STAGE, focusLevels, focusStages: focusLevels / STAGE };
}

// → 0-based stage index (level 1..10 → 0)
export function stageOf(level) { return Math.max(0, Math.floor((Math.max(1, level | 0) - 1) / STAGE)); }

// → { stage, name, first, last, inStage (1..10), stages, endless }
export function stageInfo(id, level) {
  level = Math.max(1, level | 0);
  const stage = stageOf(level);
  const first = stage * STAGE + 1;
  const stages = total(id) / STAGE;
  const endless = level > total(id);
  const info = { stage, name: '', first, last: first + STAGE - 1, inStage: level - first + 1, stages, endless };
  info.name = endless ? 'Endless' : STAGE_NAMES[stage] || 'Endless';
  return info;
}

// → next level to clear (data.games[id].level)
export function currentLevel(data, id) {
  const n = data && data.games && data.games[id] && data.games[id].level;
  return Math.max(1, Number(n) || 1);
}

// Stored stars per level for a campaign.
export function starsOf(data, id) {
  if (!data) return {};
  return (data.games && data.games[id] && data.games[id].stars) || {};
}
export const hasStars = (id) => id in CAMPAIGNS;

// → min(currentLevel − 1, CAMPAIGNS[id])
export function clearedLevels(data, id) { return Math.min(currentLevel(data, id) - 1, total(id)); }

function stageOfData(stars, cur, id, stage) {
  const first = stage * STAGE + 1, last = first + STAGE - 1;
  let earned = 0, perfect = hasStars(id);
  for (let n = first; n <= last; n++) {
    const s = stars[n] || 0;
    earned += s;
    if (s < 3) perfect = false;
  }
  // complete when the boss has a star
  const complete = hasStars(id) ? (stars[last] || 0) > 0 : cur > last;
  return { earned, max: hasStars(id) ? STAGE * 3 : 0, complete, perfect };
}

// → { earned, max: 30, complete, perfect }
export function stageStars(data, id, stage) {
  return stageOfData(starsOf(data, id), currentLevel(data, id), id, stage);
}

// → { cleared, total, frac, stagesDone, stages, complete, stars, maxStars }
export function campaignProgress(data, id) {
  const t = total(id), cur = currentLevel(data, id), stars = starsOf(data, id);
  const cleared = Math.min(cur - 1, t);
  const stages = t / STAGE;
  let stagesDone = 0, earned = 0;
  for (let k = 0; k < stages; k++) {
    const s = stageOfData(stars, cur, id, k);
    if (s.complete) stagesDone++;
    earned += s.earned;
  }
  return {
    cleared, total: t, frac: t ? cleared / t : 0, stagesDone, stages, complete: cur > t,
    stars: earned, maxStars: hasStars(id) ? t * 3 : 0,
  };
}

// → { cleared, total: 2000, stagesDone, stages: 200, frac }   (endless levels never count)
export function overall(data) {
  let cleared = 0, stagesDone = 0;
  for (const id of CAMPAIGN_IDS) {
    const p = campaignProgress(data, id);
    cleared += p.cleared;
    stagesDone += p.stagesDone;
  }
  const t = totals();
  return { cleared, total: t.levels, stagesDone, stages: t.stages, frac: cleared / t.levels };
}

// → (total − cleared) × AVG_SECONDS[id]
export function secondsLeft(data, id) { return (total(id) - clearedLevels(data, id)) * (AVG_SECONDS[id] || 0); }

// Whole-app play time for the campaigns, in seconds.
export function totalSeconds() { return CAMPAIGN_IDS.reduce((a, id) => a + total(id) * AVG_SECONDS[id], 0); }

// Rounds to the nearest half hour above 2 h, to 10 minutes below.
// → "about 3 h left" | "about 3.5 h left" | "about 1 h 20 min left" | "about 40 min left" | ""
export function formatLeft(seconds) {
  if (!(seconds > 0)) return '';
  if (seconds > 7200) {
    const h = Math.round(seconds / 1800) / 2;
    return `about ${h % 1 ? h.toFixed(1) : fmt(h)} h left`;
  }
  const min = Math.max(10, Math.round(seconds / 600) * 10);
  if (min < 60) return `about ${min} min left`;
  const h = Math.floor(min / 60), m = min % 60;
  return `about ${h} h${m ? ` ${m} min` : ''} left`;
}

// Player-facing level label: "Level 34 of 200" inside the campaign, "Endless · Level 214" after.
export function levelLabel(id, level) {
  return level > total(id) ? `Endless · Level ${fmt(level)}` : `Level ${fmt(level)} of ${fmt(total(id))}`;
}

// Short zone line: "Zone 4 of 20: Leaf" (the 10-level groups were called stages before 4.0); "" when endless.
export function stageLabel(id, level) {
  const s = stageInfo(id, level);
  if (s.endless) return '';
  return `Levels ${s.stage * 10 + 1} to ${s.stage * 10 + 10}: ${s.name}`;
}

// Accepts a level number or a save object.
const levelFrom = (x, id) => (typeof x === 'number' ? Math.max(1, x) : currentLevel(x, id));
function isComplete(x, id, stage) {
  if (typeof x === 'number') return x > stage * STAGE + STAGE;
  return stageStars(x, id, stage).complete;
}

// Used by meta.js after a session. `before` / `after` are either the next-level numbers before and
// after the session, or two save snapshots. → { stage, name, first, last, endless, campaign } | null
// for the highest stage that `after` completed and `before` had not. `campaign` is true when the same
// session also finished the campaign.
export function justCompletedStage(before, after, id) {
  const a = levelFrom(before, id), b = levelFrom(after, id);
  const lo = Math.max(0, stageOf(Math.min(a, b)) - 1), hi = stageOf(Math.max(a, b));
  for (let k = hi; k >= lo; k--) {
    if (isComplete(after, id, k) && !isComplete(before, id, k)) {
      const s = stageInfo(id, k * STAGE + 1);
      return { stage: k, name: s.name, first: s.first, last: s.last, endless: s.endless, campaign: justCompletedCampaign(before, after, id) };
    }
  }
  return null;
}

// → true when `after` is past the campaign end and `before` was not (same argument forms as above).
export function justCompletedCampaign(before, after, id) {
  const t = total(id);
  return levelFrom(before, id) <= t && levelFrom(after, id) > t;
}
