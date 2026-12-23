// Boards C (DESIGN-v6 §7.2: Spin Hunt, Ink Clash, Odd Bloom, Missing Piece, Twin Turn) in light and dark
// at 320×568 with Extra large text and at 360×800: everything inside its cell and the stage, tapped
// things at their least size, marks and cell edges at 3:1 and digits and labels at 4.5:1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame, dbg, tapEl, FRESH } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const measure = (id) => {
  const cv = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const all = (s) => [...document.querySelectorAll('#p-stage ' + s)];
  const cs = (e) => getComputedStyle(e), box = (e) => e.getBoundingClientRect();
  const card = cs(document.querySelector('.play-card')).backgroundColor;
  const edge = (e) => cs(e).boxShadow.match(/(?:rgba?|color|oklab)\([^)]*\)/)[0];
  const within = (a, b, pad = 0) => a.left >= b.left - pad && a.right <= b.right + pad && a.top >= b.top - pad && a.bottom <= b.bottom + pad;
  const st = box(document.querySelector('#p-stage'));
  const bad = [];
  const need = (ok, what) => { if (!ok) bad.push(what); };
  if (id === 'spin') {
    for (const t of all('.spin-tok')) {
      const d = t.querySelector('.spin-disk'), n = t.querySelector('.spin-num'), solid = t.classList.contains('spin-solid');
      const wide = n.getBBox().width; // as drawn: WebKit's getComputedTextLength() leaves out textLength, which fits three digits
      need(wide <= 21.5, `${n.textContent}: ${wide.toFixed(1)} units wide in a 23 unit disc`);
      const under = solid ? cs(d).fill : card;
      need(cr(cs(n).fill, under) >= 4.5, `${n.textContent} on its disc ${cr(cs(n).fill, under).toFixed(2)}`);
      need(cr(cs(d).stroke, card) >= 3, 'disc edge');
    }
  } else if (id === 'ink') {
    const w = all('.ink-word')[0], c = all('.ink-card')[0];
    need(within(box(w), box(c)), 'word inside its card');
    need(cr(cs(w).color, cs(c).backgroundColor) >= 3, 'word on its card');
    for (const b of all('.ink-sw')) {
      const l = b.querySelector('span');
      need(within(box(l), box(b)), `${l.textContent} leaves its button`);
      need(cr(cs(l).color, cs(l).backgroundColor) >= 4.5, `${l.textContent} label`);
      need(cr(cs(b).backgroundColor, card) >= 3, `${l.textContent} button on the card`);
      need(box(b).height >= 48 && box(b).width >= 48 && within(box(b), st, 1), `${l.textContent} size`);
    }
  } else {
    const sel = { odd: '.glyph', piece: '.pc-opt', twin: '.tw-opt' }[id], least = { odd: 44, piece: 64, twin: 96 }[id];
    for (const b of all(sel)) {
      need(b.offsetWidth >= least && b.offsetHeight >= least, `${sel} ${b.offsetWidth}×${b.offsetHeight}`);
      need(within(box(b), st, id === 'odd' ? 6 : 1), `${sel} inside the board`);
      need(cr(cs(b).color, cs(b).backgroundColor) >= 4.5, `${sel} mark`);
      need(cr(edge(b), cs(b).backgroundColor) >= 3 || cr(edge(b), card) >= 3, `${sel} edge ${edge(b)}`);
    }
  }
  return bad;
};

const LEVELS = { spin: [34, 121, 160], ink: [1, 150], odd: [1, 45, 120], piece: [12, 150], twin: [1, 150] };
for (const theme of ['light', 'dark']) for (const [size, textSize] of [[[320, 568], 'xl'], [[360, 800], null]]) {
  test(`boards C, ${theme}, ${size.join('×')}${textSize ? ', Extra large text' : ''}: fit, sizes and contrast`, async () => {
    const page = await openAt(browser, srv.url, size, FRESH, { textSize, theme });
    const bad = [];
    for (const [id, levels] of Object.entries(LEVELS)) for (const level of levels) {
      await beginGame(page, id, level);
      if (id !== 'spin') await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer');
      for (const m of new Set(await page.evaluate(measure, id))) bad.push(`${id} ${level}: ${m}`);
      await page.evaluate(() => window.__tilebloom.show('home'));
    }
    assert.deepEqual(bad, []);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
}

test('Spin Hunt: a found number becomes a tick in a good edge', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await beginGame(page, 'spin', 1);
  const p = await dbg(page, 'd.pos(a)', await dbg(page, 'd.next()'));
  await page.mouse.click(p.x, p.y);
  const r = await page.evaluate(() => {
    const t = document.querySelector('.spin-found');
    return t && { tick: getComputedStyle(t.querySelector('.spin-tick')).visibility, num: getComputedStyle(t.querySelector('.spin-num')).visibility, others: [...document.querySelectorAll('.spin-tok:not(.spin-found) .spin-tick')].every((e) => getComputedStyle(e).visibility === 'hidden') };
  });
  assert.deepEqual(r, { tick: 'visible', num: 'hidden', others: true });
  await page.context().close();
});

test('after a slip the right answer carries a tick, not only a colour', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  for (const id of ['ink', 'odd', 'piece', 'twin']) {
    await beginGame(page, id, 12);
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer');
    await page.evaluate(() => {
      const right = window.__tilebloom.shell.state.handle.debug.answerEl();
      [...document.querySelectorAll('#p-stage [data-v]')].find((e) => e !== right).id = 'e2e-wrong';
    });
    await tapEl(page, '#e2e-wrong');
    const r = await page.evaluate(() => {
      const a = document.querySelector('#p-stage .is-answer');
      return { disc: getComputedStyle(a, '::after').width, tick: getComputedStyle(a, '::before').borderBottomWidth, cross: !!document.querySelector('.fb-mark.mark-cross') };
    });
    assert.ok(parseFloat(r.disc) >= 24 && r.tick === '3px' && r.cross, `${id} ${JSON.stringify(r)}`);
    await page.evaluate(() => window.__tilebloom.show('home'));
  }
  await page.context().close();
});
