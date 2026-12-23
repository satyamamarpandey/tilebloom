// End-to-end tests for the rate prompt, reminders, share, backup and what's new (DESIGN-v3 §8.1–8.4,
// §8.6; DESIGN-v4 §1.4 names). The welcome sheet moved to onboard.e2e.mjs. Run: npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, DEVICES, BROWSER, typeLock, openSettings, closeWhatsNew, APP_VERSION, gamesReady } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const KEY = 'tilebloom.v1';
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const FORBIDDEN = /enjoy|like (the|this) app|rate us/i;

// Open with a given seed (written only when storage is empty, so reloads keep the save).
// seed === null → empty storage (a fresh install).
async function openWith(seed, device = 'Pixel 7', { keepSheet = false } = {}) {
  const ctx = await browser.newContext({ ...DEVICES[device], ...(BROWSER === 'chromium' ? {} : { isMobile: undefined }) });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  if (seed) await page.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(seed)]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  await gamesReady(page);
  if (!keepSheet) await closeWhatsNew(page);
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
  // 5.1 levels are longer: play until the round ends (time-based, for slow CI runners)
  const until = Date.now() + 240000;
  while (Date.now() < until && (await phase(page)) === 'play') {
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
  await typeLock(page, await dbg(page, 'd.answer()'));
  await waitResults(page);
}
const PLAY = { spin: playSpin, glow: playGlow, sum: playTrials, ink: playTrials, odd: playTrials, nextup: playTrials, vine: playVine };
async function beginFree(page, id, level) {
  await page.evaluate(([id, level]) => { const T = window.__tilebloom; T.data.v3.trail = { stage: 18, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.startGame(id, level); T.howto.close(true); T.shell.begin(); }, [id, level]);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
}

// ---------------------------------------------------------------- rate prompt
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
// sessions/playDays are kept high enough that meta's own session counting cannot change the outcome
const eligibleV3 = (o = {}) => ({ rev: 1, onboarded: true, firstDay: daysAgo(10), seenVersion: '3.2.0', sessions: 20, playDays: 5, lastPlayDay: daysAgo(1), rate: { asks: [], lastVersion: null }, prefs: { clock: 'on', clockAsked: true }, ...o }); // 5.0: plays Timed
async function stubReview(page) {
  await page.evaluate(() => {
    const T = window.__tilebloom;
    window.__reviews = 0;
    T.native.requestReview = async () => { window.__reviews++; return true; };
    T.rate.__platform('android');
  });
}
const reviews = (page) => page.evaluate(() => window.__reviews);

// 5.0 (DESIGN-v5 §6.7): four moments (goal sheet on a streak of 2+, a 3-star boss, all five daily
// puzzles, a new-game banner); never in the first session, after an automatic how-to or rung 3
const newGame = (page) => page.evaluate(() => window.__tilebloom.shell.showWorkoutDone({ stage: 1, daily: false, streak: 2, milestone: 0, xp: 15, levelUp: 0, unlocked: [], games: [{ id: 'sum' }] }));

test('rate: a new-game banner asks once after 2.5 s; a 3-star boss then does not (cooldown); no pre-prompt', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await newGame(page);
  await page.waitForSelector('#wdone:not(.hidden)');
  assert.equal(await reviews(page), 0, 'not immediately');
  await page.waitForFunction(() => window.__reviews > 0, null, { timeout: 4000 });
  assert.equal(await reviews(page), 1);
  assert.equal(await forbiddenText(page), false);
  const r = await page.evaluate(() => window.__tilebloom.data.v3.rate);
  assert.equal(r.asks.length, 1);
  assert.equal(r.lastVersion, APP_VERSION);
  await beginFree(page, 'glow', 10);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 1, 'the cooldown holds');
  noErrors(page);
  await page.context().close();
});

test('rate: a 3-star boss asks; a 3-star level that is not a boss does not', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 0, 'a plain level is no longer a moment');
  await beginFree(page, 'glow', 10);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  await page.waitForFunction(() => window.__reviews > 0, null, { timeout: 4000 });
  assert.equal(await reviews(page), 1);
  noErrors(page);
  await page.context().close();
});

// 5.2 (DESIGN-v5.2 §2.9): one sheet at a time. The goal moment waits for the next visit to Today.
test('rate: the goal sheet on the second day in a row asks on the next visit to Today, not straight after', async () => {
  const seed = { tutorialDone: true, xp: 2000, v3: eligibleV3(), streak: { count: 1, best: 1, last: daysAgo(1), freezes: 0, days: { [daysAgo(1)]: 1 } } };
  const page = await openWith(seed);
  await stubReview(page);
  await finishWorkoutQuick(page);
  await page.waitForTimeout(2600);
  assert.equal(await reviews(page), 0, 'not while the sheet is open');
  await page.click('#gs-continue');
  await page.waitForSelector('#goal', { state: 'hidden' });
  await page.waitForTimeout(3000);
  assert.equal(await reviews(page), 0, 'not back to back with the goal sheet');
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.show('home'); });
  await page.waitForFunction(() => window.__reviews > 0, null, { timeout: 5000 });
  assert.equal(await reviews(page), 1);
  noErrors(page);
  await page.context().close();
});

test('rate: all five daily puzzles solved asks once', async () => {
  const seed = { tutorialDone: true, xp: 2000, v3: { ...eligibleV3(), help: { seen: { vine: true }, auto: {}, repeat: {} } } };
  const page = await openWith(seed);
  await stubReview(page);
  await page.evaluate(async () => {
    const D = await import('./js/daily.js');
    const T = window.__tilebloom, k = T.progress.today();
    T.data.v3.trail = { stage: 18, slots: null, prev: [], bonus: false };
    T.progress.grantUnlocks(T.data);
    for (const slot of ['grid', 'path', 'forge', 'mix']) D.finish(T.data, k, slot, { passed: true, stars: 3 });
    T.shell.openDaily();
  });
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'daily' && ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await playVine(page);
  await page.waitForFunction(() => window.__reviews > 0, null, { timeout: 4000 });
  assert.equal(await reviews(page), 1);
  noErrors(page);
  await page.context().close();
});

test('rate: never in a first session, after an automatic how-to, within 120 s of a miss, or on the web', async () => {
  // first session (and too few sessions)
  const p1 = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3({ sessions: 0 }) });
  await stubReview(p1);
  await newGame(p1);
  await p1.waitForTimeout(3200);
  assert.equal(await reviews(p1), 0, 'first session');
  noErrors(p1);
  await p1.context().close();
  // two misses reopen the how-to by itself: no ask for the rest of the session
  const p2 = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(p2);
  await p2.evaluate(() => {
    const T = window.__tilebloom;
    T.data.v3.trail = { stage: 18, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data);
    T.data.v3.pace.spin = { ...(T.data.v3.pace.spin || {}), fr: 2 }; // two misses in a row
    T.startGame('spin', 3); T.howto.close(true); T.shell.start();
  });
  await p2.waitForFunction(() => window.__tilebloom.howto.isOpen());
  await p2.evaluate(() => { window.__tilebloom.howto.close(true); window.__tilebloom.show('home'); });
  await newGame(p2);
  await p2.waitForTimeout(3200);
  assert.equal(await reviews(p2), 0, 'after an automatic how-to');
  noErrors(p2);
  await p2.context().close();
  // a miss less than 120 s ago
  const p3 = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(p3);
  await beginFree(p3, 'spin', 3); await dbg(p3, 'd.setTimeLeft(0.2)'); await waitResults(p3);
  await newGame(p3);
  await p3.waitForTimeout(3200);
  assert.equal(await reviews(p3), 0, 'within 120 s of a miss');
  // the web
  await p3.evaluate(() => { window.__tilebloom.rate.__platform('web'); });
  noErrors(p3);
  await p3.context().close();
  const p4 = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(p4);
  await p4.evaluate(() => window.__tilebloom.rate.__platform('web'));
  await newGame(p4);
  await p4.waitForTimeout(3200);
  assert.equal(await reviews(p4), 0, 'web');
  noErrors(p4);
  await p4.context().close();
});

test('rate: a tap during the wait or leaving the screen cancels the ask', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000, v3: eligibleV3() });
  await stubReview(page);
  await newGame(page);
  await page.waitForSelector('#wdone:not(.hidden)');
  await page.click('#wd-home');
  await page.waitForTimeout(3200);
  assert.equal(await reviews(page), 0, 'left the screen');
  await newGame(page);
  await page.waitForTimeout(500);
  await page.mouse.click(5, 5);
  await page.waitForTimeout(3000);
  assert.equal(await reviews(page), 0, 'a tap cancels');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- settings: rate, backup
test('settings: Rate Brain Games opens the listing (never the review API); backup code restores progress', async () => {
  const sum = { level: 37, stars: { 1: 3, 2: 2 }, best: {}, plays: 40, top: [] };
  const page = await openWith({ tutorialDone: true, xp: 900, games: { sum }, streak: { count: 4, best: 4, last: today(), freezes: 0, days: {} } });
  const sumLevel = () => page.evaluate(() => window.__tilebloom.data.games.sum.level);
  assert.equal(await sumLevel(), 37);
  await page.evaluate(() => {
    window.__opened = []; window.__reviews = 0;
    window.open = (u) => { window.__opened.push(String(u)); return null; };
    window.__tilebloom.native.requestReview = async () => { window.__reviews++; };
  });
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  assert.equal((await page.textContent('#btn-rate')).trim(), 'Rate Brain Games');
  assert.equal((await page.textContent('#btn-share-app')).trim(), 'Share Brain Games');
  await page.click('#btn-rate');
  const opened = await page.evaluate(() => window.__opened);
  assert.equal(opened.length, 1);
  assert.match(opened[0], /details\?id=com\.thinkbloom\.braingames/);
  assert.equal(await reviews(page), 0);
  // export
  await page.click('#btn-export');
  await page.waitForSelector('#backup-code');
  const code = await page.inputValue('#backup-code');
  assert.ok(code.startsWith('TB1.'), code.slice(0, 10));
  assert.match(await page.textContent('#backup-panel'), /Rank \d+ · 36 levels · 4 days in a row/);
  // reset everything
  await page.click('#btn-reset');
  await page.locator('#m-actions .btn', { hasText: 'Reset' }).click();
  await page.locator('#m-actions .btn', { hasText: 'Erase everything' }).click();
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await sumLevel(), 1);
  // import: a damaged code is refused with the reason
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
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
  assert.equal(await sumLevel(), 37);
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
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.click('#btn-share-app');
  await page.waitForFunction(() => window.__copied.length === 1);
  assert.match(await page.evaluate(() => window.__copied[0]), /^Brain Games: quick puzzles for words, math, memory and logic\. Offline, no ads\.\nhttps:\/\/play\.google\.com\/store\/apps\/details\?id=com\.thinkbloom\.braingames$/);
  assert.match(await page.textContent('#toast'), /Copied/);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await visible(page, '#r-share'), true);
  await page.click('#r-share');
  await page.click('#m-actions .btn.primary'); // 6.0: Share my result, or challenge a friend
  await page.waitForFunction(() => window.__copied.length === 2);
  assert.match(await page.evaluate(() => window.__copied[1]), /^Brain Games · Glow Grid level 1 · ★★★ · [\d,]+ points\nhttps:\/\/play\.google\.com\//);
  noErrors(page);
  await page.context().close();
});

test('share cards (WP18): with canShare true the share gets a PNG over 20 KB and the text; with it false, the text alone', async () => {
  const page = await openWith({ tutorialDone: true, xp: 2000 });
  const stub = (can) => page.evaluate((can) => {
    window.__shared = [];
    Object.defineProperty(navigator, 'canShare', { value: () => can, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async (d) => { window.__shared.push({ text: d.text, files: (d.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })) }); }, configurable: true });
  }, can);
  await stub(true);
  await beginFree(page, 'glow', 1);
  await playGlow(page);
  await page.click('#r-share');
  await page.click('#m-actions .btn.primary'); // 6.0: Share my result, or challenge a friend
  await page.waitForFunction(() => window.__shared.length === 1);
  const a = await page.evaluate(() => window.__shared[0]);
  assert.equal(a.files.length, 1);
  assert.equal(a.files[0].type, 'image/png');
  assert.ok(a.files[0].size > 20000, `${a.files[0].size} bytes`);
  assert.match(a.text, /^Brain Games · Glow Grid level 1 · ★★★ · [\d,]+ points\nhttps:\/\/play\.google\.com\//);
  await stub(false);
  await page.click('#r-share');
  await page.click('#m-actions .btn.primary'); // 6.0: Share my result, or challenge a friend
  await page.waitForFunction(() => window.__shared.length === 1);
  const b = await page.evaluate(() => window.__shared[0]);
  assert.equal(b.files.length, 0);
  assert.match(b.text, /^Brain Games · Glow Grid level 1/);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- reminders
async function finishWorkoutQuick(page) {
  // mark two slots done (two games of today's goal), then play the last one for real: the goal sheet
  await page.evaluate(() => {
    const T = window.__tilebloom;
    T.data.xp = Math.max(T.data.xp, 2000);
    T.data.v3.goal = { day: T.progress.today(), n: 2 };
    T.show('home');
    const t = T.progress.planStage(T.data);
    t.slots.slice(0, 2).forEach((s) => { s.done = true; s.stars = 2; s.score = 100; });
    T.startWorkout();
  });
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
  const id = await page.evaluate(() => { window.__tilebloom.howto.close(true); return window.__tilebloom.shell.state.gameId; });
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await PLAY[id](page);
  assert.equal((await page.textContent('#r-next')).trim(), 'Continue');
  await page.waitForSelector('#goal:not(.hidden)');
}
// 5.2 (DESIGN-v5.2 §2.9): the reminder question is its own sheet (#modal), after Continue
const REMIND = 'Want a reminder tomorrow?';
const remindShown = (page) => page.evaluate((t) => !document.getElementById('modal').classList.contains('hidden') && document.getElementById('m-title').textContent === t, REMIND);
async function continueGoal(page) {
  await page.click('#gs-continue');
  await page.waitForSelector('#goal', { state: 'hidden' });
  await page.waitForTimeout(300); // the question waits for the permission check
}
async function answerRemind(page, label) {
  await page.waitForFunction((t) => document.getElementById('m-title').textContent === t && !document.getElementById('modal').classList.contains('hidden'), REMIND);
  await page.click(`#m-actions .btn:text-is("${label}")`);
  // the sheet closes, or (after Yes) answers on a sheet of its own
  await page.waitForFunction((t) => document.getElementById('modal').classList.contains('hidden') || document.getElementById('m-title').textContent !== t, REMIND);
}
// Keep playing on the goal sheet (and Not now if asked), then on to the stage-complete screen
async function leaveGoal(page) {
  if (await visible(page, '#goal')) await continueGoal(page);
  if (await remindShown(page)) await answerRemind(page, 'Not now');
  if (await visible(page, '#results')) await page.click('#r-next');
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
    N.scheduleNotifs = async (list) => { window.__sched.push(list.map((n) => ({ id: n.id, at: +n.at, title: n.title, channelId: n.channelId }))); return true; };
    N.cancelNotifs = async (ids) => { window.__cancel.push(ids.slice()); return true; };
  }, granted);
}

test('reminders: the question comes after Continue on the first goal sheet; two buttons, four times; permission only on "Remind me"; five notifications', async () => {
  const page = await openWith({ tutorialDone: true, v3: { prefs: { clock: 'on', clockAsked: true } } });
  await stubNotifs(page);
  // two games: no goal yet, no question anywhere
  for (let k = 0; k < 2; k++) {
    await page.evaluate(() => { const T = window.__tilebloom; T.startGame('spin', 3); T.howto.close(true); T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
    await dbg(page, 'd.setTimeLeft(0.1)');
    await waitResults(page);
    assert.equal(await visible(page, '#goal'), false);
    assert.equal(await remindShown(page), false);
  }
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.asked), 0);
  await finishWorkoutQuick(page);
  // the goal sheet: Keep playing and Done, no points, and nothing else open over it
  assert.deepEqual(await page.$$eval('#goal .btn', (b) => b.filter((x) => x.getClientRects().length).map((x) => x.textContent.trim())), ['Keep playing', 'Done']);
  assert.equal((await page.textContent('#gs-title')).trim(), "Today's goal done");
  assert.match((await page.textContent('#gs-line')).trim(), /^\d+ days? in a row$/);
  assert.doesNotMatch(await page.textContent('#goal'), /points/);
  await page.waitForTimeout(400);
  assert.equal(await visible(page, '#modal'), false, 'one sheet at a time');
  await continueGoal(page);
  await page.waitForFunction(() => !document.getElementById('modal').classList.contains('hidden'));
  assert.equal((await page.textContent('#m-title')).trim(), REMIND);
  assert.match((await page.textContent('#rq-line')).trim(), /^One reminder a day, at .+\. You can change the time in Settings\.$/);
  assert.deepEqual(await page.$$eval('#m-actions .btn', (b) => b.map((x) => [x.textContent.trim(), x.classList.contains('primary')])), [['Remind me', true], ['Not now', false]]);
  // 6.0 (DESIGN-v6 §6.15): four times of day, one chosen; the body line follows the choice
  assert.deepEqual(await page.$$eval('#modal .rm-seg [data-t]', (b) => b.map((x) => x.textContent.trim())), ['Morning', 'Midday', 'Evening', 'Night']);
  assert.equal(await page.locator('#modal .rm-seg [aria-checked="true"]').count(), 1);
  assert.equal(await page.locator('#modal .rm-step').count(), 0, 'the half-hour steps stay in Settings');
  await page.click('#modal [data-t="12:30"]');
  assert.match((await page.textContent('#m-body')).trim(), /at 12:30 PM\./);
  assert.equal(await page.evaluate(() => window.__perm.asks), 0, 'no permission request before the tap');
  await answerRemind(page, 'Remind me');
  await page.waitForFunction(() => window.__sched.length > 0);
  assert.equal(await page.evaluate(() => window.__perm.asks), 1);
  const r = await page.evaluate(() => window.__tilebloom.data.v3.remind);
  assert.deepEqual({ on: r.on, asked: r.asked, hour: r.hour, minute: r.minute }, { on: true, asked: 1, hour: 12, minute: 30 });
  const list = await page.evaluate(() => window.__sched.at(-1));
  assert.deepEqual(list.map((n) => n.id), [1001, 1002, 1003, 1004, 1005]);
  assert.ok(list.every((n) => n.channelId === 'daily'));
  const days = list.map((n) => new Date(n.at).toDateString());
  assert.equal(new Set(days).size, 5, 'never two on one day');
  const first = new Date(list[0].at);
  assert.deepEqual([first.getHours(), first.getMinutes()], [r.hour, r.minute], 'the time the question named');
  assert.ok(first.toDateString() !== new Date().toDateString(), 'goal done today: the first one is tomorrow');
  assert.ok((await page.evaluate(() => window.__cancel.flat())).includes(1007), 'the 4.0 ids are cancelled too');
  // the answer on the same sheet, then OK
  await page.waitForFunction(() => document.getElementById('m-title').textContent === 'Reminder set' && !document.getElementById('modal').classList.contains('hidden'));
  assert.match(await page.textContent('#m-body'), /^One reminder a day, at .+\. You can change the time in Settings\.$/);
  await page.click('#m-actions .btn');
  await page.waitForSelector('#modal', { state: 'hidden' });
  await leaveGoal(page);
  // Settings: the switch and the picker; turning it off cancels
  await page.click('#wd-home');
  await openSettings(page);
  await page.waitForSelector('#set-remind:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), true);
  assert.equal(await page.getAttribute('#remind-time', 'data-v'), `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`);
  await page.click('#remind-picker-box [data-t="09:00"]');
  await page.waitForFunction(() => window.__tilebloom.data.v3.remind.hour === 9);
  await page.evaluate(() => { window.__cancel = []; });
  await page.uncheck('#remind-on');
  await page.waitForFunction(() => window.__cancel.length > 0);
  assert.deepEqual(await page.evaluate(() => window.__cancel[0]), [1001, 1002, 1003, 1004, 1005, 1006, 1007]);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.on), false);
  noErrors(page);
  await page.context().close();
});

test('reminders: "Not now" → once more at streak day 3 → never again', async () => {
  const page = await openWith({ tutorialDone: true });
  await stubNotifs(page);
  await finishWorkoutQuick(page);
  await continueGoal(page);
  await answerRemind(page, 'Not now');
  // the same day can not show it again; streak day 2: no question; day 3: the question
  const goalDay = async (count) => {
    await page.evaluate((count) => {
      const T = window.__tilebloom, k = T.progress.today();
      const y = T.progress.addDays(k, -1);
      T.data.streak = { ...T.data.streak, count: count - 1, best: Math.max(T.data.streak.best || 0, count - 1), last: y, days: { [y]: 1 } };
      T.data.v3.goal = { day: k, n: 0 };
      T.shell.state.phase = 'idle'; T.show('home');
    }, count);
    await page.evaluate(() => { const T = window.__tilebloom; T.data.v3.trail = null; });
    await finishWorkoutQuick(page);
    await continueGoal(page);
  };
  await leaveGoal(page);
  await goalDay(2);
  assert.equal(await remindShown(page), false, 'streak day 2: not asked');
  await leaveGoal(page);
  await goalDay(3);
  await answerRemind(page, 'Not now');
  await leaveGoal(page);
  await goalDay(4);
  assert.equal(await remindShown(page), false, 'never a third time');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.asked), 2);
  noErrors(page);
  await page.context().close();
});

test('reminders: not asked on the web when unsupported; denied permission says so', async () => {
  const page = await openWith({ tutorialDone: true });
  await finishWorkoutQuick(page); // real native module on the web: 'unsupported'
  await continueGoal(page);
  assert.equal(await remindShown(page), false);
  await leaveGoal(page);
  assert.equal(await page.locator('#wd-share').count(), 0, '5.2: no Share on the stage screen');
  await page.click('#wd-home');
  await openSettings(page);
  await page.waitForTimeout(200);
  assert.equal(await visible(page, '#set-remind'), false);
  await page.click('#settings-back');
  await stubNotifs(page, false);
  await openSettings(page);
  await page.waitForSelector('#set-remind:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), false, 'off by default');
  assert.equal(await visible(page, '#remind-test'), false, 'the test button is native only');
  await page.click('#remind-on'); // the switch flips back once the OS denies
  await page.waitForSelector('#remind-note:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), false);
  assert.equal((await page.textContent('#remind-note')).trim(), 'Notifications are off for Brain Games. You can allow them in your phone’s settings.');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.remind.on), false);
  // from the question too
  await page.evaluate(() => { const r = window.__tilebloom.data.v3.remind; r.asked = 0; });
  await page.click('#settings-back');
  await page.evaluate(() => { const T = window.__tilebloom; T.data.streak = { count: 0, best: 0, last: null, freezes: 0, days: {} }; T.data.v3.trail = null; });
  await page.evaluate(() => { window.__perm.state = 'prompt'; });
  await finishWorkoutQuick(page);
  await continueGoal(page);
  await answerRemind(page, 'Remind me');
  await page.waitForFunction(() => document.getElementById('m-title').textContent === 'Reminder not set' && !document.getElementById('modal').classList.contains('hidden'));
  assert.match(await page.textContent('#m-body'), /Notifications are off for Brain Games/);
  noErrors(page);
  await page.context().close();
});

test('reminders: away 8 days or more twice switches the reminder off, with the note in Settings', async () => {
  const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const page = await openWith({ tutorialDone: true, v3: { onboarded: true, warm: true, coached: true, seenVersion: APP_VERSION, remind: { on: true, hour: 19, minute: 0, asked: 1, lapses: 1, lastOpen: ago(9) } } });
  const r = await page.evaluate(() => window.__tilebloom.data.v3.remind);
  assert.deepEqual([r.on, r.lapses, r.paused], [false, 2, true]);
  await stubNotifs(page);
  await openSettings(page);
  await page.waitForSelector('#set-remind:not([hidden])');
  assert.equal(await page.isChecked('#remind-on'), false);
  assert.equal((await page.textContent('#remind-note')).trim(), 'Reminders were paused while you were away.');
  // one absence only counts once and keeps it on
  const page2 = await openWith({ tutorialDone: true, v3: { onboarded: true, warm: true, coached: true, seenVersion: APP_VERSION, remind: { on: true, hour: 19, minute: 0, asked: 1, lapses: 0, lastOpen: ago(10) } } });
  const r2 = await page2.evaluate(() => window.__tilebloom.data.v3.remind);
  assert.deepEqual([r2.on, r2.lapses], [true, 1]);
  noErrors(page); noErrors(page2);
  await page.context().close(); await page2.context().close();
});

test('what’s new: a sheet for an updated player, once, closed with OK; never for fresh saves', async () => {
  const page = await openWith({ tutorialDone: true, level: 30, xp: 1200, stars: { 1: 3, 2: 3 }, schema: 2 }, 'Pixel 7', { keepSheet: true });
  await page.waitForSelector('#modal:not(.hidden)');
  assert.match(await page.textContent('#m-title'), new RegExp(`What’s new in ${APP_VERSION.replace(/\./g, '\\.')}`));
  assert.ok(await page.locator('#m-body li').count() >= 3);
  assert.deepEqual(await page.$$eval('#m-actions .btn', (els) => els.map((e) => e.textContent.trim())), ['OK']);
  assert.equal(await visible(page, '#onboard'), false);
  await page.click('#m-actions .btn');
  assert.equal(await visible(page, '#modal'), false);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.seenVersion), APP_VERSION);
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.waitForTimeout(300);
  assert.equal(await visible(page, '#modal'), false);
  // the same content from settings, as a sheet
  await openSettings(page);
  await page.evaluate(() => window.__tilebloom.show('settings-more'));
  await page.click('#btn-whatsnew');
  await page.waitForSelector('#modal:not(.hidden)');
  assert.ok(await page.locator('#m-body li').count() >= 3);
  noErrors(page);
  await page.context().close();

  for (const seed of [{ tutorialDone: true }, null]) {
    const p = await openWith(seed);
    await p.waitForTimeout(300);
    assert.equal(await visible(p, '#modal'), false, JSON.stringify(seed));
    assert.equal(await p.evaluate(() => window.__tilebloom.data.v3.seenVersion), APP_VERSION, 'set silently');
    noErrors(p);
    await p.context().close();
  }
});
