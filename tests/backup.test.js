// Backup codes (DESIGN-v3 §8.4, WP5 acceptance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, summary, levelsCleared, PREFIX } from '../www/js/backup.js';

function veteran() {
  return {
    schema: 2, level: 87, tutorialDone: true, xp: 4321,
    stars: { 1: 3, 2: 2, 3: 3, 10: 1 }, best: { turtle: 312 }, daily: { '2026-12-01': 400 },
    hunt: { level: 12, best: { 1: 140, 2: 133 } },
    stats: { played: 120, won: 98, matches: 7000, streak: 4, lastDaily: '2026-12-09' },
    settings: { sound: false, haptics: true, freeHighlight: true, cornerIndex: false, theme: 'ocean', textSize: 'l', highContrast: false, reduceMotion: true },
    saved: { mode: 'level', level: 87, title: 'Level 87', present: [1, 0, 1] },
    games: {
      spin: { level: 34, stars: { 1: 3, 2: 2 }, best: { 1: 1621 }, plays: 50, top: [0.5, 0.6] },
      glow: { level: 12, stars: {}, best: {}, plays: 11, top: [] },
      sum: { level: 1, stars: {}, best: {}, plays: 0, top: [] },
      mahjong: { level: 87, stars: {}, best: {}, plays: 0, top: [0.7] },
    },
    streak: { count: 23, best: 30, last: '2026-12-09', freezes: 1, days: { '2026-12-09': 1, '2026-12-08': 2 } },
    workout: { day: '2026-12-09', bonusPaid: true, slots: [{ game: 'spin', level: 33, done: true, stars: 3, score: 900 }] },
    focusLog: { '2026-12-09': 212 }, seen: { spin: true },
    v3: { rev: 1, onboarded: true, firstDay: '2026-11-01', seenVersion: '3.0.0', sessions: 170, playDays: 40, note: 'Bamboo Grove · ★ ünïcödé ✓',
      rate: { asks: ['2026-11-20'], lastVersion: '3.0.0' }, remind: { on: true, hour: 7, minute: 30, asked: 1 } },
  };
}

test('round trip of a veteran save, without `saved`', () => {
  const d = veteran();
  const code = encode(d);
  assert.ok(code.startsWith(PREFIX) && PREFIX === 'TB1.');
  assert.match(code, /^TB1\.[A-Za-z0-9_-]+\.[0-9a-z]+$/);
  const r = decode(code);
  assert.equal(r.ok, true);
  const { saved, ...expect } = veteran();
  assert.deepEqual(r.data, expect);
  assert.equal('saved' in r.data, false);
  assert.deepEqual(d.saved, veteran().saved, 'encode does not mutate the save');
  // whitespace and line breaks from notes apps are ignored
  assert.equal(decode(`  ${code.slice(0, 40)}\n${code.slice(40)}  `).ok, true);
});

test('a flipped character fails with checksum', () => {
  const code = encode(veteran());
  const [, payload] = code.split('.');
  for (const i of [3, Math.floor(payload.length / 2), payload.length - 2]) {
    const at = 4 + i;
    const c = code[at];
    const swapped = code.slice(0, at) + (c === 'A' ? 'B' : 'A') + code.slice(at + 1);
    assert.deepEqual(decode(swapped), { ok: false, reason: 'checksum' }, `flip at ${i}`);
  }
  const lastSum = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
  assert.deepEqual(decode(lastSum), { ok: false, reason: 'checksum' });
});

test('garbage fails with format', () => {
  for (const g of ['', 'hello', 'TB1.', 'TB1..', 'TB1.abc', 'XX1.abc.def', '{"level":3}', null, undefined, 'TB1.ab$c.12']) {
    assert.deepEqual(decode(g), { ok: false, reason: 'format' }, String(g));
  }
});

test('valid checksum over a non-JSON payload fails with format', async () => {
  const { hashString } = await import('../www/js/rng.js');
  const p = 'bm90IGpzb24'; // "not json"
  assert.deepEqual(decode(`TB1.${p}.${hashString(p).toString(36)}`), { ok: false, reason: 'format' });
});

test('newer saves fail with version', () => {
  const d = veteran(); d.v3.rev = 2;
  assert.deepEqual(decode(encode(d)), { ok: false, reason: 'version' });
  const e = veteran(); e.schema = 3;
  assert.deepEqual(decode(encode(e)), { ok: false, reason: 'version' });
  const code = encode(veteran());
  assert.deepEqual(decode('TB2' + code.slice(3)), { ok: false, reason: 'version' });
});

test('summary', () => {
  const d = veteran();
  // mahjong 86 + hunt 11 + spin 33 + glow 11 + sum 0
  assert.equal(levelsCleared(d), 141);
  assert.match(summary(d), /^Rank \d+ · 141 levels · 23 days in a row$/);
  assert.equal(summary({}), 'Rank 1 · 0 levels · 0 days in a row');
  assert.equal(summary({ level: 2 }), 'Rank 1 · 1 level · 0 days in a row');
  assert.match(summary({ xp: 999999, level: 1300 }), /1,299 levels/);
});

test('3.2: a round trip keeps v3.trail; a 3.1 payload without it still decodes and migrates', async () => {
  const M = await import('../www/js/meta.js');
  const d = veteran();
  d.v3.trail = { stage: 12, slots: [{ game: 'spin', level: 34, done: true, stars: 2, score: 700 }, { game: 'glow', level: 12, done: false, stars: 0, score: 0 }, { game: 'sum', level: 1, done: false, stars: 0, score: 0 }], prev: ['ink', 'odd', 'nextup'], bonus: false };
  const r = decode(encode(d));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.v3.trail, d.v3.trail);
  assert.equal(r.data.v3.rev, 1);
  const old = decode(encode(veteran()));
  assert.equal(old.ok, true);
  assert.equal(old.data.v3.trail, undefined);
  old.data.v3.counters = { workouts: 30 };
  assert.equal(M.migrateTrail(old.data, '2026-12-10'), true);
  assert.deepEqual(old.data.v3.trail, { stage: 31, slots: null, prev: [], bonus: false });
});

test('3.3: a round trip keeps v3.owned and v3.fails; a 3.2 payload decodes and migrates', async () => {
  const M = await import('../www/js/meta.js');
  const d = veteran();
  d.v3 = { ...(d.v3 || {}), rev: 1, owned: ['spin', 'glow', 'vine', 'sum'], fails: { vine: { level: 7, n: 2 } } };
  const r = decode(encode(d));
  assert.ok(r.ok);
  assert.deepEqual(r.data.v3.owned, ['spin', 'glow', 'vine', 'sum']);
  assert.deepEqual(r.data.v3.fails, { vine: { level: 7, n: 2 } });
  // a 3.2 save: no owned list, player level 4+ (xp 4321) -> all six old games stay
  const old = veteran();
  if (old.v3) { delete old.v3.owned; delete old.v3.fails; }
  const o = decode(encode(old));
  assert.ok(o.ok);
  M.migrateUnlocks(o.data);
  for (const id of ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup', 'vine']) assert.ok(o.data.v3.owned.includes(id), id);
});

test('4.0: a round trip keeps v3.pace, help, feats and word; a 3.3 code with Mahjong data decodes and migrates', async () => {
  const M = await import('../www/js/meta.js');
  const d = veteran();
  d.v3 = { ...d.v3, gen: 4, pace: { spin: { shift: -3, fr: 1, wr: 0, last: '2026-12-10' } }, help: { seen: { spin: true }, auto: { glow: 2 }, repeat: {} },
    feats: { spin: ['counter', 'colors'] }, word: { day: '2026-12-11', guesses: ['crane', 'stone'], done: true, won: true, n: 3, best: 2 } };
  const r = decode(encode(d));
  assert.ok(r.ok);
  for (const k of ['pace', 'help', 'feats', 'word', 'gen']) assert.deepEqual(r.data.v3[k], d.v3[k], k);
  // a 3.3 code: Mahjong levels, a board in progress (dropped by encode), second wind
  const old = veteran();
  old.v3 = { ...old.v3, owned: ['spin', 'glow', 'vine'], fails: { spin: { level: 33, n: 2 } } };
  const o = decode(encode(old));
  assert.ok(o.ok);
  M.migrate(o.data); M.migrateTrail(o.data); M.migrateUnlocks(o.data);
  assert.equal(M.migrateV4(o.data, '2026-12-12'), true);
  assert.equal(o.data.v3.gen, 4);
  assert.equal(o.data.xp, 4321);
  assert.equal(o.data.games.spin.level, 34);
  assert.ok(o.data.v3.pace.spin.shift < 0, 'second wind and the cushion make spin start slower');
  assert.ok(o.data.v3.owned.includes('spin'));
});

test('6.0: a 5.2 backup on the old default colour restores as cobalt, any other colour stays', async () => {
  const { migrateLook } = await import('../www/js/meta.js');
  for (const [had, want] of [['jade', 'cobalt'], ['gold', 'gold'], ['ocean', 'ocean']]) {
    const d = veteran();
    d.settings.theme = had;
    const r = decode(encode(d));
    assert.equal(r.ok, true);
    migrateLook(r.data); // the app runs this on every load, after the restore reloads the page
    assert.equal(r.data.settings.theme, want, had);
  }
  // a 6.0 backup carries the marker, so a player who chose Jade keeps it
  const d = veteran();
  d.settings.theme = 'jade';
  d.v3.look = 6;
  const r = decode(encode(d));
  migrateLook(r.data);
  assert.equal(r.data.settings.theme, 'jade');
});
