import { test } from 'node:test';
import assert from 'node:assert/strict';
import ink, { build, COLOURS, PATTERNS } from '../www/js/games/ink.js';
import { trend as trendE, curve as curveE, timeScale as timeScaleE, effLevel } from '../www/js/progress.js';
// the curve a level plays at (5.1: level n is effective level n + HEAD)
const trend = (n) => trendE(effLevel(n)), curve = (n) => curveE(effLevel(n)), timeScale = (n) => timeScaleE(effLevel(n));

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;

test('module contract', () => {
  assert.equal(ink.id, 'ink');
  assert.equal(ink.name, 'Ink Clash');
  assert.equal(ink.skill, 'flex');
  assert.equal(typeof ink.mount, 'function');
});

test('deterministic and JSON round-trips', () => {
  for (const n of LEVELS) {
    const s = build(n);
    assert.deepEqual(s, build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} json`);
    assert.equal(s.trials.length, n % 10 === 0 ? 25 : 20);
    assert.ok(Array.isArray(s.feats));
  }
});

test('trials are valid and the answer follows the rule', () => {
  const names = COLOURS.map((c) => c.name);
  for (const n of [...LEVELS, ...range(1, 120)]) {
    const s = build(n);
    const k = trend(n) < 0.3 ? 3 : trend(n) < 0.6 ? 4 : 5;
    assert.equal(s.colours, k);
    assert.equal(s.trials[0].rule, 'ink');
    for (const tr of s.trials) {
      assert.ok(tr.buttons.includes(tr.answer), `answer in buttons at ${n}`);
      assert.equal(tr.answer, tr.rule === 'ink' ? tr.ink : tr.word);
      assert.equal(new Set(tr.buttons).size, k);
      for (const b of tr.buttons) assert.ok(names.slice(0, k).includes(b));
      assert.ok(tr.buttons.includes(tr.ink) && tr.buttons.includes(tr.word));
    }
  }
});

test('the rule never changes when t < 0.30, and does switch later', () => {
  let switched = 0;
  for (let n = 1; n <= 300; n++) {
    const s = build(n);
    const rules = new Set(s.trials.map((tr) => tr.rule));
    if (trend(n) < 0.3) assert.deepEqual([...rules], ['ink'], `level ${n}`);
    else if (rules.size > 1) switched++;
  }
  assert.ok(switched > 200);
});

test('buttons are fixed per level below t 0.70 and reshuffle above', () => {
  for (const n of [1, 9, 32, 45]) {
    const s = build(n);
    for (const tr of s.trials) assert.deepEqual(tr.buttons, s.trials[0].buttons);
  }
  for (const n of [46, 100, 250]) {
    const s = build(n);
    assert.ok(new Set(s.trials.map((tr) => tr.buttons.join())).size > 1);
  }
});

test('incongruent share grows with d', () => {
  const share = (ns) => avg(ns.map((n) => { const s = build(n); return avg(s.trials.map((tr) => (tr.word !== tr.ink ? 1 : 0))); }));
  assert.ok(share(range(1, 20)) < share(range(121, 140)));
});

test('deadline formula and it falls across windows', () => {
  for (const n of LEVELS) assert.ok(Math.abs(build(n).deadlineMs - (3000 - 1300 * curve(n)) * timeScale(n)) < 1e-9);
  const D = (a, b) => avg(range(a, b).map((n) => build(n).deadlineMs));
  assert.ok(D(1, 20) > D(41, 60) && D(41, 60) > D(121, 140));
});

test('five distinct patterns; every word ink and every button has one (DESIGN-v5 §2.3.3)', () => {
  assert.equal(new Set(Object.values(PATTERNS)).size, 5);
  for (const n of [1, 60, 140, 200]) {
    for (const tr of build(n).trials) {
      assert.ok(PATTERNS[tr.ink], `ink ${tr.ink}`);
      for (const b of tr.buttons) assert.ok(PATTERNS[b], `button ${b}`);
    }
  }
  assert.deepEqual(COLOURS.map((c) => c.pat), COLOURS.map((c) => PATTERNS[c.name]), 'word and button read the same map');
});
