// Viewport matrix (DESIGN-v3 §11 WP6, DESIGN-v4 §8.3): Home, Me, All trophies, settings, intro,
// how-to, play (incl. Letter Lock), pause, results, stage complete, the welcome sheet and the backup
// sheet, at the ten audit viewports. For every state:
// no horizontal document overflow, no visible element outside the viewport horizontally, no visible
// interactive element under 44×44 (Spin tokens and Letter Lock keys have their own rules),
// no clipped single-line text outside .clip-ok, the primary button fully inside the viewport on
// intro, results, workout complete, pause and onboarding, and no page errors.
// The same matrix runs with Extra large text at 320×568 and 390×844, and with high contrast on.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, VIEWPORTS, STATES, ONBOARD_STATES, auditPage, veteranSave, FRESH, passSpin, gamesReady } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

// states shown with the fresh save too (empty states, first results, onboarding)
const FRESH_STATES = ['home', 'home-bottom', 'games', 'trophies', 'stats', 'intro-spin1', 'howto', 'results-pass', 'wdone'];

async function runMatrix(vp, opts = {}) {
  const problems = [];
  const plan = [
    ['veteran', veteranSave(), Object.entries(STATES)],
    ['fresh', FRESH, Object.entries(STATES).filter(([n]) => FRESH_STATES.includes(n))],
    ['empty', null, Object.entries(ONBOARD_STATES)],
  ];
  for (const [saveName, seed, states] of plan) {
    const page = await openAt(browser, srv.url, vp, seed, opts);
    for (const [name, st] of states) {
      const where = `${saveName} ${name} at ${vp.join('×')}${opts.textSize ? ' (XL text)' : ''}${opts.highContrast ? ' (high contrast)' : ''}`;
      try {
        // a clean start for every state: same seed, reloaded app
        await page.evaluate(() => localStorage.clear());
        await page.goto(srv.url);
        await page.waitForSelector('#home:not(.hidden)');
        await gamesReady(page);
        if (seed === null) await page.waitForSelector('#onboard:not(.hidden)');
        await st.run(page);
        await page.waitForTimeout(320); // screen enter animation (200 ms)
        const a = await page.evaluate(auditPage, st.primary || null);
        if (a.doc) problems.push(`${where}: document scrolls sideways`);
        for (const o of a.off) problems.push(`${where}: off-screen ${o}`);
        for (const s of a.small) problems.push(`${where}: small target ${s}`);
        for (const c of a.clipped) problems.push(`${where}: clipped text ${c}`);
        if (a.primary && !(a.primary.visible && a.primary.inside)) problems.push(`${where}: primary ${st.primary} not fully visible ${JSON.stringify(a.primary.box)}`);
      } catch (e) { problems.push(`${where}: ${e.message.split('\n')[0]}`); }
      if (page.errors.length) { problems.push(`${where}: page errors ${page.errors.join(' | ')}`); page.errors.length = 0; }
    }
    await page.context().close();
  }
  return problems;
}

for (const vp of VIEWPORTS) {
  test(`v3 matrix at ${vp[0]}×${vp[1]}`, async () => {
    assert.deepEqual(await runMatrix(vp), []);
  });
}
for (const vp of [[320, 568], [390, 844]]) {
  test(`v3 matrix with Extra large text at ${vp[0]}×${vp[1]}`, async () => {
    assert.deepEqual(await runMatrix(vp, { textSize: 'xl' }), []);
  });
}
for (const vp of [[320, 568], [844, 390]]) {
  test(`v3 matrix with high contrast at ${vp[0]}×${vp[1]}`, async () => {
    assert.deepEqual(await runMatrix(vp, { highContrast: true }), []);
  });
}

test('XL text: Home, intro, results, how-to and Letter Lock have no clipped text at 320×568 (§1.2)', async () => {
  const page = await openAt(browser, srv.url, [320, 568], veteranSave(), { textSize: 'xl' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  const clipped = (root = '.screen:not(.hidden)') => page.evaluate((root) => [...document.querySelectorAll(`${root} *`)]
    .filter((el) => el.getClientRects().length && el.getBoundingClientRect().width > 2 && !el.closest('.clip-ok, svg') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible' && !['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
    .map((el) => `${el.tagName}#${el.id}.${el.className}`), root);
  assert.deepEqual(await clipped(), [], 'home');
  await STATES.intro.run(page); await page.waitForTimeout(300);
  assert.deepEqual(await clipped(), [], 'intro');
  await STATES.howto.run(page); await page.waitForTimeout(300);
  assert.deepEqual(await clipped('#howto'), [], 'how-to');
  await page.evaluate(() => window.__tilebloom.howto.close());
  for (const level of [1, 120]) {
    await STATES['play-vine'].run(page);
    await page.evaluate((level) => { const T = window.__tilebloom; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); T.startGame('vine', level); T.howto.close(true); T.shell.begin(); }, level);
    await page.waitForTimeout(300);
    assert.deepEqual(await clipped(), [], `Letter Lock level ${level}`);
    const a = await page.evaluate(auditPage, null);
    assert.deepEqual([a.off, a.small, a.doc], [[], [], false], `Letter Lock level ${level} audit`);
  }
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); });
  await STATES['results-pass'].run(page); await page.waitForTimeout(300);
  assert.deepEqual(await clipped(), [], 'results');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('reduced motion: no confetti, and no running animation over 150 ms on results (§1.5)', async () => {
  const page = await openAt(browser, srv.url, [390, 844], { ...FRESH, settings: { reduceMotion: true } });
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt reduce-motion');
  await passSpin(page, 1);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#confetti i:not(.spark)').length), 0, 'no confetti under reduced motion');
  await STATES['results-pass'].run(page);
  await page.waitForTimeout(100);
  const long = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().duration || 0) > 150).map((a) => a.animationName || a.constructor.name));
  assert.deepEqual(long, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('6.0: a pass shows no confetti (the layer stays empty from the pass through the results)', async () => {
  const page = await openAt(browser, srv.url, [390, 844], FRESH);
  await page.evaluate(() => {
    window.__pieces = 0;
    new MutationObserver((l) => { for (const m of l) window.__pieces += m.addedNodes.length; }).observe(document.getElementById('confetti'), { childList: true, subtree: true });
  });
  await passSpin(page, 1);
  await page.waitForTimeout(2500);
  assert.equal(await page.evaluate(() => window.__pieces), 0);
  assert.equal(await page.evaluate(() => document.getElementById('confetti').childElementCount), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
