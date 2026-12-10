// WP1 acceptance (DESIGN-v3 §11 WP1): responsive shell, tab bar / rail, sheet modal, targets,
// display settings, Zen Hunt auto-zoom, Mahjong/Zen chrome without emoji.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, tapTile, BROWSER } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const VIEWPORTS = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [640, 360], [844, 390], [768, 1024], [1024, 1366]];
const FRESH = { tutorialDone: true };
const VETERAN = {
  tutorialDone: true, level: 37, xp: 5200, stars: { 1: 3, 2: 2, 3: 3 }, best: { turtle: 300, sprout: 95 },
  stats: { played: 40, won: 36, matches: 2000, streak: 3, lastDaily: null },
  streak: { count: 23, best: 23, last: null, freezes: 1, days: {} }, hunt: { level: 12, best: { 1: 140 } },
  games: { spin: { level: 34, stars: { 1: 3 }, best: {}, plays: 40, top: [] }, glow: { level: 27, stars: {}, best: {}, plays: 30, top: [] } },
};

async function open(vp, seed = FRESH) {
  const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: 1, hasTouch: true, ...(BROWSER === 'chromium' ? { isMobile: true } : {}) });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.addInitScript((s) => { if (!localStorage.getItem('tilebloom.v1')) localStorage.setItem('tilebloom.v1', JSON.stringify(s)); }, seed);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const settle = (page) => page.waitForTimeout(260); // screen enter animation (200 ms)

// Every visible element of the open screen (plus the tab bar and an open modal): its visible part
// (clipped by scrolling ancestors) must stay inside the viewport horizontally, and every visible
// button / link / input / select must be at least 44×44.
function audit() {
  const vw = innerWidth;
  const roots = [document.querySelector('.screen:not(.hidden)'), document.querySelector('#tabbar:not(.hidden)'), document.querySelector('#modal:not(.hidden)')].filter(Boolean);
  const off = [], small = [];
  const visible = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  for (const root of roots) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let l = r.left, rt = r.right;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const ar = a.getBoundingClientRect(); l = Math.max(l, ar.left); rt = Math.min(rt, ar.right); }
      }
      // a scroll container that scrolls sideways hides overflow instead of fixing it (zoomed boards excepted)
      const cs = getComputedStyle(el);
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && !el.matches('#board-wrap, #hunt-wrap') && el.scrollWidth > el.clientWidth + 1) off.push(`${name(el)} scrolls sideways ${el.scrollWidth}/${el.clientWidth}`);
      if (rt - l <= 0) continue; // scrolled fully out of its container
      if (l < -1 || rt > vw + 1) off.push(`${name(el)} x[${Math.round(l)},${Math.round(rt)}]`);
      if (el.matches('button, a, input, select') && !el.closest('#hunt-svg, #board') && (r.width < 43.5 || r.height < 43.5)) small.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
  }
  return { off, small, doc: document.documentElement.scrollWidth > vw + 1 };
}

const SCREENS = {
  home: (p) => p.evaluate(() => window.__tilebloom.show('home')),
  journey: (p) => p.click('#tab-journey'),
  trophies: (p) => p.click('#tab-trophies'),
  stats: (p) => p.click('#btn-stats'),
  settings: (p) => p.evaluate(() => window.__tilebloom.show('settings')),
  boards: (p) => p.evaluate(() => window.__tilebloom.show('boards')),
  levels: (p) => p.evaluate(() => window.__tilebloom.show('levels')),
  game: (p) => p.evaluate(() => { window.__tilebloom.data.saved = null; window.__tilebloom.startMahjong('free', { layoutId: 'turtle' }); }),
  hunt: (p) => p.evaluate(() => window.__tilebloom.startHunt(1)),
  modal: async (p) => { await p.evaluate(() => window.__tilebloom.show('settings')); await p.click('#btn-reset'); },
};

for (const vp of VIEWPORTS) {
  test(`${vp[0]}×${vp[1]}: nothing overflows horizontally, targets ≥ 44 px`, async () => {
    for (const [saveName, seed] of [['fresh', FRESH], ['veteran', VETERAN]]) {
      const page = await open(vp, seed);
      for (const [id, go] of Object.entries(SCREENS)) {
        await go(page);
        await settle(page);
        const r = await page.evaluate(audit);
        assert.deepEqual(r.off, [], `${saveName} ${id} at ${vp.join('×')}: off-screen`);
        assert.deepEqual(r.small, [], `${saveName} ${id} at ${vp.join('×')}: small targets`);
        assert.equal(r.doc, false, `${saveName} ${id}: document overflow`);
        if (id === 'settings') {
          const box = await page.locator('select[data-set=theme]').boundingBox();
          assert.ok(box.x + box.width <= vp[0], `theme select right edge ${box.x + box.width} (B1)`);
        }
        if (id === 'hunt') { // level 1 Zen Hunt fits the width at every viewport
          const hb = await page.locator('#hunt-svg').boundingBox();
          assert.ok(hb.width <= vp[0] + 1, `hunt svg ${hb.width}px wide at ${vp.join('×')}`);
        }
        if (id === 'modal') await page.locator('#m-actions .btn', { hasText: 'Cancel' }).click();
      }
      noErrors(page);
      await page.context().close();
    }
  });
}

test('640×360: the Mahjong win sheet scrolls, so Home is reachable (B2)', async () => {
  const page = await open([640, 360]);
  await page.evaluate(() => { const t = window.__tilebloom; t.data.level = 20; t.startMahjong('level', { level: 20 }); });
  await page.locator('#m-actions .btn', { hasText: 'ready' }).click();
  // clear all but one pair in the engine, then tap the last pair like a player
  const last = await page.evaluate(() => {
    const { G } = window.__tilebloom, g = G.game;
    while (g.remaining > 2) g.match(...(g.solveFirstMove(4000, 2000) || g.matches()[0]));
    G.els.forEach((el, i) => el.classList.toggle('gone', !g.present[i]));
    return g.matches()[0];
  });
  await tapTile(page, last[0]);
  await tapTile(page, last[1]);
  await page.waitForSelector('#modal:not(.hidden)');
  assert.match(await page.textContent('#m-body'), /Stage 2 of .* complete/);
  assert.match(await page.textContent('#m-body'), /Chapter complete/);
  assert.equal(await page.locator('#modal .card').evaluate((el) => el.classList.contains('sheet')), true);
  const home = page.locator('#m-actions .btn', { hasText: 'Home' });
  await home.scrollIntoViewIfNeeded();
  await home.click();
  assert.ok(await page.isVisible('#home'));
  noErrors(page);
  await page.context().close();
});

test('tab bar: visible only on the four top-level screens; switches screens; bar vs rail', async () => {
  for (const [vp, rail] of [[[390, 844], false], [[844, 390], true], [[1024, 1366], true], [[768, 1024], false]]) {
    const page = await open(vp);
    for (const [btn, screen] of [['#tab-journey', 'journey'], ['#tab-trophies', 'trophies'], ['#btn-stats', 'stats'], ['#tab-home', 'home']]) {
      await page.click(btn);
      assert.ok(await page.isVisible(`#${screen}`), `${btn} shows #${screen}`);
      assert.ok(await page.isVisible('#tabbar'), `tab bar on ${screen}`);
      assert.equal(await page.getAttribute(btn, 'aria-current'), 'page');
      assert.equal(await page.locator('#tabbar [aria-current="page"]').count(), 1);
    }
    const box = await page.locator('#tabbar').boundingBox();
    if (rail) assert.ok(box.height > box.width, `rail at ${vp.join('×')}`);
    else assert.ok(box.width > box.height, `bar at ${vp.join('×')}`);
    // content never sits under the bar / rail
    const home = await page.locator('#home').boundingBox();
    if (rail) assert.ok(home.x >= box.x + box.width - 1); else assert.ok(home.y + home.height <= box.y + 1);
    for (const go of [
      () => page.click('#btn-settings'),
      () => page.evaluate(() => window.__tilebloom.show('boards')),
      () => page.evaluate(() => window.__tilebloom.show('levels')),
      () => page.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'sprout' })),
      () => page.evaluate(() => window.__tilebloom.startHunt(1)),
      () => page.evaluate(() => window.__tilebloom.startGame('spin', 1)),
    ]) {
      await go();
      assert.equal(await page.isVisible('#tabbar'), false, 'no tab bar off the top-level screens');
    }
    noErrors(page);
    await page.context().close();
  }
});

test('display settings: text size and high contrast live on <html>; body class untouched', async () => {
  const page = await open([390, 844]);
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  await page.click('#btn-settings');
  await page.selectOption('select[data-set=textSize]', 'xl');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl');
  await page.check('input[data-set=highContrast]');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.contrast), 'high');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  const fs = await page.evaluate(() => getComputedStyle(document.querySelector('#settings .setting')).fontSize);
  assert.equal(fs, '20px', 'text size scales the type tokens');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.contrast), 'high');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  // XL text at 320×568: settings still has no horizontal overflow
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('#btn-settings');
  await settle(page);
  assert.deepEqual((await page.evaluate(audit)).off, []);
  noErrors(page);
  await page.context().close();
});

test('theme picker: short option labels, unlock hint, swatches set the theme', async () => {
  const page = await open([360, 640]);
  await page.click('#btn-settings');
  assert.equal((await page.textContent('select[data-set=theme] option[value=lavender]')).trim(), 'Lavender · locked');
  assert.match(await page.textContent('#theme-hint'), /Lavender unlocks at Mahjong level 15 or player level 5/);
  assert.equal(await page.locator('#theme-swatches .swatch').count(), 8);
  await page.click('#theme-swatches [data-swatch="lavender"]', { force: true }); // aria-disabled, still tappable: explains the rule
  assert.match(await page.textContent('#toast'), /Lavender unlocks/);
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  await page.click('#theme-swatches [data-swatch="night"]');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-night');
  assert.equal(await page.inputValue('select[data-set=theme]'), 'night');
  assert.equal(await page.getAttribute('#theme-swatches [data-swatch="night"]', 'aria-pressed'), 'true');
  noErrors(page);
  await page.context().close();
});

test('Zen Hunt opens zoomed when cells would be tiny (T5); Zoom toggles back to fit', async () => {
  const page = await open([320, 568]);
  await page.evaluate(() => window.__tilebloom.startHunt(12));
  const w = (await page.locator('.hex polygon').first().boundingBox()).width;
  assert.ok(w >= 34, `level 12 cell ${w}px`);
  assert.equal(await page.getAttribute('#h-zoom', 'aria-pressed'), 'true');
  await page.click('#h-zoom');
  const fit = await page.locator('#hunt-svg').boundingBox();
  assert.ok(fit.width <= 321, 'fit view inside the viewport');
  // level 1 stays unzoomed (cells ≥ 32 px)
  await page.evaluate(() => window.__tilebloom.startHunt(1));
  assert.equal(await page.getAttribute('#h-zoom', 'aria-pressed'), 'false');
  const c1 = (await page.locator('.hex polygon').first().boundingBox()).width;
  assert.ok(c1 >= 32, `level 1 cell ${c1}px`);
  noErrors(page);
  await page.context().close();
});

test('Mahjong remembers its zoom with the saved board', async () => {
  const page = await open([320, 568]);
  await page.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'turtle' }));
  assert.ok(await page.isVisible('#g-zoom'), 'zoom offered');
  await page.click('#g-zoom');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.saved.zoomed), true);
  await page.reload();
  await page.waitForSelector('#btn-continue:not([hidden])');
  await page.click('#btn-continue');
  assert.equal(await page.evaluate(() => window.__tilebloom.G.zoomed), true);
  assert.equal(await page.getAttribute('#g-zoom', 'aria-pressed'), 'true');
  const tw = await page.evaluate(() => document.querySelector('.tile').getBoundingClientRect().width);
  assert.ok(tw >= 34, `zoomed tile ${tw}px`);
  noErrors(page);
  await page.context().close();
});

test('Mahjong and Zen Hunt chrome use SVG icons, no emoji', async () => {
  const page = await open([390, 844]);
  const ascii = /^[\x20-\x7E]*$/;
  await page.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'turtle' }));
  const texts = await page.$$eval('#game .toolbar button, .topbar button, #home .chips button', (els) => els.map((e) => [e.id || e.className, e.textContent.trim()]));
  for (const [id, t] of texts) assert.match(t, ascii, `${id}: "${t}"`);
  assert.ok(await page.locator('#game .toolbar svg.ic').count() >= 3);
  await page.evaluate(() => window.__tilebloom.startHunt(1));
  for (const t of await page.$$eval('#hunt .toolbar button', (els) => els.map((e) => e.textContent.trim()))) assert.match(t, ascii);
  // toast sits at the top on play screens (H15)
  await page.evaluate(() => { const t = document.querySelector('#toast'); t.textContent = 'x'; t.classList.add('show'); });
  const tb = await page.locator('#toast').boundingBox();
  assert.ok(tb.y < 200, `toast at y ${tb.y}`);
  noErrors(page);
  await page.context().close();
});
