// Layout promises of 6.0 that a glance at one screen does not show: nothing moves when a message comes,
// the last row of the results clears the dock, level buttons are one size, titles are centred.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, veteranSave, STATES, beginGame, dbg } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const seed = () => { const s = veteranSave(); return { ...s, settings: { sound: false, haptics: false }, v3: { ...s.v3, look: 6 } }; };
const close = async (page) => { assert.deepEqual(page.errors, []); await page.context().close(); };
const LOOKS = [[[360, 800], null], [[320, 568], 'xl'], [[568, 320], 'xl']];
const tops = (page, sels) => page.evaluate((q) => q.map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 2) / 2).join(); }), sels);

for (const [vp, textSize] of LOOKS) {
  const at = `${vp.join('×')}${textSize ? ' Extra large text' : ''}`;
  test(`One Path at ${at}: the longest message does not move or shrink the board`, async () => {
    const page = await openAt(browser, srv.url, vp, seed(), { textSize });
    await beginGame(page, 'path', 12);
    await page.waitForTimeout(400);
    const before = await tops(page, ['.path-board']);
    await page.evaluate(() => { document.querySelector('.path-msg').textContent = 'Pick a square in line with the end'; });
    await page.waitForTimeout(200);
    assert.deepEqual(await tops(page, ['.path-board']), before);
    await close(page);
  });

  test(`Letter Drift at ${at}: "Not a word" does not move the slots or the letters`, async () => {
    const page = await openAt(browser, srv.url, vp, seed(), { textSize });
    await beginGame(page, 'drift', 90);
    await page.waitForTimeout(400);
    const before = await tops(page, ['.drift-slots', '.drift-water']);
    await page.evaluate(() => { document.querySelector('.drift-msg').textContent = 'Not a word. Try again.'; });
    await page.waitForTimeout(200);
    assert.deepEqual(await tops(page, ['.drift-slots', '.drift-water']), before);
    await close(page);
  });

  test(`level map at ${at}: all level buttons have one height, a boss says so`, async () => {
    const page = await openAt(browser, srv.url, vp, seed(), { textSize });
    await STATES.gmap.run(page);
    await page.waitForTimeout(400);
    const r = await page.$$eval('.lvl', (els) => els.filter((e) => e.getClientRects().length).map((e) => ({ h: Math.round(e.getBoundingClientRect().height), spill: e.scrollHeight > e.clientHeight + 1, t: e.textContent })));
    assert.equal(r.length, 10);
    assert.deepEqual([...new Set(r.map((x) => x.h))].length, 1, JSON.stringify(r));
    assert.deepEqual(r.filter((x) => x.spill), []);
    assert.match(r[9].t, /40\s*Boss/);
    await close(page);
  });
}

test('results at 360×800: "All levels" is whole above the dock, passed and failed', async () => {
  for (const state of ['results-pass', 'results-fail']) {
    const page = await openAt(browser, srv.url, [360, 800], seed());
    await STATES[state].run(page);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const row = [...document.querySelectorAll('#results button, #results .row')].find((e) => /All levels/.test(e.textContent) && e.getClientRects().length);
      return { row: row.getBoundingClientRect().bottom, dock: document.querySelector('#results .dock').getBoundingClientRect().top };
    });
    assert.ok(r.row <= r.dock, `${state} ${JSON.stringify(r)}`);
    await close(page);
  }
});

test('top bars: the title is in the middle of the screen at every text size', async () => {
  for (const [vp, textSize] of [[[360, 800], null], [[412, 915], 'l'], [[320, 568], 'xl'], [[640, 360], null]]) for (const state of ['settings', 'settings-more', 'trophies', 'gmap']) {
    const page = await openAt(browser, srv.url, vp, seed(), { textSize });
    await STATES[state].run(page);
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const bar = [...document.querySelectorAll('.screen:not(.hidden) > .topbar')].at(-1), b = bar.getBoundingClientRect();
      const t = bar.querySelector('h1, h2').getBoundingClientRect();
      return { off: Math.abs((t.left + t.right) / 2 - (b.left + b.right) / 2), wide: bar.scrollWidth - bar.clientWidth };
    });
    assert.ok(r.off <= 1.5 && r.wide <= 1, `${state} ${vp} ${textSize}: ${JSON.stringify(r)}`);
    await close(page);
  }
});

test('Spin Hunt: a found number\'s tick stands upright while the ring turns', async () => {
  const page = await openAt(browser, srv.url, [360, 800], seed());
  await beginGame(page, 'spin', 45);
  for (let i = 0; i < 4; i++) {
    const n = await dbg(page, 'd.next()'), p = await dbg(page, 'd.pos(a)', n);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(60);
  }
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(300);
    const turns = await page.evaluate(() => [...document.querySelectorAll('#p-stage .spin-found, #p-stage .is-found')].map((g) => {
      const m = (g.querySelector('path, use') || g).getScreenCTM();
      return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI);
    }));
    assert.ok(turns.length > 0, 'found numbers are on the board');
    assert.ok(turns.every((d) => Math.abs(d) <= 3), `ticks turned by ${turns}`);
  }
  await close(page);
});
