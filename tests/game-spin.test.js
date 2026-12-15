// Spin Hunt (DESIGN-v4 §6.2): level 1 plays like the old level 15 (b = e + 14), twists keyed on the
// effective level keep adding difficulty to 200.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import spin, {
  build, practice, positions, ringAngles, swapEvent, blinkSet, FEATURES, TWISTS, OFFSET, SLOT_COUNT,
  targetCount, ghostCount, omegaFor, timeLimit,
} from '../www/js/games/spin.js';
import { curve, trend, timeScale, HEAD } from '../www/js/progress.js';

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];

test('module shape', () => {
  assert.equal(spin.id, 'spin');
  assert.equal(spin.name, 'Spin Hunt');
  assert.equal(spin.skill, 'attention');
  for (const k of ['build', 'mount', 'practice']) assert.equal(typeof spin[k], 'function', k);
  assert.equal(spin.ease, undefined);
  assert.ok(spin.help.steps.length >= 1 && spin.help.steps.length <= 3);
});

test('build is deterministic and JSON round-trips', () => {
  for (const n of LEVELS) {
    for (const sh of [-8, 0, 6]) {
      const s = build(n, sh);
      assert.deepEqual(s, build(n, sh), `level ${n}/${sh}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} JSON`);
      assert.equal(s.id, 'spin');
      assert.equal(s.level, n);
    }
  }
});

test('the §6.2 table (levels 1, 10, 25, 50, 100, 200)', () => {
  const row = (n) => { const s = build(n); return [s.N, s.ghosts, +(360 / s.omega).toFixed(1), Math.round(s.limit * 10) / 10]; };
  // 5.1: level n plays e = n + HEAD
  assert.deepEqual(row(1), [15, 0, 11.1, 37]);
  assert.deepEqual(row(10), [19, 2, 10.2, 44.2]);
  assert.deepEqual(row(25), [19, 4, 9.3, 41.8]);
  assert.deepEqual(row(50), [24, 7, 8.4, 48.8]);
  assert.deepEqual(row(100), [28, 9, 7.1, 50.2]);
  assert.deepEqual(row(200), [28, 9, 6, 42.4]);
  // seconds per number fall from 2.5 to 1.5
  assert.ok(Math.abs(build(1).limit / 15 - 2.47) < 0.01);
  assert.ok(Math.abs(build(200).limit / 28 - 1.51) < 0.01);
  assert.deepEqual(build(1).feats, ['counter', 'colors', 'tumble', 'ghosts']);
  for (const k of ['swap', 'blink', 'flip', 'ghosts', 'sway', 'speeds']) assert.ok(build(200).feats.includes(k), k);
  for (let n = 1; n <= 200; n++) for (const k of build(n).feats) assert.ok(spin.feats[k], `${n}: ${k} has a line`);
});

test('parameters follow the §6.2 formulas on b = e + 14 (5.1: e = level + HEAD)', () => {
  assert.equal(OFFSET, 14);
  for (let n = 1; n <= 300; n++) {
    const s = build(n), e = n + HEAD, b = e + OFFSET, d = curve(b), t = trend(b);
    assert.equal(s.eff, e);
    assert.equal(s.N, targetCount(d, n % 10 === 0, e), `N at ${n}`);
    assert.ok(s.N <= 28);
    assert.ok(Math.abs(s.omega - omegaFor(d, e)) < 1e-3, `omega ${n}`);
    assert.ok(Math.abs(s.limit - timeLimit(s.N, d, timeScale(b), e)) < 1e-2, `limit ${n}`);
    if (s.ghosts) assert.equal(s.ghosts, ghostCount(t, e, s.N));
    assert.ok(s.N + s.ghosts <= SLOT_COUNT, `N + G <= 37 at ${n}`);
  }
});

test('spin validity: slots, numbers, ghosts, order', () => {
  for (let n = 1; n <= 220; n++) {
    const s = build(n);
    const slots = s.tokens.map((t) => t.slot);
    assert.equal(new Set(slots).size, slots.length, `unique slots ${n}`);
    assert.ok(slots.every((x) => Number.isInteger(x) && x >= 0 && x < SLOT_COUNT));
    const real = s.tokens.filter((t) => !t.ghost).map((t) => t.n).sort((a, b) => a - b);
    const want = Array.from({ length: s.N }, (_, i) => (i + 1) * s.m);
    assert.deepEqual(real, want, `real numbers at ${n}`);
    // the order the player must tap: up, down, or the times table
    assert.deepEqual(s.order, s.f.down ? want.slice().reverse() : want, `order at ${n}`);
    assert.equal(s.f.down, n + HEAD >= TWISTS.down && n % 5 === 3, `down at ${n}`);
    assert.equal(s.m > 1, n + HEAD >= TWISTS.step && n % 5 === 1, `step at ${n}`);
    if (s.m > 1) assert.ok([2, 3, 5].includes(s.m));
    const ghosts = s.tokens.filter((t) => t.ghost);
    assert.equal(ghosts.length, s.ghosts);
    assert.ok(ghosts.every((g) => want.includes(g.n)));
  }
  assert.ok(build(33).f.down && build(33).order[0] === build(33).N);
  assert.ok(build(81).m > 1);
});

test('no two tokens closer than 27 units, at any time, reduced motion or not', () => {
  for (const n of [1, 12, 24, 51, 60, 110, 150, 200, 1000]) {
    const s = build(n);
    for (const rm of [false, true]) {
      for (const T of [0, 3.7, 12.1]) {
        const p = positions(s, T, rm);
        for (let i = 0; i < p.length; i++) {
          for (let j = i + 1; j < p.length; j++) assert.ok(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y) >= 27 - 1e-9, `level ${n} T ${T}`);
          assert.ok(Math.hypot(p[i].x, p[i].y) + 11.5 <= 96 + 1e-9, 'inside the disc');
        }
      }
    }
  }
});

test('motion model: centre fixed, continuous turn', () => {
  const s = build(1);
  assert.equal(ringAngles(s, 5)[0], 0);
  const a0 = ringAngles(s, 0), a1 = ringAngles(s, 1);
  assert.ok(Math.abs(a1[1] - a0[1] - s.omega) < 1e-9);
  // counter-rotation is on from level 1
  const dc = ringAngles(s, 1).map((v, k) => v - ringAngles(s, 0)[k]);
  assert.ok(Math.sign(dc[2]) === -Math.sign(dc[1]));
  for (let T0 = 0; T0 < 12; T0 += 0.25) assert.ok(Math.abs(ringAngles(s, T0 + 0.25)[1] - ringAngles(s, T0)[1] - s.omega / 4) < 1e-9);
  for (const T0 of [0.7, 3.65, 10]) assert.deepEqual(positions(s, T0, true), positions(s, T0, false));
});

test('swap: two unfound tokens trade places; positions() glides them there', () => {
  const s = build(150);
  assert.ok(s.f.swap && s.f.blink);
  assert.ok(!build(TWISTS.swap - HEAD - 1).f.swap && !build(TWISTS.blink - HEAD - 1).f.blink);
  assert.ok(build(TWISTS.swap - HEAD).f.swap && build(TWISTS.blink - HEAD).f.blink);
  const found = new Set([0, 1, 2]);
  for (let k = 0; k < 8; k++) {
    const [a, b] = swapEvent(s, k, found);
    assert.notEqual(a, b);
    assert.ok(!found.has(a) && !found.has(b), 'swapped tokens are unfound');
    assert.deepEqual(swapEvent(s, k, found), [a, b], 'deterministic');
  }
  assert.equal(swapEvent(s, 0, new Set(s.tokens.map((_, i) => i))), null);
  const [i, j] = swapEvent(s, 0, found);
  const place = s.tokens.map((t) => [t.ring, t.a]);
  [place[i], place[j]] = [place[j], place[i]];
  const T0 = 6, before = positions(s, T0, false);
  const start = positions(s, T0, false, place, { i, j, t0: T0 });
  assert.ok(Math.abs(start[i].x - before[i].x) < 1e-9 && Math.abs(start[i].y - before[i].y) < 1e-9, 'starts where it was');
  const T1 = T0 + 0.5, end = positions(s, T1, false, place, { i, j, t0: T0 }), plain = positions(s, T1, false);
  assert.ok(Math.abs(end[i].x - plain[j].x) < 1e-9 && Math.abs(end[i].y - plain[j].y) < 1e-9, 'ends at the other spot');
});

test('blink hides a third of the unfound tokens', () => {
  const s = build(160);
  const found = new Set([0, 1]);
  const b = blinkSet(s, 2, found);
  assert.equal(b.length, Math.floor((s.tokens.length - 2) / 3));
  assert.ok(b.every((i) => !found.has(i)));
  assert.deepEqual(blinkSet(s, 2, found), b);
});

test('practice: 5 numbers, slow, no twists, no clock', () => {
  const p = practice();
  assert.equal(p.practice, true);
  assert.equal(p.N, 5);
  assert.equal(p.omega, 12);
  assert.equal(p.ghosts, 0);
  assert.deepEqual(p.feats, []);
  assert.ok(p.untimed);
  assert.deepEqual(p.tokens.map((t) => t.n).sort(), [1, 2, 3, 4, 5]);
});

test('features switch on in order of the trend and stay on', () => {
  for (const f of FEATURES) {
    let first = null;
    for (let n = 1; n <= 200 && first == null; n++) if (build(n).f[f.key]) first = n;
    assert.ok(first != null, f.key);
    for (let n = first; n <= 200; n++) assert.ok(build(n).f[f.key], `${f.key} stays on at ${n}`);
  }
});

// DESIGN-v5 §2.7.1: forgiving taps
import { pick as spinPick, hitRadius as spinHitRadius, HIT_R as SPIN_HIT_R } from '../www/js/games/spin.js';
test('pick: the nearest token within the radius wins; misses and skipped tokens return -1', () => {
  const ps = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 40 }];
  assert.equal(spinPick(ps, 2, 0, 15), 0);
  assert.equal(spinPick(ps, 13, 0, 15), 1);
  assert.equal(spinPick(ps, 100, 100, 15), -1);
  assert.equal(spinPick(ps, 2, 0, 20, (i) => i === 0), 1);
  assert.equal(spinPick(ps, 10, 0, 15), 0, 'a tie keeps the first token');
});
test('hitRadius: 30 px × ui on screen, never below the token radius', () => {
  assert.equal(spinHitRadius(1, 1), 30);
  assert.equal(spinHitRadius(2, 1.4), 21);
  assert.equal(spinHitRadius(10, 1), SPIN_HIT_R);
  assert.equal(spinHitRadius(0, 1), SPIN_HIT_R);
});
