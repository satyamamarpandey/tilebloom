// Timed and "No timer" (DESIGN-v5 §2.8, WP6; 5.1): every game has a clock by default. The No timer
// switch (Settings only, an accessibility option) removes every clock; Spin Hunt then has five
// hearts. A 5.0 save on Relaxed is moved to Timed once and is never asked about it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame, APP_VERSION, dbg, FRESH } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const noErrors = (page) => assert.deepEqual(page.errors || [], [], 'no console/page errors');

const RELAXED = { tutorialDone: true, v3: { warm: true, coached: true, seenVersion: APP_VERSION, clock51: true, prefs: { clock: 'off' } } };
const GAMES = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink', 'drift', 'path', 'stones', 'forge', 'odd', 'piece', 'twin', 'nextup', 'chain'];

test('No timer: no clock in any game, and a level left alone for 20 s is still running', async () => {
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

test('No timer Spin Hunt: five hearts; the fifth wrong tap ends the level', async () => {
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
  assert.equal((await page.textContent('#r-title')).trim(), 'Out of lives');
  noErrors(page);
  await page.context().close();
});

test('No timer stars come from slips: a clean Glow Grid run is 3 stars', async () => {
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

test('5.1: a 5.0 save on Relaxed plays Timed, is not asked; No timer lives in Settings only', async () => {
  // a 5.0 save that chose Relaxed and has not had the 5.1 move yet
  const old = { tutorialDone: true, xp: 900, games: { spin: { level: 6, stars: { 1: 3 }, best: {}, plays: 5, top: [] } }, v3: { warm: true, coached: true, seenVersion: APP_VERSION, clock51: false, prefs: { clock: 'off', clockAsked: true } } };
  const page = await openAt(browser, srv.url, [360, 800], old);
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible('#modal'), false, 'no question about the clock');
  assert.deepEqual(await page.evaluate(() => [window.__tilebloom.data.v3.prefs.clock, window.__tilebloom.data.v3.clock51]), ['on', true]);
  assert.equal(await page.getAttribute('html', 'data-clock'), 'on');
  // Settings: the No timer switch is off; turning it on removes the clock, and it stays after a reload
  await page.evaluate(() => window.__tilebloom.show('settings'));
  assert.equal(await page.isChecked('[data-pref="notimer"]'), false);
  assert.match(await page.textContent('#set-notimer'), /Play without a clock.*For anyone who needs more time/s);
  await page.click('#set-notimer');
  assert.equal(await page.getAttribute('html', 'data-clock'), 'off');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.clock), 'off');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.clock), 'off', 'the move to Timed runs once');
  // the pause sheet has no play-style switch
  await beginGame(page, 'sum', 2);
  assert.equal(await page.evaluate(() => !!window.__tilebloom.shell.state.spec.untimed), true);
  await page.evaluate(() => window.__tilebloom.shell.pause());
  assert.equal(await page.locator('#pause [data-v="off"], #pause [data-v="on"]').count(), 0);
  // and back on: the next level has its clock again
  await page.evaluate(() => { window.__tilebloom.shell.resume(); window.__tilebloom.show('settings'); });
  await page.click('#set-notimer');
  assert.equal(await page.getAttribute('html', 'data-clock'), 'on');
  await beginGame(page, 'sum', 2);
  assert.equal(await page.evaluate(() => !!window.__tilebloom.shell.state.spec.untimed), false);
  noErrors(page);
  await page.context().close();
});

test('the daily word has a whole-puzzle clock (5.1); No timer removes it', async () => {
  const page = await openAt(browser, srv.url, [360, 800]); // FRESH plays Timed
  const openWord = async () => {
    await page.evaluate(() => { const T = window.__tilebloom; T.shell.openDaily(); if (T.howto.isOpen()) T.howto.close(true); });
    await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase) && window.__tilebloom.shell.state.mode === 'daily');
    return page.evaluate(() => ({ untimed: !!window.__tilebloom.shell.state.spec.untimed, timeMs: window.__tilebloom.shell.state.spec.timeMs }));
  };
  assert.deepEqual(await openWord(), { untimed: false, timeMs: 300000 });
  await page.evaluate(() => { window.__tilebloom.shell.pause(); window.__tilebloom.shell.setClock('off'); });
  assert.equal((await openWord()).untimed, true);
  noErrors(page);
  await page.context().close();
});

test('5.1: on the clock every game shows a running countdown in large digits; close to zero it says "s left" with a warning sign', async () => {
  for (const id of GAMES) {
    const page = await openAt(browser, srv.url, [360, 800]); // FRESH plays Timed
    await beginGame(page, id, 1);
    const r = await page.evaluate(() => {
      const row = document.querySelector('#play .p-clock'), secs = document.getElementById('p-timer-secs');
      const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || 1;
      return { untimed: !!window.__tilebloom.shell.state.spec.untimed, shown: !!row && getComputedStyle(row).display !== 'none' && row.getBoundingClientRect().height > 0,
        px: parseFloat(getComputedStyle(secs).fontSize) / fs, text: secs.textContent };
    });
    assert.equal(r.untimed, false, id);
    assert.ok(r.shown, `${id}: the clock row shows`);
    assert.ok(r.px >= 21.9, // 22 px since 6.0 (DESIGN-v6 §6.6)
      `${id}: digits ${r.px} px`);
    assert.match(r.text, /^(\d+ s|\d+:\d\d)$/, `${id}: "${r.text}"`);
    // it runs: the bar goes down within a few seconds (memory games first show their pattern)
    await page.waitForFunction(() => +document.getElementById('p-timer').getAttribute('aria-valuenow') < 100, null, { timeout: 20000 });
    noErrors(page);
    await page.context().close();
  }
  // close to zero: colour plus a shape (warning sign, ring) and words; the clock runs out into the fail flow
  const page = await openAt(browser, srv.url, [360, 800]);
  await beginGame(page, 'forge', 1);
  await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(8));
  await page.waitForFunction(() => document.querySelector('#play .p-clock').classList.contains('low'));
  const low = await page.evaluate(() => ({ text: document.getElementById('p-timer-secs').textContent, sign: document.querySelector('#play .p-clock-ic').innerHTML.includes('M12 4 3 19.5h18z') })); // icons.js: alert
  assert.match(low.text, /^\d s left$/);
  assert.equal(low.sign, true, 'the clock icon turns into a warning sign');
  await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(0.05));
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.result.passed), false);
  noErrors(page);
  await page.context().close();
});

test('5.1: the clock follows the pace: two misses in a row give 20% more time, two 3-star passes 8% less', async () => {
  for (const [pace, f] of [[{ shift: 0, fr: 2, wr: 0 }, 1.2], [{ shift: 0, fr: 0, wr: 2 }, 0.92]]) {
    const seed = { ...FRESH, games: { sum: { level: 5, stars: {}, best: {}, plays: 6, top: [] } }, v3: { ...FRESH.v3, pace: { sum: { ...pace, last: null } } } };
    const page = await openAt(browser, srv.url, [360, 800], seed);
    await beginGame(page, 'sum', 5);
    const r = await page.evaluate(() => { const T = window.__tilebloom, s = T.shell.state.spec; return { f: s.clockF, d: s.deadlineMs, plain: T.games.find((g) => g.id === 'sum').build(5, s.shift).deadlineMs }; });
    assert.equal(r.f, f);
    assert.ok(Math.abs(r.d - r.plain * f) < 1, `${r.d} vs ${r.plain} × ${f}`);
    noErrors(page);
    await page.context().close();
  }
});
