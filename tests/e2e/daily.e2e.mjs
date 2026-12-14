// The day's goal, streak v2 and the month calendar (DESIGN-v5 §3.2–3.4, WP9). Part 1.
// Three finished games of any kind make the day; the goal sheet shows once a day; the calendar shows
// up to 12 months with its marks and a legend; a rain check covers a missed day.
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
  assert.equal((await page.textContent('#wk-line')).trim(), 'Play 3 games today to start a streak.');
  for (let k = 1; k <= 3; k++) {
    await failSpin(page, 3);
    assert.equal(await T(page, () => window.__tilebloom.data.v3.goal.n), k);
    if (k < 3) {
      assert.equal(await goalVisible(page), false, `no sheet after game ${k}`);
      await home(page);
      assert.equal((await page.textContent('#goal-row .gr-text')).trim(), `${k} of 3 games today`);
      assert.equal((await page.textContent('#wk-line')).trim(), 'Play 3 games today to start a streak.');
    }
  }
  await page.waitForSelector('#goal:not(.hidden)');
  assert.equal((await page.textContent('#gs-title')).trim(), "Today's goal done");
  assert.equal((await page.textContent('#gs-line')).trim(), 'Day 1. See you tomorrow?');
  assert.equal(await page.isVisible('#gs-rain'), false, 'the day-2 gift comes on day 2');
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
  assert.equal((await page.textContent('#goal-row .gr-text')).trim(), "Today's goal done");
  assert.equal((await page.textContent('#wk-line')).trim(), "Today's goal done. 1 day in a row.");
  assert.equal((await page.textContent('#hub-streak-n')).trim(), '1');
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
    await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id));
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
  assert.match(await page.textContent('#wd-xp'), /\+15 points stage bonus/);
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
  assert.match(await page.getAttribute(`[data-day="${TODAY}"]`, 'aria-label'), /, today: goal done$/);
  assert.match(await page.textContent('.cal-legend'), /Goal done.*All five solved.*Rain check.*Today/);
  assert.equal((await page.textContent('#cal-streak')).trim(), '2 days in a row · best 4');
  assert.equal((await page.textContent('#cal-rain-t')).trim(), 'Rain checks: 1 of 3. One covers a day you miss. You earn one every 5 days.');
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
  assert.equal((await page.textContent('#wk-line')).trim(), '3 more games today make day 6.');
  for (let k = 0; k < 3; k++) await passSpin(page, 1);
  await page.waitForSelector('#goal:not(.hidden)');
  assert.equal((await page.textContent('#gs-line')).trim(), 'Day 6. See you tomorrow?');
  const st = await T(page, () => window.__tilebloom.data.streak);
  assert.deepEqual([st.count, st.freezes, st.days[daysAgo(1)], st.days[TODAY]], [6, 0, 2, 1]);
  await continueGoal(page);
  await home(page);
  await page.click('#hub-streak');
  await page.waitForSelector('#calendar:not(.hidden)');
  const y = daysAgo(1);
  if (y.slice(0, 7) !== TODAY.slice(0, 7)) await page.click('#cal-prev');
  assert.match(await page.getAttribute(`[data-day="${y}"]`, 'class'), /\bm-rain\b/);
  assert.match(await page.getAttribute(`[data-day="${y}"]`, 'aria-label'), /covered by a rain check$/);
  assert.equal(await page.locator(`[data-day="${y}"] .cal-mark svg`).count(), 1, 'the drop is drawn');
  noErrors(page);
  await page.context().close();
});
