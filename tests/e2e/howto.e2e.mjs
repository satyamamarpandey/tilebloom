// How-to sheet (DESIGN-v4 §4): the "i" buttons, the first-play auto-open, the clock frozen while the
// sheet is open, swipes, reduced motion, Escape / back, the pause row, and Glow Grid's round replay.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, FRESH, tapEl, dbg } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const T = (page, fn, arg) => page.evaluate(fn, arg);
const seed = (extra = {}) => ({ ...FRESH, settings: { sound: false, haptics: false, ...(extra.settings || {}) } });
const sheetOpen = (page) => page.isVisible('#howto');
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.screen')).map((a) => a.finished.catch(() => {}))));

// 5.2 (DESIGN-v5.2 §2.8): a first play is the how-to, then Play → Ready → play. No intro card; four
// taps from the row (row, Next, Next, Play). Later plays: the row goes straight to Ready (one tap).
test('first play: the how-to at once, no intro card, Play on its last page → Ready; four taps; later one', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await page.click('#tab-games');
  let taps = 0;
  await page.click('.gcard[data-game="glow"]'); taps++;
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await page.isVisible('#intro'), false, 'no intro card on a first play');
  assert.match(await page.textContent('#ht-title'), /Glow Grid/);
  assert.equal(await page.isVisible('#ht-again'), false);
  assert.equal(await page.isVisible('#ht-prev'), false, 'no Back on the first page');
  const steps = 3;
  assert.equal((await page.textContent('#ht-count')).trim(), '1 of 3');
  for (let k = 1; k < steps; k++) {
    assert.equal((await page.textContent('#ht-next')).trim(), 'Next');
    await tapEl(page, '#ht-next'); taps++;
    assert.equal((await page.textContent('#ht-count')).trim(), `${k + 1} of 3`);
    assert.equal(await page.isVisible('#ht-prev'), true, 'Back from page 2');
  }
  assert.equal((await page.textContent('#ht-next')).trim(), 'Play');
  assert.equal((await page.textContent('#ht-show')).trim(), 'Try a practice round');
  assert.ok(await page.isVisible('#ht-show'));
  await tapEl(page, '#ht-next'); taps++;
  assert.equal(taps, 4, 'row, Next, Next, Play');
  assert.equal(await sheetOpen(page), false);
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  assert.equal(await page.isVisible('#intro'), false);
  assert.equal(await T(page, () => window.__tilebloom.data.v3.help.seen.glow), true);
  // second time: one tap, no sheet, no intro
  await T(page, () => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.show('games'); });
  await page.click('.gcard[data-game="glow"]');
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  assert.equal(await sheetOpen(page), false);
  assert.equal(await page.isVisible('#intro'), false);
  noErrors(page);
  await page.context().close();
});

test('first play: Close goes back where the player was; Try a practice round starts the practice', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await page.click('#tab-games');
  await page.click('.gcard[data-game="spin"]');
  await page.waitForSelector('#howto:not(.hidden)');
  await tapEl(page, '#ht-close');
  assert.equal(await sheetOpen(page), false);
  assert.ok(await page.isVisible('#games'), 'still on Games');
  await T(page, () => { window.__tilebloom.data.v3.help.seen = {}; });
  await page.click('.gcard[data-game="glow"]');
  await page.waitForSelector('#howto:not(.hidden)');
  while ((await page.textContent('#ht-next')).trim() !== 'Play') await tapEl(page, '#ht-next');
  await tapEl(page, '#ht-show');
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'practice');
  noErrors(page);
  await page.context().close();
});

test('"i" on the intro opens the sheet; Escape and the close button shut it', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await T(page, () => { window.__tilebloom.startGame('vine', 1); window.__tilebloom.howto.close(true); });
  await page.waitForSelector('#intro:not(.hidden)');
  await settle(page);
  await tapEl(page, '#intro-help');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.match(await page.textContent('#ht-title'), /Letter Lock/);
  await page.keyboard.press('Escape');
  assert.equal(await sheetOpen(page), false);
  assert.ok(await page.isVisible('#intro'), 'Escape closes only the sheet');
  await tapEl(page, '#intro-help');
  await page.waitForSelector('#howto:not(.hidden)');
  await tapEl(page, '#ht-close');
  assert.equal(await sheetOpen(page), false);
  // the Android back button (native.js routes it to the same handler)
  await tapEl(page, '#intro-help');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await T(page, () => window.__tilebloom.howto.back()), true);
  assert.equal(await sheetOpen(page), false);
  noErrors(page);
  await page.context().close();
});

test('"i" during play freezes the clock; play resumes after Ready', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await T(page, () => { const T = window.__tilebloom; T.startGame('spin', 1); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await page.waitForTimeout(300);
  await tapEl(page, '#p-help');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await T(page, () => window.__tilebloom.shell.state.phase), 'paused');
  const t1 = await T(page, () => window.__tilebloom.shell.clockNow());
  const left1 = await dbg(page, 'd.timeLeft()');
  await page.waitForTimeout(600);
  assert.equal(await T(page, () => window.__tilebloom.shell.clockNow()), t1, 'clock frozen');
  assert.equal(await dbg(page, 'd.timeLeft()'), left1, 'time left frozen');
  await tapEl(page, '#ht-close');
  await page.waitForSelector('#p-ready:not(.hidden)');
  assert.equal(await T(page, () => window.__tilebloom.shell.state.phase), 'ready');
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 3000 });
  await page.waitForTimeout(300);
  assert.ok(await T(page, () => window.__tilebloom.shell.clockNow()) > t1, 'clock runs again');
  noErrors(page);
  await page.context().close();
});

test('the pause sheet has a How to play row', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await T(page, () => { const T = window.__tilebloom; T.startGame('sum', 1); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await T(page, () => window.__tilebloom.shell.pause());
  await page.waitForSelector('#pause:not(.hidden)');
  await tapEl(page, '#pause-help');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.match(await page.textContent('#ht-title'), /Math Rush/);
  assert.equal(await page.isVisible('#pause'), false);
  await tapEl(page, '#ht-close');
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 3000 });
  noErrors(page);
  await page.context().close();
});

test('swipes move between steps; the Next and Back buttons too', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await T(page, () => window.__tilebloom.howto.open('spin'));
  await page.waitForSelector('#howto:not(.hidden)');
  const step = () => T(page, () => window.__tilebloom.howto.current().step);
  const n = await T(page, () => window.__tilebloom.howto.current().steps);
  assert.ok(n >= 2, 'Spin Hunt has at least two steps');
  const box = await page.locator('#ht-art').boundingBox();
  const y = box.y + box.height / 2;
  const swipe = async (from, to) => { await page.mouse.move(from, y); await page.mouse.down(); await page.mouse.move((from + to) / 2, y); await page.mouse.move(to, y); await page.mouse.up(); };
  await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2); // left: next
  assert.equal(await step(), 1);
  await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8); // right: back
  assert.equal(await step(), 0);
  await tapEl(page, '#ht-next');
  assert.equal(await step(), 1);
  await tapEl(page, '#ht-prev');
  assert.equal(await step(), 0);
  noErrors(page);
  await page.context().close();
});

test('reduced motion shows static art', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed({ settings: { reduceMotion: true } }) });
  await T(page, () => window.__tilebloom.howto.open('glow'));
  await page.waitForSelector('#howto:not(.hidden)');
  const r = await T(page, () => {
    const art = document.querySelector('#ht-art');
    const running = art.getAnimations({ subtree: true }).filter((a) => a.playState === 'running');
    return { still: art.classList.contains('still'), frames: art.querySelectorAll('.ht-frame').length, running: running.length };
  });
  assert.ok(r.still, 'still class');
  assert.equal(r.frames, 1, 'one frame');
  assert.equal(r.running, 0, 'nothing animates');
  noErrors(page);
  await page.context().close();
});

test('Glow Grid: help during the show restarts the round', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: seed() });
  await T(page, () => { const T = window.__tilebloom; T.startGame('glow', 1); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'show', null, { timeout: 5000 });
  const round = await dbg(page, 'd.round()');
  await tapEl(page, '#p-help');
  await page.waitForSelector('#howto:not(.hidden)');
  await tapEl(page, '#ht-close');
  // the same round starts again from its show
  await page.waitForFunction(() => ['ready', 'show'].includes(window.__tilebloom.shell.state.handle?.debug.phase()), null, { timeout: 3000 });
  assert.equal(await dbg(page, 'd.round()'), round);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'show', null, { timeout: 5000 });
  assert.ok(await page.locator('#p-stage .glow-cell.glow-lit').count() > 0, 'the pattern shows again');
  noErrors(page);
  await page.context().close();
});

test('two fails in a row reopen the how-to before the next try', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...seed(), v3: { warm: true, coached: true, help: { seen: { spin: true }, auto: {}, repeat: {} } } } });
  for (let k = 0; k < 2; k++) {
    await T(page, () => { const T = window.__tilebloom; T.startGame('spin', 1); T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
    await dbg(page, 'd.setTimeLeft(0.05)');
    await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  }
  await page.waitForTimeout(400);
  await tapEl(page, '#r-next'); // Try again
  await page.waitForSelector('#howto:not(.hidden)');
  assert.ok(await page.isVisible('#ht-again'));
  assert.match(await page.textContent('#ht-again'), /Let’s look at this one again/);
  await tapEl(page, '#ht-close');
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase), null, { timeout: 3000 });
  noErrors(page);
  await page.context().close();
});
