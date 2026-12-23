// Play flow (DESIGN-v5 §2.6.4–2.6.6, WP4; DESIGN-v5.2 §2.8): the results page with its dock and one new thing, no toast on results,
// the intro, and the HUD that never overlaps the stage.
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

test('results at 320×568: title, stars, one line and the whole dock without scrolling; the rest is on the page', async () => {
  const page = await openAt(browser, srv.url, [320, 568]);
  await passSpin(page, 1);
  await skipSequence(page);
  for (const sel of ['#r-title', '#r-stars', '#r-line', '#r-next']) assert.ok(await inView(page, sel), `${sel} is on screen`);
  assert.equal(await page.textContent('#r-title'), 'Level complete');
  assert.equal(await page.textContent('#r-game'), 'Spin Hunt · Level 1');
  assert.match(await page.textContent('#r-stars-n'), /^[1-3] of 3 stars$/);
  assert.match(await page.textContent('#sr-live'), /^Level complete\. [1-3] of 3 stars\.$/, 'the live region says the result');
  assert.equal(await page.locator('#results .btn.primary:visible').count(), 1, 'one accent button');
  // 6.0 (DESIGN-v6 §6.9): the dock holds the next step, Play again, Share and Home; there is no More
  const shown = () => page.$$eval('#results .actions .btn', (bs) => bs.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
  assert.deepEqual(await shown(), ['Next level', 'Play again', 'Share', 'Home']);
  for (const sel of ['#r-retry', '#r-share', '#r-home']) assert.ok(await inView(page, sel), `${sel} is on screen`);
  assert.equal(await page.locator('#r-more, #r-details').count(), 0);
  assert.equal(await page.locator('#results .rc-body .btn:visible').count(), 0, 'no other button on the page');
  // the score and two stats are on the page, then the rank row and All levels
  assert.match(await page.textContent('#r-score'), /\d/);
  assert.ok(await page.locator('#r-stats .r-stat:visible').count() >= 1, 'the stat pairs');
  assert.match(await page.textContent('#r-rank'), /^Rank \d+(, New rank)?, \d+ of \d+ points$/);
  assert.ok(await page.isVisible('#r-levels'));
  // Share asks what to send
  await page.click('#r-share');
  assert.deepEqual(await page.$$eval('#m-actions .btn', (bs) => bs.map((b) => b.textContent.trim())), ['Share my result', 'Challenge a friend', 'Close']);
  noErrors(page);
  await page.context().close();
});

test('a trophy is a row on the page, never a toast over results', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await passSpin(page, 1); // the first 3-star clear earns a trophy for a new player
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#toasts > *').count(), 0, 'no toast on results');
  const banner = await page.evaluate(() => { const b = document.querySelector('#r-banner'); return b.hidden ? null : b.textContent.trim(); });
  if (banner) assert.match(banner, /New (game|trophy)$/);
  noErrors(page);
  await page.context().close();
});

test('a fail: how far it got in words, no percent sign, Try again with How to play', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await beginGame(page, 'sum', 3);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer');
  const ans = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.trial().answer);
  await page.click(`.ans:not([data-v="${ans}"])`);
  assert.match(await page.textContent('#sr-live'), /^(2 lives left\. Not quite\.|Not quite\. 2 lives left\.)$/, 'a slip is said in words');
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); });
  await failSpin(page, 3);
  await skipSequence(page);
  assert.ok(await page.isVisible('#r-progress'));
  const text = await page.textContent('#results');
  assert.ok(!/\d\s*%/.test(text), 'no percentages');
  assert.match(await page.textContent('#r-title'), /^Out of time$/);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  assert.ok(await page.isVisible('#r-help'));
  assert.equal(await page.isVisible('#r-skip'), false, 'no skip outside a stage');
  noErrors(page);
  await page.context().close();
});

test('intro: name, skill, "Level N of 200", the how-to picture and one line, Play; no wells', async () => {
  const page = await openAt(browser, srv.url, [360, 800], veteranSave());
  await openIntro(page, 'glow', 41);
  assert.equal((await page.textContent('#intro-name')).trim(), 'Glow Grid');
  assert.match(await page.textContent('#intro-level'), /^Level 41 of 200/);
  for (const sel of ['#intro-best', '#intro-goal', '#intro-stage']) assert.equal(await page.isVisible(sel), false, `${sel} hidden`);
  assert.equal(await page.textContent('#intro-skill'), 'Memory');
  assert.ok(await page.isVisible('#intro-art svg'));
  assert.equal(await page.textContent('#intro-line'), 'Some tiles light up. Remember them.');
  assert.deepEqual(await page.$$eval('#intro .btn', (b) => b.map((x) => x.textContent.trim())), ['Play', 'How to play']);
  assert.ok(await page.locator('#intro-new .ic-wrap').count() <= 1, 'at most one New line');
  assert.ok(await inView(page, '#intro-start'));
  noErrors(page);
  await page.context().close();
});

// 5.2 (DESIGN-v5.2 §2.8, B3, B10, B11): at level 1 of every game a prompt is on screen, there is at most
// one counter, and a save with no plays in that game sees no "New:" line.
const ALL = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink', 'drift', 'path', 'stones', 'forge', 'odd', 'piece', 'twin', 'nextup', 'chain'];
test('level 1 of all 15 games: a prompt, one counter, no "New:" line for a save that never played it', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  const bad = [];
  for (const id of ALL) {
    await page.evaluate((id) => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.show('home'); T.data.v3.trail = { stage: 18, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); }, id);
    await openIntro(page, id, 1);
    if ((await page.textContent('#intro-new')).trim()) bad.push(`${id}: intro says "${(await page.textContent('#intro-new')).trim()}"`);
    await page.evaluate(() => window.__tilebloom.shell.begin());
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
    await page.waitForTimeout(150);
    const hud = await page.evaluate(() => ({ prompt: document.getElementById('p-prompt').textContent.trim(), progress: document.getElementById('p-progress').textContent.trim() }));
    if (!hud.prompt) bad.push(`${id}: no prompt`);
    if (/\d+ of \d+/.test(hud.prompt) && hud.progress) bad.push(`${id}: two counters ("${hud.prompt}" and "${hud.progress}")`);
  }
  assert.deepEqual(bad, []);
  noErrors(page);
  await page.context().close();
});

test('the pause sheet: Resume, Restart beside How to play, Leave game, 12 px apart; Leave game asks "Leave this game?"', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await beginGame(page, 'sum', 3);
  await page.evaluate(() => window.__tilebloom.shell.pause());
  await page.waitForSelector('#pause:not(.hidden)');
  const bs = await page.$$eval('#pause .btn', (els) => els.filter((b) => b.getClientRects().length).map((b) => ({ t: b.textContent.trim(), r: b.getBoundingClientRect().toJSON() })));
  assert.deepEqual(bs.map((b) => b.t), ['Resume', 'Restart', 'How to play', 'Leave game']);
  const [resume, restart, how, leave] = bs.map((b) => b.r);
  assert.ok(Math.abs(restart.top - how.top) < 0.5, `side by side: ${restart.top} and ${how.top}`); // WebKit can differ by hundredths of a pixel
  for (const [what, gap] of [['Resume → Restart', restart.top - resume.bottom], ['Restart → How to play', how.left - restart.right], ['Restart → Leave game', leave.top - restart.bottom]]) assert.ok(gap >= 11.5, `${what}: ${gap} px`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('p-stage')).visibility), 'hidden', 'the board is not shown behind the sheet');
  await page.click('#pause-quit');
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal((await page.textContent('#m-title')).trim(), 'Leave this game?');
  assert.deepEqual(await page.$$eval('#m-actions .btn', (b) => b.map((x) => x.textContent.trim())), ['Keep playing', 'Leave']);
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
