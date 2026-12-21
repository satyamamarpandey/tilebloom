// How-to sheet content (DESIGN-v4 §4): every game has 1-3 short steps with a two-frame picture, a line
// for every feature it can announce, and an untimed practice round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, loadAll } from '../www/js/games/index.js';
import { GAME_META } from '../www/js/progress.js';

await loadAll();

const svgOk = (s, where) => {
  assert.equal(typeof s, 'string', where);
  assert.match(s, /^<svg\b[^>]*viewBox="0 0 240 140"/, `${where}: 240×140 viewBox`);
  assert.match(s, /<\/svg>$/, `${where}: closed`);
  // balanced tags (a cheap well-formedness check: every opened element is closed or self-closing)
  const open = (s.match(/<(?!\/)[a-zA-Z][^>]*[^/]>/g) || []).length, close = (s.match(/<\/[a-zA-Z]+>/g) || []).length;
  assert.equal(open, close, `${where}: ${open} open vs ${close} close tags`);
  assert.doesNotMatch(s, /undefined|NaN/, where);
};

test('every game, each with 1-3 steps of at most 60 characters and SVG art for both frames', () => {
  assert.equal(GAMES.length, GAME_META.length);
  for (const g of GAMES) {
    const steps = g.help && g.help.steps;
    assert.ok(Array.isArray(steps) && steps.length >= 1 && steps.length <= 3, g.id);
    steps.forEach((st, i) => {
      assert.ok(st.text && [...st.text].length <= 60, `${g.id} step ${i + 1}: "${st.text}" (${[...st.text].length})`);
      svgOk(st.art(0), `${g.id} step ${i + 1} frame 0`);
      svgOk(st.art(1), `${g.id} step ${i + 1} frame 1`);
    });
  }
});

test('every feature key any level 1..200 can carry has a line', () => {
  for (const g of GAMES) {
    assert.equal(typeof g.feats, 'object', g.id);
    const used = new Set();
    for (let n = 1; n <= 200; n++) for (const sh of [-8, 0, 8]) for (const k of g.build(n, sh).feats) used.add(k);
    for (const k of used) assert.ok(typeof g.feats[k] === 'string' && g.feats[k].length > 0 && g.feats[k].length <= 80, `${g.id}: ${k}`);
    for (const line of Object.values(g.feats)) assert.doesNotMatch(line, /^New:/, `${g.id}: the sheet adds the prefix`);
  }
});

test('practice() returns an untimed practice spec for every game', () => {
  for (const g of GAMES) {
    const p = g.practice();
    assert.equal(p.id, g.id);
    assert.equal(p.practice, true, g.id);
    assert.ok(p.untimed || p.timeMs === null, `${g.id}: no clock`);
    assert.deepEqual(p.feats, [], g.id);
    assert.deepEqual(JSON.parse(JSON.stringify(p)), p, `${g.id}: JSON`);
  }
});

test('pages = steps, plus one "Twists so far" page when the player has met any (DESIGN-v5 §2.6.8)', async () => {
  const { pageCount } = await import('../www/js/howto.js');
  assert.equal(pageCount([1, 2, 3], []), 3);
  assert.equal(pageCount([1, 2, 3], ['Tokens now spin faster']), 4);
  assert.equal(pageCount([1], null), 1);
  assert.equal(pageCount([1, 2], ['a', 'b', 'c']), 3, 'all twists share one page');
});

test('lazy registry (WP17): metadata before load, loadGame merges the module once', async () => {
  const I = await import('../www/js/games/index.js');
  assert.deepEqual(I.GAMES.map((g) => g.id), GAME_META.map((g) => g.id));
  for (const g of I.GAMES) {
    assert.ok(I.isLoaded(g.id), g.id);
    assert.equal(g.stage, GAME_META.find((m) => m.id === g.id).stage, g.id);
    assert.ok(g.icon.startsWith('<svg'), g.id);
    assert.equal(await I.loadGame(g.id), g, 'same entry object');
  }
  assert.equal(await I.loadGame('nope'), null);
});

test('5.2: Glow Grid step 3 and its results tip speak of mistakes, not slips', async () => {
  const glow = GAMES.find((g) => g.id === 'glow');
  assert.equal(glow.help.steps[1].text, 'When they go dark, tap every tile that was lit.');
  assert.equal(glow.help.steps[2].text, '3 stars: every round right, no mistakes.');
  const src = (await import('node:fs')).readFileSync(new URL('../www/js/games/glow.js', import.meta.url), 'utf8');
  assert.match(src, /'For 3 stars, get every round right with no mistakes\.'/);
  assert.equal(glow.feats.kinds, 'Two lights: only the filled tiles count. Rings with a dot do not.');
});
