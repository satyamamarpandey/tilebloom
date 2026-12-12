import { test } from 'node:test';
import assert from 'node:assert/strict';
import spin, { build, positions, ringAngles, FEATURES, featureLevel, SLOT_COUNT } from '../www/js/games/spin.js';
import { curve, trend, timeScale, firstLevelWith } from '../www/js/progress.js';

const LEVELS = [1, 2, 5, 10, 17, 50, 100, 250, 1000];

test('module shape', () => {
  assert.equal(spin.id, 'spin');
  assert.equal(spin.name, 'Spin Hunt');
  assert.equal(spin.skill, 'attention');
  assert.equal(typeof spin.build, 'function');
  assert.equal(typeof spin.mount, 'function');
});

test('build is deterministic and JSON round-trips', () => {
  for (const n of LEVELS) {
    const s = build(n);
    assert.deepEqual(s, build(n), `level ${n}`);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `level ${n} JSON`);
    assert.equal(s.id, 'spin');
    assert.equal(s.level, n);
  }
});

test('parameters follow the §3.2 formulas', () => {
  for (let n = 1; n <= 300; n++) {
    const s = build(n), d = curve(n), t = trend(n);
    const N0 = Math.round(6 + 19 * d);
    assert.equal(s.N, n % 10 === 0 ? Math.min(25, N0 + 2) : N0, `N at ${n}`);
    assert.ok(Math.abs(s.omega - (18 + 30 * d)) < 1e-3);
    assert.ok(Math.abs(s.limit - (3 + s.N * (2.8 - 1.1 * d)) * timeScale(n)) < 1e-2);
    assert.equal(s.ghosts, t < 0.45 ? 0 : Math.round((t - 0.45) * 20));
    assert.equal(s.dir, n % 2 ? 1 : -1);
  }
  assert.equal(build(1).N, 9); // 3.3.0 curve: was 7 numbers in 22 s
  assert.equal(Math.round(build(1).limit), 27);
});

test('spin validity: slots, numbers, ghosts, limit', () => {
  const levels = [...LEVELS, ...Array.from({ length: 200 }, (_, i) => i + 1)];
  for (const n of levels) {
    const s = build(n);
    const slots = s.tokens.map((t) => t.slot);
    assert.equal(new Set(slots).size, slots.length, `unique slots ${n}`);
    assert.ok(slots.every((x) => Number.isInteger(x) && x >= 0 && x < SLOT_COUNT));
    const real = s.tokens.filter((t) => !t.ghost).map((t) => t.n).sort((a, b) => a - b);
    assert.deepEqual(real, Array.from({ length: s.N }, (_, i) => i + 1), `real 1..N at ${n}`);
    const ghosts = s.tokens.filter((t) => t.ghost);
    assert.equal(ghosts.length, s.ghosts);
    assert.ok(ghosts.every((g) => g.n >= 1 && g.n <= s.N));
    assert.ok(s.N + s.ghosts <= 37 && s.N + s.ghosts <= 34);
    assert.ok(s.limit > 0);
  }
});

test('no two tokens closer than 27 units, for every feature combination', () => {
  // one representative level per distinct feature set, plus the late game
  const seen = new Map();
  for (let n = 1; n <= 1000; n++) {
    const key = JSON.stringify(build(n).f);
    if (!seen.has(key)) seen.set(key, []);
    if (seen.get(key).length < 3) seen.get(key).push(n);
  }
  assert.equal(seen.size, FEATURES.length + 1, 'features switch on one at a time');
  const levels = [...[...seen.values()].flat(), 250, 999, 1000];
  for (const n of levels) {
    const s = build(n);
    for (const rm of [false, true]) {
      for (const T of [0, 3.7, 12.1]) {
        const p = positions(s, T, rm);
        for (let i = 0; i < p.length; i++) {
          for (let j = i + 1; j < p.length; j++) {
            const d = Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y);
            assert.ok(d >= 27 - 1e-9, `level ${n} T ${T} rm ${rm}: ${d}`);
          }
          assert.ok(Math.hypot(p[i].x, p[i].y) + 11.5 <= 96 + 1e-9, 'inside the disc');
        }
      }
    }
  }
});

test('motion model: centre fixed, continuous turn, sway, flip', () => {
  const s = build(1);
  assert.equal(ringAngles(s, 5)[0], 0);
  // ring 1 at T=1 moved by omega degrees clockwise on odd levels
  const a0 = ringAngles(s, 0), a1 = ringAngles(s, 1);
  assert.ok(Math.abs(a1[1] - a0[1] - s.omega) < 1e-9);
  const even = build(2);
  assert.ok(ringAngles(even, 1)[1] < ringAngles(even, 0)[1]);
  // counter-rotation from level 14
  const c = build(featureLevel('counter'));
  const dc = ringAngles(c, 1).map((v, k) => v - ringAngles(c, 0)[k]);
  assert.ok(Math.sign(dc[2]) === -Math.sign(dc[1]) && Math.sign(dc[3]) === Math.sign(dc[1]));
  // the rings never rest: every 0.25 s the angle has moved by omega / 4, reduced motion or not
  for (let T0 = 0; T0 < 12; T0 += 0.25) {
    assert.ok(Math.abs(ringAngles(s, T0 + 0.25)[1] - ringAngles(s, T0)[1] - s.omega / 4) < 1e-9, `T ${T0}`);
  }
  // reduced motion changes no token position outside a flip
  for (const T0 of [0.7, 3.65, 10]) assert.deepEqual(positions(s, T0, true), positions(s, T0, false));
  assert.equal(positions({ ...s, rm: true }, 1.2)[0].x, positions(s, 1.2, true)[0].x);
  // level 1 turns at least once every 20 s, the late game at most once every 7 s
  assert.ok(360 / build(1).omega <= 20 && 360 / build(1000).omega >= 7);
  // sway returns to the start every 12 s
  const w = build(featureLevel('sway'));
  assert.ok(w.f.sway);
  assert.ok(Math.abs(ringAngles(w, 12)[1] - ringAngles(w, 0)[1]) < 1e-9);
  // flip mirrors x between 9 and 18 s
  const f = build(featureLevel('flip'));
  assert.ok(f.f.flip);
  const pa = positions(f, 10), pb = positions({ ...f, f: { ...f.f, flip: false } }, 10);
  pa.forEach((p, i) => { assert.ok(Math.abs(p.x + pb[i].x) < 1e-9 && Math.abs(p.y - pb[i].y) < 1e-9); });
  const pc = positions(f, 19), pd = positions({ ...f, f: { ...f.f, flip: false } }, 19);
  pc.forEach((p, i) => assert.ok(Math.abs(p.x - pd[i].x) < 1e-9));
});

test('difficulty rises on average across level windows', () => {
  const avg = (a, b, fn) => { let s = 0; for (let n = a; n <= b; n++) s += fn(build(n)); return s / (b - a + 1); };
  const windows = [[1, 20], [41, 60], [121, 140]];
  for (const [name, fn, dirn] of [
    ['N', (s) => s.N, 1], ['omega', (s) => s.omega, 1], ['seconds per target', (s) => s.limit / s.N, -1],
  ]) {
    const v = windows.map(([a, b]) => avg(a, b, fn));
    assert.ok(dirn > 0 ? v[0] < v[1] && v[1] < v[2] : v[0] > v[1] && v[1] > v[2], `${name}: ${v}`);
  }
});

test('features appear at the table levels and news is set only there', () => {
  const table = { counter: 7, colors: 10, tumble: 13, ghosts: 21, sway: 26, speeds: 38, flip: 65 };
  for (const f of FEATURES) {
    const L = firstLevelWith(f.th);
    assert.equal(featureLevel(f.key), L);
    assert.equal(L, table[f.key], `${f.key} first level`);
    assert.equal(build(L).f[f.key], true);
    assert.equal(build(L - 1).f[f.key], false);
    assert.equal(build(L).news, f.news);
  }
  const newsLevels = new Set(Object.values(table));
  for (let n = 1; n <= 200; n++) if (!newsLevels.has(n)) assert.equal(build(n).news, null, `news ${n}`);
  // ghosts begin with the ghost feature
  assert.equal(build(20).ghosts, 0);
  assert.ok(build(50).ghosts >= 3);
  // rules mention decoys only once ghosts exist
  assert.equal(spin.rules(build(1)).length, 2);
  assert.equal(spin.rules(build(50)).length, 3);
});
