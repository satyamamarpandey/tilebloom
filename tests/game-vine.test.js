// Word Vine (DESIGN-v3.3 §2.1): answers, tray, rules per level, feedback marks, solvability.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vine, { build, mark, markCode, spellable, answerFor, solve, quality, ease, lenFor, STRICT_T } from '../www/js/games/vine.js';
import { isWord } from '../www/js/words/valid.js';
import { isAnswer } from '../www/js/words/answers.js';
import { trend, firstLevelWith } from '../www/js/progress.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SPECS = range(1, 200).map(build);

test('module contract', () => {
  assert.equal(vine.id, 'vine');
  assert.equal(vine.name, 'Word Vine');
  assert.equal(vine.skill, 'words');
  for (const k of ['build', 'mount', 'ease']) assert.equal(typeof vine[k], 'function');
  assert.equal(vine.rules(build(1)).length, 3);
});

test('levels 1..200: answer valid, right length, no repeated letter before level 54, all distinct', () => {
  const seen = new Set();
  for (const s of SPECS) {
    const n = s.level;
    assert.ok(isAnswer(s.answer) && isWord(s.answer), `level ${n}: ${s.answer} is an answer and a valid word`);
    assert.equal(s.answer.length, s.len, `level ${n} length`);
    assert.equal(s.len, lenFor(trend(n)));
    if (n < 54) assert.equal(new Set(s.answer).size, s.len, `level ${n}: ${s.answer} has no repeated letter`);
    assert.ok(!seen.has(s.answer), `level ${n}: ${s.answer} repeats`);
    seen.add(s.answer);
    assert.equal(s.answer, answerFor(n));
  }
  assert.equal(seen.size, 200);
  // endless levels draw from the 6-letter pool
  for (const n of [201, 250, 999]) assert.equal(build(n).answer.length, 6);
});

test('tray: T distinct letters holding the answer; vowels; no q/x/z/j decoys', () => {
  for (const s of SPECS) {
    const n = s.level;
    assert.equal(new Set(s.tray).size, s.tray.length, `level ${n} distinct tray`);
    assert.equal(s.tray.length, Math.min(15, s.len + 3 + Math.floor(7 * s.t)), `level ${n} T`);
    for (const c of s.answer) assert.ok(s.tray.includes(c), `level ${n} tray holds ${c}`);
    const vowels = s.tray.filter((c) => 'aeiou'.includes(c)).length;
    assert.ok(vowels >= (s.tray.length <= 8 ? 2 : 3), `level ${n} vowels ${vowels}`);
    for (const c of s.tray) if (!s.answer.includes(c)) assert.ok(!'qxzj'.includes(c), `level ${n} decoy ${c}`);
    for (const i of s.hints) assert.ok(i >= 0 && i < s.len);
  }
});

test('rules by level: length, hints, guesses, real words from level 10, repeats from 54', () => {
  assert.equal(firstLevelWith(STRICT_T), 10);
  for (const s of SPECS) {
    const n = s.level;
    assert.equal(s.strict, n >= 10, `level ${n} strict`);
    assert.equal(s.repeats, n >= 54, `level ${n} repeats`);
    assert.equal(s.guesses, n <= 20 ? 6 : n <= 64 ? 5 : 4, `level ${n} guesses`);
    if (s.boss) assert.deepEqual(s.hints, [], `boss ${n} has no hint`);
    const t = s.t, H = !s.boss && ((t < 0.25) || (t >= 0.30 && t < 0.45) || (t >= 0.60 && t < 0.70)) ? 1 : 0;
    assert.equal(s.hints.length, H, `level ${n} hints`);
    assert.ok(s.timeMs > 0 && s.timeMs % 10 === 0);
  }
  // the spec's measured table (DESIGN-v3.3 §2.1)
  const row = (n) => { const s = build(n); return [s.len, s.hints.length, s.tray.length, s.guesses, +(s.timeMs / 1000).toFixed(1)]; };
  assert.deepEqual(row(1), [4, 1, 8, 6, 63.8]);
  assert.deepEqual(row(9), [4, 0, 9, 6, 72.7]);
  assert.deepEqual(row(10), [5, 0, 10, 6, 68.4]);
  assert.deepEqual(row(50), [6, 0, 13, 5, 69.5]);
  assert.deepEqual(row(100), [6, 0, 14, 4, 64.4]);
  assert.deepEqual(row(200), [6, 0, 15, 4, 60.9]);
});

test('real-word levels leave at least 30 words to spell from the tray', () => {
  for (const s of SPECS) if (s.strict) assert.ok(spellable(s.tray, s.len) >= 30, `level ${s.level}: ${spellable(s.tray, s.len)}`);
});

test('mark: roots first, then loose left to right, limited by count', () => {
  assert.deepEqual(mark('plant', 'plant'), Array(5).fill('root'));
  assert.deepEqual(mark('eerie', 'level'), ['loose', 'root', 'bare', 'bare', 'bare']);
  assert.deepEqual(mark('level', 'eerie'), ['bare', 'root', 'bare', 'loose', 'bare']);
  assert.deepEqual(mark('stale', 'least'), ['loose', 'loose', 'root', 'loose', 'loose']);
  assert.deepEqual(mark('allee', 'apple'), ['root', 'loose', 'bare', 'bare', 'root']);
  assert.deepEqual(mark('wxyz', 'plan'), Array(4).fill('bare'));
  for (const s of SPECS.slice(0, 50)) assert.deepEqual(mark(s.answer, s.answer), Array(s.len).fill('root'));
  // the solver's numeric form agrees
  for (const [g, a] of [['eerie', 'level'], ['level', 'eerie'], ['stale', 'least'], ['allee', 'apple']]) {
    const code = mark(g, a).reduce((c, m) => c * 3 + { bare: 0, loose: 1, root: 2 }[m], 0);
    assert.equal(markCode(g, a), code);
  }
});

test('solvability: a plain solver finds every answer 1..200 within the level\'s guesses', () => {
  for (const s of SPECS) {
    const r = solve(s);
    assert.ok(r.solved && r.used <= s.guesses, `level ${s.level} (${s.answer}): ${JSON.stringify(r)}`);
  }
});

test('stars: guesses to spare and time left; solving on the last guess is 1 star', () => {
  const s = build(30); // 5 guesses
  assert.ok(quality(s, 1, s.timeMs).q >= 0.8);
  assert.ok(quality(s, s.guesses, s.timeMs).q < 0.5, 'last guess');
  assert.ok(quality(s, 3, 0).q < 0.8);
  assert.ok(quality(s, 3, s.timeMs * 0.5).q >= 0.8);
});

test('second wind: more time and one more guess', () => {
  const s = build(30), e = ease(s);
  assert.equal(e.guesses, s.guesses + 1);
  assert.ok(Math.abs(e.timeMs - s.timeMs * 1.25) < 1);
  assert.equal(build(30).guesses, s.guesses);
});

test('build is deterministic and JSON-serialisable', () => {
  for (const n of [1, 10, 26, 54, 99, 200, 333]) {
    const s = build(n);
    assert.deepEqual(build(n), s);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
});

test('news on the first level of each feature only', () => {
  const withNews = range(1, 200).filter((n) => build(n).news);
  assert.deepEqual(withNews, [10, 21, 26, 38, 54, 65]);
});
