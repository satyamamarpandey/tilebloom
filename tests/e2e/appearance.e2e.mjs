// Appearance (DESIGN-v6 §10) and the small new sheet actions of §6.12 and §6.15: Auto, Light and Dark in Settings; the page is painted in the right one from
// the first frame; Auto follows the phone; the choice survives a reload; the What's new sheet has the same control.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openAt, FRESH, STATES, veteranSave } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);
const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const checked = (page, root) => page.$$eval(`${root} .seg-look [aria-checked="true"]`, (b) => b.map((x) => x.textContent.trim()));
const settings = (page) => page.evaluate(() => window.__tilebloom.show('settings'));
const close = async (page) => { assert.deepEqual(page.errors, [], 'no console/page errors'); await page.context().close(); };

test('Auto is the default and follows the phone while the app is open', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await page.emulateMedia({ colorScheme: 'light' });
  await settings(page);
  assert.deepEqual(await checked(page, '#settings'), ['Auto']);
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  const light = await bg(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  assert.notEqual(await bg(page), light);
  assert.deepEqual(await checked(page, '#settings'), ['Auto'], 'still Auto');
  await close(page);
});

test('Light and Dark: a tap repaints at once, ignores the phone, survives a reload, and is set before the page is parsed', async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { window.__themeAtParse = document.documentElement.dataset.theme; }));
  for (const [v, other] of [['dark', 'light'], ['light', 'dark']]) {
    await page.emulateMedia({ colorScheme: other });
    await settings(page);
    await page.click(`#set-appearance [data-v="${v}"]`);
    assert.equal(await theme(page), v);
    assert.deepEqual((await checked(page, '#settings')).map((x) => x.toLowerCase()), [v]);
    const painted = await bg(page);
    await page.reload();
    await page.waitForSelector('#home:not(.hidden)');
    assert.equal(await page.evaluate(() => window.__themeAtParse), v, 'no flash of the other theme');
    assert.equal(await theme(page), v);
    assert.equal(await bg(page), painted);
  }
  await settings(page);
  await page.click('#set-appearance [data-v="auto"]');
  assert.equal(await theme(page), 'dark', 'Auto takes the phone again');
  await close(page);
});

test('What\'s new in 6.0 has the same control, and Settings shows what was picked there', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(async () => {
    const o = await import('./js/onboard.js');
    document.getElementById('m-body').innerHTML = o.whatsNewBody('5.2.0', '6.0.0');
    document.getElementById('modal').classList.remove('hidden');
  });
  assert.deepEqual(await page.$$eval('#modal .wn-list li', (l) => l.map((x) => x.textContent)), ['The app is now called HyperFocus.', 'A new look, in light and dark.', 'Your colours are in Settings, under Colour.', 'See your week on Me.']);
  await page.click('#modal .seg-look [data-v="dark"]');
  assert.equal(await theme(page), 'dark');
  assert.deepEqual(await checked(page, '#modal'), ['Dark']);
  await page.evaluate(() => document.getElementById('modal').classList.add('hidden'));
  await settings(page);
  assert.deepEqual(await checked(page, '#settings'), ['Dark']);
  await close(page);
});

test('goal sheet: Done closes it and goes to Today; a trophy sheet offers Share only once earned', async () => {
  const page = await openAt(browser, srv.url, [360, 800], veteranSave());
  await page.evaluate(() => document.getElementById('modal').classList.add('hidden'));
  await STATES['goal-sheet'].run(page);
  await page.waitForSelector('#goal:not(.hidden)');
  await page.click('#gs-done');
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.isVisible('#goal'), false);
  await page.waitForTimeout(3500); // nothing left over from the results moves the player on
  assert.equal(await page.isVisible('#home'), true);
  await page.evaluate(() => { document.getElementById('modal').classList.add('hidden'); window.__tilebloom.show('trophies'); });
  const labels = async (sel) => {
    await page.locator(sel).first().click();
    await page.waitForSelector('#modal:not(.hidden)');
    const out = await page.$$eval('#m-actions .btn', (b) => b.map((x) => x.textContent.trim()));
    await page.locator('#m-actions .btn').last().click();
    await page.waitForSelector('#modal', { state: 'hidden' });
    return out;
  };
  assert.deepEqual(await labels('.trophy.earned'), ['Share', 'Close']);
  assert.deepEqual(await labels('.trophy.locked'), ['Close']);
  await close(page);
});
