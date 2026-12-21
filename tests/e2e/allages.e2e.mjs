// All ages (DESIGN-v5 §2): the one layout gate. Text is never under 16 px (× the text size and the
// device scale), nothing spills sideways, at every size and every text size.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, veteranSave, beginGame, openIntro, passSpin, failSpin, skipSequence, auditPage, fontAudit, targetAudit, APP_VERSION } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const SIZES = [[320, 568], [360, 800], [412, 915], [800, 1280]];
const TEXT = ['m', 'l', 'xl'];
const VET = (() => { const v = veteranSave(); v.v3 = { ...v.v3, warm: true, coached: true, seenVersion: APP_VERSION }; return v; })();
const GAMES = ['spin', 'glow', 'vine', 'sum', 'sudoku', 'ink', 'drift', 'path', 'stones', 'forge', 'odd', 'piece', 'twin', 'nextup', 'chain'];
const quit = (p) => p.evaluate(() => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.howto.close(); for (const id of ['modal', 'calendar', 'goal']) document.getElementById(id).classList.add('hidden'); T.show('home'); });
const settle = (p) => p.waitForTimeout(280);

export const SCREENS = {
  home: async (p) => { await quit(p); },
  games: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('games')); },
  me: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('stats')); },
  skills: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('skills')); },
  calendar: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('stats')); await p.click('#me-calendar'); },
  settings: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('settings')); },
  'settings-more': async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('settings-more')); },
  intro: async (p) => { await quit(p); await openIntro(p, 'glow', 41); },
  howto: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.howto.open('vine')); },
  results: async (p) => { await quit(p); await passSpin(p, 1); await settle(p); await skipSequence(p); },
  'results-fail': async (p) => { await quit(p); await failSpin(p, 3); await settle(p); await skipSequence(p); },
  ...Object.fromEntries(GAMES.map((g) => [`play-${g}`, async (p) => { await quit(p); await beginGame(p, g, 12); }])),
};

for (const size of SIZES) {
  for (const ts of TEXT) {
    // the full text matrix at the extremes; Normal everywhere
    if (ts !== 'm' && !(size[0] === 320 || size[0] === 800)) continue;
    test(`${size[0]}×${size[1]} text ${ts}: no text under the floor, nothing spills sideways`, async () => {
      const page = await openAt(browser, srv.url, size, VET, { textSize: ts });
      const fails = [];
      for (const [name, run] of Object.entries(SCREENS)) {
        await run(page);
        await settle(page);
        const f = await page.evaluate(fontAudit);
        const a = await page.evaluate(auditPage, null);
        if (f.small.length) fails.push(`${name}: small ${f.small.slice(0, 4).join(' | ')}`);
        if (a.doc || a.off.length) fails.push(`${name}: off ${a.off.slice(0, 3).join(' | ')}${a.doc ? ' (document scrolls sideways)' : ''}`);
        if (a.clipped.length) fails.push(`${name}: clipped ${a.clipped.slice(0, 3).join(' | ')}`);
      }
      assert.deepEqual(fails, []);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });
  }
}

test('body text is 18 px on a phone and 21.6 px on a tablet; body.className stays theme-<id>', async () => {
  for (const [size, px] of [[[360, 800], 18], [[800, 1280], 21.6]]) {
    const page = await openAt(browser, srv.url, size, VET);
    const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
    assert.ok(Math.abs(fs - px) < 0.2, `${size}: body ${fs}`);
    assert.match(await page.evaluate(() => document.body.className), /^theme-[a-z]+$/);
    await page.context().close();
  }
});

// Controls (§2.4, WP2): every interactive element ≥ 48×48 and ≥ 12 px from its neighbours.
for (const [size, ts] of [[[320, 568], 'm'], [[360, 800], 'm'], [[412, 915], 'm'], [[800, 1280], 'm'], [[320, 568], 'xl']]) {
  test(`${size[0]}×${size[1]} text ${ts}: targets ≥ 48 px and ≥ 12 px apart`, async () => {
    const page = await openAt(browser, srv.url, size, VET, { textSize: ts });
    const fails = [];
    for (const [name, run] of Object.entries(SCREENS)) {
      await run(page);
      await settle(page);
      const t = await page.evaluate(targetAudit, {});
      if (t.small.length) fails.push(`${name}: small ${t.small.slice(0, 4).join(' | ')}`);
      if (t.close.length) fails.push(`${name}: close ${t.close.slice(0, 4).join(' | ')}`);
    }
    assert.deepEqual(fails, []);
    await page.context().close();
  });
}

// One accent button per screen (§2.1, WP3): exactly one on Today and Games, never two anywhere.
test('one primary button per screen; exactly one on Today and Games', async () => {
  for (const save of [VET, null]) {
    const page = await openAt(browser, srv.url, [360, 800], save || { tutorialDone: true, v3: { warm: true, coached: true } });
    const fails = [];
    for (const [name, run] of Object.entries(SCREENS)) {
      await run(page);
      await settle(page);
      const ids = await page.evaluate(() => {
        const roots = [document.querySelector('#modal:not(.hidden)') || document.querySelector('.screen:not(.hidden)')];
        return roots.flatMap((r) => [...r.querySelectorAll('.btn.primary')]).filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => e.id || e.className);
      });
      if (ids.length > 1 || ((name === 'home' || name === 'games') && ids.length !== 1)) fails.push(`${name}: ${ids.join(', ') || 'none'}`);
    }
    assert.deepEqual(fails, [], save ? 'veteran' : 'new player');
    await page.context().close();
  }
});

// ---------------------------------------------------------------- never colour alone (DESIGN-v5 §2.3.3, WP5)
test('Patterns on colours: the switch persists; each Ink Clash button carries the same pattern as its ink; high contrast forces it on', async () => {
  const { PATTERNS } = await import('../../www/js/games/ink.js');
  const page = await openAt(browser, srv.url, [360, 800], VET);
  assert.equal(await page.getAttribute('html', 'data-patterns'), 'off');
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.click('#set-patterns');
  assert.equal(await page.getAttribute('html', 'data-patterns'), 'on');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.getAttribute('html', 'data-patterns'), 'on', 'the setting persists');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.prefs.patterns), true);
  await beginGame(page, 'ink', 150);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer');
  const r = await page.evaluate(() => ({
    word: document.querySelector('#p-stage .ink-word').dataset.pat,
    ink: window.__tilebloom.shell.state.spec.trials[window.__tilebloom.shell.state.handle.debug.trial().index].ink,
    buttons: [...document.querySelectorAll('#p-stage .ans.ink-sw')].map((b) => {
      const pat = b.querySelector('.ink-pat');
      return { v: b.dataset.v, pat: pat && pat.dataset.pat, shown: !!pat && getComputedStyle(pat).display !== 'none' };
    }),
  }));
  assert.equal(r.word, PATTERNS[r.ink], 'the word wears its ink’s pattern');
  assert.equal(r.buttons.length, 5);
  for (const b of r.buttons) {
    assert.equal(b.pat, PATTERNS[b.v], `${b.v} button`);
    assert.ok(b.shown, `${b.v} pattern drawn`);
  }
  // high contrast: always on, the switch shows on and cannot be turned off
  await page.evaluate(() => { const T = window.__tilebloom; T.data.v3.prefs.patterns = false; T.show('settings'); });
  await page.click('label:has([data-set="highContrast"])');
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  assert.equal(await page.getAttribute('html', 'data-patterns'), 'on');
  assert.equal(await page.isChecked('[data-pref="patterns"]'), true);
  assert.equal(await page.isDisabled('[data-pref="patterns"]'), true);
  await page.context().close();
});

// A wrong tap draws a cross on the tapped thing (and a right one a tick), never colour alone.
const WRONG = {
  trials: () => {
    const d = window.__tilebloom.shell.state.handle.debug;
    if (d.phase() !== 'answer') return null;
    const right = d.answerEl();
    const el = [...document.querySelectorAll('#p-stage [data-v]')].find((e) => e !== right && e.offsetParent && !e.closest('[hidden]'));
    return el || null;
  },
  glow: () => {
    const d = window.__tilebloom.shell.state.handle.debug;
    if (d.phase() !== 'recall') return null;
    const skip = new Set([...d.pattern(), ...d.rings()]);
    const cells = [...document.querySelectorAll('#p-stage .glow-cell')];
    return cells.find((c, i) => !skip.has(i)) || null;
  },
  stones: () => {
    const d = window.__tilebloom.shell.state.handle.debug;
    if (d.phase() !== 'recall') return null;
    const w = d.want()[0];
    const els = [...document.querySelectorAll('#p-stage .stone')];
    return els.find((e) => +e.dataset.i !== w) || null;
  },
};
for (const id of ['spin', 'glow', 'stones', 'sum', 'ink', 'odd', 'twin', 'nextup']) {
  test(`${id}: a wrong tap shows a cross mark`, async () => {
    const page = await openAt(browser, srv.url, [360, 800], VET);
    await beginGame(page, id, 3);
    await page.evaluate(() => {
      window.__marks = [];
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains('fb-mark')) window.__marks.push(n.className); })))
        .observe(document.getElementById('play'), { childList: true, subtree: true });
    });
    let pt = null;
    for (let guard = 0; guard < 200 && !pt; guard++) {
      if (id === 'spin') {
        pt = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; const o = d.order(); return d.pos(o[o.length - 1]); });
      } else {
        pt = await page.evaluate((src) => {
          const el = (0, eval)(`(${src})`)();
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
        }, (WRONG[id] || WRONG.trials).toString());
      }
      if (!pt) await page.waitForTimeout(100);
    }
    assert.ok(pt, `${id}: found a wrong target`);
    await page.mouse.click(pt.x, pt.y);
    await page.waitForFunction(() => window.__marks.length > 0, null, { timeout: 5000 });
    assert.ok((await page.evaluate(() => window.__marks)).some((c) => c.includes('mark-cross')), `${id}: a cross`);
    await page.context().close();
  });
}
