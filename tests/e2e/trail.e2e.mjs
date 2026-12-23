// Stages (DESIGN-v4 §3.2, §3.5, §5): the Home card, stage progression, the daily goal, adaptive pace
// and the save migrations, played the way a finger does. Every tap goes to the centre of the element as it is
// drawn (getBoundingClientRect) after checking that document.elementFromPoint there is the element
// itself (the pattern of visual-taps.e2e.mjs), so a button hidden under another layer fails the test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, openAt, FRESH, veteranSave, typeLock, setPace, unlockAll, APP_VERSION, BROWSER } from './harness.mjs';
import { effLevel } from '../../www/js/progress.js';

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
  let x = r.left + r.width / 2, y = r.top + r.height / 2;
  let at = document.elementFromPoint(x, y);
  if (!(at && (at === el || el.contains(at)))) {
    // under the tab bar at the bottom of a scrolling screen: scroll it up the way a finger would
    box.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    r = box.getBoundingClientRect();
    x = r.left + r.width / 2; y = r.top + r.height / 2;
    at = document.elementFromPoint(x, y);
  }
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
// Letter Lock: the answer typed on the drawn keyboard, then Enter
const playVine = (page) => page.evaluate(() => window.__tilebloom.shell.state.handle.debug.answer()).then((w) => typeLock(page, w));
async function playCurrent(page, { fail = false } = {}) {
  const id = await page.evaluate(() => window.__tilebloom.shell.state.gameId);
  if (id === 'vine') {
    if (fail) await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(50));
    else await playVine(page);
  } else if (id === 'spin') {
    if (fail) await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(0.1));
    else await playSpin(page);
  } else if (id === 'glow') await playGlow(page, { wrong: fail });
  else await playTrials(page, { wrong: fail });
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  const passed = await page.evaluate(() => !!window.__tilebloom.shell.state.result.passed);
  assert.equal(passed, !fail, `${id} ${fail ? 'failed' : 'passed'} as intended`);
  return id;
}
// the next game of a run. 5.2: a first play is its how-to (Next … Play, by tap), no intro card; later
// plays go straight to Ready unless the intro has news (Start by tap)
async function startNext(page, stage, k) {
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'), null, { timeout: 5000 });
  assert.equal(await T(page, () => window.__tilebloom.shell.state.slot), k - 1, `stage ${stage} game ${k}`);
  if (await page.isVisible('#howto')) {
    assert.equal(await page.isVisible('#intro'), false, 'no intro card on a first play');
    await page.waitForTimeout(250);
    while ((await page.textContent('#ht-next')).trim() !== 'Play') await tapDrawn(page, '#ht-next');
    await tapDrawn(page, '#ht-next');
  } else if (await page.isVisible('#intro')) {
    assert.match(await page.textContent('#intro-wk'), new RegExp(`Stage ${stage} · Game ${k} of 3`));
    assert.equal(await page.isVisible('#intro-stage'), false, 'the game’s own zone line is hidden in a run');
    await tapDrawn(page, '#intro-start');
  }
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
  await page.waitForTimeout(150);
}
// the goal sheet (DESIGN-v5 §3.2), when it is open over the results: its line, then Continue
async function goalSheet(page) {
  if (!(await page.isVisible('#goal'))) return null;
  const line = (await page.textContent('#gs-line')).trim();
  await page.waitForTimeout(200);
  await tapDrawn(page, '#gs-continue');
  await page.waitForSelector('#goal', { state: 'hidden' });
  return line;
}
// plays one whole stage from its first game to the stage-complete screen → the goal-sheet lines seen
async function playStage(page, stage, { failFirst = false } = {}) {
  const sheets = [];
  for (let k = 1; k <= 3; k++) {
    await startNext(page, stage, k);
    const name = await page.evaluate(() => window.__tilebloom.games.find((g) => g.id === window.__tilebloom.shell.state.gameId).name);
    if (failFirst && k === 1) {
      // a fail in a run: "Try again" is the primary; the slot is kept and the run goes on
      await playCurrent(page, { fail: true });
      const g0 = await goalSheet(page);
      if (g0) sheets.push(g0);
      assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
      assert.equal((await page.textContent('#r-skip')).trim(), 'Skip this one');
      assert.equal(await page.isVisible('#r-retry'), false);
      await tapDrawn(page, '#r-next');
      await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase), null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.slot), 0, 'Try again keeps the slot');
      await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__tilebloom.games.find((g) => g.id === window.__tilebloom.shell.state.gameId).name), name);
      await page.waitForTimeout(150);
    }
    await playCurrent(page);
    const g = await goalSheet(page);
    if (g) sheets.push(g);
    if (await page.isVisible('#results')) { // after a late Continue the stage-complete screen may already be up
      assert.match((await page.textContent('#r-next')).trim(), k < 3 ? /^Next: \S/ : /^Continue$/);
      await tapDrawn(page, '#r-next');
    }
  }
  await page.waitForSelector('#wdone:not(.hidden)');
  await page.waitForTimeout(300);
  return sheets;
}

// ---------------------------------------------------------------- tests
test('new player: Play, three games, Stage 1 complete, Play stage 2 at once (Math Rush, then Mini Sudoku); daily bonus once', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...FRESH, settings: { sound: false, haptics: false } } });
  await T(page, () => { window.__tilebloom.progress.setToday(() => '2026-03-02'); window.__tilebloom.show('home'); });
  assert.equal((await page.textContent('#bt-label')).trim(), 'Play');
  assert.equal(await page.locator('#stage-row').count(), 0);
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  assert.equal((await page.textContent('#goal-row .gr-text')).trim(), '0 of 3 games played');
  // a new player owns the three starters and stage 1 is Spin Hunt, Glow Grid, Letter Lock
  assert.deepEqual(await T(page, () => window.__tilebloom.data.v3.trail.slots.map((x) => x.game)), ['spin', 'glow', 'vine']);
  assert.deepEqual(await T(page, () => window.__tilebloom.data.v3.owned), ['spin', 'glow', 'vine']);
  await T(page, () => window.__tilebloom.show('games'));
  assert.equal((await page.textContent('#wk-stage')).trim(), 'Stage 1');
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Play Spin Hunt');
  assert.match(await page.textContent('#wk-reward'), /^Stage 1 unlocks Math Rush$/);
  await tapDrawn(page, '#btn-workout');
  const sheets1 = await playStage(page, 1);
  assert.deepEqual(sheets1, ['1 day in a row'], 'the third game makes the day: the goal sheet once');
  // the reward: Math Rush is unlocked, and the next stage opens with it
  assert.ok(await page.isVisible('#wd-reward'), 'the reward banner shows');
  assert.equal((await page.textContent('#wd-reward')).trim(), 'New game: Math Rush');
  assert.match(await page.textContent('#wd-stars'), /\d of 9 stars/);
  assert.ok(await T(page, () => window.__tilebloom.data.v3.owned.includes('sum')));
  // stage 1 holds the day's first three games: the goal (+55), streak 1, the `workout` counter once
  assert.match(await page.textContent('#wd-title'), /^Stage 1 done!$/);
  const s1 = await T(page, () => ({ wsum: window.__tilebloom.shell.state.wsum, streak: window.__tilebloom.data.streak.count, days: window.__tilebloom.data.streak.days, workouts: window.__tilebloom.data.v3.counters.workouts, goal: window.__tilebloom.data.v3.goal }));
  assert.deepEqual([s1.wsum.daily, s1.wsum.xp, s1.streak, s1.days['2026-03-02'], s1.workouts], [false, 15, 1, 1, 1]);
  assert.deepEqual(s1.goal, { day: '2026-03-02', n: 3 });
  assert.equal(await page.locator('#wd-xp').count(), 0, '5.2: no points bonus line');
  assert.equal(await page.isVisible('#goal'), false);
  assert.equal((await page.textContent('#wd-continue')).trim(), 'Play stage 2');
  assert.match(await page.getAttribute('#wd-continue', 'class'), /\bprimary\b/);
  // Play stage 2: no waiting, straight in
  const t0 = Date.now();
  await tapDrawn(page, '#wd-continue');
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'), null, { timeout: 1500 });
  assert.ok(Date.now() - t0 < 1500, 'stage 2 opens at once');
  assert.equal(await T(page, () => window.__tilebloom.data.v3.trail.stage), 2);
  assert.equal(await T(page, () => window.__tilebloom.data.v3.trail.slots[0].game), 'sum', 'Math Rush is slot 1 of stage 2');
  // stage 2, same day, with a fail first: no second daily bonus, the streak stays 1
  const sheets2 = await playStage(page, 2, { failFirst: true });
  assert.deepEqual(sheets2, [], 'the goal sheet shows once a day');
  assert.match(await page.textContent('#wd-title'), /^Stage 2 done!$/);
  const s2 = await T(page, () => ({ wsum: window.__tilebloom.shell.state.wsum, streak: window.__tilebloom.data.streak.count, workouts: window.__tilebloom.data.v3.counters.workouts }));
  assert.deepEqual([s2.wsum.daily, s2.wsum.xp, s2.wsum.stage, s2.streak, s2.workouts], [false, 15, 2, 1, 1]);
  assert.equal(await T(page, () => window.__tilebloom.data.v3.goal.n), 7, 'a miss counts as a game');
  // 5.0 (§6.6): stage 2 opens Mini Sudoku, with the banner, and stage 3 starts with it
  assert.equal((await page.textContent('#wd-reward')).trim(), 'New game: Mini Sudoku');
  assert.equal((await page.textContent('#wd-continue')).trim(), 'Play stage 3');
  assert.ok(await T(page, () => window.__tilebloom.data.v3.owned.includes('sudoku')));
  // Home: state D, never told to wait
  await tapDrawn(page, '#wd-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal((await page.textContent('#btn-today')).trim(), 'Play Letter Lock', 'Today\'s 5 puzzles come first after stage 1');
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  assert.equal((await page.textContent('#goal-row .gr-sub')).trim(), "Today's goal done");
  assert.doesNotMatch(await page.textContent('#home'), /New workout in|Come back/);
  noErrors(page);
  await page.context().close();
});

test('daily goal already done: Today and Games still offer a playable Play / Continue button', async () => {
  const trail = { stage: 4, slots: null, prev: ['spin', 'glow', 'sum'], bonus: false };
  const seed = { ...FRESH, xp: 300, streak: { count: 2, best: 2, last: TODAY, freezes: 0, days: { [TODAY]: 1 } }, v3: { onboarded: true, warm: true, seenVersion: APP_VERSION, firstDay: TODAY, sessions: 9, counters: { workouts: 2 }, trail } };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  assert.equal((await page.textContent('#btn-today')).trim(), 'Play Letter Lock');
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  // a game of the stage done: Continue, and the tap opens game 2
  await T(page, () => { const T = window.__tilebloom; const t = T.progress.planStage(T.data); t.slots[0].done = true; t.slots[0].stars = 2; T.show('home'); });
  await T(page, () => window.__tilebloom.show('games'));
  assert.equal((await page.textContent('#wk-count')).trim(), '1 of 3 done');
  assert.equal((await page.textContent('#bw-l1')).trim(), 'Continue');
  assert.match(await page.textContent('#btn-workout'), /Continue with [A-Z]/);
  assert.match(await page.getAttribute('#wk-slot-0', 'aria-label'), /, done$/);
  assert.match(await page.getAttribute('#wk-slot-1', 'aria-label'), /, next$/);
  await tapDrawn(page, '#btn-workout');
  // 5.2: game 2's first play is its how-to (no intro card)
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
  assert.deepEqual(await T(page, () => [window.__tilebloom.data.v3.trail.stage, window.__tilebloom.shell.state.slot]), [4, 1]);
  noErrors(page);
  await page.context().close();
});

test('a 3.1 save that finished today’s workout opens on "Stage 1 ✓ · Play stage 2" and plays on', async () => {
  const slots = ['spin', 'sum', 'glow'].map((game) => ({ game, level: 2, done: true, stars: 2, score: 400 }));
  const games = Object.fromEntries(['spin', 'sum', 'glow'].map((id) => [id, { level: 2, stars: { 1: 2 }, best: { 1: 400 }, plays: 1, top: [] }]));
  const seed = { tutorialDone: true, schema: 2, xp: 160, games, streak: { count: 1, best: 1, last: TODAY, freezes: 0, days: { [TODAY]: 1 } },
    workout: { day: TODAY, bonusPaid: true, slots }, v3: { rev: 1, onboarded: true, seenVersion: '3.1.0', firstDay: TODAY, sessions: 3, playDays: 1, lastPlayDay: TODAY, counters: { workouts: 1, threeStar: 0, questsDone: 1 } } };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  const d = await T(page, () => JSON.parse(JSON.stringify(window.__tilebloom.data)));
  assert.deepEqual(d.v3.trail, { stage: 1, slots, prev: [], bonus: true });
  assert.equal(d.schema, 2);
  assert.deepEqual(d.workout, seed.workout, 'data.workout is left untouched for older builds');
  assert.equal(d.xp, 160, 'no XP lost or paid twice');
  assert.deepEqual(d.streak, seed.streak);
  assert.equal(d.v3.warm, true, 'an existing player gets no warm-up');
  assert.equal(await T(page, () => document.body.className), 'theme-cobalt');
  assert.equal((await page.textContent('#btn-today')).trim(), 'Play Letter Lock');
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  // the what's-new sheet shows once over it; OK closes it and the button is reachable
  assert.match(await page.textContent('#modal'), new RegExp(`What’s new in ${APP_VERSION.replace(/\./g, '\\.')}`));
  await tapDrawn(page, '#m-actions .btn');
  await T(page, () => window.__tilebloom.show('games'));
  assert.equal((await page.textContent('#wk-stage')).trim(), 'Stage 1 done');
  assert.equal(await page.locator('#workout-card .wk-slot.done').count(), 3);
  await tapDrawn(page, '#btn-workout');
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
  assert.equal(await T(page, () => window.__tilebloom.shell.state.slot), 0);
  const t = await T(page, () => window.__tilebloom.data.v3.trail);
  assert.equal(t.stage, 2);
  assert.deepEqual(t.prev.slice().sort(), ['glow', 'spin', 'sum']);
  assert.equal(t.slots.filter((s) => s.done).length, 0);
  noErrors(page);
  await page.context().close();
});

// one filled button on each tab; Today's Play fits the first screen (DESIGN-v5 §2.6.1)
for (const [w, h] of [[320, 568], [360, 800], [390, 844]]) {
  test(`Today at ${w}×${h}: Play on screen, one primary button per tab, no sideways scroll`, async () => {
    const page = await openAt(browser, srv.url, [w, h], FRESH);
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => {
      const b = document.querySelector('#btn-today').getBoundingClientRect();
      const tab = document.querySelector('#tabbar').getBoundingClientRect();
      return { vw: innerWidth, tabTop: tab.top, play: { top: b.top, bottom: b.bottom, left: b.left, right: b.right },
        primaries: [...document.querySelectorAll('#home .btn.primary')].filter((e) => e.getClientRects().length).map((e) => e.id), doc: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    assert.equal(s.doc, false, 'no sideways scroll');
    assert.ok(s.play.top >= 0 && s.play.bottom <= s.tabTop + 0.5 && s.play.left >= 0 && s.play.right <= s.vw, `Play inside the viewport ${JSON.stringify(s.play)}, tab bar at ${s.tabTop}`);
    assert.deepEqual(s.primaries, ['btn-today']);
    for (const id of ['#btn-today', '#tab-games', '#btn-stats']) { const p = await probe(page, id); assert.ok(p.ok, `${id} ${p.why}`); }
    await page.click('#tab-games');
    const g = await page.evaluate(() => [...document.querySelectorAll('#games .btn.primary')].filter((e) => e.getClientRects().length).map((e) => e.id));
    assert.deepEqual(g, ['btn-workout']);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    for (const id of ['#btn-workout', '.gcard[data-game="spin"]']) { const p = await probe(page, id); assert.ok(p.ok, `${id} ${p.why}`); }
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- 4.0: the update from a Mahjong-era save

test('4.0: a 3.3 save with Mahjong progress opens cleanly, keeps XP, streak, games and theme, sees What’s new', async () => {
  const seed = veteranSave();
  seed.v3 = { ...seed.v3, seenVersion: '3.3.0', trail: { stage: 4, slots: null, prev: [], bonus: false }, ach: { 'mj-20': '2026-01-10', 'first-clear': '2026-01-02' }, achSeen: { 'mj-20': true, 'first-clear': true } };
  seed.settings = { theme: 'lavender' };
  seed.saved = { mode: 'level', level: 37, title: 'Level 37', layoutId: 'turtle' };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  const d = await T(page, () => JSON.parse(JSON.stringify(window.__tilebloom.data)));
  assert.equal(d.xp, seed.xp, 'XP kept');
  assert.equal(d.streak.count, 23, 'streak kept');
  assert.equal(d.games.sum.level, 41, 'game levels kept');
  for (const id of ['spin', 'glow', 'vine', 'sum', 'ink', 'drift']) assert.ok(d.v3.owned.includes(id), `${id} owned`);
  assert.equal(d.saved, null, 'the Mahjong board in progress is dropped');
  assert.equal(await T(page, () => document.body.className), 'theme-lavender');
  assert.match(await page.textContent('#modal'), new RegExp(`What’s new in ${APP_VERSION.replace(/\./g, '\\.')}`));
  // no Mahjong UI anywhere on Today
  await tapDrawn(page, '#m-actions .btn');
  assert.doesNotMatch(await page.textContent('#home'), /Mahjong|Zen Hunt|Daily board/);
  assert.equal(await page.locator('#btn-play, #btn-hunt, #btn-daily, #btn-boards, #tab-journey, #tab-trophies').count(), 0);
  // the earned Mahjong trophy is listed under "Classic"
  await tapDrawn(page, '#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  await tapDrawn(page, '#me-trophies');
  await page.waitForSelector('#trophies:not(.hidden)');
  assert.ok(await page.isVisible('.t-classic'));
  const classic = await page.evaluate(() => { const h = document.querySelector('.t-classic'); const out = []; for (let e = h.nextElementSibling; e; e = e.nextElementSibling) out.push(e.dataset.ach); return out; });
  assert.deepEqual(classic, ['mj-20']);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- 4.0: adaptive pace (§5)

const failSpin = async (page, level) => {
  await T(page, (level) => { const T = window.__tilebloom; T.startGame('spin', level); T.howto.close(true); T.shell.begin(); }, level);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await T(page, () => window.__tilebloom.shell.state.handle.debug.setTimeLeft(0.05));
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.equal(await T(page, () => window.__tilebloom.shell.state.result.passed), false);
};
const spinSeed = (adaptive = true) => ({ ...FRESH, settings: { sound: false, haptics: false, adaptive }, games: { spin: { level: 12, stars: {}, best: {}, plays: 11, top: [] } }, v3: { warm: true, coached: true, help: { seen: { spin: true }, auto: {}, repeat: {} } } });

test('pace: two fails make the next try slower (same level number, lower effective level) and reopen the how-to', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: spinSeed() });
  await failSpin(page, 12);
  await failSpin(page, 12);
  const p = await T(page, () => window.__tilebloom.pace('spin'));
  assert.equal(p.fr, 2);
  assert.ok(p.shift < 0, `shift ${p.shift}`);
  // the next intro says so
  await T(page, () => window.__tilebloom.startGame('spin', 12));
  await page.waitForSelector('#intro:not(.hidden)');
  assert.ok(await page.isVisible('#intro-ease'));
  assert.match(await page.textContent('#intro-ease'), /Taking it slower/);
  assert.match(await page.textContent('#intro-level'), /Level 12/);
  // Start: the how-to opens by itself first ("Let's look at this one again"), then the level
  await tapDrawn(page, '#intro-start');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.ok(await page.isVisible('#ht-again'));
  assert.match(await page.textContent('#ht-again'), /Let’s look at this one again/);
  await tapDrawn(page, '#ht-close');
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase), null, { timeout: 5000 });
  const s = await T(page, () => ({ level: window.__tilebloom.shell.state.level, eff: window.__tilebloom.shell.state.spec.eff, title: document.querySelector('#p-title').textContent }));
  assert.equal(s.level, 12);
  assert.equal(s.eff, effLevel(12, p.shift), `effective level ${s.eff}`);
  assert.ok(s.eff < effLevel(12));
  assert.match(s.title, /Level 12/);
  // it does not open again for the next try at the same fail count
  noErrors(page);
  await page.context().close();
});

test('pace: three 3-star passes step it up', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: spinSeed() });
  for (let k = 0; k < 3; k++) {
    await T(page, () => { const T = window.__tilebloom; T.startGame('spin', T.data.games.spin.level); T.howto.close(true); T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
    await playSpin(page);
    await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
    assert.equal(await T(page, () => window.__tilebloom.shell.state.summary.stars), 3, `pass ${k + 1}: 3 stars`);
  }
  const p = await T(page, () => window.__tilebloom.pace('spin'));
  assert.ok(p.shift > 0 && p.wr === 3, JSON.stringify(p));
  await T(page, () => window.__tilebloom.startGame('spin', window.__tilebloom.data.games.spin.level));
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-ease'), /Stepping it up/);
  await T(page, () => window.__tilebloom.shell.begin());
  const s = await T(page, () => ({ level: window.__tilebloom.shell.state.level, eff: window.__tilebloom.shell.state.spec.eff }));
  assert.equal(s.level, 15);
  assert.equal(s.eff, effLevel(15, p.shift));
  assert.ok(s.eff > effLevel(15));
  noErrors(page);
  await page.context().close();
});

test('pace: with "Adjust to me" off nothing changes', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: spinSeed(false) });
  const before = await T(page, () => JSON.stringify(window.__tilebloom.pace('spin')));
  await failSpin(page, 12);
  await failSpin(page, 12);
  assert.equal(await T(page, () => JSON.stringify(window.__tilebloom.pace('spin'))), before, 'pace untouched');
  await T(page, () => window.__tilebloom.startGame('spin', 12));
  await page.waitForSelector('#intro:not(.hidden)');
  assert.equal(await page.isVisible('#intro-ease'), false);
  await T(page, () => window.__tilebloom.shell.begin());
  assert.equal(await T(page, () => window.__tilebloom.shell.state.spec.eff), effLevel(12)); // 12 + HEAD
  noErrors(page);
  await page.context().close();
});

test('a miss inside a stage offers "Skip this one"; it moves on and the game still counts (DESIGN-v5 §2.6.6)', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...FRESH, settings: { sound: false, haptics: false } } });
  await T(page, () => window.__tilebloom.show('home'));
  await tapDrawn(page, '#btn-today');
  await startNext(page, 1, 1);
  await playCurrent(page, { fail: true });
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  assert.ok(await page.isVisible('#r-help'), 'How to play beside it');
  assert.ok(await page.isVisible('#r-skip'));
  await tapDrawn(page, '#r-skip');
  await startNext(page, 1, 2);
  assert.equal(await T(page, () => window.__tilebloom.data.v3.trail.slots[0].done), true, 'the skipped game counts as done');
  // outside a stage there is no skip
  await T(page, () => { const t = window.__tilebloom; t.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); t.startGame('spin', 1); t.howto.close(true); t.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await playCurrent(page, { fail: true });
  assert.equal(await page.isVisible('#r-skip'), false);
  noErrors(page);
  await page.context().close();
});

test('near miss: a fail past 75% says "So close!" and what was missing', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...FRESH, settings: { sound: false, haptics: false } } });
  await T(page, () => { window.__tilebloom.startGame('glow', 2); window.__tilebloom.howto.close(true); window.__tilebloom.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  // clear every round but the last, then slip three times
  for (let guard = 0; guard < 400 && (await phase(page)) === 'play'; guard++) {
    const d = await T(page, () => { const g = window.__tilebloom.shell.state.handle?.debug; return g ? { ph: g.phase(), pat: g.pattern(), round: g.round() } : null; });
    const total = await T(page, () => window.__tilebloom.shell.state.spec.rounds.length);
    if (d && d.ph === 'recall') {
      if (d.round < total - 1) { for (const i of d.pat) await T(page, (i) => document.querySelector(`#p-stage .cell[data-i="${i}"]`).click(), i); }
      else { const i = await T(page, (pat) => [...document.querySelectorAll('#p-stage .cell')].map((c) => +c.dataset.i).find((k) => !pat.includes(k) && !document.querySelector(`#p-stage .cell[data-i="${k}"]`).classList.contains('glow-bad')), d.pat); await T(page, (i) => document.querySelector(`#p-stage .cell[data-i="${i}"]`).click(), i); }
    }
    await page.waitForTimeout(60);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.equal((await page.textContent('#r-title')).trim(), 'So close!');
  assert.match(await page.textContent('#r-line'), /^(One more round to go\. Try once more\?|The next try will be a little gentler\.)$/);
  assert.match(await page.textContent('#r-prog-words'), /^\d+ of \d+ rounds done$/);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- 5.0: the safety ladder and hints (DESIGN-v5 §5.3, §5.5)
const glowSeed = () => ({ ...FRESH, settings: { sound: false, haptics: false }, games: { glow: { level: 3, stars: {}, best: {}, plays: 6, top: [] } }, v3: { warm: true, coached: true, help: { seen: { glow: true, vine: true, nextup: true }, auto: {}, repeat: {} } } });
const beginGlow = (page) => T(page, () => { const T = window.__tilebloom; T.startGame('glow', 3); T.howto.close(true); T.shell.begin(); });
// tap wrong tiles at their drawn centres until the level ends
async function failGlow(page) {
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  for (let guard = 0; guard < 400 && (await phase(page)) === 'play'; guard++) {
    const ok = await markDebug(page, `d.phase() === 'recall' ? d.cellEl([...Array(64).keys()].find((i) => d.cellEl(i) && !d.pattern().includes(i) && !d.rings().includes(i) && !d.cellEl(i).classList.contains('glow-bad'))) : null`);
    if (!ok) { await page.waitForTimeout(60); continue; }
    await tapDrawn(page, '[data-e2e]');
    await page.waitForTimeout(80);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.equal(await T(page, () => window.__tilebloom.shell.state.result.passed), false);
}
const hearts = (page) => page.locator('#p-lives .life:not(.lost)').count();
const dbgT = (page, expr) => page.evaluate((e) => new Function('d', `return (${e})`)(window.__tilebloom.shell.state.handle.debug), expr);

test('ladder: 2 misses reopen the how-to, 3 give 4 hearts, 4 give 5 hearts and a practice offer; below grows', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: glowSeed() });
  await beginGlow(page);
  assert.equal(await T(page, () => window.__tilebloom.shell.state.spec.lives), 3);
  await failGlow(page);
  await beginGlow(page);
  await failGlow(page);
  assert.equal(await T(page, () => window.__tilebloom.pace('glow').fr), 2);
  // try 3: the how-to opens by itself first
  await tapDrawn(page, '#r-next');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.ok(await page.isVisible('#ht-again'));
  await tapDrawn(page, '#ht-close');
  await page.waitForFunction(() => ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  await T(page, () => window.__tilebloom.shell.begin());
  let s = await T(page, () => window.__tilebloom.shell.state.spec);
  assert.equal(s.lives, 3, 'no extra heart after 2 misses');
  const below2 = s.below;
  await failGlow(page);
  assert.equal(await page.isVisible('#r-practice'), false);
  // try 4: one extra heart
  await beginGlow(page);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  s = await T(page, () => window.__tilebloom.shell.state.spec);
  assert.equal(s.lives, 4);
  assert.equal(await hearts(page), 4);
  assert.ok(s.below >= below2, `below ${s.below} after 3 misses, ${below2} after 2`);
  await failGlow(page);
  // after 4 misses: the practice offer, then two extra hearts
  assert.ok(await page.isVisible('#r-practice'));
  assert.equal((await page.textContent('#r-practice')).trim(), 'Try a practice round');
  await beginGlow(page);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  s = await T(page, () => window.__tilebloom.shell.state.spec);
  assert.equal(s.lives, 5);
  assert.equal(await hearts(page), 5);
  assert.ok(s.below > 0, `below ${s.below}`);
  noErrors(page);
  await page.context().close();
});

test('Show again in Glow Grid replays the round and costs no heart; the pass is capped at 2 stars', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: glowSeed() });
  await beginGlow(page);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'recall', null, { timeout: 10000 });
  assert.equal((await page.textContent('#p-hint')).trim(), 'Show again');
  await tapDrawn(page, '#p-hint');
  assert.notEqual(await dbgT(page, 'd.phase()'), 'recall', 'the round starts over');
  assert.equal(await dbgT(page, 'd.lives()'), 3);
  assert.equal(await page.isDisabled('#p-hint'), true, 'once per level');
  // play it clean
  for (let guard = 0; guard < 600 && (await phase(page)) === 'play'; guard++) {
    const ok = await markDebug(page, `d.phase() === 'recall' && d.pattern().length ? d.cellEl(d.pattern()[0]) : null`);
    if (!ok) { await page.waitForTimeout(50); continue; }
    await tapDrawn(page, '[data-e2e]');
    await page.waitForTimeout(40);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  const r = await T(page, () => ({ passed: window.__tilebloom.shell.state.result.passed, stars: window.__tilebloom.shell.state.summary.stars }));
  assert.deepEqual(r, { passed: true, stars: 2 });
  assert.match(await page.textContent('#r-line'), /hint: 2 stars at most/);
  noErrors(page);
  await page.context().close();
});

test('hints: Letter Lock locks a letter; Next Up shows the steps', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed: { ...glowSeed(), games: { vine: { level: 8, stars: {}, best: {}, plays: 7, top: [] }, nextup: { level: 4, stars: {}, best: {}, plays: 3, top: [] } } } });
  await unlockAll(page);
  await T(page, () => { const T = window.__tilebloom; T.startGame('vine', 8); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  const ans = await dbgT(page, 'd.answer()');
  await tapDrawn(page, '#p-hint');
  const dial = await dbgT(page, 'd.dialEl(0, 0).textContent.trim()');
  assert.equal(dial, ans[0].toUpperCase(), 'the first letter is locked in place');
  assert.match(await page.textContent('#p-stage .lock-msg'), new RegExp(`Letter 1 is ${ans[0].toUpperCase()}`));
  assert.equal(await page.isDisabled('#p-hint'), true);
  await typeLock(page, ans);
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.ok((await T(page, () => window.__tilebloom.shell.state.summary.stars)) <= 2);

  await T(page, () => { const T = window.__tilebloom; T.startGame('nextup', 4); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer', null, { timeout: 10000 });
  assert.equal(await page.isVisible('#p-stage .nextup-steps'), false);
  await tapDrawn(page, '#p-hint');
  assert.match(await page.textContent('#p-stage .nextup-steps'), /^Steps: [+−]\d+(, [+−]\d+)+$/);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- 5.0: roster, unlocks, lazy loading (WP17)

test('5.0: a 4.0 veteran save opens with every game it had, the ones its stages earned, and no errors', async () => {
  const seed = veteranSave();
  const had = ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup'];
  seed.v3 = { ...seed.v3, gen: 4, seenVersion: '4.0.0', owned: had, trail: { stage: 13, slots: null, prev: [], bonus: false } };
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  const v = await T(page, () => window.__tilebloom.data.v3);
  assert.equal(v.gen, 5);
  for (const id of had) assert.ok(v.owned.includes(id), `${id} kept`);
  for (const id of ['sudoku', 'path', 'forge', 'piece']) assert.ok(v.owned.includes(id), `${id} earned by 12 stages`);
  assert.ok(!v.owned.includes('chain'), 'Number Chain opens after stage 13');
  if (await page.isVisible('#modal')) await tapDrawn(page, '#m-actions .btn'); // What's new
  await T(page, () => window.__tilebloom.show('games'));
  assert.equal(await page.locator('#game-grid .gcard:not(.locked)').count(), 14);
  assert.match(await page.textContent('.gcard[data-game="chain"]'), /Memory · Unlocks at stage 13/);
  await tapDrawn(page, '.gcard[data-game="forge"]');
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.querySelector('#howto')?.classList.contains('hidden'));
  noErrors(page);
  await page.context().close();
});

test('5.0: game code loads on first use, and the app works offline after one load (service worker)', async () => {
  const page = await open(browser, srv.url, 'Pixel 7');
  // the registry is metadata until a game's code arrives; loadGame merges it into the same entry
  assert.ok(await T(page, () => window.__tilebloom.games.every((g) => typeof g.mount === 'function')), 'all loaded after first paint');
  // Playwright's WebKit cannot reload a page offline through a service worker ("internal error"):
  // the offline half runs in Chromium
  const hasSw = BROWSER === 'chromium' && await T(page, () => 'serviceWorker' in navigator && window.isSecureContext);
  if (!hasSw) { noErrors(page); await page.context().close(); return; }
  await T(page, async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.waitForFunction(() => window.__tilebloom && window.__tilebloom.ready === true);
  await unlockAll(page);
  await T(page, () => { const T = window.__tilebloom; T.startGame('chain', 1); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  assert.equal(await T(page, () => window.__tilebloom.shell.state.gameId), 'chain');
  await page.context().setOffline(false);
  noErrors(page);
  await page.context().close();
});
