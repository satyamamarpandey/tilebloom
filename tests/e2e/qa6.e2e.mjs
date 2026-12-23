// The 6.0 QA matrix (DESIGN-v6 §13, WP9): light and dark, each with high contrast, Normal and Extra
// large text, phones and tablets both ways up. On every main screen: nothing spills or is cut, targets
// and the primary button are in place, and all text reaches AA against what is painted behind it.
// Then the nine colours, a 5.2 save on each of the eight old themes, and a start with no network.
//   QA6=full runs every combination of size, theme, contrast and text (long; not part of CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serve, launch, openAt, veteranSave, STATES, auditPage, beginGame, gamesReady, BROWSER } from './harness.mjs';

const colours = JSON.parse(fs.readFileSync(new URL('../../www/css/v3/theme-colors.json', import.meta.url), 'utf8'));
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });
const close = async (page) => { assert.deepEqual(page.errors, [], 'no console/page errors'); await page.context().close(); };

const PORTRAIT = [[320, 568], [360, 800], [412, 915], [768, 1024], [800, 1280]];
const SIZES = [...PORTRAIT, ...PORTRAIT.map(([w, h]) => [h, w])];
const SCREENS = ['home-five', 'games', 'stats', 'scores', 'trophies', 'calendar', 'settings', 'settings-more', 'backup-sheet', 'gmap', 'intro', 'howto',
  'play-glow', 'play-vine', 'pause', 'results-pass', 'results-fail', 'wdone', 'goal-sheet', 'modal-reset'];

// Text under AA (4.5, or 3 for large text) against the nearest painted ground. Faded (disabled) parts,
// pictures and text on a turned or see-through layer are left to the board tests.
export function contrastAudit() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const top = [document.querySelector('#onboard:not(.hidden)'), document.querySelector('#howto:not(.hidden)'), document.querySelector('#modal:not(.hidden)'), document.querySelector('#goal:not(.hidden)'),
    document.querySelector('#calendar:not(.hidden)'), document.querySelector('.screen:not(.hidden)')].find(Boolean);
  const bad = [];
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !el || el.closest('svg, .vh') || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || el.getBoundingClientRect().width < 3) continue;
    let ground = null, faded = false;
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (+s.opacity < 0.99) { faded = true; break; }
      const c = rgba(s.backgroundColor);
      if (!ground && c[3] > 0.95) ground = c.slice(0, 3);
      else if (!ground && c[3] > 0.05) { faded = true; break; }
      if (ground && a === top) break;
    }
    if (faded || !ground) continue;
    const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700);
    const r = ratio(rgba(cs.color).slice(0, 3), ground);
    if (r < (large ? 3 : 4.5) - 0.01) bad.push(`"${n.data.trim().slice(0, 24)}" ${el.tagName.toLowerCase()}#${el.id}.${el.className} ${r.toFixed(2)}`);
  }
  return [...new Set(bad)];
}

const seed = (theme, extra = {}) => { const s = veteranSave(); return { ...s, settings: { sound: false, haptics: false, ...extra }, v3: { ...s.v3, look: 6, prefs: { ...s.v3.prefs, appearance: theme } } }; };

async function runOne(vp, { theme, highContrast, textSize }) {
  const problems = [];
  const page = await openAt(browser, srv.url, vp, seed(theme), { theme: theme === 'dark' ? 'light' : 'dark', highContrast, textSize }); // the phone says the other one: the setting wins
  for (const name of SCREENS) {
    try {
      await page.evaluate(() => localStorage.clear());
      await page.goto(srv.url);
      await page.waitForSelector('#home:not(.hidden)');
      await gamesReady(page);
      await STATES[name].run(page);
      await page.waitForTimeout(450);
      const html = await page.evaluate(() => ({ ...document.documentElement.dataset }));
      if (html.theme !== theme || (html.contrast === 'high') !== highContrast || (textSize && html.text !== textSize)) problems.push(`${name}: shown as ${JSON.stringify(html)}`);
      const a = await page.evaluate(auditPage, STATES[name].primary || null);
      if (a.doc) problems.push(`${name}: scrolls sideways`);
      for (const k of ['off', 'small', 'clipped']) for (const o of a[k]) problems.push(`${name}: ${k} ${o}`);
      const under = await page.evaluate((q) => { // the bottom tab bar never covers the main button
        const b = q && document.querySelector(q), bar = document.querySelector('#tabbar');
        if (!b || !bar.getClientRects().length || b.closest('.sheet-wrap, .modal, #calendar')) return false;
        const p = b.getBoundingClientRect(), t = bar.getBoundingClientRect();
        return p.right > t.left + 1 && p.left < t.right - 1 && p.bottom > t.top + 1;
      }, STATES[name].primary || null);
      if (under) problems.push(`${name}: primary under the tab bar`);
      if (a.primary && !(a.primary.visible && a.primary.inside)) problems.push(`${name}: primary not in view ${JSON.stringify(a.primary.box)}`);
      for (const c of await page.evaluate(contrastAudit)) problems.push(`${name}: contrast ${c}`);
    } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); }
    if (page.errors.length) { problems.push(`${name}: ${page.errors.join(' | ')}`); page.errors.length = 0; }
  }
  await page.context().close();
  return problems;
}

const LOOKS = [];
for (const theme of ['light', 'dark']) for (const highContrast of [false, true]) for (const textSize of [null, 'xl']) LOOKS.push({ theme, highContrast, textSize });
// every size once and every look at least once; the sizes most likely to break (320 wide) in four looks
const plan = process.env.QA6 === 'full' ? SIZES.flatMap((vp) => LOOKS.map((l) => [vp, l]))
  : [...SIZES.map((vp, i) => [vp, LOOKS[(i * 3 + 1) % 8]]), ...[3, 5, 7].map((i) => [[320, 568], LOOKS[i]]), [[568, 320], LOOKS[1]]];
for (const [vp, look] of plan) {
  test(`${vp[0]}×${vp[1]} ${look.theme}${look.highContrast ? ', high contrast' : ''}${look.textSize ? ', Extra large text' : ''}`, async () => {
    assert.deepEqual(await runOne(vp, look), []);
  });
}

// Every game's screen: the title, lives, clock and tools each keep their own room, the board is inside its
// card, and no word or number is wider than the tile or button it stands on.
export function gameAudit() {
  const bad = [], box = (e) => e.getBoundingClientRect();
  const shown = (e) => { const s = getComputedStyle(e), b = box(e); return s.visibility !== 'hidden' && s.clipPath === 'none' && b.width > 3 && b.height > 3; };
  const name = (e) => e.id || String(e.className.baseVal ?? e.className).split(' ')[0] || e.tagName;
  const parts = [...document.querySelectorAll('#play .bar-btn, #play .p-title, #p-prompt, #p-clock, #p-lives, #play .p-tools .btn, #play .play-card')].filter(shown);
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a)) return;
    const p = box(a), q = box(b);
    const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (x > 2 && y > 4) bad.push(`${name(a)} and ${name(b)} overlap ${x.toFixed(0)}×${y.toFixed(0)}`);
  }));
  // on a phone held sideways the stage itself is the card (.play-card has no box there)
  const card = [document.querySelector('#play .play-card'), document.querySelector('#p-stage')].map(box).find((b) => b.width);
  const scrolls = (e) => { for (let a = e.parentElement; a && a.id !== 'play'; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowY) && a.scrollHeight > a.clientHeight + 1) return true; return false; };
  for (const e of document.querySelectorAll('#p-stage button, #p-stage svg, #p-stage [class*="cell"], #p-stage [class*="slot"], #p-stage [class*="card"], #p-stage .fg-top, #p-stage .fg-bar')) {
    if (!shown(e) || scrolls(e)) continue;
    const b = box(e);
    if (b.left < card.left - 2 || b.right > card.right + 2 || b.top < card.top - 2 || b.bottom > card.bottom + 2) bad.push(`${name(e)} outside the card ${[b.left - card.left, b.top - card.top, card.right - b.right, card.bottom - b.bottom].map(Math.round)}`);
  }
  const walk = document.createTreeWalker(document.querySelector('#p-stage'), NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const home = n.data.trim() && n.parentElement.closest('button, .ink-card, .q, .chain-card, .nextup-chip, .fg-top');
    if (!home || !shown(home)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const t = r.getBoundingClientRect(), h = box(home);
    if (t.width && (t.left < h.left - 1 || t.right > h.right + 1)) bad.push(`"${n.data.trim()}" wider than ${name(home)} ${t.width.toFixed(0)}/${h.width.toFixed(0)}`);
  }
  return [...new Set(bad)];
}
const GAMES = ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'sudoku', 'path', 'piece', 'chain', 'forge'];
const boardPlan = [...plan.map(([vp, l]) => [vp, l, 45]), ...[12, 100, 160].map((n) => [[568, 320], LOOKS[1], n]), [[640, 360], LOOKS[5], 100], [[320, 568], LOOKS[1], 100]];
for (const [vp, look, level] of boardPlan) {
  test(`all 15 games at ${vp[0]}×${vp[1]} ${look.theme}${look.highContrast ? ', high contrast' : ''}${look.textSize ? ', Extra large text' : ''}, level ${level}: nothing overlaps or spills`, async () => {
    const page = await openAt(browser, srv.url, vp, seed(look.theme), look);
    const problems = [];
    for (const id of GAMES) {
      await beginGame(page, id, level);
      await page.waitForTimeout(350);
      if (id === 'ink') await page.evaluate(() => { const w = document.querySelector('.ink-word'); if (w) w.textContent = 'ORANGE'; }); // the longest word
      for (const p of await page.evaluate(gameAudit)) problems.push(`${id}: ${p}`);
      await page.evaluate(() => { const T = window.__tilebloom; T.shell.state.phase = 'idle'; T.show('home'); });
    }
    assert.deepEqual(problems, []);
    await close(page);
  });
}

const hex = (rgb) => '#' + rgb.match(/\d+/g).slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
test('all nine colours on Today, Glow Grid and Settings, light and dark: the accent changes, text stays readable', async () => {
  const ids = Object.keys(colours.accents);
  assert.equal(ids.length, 9);
  for (const theme of ['light', 'dark']) for (const id of ids) {
    const s = seed(theme, { theme: id });
    const page = await openAt(browser, srv.url, [360, 800], { ...s, xp: 60000 }); // a rank that owns every colour
    assert.equal(await page.evaluate(() => document.body.className), `theme-${id}`);
    const accent = colours.accents[id][theme === 'light' ? 0 : 1].toUpperCase();
    const seen = await page.evaluate(() => [getComputedStyle(document.querySelector('#tabbar .tab[aria-current="page"] .ic')).color, getComputedStyle(document.body).backgroundColor]);
    assert.deepEqual(seen.map(hex), [accent, colours[theme].bg.toUpperCase()], `${id} ${theme}`);
    assert.deepEqual(await page.evaluate(contrastAudit), [], `${id} ${theme}: Today`);
    await page.evaluate(() => window.__tilebloom.show('settings'));
    assert.equal(await page.locator(`#theme-swatches button[data-swatch="${id}"]`).getAttribute('aria-checked'), 'true');
    assert.deepEqual(await page.evaluate(contrastAudit), [], `${id} ${theme}: Settings`);
    await beginGame(page, 'glow', 1);
    assert.deepEqual(await page.evaluate(contrastAudit), [], `${id} ${theme}: Glow Grid`);
    await close(page);
  }
});

test('a 5.2 save on each of the eight themes opens in that colour (Jade, the old default, moves to Cobalt once)', async () => {
  for (const id of ['jade', 'night', 'lavender', 'sunset', 'ocean', 'sakura', 'ink', 'gold']) {
    const s = veteranSave();
    s.v3 = { ...s.v3, seenVersion: '5.2.0' };
    delete s.v3.look;
    const page = await openAt(browser, srv.url, [360, 800], { ...s, xp: 60000, settings: { theme: id, highContrast: false } });
    const want = id === 'jade' ? 'cobalt' : id;
    assert.equal(await page.evaluate(() => document.body.className), `theme-${want}`, id);
    await page.waitForSelector('#modal:not(.hidden) .wn-list'); // What's new, once
    assert.deepEqual(await page.$$eval('#modal .wn-list li', (l) => l.map((x) => x.textContent)), ['The app is now called HyperFocus.', 'A new look, in light and dark.', 'Your colours are in Settings, under Colour.', 'See your week on Me.']);
    assert.equal(await page.locator('#modal .seg-look').count(), 1);
    await page.locator('#m-actions .btn').first().click();
    const d = await page.evaluate(() => ({ level: window.__tilebloom.data.games.spin.level, best: window.__tilebloom.data.streak.best }));
    assert.deepEqual(d, { level: 34, best: 23 }, 'progress kept');
    if (id === 'jade') { // picking Jade again sticks
      await page.evaluate(() => window.__tilebloom.show('settings'));
      await page.click('#theme-swatches button[data-swatch="jade"]');
      await page.reload();
      await page.waitForSelector('#home:not(.hidden)');
      assert.equal(await page.evaluate(() => document.body.className), 'theme-jade');
      assert.equal(await page.isVisible('#modal'), false, 'What\'s new shows once');
    }
    await close(page);
  }
});

test('no network after the first visit: the app starts from the cache, with both fonts', { skip: BROWSER !== 'chromium' && 'service workers are driven in Chromium only' }, async () => {
  const page = await openAt(browser, srv.url, [360, 800]);
  await page.evaluate(async () => { // the app registers it on https only
    await navigator.serviceWorker.register('sw.js');
    const r = await navigator.serviceWorker.ready;
    if (r.active.state !== 'activated') await new Promise((ok) => r.active.addEventListener('statechange', ok, { once: true }));
  });
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await gamesReady(page);
  const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map((f) => `${f.family.replace(/["']/g, '')} ${f.status}`).sort(); });
  assert.deepEqual(fonts, ['Inter loaded', 'Newsreader loaded']);
  await beginGame(page, 'sum', 1);
  await page.context().close();
});
