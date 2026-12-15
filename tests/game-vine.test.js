// Letter Lock (DESIGN-v4 §6.1; replaces Word Vine on the id `vine`): bands, answers, marks, the
// solver gate, the daily word and the share rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vine, {
  build, buildDaily, dailyAnswer, dailyOrder, mark, markCode, keepsLocks, solve, answerFor, rulesFor, bandFor,
  shareRows, practice, quality, BANDS, MAX_LEVELS,
} from '../www/js/games/vine.js';
import { isAnswer, answersOf } from '../www/js/words/answers.js';
import { isWord } from '../www/js/words/valid.js';
import { isGuess } from '../www/js/words/guess.js';
import { shiftBounds, addDays } from '../www/js/progress.js';

test('module shape', () => {
  assert.equal(vine.id, 'vine');
  assert.equal(vine.name, 'Letter Lock');
  assert.equal(vine.skill, 'words');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof vine[k], 'function', k);
  for (const n of [1, 10, 25, 50, 100, 200, 500]) {
    const s = build(n);
    assert.deepEqual(s, build(n));
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.equal(s.strict, true);
    assert.equal(s.answer.length, s.len);
  }
});

test('the bands and the §6.1 table', () => {
  const row = (n) => { const s = build(n); return [s.len, s.guesses, s.hints.length, s.timeMs == null ? null : Math.round(s.timeMs / 1000)]; };
  // 5.1: a clock at every level (boss levels × 0.8); level n plays e = n + HEAD, so level 1 has no hint
  assert.deepEqual(row(1), [5, 6, 0, 181]);
  assert.deepEqual(row(10), [5, 6, 0, 135]);
  assert.deepEqual(row(25), [6, 6, 0, 152]);
  assert.deepEqual(row(50), [4, 5, 0, 128]);
  assert.deepEqual(row(100), [6, 5, 0, 115]);
  assert.equal(build(102).len, 7);
  assert.deepEqual(row(200), [6, 4, 0, 71]);
  assert.equal(build(4).hints.length, 0);
  assert.equal(build(1, -2).hints.length, 1, 'the hint stays below level 1');
  assert.equal(build(15).timeMs, 162000, 'a clock between the bosses of levels 4..24 too');
  for (let n = 1; n <= 200; n++) assert.ok(build(n).timeMs > 0, `level ${n} has a clock`);
  for (let e = 1; e <= 200; e++) { const b = bandFor(e); assert.ok(e >= b.from && e <= b.to); }
  assert.equal(BANDS.length, 6);
  // boss: no hint, clock × 0.8
  const r = rulesFor(60, 60, true), p = rulesFor(60, 60, false);
  assert.ok(Math.abs(r.clock - p.clock * 0.8) < 1e-9);
  assert.equal(rulesFor(3, 3, false).hint, 1);
  for (const k of build(200).feats) assert.ok(vine.feats[k], k);
  assert.deepEqual(build(200).feats, ['six', 'repeats', 'four', 'rare', 'keep', 'seven', 'g4']);
});

test('every level 1..200 at every shift −10..10: a real answer, rules kept, solver gate passes, no repeats', () => {
  const owner = new Map();
  for (let n = 1; n <= MAX_LEVELS; n++) {
    const [lo, hi] = shiftBounds(n);
    for (let sh = -10; sh <= 10; sh++) {
      if (sh < lo || sh > hi) continue;
      const s = build(n, sh);
      const where = `level ${n}/${sh}: ${s.answer}`;
      assert.ok(isAnswer(s.answer) && isWord(s.answer) && isGuess(s.answer), where);
      assert.ok(s.repeats || new Set(s.answer).size === s.len, `${where}: repeated letter`);
      assert.ok(!s.tierB ? answersOf(s.len, 'a').includes(s.answer) || answersOf(s.len, 'b').includes(s.answer) : true, where);
      assert.ok(solve(s.answer, s.guesses, { hint: s.hints.length > 0 }) > 0, `${where}: solver gate`);
      const o = owner.get(s.answer);
      assert.ok(o == null || o === n, `${where}: also the answer of level ${o}`);
      owner.set(s.answer, n);
    }
  }
});

test('mark: locks first, then close left to right, limited by count', () => {
  const m = (g, a) => mark(g, a).map((x) => x[0]).join('');
  assert.equal(m('stone', 'stone'), 'lllll');
  assert.equal(m('notes', 'stone'), 'ccccc');
  assert.equal(m('crane', 'stone'), 'oooll');
  assert.equal(m('geese', 'these'), 'oolll'); // the locked e's use up the answer's e's
  assert.equal(m('eerie', 'these'), 'coool'); // one e left over: the first e is close, the second out
  assert.equal(m('llama', 'hello'), 'ccooo');
  assert.equal(m('sassy', 'oasis'), 'clloo'); // only one s is left for the close mark
  // markCode is the same in base 3
  const code = (g, a) => mark(g, a).reduce((c, x) => c * 3 + (x === 'lock' ? 2 : x === 'close' ? 1 : 0), 0);
  for (const [g, a] of [['stone', 'notes'], ['geese', 'these'], ['llama', 'hello'], ['sassy', 'oasis'], ['plotter', 'pottery']]) assert.equal(markCode(g, a), code(g, a), `${g}/${a}`);
});

test('keep your locks: a guess must reuse every locked letter', () => {
  const h = [{ word: 'crane', marks: mark('crane', 'stone') }];
  assert.ok(keepsLocks('stone', h));
  assert.ok(keepsLocks('prune', h));
  assert.ok(!keepsLocks('stoic', h));
  assert.ok(keepsLocks('anything', []));
});

test('solve: finds the word within G, 0 otherwise; the hint helps', () => {
  assert.ok(solve('stone', 6) > 0);
  assert.equal(solve('stone', 0), 0);
  for (const w of answersOf(5, 'a').slice(0, 60)) {
    const a = solve(w, 6), b = solve(w, 6, { hint: true });
    if (a) assert.ok(b && b <= a + 1, w);
  }
});

test('answerFor is stable; endless levels reuse the owned indices', () => {
  const r = rulesFor(37, 37);
  assert.equal(answerFor(37, r), answerFor(37, r));
  assert.equal(answerFor(237, r), answerFor(37, r));
});

test('daily word: deterministic per day, 5 letters, no repeats, distinct across 365 days', () => {
  const seen = new Set();
  let day = '2026-12-12';
  for (let i = 0; i < 365; i++, day = addDays(day, 1)) {
    const s = buildDaily(day);
    assert.deepEqual(s, buildDaily(day));
    assert.equal(s.len, 5);
    assert.equal(s.guesses, 6);
    assert.equal(s.timeMs, 300000, 'a whole-puzzle clock, generous but real (5.1)');
    assert.deepEqual(s.hints, []);
    assert.equal(new Set(s.answer).size, 5);
    assert.ok(answersOf(5, 'a').includes(s.answer) || answersOf(5, 'b').includes(s.answer));
    assert.ok(!seen.has(s.answer), `${day}: ${s.answer} repeats`);
    seen.add(s.answer);
  }
  assert.ok(dailyOrder().length > 365);
  assert.notEqual(dailyAnswer('2026-12-12'), dailyAnswer('2026-12-13'));
});

test('share rows use our own marks, one line per guess', () => {
  assert.equal(shareRows(['crane', 'stone'], 'stone'), '○○○●●\n●●●●●');
  assert.equal(shareRows(['notes'], 'stone'), '◐◐◐◐◐');
  assert.doesNotMatch(shareRows(['crane'], 'stone'), /[🟩🟨⬛⬜]/u);
});

test('stars: spare guesses, the clock can cost only the third star', () => {
  const s6 = { guesses: 6, timeMs: null }, s4 = { guesses: 4, timeMs: 60000 };
  assert.equal(quality(s6, 4, 0).q, 1);
  assert.ok(Math.abs(quality(s6, 5, 0).q - 0.725) < 1e-9);
  assert.equal(quality(s6, 6, 0).q, 0.45);
  assert.ok(Math.abs(quality(s4, 3, 60000).q - 1) < 1e-9);
  assert.ok(quality(s4, 3, 0).q >= 0.8 && quality(s4, 3, 0).q < 1);
  assert.ok(Math.abs(quality(s4, 4, 0).q - 0.85 * 0.45) < 1e-9);
});

test('practice: four letters, two locked, no clock', () => {
  const p = practice();
  assert.equal(p.practice, true);
  assert.equal(p.len, 4);
  assert.deepEqual(p.hints, [0, 3]);
  assert.equal(p.timeMs, null);
  assert.ok(isAnswer(p.answer));
});

// DESIGN-v5 §2.7.3: two keyboards
import { keyRows, keysFor } from '../www/js/games/vine.js';
for (const layout of ['az', 'qwerty']) {
  test(`keyRows(${layout}): 26 letters once each, plus Enter and Delete`, () => {
    const keys = keyRows(layout).flat();
    const letters = keys.filter((k) => k.length === 1);
    assert.equal(letters.length, 26);
    assert.equal(new Set(letters).size, 26);
    assert.deepEqual(keys.filter((k) => k.length > 1).sort(), ['del', 'enter']);
  });
}
test('keyRows(az): A to Z in rows of six, the last row y z Delete Enter', () => {
  const rows = keyRows('az');
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[0], [...'abcdef']);
  assert.deepEqual(rows[4], ['y', 'z', 'del', 'enter']);
});
test('keysFor: the player choice wins, else A to Z on phones and QWERTY on tablets', () => {
  assert.equal(keysFor(null, 360), 'az');
  assert.equal(keysFor(null, 800), 'qwerty');
  assert.equal(keysFor('qwerty', 360), 'qwerty');
  assert.equal(keysFor('az', 800), 'az');
});

// DESIGN-v5 §5.5: the hint locks the first letter no guess has locked yet
import { hintLetter } from '../www/js/games/vine.js';
test('hintLetter: first place from the left not locked by a guess and not shown', () => {
  assert.equal(hintLetter('crane', []), 0);
  assert.equal(hintLetter('crane', [], [0]), 1);
  assert.equal(hintLetter('crane', [{ word: 'cheap' }]), 1, 'C is locked by the guess');
  assert.equal(hintLetter('crane', [{ word: 'brine' }], [0]), 2, 'R is locked by the guess');
  assert.equal(hintLetter('crane', [{ word: 'crane' }]), -1);
  assert.equal(hintLetter('crane', [{ word: 'trace' }, { word: 'crank' }], [3]), -1);
});
