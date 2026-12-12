// End-to-end tests for WP5: onboarding, rate prompt, reminders, share, backup, what's new
// (DESIGN-v3 §7.1, §7.2, §8.1–8.4, §8.6). Run: npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, DEVICES, BROWSER } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const KEY = 'tilebloom.v1';
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const FORBIDDEN = /enjoy|like (the|this) app|rate us/i;

// Open with a given seed (written only when storage is empty, so reloads keep the save).
// seed === null → empty storage (a fresh install).
async function openWith(seed, device = 'Pixel 7') {
  const ctx = await browser.newContext({ ...DEVICES[device], ...(BROWSER === 'chromium' ? {} : { isMobile: undefined }) });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  if (seed) await page.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(seed)]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const visible = (page, sel) => page.isVisible(sel);
const forbiddenText = (page) => page.evaluate((src) => new RegExp(src, 'i').test(document.body.textContent), FORBIDDEN.source);

// ---- game drivers (same approach as games.e2e.mjs)
const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
const dbg = (page, expr, arg) => page.evaluate(([e, a]) => {
  const d = window.__tilebloom.shell.state.handle && window.__tilebloom.shell.state.handle.debug;
  return d ? new Function('d', 'a', `return (${e})`)(d, a) : null;
}, [expr, arg]);
async function tapAt(page, x, y) { await page.touchscreen.tap(x, y); }
async function waitResults(page) { await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 }); }
async function playGlow(page) {
  for (let guard = 0; guard < 200 && (await phase(page)) === 'play'; guard++) {
    if ((await dbg(page, 'd.phase()')) === 'recall') {
      for (const i of await dbg(page, 'd.pattern()')) {
        const box = await page.locator(`.cell[data-i="${i}"]`).boundingBox();
        await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(40);
      }
    }
    await page.waitForTimeout(100);
  }
  await waitResults(page);
}
async function playSpin(page) {
  for (let guard = 0; guard < 60 && (await phase(page)) === 'play'; guard++) {
    const n = await dbg(page, 'd.next()');
    if (n == null) break;
    const p = await dbg(page, 'd.pos(a)', n);
    await tapAt(page, p.x, p.y);
    await page.waitForTimeout(30);
  }
  await waitResults(page);
}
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
  await waitResults(page);
}
async function playVine(page) {
  const answer = await dbg(page, 'd.answer()');
  for (let i = 0; i < answer.length; i++) {
    if ((await page.evaluate((i) => window.__tilebloom.shell.state.handle.debug.slotEl(i).textContent.trim(), i))) continue;
    const box = await page.locator(`#p-stage .vine-key[data-k="${answer[i]}"]`).boundingBox();
    await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(40);
  }
  const box = await page.locator('#p-stage .vine-check').boundingBox();
  await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
  await waitResults(page);
}
const PLAY = { spin: playSpin, glow: playGlow, sum: playTrials, ink: playTrials, odd: playTrials, nextup: playTrials, vine: playVine };
async function beginFree(page, id, level) {
  await page.evaluate(([id, level]) => { const T = window.__tilebloom; T.data.xp = Math.max(T.data.xp, 2000); T.startGame(id, level); T.shell.begin(); }, [id, level]);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
}

// ---------------------------------------------------------------- onboarding
test('onboarding: fresh install shows the cards over the hub; Play my first game starts the coached first stage', async () => {
  const page = await openWith(null);
  assert.equal(await visible(page, '#onboard'), true);
  assert.equal(await page.evaluate(() => document.querySelector('#home').classList.contains('hidden')), false, '#home not hidden underneath');
  assert.equal(await page.getAttribute('#onboard', 'role'), 'dialog');
  assert.equal(await visible(page, '#ob-skip'), true);
  assert.equal(await page.locator('#ob-dots i').count(), 3);
  assert.match(await page.textContent('#ob-cards .ob-card:not([hidden])'), /Welcome to Tilebloom/);
  assert.equal(await visible(page, '#ob-start'), false);
  await page.click('#ob-next');
  assert.match(await page.textContent('#ob-cards .ob-card:not([hidden])'), /Mind Trail/);
  await page.click('#ob-next');
  assert.match(await page.textContent('#ob-cards .ob-card:not([hidden])'), /Yours, offline/);
  assert.equal(await visible(page, '#ob-next'), false);
  assert.equal(await visible(page, '#ob-start'), true);
  assert.equal((await page.textContent('#ob-start')).trim(), 'Play my first game');
  await page.click('#ob-start');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.equal(await visible(page, '#onboard'), false);
  assert.match(await page.textContent('#intro-wk'), /Mind Trail · Stage 1 · Game 1 of 3/);
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.coach), true, 'coach mode on');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.onboarded), true);
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.waitForTimeout(300);
  assert.equal(await visible(page, '#onboard'), false, 'not shown again after reload');
  assert.equal(await visible(page, '#whatsnew'), false, 'fresh install: no what’s-new card');
  noErrors(page);
  await page.context().close();
});

test('onboarding: Skip on card 1 lands on the hub with #btn-play clickable', async () => {
  const page = await openWith(null, 'Galaxy S9+ (small)');
  await page.waitForSelector('#onboard:not(.hidden)');
  await page.click('#ob-skip');
  assert.equal(await visible(page, '#onboard'), false);
  const d = await page.evaluate(() => window.__tilebloom.data.v3);
  assert.equal(d.onboarded, true);
  assert.equal(d.coached, true);
  await page.click('#btn-play'); // fails if anything still covers it
  await page.waitForSelector('#game:not(.hidden)');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await visible(page, '#onboard'), false);
  noErrors(page);
  await page.context().close();
});

test('onboarding: never shown for { tutorialDone: true } or an existing player; swipe moves cards', async () => {
  for (const seed of [{ tutorialDone: true }, { level: 5, xp: 0 }, { games: { spin: { level: 2, plays: 1 } } }]) {
    const page = await openWith(seed);
    await page.waitForTimeout(300);
    assert.equal(await visible(page, '#onboard'), false, JSON.stringify(seed));
    assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.onboarded), true, 'existing saves are marked onboarded silently');
    noErrors(page);
    await page.context().close();
  }
  // replay from settings: swipe works, #ob-start reads "Done" and only closes
  const page = await openWith({ tutorialDone: true });
  await page.click('#btn-settings');
  await page.click('#btn-tour');
  await page.waitForSelector('#onboard:not(.hidden)');
  const box = await page.locator('#ob-cards').boundingBox();
  const y = box.y + box.height / 2;
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(box.x + box.width * 0.8, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 4 });
    await page.mouse.up();
  }
  assert.match(await page.textContent('#ob-cards .ob-card:not([hidden])'), /Yours, offline/);
  assert.equal((await page.textContent('#ob-start')).trim(), 'Done');
  await page.click('#ob-start');
  assert.equal(await visible(page, '#onboard'), false);
  assert.equal(await visible(page, '#settings'), true);
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.phase), 'idle', 'tour does not start a game');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- rate prompt
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
// sessions/playDays are kept high enough that meta's own session counting cannot change the outcome
const eligibleV3 = (o = {}) => ({ rev: 1, onboarded: true, firstDay: daysAgo(10), seenVersion: '3.2.0', sessions: 20, playDays: 5, lastPlayDay: daysAgo(1), rate: { asks: [], lastVersion: null }, ...o });
async function stubReview(page) {
  await page.evaluate(() => {
    const T = window.__tilebloom;
    window.__reviews = 0;
    T.native.requestReview = async () => { window.__reviews++; return true; };
    T.rate.__platform('android');
  });
}
const reviews = (page) => page.evaluate(() => window.__reviews);

test('rate: a 3-star free session asks once after ≤ 3 s; never again within the cooldown; no pre-prompt', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  assert.equal(await reviews(page), 0, 'not immediately');
  assert.equal(await forbiddenText(page), false);
  await page.waitForFunction(() => window.__reviews > 0, null, { timeout: 3000 });
  assert.equal(await reviews(page), 1);
  assert.equal(await forbiddenText(page), false);
  const asks = await page.evaluate(() => window.__tilebloom.data.v3.rate);
  assert.deepEqual(asks.asks.length, 1);
  assert.equal(asks.lastVersion, '3.3.0');
  // a second 3-star session: no second ask
  await page.click('#r-next');
  await page.waitForSelector('#intro:not(.hidden)');
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await playGlow(page);
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 1);
  assert.equal(await forbiddenText(page), false);
  noErrors(page);
  await page.context().close();
});

test('rate: a failed session never asks, nor does a pass right after it; too few sessions never asks', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await beginFree(page, 'spin', 3);
  await dbg(page, 'd.setTimeLeft(0.2)');
  await waitResults(page);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 0, 'fail never asks');
  // within 120 s of the fail, a 3-star pass does not ask either
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 0, 'no ask within 120 s of a fail');
  assert.equal(await forbiddenText(page), false);
  noErrors(page);
  await page.context().close();

  const p2 = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3({ sessions: 6 }) });
  await stubReview(p2);
  await beginFree(p2, 'glow', 1);
  await playGlow(p2);
  assert.equal(await p2.locator('#r-stars span:not(.off)').count(), 3);
  await p2.waitForTimeout(3200);
  assert.equal(await reviews(p2), 0, 'below 8 sessions never asks');
  noErrors(p2);
  await p2.context().close();
});

test('rate: a tap during the wait or leaving the screen cancels the ask; web never asks', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  await page.click('#r-home');
  await page.waitForTimeout(3000);
  assert.equal(await reviews(page), 0, 'left the screen');
  await page.evaluate(() => window.__tilebloom.rate.__platform('web'));
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  await page.waitForTimeout(3000);
  assert.equal(await reviews(page), 0, 'web');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- settings: rate, backup
test('settings: Rate Tilebloom opens the listing (never the review API); backup code restores progress', async () => {
  const page = await openWith({ tutorialDone: true, level: 37, xp: 900, stars: { 1: 3, 2: 2 }, streak: { count: 4, best: 4, last: today(), freezes: 0, days: {} } });
  assert.match(await page.textContent('#home-level'), /Level 37/);
  await page.evaluate(() => {
    window.__opened = []; window.__reviews = 0;
    window.open = (u) => { window.__opened.push(String(u)); return null; };
    window.__tilebloom.native.requestReview = async () => { window.__reviews++; };
  });
  await page.click('#btn-settings');
  assert.ok(await page.locator('#btn-rate').count());
  await page.click('#btn-rate');
  const opened = await page.evaluate(() => window.__opened);
  assert.equal(opened.length, 1);
  assert.match(opened[0], /details\?id=com\.tilebloom\.mahjong/);
  assert.equal(await reviews(page), 0);
  // export
  await page.click('#btn-export');
  await page.waitForSelector('#backup-code');
  const code = await page.inputValue('#backup-code');
  assert.ok(code.startsWith('TB1.'), code.slice(0, 10));
  assert.match(await page.textContent('#backup-panel'), /Player level \d+ · 36 levels · 4-day streak/);
  // reset everything
  await page.click('#btn-reset');
  await page.locator('#m-actions .btn', { hasText: 'Erase everything' }).click();
  await page.waitForSelector('#home:not(.hidden)');
  assert.match(await page.textContent('#home-level'), /Level 1/);
  // import: a damaged code is refused with the reason
  await page.click('#btn-settings');
  await page.click('#btn-import');
  await page.fill('#import-code', code.slice(0, 30) + (code[30] === 'A' ? 'B' : 'A') + code.slice(31));
  await page.click('#import-check');
  assert.equal(await page.getAttribute('#import-result [data-reason]', 'data-reason'), 'checksum');
  await page.fill('#import-code', 'not a code');
  await page.click('#import-check');
  assert.equal(await page.getAttribute('#import-result [data-reason]', 'data-reason'), 'format');
  // the real code: compare, confirm, reload
  await page.fill('#import-code', code);
  await page.click('#import-check');
  assert.match(await page.textContent('#import-result'), /36 levels/);
  await page.click('#import-replace');
  await Promise.all([page.waitForEvent('load'), page.click('#import-confirm')]);
  await page.waitForSelector('#home:not(.hidden)');
  assert.match(await page.textContent('#home-level'), /Level 37/);
  assert.equal(await visible(page, '#onboard'), false);
  noErrors(page);
  await page.context().close();
});

test('share: app share copies on the web and toasts "Copied"; result share text', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000 });
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true });
  });
  await page.click('#btn-settings');
  await page.click('#btn-share-app');
  await page.waitForFunction(() => window.__copied.length === 1);
  assert.match(await page.evaluate(() => window.__copied[0]), /^Tilebloom: calm daily focus games and Mahjong\. Offline, no ads\.\nhttps:\/\/play\.google\.com\/store\/apps\/details\?id=com\.tilebloom\.mahjong$/);
  assert.match(await page.textContent('#toast'), /Copied/);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await visible(page, '#r-share'), true);
  await page.click('#r-share');
  await page.waitForFunction(() => window.__copied.length === 2);
  assert.match(await page.evaluate(() => window.__copied[1]), /^Tilebloom · Glow Grid Level 1 · ★★★ · [\d,]+ points\nhttps:\/\/play\.google\.com\//);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- reminders
async function finishWorkoutQuick(page) {
  // mark two slots done, then play the last one for real
  await page.evaluate(() => {
    const T = window.__tilebloom;
    T.data.xp = Math.max(T.data.xp, 2000);
    T.show('home');
    const t = T.progress.planStage(T.data);
    t.slots.slice(0, 2).forEach((s) => { s.done = true; s.stars = 2; s.score = 100; });
    T.startWorkout();
  });
  await page.waitForSelector('#intro:not(.hidden)');
  const id = await page.evaluate(() => window.__tilebloom.shell.state.gameId);
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await PLAY[id](page);
  assert.equal((await page.textContent('#r-next')).trim(), 'Finish stage');
  await page.click('#r-next');
  await page.waitForSelector('#wdone:not(.hidden)');
}
async function stubNotifs(page, granted = true) {
  await page.evaluate((granted) => {
    const N = window.__tilebloom.native;
    window.__perm = { asks: 0, state: 'prompt' };
    window.__sched = []; window.__cancel = [];
    N.notifPermission = async (ask) => {
      if (ask) { window.__perm.asks++; window.__perm.state = granted ? 'granted' : 'denied'; }
      return window.__perm.state;
    };
    N.scheduleNotifs = async (list) => { window.__sched.push(list.map((n) => ({ id: n.id, at: +n.at, title: n.title }))); return true; };
    N.cancelNotifs = async (ids) => { window.__cancel.push(ids.slice()); return true; };
  }, granted);
}

test('reminders: offer after the first daily stage; permission only on "Remind me"; 7 notifications 1001–1007', async () => {
  const page = await openWith({ tutorialDone: true });
  await stubNotifs(page);
  await finishWorkoutQuick(page);
  await page.waitForSelector('#wd-remind:not([hidden])');
  assert.match(await page.textContent('#wd-remind'), /Want a nudge tomorrow\?/);
  assert.equal(await page.inputValue('#wd-remind-time'), '19:00');
  assert.equal(await page.evaluate(() => window.__perm.asks), 0, 'no permission request before the tap');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__perm.asks), 0);
  await page.fill('#wd-remind-time', '08:15');
  await page.click('#wd-remind-yes');
  await page.waitForFunction(() => window.__sched.length > 0);
  assert.equal(await page.evaluate(() => window.__perm.asks), 1);
  const r = await page.evaluate(() => window.__tilebloom.data.v3.remind);
  assert.deepEqual({ on: r.on, hour: r.hour, minute: r.minute, asked: r.asked }, { on: true, hour: 8, minute: 15, asked: 1 });
  const list = await page.evaluate(() => window.__sched.at(-1));
  assert.deepEqual(list.map((n) => n.id), [1001, 1002, 1003, 1004, 1005, 1006, 1007]);
  assert.equal(list[0].title, 'Your next Mind Trail stage is ready');
  const first = new Date(list[0].at);
  assert.equal(first.getHours(), 8); assert.equal(first.getMinutes(), 15);
  assert.ok(first.toDateString() !== new Date().toDateString(), 'daily goal done today: first reminder tomorrow');
  assert.match(await page.textContent('#wd-remind'), /Reminder set for 08:15/);
  // settings: the switch reflects it; turning it off cancels 1001–1007
  await page.click('#wd-home');
  await page.click('#btn-settings');
  await page.waitForSelector('#set-remind:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), true);
  assert.equal(await page.inputValue('#remind-time'), '08:15');
  await page.evaluate(() => { window.__cancel = []; });
  await page.uncheck('#remind-on');
  await page.waitForFunction(() => window.__cancel.length > 0);
  assert.deepEqual(await page.evaluate(() => window.__cancel[0]), [1001, 1002, 1003, 1004, 1005, 1006, 1007]);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.on), false);
  noErrors(page);
  await page.context().close();
});

test('reminders: hidden on the web when unsupported; denied permission turns the switch off with a hint', async () => {
  const page = await openWith({ tutorialDone: true });
  await finishWorkoutQuick(page); // real native module on the web: 'unsupported'
  await page.waitForTimeout(400);
  assert.equal(await visible(page, '#wd-remind'), false);
  assert.equal(await visible(page, '#wd-share'), true);
  await page.click('#wd-home');
  await page.click('#btn-settings');
  await page.waitForTimeout(200);
  assert.equal(await visible(page, '#set-remind'), false);
  await page.click('#settings [data-home]');
  await stubNotifs(page, false);
  await page.click('#btn-settings');
  await page.waitForSelector('#set-remind:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), false, 'off by default');
  await page.click('#remind-on'); // the switch flips back once the OS denies
  await page.waitForSelector('#remind-note:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), false);
  assert.match(await page.textContent('#remind-note'), /settings/);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.on), false);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- what's new
test('what’s new: shown to an updated player, gone after "Got it" and reload; never for fresh saves', async () => {
  const page = await openWith({ tutorialDone: true, level: 30, xp: 1200, stars: { 1: 3, 2: 3 }, schema: 2 });
  await page.waitForSelector('#whatsnew:not([hidden])');
  assert.match(await page.textContent('#whatsnew'), /Four new games: Word Vine, Letter Drift, Stepping Stones, Twin Turn/);
  assert.equal(await page.locator('#whatsnew li').count(), 3);
  assert.equal(await visible(page, '#onboard'), false);
  await page.click('#whatsnew-ok');
  assert.equal(await visible(page, '#whatsnew'), false);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.seenVersion), '3.3.0');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.waitForTimeout(300);
  assert.equal(await visible(page, '#whatsnew'), false);
  // the same content from settings, as a sheet
  await page.click('#btn-settings');
  await page.click('#btn-whatsnew');
  await page.waitForSelector('#modal:not(.hidden)');
  assert.match(await page.textContent('#m-body'), /New games now unlock as you finish stages/);
  noErrors(page);
  await page.context().close();

  for (const seed of [{ tutorialDone: true }, null]) {
    const p = await openWith(seed);
    await p.waitForTimeout(300);
    assert.equal(await visible(p, '#whatsnew'), false, JSON.stringify(seed));
    assert.equal(await p.evaluate(() => window.__tilebloom.data.v3.seenVersion), '3.3.0', 'set silently');
    noErrors(p);
    await p.context().close();
  }
});
