// The day's goal, streak v2 and the month calendar (DESIGN-v5 §3.2–3.4, WP9). Part 1.
// Three finished games of any kind make the day; the goal sheet shows once a day; the calendar shows
// up to 12 months with its marks and a legend; a spare day covers a missed day.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, FRESH, failSpin, passSpin, dbg, phase } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const noErrors = (page) => assert.deepEqual(page.errors || [], [], 'no console/page errors');
const p2 = (x) => String(x).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const TODAY = keyOf(new Date());
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d); };
const T = (page, fn, arg) => page.evaluate(fn, arg);

async function goalVisible(page) { return page.isVisible('#goal'); }
async function continueGoal(page) {
  await page.click('#gs-continue');
  await page.waitForSelector('#goal', { state: 'hidden' });
}
const home = (page) => T(page, () => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.show('home'); });

test('three Games-list rounds (misses count) make the day; the goal sheet shows once', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await home(page);
  // 5.2: the goal row says it; no sentence under the button, no "0 days" chip
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  assert.equal((await page.textContent('#goal-row .gr-text')).trim(), '0 of 3 games played');
  assert.equal(await page.isVisible('#hub-streak'), false, 'no chip at 0');
  for (let k = 1; k <= 3; k++) {
    await failSpin(page, 3);
    assert.equal(await T(page, () => window.__tilebloom.data.v3.goal.n), k);
    if (k < 3) {
      assert.equal(await goalVisible(page), false, `no sheet after game ${k}`);
      await home(page);
      assert.equal((await page.textContent('#goal-row .gr-text')).trim(), `${k} of 3 games played`);
      assert.equal((await page.textContent('#goal-row .gr-sub')).trim(), `${3 - k} more to reach today's goal`);
      assert.equal((await page.textContent('#wk-line')).trim(), '');
    }
  }
  await page.waitForSelector('#goal:not(.hidden)');
  assert.equal((await page.textContent('#gs-title')).trim(), "Today's goal done");
  assert.equal((await page.textContent('#gs-line')).trim(), '1 day in a row');
  assert.equal(await page.isVisible('#gs-rain'), false, 'the day-2 gift comes on day 2');
  // 6.0: Keep playing and Done, no points, and no confetti over a failed result
  assert.deepEqual(await page.$$eval('#goal .btn', (b) => b.filter((x) => x.getClientRects().length).map((x) => x.textContent.trim())), ['Keep playing', 'Done']);
  assert.doesNotMatch(await page.textContent('#goal'), /points/);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#confetti > i:not(.spark)').length), 0, 'no confetti over a fail');
  assert.ok(await page.isVisible('#results'), 'the sheet sits over the results');
  const s = await T(page, () => ({ st: window.__tilebloom.data.streak, w: window.__tilebloom.data.v3.counters.workouts }));
  assert.deepEqual([s.st.count, s.st.days[TODAY], s.w], [1, 1, 1]);
  await continueGoal(page);
  await page.waitForSelector('#results:not(.hidden)');
  // a fourth game: no second sheet
  await failSpin(page, 3);
  await page.waitForTimeout(300);
  assert.equal(await goalVisible(page), false, 'once a day');
  await home(page);
  assert.equal((await page.textContent('#goal-row .gr-text')).trim(), '3 of 3 games played');
  assert.equal((await page.textContent('#goal-row .gr-sub')).trim(), "Today's goal done");
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  assert.equal((await page.textContent('#hub-streak-n')).trim(), '1');
  assert.equal(await page.getAttribute('#hub-streak', 'aria-label'), '1 day in a row. Open calendar');
  noErrors(page);
  await page.context().close();
});

test('a stage still makes the day: the sheet over the third result, then the stage-complete screen', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await T(page, () => {
    const T = window.__tilebloom;
    T.data.v3.trail = { stage: 1, prev: [], bonus: false, slots: [0, 1, 2].map(() => ({ game: 'spin', level: 1, done: false, stars: 0, score: 0 })) };
    T.startWorkout();
  });
  let sheets = 0;
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
    await T(page, () => { const T = window.__tilebloom; T.howto.close(true); if (T.shell.state.phase !== 'play') T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
    for (let guard = 0; guard < 80 && (await phase(page)) === 'play'; guard++) {
      const n = await dbg(page, 'd.next()');
      if (n == null) break;
      const p = await dbg(page, 'd.pos(a)', n);
      await page.mouse.click(p.x, p.y);
      await page.waitForTimeout(25);
    }
    await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
    if (await goalVisible(page)) { sheets++; assert.equal(k, 2, 'the third game'); await continueGoal(page); }
    if (await page.isVisible('#results')) await page.click('#r-next');
  }
  await page.waitForSelector('#wdone:not(.hidden)');
  assert.equal(sheets, 1);
  assert.equal(await T(page, () => window.__tilebloom.data.streak.count), 1);
  noErrors(page);
  await page.context().close();
});

test('the calendar opens from Today and Me; month buttons stop at the limits; the legend names the marks', async () => {
  const first = new Date(); first.setDate(1); first.setMonth(first.getMonth() - 3);
  const seed = { ...FRESH, streak: { count: 2, best: 4, last: TODAY, freezes: 1, days: { [daysAgo(1)]: 1, [TODAY]: 1 } },
    v3: { ...FRESH.v3, firstDay: keyOf(first), rcGift: true, goal: { day: TODAY, n: 3 } } };
  const page = await openAt(browser, srv.url, [360, 800], seed);
  await home(page);
  await page.click('#hub-streak');
  await page.waitForSelector('#calendar:not(.hidden)');
  const now = new Date();
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.equal((await page.textContent('#cal-title')).trim(), `${MONTHS[now.getMonth()]} ${now.getFullYear()}`);
  assert.equal(await page.isDisabled('#cal-next'), true, 'no next month in the current month');
  assert.equal(await page.locator('#cal-grid .cal-cell.today').count(), 1);
  assert.match(await page.getAttribute(`[data-day="${TODAY}"]`, 'aria-label'), /, today: played$/);
  assert.match(await page.textContent('.cal-legend'), /^Played\s*All 5 puzzles\s*Spare day\s*Today$/);
  assert.equal((await page.textContent('#cal-streak')).trim(), '2 days in a row · best 4 · 1 spare day');
  assert.equal((await page.textContent('.cal-note')).trim(), 'A spare day covers a day you miss.');
  // cells are at least 44 wide and 48 high
  const cell = await page.$eval('#cal-grid .cal-cell.today', (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  assert.ok(cell[0] >= 44 && cell[1] >= 48, `cell ${cell}`);
  const prevName = MONTHS[(now.getMonth() + 11) % 12];
  assert.match(await page.textContent('#cal-prev'), new RegExp(prevName));
  for (let k = 0; k < 3; k++) {
    assert.equal(await page.isDisabled('#cal-prev'), false, `back ${k + 1}`);
    await page.click('#cal-prev');
  }
  assert.equal((await page.textContent('#cal-title')).trim(), `${MONTHS[first.getMonth()]} ${first.getFullYear()}`);
  assert.equal(await page.isDisabled('#cal-prev'), true, 'stops at the month of the first day');
  await page.click('#cal-next');
  assert.equal(await page.isDisabled('#cal-prev'), false);
  await page.click('#cal-close');
  await page.waitForSelector('#calendar', { state: 'hidden' });
  // from Me; Back (Escape) closes it
  await page.click('#btn-stats');
  await page.click('#me-calendar');
  await page.waitForSelector('#calendar:not(.hidden)');
  assert.equal((await page.textContent('#cal-title')).trim(), `${MONTHS[now.getMonth()]} ${now.getFullYear()}`, 'opens on this month again');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#calendar', { state: 'hidden' });
  assert.ok(await page.isVisible('#stats'));
  noErrors(page);
  await page.context().close();
});

test('a two-day gap with one rain check keeps the streak and shows the drop', async () => {
  const days = { [daysAgo(4)]: 1, [daysAgo(3)]: 1, [daysAgo(2)]: 1 };
  const seed = { ...FRESH, streak: { count: 5, best: 5, last: daysAgo(2), freezes: 1, days }, v3: { ...FRESH.v3, firstDay: daysAgo(30), rcGift: true } };
  const page = await openAt(browser, srv.url, [360, 800], seed);
  await home(page);
  assert.equal((await page.textContent('#hub-streak-n')).trim(), '5', 'alive: yesterday is covered');
  assert.equal((await page.textContent('#wk-line')).trim(), '', 'no spare-day talk on Today');
  for (let k = 0; k < 3; k++) await passSpin(page, 1);
  await page.waitForSelector('#goal:not(.hidden)');
  assert.equal((await page.textContent('#gs-line')).trim(), '6 days in a row');
  const st = await T(page, () => window.__tilebloom.data.streak);
  assert.deepEqual([st.count, st.freezes, st.days[daysAgo(1)], st.days[TODAY]], [6, 0, 2, 1]);
  await continueGoal(page);
  await home(page);
  await page.click('#hub-streak');
  await page.waitForSelector('#calendar:not(.hidden)');
  const y = daysAgo(1);
  if (y.slice(0, 7) !== TODAY.slice(0, 7)) await page.click('#cal-prev');
  assert.match(await page.getAttribute(`[data-day="${y}"]`, 'class'), /\bm-rain\b/);
  assert.match(await page.getAttribute(`[data-day="${y}"]`, 'aria-label'), /: spare day$/);
  assert.equal(await page.locator(`[data-day="${y}"] .cal-mark svg`).count(), 1, 'the drop is drawn');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- part 2: Today's five (§3.1, §3.5)
const FIVE = { ...FRESH, settings: { sound: false, haptics: false },
  v3: { ...FRESH.v3, prefs: { ...FRESH.v3.prefs, clock: 'on' }, trail: { stage: 2, slots: null, prev: ['spin', 'glow', 'vine'], bonus: false },
    help: { seen: { spin: true, twin: true, nextup: true, sum: true, vine: true, sudoku: true }, auto: {}, repeat: {} } } };
const MONDAY = '2026-12-14';
async function openSlot(page, slot) {
  await T(page, (s) => window.__tilebloom.shell.openDailySlot(s), slot);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
}
async function spinWrong(page) {
  for (let guard = 0; guard < 20 && (await phase(page)) === 'play'; guard++) {
    const p = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; const o = d.order(); return d.pos(o[o.length - 1]); });
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(120);
    // on the clock a wrong tap costs 2 s, not a heart: after a few, run the clock out
    if (guard === 3 && (await phase(page)) === 'play') await dbg(page, 'd.setTimeLeft(0.05)');
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}
async function spinRight(page) {
  for (let guard = 0; guard < 120 && (await phase(page)) === 'play'; guard++) {
    const n = await dbg(page, 'd.next()');
    if (n == null) break;
    const p = await dbg(page, 'd.pos(a)', n);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(25);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}

test('a daily puzzle: on the clock (5.1), no level or pace change; a miss earns one second try, capped at 2 stars', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FIVE);
  await T(page, (d) => { window.__tilebloom.progress.setToday(() => d); window.__tilebloom.show('home'); }, MONDAY);
  const mix = page.locator('#daily-list [data-slot="mix"]');
  assert.match(await mix.textContent(), /Spin Hunt/);
  const before = await T(page, () => ({ g: JSON.stringify(window.__tilebloom.data.games.spin), pace: window.__tilebloom.pace('spin') }));
  await openSlot(page, 'mix');
  const s = await T(page, () => ({ untimed: window.__tilebloom.shell.state.spec.untimed, level: window.__tilebloom.shell.state.spec.level, cls: document.getElementById('play').classList.contains('untimed'), title: document.getElementById('p-title').textContent }));
  assert.deepEqual(s, { untimed: false, level: 4, cls: false, title: 'Spin Hunt · Today' }, 'Monday: level 4, on the clock');
  await spinWrong(page);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  assert.equal(await T(page, () => window.__tilebloom.data.v3.daily.log['2026-12-14']), '----0');
  await page.click('#r-next');
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await spinRight(page);
  const r = await T(page, () => ({ stars: window.__tilebloom.shell.state.summary.stars, slot: window.__tilebloom.data.v3.daily.slots.mix }));
  assert.ok(r.stars >= 1 && r.stars <= 2, `second-try stars ${r.stars}`);
  assert.deepEqual([r.slot.tries, r.slot.done, r.slot.won, r.slot.second], [2, true, true, true]);
  assert.equal((await page.textContent('#r-next')).trim(), 'Next puzzle: Letter Lock');
  const after = await T(page, () => ({ g: window.__tilebloom.data.games.spin, pace: window.__tilebloom.pace('spin') }));
  const g0 = JSON.parse(before.g);
  assert.deepEqual([after.g.level, after.g.plays, JSON.stringify(after.g.stars)], [g0.level, g0.plays, JSON.stringify(g0.stars)], 'the game\'s level, plays and stars are untouched');
  assert.deepEqual(after.pace, before.pace, 'no pace change');
  // Today: the row shows its result; opening it again shows the result read-only
  await page.click('#r-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.match(await mix.textContent(), new RegExp(`${r.stars} of 3 stars`));
  await mix.click();
  await page.waitForSelector('#pdone:not(.hidden)');
  assert.equal((await page.textContent('#pd-go')).trim(), 'Share today');
  noErrors(page);
  await page.context().close();
});

test('rows keep their states after a reload; the primary button follows the table', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FIVE);
  const label = () => page.textContent('#btn-today').then((t) => t.trim());
  assert.equal(await label(), 'Play Letter Lock');
  assert.equal((await page.textContent('#df-left')).trim(), '0 of 5 done');
  await T(page, async () => {
    const D = await import('./js/daily.js');
    const T = window.__tilebloom, k = T.progress.today();
    T.data.v3.word = { ...T.data.v3.word, day: k, guesses: ['a', 'b', 'c'], done: true, won: true };
    D.finish(T.data, k, 'word', { passed: true, guesses: 3 });
    D.finish(T.data, k, 'grid', { passed: false });
    T.show('games'); T.show('home');
  });
  assert.equal(await label(), 'Play Mini Sudoku', 'the first unfinished row: the grid has its second try');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  const states = await page.$$eval('#daily-list .daily-row', (els) => els.map((e) => ((e.querySelector('.row-sub') || {}).textContent || '').trim()));
  assert.deepEqual(states, ['3 of 3 stars', '1 try left', '', '', '']);
  assert.equal(await label(), 'Play Mini Sudoku');
  await T(page, async () => {
    const D = await import('./js/daily.js');
    const T = window.__tilebloom, k = T.progress.today();
    for (const s of ['grid', 'path', 'forge', 'mix']) D.finish(T.data, k, s, { passed: true, stars: 2 });
    T.show('games'); T.show('home');
  });
  assert.equal(await label(), 'Play a game', 'all five done, goal not met');
  assert.equal((await page.textContent('#df-title')).trim(), "Today's 5 puzzles");
  assert.equal((await page.textContent('#df-left')).trim(), '5 of 5 done');
  await T(page, () => { const T = window.__tilebloom, k = T.progress.today(); T.data.v3.goal = { day: k, n: 2 }; T.progress.tickGoal(T.data, k); T.show('games'); T.show('home'); });
  assert.equal(await label(), 'Keep playing', 'goal met');
  await page.click('#btn-today');
  await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
  assert.equal(await T(page, () => window.__tilebloom.shell.state.slot), 0, 'the next stage game');
  noErrors(page);
  await page.context().close();
});

test('the same five puzzles in two profiles; a different day gives different ones', async () => {
  const a = await openAt(browser, srv.url, [360, 800], FIVE);
  const b = await openAt(browser, srv.url, [412, 915], { ...FIVE, xp: 4000, games: { twin: { level: 30, stars: {}, best: {}, plays: 40, top: [] } } });
  const specOf = (page, day) => T(page, (day) => JSON.stringify(window.__tilebloom.games.filter((g) => g.id !== 'vine').map((g) => g.buildDaily(day).trials || g.buildDaily(day))), day);
  assert.equal(await specOf(a, MONDAY), await specOf(b, MONDAY));
  assert.notEqual(await specOf(a, MONDAY), await specOf(a, '2026-12-15'));
  await openSlot(a, 'grid');
  await openSlot(b, 'grid');
  const tr = (page) => T(page, () => { const s = window.__tilebloom.shell.state.spec; return JSON.stringify(s.trials || s.puzzles); });
  assert.equal(await tr(a), await tr(b), 'the played grid puzzle is the same');
  noErrors(a); noErrors(b);
  await a.context().close(); await b.context().close();
});

test('Share today copies the day in marks, with no letters or numbers from a puzzle', async () => {
  const page = await openAt(browser, srv.url, [360, 800], { ...FIVE, streak: { count: 3, best: 3, last: daysAgo(1), freezes: 0, days: {} } });
  await T(page, async () => {
    window.__copied = [];
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true });
    const D = await import('./js/daily.js');
    const T = window.__tilebloom, k = T.progress.today();
    D.finish(T.data, k, 'grid', { passed: true, stars: 3 });
    D.finish(T.data, k, 'path', { passed: false });
    D.finish(T.data, k, 'path', { passed: false });
    T.show('games'); T.show('home');
  });
  // 5.2: Share today waits until all five are done
  assert.equal(await page.isVisible('#btn-share-today'), false, 'not after two');
  await T(page, async () => {
    const D = await import('./js/daily.js');
    const T = window.__tilebloom, k = T.progress.today();
    T.data.v3.word = { ...T.data.v3.word, day: k, guesses: ['a', 'b', 'c', 'd', 'e', 'f'], done: true, won: false };
    D.finish(T.data, k, 'word', { passed: false, guesses: 6 });
    D.finish(T.data, k, 'forge', { passed: false });
    D.finish(T.data, k, 'forge', { passed: false });
    D.finish(T.data, k, 'mix', { passed: false });
    D.finish(T.data, k, 'mix', { passed: false });
    T.show('games'); T.show('home');
  });
  assert.ok(await page.isVisible('#btn-share-today'), 'all five done');
  await page.click('#btn-share-today');
  await page.waitForFunction(() => window.__copied.length === 1);
  const text = await T(page, () => window.__copied[0]);
  const d = new Date();
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  const mix = await T(page, async () => { const D = await import('./js/daily.js'); return D.setFor(window.__tilebloom.progress.today())[4].title; });
  assert.equal(text, `Brain Games · Today's 5 puzzles · ${d.getDate()} ${mon}\n1 of 5 solved · 3 stars\nLetter Lock ✕\nMini Sudoku ★★★\nOne Path ✕\nNumber Forge ✕\n${mix} ✕\n3 days in a row\nhttps://play.google.com/store/apps/details?id=com.thinkbloom.braingames`);
  noErrors(page);
  await page.context().close();
});

// 5.2 (DESIGN-v5.2 §2.3, WP4): one primary button, no stage row, the sentence only in two states,
// 6.0: the five rows are one grouped card. A returning player sees the goal row, the button and all five rows at once.
test('Today at 360×800: one primary button, no stage row, five rows in one card, nothing to scroll', async () => {
  const seed = { ...FIVE, streak: { count: 4, best: 6, last: daysAgo(1), freezes: 0, days: { [daysAgo(1)]: 1 } } };
  const page = await openAt(browser, srv.url, [360, 800], seed);
  await home(page);
  assert.equal(await page.locator('#home .btn.primary').count(), 1, 'one primary button');
  assert.equal(await page.locator('#stage-row').count(), 0, 'no stage row');
  assert.equal((await page.textContent('#wk-line')).trim(), '');
  assert.equal((await page.textContent('#hub-streak')).replace(/\s+/g, ' ').trim(), '4 days');
  const boxes = await page.$$eval('#daily-list .daily-row', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
  assert.equal(boxes.length, 5);
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(boxes[i].top - boxes[i - 1].bottom) < 1, `rows ${i} and ${i + 1} share one card: ${boxes[i].top - boxes[i - 1].bottom} px apart`);
  for (const b of boxes) assert.ok(b.bottom - b.top >= 67.5, `row ${b.bottom - b.top} px high`);
  const tab = await page.locator('#tabbar').boundingBox();
  for (const sel of ['#goal-row', '#btn-today']) { const b = await page.locator(sel).boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= tab.y, `${sel} in view`); }
  assert.ok(boxes[4].bottom <= tab.y + 0.5, `the fifth row ends at ${boxes[4].bottom}, the tab bar starts at ${tab.y}`);
  assert.equal(await page.evaluate(() => document.getElementById('home').scrollHeight <= document.getElementById('home').clientHeight + 1), true, 'nothing to scroll');
  assert.equal(await page.isVisible('#btn-share-today'), false);
  noErrors(page);
  await page.context().close();
});

test('Today at 320×640 with Extra large text: the button is above the fold, the streak button opens the calendar from Today and Me', async () => {
  const seed = { ...FIVE, streak: { count: 23, best: 23, last: daysAgo(1), freezes: 0, days: { [daysAgo(1)]: 1 } } };
  const page = await openAt(browser, srv.url, [320, 640], seed, { textSize: 'xl' });
  await home(page);
  const tab = await page.locator('#tabbar').boundingBox(), b = await page.locator('#btn-today').boundingBox();
  assert.ok(b.y + b.height <= tab.y, `the button ends at ${b.y + b.height}, the tab bar starts at ${tab.y}`);
  for (const [to, sel] of [['#tab-home', '#hub-streak'], ['#btn-stats', '#me-streak']]) {
    await page.click(to);
    await page.click(sel);
    await page.waitForSelector('#calendar:not(.hidden)');
    await page.click('#cal-close');
    await page.waitForSelector('#calendar', { state: 'hidden' });
  }
  noErrors(page);
  await page.context().close();
});

test('Today label table: Play, Continue, Play <game>, Play a game, Keep playing; Welcome back! after a broken streak', async () => {
  const label = (page) => page.textContent('#btn-today').then((t) => t.trim());
  // stage 1 not finished: Play, then Continue
  let page = await openAt(browser, srv.url, [360, 800], FRESH);
  await home(page);
  assert.equal(await label(page), 'Play Spin Hunt');
  assert.equal((await page.textContent('#bt-label')).trim(), 'Play', 'the verb has its own span (the device test reads it)');
  await T(page, () => { const T = window.__tilebloom, tr = T.progress.ensureTrail(T.data); T.progress.planStage(T.data); tr.slots[0].done = true; T.show('games'); T.show('home'); });
  assert.equal(await label(page), 'Continue with Glow Grid');
  assert.equal((await page.textContent('#bt-label')).trim(), 'Continue');
  await page.context().close();
  // a broken streak
  page = await openAt(browser, srv.url, [360, 800], { ...FIVE, streak: { count: 3, best: 6, last: daysAgo(9), freezes: 0, days: { [daysAgo(9)]: 1 } } });
  await home(page);
  assert.equal(await label(page), 'Play Letter Lock');
  assert.equal((await page.textContent('#wk-line')).trim(), 'Welcome back!');
  noErrors(page);
  await page.context().close();
});
