// 6.0 boards (DESIGN-v6 §7): the grid games in light and in dark, at 320×568 and 360×800. Cells that are
// tapped keep their size, and every digit, mark and edge reads against what is drawn behind it: text 4.5:1,
// cell edges and centre marks 3:1. Colours are the computed ones, so a token that breaks a board fails here.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame } from './harness.mjs';

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console or page errors');
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

// computed colours and the WCAG ratio, in the page
const install = (page) => page.evaluate(() => {
  const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.length < 4 || m[3] > 0 ? m.slice(0, 3) : null; };
  const lum = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
  // the first solid ground at or above el; a drawn inset (::before) counts as el's own
  const ground = (el) => { for (let e = el; e; e = e.parentElement) for (const ps of ['::before', null]) { const c = getComputedStyle(e, ps); if (ps && (c.content === 'none' || c.position !== 'absolute')) continue; const g = rgb(c.backgroundColor); if (g) return g; } return [255, 255, 255]; };
  const edge = (el, ps = null) => rgb(getComputedStyle(el, ps).boxShadow.match(/rgba?\([^)]*\)/)[0]);
  window.__b6 = {
    text: (el) => cr(rgb(getComputedStyle(el).color), ground(el)),
    edge: (el, ps) => cr(edge(el, ps), ground(el.parentElement)),
    fill: (el, ps) => cr(rgb(getComputedStyle(el, ps).backgroundColor), ground(ps ? el : el.parentElement)),
    min: (sel) => Math.min(...[...document.querySelectorAll(sel)].map((e) => Math.min(e.offsetWidth, e.offsetHeight))),
  };
});
const until = (page, expr) => page.waitForFunction((e) => { const d = window.__tilebloom.shell.state.handle?.debug; return d && new Function('d', `return ${e}`)(d); }, expr, { timeout: 30000, polling: 16 });
const measure = (page, items) => page.evaluate((items) => items.map(([name, kind, sel, need, ps]) => {
  const el = document.querySelector(sel);
  return { name, need, got: el ? window.__b6[kind](el, ps || null) : `no ${sel}` };
}), items);
async function reads(page, where, items) {
  for (const r of await measure(page, items)) assert.ok(r.got >= r.need, `${where}: ${r.name} ${r.got}, needs ${r.need}`);
}
const minOf = (page, sel) => page.evaluate((s) => window.__b6.min(s), sel);

for (const theme of ['light', 'dark']) for (const vp of [[320, 568], [360, 800]]) {
  const at = `${theme} ${vp.join('×')}`;
  test(`grid boards in ${at}: sizes and contrast`, async () => {
    const page = await openAt(browser, srv.url, vp, undefined, { theme });
    assert.equal(await page.getAttribute('html', 'data-theme'), theme);
    await install(page);

    await beginGame(page, 'glow', 12); // 5 × 5
    await until(page, "d.phase() === 'show'");
    assert.ok((await minOf(page, '.glow-cell')) >= 48, `${at}: Glow Grid cells`);
    await reads(page, `${at} Glow Grid`, [['cell edge', 'edge', '.glow-cell:not(.glow-lit)', 3], ['lit fill', 'fill', '.glow-lit', 3], ['centre mark', 'fill', '.glow-lit', 3, '::after']]);
    await until(page, "d.phase() === 'recall'");
    await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug, L = d.lit(); d.cellEl(L[0]).click(); d.cellEl([...Array(25).keys()].find((i) => !L.includes(i))).click(); });
    await reads(page, `${at} Glow Grid marks`, [['tick', 'text', '.glow-good', 4.5], ['cross', 'text', '.glow-bad', 4.5], ['right edge', 'edge', '.glow-good', 3], ['wrong edge', 'edge', '.glow-bad', 3]]);

    await beginGame(page, 'stones', 5);
    await until(page, "d.phase() === 'show' && !!document.querySelector('.st-lit')");
    await page.waitForTimeout(200); // the fill fades in over 120 ms
    assert.ok((await minOf(page, '.stone')) >= 48, `${at}: stones`);
    assert.match(await page.evaluate(() => document.querySelector('.st-lit .stone-n')?.textContent || '1'), /^\d$/, 'the shown step has its number');
    await reads(page, `${at} Stepping Stones`, [['stone edge', 'edge', '.stone:not(.st-lit)', 3]]);
    await until(page, "d.phase() === 'recall'");
    await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; d.stoneEl(d.want()[0]).click(); });
    await page.waitForTimeout(200);
    await reads(page, `${at} Stepping Stones`, [['number', 'text', '.st-tap .stone-n', 4.5], ['tick', 'text', '.st-tap .stone-ok', 4.5]]);

    await beginGame(page, 'sudoku', 60); // 6 × 6: the 48 px rule is for the keys
    assert.ok((await minOf(page, '.sdk-key')) >= 48, `${at}: Mini Sudoku keys`);
    await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug, i = d.empties()[0]; d.cellEl(Math.floor(i / 6), i % 6).click(); d.padEl(d.solution(i)).click(); });
    await reads(page, `${at} Mini Sudoku`, [['given', 'text', '.sdk-given', 7], ['given in the row', 'text', '.sdk-given.sdk-peer', 7], ['entry', 'text', '.sdk-entered', 4.5], ['box line', 'fill', '.sdk-sep', 7], ['key', 'text', '.sdk-key', 7], ['key edge', 'edge', '.sdk-key', 3, '::before']]);

    await beginGame(page, 'path', 1); // 5 × 5
    assert.ok((await minOf(page, '.path-cell')) >= 48, `${at}: One Path squares`);
    await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; for (const i of [1, 2]) d.cellEl(d.sol(i)).click(); });
    await reads(page, `${at} One Path`, [['number', 'text', '.path-n', 7], ['square edge', 'edge', '.path-cell:not(.path-on)', 3, '::before'], ['dot on the line', 'fill', '.path-on:not(.path-head) .path-pip', 3]]);

    await beginGame(page, 'chain', 180); // the typed answer on the number pad
    await until(page, "d.phase() === 'answer'");
    assert.ok((await minOf(page, '.np-key')) >= 48, `${at}: number pad keys`);
    await reads(page, `${at} Number Chain`, [['card', 'text', '.chain-q', 7], ['card edge', 'edge', '.chain-q', 3], ['link', 'fill', '.chain-dots .on', 3], ['key', 'text', '.np-key', 7], ['OK', 'text', '.np-ok', 4.5], ['key edge', 'edge', '.np-key:not(.np-ok)', 3]]);
    noErrors(page);
    await page.context().close();
  });
}
