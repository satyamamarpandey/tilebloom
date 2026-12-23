// Trophies and badge toasts (DESIGN-v3 §11 WP4; DESIGN-v4 §3.4: a strip on Me, All trophies,
// retired trophies under Classic; quests are gone).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
async function tapAt(page, x, y) { if (page.useMouse) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); }

async function playTrials(page) {
  for (let guard = 0; guard < 200 && (await phase(page)) === 'play'; guard++) {
    const sel = await page.evaluate(() => {
      const el = window.__tilebloom.shell.state.handle?.debug.answerEl();
      if (!el) return null;
      el.setAttribute('data-e2e-answer', '1');
      return '[data-e2e-answer]';
    });
    if (sel) {
      const box = await page.locator(sel).boundingBox();
      await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
      await page.evaluate(() => document.querySelectorAll('[data-e2e-answer]').forEach((e) => e.removeAttribute('data-e2e-answer')));
    }
    await page.waitForTimeout(sel ? 60 : 120);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}
async function passSum(page) {
  await page.evaluate(() => { const T = window.__tilebloom; T.data.v3.trail = { stage: 2, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.startGame('sum', 1); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await playTrials(page);
}

test('Me: no quests; the calendar row opens the calendar; the trophies row has the active count', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  assert.equal(await page.locator('#quests, .quest').count(), 0);
  assert.match(await page.textContent('#me-cal-sub'), /No streak yet/);
  await page.click('#me-calendar');
  await page.waitForSelector('#calendar:not(.hidden)');
  assert.match(await page.textContent('#cal-streak'), /No streak yet/);
  await page.click('#cal-close');
  assert.ok(await page.isVisible('#me-trophies'));
  assert.equal((await page.textContent('#me-trophy-count')).trim(), '0 of 41');
  assert.ok(await page.isHidden('#tabbar .tab-count'));
  noErrors(page);
  await page.context().close();
});

test('a 3-star Math Rush pass shows the trophy as a banner, lists it in Details, and no toast covers results', async () => {
  const page = await open(browser, srv.url);
  await passSum(page);
  const r = await page.evaluate(() => window.__tilebloom.shell.state.summary);
  assert.equal(r.stars, 3, 'played for 3 stars');
  await page.waitForSelector('#r-banner:not([hidden])');
  assert.equal((await page.textContent('#r-banner')).trim(), 'New trophy: First Bloom');
  await page.click('#r-more');
  // 5.2: the banner says it; More has no badge chip
  assert.equal(await page.locator('#r-badges').count(), 0);
  assert.equal(await page.locator('#toasts > *').count(), 0, 'no toast on results (§2.6.6)');
  const hit = await page.evaluate(() => {
    const b = document.querySelector('#r-next').getBoundingClientRect();
    const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return el && (el.id === 'r-next' || !!el.closest('#r-next'));
  });
  assert.ok(hit, '#r-next is the element under its centre');
  await page.click('#r-next', { timeout: 2000 });
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id));
  const v3 = await page.evaluate(() => window.__tilebloom.data.v3);
  assert.equal(v3.sessions, 1);
  assert.equal(v3.playDays, 1);
  noErrors(page);
  await page.context().close();
});

test('trophies: first pass earns first-clear, 41 tiles, a count on Me before the visit and not after', async () => {
  const page = await open(browser, srv.url);
  await passSum(page);
  await page.click('#r-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isVisible('#tabbar .tab-count'), 'the count shows before the visit');
  assert.match(await page.textContent('#tabbar .tab-count'), /^\d+, \d+ new troph(y|ies)$/);
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  const earned = +(await page.textContent('#me-trophy-count')).trim().split(' of ')[0];
  assert.ok(earned >= 1, `${earned} earned`);
  assert.match(await page.textContent('#me-trophy-new'), /^\d+ new$/, 'the row says how many are new');
  await page.click('#me-trophies');
  await page.waitForSelector('#trophies:not(.hidden)');
  assert.equal(await page.locator('#trophy-grid .trophy').count(), 41);
  assert.equal(await page.locator('.t-classic').count(), 0, 'no Classic section without retired trophies');
  assert.match(await page.getAttribute('.trophy[data-ach="first-clear"]', 'class'), /\bearned\b/);
  assert.match(await page.getAttribute('.trophy[data-ach="streak-3"]', 'class'), /\blocked\b/);
  assert.match(await page.textContent('.trophy[data-ach="stars-50"]'), /3 \/ 50/);
  assert.match(await page.textContent('#trophy-count'), /^\d+ of 41$/);
  assert.ok(await page.isHidden('#tabbar .tab-count'), 'the count clears after the visit');
  // the tile opens a sheet with the description
  await page.click('.trophy[data-ach="streak-7"]');
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal(await page.textContent('#m-title'), 'One Week');
  assert.match(await page.textContent('#m-body'), /7-day/);
  await page.locator('#m-actions .btn').first().click();
  await page.click('#trophies-back');
  await page.waitForSelector('#stats:not(.hidden)');
  await page.click('#tab-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isHidden('#tabbar .tab-count'));
  // reload: seen state persists
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isHidden('#tabbar .tab-count'));
  noErrors(page);
  await page.context().close();
});

test('veteran save: silent badges on migration (no toasts), the count on Me shown; records filled; no Mahjong trophies granted', async () => {
  const ctxPage = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctxPage.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('tilebloom.v1')) return;
    const stars = {}; for (let n = 1; n <= 30; n++) stars[n] = 3;
    const g = { level: 31, stars, best: {}, plays: 33, top: [] };
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, level: 31, stars, xp: 3000, best: { turtle: 312 }, games: { glow: g },
      streak: { count: 3, best: 9, last: null, freezes: 0, days: {} } }));
  });
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  const v3 = await page.evaluate(() => window.__tilebloom.data.v3);
  assert.ok(v3.firstDay && v3.onboarded);
  for (const id of ['streak-7', 'first-clear', 'perfect-stage']) assert.ok(v3.ach[id], id);
  assert.equal(v3.ach['mj-20'], undefined, 'retired trophies are never granted');
  assert.equal(await page.locator('#toasts > *').count(), 0, 'no toasts for retroactive badges');
  assert.ok(await page.isVisible('#tabbar .tab-count'));
  // the update's What's-new sheet, and nothing after it: 5.1 asks no Relaxed question
  await page.click('#m-actions .btn');
  await page.waitForSelector('#modal', { state: 'hidden' });
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible('#modal'), false, 'no Relaxed question');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.clock), 'on', 'plays on the clock');
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  await page.click('#me-skills');
  await page.waitForSelector('#skills:not(.hidden)');
  const rec = await page.textContent('#records');
  assert.match(rec, /Best run\s*9 days/);
  assert.deepEqual(page.errors, []);
  await ctxPage.close();
});
