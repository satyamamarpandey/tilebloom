// Challenge links (DESIGN-v5 §6.9, WP19): ?g=&l=&s=&m= opens one round of a friend's level.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, FRESH, dbg, gamesReady } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const T = (page, fn, arg) => page.evaluate(fn, arg);
const SEED = { ...FRESH, v3: { ...FRESH.v3, help: { seen: { spin: true }, auto: {}, repeat: {} } } };

async function openLink(query, seed = SEED) {
  const page = await open(browser, srv.url, 'Pixel 7', { seed });
  await page.goto(`${srv.url}${query}`);
  await gamesReady(page);
  return page;
}

test('?g=spin&l=12&s=2340&m=r: "Beat 2,340", level 12 with shift 0, on the clock (5.1); the player\'s level stays', async () => {
  const page = await openLink('?g=spin&l=12&s=2340&m=r');
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'challenge' && ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  assert.match(await page.textContent('#p-title'), /^Spin Hunt · Beat 2,340$/);
  assert.ok(await page.isVisible('#p-beat'), 'the banner shows while playing');
  assert.equal((await page.textContent('#p-beat')).trim(), 'Beat 2,340');
  const st = await T(page, () => { const s = window.__tilebloom.shell.state; return { level: s.level, untimed: !!s.spec.untimed, shift: s.spec.shift || 0, paceOn: s.paceOn }; });
  assert.deepEqual(st, { level: 12, untimed: false, shift: 0, paceOn: false });
  assert.equal(await T(page, () => location.search), '', 'the query is dropped');
  await T(page, () => window.__tilebloom.shell.begin());
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  for (let guard = 0; guard < 80 && (await T(page, () => window.__tilebloom.shell.state.phase)) === 'play'; guard++) {
    const n = await dbg(page, 'd.next()');
    if (n == null) break;
    const p = await dbg(page, 'd.pos(a)', n);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(25);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.match(await page.textContent('#r-line'), /2,340/);
  const g = await T(page, () => window.__tilebloom.data.games.spin);
  assert.equal(g.level, 1, 'the player\'s own level is not moved');
  assert.deepEqual(g.stars, {});
  assert.equal((await page.textContent('#r-next')).trim(), 'Play my level');
  assert.equal(await T(page, () => document.querySelector('#r-challenge').hidden), false, 'Challenge a friend is offered');
  // Challenge a friend shares the link text (the listing while no site is set)
  await T(page, () => { window.__copied = []; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true }); });
  await T(page, () => document.querySelector('#r-challenge').click());
  await page.waitForFunction(() => window.__copied.length === 1);
  assert.match(await T(page, () => window.__copied[0]), /^I scored [\d,]+ in Spin Hunt level 12\. Can you beat it\? https:\/\//);
  noErrors(page);
  await page.context().close();
});

test('the receiver\'s No timer switch also covers challenge rounds (5.1)', async () => {
  const seed = { ...SEED, v3: { ...SEED.v3, clock51: true, prefs: { ...SEED.v3.prefs, clock: 'off' } } };
  const page = await openLink('?g=spin&l=3&s=10&m=t', seed);
  await page.waitForFunction(() => window.__tilebloom.shell.state.mode === 'challenge' && ['ready', 'play'].includes(window.__tilebloom.shell.state.phase));
  assert.equal(await T(page, () => !!window.__tilebloom.shell.state.spec.untimed), true);
  noErrors(page);
  await page.context().close();
});

test('bad parameters open Today normally', async () => {
  for (const q of ['?g=nope&l=12&s=2340&m=r', '?g=spin&l=0&s=1&m=r', '?g=spin&l=12&s=-5&m=r', '?g=spin&l=12&s=5&m=z', '?g=spin']) {
    const page = await openLink(q);
    await page.waitForTimeout(200);
    assert.ok(await page.isVisible('#home'), q);
    assert.notEqual(await T(page, () => window.__tilebloom.shell.state.mode), 'challenge', q);
    noErrors(page);
    await page.context().close();
  }
});
