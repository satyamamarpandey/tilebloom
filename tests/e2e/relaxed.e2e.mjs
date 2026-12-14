// Relaxed and Timed (DESIGN-v5 §2.8, WP6): a new save plays with no clock anywhere; Spin Hunt has
// five hearts instead; a save with plays keeps the clock and is asked once; the setting lives in
// Settings and on the pause sheet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame, APP_VERSION, dbg } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const noErrors = (page) => assert.deepEqual(page.errors || [], [], 'no console/page errors');

const RELAXED = { tutorialDone: true, v3: { warm: true, coached: true, seenVersion: APP_VERSION, prefs: { clock: 'off' } } };
const GAMES = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink', 'drift', 'path', 'stones', 'forge', 'odd', 'piece', 'twin', 'nextup', 'chain'];

test('Relaxed: no clock in any game, and a level left alone for 20 s is still running', async () => {
  const pages = [];
  for (const id of GAMES) {
    const page = await openAt(browser, srv.url, [360, 800], RELAXED);
    await beginGame(page, id, 30);
    const r = await page.evaluate(() => ({
      untimed: !!window.__tilebloom.shell.state.spec.untimed,
      clock: !!document.querySelector('#play .p-clock') && getComputedStyle(document.querySelector('#play .p-clock')).display !== 'none',
      html: document.documentElement.dataset.clock,
    }));
    assert.deepEqual(r, { untimed: true, clock: false, html: 'off' }, id);
    pages.push([id, page]);
  }
  await pages[0][1].waitForTimeout(20000);
  for (const [id, page] of pages) {
    assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.phase), 'play', `${id} still running after 20 s`);
    noErrors(page);
    await page.context().close();
  }
});

test('Relaxed Spin Hunt: five hearts; the fifth wrong tap ends the level', async () => {
  const page = await openAt(browser, srv.url, [360, 800], RELAXED);
  await beginGame(page, 'spin', 5);
  assert.equal(await page.locator('#p-lives .life:not(.lost)').count(), 5);
  for (let k = 0; k < 5; k++) {
    const p = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; const o = d.order(); return d.pos(o[o.length - 1]); });
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(80);
    if (k < 4) assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.phase), 'play', `after ${k + 1} wrong taps`);
  }
  await page.waitForSelector('#results:not(.hidden)');
  assert.equal((await page.textContent('#r-title')).trim(), 'Not this time');
  noErrors(page);
  await page.context().close();
});

test('Relaxed stars come from slips: a clean Glow Grid run is 3 stars', async () => {
  const page = await openAt(browser, srv.url, [360, 800], RELAXED);
  await beginGame(page, 'glow', 4);
  for (let guard = 0; guard < 300 && (await page.evaluate(() => window.__tilebloom.shell.state.phase)) === 'play'; guard++) {
    if ((await dbg(page, 'd.phase()')) === 'recall') {
      for (const i of await dbg(page, 'd.pattern()')) await page.evaluate((i) => window.__tilebloom.shell.state.handle.debug.cellEl(i).click(), i);
    }
    await page.waitForTimeout(80);
  }
  await page.waitForSelector('#results:not(.hidden)');
  const r = await page.evaluate(() => ({ q: window.__tilebloom.shell.state.result.q, stars: window.__tilebloom.shell.state.summary.stars }));
  assert.deepEqual(r, { q: 0.85, stars: 3 });
  noErrors(page);
  await page.context().close();
});

test('a save with plays keeps Timed and is asked once; Settings and the pause sheet switch the style', async () => {
  // a 4.0 save with plays: on the clock, not asked yet
  const vet = { tutorialDone: true, xp: 900, games: { spin: { level: 6, stars: { 1: 3 }, best: {}, plays: 5, top: [] } }, v3: { warm: true, coached: true, seenVersion: APP_VERSION, prefs: { clock: 'on', clockAsked: false } } };
  const page = await openAt(browser, srv.url, [360, 800], vet);
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal((await page.textContent('#m-title')).trim(), 'New: Relaxed mode');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.clock), 'on', 'kept the clock until asked');
  await page.click('#m-actions .btn:last-child'); // Keep the clock
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible('#modal'), false, 'asked once');
  // Settings: Relaxed
  await page.evaluate(() => window.__tilebloom.show('settings'));
  assert.equal(await page.getAttribute('#set-style [data-v="on"]', 'aria-checked'), 'true');
  await page.click('#set-style [data-v="off"]');
  assert.equal(await page.getAttribute('html', 'data-clock'), 'off');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.clock), 'off');
  // pause sheet: Timed, after a confirm, restarts the level on the clock
  await beginGame(page, 'sum', 2);
  assert.equal(await page.evaluate(() => !!window.__tilebloom.shell.state.spec.untimed), true);
  await page.evaluate(() => window.__tilebloom.shell.pause());
  assert.equal(await page.getAttribute('#pause-style [data-v="off"]', 'aria-checked'), 'true');
  await page.click('#pause-style [data-v="on"]');
  await page.click('#m-actions .btn:first-child'); // Start again
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  assert.equal(await page.evaluate(() => !!window.__tilebloom.shell.state.spec.untimed), false);
  assert.equal(await page.getAttribute('html', 'data-clock'), 'on');
  noErrors(page);
  await page.context().close();
});

test('the daily word is always Relaxed', async () => {
  const page = await openAt(browser, srv.url, [360, 800]); // FRESH plays Timed
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.openDaily(); if (T.howto.isOpen()) T.howto.close(true); });
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase) && window.__tilebloom.shell.state.mode === 'daily');
  assert.equal(await page.evaluate(() => !!window.__tilebloom.shell.state.spec.untimed), true);
  noErrors(page);
  await page.context().close();
});
