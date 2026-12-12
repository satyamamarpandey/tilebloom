// WP3: Journey screen and path level maps (DESIGN-v3 §3.2, §3.3, §11 WP3 acceptance).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open } from './harness.mjs';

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

test('journey tab: totals, twelve campaign cards, Open map', async () => {
  const page = await open(browser, srv.url);
  await page.click('#tab-journey');
  await page.waitForSelector('#journey:not(.hidden)');
  const total = await page.textContent('#journey-total');
  assert.match(total, /4,100/);
  assert.match(total, /410/);
  assert.match(total, /0 of 4,100 levels · 0 of 410 stages/);
  assert.match(total, /about 390 hours/);
  assert.equal(await page.locator('[id^="jc-"]').count(), 12);
  for (const id of ['mahjong', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'zen']) assert.equal(await page.locator(`#jc-${id}`).count(), 1, id);
  assert.match(await page.textContent('#jc-spin'), /Level 1 of 200/);
  assert.match(await page.textContent('#jc-spin'), /Stage 1 of 20: Seed/);
  assert.match(await page.textContent('#jc-spin'), /about 4 h left/);
  assert.match(await page.textContent('#jc-ink'), /Finish Mind Trail stage 2 to unlock/);
  assert.match(await page.textContent('#jc-ink'), /Play Mind Trail/);
  await page.click('#jc-spin >> text=Open map');
  await page.waitForSelector('#gmap:not(.hidden)');
  assert.match(await page.textContent('#gmap-title'), /Spin Hunt levels/);
  // Mahjong opens #levels
  await page.evaluate(() => window.__tilebloom.show('journey'));
  await page.click('#jc-mahjong >> text=Open map');
  await page.waitForSelector('#levels:not(.hidden) .lvl.current');
  noErrors(page);
  await page.context().close();
});

test('journey shows progress, completion and endless', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate((s) => {
    const t = window.__tilebloom;
    t.data.games.spin.level = 201; t.data.games.spin.stars = s;
    t.data.level = 21; t.data.stars = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 1]));
    t.show('journey');
  }, stars(200));
  const total = await page.textContent('#journey-total');
  assert.match(total, /220 of 4,100 levels · 22 of 410 stages/);
  const spin = await page.textContent('#jc-spin');
  assert.match(spin, /Complete · playing endless/);
  assert.match(spin, /Endless · Level 201/);
  assert.doesNotMatch(spin, /left/);
  assert.match(await page.textContent('#jc-mahjong'), /Chapter 2 of 100: Jade River/);
  noErrors(page);
  await page.context().close();
});

test('focus map: campaign strip, stages, finish plaque and endless', async () => {
  const page = await open(browser, srv.url);
  await gmap(page, 'spin', 34, stars(33));
  assert.match(await page.textContent('#gmap-campaign'), /of 200/);
  assert.match(await page.textContent('#gmap-campaign'), /Stage 4 of 20/);
  assert.equal(await page.locator('#gmap-finish').count(), 1);
  assert.match(await page.textContent('#gmap-finish'), /Level 200 · Campaign complete/);
  assert.match(await page.textContent('[data-gstage="3"] .stage-head'), /Stage 4 · Leaf/);
  assert.match(await page.textContent('[data-gstage="3"] .stage-head'), /Current/);
  assert.match(await page.textContent('[data-gstage="19"]'), /Master's Garden/);
  assert.equal(await page.locator('.lvl.current').count(), 1);
  assert.match(await page.textContent('.lvl[data-glevel="40"] small'), /Boss/);
  assert.ok(await page.locator('.lvl[data-glevel="35"]').isDisabled());
  // old completed stages start collapsed and open on tap
  assert.equal(await page.locator('.lvl[data-glevel="5"]').count(), 0);
  await page.click('[data-gstage="0"] .stage-head');
  assert.equal(await page.locator('.lvl[data-glevel="5"]').count(), 1);
  // past the campaign end
  await gmap(page, 'spin', 201, stars(200, 3));
  assert.ok(await page.locator('#gmap-list >> text=Endless').count());
  assert.ok(await page.locator('.lvl[data-glevel="201"].current').count());
  assert.match(await page.getAttribute('#gmap-finish', 'class'), /done/);
  assert.match(await page.textContent('[data-gstage="19"] .stage-head'), /Perfect/);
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
  const sizes = await page.$$eval('#gmap-list .lvl', (els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height]));
  assert.ok(sizes.length >= 20);
  for (const [w, h] of sizes) assert.ok(w >= 44 && h >= 44, `node ${w}×${h}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  await page.evaluate(() => window.__tilebloom.show('levels'));
  const mj = await page.$$eval('#levels-list .lvl', (els) => els.map((e) => e.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  assert.equal(mj.length, 20);
  for (const s of mj) assert.ok(s >= 44, `mahjong node ${s}`);
  noErrors(page);
  await page.context().close();
});

test('a stage is one row of 10 at 1024×1366, a serpentine of 5 on phones', async () => {
  const rows = async (page) => page.$$eval('[data-gstage="0"] .lvl', (els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size);
  const wide = await openAt(1024, 1366);
  await gmap(wide, 'glow', 5, stars(4));
  assert.equal(await rows(wide), 1);
  noErrors(wide);
  await wide.context().close();
  const phone = await openAt(390, 844);
  await gmap(phone, 'glow', 5, stars(4));
  assert.equal(await rows(phone), 2);
  // serpentine: level 6 sits under level 5 (right edge), level 10 under level 1
  const x = (n) => phone.evaluate((n) => Math.round(document.querySelector(`.lvl[data-glevel="${n}"]`).getBoundingClientRect().left), n);
  assert.ok(Math.abs((await x(6)) - (await x(5))) < 12);
  assert.ok(Math.abs((await x(10)) - (await x(1))) < 12);
  // the connector is drawn
  assert.ok(await phone.locator('[data-gstage="0"] .path-line path.pl-done').count());
  noErrors(phone);
  await phone.context().close();
});

test('mahjong map: journeys, chapters, finish plaque', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => { const d = window.__tilebloom.data; d.level = 36; d.stars = { 1: 3, 2: 2 }; });
  await page.click('#btn-levels');
  await page.waitForSelector('#levels .lvl.current');
  assert.match(await page.textContent('#levels-list .jm-strip'), /35 of 2,000 · Chapter 2 of 100 · Journey I of V/);
  assert.match(await page.textContent('#levels-list'), /Journey V/);
  assert.equal(await page.locator('#levels-finish').count(), 1);
  assert.equal(await page.locator('[data-chapter]').count(), 5);
  assert.equal(await page.locator('.lvl.current b').textContent(), '36');
  // the first chapter opens on tap, locked chapters do not
  await page.click('[data-chapter="0"] .stage-head');
  assert.equal(await page.locator('.lvl[data-level="1"]').count(), 1);
  assert.equal(await page.getAttribute('[data-chapter="3"] .stage-head', 'aria-disabled'), 'true');
  await page.click('[data-chapter="3"] .stage-head', { force: true });
  assert.equal(await page.locator('.lvl[data-level="61"]').count(), 0);
  noErrors(page);
  await page.context().close();
});
