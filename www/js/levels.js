// Level plan.
//
// Difficulty follows a sawtooth: it climbs over the long run, but inside every
// block of 10 levels there are spikes, a breather right after them and a
// "boss" level at the end. Each level's deal is chosen from several candidates
// by measuring how often random play wins it, so a level labelled hard really
// is hard, not just bigger.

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

// Shape of each block of 10 (added to the long-term trend). Level 5 is a
// breather after the first spike; level 10 is the boss.
const SAW = [0, 0.04, 0.07, 0.1, -0.06, 0.05, 0.09, 0.12, -0.03, 0.22];

export function difficulty(n) {
  const trend = 0.22 + 0.6 * (1 - Math.exp(-(n - 1) / 220)); // 0.22 → ~0.82
  return Math.max(0.12, Math.min(1, trend + SAW[(n - 1) % 10]));
}

export function levelInfo(n) {
  const d = difficulty(n);
  const chapter = Math.floor((n - 1) / LEVELS_PER_CHAPTER);
  const boss = n % 10 === 0;
  const tag = boss ? 'Boss' : d - difficulty(Math.max(1, n - 1)) < -0.05 ? 'Breather' : d >= 0.75 ? 'Hard' : '';
  return { n, d, chapter, chapterName: chapterName(chapter), inChapter: ((n - 1) % LEVELS_PER_CHAPTER) + 1, boss, tag };
}

function pickLayout(n, target, rand) {
  // every third level (from 6 on) gets a one-of-a-kind generated board
  if (n >= 6 && n % 3 === 0) {
    const gen = proceduralLayout(hashString('board' + n), target, rand);
    if (gen) return gen;
  }
  const fits = LAYOUTS.filter((l) => l.tiles.length >= target * 0.8 && l.tiles.length <= target * 1.25);
  const pool = fits.length ? fits : LAYOUTS.slice().sort((a, b) => Math.abs(a.tiles.length - target) - Math.abs(b.tiles.length - target)).slice(0, 2);
  return pool[(n * 7 + Math.floor(n / pool.length)) % pool.length];
}

export function buildLevel(n) {
  const info = levelInfo(n);
  const d = info.d;
  const rand = mulberry32(hashString('level-' + n));
  // Bigger boards, more distinct tile designs, and trappier deals as d rises.
  const target = Math.round(40 + d * 110);
  const distinct = Math.round(10 + d * 26);
  const wantWinRate = Math.max(0.05, 0.95 - d * 1.05);
  const layout = pickLayout(n, target, rand);
  const pairs = layout.tiles.length / 2;
  const candidates = 4 + Math.round(d * 6);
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
