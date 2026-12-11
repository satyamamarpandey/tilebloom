// Level plan.
//
// Difficulty rises with every level (3.1.0; it used to follow a sawtooth with breathers, and level 1
// was already a 68-tile board). Level 1 is the small 32-tile Sprout; boards grow, tile designs
// multiply and deals get trappier as d rises. Every 10th level is a boss: a little harder than its
// neighbours. Each level's deal is chosen from several candidates by measuring how often random play
// wins it, so a level labelled hard really is hard, not just bigger.

import { LAYOUTS, proceduralLayout } from './layouts.js';
import { dealSolvable, pickGroups, rateDeal } from './engine.js';
import { mulberry32, hashString } from './rng.js';

export const LEVELS_PER_CHAPTER = 20;
export const TOTAL_LEVELS = 2000; // after this the game continues endlessly

export const CHAPTERS = [
  'Bamboo Grove', 'Jade River', 'Lantern Street', 'Plum Garden', 'Misty Peaks', 'Koi Pond', 'Silk Road',
  'Temple Steps', 'Moon Gate', 'Cherry Hill', 'Dragon Bay', 'Tea Terraces', 'Paper Cranes', 'Golden Pagoda',
  'Lotus Lake', 'Thunder Ridge', 'Snow Pavilion', 'Phoenix Court', 'Starlit Harbor', 'Emperor’s Palace',
];
export function chapterName(c) {
  const base = CHAPTERS[c % CHAPTERS.length];
  const round = Math.floor(c / CHAPTERS.length);
  return round ? `${base} ${['', 'II', 'III', 'IV', 'V'][round] || round + 1}` : base;
}

// 0 at level 1, 0.26 at 50, 0.44 at 100, 0.64 at 200, 0.80 at 500, → 0.82. Strictly increasing.
export const trend = (n) => 0.82 * (1 - Math.exp(-(n - 1) / 130));
export const BOSS_BUMP = 0.05;
export function difficulty(n) {
  return Math.min(1, trend(n) + (n % 10 === 0 ? BOSS_BUMP : 0));
}

export function levelInfo(n) {
  const d = difficulty(n);
  const chapter = Math.floor((n - 1) / LEVELS_PER_CHAPTER);
  const boss = n % 10 === 0;
  const tag = boss ? 'Boss' : d >= 0.75 ? 'Hard' : '';
  return { n, d, chapter, chapterName: chapterName(chapter), inChapter: ((n - 1) % LEVELS_PER_CHAPTER) + 1, boss, tag };
}

// The numbers a level is built from (cheap, no dealing).
export function levelParams(n) {
  const d = difficulty(n);
  return {
    d,
    target: Math.round(32 + d * 118), // board size aimed for: 32 tiles at level 1, ~129 late
    distinct: Math.round(10 + d * 26), // tile designs in play
    wantWinRate: Math.max(0.05, 0.95 - d * 1.05), // how often random play should still win the deal
    candidates: 4 + Math.round(d * 6),
  };
}

// Tile count for level n: an even number that never drops from one regular level to the next.
export const levelTiles = (n) => 2 * Math.round(levelParams(n).target / 2);

// A named board of (nearly) the planned size when there is one, otherwise a one-of-a-kind generated
// board of exactly that size; every third level from 6 on prefers a generated board for variety.
// Named boards may be up to 6 tiles bigger than planned, never smaller.
function pickLayout(n, tiles, rand) {
  const named = LAYOUTS.filter((l) => l.tiles.length >= tiles && l.tiles.length <= tiles + 6);
  const pickNamed = () => named[(n * 7 + Math.floor(n / named.length)) % named.length];
  if (named.length && !(n >= 6 && n % 3 === 0)) return pickNamed();
  const gen = proceduralLayout(hashString('board' + n), tiles, rand, { exact: true });
  if (gen) return gen;
  if (named.length) return pickNamed();
  // nothing fits: the smallest named board that is at least as big, else the biggest
  return LAYOUTS.find((l) => l.tiles.length >= tiles) || LAYOUTS[LAYOUTS.length - 1];
}

// The board for level n (deterministic; the same rand stream then deals it).
export function levelLayout(n, rand = mulberry32(hashString('level-' + n))) {
  return pickLayout(n, levelTiles(n), rand);
}

export function buildLevel(n) {
  const info = levelInfo(n);
  const d = info.d;
  const rand = mulberry32(hashString('level-' + n));
  // Bigger boards, more distinct tile designs, and trappier deals as d rises.
  const { distinct, wantWinRate, candidates } = levelParams(n);
  const layout = levelLayout(n, rand);
  const pairs = layout.tiles.length / 2;
  let best = null;
  for (let k = 0; k < candidates; k++) {
    const { faces, solvable } = dealSolvable(layout.tiles, pickGroups(pairs, distinct, rand), rand);
    if (!solvable) continue;
    const rate = rateDeal(layout.tiles, faces, rand, 10);
    const score = Math.abs(rate - wantWinRate);
    if (!best || score < best.score) best = { faces, rate, score };
  }
  // par time in seconds for 3 stars
  const par = Math.round(layout.tiles.length * (1.6 + d * 2.2));
  return { ...info, layout, faces: best.faces, measuredWinRate: best.rate, par, distinct };
}

// Cosmetic rewards that unlock as you progress.
export const THEMES = [
  { id: 'jade', name: 'Jade', unlock: 1, plv: 1 },
  { id: 'night', name: 'Night', unlock: 1, plv: 1 },
  { id: 'lavender', name: 'Lavender', unlock: 15, plv: 5 },
  { id: 'sunset', name: 'Sunset', unlock: 35, plv: 7 },
  { id: 'ocean', name: 'Ocean', unlock: 60, plv: 9 },
  { id: 'sakura', name: 'Sakura', unlock: 90, plv: 12 },
  { id: 'ink', name: 'Ink & Paper', unlock: 130, plv: 15 },
  { id: 'gold', name: 'Imperial Gold', unlock: 200, plv: 20 },
];
export function nextReward(level) {
  return THEMES.find((t) => t.unlock > level) || null;
}
