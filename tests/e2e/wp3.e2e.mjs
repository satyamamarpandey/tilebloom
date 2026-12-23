// Per-game path level maps (DESIGN-v3 §3.3, §11 WP3; DESIGN-v4 §3.6: zones, opened from the intro).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, levelsFromResults } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no page errors');
const stars = (n, s = 2) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, s]));

// Pages are created with a viewport (not a device) so the size classes can be checked exactly.
async function openAt(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('tilebloom.v1')) localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true }));
  });
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
async function gmap(page, id, level, s) {
  await page.evaluate(([id, level, s]) => {
    const t = window.__tilebloom, g = t.data.games[id];
    g.level = level; g.stars = s;
    t.journey.renderGmap(id); t.show('gmap');
  }, [id, level, s]);
  await page.waitForSelector('#gmap:not(.hidden) .lvl.current');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

test('the map opens from results → More → All levels (not from pause) and back returns to the intro', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => { const T = window.__tilebloom; T.startGame('spin', 1); T.howto.close(true); });
  await page.waitForSelector('#intro:not(.hidden)');
  await page.waitForSelector('#intro:not(.hidden)');
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await page.evaluate(() => window.__tilebloom.shell.pause());
  await page.waitForSelector('#pause:not(.hidden)');
  assert.equal(await page.locator('#pause-levels').count(), 0, 'no All levels on the pause sheet');
  await page.click('#pause-resume');
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.startGame('spin', 1); T.howto.close(true); });
  await page.waitForSelector('#intro:not(.hidden)');
  await levelsFromResults(page);
  assert.equal((await page.textContent('#gmap-title')).trim(), 'Spin Hunt');
  assert.equal((await page.textContent('#gmap-campaign')).trim(), 'Level 1 of 200');
  await page.click('#gmap-back');
  await page.waitForSelector('#intro:not(.hidden)');
  noErrors(page);
  await page.context().close();
});

test('level map: one header line, groups of ten by number, finish plaque and endless', async () => {
  const page = await open(browser, srv.url);
  await gmap(page, 'spin', 34, stars(33));
  assert.match(await page.textContent('#gmap-campaign'), /of 200/);
  assert.equal((await page.textContent('#gmap-campaign')).trim(), 'Level 34 of 200');
  assert.doesNotMatch(await page.textContent('#gmap'), /Zone|Leaf|Stem| h left/);
  assert.equal(await page.locator('#gmap-finish').count(), 1);
  assert.match(await page.textContent('#gmap-finish'), /Level 200 · Campaign complete/);
  assert.match(await page.textContent('[data-gstage="3"] .stage-head'), /^Levels 31 to 40\s*\d+ of 30 stars$/);
  assert.equal(await page.locator('#gmap .sh-chip, #gmap .sh-chev, #gmap .gate').count(), 0, 'no chips, arrows or gate labels');
  assert.match(await page.textContent('[data-gstage="19"]'), /Levels 191 to 200\s*Locked/);
  assert.equal(await page.locator('.lvl.current').count(), 1);
  assert.match(await page.textContent('.lvl[data-glevel="40"]'), /Boss/);
  assert.ok(await page.locator('.lvl[data-glevel="35"]').isDisabled());
  // 6.0 (DESIGN-v6 §6.4): the current ten are open; the ones before open with a tap; the ones after are locked
  assert.equal(await page.isVisible('.lvl[data-glevel="34"]'), true);
  assert.equal(await page.isVisible('.lvl[data-glevel="5"]'), false);
  assert.equal(await page.getAttribute('[data-gstage="0"] .stage-head', 'aria-expanded'), 'false');
  await page.click('[data-gstage="0"] .stage-head');
  assert.equal(await page.getAttribute('[data-gstage="0"] .stage-head', 'aria-expanded'), 'true');
  assert.equal(await page.isVisible('.lvl[data-glevel="5"]'), true);
  await page.click('[data-gstage="0"] .stage-head');
  assert.equal(await page.isVisible('.lvl[data-glevel="5"]'), false);
  assert.equal(await page.locator('[data-gstage="4"] button').count(), 0, 'a locked ten does not open');
  assert.equal(await page.locator('.lvl[data-glevel="33"] .lvl-stars .ic').count(), 3, 'three drawn stars');
  // level buttons sit at least 8 px apart at 360 wide
  await page.setViewportSize({ width: 360, height: 800 });
  await gmap(page, 'spin', 34, stars(33));
  const gaps = await page.$$eval('[data-gstage="3"] .lvl', (els) => {
    const rs = els.map((e) => e.getBoundingClientRect()), out = [];
    for (const a of rs) for (const b of rs) if (a !== b && Math.abs(a.top - b.top) < 4 && b.left > a.left) out.push(b.left - a.right);
    return out;
  });
  assert.ok(gaps.length && Math.min(...gaps) >= 7.5, `closest neighbours ${Math.min(...gaps)} px`);
  // past the campaign end
  await gmap(page, 'spin', 201, stars(200, 3));
  assert.ok(await page.locator('#gmap-list >> text=Endless').count());
  assert.ok(await page.locator('.lvl[data-glevel="201"].current').count());
  assert.match(await page.getAttribute('#gmap-finish', 'class'), /done/);
  assert.match(await page.textContent('[data-gstage="19"] .stage-head'), /Levels 191 to 200\s*30 of 30 stars/);
  // taps open the intro
  await page.click('.lvl[data-glevel="201"]');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-level'), /201/);
  noErrors(page);
  await page.context().close();
});

test('opening the map at level 87 scrolls the current node into view', async () => {
  const page = await open(browser, srv.url);
  await gmap(page, 'sum', 87, stars(86));
  const inView = await page.evaluate(() => {
    const n = document.querySelector('.lvl.current').getBoundingClientRect();
    const l = document.querySelector('#gmap-list').getBoundingClientRect();
    return n.top >= l.top && n.bottom <= l.bottom;
  });
  assert.ok(inView, 'current node visible');
  noErrors(page);
  await page.context().close();
});

test('nodes are at least 44×44 at 320×568', async () => {
  const page = await openAt(320, 568);
  await gmap(page, 'spin', 34, stars(33));
  for (const k of [0, 1, 2]) await page.click(`[data-gstage="${k}"] .stage-head`);
  const sizes = await page.$$eval('#gmap-list .lvl', (els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height]));
  assert.ok(sizes.length >= 20);
  for (const [w, h] of sizes) assert.ok(w >= 44 && h >= 44, `node ${w}×${h}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  noErrors(page);
  await page.context().close();
});

test('ten levels are one row at 1024×1366, two rows of five on phones', async () => {
  const rows = async (page) => page.$$eval('[data-gstage="0"] .lvl', (els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size);
  const wide = await openAt(1024, 1366);
  await gmap(wide, 'glow', 5, stars(4));
  assert.equal(await rows(wide), 1);
  noErrors(wide);
  await wide.context().close();
  const phone = await openAt(390, 844);
  await gmap(phone, 'glow', 5, stars(4));
  assert.equal(await rows(phone), 2);
  // both rows run left to right: level 6 sits under level 1, level 10 under level 5
  const x = (n) => phone.evaluate((n) => Math.round(document.querySelector(`.lvl[data-glevel="${n}"]`).getBoundingClientRect().left), n);
  assert.ok(Math.abs((await x(6)) - (await x(1))) < 2);
  assert.ok(Math.abs((await x(10)) - (await x(5))) < 2);
  noErrors(phone);
  await phone.context().close();
});
