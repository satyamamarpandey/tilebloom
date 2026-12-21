// Today's five (DESIGN-v5 §3.1, §3.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../www/js/daily.js';
import { GAMES, gameById, loadAll } from '../www/js/games/index.js';
import * as P from '../www/js/progress.js';

await loadAll();

const addDays = P.addDays;
const MON = '2026-12-14';

test('setFor over 28 days: the weekday rota for Mix, fallbacks until the new games ship', () => {
  const MIX_NOW = ['spin', 'glow', 'stones', 'odd', 'ink', 'drift', 'piece'];
  for (let i = 0; i < 28; i++) {
    const k = addDays(MON, i);
    const set = D.setFor(k);
    assert.deepEqual(set.map((r) => r.slot), D.SLOTS);
    assert.deepEqual(set.slice(0, 4).map((r) => r.game), ['vine', 'sudoku', 'path', 'forge'], k);
    assert.equal(set[4].game, MIX_NOW[i % 7], k);
    assert.equal(set[4].title, gameById(set[4].game).name); // 5.2: the game's own name
    assert.equal(D.dailyLevel(k), D.DAILY_LEVEL[i % 7]);
  }
  // with the real games present
  const all = D.setFor(addDays(MON, 6), () => true);
  assert.deepEqual(all.map((r) => r.game), ['vine', 'sudoku', 'path', 'forge', 'piece']);
  assert.deepEqual(all.map((r) => r.title), ['Letter Lock', 'Mini Sudoku', 'One Path', 'Number Forge', 'Missing Piece']);
});

test('buildDaily: the same puzzle for a day, a different one across 400 days, for every game', () => {
  for (const g of GAMES) {
    assert.equal(typeof g.buildDaily, 'function', g.id);
    const a = g.buildDaily(MON), b = g.buildDaily(MON);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), `${g.id} deterministic`);
    assert.equal(a.daily, true);
    // 5.1: on the clock like any level (the shell sets untimed only with No timer on)
    assert.ok(!a.untimed, `${g.id} has its clock`);
    const clock = a.timeMs || a.limit || a.recallMs || a.deadlineMs || (a.rounds && a.rounds[0].recallMs);
    assert.ok(clock > 0, `${g.id}: a time budget`);
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const s = g.buildDaily(addDays('2026-01-01', i));
      seen.add(JSON.stringify(s.trials || s.answer || s.rounds || s.words || s.paths || s.cells || s.targets || s.boards || s));
    }
    assert.ok(seen.size >= 380, `${g.id}: ${seen.size} different puzzles in 400 days`);
  }
});

test('buildDaily ignores the pace shift and the save: no level or pace input', () => {
  const g = gameById('spin');
  assert.equal(g.buildDaily(MON).level, D.DAILY_LEVEL[0]);
  assert.equal(g.buildDaily(addDays(MON, 6)).level, 48);
});

const fresh = () => ({ v3: {} });
test('finish: points, the second-try cap, the log string and full days', () => {
  const d = fresh();
  let r = D.finish(d, MON, 'grid', { passed: true, stars: 3 });
  assert.deepEqual([r.points, r.stars, r.done, r.allDone, r.firstFull], [50, 3, true, false, false]);
  r = D.finish(d, MON, 'path', { passed: false });
  assert.deepEqual([r.points, r.done], [5, false], 'a miss leaves a second try');
  assert.equal(D.secondTryOpen(D.view(d, MON).find((x) => x.slot === 'path')), true);
  r = D.finish(d, MON, 'path', { passed: true, stars: 3 });
  assert.deepEqual([r.points, r.stars, r.second, r.done], [40, 2, true, true], 'a second-try win: 2 stars at most');
  assert.equal(D.secondTryOpen(D.view(d, MON).find((x) => x.slot === 'path')), false, 'once');
  r = D.finish(d, MON, 'forge', { passed: false });
  r = D.finish(d, MON, 'forge', { passed: false });
  assert.deepEqual([r.done, r.points], [true, 5], 'two misses: done');
  assert.equal(d.v3.daily.log[MON], '-320-');
  d.v3.word = { day: MON, guesses: ['a', 'b', 'c', 'd'], done: true, won: true };
  r = D.finish(d, MON, 'word', { passed: true, guesses: 4 });
  assert.deepEqual([r.points, r.stars], [30, 2]);
  r = D.finish(d, MON, 'mix', { passed: true, stars: 1 });
  assert.equal(r.allDone, true);
  assert.equal(r.firstFull, false, 'Forge was missed');
  assert.equal(d.v3.daily.log[MON], '23201');
  assert.equal(d.v3.daily.full, 0);
  // a full day
  const e = fresh();
  for (const s of D.SLOTS) r = D.finish(e, MON, s, { passed: true, stars: 3, guesses: 2 });
  assert.deepEqual([r.allDone, r.firstFull, r.bonus], [true, true, 50]);
  assert.equal(e.v3.daily.full, 1);
  assert.equal(e.v3.daily.log[MON], '33333');
  // the next day starts empty; the log keeps 400 days
  D.finish(e, addDays(MON, 401), 'grid', { passed: true, stars: 1 });
  assert.equal(e.v3.daily.log[MON], undefined);
  assert.deepEqual(Object.keys(e.v3.daily.slots), ['grid']);
});

test('view: states new, play and done; the word slot reads v3.word', () => {
  const d = fresh();
  let rows = D.view(d, MON);
  assert.deepEqual(rows.map((r) => r.state), ['new', 'new', 'new', 'new', 'new']);
  assert.equal(D.left(rows), 5);
  d.v3.word = { day: MON, guesses: ['crane'], done: false };
  D.finish(d, MON, 'grid', { passed: false });
  rows = D.view(d, MON);
  assert.deepEqual(rows.map((r) => r.state), ['play', 'play', 'new', 'new', 'new']);
  assert.equal(D.nextRow(rows).slot, 'word');
});

test('shareText: per-slot marks, no streak line under 2', () => {
  const d = fresh();
  d.v3.word = { day: MON, guesses: ['a', 'b', 'c', 'd'], done: true, won: true };
  D.finish(d, MON, 'word', { passed: true, guesses: 4 });
  D.finish(d, MON, 'grid', { passed: true, stars: 3 });
  D.finish(d, MON, 'path', { passed: false });
  D.finish(d, MON, 'path', { passed: true, stars: 3 });
  D.finish(d, MON, 'forge', { passed: true, stars: 3 });
  D.finish(d, MON, 'mix', { passed: false });
  D.finish(d, MON, 'mix', { passed: false });
  assert.equal(D.shareText(d, MON, 24), "Brain Games · Today's 5 puzzles · 14 Dec\n4 of 5 solved · 10 stars\nLetter Lock 4/6\nMini Sudoku ★★★\nOne Path ★★☆↻\nNumber Forge ★★★\nSpin Hunt ✕\n24 days in a row");
  assert.equal(D.shareText(fresh(), MON, 1), "Brain Games · Today's 5 puzzles · 14 Dec\n0 of 5 solved · 0 stars\nLetter Lock –\nMini Sudoku –\nOne Path –\nNumber Forge –\nSpin Hunt –");
});
