// Letter Drift (DESIGN-v3.3 §2.2): tiers, deadlines, decoys, any valid anagram accepted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import drift, { build, solutions, accepts, tierFor, topShare, perLetterFor } from '../www/js/games/drift.js';
import { isWord } from '../www/js/words/valid.js';
import { isAnswer } from '../www/js/words/answers.js';
import { trend } from '../www/js/progress.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SPECS = range(1, 250).map(build);

test('drift: module contract, deterministic and JSON-serialisable', () => {
  assert.equal(drift.id, 'drift');
  assert.equal(drift.name, 'Letter Drift');
  assert.equal(drift.skill, 'words');
  for (const k of ['build', 'mount', 'ease']) assert.equal(typeof drift[k], 'function');
  for (const n of [1, 10, 50, 100, 200, 1000]) {
    const s = build(n);
    assert.deepEqual(s, build(n));
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.equal(s.trials.length, s.boss ? 8 : 6);
    assert.ok('news' in s);
  }
});

test('drift: every trial is solvable, its shown order is not a word, the answer is accepted', () => {
  for (const s of SPECS) {
    const keys = new Set();
    for (const tr of s.trials) {
      const where = `level ${s.level}: ${tr.letters.join('')} -> ${tr.answer}`;
      assert.ok(isAnswer(tr.answer) && isWord(tr.answer), where);
      assert.equal(tr.answer.length, tr.len, where);
      assert.equal(tr.letters.length, tr.len + (tr.decoy ? 1 : 0), where);
      assert.ok(!isWord(tr.letters.join('')), `${where}: shown order is a word`);
      if (!tr.decoy) assert.ok(!isWord(tr.letters.join('').slice(0, tr.len)), where);
      assert.ok(solutions(tr.letters, tr.len).includes(tr.answer), where);
      assert.ok(accepts(tr, tr.answer), where);
      assert.equal(tr.deadlineMs, tr.len * s.perLetterMs);
      const k = [...tr.answer].sort().join('');
      assert.ok(!keys.has(k), `${where}: repeats within the level`);
      keys.add(k);
    }
  }
});

test('drift: with a decoy, every solution leaves the decoy out', () => {
  let n = 0;
  for (const s of SPECS) {
    for (const tr of s.trials) {
      if (!tr.decoy) continue;
      n++;
      assert.ok(!tr.answer.includes(tr.decoy));
      for (const w of solutions(tr.letters, tr.len)) assert.ok(!w.includes(tr.decoy), `level ${s.level}: ${w} uses decoy ${tr.decoy}`);
    }
  }
  assert.ok(n > 300, `decoy trials ${n}`);
});

test('drift: accepts any valid anagram of the tiles, nothing else', () => {
  const tr = { letters: ['t', 's', 'a', 'e', 'l'], len: 5, answer: 'least', decoy: null };
  for (const w of ['least', 'stale', 'steal', 'tales', 'slate']) assert.ok(accepts(tr, w), w);
  for (const w of ['tsael', 'steel', 'leas', 'leastt', 'stalk']) assert.ok(!accepts(tr, w), w);
  assert.deepEqual(solutions(['t', 's', 'a', 'e', 'l'], 5).filter((w) => ['least', 'stale', 'steal'].includes(w)), ['least', 'stale', 'steal']);
  assert.deepEqual(solutions(['c', 'a', 't', 'q'], 3).includes('cat'), true);
});

test('drift: tiers by level as in §2.2, word lengths follow the tier', () => {
  const firstOf = (tier) => SPECS.find((s) => s.tier === tier).level;
  assert.deepEqual([1, 2, 3, 4, 5].map(firstOf), [1, 10, 26, 54, 82]);
  for (const s of SPECS) {
    assert.equal(s.tier, tierFor(trend(s.level)));
    const lens = s.trials.map((t) => t.len);
    const min = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 6 }[s.tier], max = { 1: 4, 2: 5, 3: 6, 4: 6, 5: 6 }[s.tier];
    assert.ok(lens.every((l) => l >= min && l <= max), `level ${s.level} lens ${lens}`);
    if (s.tier < 4) assert.ok(s.trials.every((t) => !t.decoy));
    if (s.tier === 5) assert.ok(s.trials.every((t) => t.decoy));
  }
  const withNews = SPECS.filter((s) => s.level <= 200 && s.news).map((s) => s.level);
  assert.deepEqual(withNews, [10, 26, 54, 82]);
});

test('drift: measured table (§2.2)', () => {
  const row = (n) => { const s = build(n); return [s.tier, +s.pTop.toFixed(2), +(s.perLetterMs / 1000).toFixed(2), s.trials.length]; };
  assert.deepEqual(row(1), [1, 0.6, 3.38, 6]);
  assert.deepEqual(row(10), [2, 0.6, 2.85, 8]);
  assert.deepEqual(row(25), [2, 0.83, 2.89, 6]);
  assert.deepEqual(row(50), [3, 0.81, 2.35, 8]);
  assert.deepEqual(row(100), [5, 0.66, 2.12, 8]);
  assert.deepEqual(row(200), [5, 1, 1.96, 8]);
  assert.equal(topShare(200), 1);
  assert.equal(perLetterFor(build(1)), build(1).perLetterMs);
});

test('drift: eased spec scales each trial deadline', () => {
  const s = build(30), e = drift.ease(s);
  assert.ok(e.eased);
  e.trials.forEach((t, i) => assert.ok(Math.abs(t.deadlineMs - s.trials[i].deadlineMs * 1.25) < 1));
  assert.deepEqual(e.trials.map((t) => t.answer), s.trials.map((t) => t.answer));
});
