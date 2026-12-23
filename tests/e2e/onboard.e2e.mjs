// First launch (DESIGN-v6 §6.1): one welcome page, then the 20-second Spin Hunt warm-up as the
// first win. Every tap lands at the drawn centre of its target; the whole path is counted.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, openAt } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const T = (page, fn, arg) => page.evaluate(fn, arg);

// The drawn centre of the element, checked with elementFromPoint; counts as one action.
async function tapDrawn(page, sel, counter) {
  const p = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { ok: false, why: 'missing' };
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const at = document.elementFromPoint(x, y);
    const inView = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    return { ok: !!at && (at === el || el.contains(at)) && inView, x, y, why: at ? at.tagName + '.' + String(at.className.baseVal ?? at.className) : 'nothing' };
  }, sel);
  assert.ok(p.ok, `${sel}: drawn and tappable without scrolling (${p.why})`);
  if (counter) counter.n++;
  await page.touchscreen.tap(p.x, p.y);
}
// no part of the visible UI needs scrolling: the document and every visible screen fit
const noScroll = (page, where) => page.evaluate(() => {
  const se = document.scrollingElement;
  const scr = document.querySelector('.screen:not(.hidden)');
  const sheet = document.querySelector('#onboard:not(.hidden) .ob-sheet');
  return { doc: se.scrollHeight - se.clientHeight, screen: scr ? scr.scrollHeight - scr.clientHeight : 0, sheet: sheet ? sheet.getBoundingClientRect().bottom - innerHeight : 0 };
}).then((r) => assert.ok(r.doc <= 1 && r.sheet <= 1, `${where}: no scrolling needed ${JSON.stringify(r)}`));

for (const size of [[320, 568], [390, 844]]) {
  test(`fresh install at ${size.join('×')}: welcome sheet → warm-up → "Warm-up done" in at most 12 taps`, async () => {
    const page = await openAt(browser, srv.url, size, null);
    const taps = { n: 0 };
    await page.waitForSelector('#onboard:not(.hidden)');
    assert.equal(await page.getAttribute('#onboard', 'role'), 'dialog');
    assert.match(await page.textContent('#onboard'), /Brain Games/);
    await noScroll(page, 'welcome page');
    assert.deepEqual(await page.$$eval('#onboard button', (b) => b.map((x) => x.textContent.trim())), ['Play'], 'one button');
    assert.deepEqual(await page.evaluate(() => { const o = document.querySelector('#onboard').getBoundingClientRect(), s = document.querySelector('#onboard .ob-sheet'); return [o.width, o.height, s.scrollHeight - s.clientHeight]; }), [...size, 0], 'the whole page, nothing to scroll');
    await tapDrawn(page, '#ob-start', taps);
    await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'practice' && window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
    assert.equal(await page.isVisible('#onboard'), false);
    assert.equal(await page.isVisible('#howto'), false, 'no how-to sheet in the warm-up');
    await noScroll(page, 'warm-up');
    const N = await T(page, () => window.__tilebloom.shell.state.spec.N);
    assert.equal(N, 5, 'five tokens');
    for (let k = 1; k <= N; k++) {
      await page.evaluate((k) => { document.querySelectorAll('[data-e2e]').forEach((e) => e.removeAttribute('data-e2e')); document.querySelector(`#spin-svg .spin-tok.spin-solid[data-n="${k}"] .spin-disk`).setAttribute('data-e2e', '1'); }, k);
      // the disc moves: measure and tap in one go, then check the tap counted
      const p = await page.evaluate(() => { const r = document.querySelector('[data-e2e]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      taps.n++;
      await page.touchscreen.tap(p.x, p.y);
      await page.waitForFunction((k) => { const d = window.__tilebloom.shell.state.handle?.debug; return !d || d.found() >= k; }, k, { timeout: 2000 });
    }
    await page.waitForSelector('#pdone:not(.hidden)', { timeout: 5000 });
    assert.equal((await page.textContent('#pd-title')).trim(), 'Warm-up done');
    assert.ok(taps.n <= 12, `${taps.n} taps to the first win`);
    const v3 = await T(page, () => window.__tilebloom.data.v3);
    assert.deepEqual([v3.warm, v3.onboarded], [true, true]);
    // then stage 1
    await tapDrawn(page, '#pd-go');
    // 5.2: stage 1 game 1 starts without an intro card (its how-to, or Ready)
    await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
    assert.equal(await page.isVisible('#intro'), false);
    assert.deepEqual(await T(page, () => [window.__tilebloom.data.v3.trail.stage, window.__tilebloom.shell.state.slot]), [1, 0]);
    await page.reload();
    await page.waitForSelector('#home:not(.hidden)');
    await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#onboard'), false, 'not shown again');
    assert.equal(await page.isVisible('#modal'), false, 'fresh install: no what’s-new sheet');
    noErrors(page);
    await page.context().close();
  });
}

test('Android back or Escape on the welcome page lands on Today with a clickable Play that starts stage 1', async () => {
  const page = await openAt(browser, srv.url, [320, 568], null);
  await page.waitForSelector('#onboard:not(.hidden)');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#onboard'), false);
  const v3 = await T(page, () => window.__tilebloom.data.v3);
  assert.deepEqual([v3.onboarded, v3.warm], [true, true]);
  assert.equal((await page.textContent('#bt-label')).trim(), 'Play');
  await tapDrawn(page, '#btn-today');
  // 5.2: the first play opens the how-to straight away (no intro card)
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await page.isVisible('#intro'), false);
  assert.deepEqual(await T(page, () => [window.__tilebloom.data.v3.trail.stage, window.__tilebloom.shell.state.slot, window.__tilebloom.shell.state.gameId]), [1, 0, 'spin']);
  noErrors(page);
  await page.context().close();
});

test('never shown to existing players; Settings replays the warm-up only', async () => {
  for (const seed of [{ tutorialDone: true }, { level: 5, xp: 0 }, { games: { spin: { level: 2, plays: 1 } } }, { xp: 120 }]) {
    const page = await open(browser, srv.url, 'Pixel 7', { seed });
    await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#onboard'), false, JSON.stringify(seed));
    noErrors(page);
    await page.context().close();
  }
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { xp: 120 } });
  // an older save sees the one-time What's new sheet first; close it
  await page.waitForSelector('#modal:not(.hidden)');
  await page.click('#m-actions .btn');
  await page.waitForSelector('#modal', { state: 'hidden' });
  await T(page, () => window.__tilebloom.show('settings-more'));
  await page.click('#btn-tour');
  await page.waitForSelector('#onboard:not(.hidden)');
  await page.click('#ob-start');
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'practice', null, { timeout: 5000 });
  assert.equal(await T(page, () => window.__tilebloom.data.xp), 120, 'a replay records nothing yet');
  noErrors(page);
  await page.context().close();
});
