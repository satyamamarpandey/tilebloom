// Missing Piece (DESIGN-v5 §6.3): an independent checker walks the whole tile space of every grid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import piece, { build, buildDaily, fits, describe, tileSvg, tierOf, topShare, deadlineFor, ruleWords, mistakeWords, SHAPES } from '../www/js/games/piece.js';
import { addDays, HEAD, E_MAX } from '../www/js/progress.js';

const LINES = { row: [[0, 1, 2], [3, 4, 5], [6, 7, 8]], col: [[0, 3, 6], [1, 4, 7], [2, 5, 8]] };
// every tile there is: 6 shapes × 4 counts × 3 fills × 4 turns × 3 sizes, or 511 dot masks × 6 shapes
const PLAIN = [];
for (let shape = 0; shape < 6; shape++) for (let count = 1; count <= 4; count++) for (let fill = 0; fill < 3; fill++)
  for (let turn = 0; turn < 4; turn++) for (let size = 0; size < 3; size++) PLAIN.push({ shape, count, fill, turn, size });
const DOTS = [];
for (let dots = 1; dots < 512; dots++) for (let shape = 0; shape < 6; shape++) DOTS.push({ dots, shape });

// written apart from the game's own fits(): a line holds a rule when…
function holds(kind, [a, b, c], set) {
  if (kind === 'same') return a === b && b === c;
  if (kind === 'step') return b - a === 1 && c - b === 1;
  if (kind === 'sum') return a + b === c;
  if (kind === 'overlay') return a > 0 && b > 0 && c === (a ^ b);
  if (kind === 'each') return new Set([a, b, c]).size === 3 && [a, b, c].every((v) => set.has(v));
  throw new Error(kind);
}
function satisfies(trial, tile) {
  const cells = trial.cells.map((c, i) => (i === trial.hole ? tile : c));
  for (const attr of Object.keys(tile)) {
    const rule = trial.rules.find((r) => r.attr === attr);
    if (!rule) { if (!cells.every((c) => c[attr] === cells[0][attr])) return false; continue; }
    const lines = LINES[rule.axis].map((l) => l.map((i) => cells[i][attr]));
    const ref = lines.find((l, k) => !LINES[rule.axis][k].includes(trial.hole));
    const set = new Set(ref);
    if (!lines.every((l) => holds(rule.kind, l, set))) return false;
  }
  return true;
}
const key = (t) => JSON.stringify(t);
function checkTrial(t, where) {
  const space = 'dots' in t.cells[t.hole === 0 ? 1 : 0] ? DOTS : PLAIN;
  const ok = space.filter((tile) => satisfies(t, tile));
  assert.equal(ok.length, 1, `${where}: exactly one tile fits`);
  const answer = t.options[t.answer];
  assert.equal(key(answer), key(ok[0]), `${where}: the answer is that tile`);
  assert.equal(t.options.filter((o) => key(o) === key(answer)).length, 1, `${where}: in the options once`);
  assert.equal(new Set(t.options.map(key)).size, t.options.length, `${where}: no equal options`);
  assert.equal(fits(t, answer), true, `${where}: fits() agrees`);
  for (const [i, o] of t.options.entries()) if (i !== t.answer) {
    assert.equal(fits(t, o), false, `${where}: a wrong option does not fit`);
    if (t.tier >= 2) assert.equal(satisfies(t, o), false, `${where}: a wrong option breaks a rule`);
  }
  if (t.tier === 1) for (const o of t.options) {
    const diff = Object.keys(answer).filter((k) => o[k] !== answer[k]);
    assert.ok(diff.length <= 1 && diff.every((k) => k === t.rules[0].attr), `${where}: tier 1 options differ in the rule's property`);
  }
  if (t.tier <= 3) assert.equal(t.hole, 8, `${where}: gap bottom right`);
  if (t.tier === 4) assert.ok(t.hole >= 6, `${where}: gap in the last row`);
}
const checkSpec = (s, where) => s.trials.forEach((t, i) => { checkTrial(t, `${where} #${i}`); assert.equal(t.options.length, s.nOpt, `${where}: options`); });

test('tiers, pTop and clocks follow §6.3', () => {
  assert.deepEqual([1, 7, 8, 19, 20, 39, 40, 69, 70, 109, 110, 200].map(tierOf), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  assert.equal(topShare(1), 1);
  assert.equal(topShare(8), 0.6);
  assert.equal(topShare(19), 0.85);
  // 5.1: tighter clocks per grid, down to 14 s at the top band (e = level + HEAD)
  assert.equal(deadlineFor(1), 25000);
  assert.equal(deadlineFor(19), 20000);
  assert.equal(deadlineFor(E_MAX), 14000);
  assert.equal(build(1).tier, tierOf(1 + HEAD));
  assert.equal(build(1).tier, 2, 'level 1 starts on tier 2');
  assert.deepEqual([1, 8, 60].map((n) => build(n).nOpt), [6, 6, 6]);
  assert.deepEqual([3, 10].map((n) => build(n).trials.length), [8, 10]);
});

test('levels 1–200 (shifts −7, 0, +5) and 60 daily grids: one tile fits, once in the options', () => {
  for (let n = 1; n <= 200; n++) for (const sh of [-7, 0, 5]) checkSpec(build(n, sh), `level ${n} shift ${sh}`);
  for (let i = 0; i < 60; i++) { const k = addDays('2026-12-14', i * 7); checkSpec(buildDaily(k), k); }
});

test('every tier and rule kind turns up; columns and the gap move from tier 5', () => {
  const seen = new Set(), holes = new Set();
  for (let n = 1; n <= 200; n++) for (const t of build(n).trials) {
    for (const r of t.rules) seen.add(`${t.tier}:${r.kind}:${r.axis}`);
    if (t.tier >= 5) holes.add(t.hole);
  }
  for (const k of ['1:same:row', '2:step:row', '3:each:row', '4:same:row', '5:sum:col', '6:overlay:row', '6:overlay:col']) assert.ok(seen.has(k), k);
  assert.equal(holes.size, 9);
});

test('describe() is distinct for distinct tiles; tileSvg draws every tile', () => {
  const turnable = PLAIN.filter((t) => t.turn === 0 || [1, 3, 4].includes(t.shape));
  assert.equal(new Set(turnable.map(describe)).size, turnable.length);
  assert.equal(new Set(DOTS.map(describe)).size, DOTS.length);
  assert.equal(describe({ shape: 1, count: 2, fill: 1, turn: 0, size: 1 }), '2 striped triangles, medium');
  for (const t of [...PLAIN, ...DOTS.slice(0, 60)]) assert.match(tileSvg(t), /^<svg[^>]*>.*<\/svg>$/s);
  assert.equal(SHAPES.length, 6);
  assert.equal(ruleWords({ attr: 'count', kind: 'step', axis: 'row' }), 'The count goes up by one');
  assert.equal(ruleWords({ attr: 'shape', kind: 'same', axis: 'col' }), 'Same shape along each column');
});

test('a mistake names the rule the chosen tile broke', () => {
  for (let n = 1; n <= 200; n += 7) for (const t of build(n).trials) {
    const ans = t.options[t.answer];
    for (const [i, o] of t.options.entries()) {
      if (i === t.answer) continue;
      const w = mistakeWords(t, i), diff = Object.keys(ans).filter((k) => o[k] !== ans[k]);
      const broken = t.rules.filter((r) => diff.includes(r.attr)).map(ruleWords);
      assert.ok(broken.length ? broken.includes(w) : w === `Every tile has the same ${diff[0]}`, `level ${n}: ${w}`);
    }
    assert.equal(mistakeWords(t, null), ruleWords(t.rules[0]));
  }
});

test('below 1 and the floor: 3 options from b 2, 6 grids from b 3, only "same" rules from b 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => build(1, -k).nOpt), [6, 6, 3, 3, 3, 3, 3, 3]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => build(1, -k).trials.length), [8, 8, 8, 6, 6, 6, 6, 6]);
  const f = build(1, -7);
  for (const t of f.trials) { assert.equal(t.rules.length, 1); assert.equal(t.rules[0].kind, 'same'); assert.equal(t.rules[0].axis, 'row'); }
});

test('bosses, feats, practice, help, purity', () => {
  assert.deepEqual(build(1, -2).feats, []);
  assert.deepEqual(build(1).feats, ['tier2']);
  assert.deepEqual(build(25).feats, ['tier2', 'tier3']);
  assert.deepEqual(build(150).feats, ['tier2', 'tier3', 'tier4', 'tier5', 'tier6']);
  for (const k of ['tier2', 'tier3', 'tier4', 'tier5', 'tier6']) assert.ok(piece.feats[k]);
  const p = piece.practice();
  assert.equal(p.practice, true);
  assert.equal(p.trials.length, 3);
  assert.equal(piece.help.steps.length, 3);
  assert.equal(piece.help.steps[0].text, 'Eight tiles follow a rule. One is missing.');
  assert.equal(piece.help.steps[1].text, 'Tap the tile that completes the pattern.');
  assert.equal(piece.help.steps[2].text, '3 stars: no mistakes.');
  assert.deepEqual(JSON.parse(JSON.stringify(build(77))), build(77));
  assert.deepEqual(build(77), build(77));
});
