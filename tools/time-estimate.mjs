// Time-to-finish estimate for every campaign (DESIGN-v3 §5; 4.0: the ten brain games only). Runs the real level builders and models a
// typical player; the averages feed campaigns.AVG_SECONDS (tests/time-estimate.test.js keeps them within 10%).
//   node tools/time-estimate.mjs          prints the §5.2 table
//   node tools/time-estimate.mjs --json   prints the raw numbers
// These are planning estimates, not measurements of real players (expect ±30% between players).
import { pathToFileURL } from 'node:url';
import spin from '../www/js/games/spin.js';
import glow from '../www/js/games/glow.js';
import sum from '../www/js/games/sum.js';
import ink from '../www/js/games/ink.js';
import odd from '../www/js/games/odd.js';
import nextup from '../www/js/games/nextup.js';
import vine from '../www/js/games/vine.js';
import drift from '../www/js/games/drift.js';
import stones from '../www/js/games/stones.js';
import twin from '../www/js/games/twin.js';
import sudoku from '../www/js/games/sudoku.js';
import path from '../www/js/games/path.js';
import piece from '../www/js/games/piece.js';
import chain from '../www/js/games/chain.js';
import forge from '../www/js/games/forge.js';
import { CAMPAIGNS } from '../www/js/campaigns.js';

const FOCUS = [spin, glow, vine, sum, sudoku, drift, ink, path, forge, stones, piece, odd, chain, twin, nextup];
const OVER_FIRST = 12; // s per level: intro, the 1 s Ready, results
const OVER_RETRY = 8; // s per retry (no intro)

// the whole level's clock in seconds (5.1: Number Forge's clock is per board)
const clockSecs = (s) => (s.timeMs / 1000) * (s.perBoard ? s.boards.length : 1);

// a clean run, play clock only (seconds)
function cleanRun(g, s) {
  if (g.id === 'spin') return (0.5 + 0.2 * s.d) * s.limit; // a typical pass uses half to 70% of the clock
  if (g.id === 'glow') return s.rounds.reduce((a, r) => a + r.showMs / 1000 + 0.6 + (r.turn ? 0.5 : 0) + 0.75 * r.cells.length + 1.05, 0); // 5.2: a 700 ms review after a clean round
  if (g.id === 'vine') { // Letter Lock: about four guesses of 8 s + 1.5 s per letter, inside the clock when there is one
    const typed = 4 * (8 + 1.5 * s.len);
    return s.timeMs ? Math.min(typed, (0.45 + 0.2 * s.d) * s.timeMs / 1000) : typed;
  }
  if (g.id === 'stones') {
    return s.rounds.reduce((a, r) => a + 0.6 + r.path.length * (s.stepMs + 250) / 1000 + (r.drift ? 0.6 : 0) + 0.7 * r.path.length + 0.45, 0);
  }
  // Mini Sudoku: about 6 s per empty square on 4×4 and 9 s on 6×6, inside the clock
  if (g.id === 'sudoku') {
    const per = s.g === 4 ? 6 : 9, empty = s.puzzles.reduce((a, p) => a + p.givens.filter((v) => !v).length, 0);
    return Math.min(empty * per, (0.55 + 0.2 * s.d) * s.timeMs / 1000);
  }
  // One Path: about 2.5 s per square, inside the clock
  if (g.id === 'path') return Math.min(s.boards.length * s.g * s.g * 2.5, (0.55 + 0.2 * s.d) * s.timeMs / 1000);
  // Number Forge: about 9 s per join, inside the clock
  if (g.id === 'forge') return Math.min(s.boards.length * s.steps * 9, (0.55 + 0.2 * s.d) * clockSecs(s));
  // Number Chain: the cards are shown at a fixed pace, then the answer (and a look-back question)
  if (g.id === 'chain') return s.rounds.reduce((a, r) => a + (0.7 + (r.steps.length + 1) * (s.stepMs + 250) / 1000) + (r.look ? 2 : 1) * ((0.35 + 0.25 * s.d) * s.recallMs / 1000 + 0.45), 0);
  // trial games (a trial may carry its own deadline: Letter Drift)
  return s.trials.reduce((a, t) => a + (0.35 + 0.25 * s.d) * (t.deadlineMs || s.deadlineMs) / 1000 + 0.4, 0);
}
const fullRun = (g, s) => (g.id === 'spin' ? s.limit : g.id === 'sudoku' || g.id === 'path' || g.id === 'forge' ? clockSecs(s) : g.id === 'vine' ? (s.timeMs ? s.timeMs / 1000 : s.guesses * (8 + 1.5 * s.len)) : cleanRun(g, s));
const passChance = (s) => Math.max(0.5, 0.95 - 0.35 * s.d - (s.boss ? 0.1 : 0));

// seconds for one focus level, with retries and screens
export function focusLevelSeconds(g, n) {
  const s = g.build(n);
  const p = passChance(s);
  const failRun = (g.id === 'spin' ? 1 : 0.6) * fullRun(g, s);
  return { run: cleanRun(g, s), total: cleanRun(g, s) + OVER_FIRST + (1 / p - 1) * (failRun + OVER_RETRY) };
}
// { id: { levels, avgSeconds, cleanRun, hours } } for the ten campaigns.
export function estimate() {
  const out = {};
  for (const g of FOCUS) {
    const N = CAMPAIGNS[g.id];
    let tot = 0, run = 0;
    for (let n = 1; n <= N; n++) { const t = focusLevelSeconds(g, n); tot += t.total; run += t.run; }
    out[g.id] = { name: g.name, levels: N, cleanRun: run / N, avgSeconds: tot / N, hours: tot / 3600 };
  }
  return out;
}

function table(e) {
  const fmtT = (s) => (s >= 120 ? `${(s / 60).toFixed(1)} min` : `${Math.round(s)} s`);
  const rows = [['Campaign', 'Levels', 'Clean run (avg)', 'Time per level (avg)', 'Campaign total']];
  let focusSec = 0, focusLv = 0;
  for (const g of FOCUS) {
    const r = e[g.id];
    rows.push([r.name, String(r.levels), fmtT(r.cleanRun), fmtT(r.avgSeconds), `${r.hours.toFixed(1)} h`]);
    focusSec += r.hours * 3600; focusLv += r.levels;
  }
  rows.push(['Whole app', focusLv.toLocaleString('en-US'), '', fmtT(focusSec / focusLv), `${(focusSec / 3600).toFixed(0)} h`]);
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => '| ' + r.map((c, i) => c.padEnd(w[i])).join(' | ') + ' |').join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const e = estimate();
  if (process.argv.includes('--json')) console.log(JSON.stringify(e, null, 2));
  else {
    console.log(table(e));
    console.log('\nPer-level averages for campaigns.AVG_SECONDS:', JSON.stringify(Object.fromEntries(Object.entries(e).map(([id, r]) => [id, Math.round(r.avgSeconds)]))));
  }
}
