// Time-to-finish estimate for every campaign (DESIGN-v3 §5). Runs the real level builders and models a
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
import { buildLevel } from '../www/js/levels.js';
import { buildHunt } from '../www/js/hunt.js';
import { CAMPAIGNS } from '../www/js/campaigns.js';

const FOCUS = [spin, glow, vine, sum, ink, drift, stones, odd, twin, nextup];
const OVER_FIRST = 12; // s per level: intro, the 1 s Ready, results
const OVER_RETRY = 8; // s per retry (no intro)

// a clean run, play clock only (seconds)
function cleanRun(g, s) {
  if (g.id === 'spin') return (0.5 + 0.2 * s.d) * s.limit; // a typical pass uses half to 70% of the clock
  if (g.id === 'glow') return s.rounds.reduce((a, r) => a + r.showMs / 1000 + 0.6 + (r.turn ? 0.5 : 0) + 0.75 * r.cells.length + 0.7, 0);
  if (g.id === 'vine') return (0.45 + 0.2 * s.d) * s.timeMs / 1000; // a few guesses, part of the clock
  if (g.id === 'stones') {
    return s.rounds.reduce((a, r) => a + 0.6 + r.path.length * (s.stepMs + 250) / 1000 + (r.drift ? 0.6 : 0) + 0.7 * r.path.length + 0.45, 0);
  }
  // trial games (a trial may carry its own deadline: Letter Drift)
  return s.trials.reduce((a, t) => a + (0.35 + 0.25 * s.d) * (t.deadlineMs || s.deadlineMs) / 1000 + 0.4, 0);
}
const fullRun = (g, s) => (g.id === 'spin' ? s.limit : g.id === 'vine' ? s.timeMs / 1000 : cleanRun(g, s));
const passChance = (s) => Math.max(0.5, 0.95 - 0.35 * s.d - (s.boss ? 0.1 : 0));

// seconds for one focus level, with retries and screens
export function focusLevelSeconds(g, n) {
  const s = g.build(n);
  const p = passChance(s);
  const failRun = (g.id === 'spin' ? 1 : 0.6) * fullRun(g, s);
  return { run: cleanRun(g, s), total: cleanRun(g, s) + OVER_FIRST + (1 / p - 1) * (failRun + OVER_RETRY) };
}
export function mahjongLevelSeconds(n) {
  const L = buildLevel(n);
  return (L.layout.tiles.length / 2) * (4 + 6 * L.d) * 1.08 + 15; // 4–10 s per pair, 8% restarts, 15 s win dialog
}
export const zenLevelSeconds = (n) => buildHunt(n).total * 3.2 + 10;

// { id: { levels, avgSeconds, cleanRun?, hours } } for the eight campaigns. step > 1 samples Mahjong.
export function estimate({ mahjongStep = 1 } = {}) {
  const out = {};
  for (const g of FOCUS) {
    const N = CAMPAIGNS[g.id];
    let tot = 0, run = 0;
    for (let n = 1; n <= N; n++) { const t = focusLevelSeconds(g, n); tot += t.total; run += t.run; }
    out[g.id] = { name: g.name, levels: N, cleanRun: run / N, avgSeconds: tot / N, hours: tot / 3600 };
  }
  let mt = 0, cnt = 0;
  for (let n = 1; n <= CAMPAIGNS.mahjong; n += mahjongStep) { mt += mahjongLevelSeconds(n); cnt++; }
  out.mahjong = { name: 'Mahjong', levels: CAMPAIGNS.mahjong, avgSeconds: mt / cnt, hours: (mt / cnt) * CAMPAIGNS.mahjong / 3600 };
  let zt = 0;
  for (let n = 1; n <= CAMPAIGNS.zen; n++) zt += zenLevelSeconds(n);
  out.zen = { name: 'Zen Hunt', levels: CAMPAIGNS.zen, avgSeconds: zt / CAMPAIGNS.zen, hours: zt / 3600 };
  return out;
}

function table(e) {
  const fmtT = (s) => (s >= 120 ? `${(s / 60).toFixed(1)} min` : `${Math.round(s)} s`);
  const rows = [['Campaign', 'Levels', 'Clean run (avg)', 'Time per level (avg)', 'Campaign total']];
  let focusSec = 0, focusLv = 0, all = 0;
  for (const g of FOCUS) {
    const r = e[g.id];
    rows.push([r.name, String(r.levels), fmtT(r.cleanRun), fmtT(r.avgSeconds), `${r.hours.toFixed(1)} h`]);
    focusSec += r.hours * 3600; focusLv += r.levels;
  }
  rows.push(['Six focus campaigns', focusLv.toLocaleString('en-US'), '', fmtT(focusSec / focusLv), `${(focusSec / 3600).toFixed(0)} h`]);
  for (const id of ['mahjong', 'zen']) rows.push([e[id].name, e[id].levels.toLocaleString('en-US'), '', fmtT(e[id].avgSeconds), `${e[id].hours.toFixed(id === 'zen' ? 1 : 0)} h`]);
  for (const r of Object.values(e)) all += r.hours;
  rows.push(['Whole app', Object.values(e).reduce((a, r) => a + r.levels, 0).toLocaleString('en-US'), '', '', `about ${Math.round(all / 10) * 10} h`]);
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
