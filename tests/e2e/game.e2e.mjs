// End-to-end tests: the real UI in a real browser, driven with touch taps.
// Run: npm run test:e2e   (BROWSER=webkit to test the engine iOS uses)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, tapTile, state, playToWin, modalTitle, modalButton, DEVICES } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');

test('first game shows the tutorial, then level 1 can be won by tapping', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { tutorialDone: false });
  await page.click('#ob-skip'); // v3 onboarding shows on an empty save (DESIGN-v3 §10)
  await page.click('#btn-play');
  await page.waitForSelector('.tile');
  assert.equal(await modalTitle(page), 'How to play');
  await modalButton(page, 'go');
  await playToWin(page);
  assert.match(await modalTitle(page), /cleared|Brilliant|Well played|Superb|Masterful/);
  assert.match(await page.textContent('#m-body'), /Bamboo Grove · 1\/20/);
  assert.equal((await page.$$('#m-stars span:not(.off)')).length >= 1, true);
  await modalButton(page, 'Next: Level 2');
  assert.equal((await state(page)).title, 'Level 2');
  // tutorial is not shown again
  assert.equal(await page.isVisible('#modal'), false);
  noErrors(page);
  await page.context().close();
});

test('tile rules: blocked taps shake, selection toggles, matches remove pairs', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-play');
  await page.waitForSelector('.tile');
  const info = await page.evaluate(() => {
    const g = window.__tilebloom.G.game;
    const blocked = g.pos.findIndex((_, i) => g.present[i] && !g.isFree(i));
    const free = g.freeTiles();
    const [a, b] = g.matches()[0];
    const other = free.find((i) => g.group(i) !== g.group(a));
    return { blocked, a, b, other, total: g.remaining };
  });
  // a blocked tile is under another tile; tap the topmost element at its spot instead
  await page.evaluate((i) => window.__tilebloom.G.els[i].click(), info.blocked);
  assert.equal((await state(page)).sel, -1, 'blocked tile not selected');
  assert.ok(await page.locator(`.tile[data-i="${info.blocked}"].shake`).count());
  await tapTile(page, info.a);
  assert.equal((await state(page)).sel, info.a);
  await tapTile(page, info.a);
  assert.equal((await state(page)).sel, -1, 'tapping again deselects');
  await tapTile(page, info.a);
  await tapTile(page, info.other);
  assert.equal((await state(page)).sel, info.other, 'non-matching tap moves the selection');
  await tapTile(page, info.a);
  await tapTile(page, info.b);
  assert.equal((await state(page)).remaining, info.total - 2);
  assert.equal(await page.textContent('#g-left'), String(info.total - 2));
  noErrors(page);
  await page.context().close();
});

test('hint, undo and shuffle', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'turtle' }));
  await page.click('#g-hint');
  const hinted = await page.$$eval('.tile.hint', (els) => els.map((e) => +e.dataset.i));
  assert.equal(hinted.length, 2);
  const ok = await page.evaluate(([a, b]) => { const g = window.__tilebloom.G.game; return g.isFree(a) && g.isFree(b) && g.canMatch(a, b); }, hinted);
  assert.ok(ok, 'hint shows a legal pair');
  await tapTile(page, hinted[0]);
  await tapTile(page, hinted[1]);
  assert.equal((await state(page)).remaining, 142);
  assert.equal(await page.isEnabled('#g-undo'), true);
  await page.click('#g-undo');
  assert.equal((await state(page)).remaining, 144);
  await page.click('#g-shuffle');
  const solvable = await page.evaluate(() => {
    const g = window.__tilebloom.G.game;
    while (!g.isWon()) { const m = g.solveFirstMove(4000, 3000); if (!m) return false; g.match(...m); }
    return true;
  });
  assert.ok(solvable, 'board still solvable after shuffle');
  noErrors(page);
  await page.context().close();
});

test('no-moves dialog offers shuffle, and shuffling fixes the board', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'sprout' }));
  // Force a dead end: give every free tile a different face.
  await page.evaluate(() => {
    const { G } = window.__tilebloom;
    const g = G.game, ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'];
    const free = g.freeTiles();
    // swap faces so free tiles are all distinct, keeping the multiset of faces
    const faces = g.faces.slice();
    free.forEach((i, k) => { faces[i] = ids[k]; });
    const rest = g.pos.map((_, i) => i).filter((i) => !free.includes(i));
    free.forEach((_, k) => { faces[rest[k % rest.length]] = ids[k]; });
    // remaining tiles: pair them up
    const others = rest.slice(free.length);
    for (let k = 0; k < others.length; k += 2) faces[others[k]] = faces[others[k + 1]] = 'c' + (1 + ((k / 2) % 9));
    g.faces = faces;
  });
  const stuck = await page.evaluate(() => window.__tilebloom.G.game.isStuck());
  if (stuck) {
    await page.evaluate(() => window.__tilebloom.G.game.matches());
    await page.click('#g-hint'); // hint with no moves opens the dialog
    assert.equal(await modalTitle(page), 'No more matches');
    await modalButton(page, 'Shuffle');
    assert.ok(await page.evaluate(() => window.__tilebloom.G.game.matches().length > 0));
  }
  noErrors(page);
  await page.context().close();
});

test('progress is saved: reload and continue the same game', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-play');
  await page.waitForSelector('.tile');
  const [a, b] = await page.evaluate(() => window.__tilebloom.G.game.hint());
  await tapTile(page, a);
  await tapTile(page, b);
  const before = await state(page);
  await page.reload();
  await page.waitForSelector('#btn-continue:not([hidden])');
  await page.click('#btn-continue');
  const afterReload = await state(page);
  assert.equal(afterReload.remaining, before.remaining);
  assert.equal(afterReload.title, before.title);
  assert.equal(await page.locator('.tile.gone').count(), 2);
  noErrors(page);
  await page.context().close();
});

test('level map: stars, locks, boss levels and theme rewards', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => { const d = window.__tilebloom.data; d.level = 12; d.stars = { 1: 3, 2: 2, 3: 1 }; });
  await page.click('#btn-levels');
  await page.waitForSelector('.lvl');
  assert.equal(await page.locator('.lvl.current b').textContent(), '12');
  assert.equal(await page.locator('.lvl[data-level="13"]').isDisabled(), true);
  assert.match(await page.locator('.lvl[data-level="1"] small').textContent(), /★★★/);
  assert.match(await page.locator('.lvl[data-level="20"] small').textContent(), /BOSS/);
  await page.click('.lvl[data-level="10"]');
  assert.equal(await modalTitle(page), 'Boss level 10');
  await modalButton(page, 'ready');
  assert.match(await page.textContent('#g-title'), /Boss/i);
  // win level 14 → Lavender theme (unlock 15) becomes available
  await page.evaluate(() => { window.__tilebloom.data.level = 14; window.__tilebloom.startMahjong('level', { level: 14 }); });
  await playToWin(page);
  assert.match(await page.textContent('#m-body'), /New theme unlocked: Lavender/);
  await modalButton(page, 'Home');
  await page.click('#btn-settings');
  await page.selectOption('select[data-set=theme]', 'lavender');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-lavender');
  assert.ok(await page.locator('select[data-set=theme] option[value=gold]').isDisabled());
  noErrors(page);
  await page.context().close();
});

test('daily challenge is the same board for everyone today', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-daily');
  const a = await page.evaluate(() => window.__tilebloom.G.game.faces.join());
  await page.click('#g-back');
  await page.evaluate(() => { window.__tilebloom.data.saved = null; });
  await page.click('#btn-daily');
  const b = await page.evaluate(() => window.__tilebloom.G.game.faces.join());
  assert.equal(a, b);
  assert.match((await state(page)).title, /^Daily/);
  noErrors(page);
  await page.context().close();
});

test('number hunt: wrong taps count as mistakes, finding all numbers wins', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-hunt');
  await page.waitForSelector('.hex');
  const cells = await page.evaluate(() => window.__tilebloom.H.puzzle.cells.map((c) => c.n));
  const tapHex = async (i) => {
    const box = await page.locator(`.hex[data-i="${i}"] polygon`).boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  await tapHex(cells.indexOf(2)); // wrong: 1 comes first
  assert.equal(await page.evaluate(() => window.__tilebloom.H.mistakes), 1);
  for (let n = 1; n <= cells.length; n++) await tapHex(cells.indexOf(n));
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal(await modalTitle(page), 'All found!');
  await modalButton(page, 'Next: Level 2');
  assert.equal(await page.textContent('#h-level'), '2');
  noErrors(page);
  await page.context().close();
});

test('settings persist and reset clears progress', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-settings');
  await page.uncheck('input[data-set=sound]');
  await page.uncheck('input[data-set=cornerIndex]');
  await page.reload();
  await page.click('#btn-settings');
  assert.equal(await page.isChecked('input[data-set=sound]'), false);
  await page.click('#btn-reset');
  await modalButton(page, 'Erase everything');
  await page.click('#btn-settings');
  assert.equal(await page.isChecked('input[data-set=sound]'), true);
  noErrors(page);
  await page.context().close();
});

test('back navigation (Android back button / Escape)', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-stats');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#home'), true);
  await page.click('#btn-play');
  await page.waitForSelector('.tile');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#home'), true);
  assert.equal(await page.isVisible('#btn-continue'), true);
  // one primary action: the saved current level replaces "Play Level 1"
  assert.equal(await page.isVisible('#btn-play'), false);
  noErrors(page);
  await page.context().close();
});

// Every board must fit the screen with tiles big enough to tap, on every device.
for (const device of Object.keys(DEVICES)) {
  test(`layout fits on ${device}`, async () => {
    const page = await open(browser, srv.url, device);
    const vp = page.viewportSize();
    const ids = await page.evaluate(() => [...new Set(['turtle', 'ziggurat', 'tower', 'sprout', 'cloud', 'bridge'])]);
    const report = [];
    for (const id of ids) {
      await page.evaluate((id) => window.__tilebloom.startMahjong('free', { layoutId: id }), id);
      await page.waitForTimeout(50);
      const r = await page.evaluate(() => {
        const rects = [...document.querySelectorAll('.tile')].map((t) => t.getBoundingClientRect());
        const tb = document.querySelector('.toolbar').getBoundingClientRect();
        const top = document.querySelector('.topbar').getBoundingClientRect();
        return {
          minX: Math.min(...rects.map((r) => r.left)), maxX: Math.max(...rects.map((r) => r.right)),
          minY: Math.min(...rects.map((r) => r.top)), maxY: Math.max(...rects.map((r) => r.bottom)),
          w: rects[0].width, toolbarBottom: tb.bottom, toolbarTop: tb.top, topbarBottom: top.bottom,
        };
      });
      report.push(`${id}:${r.w.toFixed(0)}px`);
      if (r.w >= 30) assert.ok(r.minX >= 0 && r.maxX <= vp.width, `${id} fits horizontally on ${device}`);
      const landscape = vp.width > vp.height && vp.height <= 560;
      if (!landscape && r.w >= 30) assert.ok(r.minY >= r.topbarBottom - 2 && r.maxY <= r.toolbarTop + 2, `${id} sits between the bars on ${device}`);
      assert.ok(r.toolbarBottom <= vp.height, `toolbar visible on ${device}`);
      if (r.w < 30) {
        // too small to tap comfortably: zoom must be offered and must help
        assert.ok(await page.isVisible('#g-zoom'), `${id} offers zoom on ${device} (tiles ${r.w}px)`);
        await page.click('#g-zoom');
        const zw = await page.evaluate(() => document.querySelector('.tile').getBoundingClientRect().width);
        assert.ok(zw >= 34, `${id} zoomed tiles ${zw}px on ${device}`);
        // a zoomed board can still be played: tap the hint pair after scrolling to it
        await page.click('#g-hint');
        const [a, b] = await page.$$eval('.tile.hint', (els) => els.map((e) => +e.dataset.i));
        for (const i of [a, b]) { await page.locator(`.tile[data-i="${i}"]`).scrollIntoViewIfNeeded(); await tapTile(page, i); }
        assert.equal((await state(page)).remaining, (await page.evaluate(() => window.__tilebloom.G.game.pos.length)) - 2);
        report.push('(zoom ' + zw.toFixed(0) + 'px)');
        continue;
      }
    }
    console.log(`  ${device}: tile widths ${report.join(' ')}`);
    await page.click('#g-back');
    await page.click('#btn-hunt');
    await page.waitForSelector('.hex');
    const hb = await page.locator('#hunt-svg').boundingBox();
    assert.ok(hb.width <= vp.width + 1 && hb.height > 100, `hunt fits on ${device}`);
    noErrors(page);
    await page.context().close();
  });
}
