// Mind Trail (DESIGN-v3.2): the Home card, stage progression, the daily goal and the 3.1 save
// migration, played the way a finger does. Every tap goes to the centre of the element as it is
// drawn (getBoundingClientRect) after checking that document.elementFromPoint there is the element
// itself (the pattern of visual-taps.e2e.mjs), so a button hidden under another layer fails the test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, openAt, FRESH } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
const T = (page, fn, arg) => page.evaluate(fn, arg);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = dayKey(new Date());

// Let the screen-enter animation (a short slide/fade of the whole screen) finish before measuring.
const settle = (page) => page.evaluate(() => Promise.all([...document.querySelectorAll('.screen:not(.hidden)')]
  .flatMap((s) => s.getAnimations({ subtree: false })).map((a) => a.finished.catch(() => {}))));

// The drawn centre of the element (or of `drawn` inside it) and whether a tap there lands on it.
const probe = (page, sel, drawn = null) => page.evaluate(([sel, drawn]) => {
  const el = typeof sel === 'string' ? document.querySelector(sel) : null;
  if (!el) return { ok: false, why: `${sel} missing` };
  const box = drawn ? el.querySelector(drawn) || el : el;
  let r = box.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) { box.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); r = box.getBoundingClientRect(); }
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const at = document.elementFromPoint(x, y);
  const ok = !!at && (at === el || el.contains(at));
  return { ok, x, y, why: ok ? '' : `hits ${at ? `${at.tagName.toLowerCase()}#${at.id}.${String(at.className.baseVal ?? at.className).trim()}` : 'nothing'}` };
}, [sel, drawn]);
const touch = (page, x, y) => (page.useMouse ? page.mouse.click(x, y) : page.touchscreen.tap(x, y));
async function tapDrawn(page, sel, drawn = null) {
  await settle(page);
  const p = await probe(page, sel, drawn);
  assert.ok(p.ok, `${sel}: a tap at its drawn centre ${p.why}`);
  await touch(page, p.x, p.y);
}
// mark an element found by a debug hook so it can be probed by selector
const markDebug = (page, expr) => page.evaluate((expr) => {
  document.querySelectorAll('[data-e2e]').forEach((e) => e.removeAttribute('data-e2e'));
  const d = window.__tilebloom.shell.state.handle && window.__tilebloom.shell.state.handle.debug;
  const el = d ? new Function('d', `return (${expr})`)(d) : null;
  if (el) el.setAttribute('data-e2e', '1');
  return !!el;
}, expr);

// ---------------------------------------------------------------- playing a game by drawn taps
async function playSpin(page) {
  for (let guard = 0; guard < 80 && (await phase(page)) === 'play'; guard++) {
    const n = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.next());
    if (n == null) break;
    const p = await probe(page, `#spin-svg .spin-tok.spin-solid[data-n="${n}"]`, '.spin-disk');
    assert.ok(p.ok, `spin token ${n}: ${p.why}`);
    await touch(page, p.x, p.y);
    await page.waitForTimeout(30);
  }
}
async function playGlow(page, { wrong = false } = {}) {
  for (let guard = 0; guard < 300 && (await phase(page)) === 'play'; guard++) {
    const d = await page.evaluate(() => { const g = window.__tilebloom.shell.state.handle?.debug; return g ? { ph: g.phase(), pat: g.pattern() } : null; });
    if (d && d.ph === 'recall') {
      if (wrong) {
        const i = await page.evaluate((pat) => [...document.querySelectorAll('#p-stage .cell')].map((c) => +c.dataset.i).find((k) => !pat.includes(k)), d.pat);
        await tapDrawn(page, `#p-stage .cell[data-i="${i}"]`);
        await page.waitForTimeout(200);
        continue;
      }
      for (const i of d.pat) { await tapDrawn(page, `#p-stage .cell[data-i="${i}"]`); await page.waitForTimeout(40); }
    }
    await page.waitForTimeout(100);
  }
}
async function playTrials(page, { wrong = false } = {}) {
  for (let guard = 0; guard < 400 && (await phase(page)) === 'play'; guard++) {
    const has = await markDebug(page, 'd.answerEl()');
    if (!has) { await page.waitForTimeout(60); continue; }
    if (wrong) {
      const other = await page.evaluate(() => {
        document.querySelectorAll('[data-e2e-wrong]').forEach((e) => e.removeAttribute('data-e2e-wrong'));
        const right = document.querySelector('[data-e2e]');
        const el = [...document.querySelectorAll('#p-stage .ans, #p-stage .glyph')].find((e) => e !== right && !e.contains(right) && !right.contains(e) && e.getClientRects().length);
        if (el) el.setAttribute('data-e2e-wrong', '1');
        return !!el;
      });
      assert.ok(other, 'a wrong answer to tap');
      await tapDrawn(page, '[data-e2e-wrong]');
    } else await tapDrawn(page, '[data-e2e]');
    await page.waitForTimeout(80);
  }
}
async function playCurrent(page, { fail = false } = {}) {
  const id = await page.evaluate(() => window.__tilebloom.shell.state.gameId);
  if (id === 'spin') {
    if (fail) await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(0.1));
    else await playSpin(page);
  } else if (id === 'glow') await playGlow(page, { wrong: fail });
  else await playTrials(page, { wrong: fail });
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  const passed = await page.evaluate(() => !!window.__tilebloom.shell.state.result.passed);
  assert.equal(passed, !fail, `${id} ${fail ? 'failed' : 'passed'} as intended`);
  return id;
}
// intro → Start (by tap) → play
async function startFromIntro(page, stage, k) {
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-wk'), new RegExp(`Mind Trail · Stage ${stage} · Game ${k} of 3`));
  assert.equal(await page.isVisible('#intro-stage'), false, 'the game’s own stage line is hidden in a run');
  await tapDrawn(page, '#intro-start');
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
  await page.waitForTimeout(150);
}
// plays one whole stage from its first intro to the stage-complete screen
async function playStage(page, stage, { failFirst = false } = {}) {
  for (let k = 1; k <= 3; k++) {
    await startFromIntro(page, stage, k);
    const name = await page.evaluate(() => window.__tilebloom.games.find((g) => g.id === window.__tilebloom.shell.state.gameId).name);
    if (failFirst && k === 1) {
      // a fail in a run: "Try again" is the primary; the slot is kept and the run goes on
      await playCurrent(page, { fail: true });
      assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
      assert.match(await page.textContent('#r-retry'), /^Next: /);
      await tapDrawn(page, '#r-next');
      await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase), null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.slot), 0, 'Try again keeps the Mind Trail slot');
      await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__tilebloom.games.find((g) => g.id === window.__tilebloom.shell.state.gameId).name), name);
      await page.waitForTimeout(150);
    }
    await playCurrent(page);
    assert.match((await page.textContent('#r-next')).trim(), k < 3 ? /^Next: \S/ : /^Finish stage$/);
    await tapDrawn(page, '#r-next');
  }
  await page.waitForSelector('#wdone:not(.hidden)');
  await page.waitForTimeout(300);
}

// ---------------------------------------------------------------- tests
test('new player: Start Stage 1, three games, Stage complete, Next stage starts stage 2 at once; daily bonus once', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...FRESH, settings: { sound: false, haptics: false } } });
  await T(page, () => { window.__tilebloom.progress.setToday(() => '2026-03-02'); window.__tilebloom.show('home'); });
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 1');
  assert.equal((await page.textContent('#wk-stage')).trim(), 'Stage 1');
  assert.match(await page.textContent('#wk-meta'), /Short brain games\. Three per stage\./);
  assert.equal((await page.textContent('#wk-line')).trim(), 'About 4 minutes');
  await tapDrawn(page, '#btn-workout');
  await playStage(page, 1);
  // stage 1 is the first of the day: daily bonus, streak 1, the `workout` counter once
  assert.match(await page.textContent('#wd-title'), /^Stage 1 complete$/);
  const s1 = await T(page, () => ({ wsum: window.__tilebloom.shell.state.wsum, streak: window.__tilebloom.data.streak.count, days: window.__tilebloom.data.streak.days, workouts: window.__tilebloom.data.v3.counters.workouts }));
  assert.deepEqual([s1.wsum.daily, s1.wsum.xp, s1.streak, s1.days['2026-03-02'], s1.workouts], [true, 55, 1, 1, 1]);
  assert.match(await page.textContent('#wd-xp'), /\+55 XP daily bonus/);
  assert.ok(await page.isVisible('#wd-streak'));
  assert.match(await page.textContent('#wd-daily'), /Daily goal done · 1-day streak/);
  assert.equal((await page.textContent('#wd-continue')).trim(), 'Next stage');
  assert.match(await page.getAttribute('#wd-continue', 'class'), /\bprimary\b/);
  // Next stage: no waiting, straight into stage 2
  const t0 = Date.now();
  await tapDrawn(page, '#wd-continue');
  await page.waitForSelector('#intro:not(.hidden)', { timeout: 1500 });
  assert.ok(Date.now() - t0 < 1500, 'stage 2 opens at once');
  assert.equal(await T(page, () => window.__tilebloom.data.v3.trail.stage), 2);
  // stage 2, same day, with a fail first: no second daily bonus, the streak stays 1
  await playStage(page, 2, { failFirst: true });
  assert.match(await page.textContent('#wd-title'), /^Stage 2 complete$/);
  const s2 = await T(page, () => ({ wsum: window.__tilebloom.shell.state.wsum, streak: window.__tilebloom.data.streak.count, workouts: window.__tilebloom.data.v3.counters.workouts }));
  assert.deepEqual([s2.wsum.daily, s2.wsum.xp, s2.wsum.stage, s2.streak, s2.workouts], [false, 15, 2, 1, 1]);
  assert.match(await page.textContent('#wd-xp'), /\+15 XP stage bonus/);
  assert.equal(await page.isVisible('#wd-streak'), false, 'no streak flame for a later stage');
  assert.equal(await page.isVisible('#wd-week'), false);
  // Home: state D, never told to wait
  await tapDrawn(page, '#wd-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 3');
  assert.match(await page.textContent('#wk-meta'), /^Stage 2 complete$/);
  assert.equal((await page.textContent('#wk-line')).trim(), 'Daily goal done ✓ · 1-day streak');
  assert.doesNotMatch(await page.textContent('#home'), /New workout in|Done for today/);
  noErrors(page);
  await page.context().close();
});

test('daily goal already done: Home still offers a playable Start / Continue button', async () => {
  const trail = { stage: 4, slots: null, prev: ['spin', 'glow', 'sum'], bonus: false };
  const seed = { ...FRESH, xp: 300, streak: { count: 2, best: 2, last: TODAY, freezes: 0, days: { [TODAY]: 1 } }, v3: { onboarded: true, seenVersion: '3.2.0', firstDay: TODAY, sessions: 9, counters: { workouts: 2 }, trail } };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 4');
  assert.equal((await page.textContent('#wk-line')).trim(), 'Daily goal done ✓ · 2-day streak');
  // half a stage done: Continue, and the tap opens game 2
  await T(page, () => { const T = window.__tilebloom; const t = T.progress.planStage(T.data); t.slots[0].done = true; t.slots[0].stars = 2; T.show('home'); });
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Continue Stage 4');
  const next = await T(page, () => window.__tilebloom.games.find((g) => g.id === window.__tilebloom.data.v3.trail.slots[1].game).name);
  assert.equal((await page.textContent('#wk-meta')).trim(), `Next: ${next}`);
  assert.match(await page.getAttribute('#wk-slot-0', 'aria-label'), /, done$/);
  assert.match(await page.getAttribute('#wk-slot-1', 'aria-label'), /, next$/);
  await tapDrawn(page, '#btn-workout');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-wk'), /Stage 4 · Game 2 of 3/);
  noErrors(page);
  await page.context().close();
});

test('a 3.1 save that finished today’s workout opens on "Stage 1 complete · Start Stage 2" and plays on', async () => {
  const slots = ['spin', 'sum', 'glow'].map((game) => ({ game, level: 2, done: true, stars: 2, score: 400 }));
  const games = Object.fromEntries(['spin', 'sum', 'glow'].map((id) => [id, { level: 2, stars: { 1: 2 }, best: { 1: 400 }, plays: 1, top: [] }]));
  const seed = { tutorialDone: true, schema: 2, xp: 160, games, streak: { count: 1, best: 1, last: TODAY, freezes: 0, days: { [TODAY]: 1 } },
    workout: { day: TODAY, bonusPaid: true, slots }, v3: { rev: 1, onboarded: true, seenVersion: '3.1.0', firstDay: TODAY, sessions: 3, playDays: 1, lastPlayDay: TODAY, counters: { workouts: 1, threeStar: 0, questsDone: 1 } } };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  const d = await T(page, () => JSON.parse(JSON.stringify(window.__tilebloom.data)));
  assert.deepEqual(d.v3.trail, { stage: 1, slots, prev: [], bonus: true });
  assert.equal(d.schema, 2);
  assert.equal(d.v3.rev, 1);
  assert.deepEqual(d.workout, seed.workout, 'data.workout is left untouched for older builds');
  assert.equal(d.xp, 160, 'no XP lost or paid twice');
  assert.deepEqual(d.streak, seed.streak);
  assert.equal(await T(page, () => document.body.className), 'theme-jade');
  assert.match(await page.textContent('#wk-meta'), /^Stage 1 complete$/);
  assert.equal((await page.textContent('#wk-stage')).trim(), 'Stage 2');
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 2');
  assert.equal(await page.locator('#workout-card .wk-slot.done').count(), 3);
  assert.equal((await page.textContent('#wk-line')).trim(), 'Daily goal done ✓ · 1-day streak');
  // the what's-new card for 3.2 shows over it, and the button is still reachable
  assert.match(await page.textContent('#whatsnew'), /Mind Trail/);
  await tapDrawn(page, '#btn-workout');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-wk'), /Mind Trail · Stage 2 · Game 1 of 3/);
  const t = await T(page, () => window.__tilebloom.data.v3.trail);
  assert.equal(t.stage, 2);
  assert.deepEqual(t.prev.slice().sort(), ['glow', 'spin', 'sum']);
  assert.equal(t.slots.filter((s) => s.done).length, 0);
  noErrors(page);
  await page.context().close();
});

// one filled button per card; Home fits (DESIGN-v3.2 §2.6)
const homeShape = (page) => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
  const tab = document.querySelector('#tabbar').getBoundingClientRect();
  const home = document.querySelector('#home');
  const prim = (s) => [...document.querySelectorAll(`${s} .btn.primary`)].filter((e) => e.getClientRects().length).map((e) => e.id);
  return { vh: innerHeight, vw: innerWidth, tabTop: tab.top, workout: r('#btn-workout'), play: r('#btn-play'), scroll: home.scrollHeight - home.clientHeight,
    primaries: { trail: prim('#workout-card'), mahjong: prim('#mahjong-card'), more: prim('#more-card') }, doc: document.documentElement.scrollWidth > innerWidth + 1 };
});
for (const [w, h] of [[320, 568], [360, 800], [390, 844]]) {
  test(`Home at ${w}×${h}: both primary buttons on screen, one primary per card${h >= 800 ? ', no scrolling' : ''}`, async () => {
    for (const seed of [FRESH, { ...FRESH, saved: { mode: 'daily', title: 'Daily 03-02', layoutId: 'turtle' } }]) {
      const page = await openAt(browser, srv.url, [w, h], seed);
      await page.waitForTimeout(300);
      const s = await homeShape(page);
      const where = `${w}×${h}${seed.saved ? ' with a saved Daily board' : ''}`;
      assert.equal(s.doc, false, `${where}: no sideways scroll`);
      for (const k of ['workout', 'play']) assert.ok(s[k].top >= 0 && s[k].bottom <= s.tabTop + 0.5 && s[k].left >= 0 && s[k].right <= s.vw, `${where}: #btn-${k} inside the viewport ${JSON.stringify(s[k])}, tab bar at ${s.tabTop}`);
      assert.deepEqual(s.primaries.trail, ['btn-workout'], where);
      assert.deepEqual(s.primaries.mahjong, [seed.saved ? 'btn-continue' : 'btn-play'], where);
      assert.deepEqual(s.primaries.more, [], where);
      if (seed.saved) assert.match(await page.getAttribute('#btn-play', 'class'), /\bghost\b/);
      if (h >= 800 && !seed.saved) assert.ok(s.scroll <= 1, `${where}: Home scrolls by ${s.scroll}px`);
      // the More rows are real targets
      for (const id of ['#btn-daily', '#btn-boards', '#btn-hunt']) { const p = await probe(page, id); assert.ok(p.ok, `${where}: ${id} ${p.why}`); }
      noErrors(page);
      await page.context().close();
    }
  });
}

test('Home rows open their screens: map buttons, Daily board, Zen Hunt', async () => {
  const page = await open(browser, srv.url, 'Pixel 7');
  await tapDrawn(page, '#btn-trail-games');
  await page.waitForSelector('#journey:not(.hidden)');
  await tapDrawn(page, '#tab-home');
  await page.waitForSelector('#home:not(.hidden)');
  await tapDrawn(page, '#btn-levels');
  await page.waitForSelector('#levels:not(.hidden)');
  await T(page, () => window.__tilebloom.show('home'));
  await tapDrawn(page, '#btn-hunt');
  await page.waitForSelector('#hunt:not(.hidden)');
  await T(page, () => window.__tilebloom.show('home'));
  await tapDrawn(page, '#btn-daily');
  await page.waitForSelector('#game:not(.hidden)');
  assert.match(await T(page, () => window.__tilebloom.G.title), /^Daily/);
  noErrors(page);
  await page.context().close();
});
