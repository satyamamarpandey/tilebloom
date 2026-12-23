// Shell acceptance (DESIGN-v3 §11 WP1, DESIGN-v5 §2.6): responsive shell, the three-tab bar,
// sheet modal, targets, display settings, themes, settings persistence, back navigation and chrome
// without emoji.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, BROWSER, FRESH, beginGame, passSpin, openSettings, closeWhatsNew, APP_VERSION } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const VIEWPORTS = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [640, 360], [844, 390], [768, 1024], [1024, 1366]];
const VETERAN = {
  tutorialDone: true, level: 37, xp: 5200, v3: { warm: true, seenVersion: APP_VERSION, prefs: { clock: 'on', clockAsked: true } }, stars: { 1: 3, 2: 2, 3: 3 }, best: { turtle: 300, sprout: 95 },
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
  await closeWhatsNew(page);
  return page;
}
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const settle = (page) => page.waitForTimeout(260); // screen enter animation (200 ms)

// Every visible element of the open screen (plus the tab bar and an open modal): its visible part
// (clipped by scrolling ancestors) must stay inside the viewport horizontally, and every visible
// button / link / input / select must be at least 44×44.
function audit() {
  const vw = innerWidth;
  const sheet = document.querySelector('#howto:not(.hidden)');
  const roots = sheet ? [sheet] : [document.querySelector('.screen:not(.hidden)'), document.querySelector('#tabbar:not(.hidden)'), document.querySelector('#modal:not(.hidden)')].filter(Boolean);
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
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) off.push(`${name(el)} scrolls sideways ${el.scrollWidth}/${el.clientWidth}`);
      if (rt - l <= 0) continue; // scrolled fully out of its container
      if (l < -1 || rt > vw + 1) off.push(`${name(el)} x[${Math.round(l)},${Math.round(rt)}]`);
      const keyOk = el.matches('.lock-key') && r.width >= 25.5 && r.height >= 39.5; // Letter Lock keyboard (§6.1)
      if (el.matches('button, a, input, select') && !el.matches('.vh') && !keyOk && (r.width < 43.5 || r.height < 43.5)) small.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
  }
  return { off, small, doc: document.documentElement.scrollWidth > vw + 1 };
}

const quit = (p) => p.evaluate(() => { const T = window.__tilebloom; if (T.shell.state.phase === 'play') { T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); } T.howto.close(); T.show('home'); });
const SCREENS = {
  home: (p) => p.evaluate(() => window.__tilebloom.show('home')),
  stats: (p) => p.click('#btn-stats'),
  trophies: (p) => p.evaluate(() => window.__tilebloom.show('trophies')),
  settings: (p) => p.evaluate(() => window.__tilebloom.show('settings')),
  intro: async (p) => { await quit(p); await p.evaluate(() => { const T = window.__tilebloom; T.startGame('spin', 1); T.howto.close(true); }); },
  howto: (p) => p.evaluate(() => window.__tilebloom.howto.open('vine')),
  'play-vine': async (p) => { await quit(p); await beginGame(p, 'vine', 1); },
  'play-sum': async (p) => { await quit(p); await beginGame(p, 'sum', 120); },
  modal: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('settings-more')); await p.click('#btn-reset'); },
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
        if (id === 'modal') await page.locator('#m-actions .btn', { hasText: 'Keep my progress' }).click();
      }
      noErrors(page);
      await page.context().close();
    }
  });
}

test('tab bar: Today, Games, Me at the bottom, a 72 px rail at the left on a phone held sideways; only on the tabbed screens', async () => {
  for (const vp of [[390, 844], [844, 390], [1024, 1366], [768, 1024]]) {
    const page = await open(vp);
    assert.equal(await page.locator('#tabbar .tab').count(), 3);
    assert.deepEqual(await page.$$eval('#tabbar .tab-label', (els) => els.map((e) => e.textContent.trim())), ['Today', 'Games', 'Me']);
    for (const [btn, screen] of [['#btn-stats', 'stats'], ['#tab-games', 'games'], ['#tab-home', 'home']]) {
      await page.click(btn);
      assert.ok(await page.isVisible(`#${screen}`), `${btn} shows #${screen}`);
      assert.ok(await page.isVisible('#tabbar'), `tab bar on ${screen}`);
      assert.equal(await page.getAttribute(btn, 'aria-current'), 'page');
      assert.equal(await page.locator('#tabbar [aria-current="page"]').count(), 1);
    }
    const box = await page.locator('#tabbar').boundingBox();
    const home = await page.locator('#home').boundingBox();
    if (vp[1] <= 560) { // DESIGN-v6 §4: the rail
      assert.ok(box.x <= 0.5 && Math.abs(box.width - 72) <= 1 && box.height >= vp[1] - 1, `rail ${JSON.stringify(box)}`);
      assert.ok(home.x >= box.x + box.width - 1 && home.y + home.height >= vp[1] - 1, 'the screen is beside the rail, down to the bottom');
    } else {
      assert.ok(box.width > box.height, `bar at ${vp.join('×')}`);
      assert.ok(box.y + box.height >= vp[1] - 1, 'at the bottom');
      assert.ok(box.height >= 71.5, `72 high (${box.height})`);
      // content never sits under the bar
      assert.ok(home.y + home.height <= box.y + 1);
    }
    for (const go of [
      () => openSettings(page),
      () => page.evaluate(() => window.__tilebloom.show('trophies')),
      () => page.evaluate(() => { window.__tilebloom.startGame('spin', 1); window.__tilebloom.howto.close(true); }),
      () => page.evaluate(() => window.__tilebloom.shell.begin()),
    ]) {
      await go();
      assert.equal(await page.isVisible('#tabbar'), false, 'no tab bar off the top-level screens');
    }
    noErrors(page);
    await page.context().close();
  }
});

test('display settings: text size segments and high contrast live on <html>; body class untouched', async () => {
  const page = await open([390, 844]);
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  await page.evaluate(() => window.__tilebloom.show('settings'));
  assert.equal(await page.locator('.seg[data-seg=textSize] [role=radio]').count(), 3, 'Normal, Large, Extra large');
  await page.click('.seg[data-seg=textSize] [data-v=xl]');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl', 'applies at once');
  assert.equal(await page.inputValue('select[data-set=textSize]'), 'xl', 'the hidden select follows');
  assert.equal(await page.getAttribute('.seg[data-seg=textSize] [data-v=xl]', 'aria-checked'), 'true');
  await page.check('input[data-set=highContrast]');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.contrast), 'high');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  const fs = await page.evaluate(() => getComputedStyle(document.querySelector('#settings .setting')).fontSize);
  assert.equal(fs, '23.4px', 'text size scales the type tokens (18 px × 1.3)');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl', 'persists after a reload');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.contrast), 'high');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  // XL text at 320×568: settings still has no horizontal overflow
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => window.__tilebloom.show('settings'));
  assert.equal(await page.getAttribute('.seg[data-seg=textSize] [data-v=xl]', 'aria-checked'), 'true');
  await settle(page);
  assert.deepEqual((await page.evaluate(audit)).off, []);
  noErrors(page);
  await page.context().close();
});

// ---- 6.0 appearance (DESIGN-v6 §4)
const look = (page) => page.evaluate(() => ({
  theme: document.documentElement.dataset.theme, app: document.documentElement.dataset.appearance,
  bg: getComputedStyle(document.body).backgroundColor, meta: document.querySelector('meta[name="theme-color"]').content.toUpperCase(),
  scheme: getComputedStyle(document.documentElement).colorScheme,
}));
const LIGHT = { theme: 'light', bg: 'rgb(245, 242, 234)', meta: '#F5F2EA', scheme: 'light' };
const DARK = { theme: 'dark', bg: 'rgb(14, 17, 22)', meta: '#0E1116', scheme: 'dark' };

test('appearance: Auto follows the device while the app is open; Light and Dark hold and persist', async () => {
  const page = await open([360, 640]);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  assert.deepEqual(await look(page), { ...LIGHT, app: 'auto' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  assert.deepEqual(await look(page), { ...DARK, app: 'auto' });
  await page.evaluate(() => window.__tilebloom.setAppearance('light'));
  assert.deepEqual(await look(page), { ...LIGHT, app: 'light' }, 'Light on a dark device');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.deepEqual(await look(page), { ...LIGHT, app: 'light' }, 'kept after a reload');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => window.__tilebloom.setAppearance('dark'));
  assert.deepEqual(await look(page), { ...DARK, app: 'dark' }, 'Dark on a light device');
  noErrors(page);
  await page.context().close();
});

test('appearance: the right colours are set before the first paint (no flash)', async () => {
  const page = await open([360, 640]);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => window.__tilebloom.setAppearance('dark'));
  // stop the app's script: what is left is the inline script in <head>
  await page.route('**/js/app.js*', (r) => r.abort());
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), DARK.bg);
  await page.context().close();
});

test('6.0: an old save on the default colour opens in cobalt once; Jade picked afterwards stays', async () => {
  const page = await open([360, 640], { ...FRESH, settings: { theme: 'jade' } });
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  await page.evaluate(() => window.__tilebloom.show('settings'));
  await page.click('#theme-swatches .swatch[data-swatch="jade"]');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  noErrors(page);
  await page.context().close();
});

test('theme picker: named swatches, unlock hint, swatches set the theme', async () => {
  const page = await open([360, 640]);
  await page.evaluate(() => window.__tilebloom.show('settings'));
  assert.equal((await page.textContent('select[data-set=theme] option[value=lavender]')).trim(), 'Lavender · locked');
  assert.match(await page.textContent('#theme-hint'), /^Lavender opens at rank 5$/);
  assert.equal(await page.locator('#theme-swatches .swatch').count(), 9);
  assert.equal((await page.textContent('#theme-swatches .swatch[data-swatch="night"] .sw-name')).trim(), 'Night');
  assert.equal(await page.getAttribute('#theme-swatches', 'aria-label'), 'Colour');
  assert.match(await page.getAttribute('#theme-swatches .swatch[data-swatch="lavender"]', 'aria-label'), /rank 5/i);
  assert.equal(await page.locator('#theme-swatches .swatch[data-swatch="lavender"] .sw-dot .ic').count(), 1, 'a lock in the disc');
  await page.click('#theme-swatches .swatch[data-swatch="lavender"]', { force: true }); // aria-disabled, still tappable: explains the rule
  assert.match(await page.textContent('#toast'), /Lavender opens at rank 5/);
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  await page.click('#theme-swatches .swatch[data-swatch="night"]');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-night');
  assert.equal(await page.inputValue('select[data-set=theme]'), 'night');
  assert.equal(await page.getAttribute('#theme-swatches .swatch[data-swatch="night"]', 'aria-checked'), 'true');
  noErrors(page);
  await page.context().close();
});

test('a theme set from Settings survives a reload and a backup restore (theme-lavender)', async () => {
  const page = await open([390, 844], { ...FRESH, xp: 900 }); // player level 5+
  await page.evaluate(() => window.__tilebloom.show('settings'));
  await page.click('#theme-swatches .swatch[data-swatch="lavender"]');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-lavender');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-lavender');
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.click('#btn-export');
  await page.waitForSelector('#backup-code', { state: 'visible' });
  const code = await page.inputValue('#backup-code');
  await page.click('#btn-reset');
  await page.locator('#m-actions .btn', { hasText: 'Reset' }).click();
  await page.locator('#m-actions .btn', { hasText: 'Erase everything' }).click();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.click('#btn-import');
  await page.fill('#import-code', code);
  await page.click('#import-check');
  await page.click('#import-replace');
  await Promise.all([page.waitForEvent('load'), page.click('#import-confirm')]);
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-lavender');
  noErrors(page);
  await page.context().close();
});

test('settings persist and reset clears progress', async () => {
  const page = await open([390, 844], { ...FRESH, xp: 400, games: { spin: { level: 6, stars: { 1: 3 }, best: {}, plays: 5, top: [] } } });
  await openSettings(page);
  await page.uncheck('input[data-set=sound]');
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.uncheck('input[data-set=adaptive]');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await openSettings(page);
  assert.equal(await page.isChecked('input[data-set=sound]'), false);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  assert.equal(await page.isChecked('input[data-set=adaptive]'), false);
  await page.click('#btn-reset');
  await page.locator('#m-actions .btn', { hasText: 'Reset' }).click();
  await page.locator('#m-actions .btn', { hasText: 'Erase everything' }).click();
  await page.waitForSelector('#home:not(.hidden)');
  const d = await page.evaluate(() => window.__tilebloom.data);
  assert.equal(d.xp || 0, 0);
  assert.equal(d.games.spin.level, 1);
  await openSettings(page);
  assert.equal(await page.isChecked('input[data-set=sound]'), true);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  assert.equal(await page.isChecked('input[data-set=adaptive]'), true);
  noErrors(page);
  await page.context().close();
});

test('back navigation (Android back button / Escape)', async () => {
  const page = await open([390, 844]);
  await page.click('#btn-stats');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#home'), true);
  await page.evaluate(() => window.__tilebloom.show('trophies'));
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#stats'), true, 'All trophies goes back to Me');
  await page.click('#stats .to-settings');
  assert.equal(await page.isVisible('#settings'), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#stats'), true, 'Settings goes back to Me');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#home'), true);
  // an intro goes back Home; play pauses and asks to leave, back again leaves
  await page.evaluate(() => { window.__tilebloom.startGame('glow', 1); window.__tilebloom.howto.close(true); });
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#home'), true);
  await beginGame(page, 'glow', 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#pause'), true, 'back during play pauses');
  assert.equal((await page.textContent('#m-title')).trim(), 'Leave this game?', 'and asks first');
  await page.keyboard.press('Escape'); // Back on the question leaves
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.isVisible('#modal'), false);
  assert.equal(await page.isVisible('#pause'), false);
  noErrors(page);
  await page.context().close();
});

test('chrome uses SVG icons, no emoji: Today, Games, Me, intro, play, results, how-to', async () => {
  const page = await open([390, 844]);
  const ascii = /^[\x20-\x7E·’…✓★☆×÷−]*$/;
  const check = async (where, sel) => {
    const texts = await page.$$eval(sel, (els) => els.filter((e) => e.getClientRects().length).map((e) => [e.id || e.className, e.textContent.replace(/\s+/g, ' ').trim()]));
    assert.ok(texts.length, `${where}: buttons found`);
    for (const [id, t] of texts) assert.match(t, ascii, `${where} ${id}: "${t}"`);
  };
  await check('home', '#home button, #tabbar button');
  assert.ok(await page.locator('#home svg.ic, #home .ic-slot svg').count() >= 3);
  await page.click('#tab-games');
  await check('games', '#games button');
  await page.click('#btn-stats');
  await check('me', '#stats button');
  await page.evaluate(() => { window.__tilebloom.startGame('spin', 1); window.__tilebloom.howto.close(true); });
  await check('intro', '#intro button');
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await check('play', '#play .hud button');
  await page.evaluate(() => window.__tilebloom.howto.open('spin'));
  await check('how-to', '#howto button');
  await page.evaluate(() => window.__tilebloom.howto.close());
  await passSpin(page, 1);
  await check('results', '#results button');
  // toast sits at the top on play screens (H15)
  await page.evaluate(() => { window.__tilebloom.show('play'); const t = document.querySelector('#toast'); t.textContent = 'x'; t.classList.add('show'); });
  const tb = await page.locator('#toast').boundingBox();
  assert.ok(tb.y < 200, `toast at y ${tb.y}`);
  noErrors(page);
  await page.context().close();
});
