// Number Chain (DESIGN-v5 §6.4): every running total is whole and in 0–200, and the answer is right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import chain, { build, buildDaily, run, label, say, opsFor } from '../www/js/games/chain.js';
import { addDays, HEAD } from '../www/js/progress.js';
// a build at effective level e (5.1: level 1 is e 1 + HEAD)
const atE = (e) => build(e - HEAD);

// written apart from the game's apply(): "+ 4", "− 3", "× 2", "÷ 2", "double", "half"
function step(t, s) {
  const op = s.word === 'double' ? '×' : s.word === 'half' ? '÷' : s.op;
  const n = s.word ? 2 : s.n;
  if (op === '÷') { assert.equal(t % n, 0, `${t} ÷ ${n} is exact`); return t / n; }
  return op === '+' ? t + n : op === '−' ? t - n : t * n;
}
function checkRound(r, where, typed) {
  const starts = r.chains > 1 ? r.start : [r.start];
  assert.equal(starts.length, r.chains, `${where}: one start per chain`);
  const tot = starts.slice(), last = starts.map(() => null);
  r.steps.forEach((s, i) => {
    const c = s.chain || 0;
    if (r.chains > 1) assert.equal(c, i % 2, `${where}: cards alternate`);
    tot[c] = step(tot[c], s);
    assert.ok(Number.isInteger(tot[c]) && tot[c] >= 0 && tot[c] <= 200, `${where}: total ${tot[c]} after step ${i + 1}`);
    last[c] = tot[c];
  });
  assert.equal(r.answer, last[r.ask] ?? starts[r.ask], `${where}: the answer is the last total`);
  if (r.chains === 1) assert.deepEqual(run(r.start, r.steps), r.totals, `${where}: run()`);
  if (typed) assert.equal(r.options, null, `${where}: typed`);
  else {
    assert.equal(r.options.length, 4, `${where}: four buttons`);
    assert.equal(r.options.filter((v) => v === r.answer).length, 1, `${where}: the answer once`);
    assert.equal(new Set(r.options).size, 4, `${where}: distinct buttons`);
    assert.ok(r.options.every((v) => Number.isInteger(v) && v >= 0 && v <= 200));
  }
  if (r.look) {
    const truth = label(r.steps[r.look.step - 1]);
    assert.equal(r.look.options.filter((l) => l === truth).length, 1, `${where}: the true step once`);
    assert.equal(r.look.options[r.look.answer], truth);
    assert.equal(new Set(r.look.options).size, r.look.options.length, `${where}: distinct look-back options`);
    assert.equal(r.look.options.length, 4);
  }
}
const checkSpec = (s, where) => s.rounds.forEach((r, i) => checkRound(r, `${where} #${i}`, s.typed));

test('levels 1–200 at shifts −7 … +5 and 400 daily chains: totals whole and in 0–200, the answer is the last total', () => {
  for (let n = 1; n <= 200; n++) for (let sh = -7; sh <= 5; sh++) checkSpec(build(n, sh), `level ${n} shift ${sh}`);
  for (let i = 0; i < 400; i++) { const k = addDays('2026-12-14', i); checkSpec(buildDaily(k), k); }
});

test('the knobs of §6.4', () => {
  const s1 = build(1), s200 = build(200);
  assert.equal(s1.nSteps, 4, '5.1: level 1 is e 9');
  assert.equal(atE(110).nSteps, 7);
  assert.ok(Math.abs(s1.stepMs - 1672) <= 10, `level 1 card ${s1.stepMs} ms`);
  assert.ok(Math.abs(s200.stepMs - 905) <= 10, `level 200 card ${s200.stepMs} ms`);
  assert.equal(s1.typed, false);
  assert.equal(atE(19).typed, false);
  assert.equal(atE(20).typed, true);
  // 5.1: the answer clock is (3 + 0.5 k) · ts, + 2 s when typed
  assert.equal(s1.recallMs, Math.round((3 + 0.5 * 4) * s1.ts * 1000));
  assert.equal(atE(30).recallMs, Math.round(((3 + 0.5 * atE(30).nSteps) * atE(30).ts + 2) * 1000));
  assert.deepEqual([3, 10].map((n) => build(n).rounds.length), [6, 8]);
  const ops = (e) => new Set(opsFor(e).flatMap((f) => f.ns.map((n) => f.word || `${f.op} ${n}`)));
  assert.ok(!ops(9).has('× 2') && ops(10).has('× 2') && !ops(24).has('÷ 2') && ops(25).has('÷ 3'));
  assert.ok(!ops(49).has('+ 10') && ops(50).has('− 25') && ops(50).has('× 5') && !ops(89).has('half') && ops(90).has('double') && ops(90).has('÷ 5'));
  assert.equal(atE(59).lookShare, 0);
  assert.ok(atE(60).lookShare > 0.2);
  assert.ok(build(100).rounds.some((r) => r.look) || build(101).rounds.some((r) => r.look));
  assert.equal(build(120).two, true);
  assert.equal(build(121).two, false);
  assert.equal(build(111).two, false, 'two chains from e 120 (level 111 is e 119)');
  for (const r of build(120).rounds) { assert.equal(r.chains, 2); assert.equal(r.start.length, 2); }
  assert.equal(say({ op: '×', n: 2 }), 'times 2');
  assert.equal(say({ op: '÷', n: 2, word: 'half' }), 'half');
  assert.equal(label({ op: '−', n: 3 }), '− 3');
});

test('below 1 and the floor: ± 1–5 from b 1, 2 steps from b 2, 5 rounds from b 3, slower cards, step 1 kept from b 5', () => {
  const at = (b) => build(1, -b);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b).nSteps), [4, 4, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b).rounds.length), [6, 6, 6, 5, 5, 5, 5, 5]);
  assert.deepEqual([0, 4, 5].map((b) => at(b).keepFirst), [false, false, true]);
  for (let b = 1; b <= 7; b++) {
    assert.ok(at(b).stepMs > at(b - 1).stepMs, `b ${b}: the card stays longer`);
    for (const r of at(b).rounds) for (const s of r.steps) assert.ok((s.op === '+' || s.op === '−') && s.n <= 5, `b ${b}: ${label(s)}`);
  }
  assert.equal(at(7).stepMs, +((2000 - 1100 * at(7).d) * 2.05).toFixed(1));
});

test('feats, practice, help, purity', () => {
  assert.deepEqual(build(1).feats, [], '× 2 and × 3 from e 10, level 2');
  assert.deepEqual(build(2).feats, ['times']);
  assert.deepEqual(build(30).feats, ['times', 'divide']);
  assert.deepEqual(build(120).feats, ['times', 'divide', 'look', 'two']);
  for (const k of ['times', 'divide', 'look', 'two']) assert.ok(chain.feats[k]);
  const p = chain.practice();
  assert.equal(p.practice, true);
  for (const r of p.rounds) checkRound(r, 'practice', false);
  assert.deepEqual(chain.help.steps.map((s) => s.text), ['Start with a number. Steps appear one at a time.', 'Keep the running total in your head.', '3 stars: no mistakes.']);
  assert.deepEqual(JSON.parse(JSON.stringify(build(77, 0, 'x'))), build(77, 0, 'x'));
});
