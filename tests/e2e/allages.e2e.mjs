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
const GAMES = ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup'];
const quit = (p) => p.evaluate(() => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.howto.close(); document.getElementById('modal').classList.add('hidden'); T.show('home'); });
const settle = (p) => p.waitForTimeout(280);

export const SCREENS = {
  home: async (p) => { await quit(p); },
  games: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('games')); },
  me: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('stats')); },
  skills: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('skills')); },
  records: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('records-screen')); },
  calendar: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('stats')); await p.click('#me-calendar'); },
  settings: async (p) => { await quit(p); await p.evaluate(() => window.__tilebloom.show('settings')); },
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
