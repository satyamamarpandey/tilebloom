// Play flow (DESIGN-v5 §2.6.4–2.6.6, WP4): results with Details and one banner, no toast on results,
// the simple intro, and the three-row HUD that never overlaps the stage.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, FRESH, veteranSave, passSpin, failSpin, skipSequence, beginGame, openIntro } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const noErrors = (page) => assert.deepEqual(page.errors || [], [], 'no console/page errors');

const inView = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el || el.hidden) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5;
}, sel);

test('results at 320×568: title, stars, one sentence and the accent button without scrolling; Details holds the numbers', async () => {
  const page = await openAt(browser, srv.url, [320, 568]);
  await passSpin(page, 1);
  await skipSequence(page);
  for (const sel of ['#r-title', '#r-stars', '#r-line', '#r-next']) assert.ok(await inView(page, sel), `${sel} is on screen`);
  assert.match(await page.textContent('#r-title'), /^Level 1 done!$/);
  assert.match(await page.textContent('#r-stars-n'), /^[1-3] of 3 stars$/);
  assert.match(await page.textContent('#sr-live'), /^Level 1 done! [1-3] of 3 stars\.$/, 'the live region says the result');
  assert.equal(await page.locator('#results .btn.primary:visible').count(), 1, 'one accent button');
  // Details: closed by default, opens in place with the score and the game's stats
  assert.equal(await page.getAttribute('#r-more', 'aria-expanded'), 'false');
  assert.equal(await page.isVisible('#r-details'), false);
  await page.click('#r-more');
  assert.equal(await page.getAttribute('#r-more', 'aria-expanded'), 'true');
  assert.ok(await page.isVisible('#r-score'));
  assert.ok(await page.locator('#r-stats .well').count() >= 1, 'the stat pairs');
  assert.match(await page.textContent('#r-xp-label'), /points/);
  assert.ok(await page.isVisible('#r-levels'), 'All levels');
  await page.click('#r-more');
  assert.equal(await page.isVisible('#r-details'), false);
  noErrors(page);
  await page.context().close();
});

test('a trophy is a banner inside the card, never a toast over results', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await passSpin(page, 1); // the first 3-star clear earns a trophy for a new player
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#toasts > *').count(), 0, 'no toast on results');
  const banner = await page.evaluate(() => { const b = document.querySelector('#r-banner'); return b.hidden ? null : b.textContent.trim(); });
  if (banner) assert.match(banner, /^New (game|trophy|rank)/);
  noErrors(page);
  await page.context().close();
});

test('a fail: a bar with words, no percent sign, Try again with How to play', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await beginGame(page, 'sum', 3);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer');
  const ans = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.trial().answer);
  await page.click(`.ans:not([data-v="${ans}"])`);
  assert.match(await page.textContent('#sr-live'), /^(2 hearts left\. Not quite\.|Not quite\. 2 hearts left\.)$/, 'a slip is said in words');
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); });
  await failSpin(page, 3);
  await skipSequence(page);
  assert.ok(await page.isVisible('#r-progress'));
  const text = await page.textContent('#results');
  assert.ok(!/\d\s*%/.test(text), 'no percentages');
  assert.match(await page.textContent('#r-title'), /^(Time ran out|Not this time|So close!)$/);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  assert.ok(await page.isVisible('#r-help'));
  assert.equal(await page.isVisible('#r-skip'), false, 'no skip outside a stage');
  noErrors(page);
  await page.context().close();
});

test('intro: name, "Level N of 200" and Start; no wells', async () => {
  const page = await openAt(browser, srv.url, [360, 800], veteranSave());
  await openIntro(page, 'glow', 41);
  assert.equal((await page.textContent('#intro-name')).trim(), 'Glow Grid');
  assert.match(await page.textContent('#intro-level'), /^Level 41 of 200/);
  for (const sel of ['#intro-best', '#intro-goal', '#intro-skill', '#intro-stage']) assert.equal(await page.isVisible(sel), false, `${sel} hidden`);
  assert.ok(await page.locator('#intro-new .ic-wrap').count() <= 1, 'at most one New line');
  assert.ok(await inView(page, '#intro-start'));
  noErrors(page);
  await page.context().close();
});

// The HUD (three rows) stays above the stage at every size and text size.
const SIZES = [[320, 568], [360, 800], [412, 915], [640, 360], [800, 1280]];
for (const textSize of ['m', 'xl']) {
  test(`the HUD never overlaps the stage (text ${textSize})`, async () => {
    const bad = [];
    for (const vp of SIZES) {
      const page = await openAt(browser, srv.url, vp, FRESH, { textSize });
      for (const id of ['sum', 'glow', 'vine']) {
        await beginGame(page, id, 12);
        const r = await page.evaluate(() => {
          const st = document.querySelector('#p-stage').getBoundingClientRect();
          const hits = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
          const rows = [...document.querySelectorAll('#play .hud-row')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
          return { overlap: rows.some((h) => hits(h, st)), hudRight: Math.max(...rows.map((h) => h.right)) };
        });
        if (r.overlap) bad.push(`${id} ${vp.join('×')}: a HUD row overlaps the stage`);
        if (r.hudRight > vp[0] + 0.5) bad.push(`${id} ${vp.join('×')}: HUD wider than the screen`);
        await page.evaluate(() => { const T = window.__tilebloom; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); });
      }
      noErrors(page);
      await page.context().close();
    }
    assert.deepEqual(bad, []);
  });
}
