// 6.0 boards (DESIGN-v6 §7): the word and number games in light and in dark, at 320×568 and 360×800, by
// the rules of boards6.e2e.mjs: tapped things keep their size, letters and digits are 4.5:1 or better on
// what is drawn behind them, and edges 3:1. Colours are the computed ones.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame, FRESH } from './harness.mjs';

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console or page errors');
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

// computed colours and the WCAG ratio, in the page
const install = (page) => page.evaluate(() => {
  const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.length < 4 || m[3] > 0 ? m.slice(0, 3) : null; };
  const lum = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
  // the first solid ground at or above el
  const ground = (el) => { for (let e = el; e; e = e.parentElement) { const g = rgb(getComputedStyle(e).backgroundColor); if (g) return g; } return [255, 255, 255]; };
  const edge = (el, ps = null) => rgb(getComputedStyle(el, ps).boxShadow.match(/rgba?\([^)]*\)/)[0]);
  window.__b6 = {
    text: (el) => cr(rgb(getComputedStyle(el).color), ground(el)),
    edge: (el, ps) => cr(edge(el, ps), ground(el.parentElement)),
    fill: (el, ps) => cr(rgb(getComputedStyle(el, ps).backgroundColor), ground(ps ? el : el.parentElement)),
    min: (sel) => Math.min(...[...document.querySelectorAll(sel)].map((e) => Math.min(e.offsetWidth, e.offsetHeight))),
  };
});
const measure = (page, items) => page.evaluate((items) => items.map(([name, kind, sel, need, ps]) => {
  const el = document.querySelector(sel);
  return { name, need, got: el ? window.__b6[kind](el, ps || null) : `no ${sel}` };
}), items);
async function reads(page, where, items) {
  for (const r of await measure(page, items)) assert.ok(r.got >= r.need, `${where}: ${r.name} ${r.got}, needs ${r.need}`);
}
const minOf = (page, sel) => page.evaluate((s) => window.__b6.min(s), sel);

const run = (page, fn, arg) => page.evaluate(([f, a]) => new Function('d', 'a', f)(window.__tilebloom.shell.state.handle.debug, a), [fn, arg]);
// a game on its board (never the last game's)
const BOARD = { vine: '.lock-key', drift: '.drift-tile', sum: '.sum-expr', forge: '.fg-tile', nextup: '.nextup-chip' };
async function start(page, id, level) { await beginGame(page, id, level); await page.waitForSelector(`#p-stage ${BOARD[id]}`); }
// guesses for a Letter Lock answer: real words that are not it
const guesses = (page) => page.evaluate(async () => {
  const { answersOf } = await import('./js/words/answers.js');
  const ans = window.__tilebloom.shell.state.handle.debug.answer(), at = (w) => [...w].map((c, i) => (c === ans[i] ? 'lock' : ans.includes(c) ? 'close' : 'out'));
  const all = [...answersOf(ans.length)].filter((w) => w !== ans);
  return [all.find((w) => ['lock', 'close', 'out'].every((m) => at(w).includes(m))), ...all.slice(0, 3)];
});
const typeWord = (page, w) => run(page, 'for (const c of a) d.keyEl(c).click(); d.enterEl().click();', w);

for (const theme of ['light', 'dark']) for (const vp of [[320, 568], [360, 800]]) {
  const at = `${theme} ${vp.join('×')}`;
  test(`word and number boards in ${at}: sizes and contrast`, async () => {
    const page = await openAt(browser, srv.url, vp, undefined, { theme });
    assert.equal(await page.getAttribute('html', 'data-theme'), theme);
    await install(page);

    await start(page, 'vine', 12);
    await reads(page, `${at} Letter Lock`, [['empty dial', 'edge', '.lock-row:not(.lock-active) .lock-dial', 3], ['next dial', 'edge', '.lock-next', 3], ['key', 'text', '.lock-key > span', 7], ['key edge', 'edge', '.lock-key > span', 3], ['ABC', 'text', '.lock-layout', 7]]);
    await typeWord(page, (await guesses(page))[0]);
    await page.waitForTimeout(1100); // the marks come in one after another
    await reads(page, `${at} Letter Lock marks`, [
      ['locked letter', 'text', '.lock-dial.mk-lock b', 7], ['locked edge', 'edge', '.lock-dial.mk-lock', 3], ['close letter', 'text', '.lock-dial.mk-close b', 7], ['close edge', 'edge', '.lock-dial.mk-close', 3],
      ['out letter', 'text', '.lock-dial.mk-out b', 4.5], ['locked key', 'edge', '.lock-key.mk-lock > span', 3], ['close key', 'edge', '.lock-key.mk-close > span', 3], ['out key', 'text', '.lock-key.mk-out > span', 4.5]]);

    await start(page, 'drift', 60);
    assert.ok((await minOf(page, '.drift-tile')) >= 52, `${at}: Letter Drift tiles`);
    assert.ok((await minOf(page, '.drift-slot, .drift-clear, .drift-shuffle')) >= 43, `${at}: Letter Drift slots`);
    await run(page, 'd.tiles()[0].click()');
    await reads(page, `${at} Letter Drift`, [['tile', 'text', '.drift-tile:not(.drift-used) span', 7], ['tile edge', 'edge', '.drift-tile:not(.drift-used) span', 3], ['slot edge', 'edge', '.drift-slot:not(.drift-full)', 3], ['placed letter', 'text', '.drift-full', 7]]);

    await start(page, 'sum', 40);
    assert.ok((await minOf(page, '.ans')) >= 64, `${at}: Math Rush answers`);
    await reads(page, `${at} Math Rush`, [['expression', 'text', '.sum-expr', 7], ['card edge', 'edge', '.sum-card', 3], ['gap', 'text', '.sum-q', 7], ['answer', 'text', '.ans', 7], ['answer edge', 'edge', '.ans', 3]]);

    await start(page, 'forge', 60);
    assert.ok((await minOf(page, '.fg-tile')) >= 72, `${at}: Number Forge tiles`);
    assert.ok((await minOf(page, '.fg-op')) >= 56, `${at}: Number Forge signs`);
    const before = await run(page, 'return d.tiles().length');
    await run(page, 'const [i, o, j] = d.solution()[0]; for (const e of [d.tileEl(i), d.opEl(o), d.tileEl(j)]) e.click(); d.tileEl(0).click();');
    assert.equal(await run(page, 'return d.tiles().length'), before - 1);
    const used = await page.evaluate(() => [...document.querySelectorAll('.fg-tile.fg-used')].map((e) => ({ n: e.textContent, off: e.disabled, label: e.getAttribute('aria-label') })));
    assert.equal(used.length, 1, 'the used tile stays in its place');
    assert.ok(/^\d+$/.test(used[0].n) && used[0].off && used[0].label === `${used[0].n}, used`, JSON.stringify(used));
    await reads(page, `${at} Number Forge`, [['target', 'text', '.fg-tnum', 7], ['make', 'text', '.fg-make', 4.5], ['tile', 'text', '.fg-tile:not(.fg-sel):not(.fg-used)', 7], ['tile edge', 'edge', '.fg-tile:not(.fg-sel):not(.fg-used)', 3], ['picked tile', 'text', '.fg-sel', 4.5], ['used tile', 'text', '.fg-used', 4.5], ['sign', 'text', '.fg-op', 7], ['sign edge', 'edge', '.fg-op', 3]]);

    for (const level of [12, 178]) { // five numbers in one row; six in two
      await start(page, 'nextup', level);
      assert.ok((await minOf(page, '.nextup-chip')) >= 50, `${at}: Next Up numbers`);
      const r = await page.evaluate(() => { const c = [...document.querySelectorAll('.nextup-chip')]; return { n: c.length, rows: new Set(c.map((e) => e.offsetTop)).size, fits: c.every((e) => e.scrollWidth <= e.clientWidth) }; });
      assert.equal(r.rows, r.n > 5 ? 2 : 1, `${at}: ${r.n} numbers in ${r.rows} rows`);
      assert.ok(r.fits, `${at}: every number fits its tile`);
      await reads(page, `${at} Next Up`, [['number', 'text', '.nextup-chip', 7], ['tile edge', 'edge', '.nextup-chip:not(.is-gap)', 3], ['gap', 'text', '.is-gap', 7], ['option', 'text', '.ans', 7]]);
    }
    noErrors(page);
    await page.context().close();
  });
}

// On a small phone only some rows fit; the row being typed is always one of them, whole and in view.
for (const [textSize, keys] of [['m', 'qwerty'], ['xl', 'qwerty'], ['xl', 'az']]) {
  test(`Letter Lock at 320×568, text ${textSize}, ${keys} keys: the row being typed stays in view after each guess`, async () => {
    const seed = { ...FRESH, v3: { ...FRESH.v3, prefs: { ...FRESH.v3.prefs, keys } } };
    const page = await openAt(browser, srv.url, [320, 568], seed, { textSize });
    await start(page, 'vine', 12);
    for (const w of [null, ...(await guesses(page))]) {
      if (w) await typeWord(page, w);
      await page.waitForTimeout(900);
      const r = await page.evaluate(() => {
        const box = document.querySelector('.lock-board').getBoundingClientRect();
        const rows = document.querySelectorAll('.lock-active');
        const b = rows[0] && rows[0].getBoundingClientRect();
        return { n: rows.length, h: b && b.height, inView: !!b && b.height > 0 && b.top >= box.top - 1 && b.bottom <= box.bottom + 1 };
      });
      assert.ok(r.n === 1 && r.inView && r.h >= 28, `after ${w || 'the start'}: ${JSON.stringify(r)}`);
    }
    noErrors(page);
    await page.context().close();
  });
}
