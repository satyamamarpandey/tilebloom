// Forgiving input and the big keyboard (DESIGN-v5 §2.7, WP7): Letter Lock typed on both keyboards
// by tapping the drawn keys, a board that fills the stage, Spin Hunt's wider hit area, the question
// guard in the quick-answer games and Drift's Clear button.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, beginGame, APP_VERSION, dbg, typeLock } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const noErrors = (page) => assert.deepEqual(page.errors || [], [], 'no console/page errors');
const seed = (prefs) => ({ tutorialDone: true, v3: { warm: true, coached: true, seenVersion: APP_VERSION, prefs: { clock: 'on', clockAsked: true, ...prefs } } });

for (const size of [[320, 568], [800, 1280]]) {
  for (const keys of ['az', 'qwerty']) {
    test(`Letter Lock ${size.join('×')} on the ${keys} keys: the answer typed at the drawn key centres wins`, async () => {
      const page = await openAt(browser, srv.url, size, seed({ keys }));
      await beginGame(page, 'vine', 5);
      assert.equal(await dbg(page, 'd.layout()'), keys);
      const kb = await page.evaluate(() => [...document.querySelectorAll('#p-stage .lock-key')].map((b) => { const r = b.getBoundingClientRect(); return { k: b.dataset.k, w: r.width, h: r.height }; }));
      assert.equal(kb.length, 28, '26 letters, Enter and Delete');
      if (keys === 'az') for (const k of kb) assert.ok(k.h >= 39.5 && k.w >= 39.5, `az key ${k.k} ${k.w.toFixed(0)}×${k.h.toFixed(0)}`);
      await typeLock(page, await dbg(page, 'd.answer()'));
      await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
      assert.equal((await page.textContent('#r-next')).trim(), 'Next level');
      noErrors(page);
      await page.context().close();
    });
  }
}

test('Letter Lock: the board and keys fill the stage, and the keyboard switch is remembered', async () => {
  for (const size of [[320, 568], [360, 800], [800, 1280]]) {
    const page = await openAt(browser, srv.url, size, seed({ keys: null }));
    await beginGame(page, 'vine', 5);
    const m = await page.evaluate(() => {
      const st = document.querySelector('#p-stage').getBoundingClientRect();
      const els = [...document.querySelectorAll('#p-stage .lock-board, #p-stage .lock-kb')].map((e) => e.getBoundingClientRect());
      const top = Math.min(...els.map((r) => r.top)), bottom = Math.max(...els.map((r) => r.bottom));
      const left = Math.min(...els.map((r) => r.left)), right = Math.max(...els.map((r) => r.right));
      return { fh: (bottom - top) / st.height, fw: (right - left) / st.width };
    });
    assert.ok(m.fh >= 0.85 || m.fw >= 0.85, `${size.join('×')}: board + keys use ${(m.fh * 100).toFixed(0)}% of the height, ${(m.fw * 100).toFixed(0)}% of the width`);
    const first = await dbg(page, 'd.layout()');
    assert.equal(first, size[0] >= 600 ? 'qwerty' : 'az', 'phones get A to Z, tablets QWERTY');
    await page.click('#p-stage .lock-layout');
    assert.equal(await dbg(page, 'd.layout()'), first === 'az' ? 'qwerty' : 'az');
    assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.keys), first === 'az' ? 'qwerty' : 'az');
    noErrors(page);
    await page.context().close();
  }
});

test('Spin Hunt: a tap 25 px beside the next token counts', async () => {
  const page = await openAt(browser, srv.url, [360, 800], seed({}));
  await beginGame(page, 'spin', 1);
  await page.waitForTimeout(300);
  const before = await dbg(page, 'd.found()');
  const at = await page.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug;
    const me = d.pos(d.next());
    const others = d.order().filter((n) => n !== d.next()).map((n) => d.pos(n)).filter(Boolean);
    let best = null;
    for (let a = 0; a < 16; a++) {
      const p = { x: me.x + 25 * Math.cos(a * Math.PI / 8), y: me.y + 25 * Math.sin(a * Math.PI / 8) };
      const gap = Math.min(...others.map((o) => Math.hypot(o.x - p.x, o.y - p.y)));
      if (gap > 25 + 4 && (!best || gap > best.gap)) best = { ...p, gap };
    }
    return best;
  });
  assert.ok(at, 'a spot 25 px off the token that is nearer to it than to any other');
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForFunction((n) => window.__tilebloom.shell.state.handle.debug.found() > n, before, { timeout: 2000 });
  noErrors(page);
  await page.context().close();
});

test('Math Rush: a second tap as the next question appears is not taken as its answer', async () => {
  const page = await openAt(browser, srv.url, [360, 800], seed({}));
  await beginGame(page, 'sum', 5);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer');
  const c = await page.evaluate(() => { const r = window.__tilebloom.shell.state.handle.debug.answerEl().getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  // every answer button, so the second tap lands on one whatever the next question is
  const wrongAt = await page.evaluate(() => [...document.querySelectorAll('#p-stage .ans')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  await page.touchscreen.tap(c.x, c.y);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'guard', null, { timeout: 3000 });
  const lives = await page.locator('#p-lives .life:not(.lost)').count();
  for (const p of wrongAt) await page.touchscreen.tap(p.x, p.y);
  const tr = await dbg(page, 'd.trial()');
  assert.equal(tr.index, 1, 'still on the second question');
  assert.ok(['guard', 'answer'].includes(tr.phase), `taps in the guard are ignored (phase ${tr.phase})`);
  assert.equal(await page.locator('#p-lives .life:not(.lost)').count(), lives, 'no heart lost');
  noErrors(page);
  await page.context().close();
});

test('Drift: Clear empties the word', async () => {
  const page = await openAt(browser, srv.url, [360, 800], seed({}));
  await beginGame(page, 'drift', 3);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.tiles().length > 2);
  for (const i of [0, 1]) {
    const t = await page.evaluate((i) => { const r = window.__tilebloom.shell.state.handle.debug.tiles().filter((b) => !b.disabled)[i].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, i);
    await page.touchscreen.tap(t.x, t.y);
    await page.waitForTimeout(50);
  }
  assert.ok((await dbg(page, 'd.word()')).length >= 1, 'letters placed');
  const b = await page.locator('#p-stage .drift-clear').boundingBox();
  assert.ok(b.height >= 48, `Clear is ${b.height.toFixed(0)} px tall`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  assert.equal(await dbg(page, 'd.word()'), '');
  noErrors(page);
  await page.context().close();
});
