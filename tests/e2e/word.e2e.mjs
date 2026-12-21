// Daily word (DESIGN-v4 §6.1, v5 §3.1): Letter Lock's word of the day, the first row of Today's five. One word a day, the
// same for everyone; each guess is kept across a reload; XP once; the share text has the mark rows
// and the link; the streak is not touched.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, FRESH, typeLock, dbg } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const T = (page, fn, arg) => page.evaluate(fn, arg);
const seed = { ...FRESH, settings: { sound: false, haptics: false }, games: { vine: { level: 4, stars: { 1: 3, 2: 3, 3: 2 }, best: {}, plays: 3, top: [] } },
  v3: { ...FRESH.v3, help: { seen: { vine: true }, auto: {}, repeat: {} }, trail: { stage: 2, slots: null, prev: ['spin', 'glow', 'vine'], bonus: false } } };
const WORD = '#daily-list [data-slot="word"]';
// the row's sub-line (5.2: an untouched puzzle has none)
const meta = (page) => page.evaluate((sel) => ((document.querySelector(`${sel} .row-sub`) || {}).textContent || '').trim(), WORD);
const answerOf = (page) => T(page, () => { const T = window.__tilebloom; return T.games.find((g) => g.id === 'vine').buildDaily(T.progress.today()).answer; });
async function openWord(page) {
  await page.click(WORD);
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'daily' && window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
  await page.waitForTimeout(100);
}

test('daily word: New today → Guess 2 of 6 after a reload → Solved; XP once; streak untouched; share rows', async () => {
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true });
  });
  assert.ok(await page.isVisible(WORD), 'the row shows once stage 1 is finished');
  assert.equal(await meta(page), '', 'an untouched puzzle has no sub-line');
  const answer = await answerOf(page);
  assert.equal(answer.length, 5);
  const before = await T(page, () => ({ xp: window.__tilebloom.data.xp, streak: JSON.stringify(window.__tilebloom.data.streak), level: window.__tilebloom.data.games.vine.level }));
  await openWord(page);
  assert.match(await page.textContent('#p-title'), /^Letter Lock · Today$/);
  assert.equal(await dbg(page, 'd.answer()'), answer);
  // one wrong (real) guess, then leave
  const other = await T(page, async (answer) => { const { answersOf } = await import('./js/words/answers.js'); return answersOf(5).find((w) => w !== answer); }, answer);
  await typeLock(page, other);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.used() === 1);
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true });
  });
  assert.equal(await meta(page), 'Guess 2 of 6');
  // the board resumes with the first guess
  await openWord(page);
  assert.equal(await dbg(page, 'd.used()'), 1);
  assert.equal(await dbg(page, 'd.rows()[0].word'), other);
  await typeLock(page, answer);
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.match(await page.textContent('#r-title'), /Solved in 2/);
  const after = await T(page, () => ({ xp: window.__tilebloom.data.xp, streak: JSON.stringify(window.__tilebloom.data.streak), level: window.__tilebloom.data.games.vine.level, word: window.__tilebloom.data.v3.word }));
  assert.equal(after.xp - before.xp, 30, '+30 XP for a solve');
  assert.equal(after.streak, before.streak, 'the streak is not touched');
  assert.equal(after.level, before.level, 'the Letter Lock level is not touched');
  assert.deepEqual([after.word.done, after.word.won, after.word.n, after.word.best], [true, true, 1, 2]);
  // share: the mark rows and the link
  await page.click('#r-more'); // 5.2: Share is in More
  assert.ok(await page.isVisible('#r-share'));
  await page.click('#r-share');
  await page.waitForFunction(() => window.__copied.length === 1);
  const text = await T(page, () => window.__copied[0]);
  const lines = text.split('\n');
  assert.match(lines[0], /^Brain Games · Letter Lock · \d{1,2} [A-Z][a-z]{2} · 2\/6$/);
  assert.equal(lines.length, 4, JSON.stringify(text));
  for (const row of lines.slice(1, 3)) assert.equal([...row].length, 5, `mark row ${row}`);
  assert.match(lines[3], /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.thinkbloom\.braingames$/);
  assert.doesNotMatch(text, new RegExp(answer, 'i'), 'the answer is not given away');
  // Home: solved; opening it again shows the done card, and pays nothing
  assert.equal((await page.textContent('#r-next')).trim(), 'Next: Mini Sudoku');
  await page.click('#r-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await meta(page), '3 of 3 stars');
  await page.click(WORD);
  await page.waitForSelector('#pdone:not(.hidden)');
  assert.match(await page.textContent('#pd-title'), /Solved in 2/);
  assert.equal(await T(page, () => window.__tilebloom.data.xp), after.xp, 'XP paid once');
  noErrors(page);
  await page.context().close();
});

test('daily word: the same answer for two fresh profiles on the same day', async () => {
  const a = await open(browser, srv.url, 'Pixel 7', { seed });
  const b = await open(browser, srv.url, 'iPhone 14', { seed: { ...seed, xp: 500 } });
  assert.equal(await answerOf(a), await answerOf(b));
  await openWord(a);
  await openWord(b);
  assert.equal(await dbg(a, 'd.answer()'), await dbg(b, 'd.answer()'));
  noErrors(a); noErrors(b);
  await a.context().close();
  await b.context().close();
});

test('daily word: Today\'s five is hidden until stage 1 is finished', async () => {
  const page = await open(browser, srv.url, 'Pixel 7');
  assert.equal(await page.isVisible('#daily-five'), false);
  assert.equal(await page.isVisible(WORD), false);
  noErrors(page);
  await page.context().close();
});
