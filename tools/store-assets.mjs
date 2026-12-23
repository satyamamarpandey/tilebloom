// Generates the Google Play listing images from the real game:
//   8 phone screenshots (1080x1920), 8 tablet screenshots (1600x2560) and the feature graphic
//   (1024x500). Scenes and captions as DESIGN-v5 §6.10, look as DESIGN-v6 §6.16 and §9.
// Run: node tools/store-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, veteranSave } from '../tests/e2e/harness.mjs';
import { INK, PAPER, BRASS, DARK, PAPER_ON_DARK, pieces, word, sub } from './brand.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'fastlane/metadata/android/en-US/images');
fs.mkdirSync(path.join(OUT, 'phoneScreenshots'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'tenInchScreenshots'), { recursive: true });
const raw = path.join(root, 'tools/.raw');
fs.mkdirSync(raw, { recursive: true });

const srv = await serve();
const browser = await launch();

// Every shot is taken on one made-up day, so the dates and the streak agree between them: Monday
// 30 November 2026, with every day of the month played. The streak is 29 until that day's goal is reached.
const DAY = '2026-11-30';
const NOON = new Date(`${DAY}T12:00:00Z`);
const monthDays = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-11-${String(i + 1).padStart(2, '0')}`, 1]));

// look: 'light' or 'dark' (Settings → Appearance); every shot uses the default colour
async function gamePage(width, height, look, setup = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: 'UTC' });
  await ctx.clock.install({ time: NOON });
  const page = await ctx.newPage();
  await page.addInitScript(([look, setup]) => {
    // v3 onboarded and what's new seen, so no welcome cards or what's-new card in the shots
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, ...setup, settings: { sound: false, haptics: false, ...(setup.settings || {}), theme: 'cobalt' },
      v3: { ...(setup.v3 || {}), look: 6, prefs: { ...((setup.v3 || {}).prefs || {}), appearance: look } } }));
  }, [look, setup]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const clean = (p) => p.evaluate(() => { document.getElementById('confetti').innerHTML = ''; document.getElementById('toasts').innerHTML = ''; });

// A player a few weeks in (the audit's veteran save; v3 onboarded, what's new seen), past stage 17 so
// every game is open
const veteran = veteranSave();
veteran.streak = { ...veteran.streak, count: 29, best: 29, last: '2026-11-29', days: monthDays(29) };
veteran.v3 = { ...veteran.v3, firstDay: '2026-10-20', trail: { stage: 18, slots: null, prev: [], bonus: false }, owned: ['spin', 'glow', 'vine', 'sum', 'sudoku', 'drift', 'ink', 'path', 'forge', 'stones', 'piece', 'odd', 'chain', 'twin', 'nextup'] };
const relaxedVet = { ...veteran, v3: { ...veteran.v3, prefs: { ...(veteran.v3.prefs || {}), clock: 'off', clockAsked: true }, clock51: true } };

const into = (p, id, level) => p.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level); T.howto.close(true); T.shell.begin(); }, [id, level]);
// the trophies this save earns at start have been looked at: no count on the Me tab
const looked = (p) => p.evaluate(() => { const v = window.__tilebloom.data.v3; v.achSeen = { ...(v.achSeen || {}), ...Object.fromEntries(Object.keys(v.ach || {}).map((k) => [k, 1])) }; });
const ready = (p) => p.waitForFunction(() => window.__tilebloom && window.__tilebloom.ready === true);

// DESIGN-v5 §6.10: eight scenes, one caption each
async function captureRaw(w, h, prefix) {
  // 1: Today with two of five done
  let p = await gamePage(w, h, 'light', veteran);
  await ready(p);
  await looked(p);
  await p.evaluate(async () => { const D = await import('./js/daily.js'); const T = window.__tilebloom, k = T.progress.today(); D.finish(T.data, k, 'grid', { passed: true, stars: 3 }); D.finish(T.data, k, 'path', { passed: true, stars: 2 }); T.data.v3.goal = { day: k, n: 2 }; T.show('games'); T.show('home'); });
  await p.waitForTimeout(500); await clean(p);
  await p.screenshot({ path: `${raw}/${prefix}1.png` });
  await p.context().close();
  // 2: Letter Lock with the A to Z keys, mid-guess
  p = await gamePage(w, h, 'light', { ...veteran, v3: { ...veteran.v3, prefs: { ...(veteran.v3.prefs || {}), keys: 'az' } } });
  await ready(p);
  await into(p, 'vine', 12);
  await p.waitForTimeout(400);
  await p.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug, ans = d.answer();
    for (const w of ['crane', 'pilot']) { if (w === ans) continue; for (const c of w) d.keyEl(c).click(); d.enterEl().click(); }
    for (const c of 'st') d.keyEl(c).click();
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${raw}/${prefix}2.png` });
  await p.context().close();
  // 3: Glow Grid without a clock, some of the lit tiles found
  p = await gamePage(w, h, 'dark', relaxedVet);
  await ready(p);
  await into(p, 'glow', 26);
  await p.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'recall', null, { timeout: 30000 });
  await p.evaluate(async () => {
    const d = window.__tilebloom.shell.state.handle.debug, left = d.pattern();
    for (const i of left.slice(0, Math.max(1, left.length - 2))) d.cellEl(i).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
  });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}3.png` });
  await p.context().close();
  // 4: Mini Sudoku 6×6, half filled
  p = await gamePage(w, h, 'light', relaxedVet);
  await ready(p);
  await into(p, 'sudoku', 34);
  await p.waitForTimeout(1700);
  await p.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug, g = Math.round(Math.sqrt(d.grid().length));
    const e = d.empties();
    for (const i of e.slice(0, Math.floor(e.length / 2))) { d.cellEl(Math.floor(i / g), i % g).click(); d.padEl(d.solution(i)).click(); }
  });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${raw}/${prefix}4.png` });
  await p.context().close();
  // 5: the Games list
  p = await gamePage(w, h, 'light', veteran);
  await ready(p);
  await looked(p);
  await p.evaluate(() => { window.__tilebloom.show('games'); });
  await p.waitForTimeout(500);
  // the last row that is mostly in view ends at the tab bar, not under it
  await p.evaluate(() => {
    const box = document.querySelector('#games .list'), floor = box.getBoundingClientRect().bottom;
    const cut = [...document.querySelectorAll('#games .gcard')].map((el) => el.getBoundingClientRect()).find((r) => r.top < floor && r.bottom > floor);
    if (cut && floor - cut.top > cut.height / 2) box.scrollBy({ top: Math.ceil(cut.bottom - floor), behavior: 'instant' });
  });
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${raw}/${prefix}5.png` });
  await p.context().close();
  // 6: the calendar with a full month
  p = await gamePage(w, h, 'dark', veteran);
  await ready(p);
  await looked(p);
  await p.evaluate(([day, days]) => {
    const T = window.__tilebloom;
    T.data.streak = { ...T.data.streak, count: 30, best: 30, last: day, days };
    T.show('games'); T.show('home');
    T.calendar.open(); setTimeout(() => document.activeElement.blur(), 100);
  }, [DAY, monthDays(30)]);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}6.png` });
  await p.context().close();
  // 7: Settings from Text size down, with Extra large text and High contrast on
  p = await gamePage(w, h, 'light', { ...veteran, settings: { textSize: 'xl', highContrast: true, sound: true, haptics: true } });
  await ready(p);
  await p.evaluate(() => window.__tilebloom.show('settings'));
  await p.waitForTimeout(400);
  await p.evaluate(() => {
    document.querySelector('#set-text').scrollIntoView({ block: 'start' });
    // a tall screen reaches the end first: start at Colour then, so its heading is whole
    const box = document.querySelector('#settings .list'), colour = document.querySelector('#set-theme');
    const top = box.getBoundingClientRect().top, r = colour.getBoundingClientRect();
    if (r.top < top && r.bottom > top + 1) colour.scrollIntoView({ block: 'start' });
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${raw}/${prefix}7.png` });
  await p.context().close();
  // 8: three-star results with the Next button
  p = await gamePage(w, h, 'light', veteran);
  await ready(p);
  await p.clock.pauseAt(new Date(NOON.getTime() + 60000)); // time moves only in the loop, so every run scores the same
  await into(p, 'sum', 41);
  for (let i = 0; i < 400; i++) {
    // answer after a human-like pause (about 1.2 s), so the results show a believable average time
    const ph = await p.evaluate(() => { const s = window.__tilebloom.shell.state; const el = s.handle && s.handle.debug.answerEl(); if (el) { const k = s.handle.debug.trial().index; const w = (window.__seen = window.__seen || {}); w[k] = (w[k] || 0) + 1; if (w[k] > 12) el.click(); } return s.phase; });
    if (ph === 'results') break;
    await p.clock.runFor(100);
  }
  await p.clock.resume();
  await p.waitForSelector('#results:not(.hidden)');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('#results .results-card').click()); // end of the celebration sequence
  await p.waitForTimeout(500); await clean(p);
  await p.screenshot({ path: `${raw}/${prefix}8.png` });
  await p.context().close();
}

export const CAPTIONS = [
  'Five new puzzles every day',
  'Big keys. Clear letters.',
  'No clock. Take your time.',
  'Sudoku, paths, patterns and numbers',
  '15 brain games, 3,000 levels',
  'A gentle daily habit',
  'Text size and high contrast built in',
  'Harder when you fly, gentler when you are stuck',
];
const DARK_SHOTS = new Set([2, 5]); // Glow Grid and the calendar are shown in the dark theme
const font = (f) => fs.readFileSync(path.join(root, 'www/fonts', f)).toString('base64');
const FONTS = `<style>
  @font-face { font-family: Inter; src: url(data:font/woff2;base64,${font('Inter-latin-wght.woff2')}); font-weight: 100 900; }
  @font-face { font-family: Newsreader; src: url(data:font/woff2;base64,${font('Newsreader-latin-opsz.woff2')}); font-weight: 200 800; }
</style>`;

// a caption in the serif on the page colour (76 px on the 1080 canvas), the screenshot below it
async function frame(prefix, outDir, W, H, scale) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (let i = 0; i < CAPTIONS.length; i++) {
    const cap = Math.round(W * (CAPTIONS[i].length > 40 ? 64 : 76) / 1080); // two lines at most
    const img = fs.readFileSync(`${raw}/${prefix}${i + 1}.png`).toString('base64');
    const dark = DARK_SHOTS.has(i);
    await page.setContent(`${FONTS}<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${dark ? DARK : '#E6E0D2'};color:${dark ? PAPER_ON_DARK : INK};text-align:center">
      <div style="box-sizing:border-box;height:${Math.round(H * 0.15)}px;padding:0 ${W * 0.06}px;display:flex;align-items:center;justify-content:center;font:600 ${cap}px/1.1 Newsreader;letter-spacing:-.02em;text-wrap:balance">${CAPTIONS[i]}</div>
      <img src="data:image/png;base64,${img}" style="display:block;box-sizing:border-box;margin:0 auto;width:${W * scale}px;border-radius:${W * 0.05}px;border:${W * 0.009}px solid ${dark ? '#39424E' : INK};box-shadow:${dark ? 'none' : `0 ${W * 0.02}px ${W * 0.05}px -${W * 0.02}px rgba(22,32,42,.35)`}">
    </body>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${outDir}/${i + 1}.png` });
  }
  await page.close();
}

await captureRaw(390, 780, 'phone');
await frame('phone', path.join(OUT, 'phoneScreenshots'), 1080, 1920, 0.74);
await captureRaw(800, 1200, 'tab');
await frame('tab', path.join(OUT, 'tenInchScreenshots'), 1600, 2560, 0.82);

// feature graphic 1024x500: the mark without its tile, the wordmark, "Brain Games" and two lines, on flat ink
const fg = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await fg.setContent(`${FONTS}<body style="margin:0;width:1024px;height:500px;overflow:hidden;background:${INK};color:${PAPER};position:relative">
  <svg style="position:absolute;left:0;top:0" width="1024" height="500" viewBox="0 0 1024 500">
    <svg x="22" y="65" width="370" height="370" viewBox="0 0 512 512">${pieces()}</svg>
    ${word(392, 190, 104, PAPER)}
    ${sub(396, 266, 44, PAPER)}
  </svg>
  <div style="position:absolute;left:396px;top:306px;font:500 32px/1.3 Inter;color:#C5CAD0;white-space:nowrap">Words, math, memory and logic</div>
  <div style="position:absolute;left:396px;top:356px;font:600 26px/1.3 Inter;color:${BRASS};white-space:nowrap">3,000 levels · Offline · No ads</div>
</body>`);
await fg.evaluate(() => document.fonts.ready);
await fg.screenshot({ path: path.join(OUT, 'featureGraphic.png') });
// icon.png (512, full square: Play rounds it) is written by tools/make-icons.mjs

await browser.close();
srv.server.close();
fs.rmSync(raw, { recursive: true, force: true });
console.log('store images written to', OUT);
