// WP6 viewport matrix (DESIGN-v3 §11 WP6): the audit's screen list (AUDIT-v3 §6) plus Journey,
// Trophies, the onboarding cards and the backup sheet, at the ten audit viewports. For every state:
// no horizontal document overflow, no visible element outside the viewport horizontally, no visible
// interactive element under 44×44 (Mahjong tiles, Zen hexes and Spin tokens have their own rules),
// no clipped single-line text outside .clip-ok, the primary button fully inside the viewport on
// intro, results, workout complete, pause and onboarding, and no page errors.
// The same matrix runs with Extra large text at 320×568 and 390×844, and with high contrast on.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, VIEWPORTS, STATES, ONBOARD_STATES, auditPage, veteranSave, FRESH } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

// states shown with the fresh save too (empty states, first results, onboarding)
const FRESH_STATES = ['home', 'home-bottom', 'journey', 'trophies', 'stats', 'intro-spin1', 'results-pass', 'wdone'];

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

test('XL text: hub, intro and results have no clipped text at 320×568 (§1.2)', async () => {
  const page = await openAt(browser, srv.url, [320, 568], veteranSave(), { textSize: 'xl' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.text), 'xl');
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
  const clipped = () => page.evaluate(() => [...document.querySelectorAll('.screen:not(.hidden) *')]
    .filter((el) => el.getClientRects().length && el.getBoundingClientRect().width > 2 && !el.closest('.clip-ok, svg, #board, #hunt-svg') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible' && !['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
    .map((el) => `${el.tagName}#${el.id}.${el.className}`));
  assert.deepEqual(await clipped(), [], 'hub');
  await STATES.intro.run(page); await page.waitForTimeout(300);
  assert.deepEqual(await clipped(), [], 'intro');
  await STATES['results-pass'].run(page); await page.waitForTimeout(300);
  assert.deepEqual(await clipped(), [], 'results');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('reduced motion: no confetti, and no running animation over 150 ms on results (§1.5)', async () => {
  const page = await openAt(browser, srv.url, [390, 844], { ...FRESH, settings: { reduceMotion: true } });
  assert.equal(await page.evaluate(() => document.body.className), 'theme-jade reduce-motion');
  await page.evaluate(() => { const T = window.__tilebloom; T.data.saved = null; T.startMahjong('level', { level: 3 }); });
  await page.evaluate(() => { const { G } = window.__tilebloom; while (G.game.remaining > 2) G.game.match(...(G.game.solveFirstMove(4000, 2000) || G.game.matches()[0])); const [a, b] = G.game.matches()[0]; for (const i of [a, b]) document.querySelector(`.tile[data-i="${i}"]`).click(); });
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#confetti i:not(.spark)').length), 0, 'no confetti under reduced motion');
  await page.evaluate(() => document.querySelector('#m-actions .btn:last-child').click());
  await STATES['results-pass'].run(page);
  await page.waitForTimeout(100);
  const long = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().duration || 0) > 150).map((a) => a.animationName || a.constructor.name));
  assert.deepEqual(long, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('confetti is capped at 60 pieces', async () => {
  const page = await openAt(browser, srv.url, [390, 844], FRESH);
  await page.evaluate(() => { const T = window.__tilebloom; T.data.saved = null; T.startMahjong('level', { level: 3 }); });
  await page.evaluate(() => { const { G } = window.__tilebloom; while (G.game.remaining > 2) G.game.match(...(G.game.solveFirstMove(4000, 2000) || G.game.matches()[0])); const [a, b] = G.game.matches()[0]; for (const i of [a, b]) document.querySelector(`.tile[data-i="${i}"]`).click(); });
  await page.waitForSelector('#modal:not(.hidden)');
  const n = await page.evaluate(() => document.querySelectorAll('#confetti i:not(.spark)').length);
  assert.ok(n > 0 && n <= 60, `confetti pieces ${n}`);
  await page.context().close();
});
