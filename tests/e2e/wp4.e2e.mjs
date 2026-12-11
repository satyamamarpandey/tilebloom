// WP4 acceptance: daily quests, trophies, badge toasts (DESIGN-v3 §11 WP4).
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
  await page.evaluate(() => { const T = window.__tilebloom; T.startGame('sum', 1); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await playTrials(page);
}

test('fresh Progress tab shows three quest rows and the week line', async () => {
  const page = await open(browser, srv.url);
  assert.equal(await page.isVisible('#quests'), false, 'quests left Home (3.2)');
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  for (let i = 0; i < 3; i++) assert.ok(await page.isVisible(`#quest-${i}`), `quest-${i}`);
  assert.equal(await page.locator('#quests .quest').count(), 3);
  assert.match(await page.textContent('#quest-0'), /Mind Trail/);
  assert.match(await page.textContent('#quests'), /0 \/ 3/);
  assert.equal(await page.locator('#st-streak #streak-cal .day').count(), 35);
  assert.match(await page.textContent('#st-week'), /This week: 0 of 5 days/);
  assert.ok(await page.isHidden('#tabbar .tab-dot'));
  noErrors(page);
  await page.context().close();
});

test('3-star Sum Sprint pass completes a forced quest, pays 25 XP, shows chips; toasts never block #r-next', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => { window.__tilebloom.quests.__setPlan(['workout', 'three1', 'zen1']); window.__tilebloom.show('stats'); });
  assert.match(await page.textContent('#quest-1'), /3-star/);
  assert.equal(await page.getAttribute('#quest-1', 'class'), 'quest well');
  const xp0 = await page.evaluate(() => window.__tilebloom.data.xp);
  await passSum(page);
  const r = await page.evaluate(() => ({ xp: window.__tilebloom.data.xp, sum: window.__tilebloom.shell.state.summary }));
  assert.equal(r.sum.stars, 3, 'played for 3 stars');
  assert.equal(r.xp - xp0, r.sum.xp + 25);
  assert.match(await page.textContent('#r-badges'), /Quest/);
  assert.match(await page.textContent('#r-badges'), /First Bloom/);
  assert.ok(await page.isVisible('#r-badges'));
  // a badge toast is visible over the results screen and does not intercept the tap
  assert.ok(await page.locator('#toasts .toast-badge').count() >= 1);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#toasts')).pointerEvents), 'none');
  const hit = await page.evaluate(() => {
    const b = document.querySelector('#r-next').getBoundingClientRect();
    const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return el && (el.id === 'r-next' || !!el.closest('#r-next'));
  });
  assert.ok(hit, '#r-next is the element under its centre');
  await page.click('#r-next', { timeout: 2000 });
  await page.waitForSelector('#intro:not(.hidden)');
  await page.evaluate(() => window.__tilebloom.show('stats'));
  assert.match(await page.getAttribute('#quest-1', 'class'), /\bdone\b/);
  assert.match(await page.textContent('#quest-1'), /\+25 XP/);
  assert.match(await page.textContent('#quests'), /1 \/ 3/);
  const v3 = await page.evaluate(() => window.__tilebloom.data.v3);
  assert.equal(v3.sessions, 1);
  assert.equal(v3.playDays, 1);
  assert.equal(v3.counters.questsDone, 1);
  noErrors(page);
  await page.context().close();
});

test('trophies: first pass earns first-clear, 37 tiles, tab dot before the visit and not after', async () => {
  const page = await open(browser, srv.url);
  await passSum(page);
  await page.click('#r-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isVisible('#tabbar .tab-dot'), 'dot before the visit');
  await page.click('#tab-trophies');
  await page.waitForSelector('#trophies:not(.hidden)');
  assert.equal(await page.locator('#trophy-grid .trophy').count(), 37);
  assert.match(await page.getAttribute('.trophy[data-ach="first-clear"]', 'class'), /\bearned\b/);
  assert.match(await page.getAttribute('.trophy[data-ach="streak-3"]', 'class'), /\blocked\b/);
  assert.match(await page.textContent('.trophy[data-ach="stars-50"]'), /3 \/ 50/);
  assert.match(await page.textContent('#trophy-count'), /^\d+ of 37$/);
  assert.ok(await page.isHidden('#tabbar .tab-dot'), 'dot cleared after the visit');
  // the tile opens a sheet with the description
  await page.click('.trophy[data-ach="streak-7"]');
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal(await page.textContent('#m-title'), 'One Week');
  assert.match(await page.textContent('#m-body'), /7-day/);
  await page.locator('#m-actions .btn').first().click();
  await page.click('#tab-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isHidden('#tabbar .tab-dot'));
  // reload: seen state persists
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isHidden('#tabbar .tab-dot'));
  noErrors(page);
  await page.context().close();
});

test('veteran save: silent badges on migration (no toasts), dot shown; records filled on stats', async () => {
  const ctxPage = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctxPage.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('tilebloom.v1')) return;
    const stars = {}; for (let n = 1; n <= 30; n++) stars[n] = 3;
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, level: 31, stars, xp: 3000, best: { turtle: 312 },
      streak: { count: 3, best: 9, last: null, freezes: 0, days: {} } }));
  });
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  const v3 = await page.evaluate(() => window.__tilebloom.data.v3);
  assert.ok(v3.firstDay && v3.onboarded);
  for (const id of ['mj-20', 'streak-7', 'first-clear', 'perfect-stage']) assert.ok(v3.ach[id], id);
  assert.equal(await page.locator('#toasts > *').count(), 0, 'no toasts for retroactive badges');
  assert.ok(await page.isVisible('#tabbar .tab-dot'));
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  const rec = await page.textContent('#records');
  assert.match(rec, /Best streak\s*9 days/);
  assert.match(rec, /5:12/);
  assert.deepEqual(page.errors, []);
  await ctxPage.close();
});
