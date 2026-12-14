// Generates the Google Play listing images from the real game:
//   8 phone screenshots (1080x1920), 8 tablet screenshots (1600x2560) and the feature graphic
//   (1024x500), scenes and captions as DESIGN-v5 §6.10.
// Run: node tools/store-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, veteranSave } from '../tests/e2e/harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'fastlane/metadata/android/en-US/images');
fs.mkdirSync(path.join(OUT, 'phoneScreenshots'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'tenInchScreenshots'), { recursive: true });
const raw = path.join(root, 'tools/.raw');
fs.mkdirSync(raw, { recursive: true });

const srv = await serve();
const browser = await launch();

async function gamePage(width, height, theme = 'jade', setup = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(([theme, setup]) => {
    // v3 onboarded and what's new seen, so no welcome cards or what's-new card in the shots
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, ...setup, settings: { ...(setup.settings || {}), sound: false, haptics: false, theme } }));
  }, [theme, setup]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const clean = (p) => p.evaluate(() => { document.getElementById('confetti').innerHTML = ''; document.getElementById('toasts').innerHTML = ''; });

// A player a few weeks in (the audit's veteran save; v3 onboarded, what's new seen), past stage 17 so
// every game is open
const veteran = veteranSave();
veteran.v3 = { ...veteran.v3, trail: { stage: 18, slots: null, prev: [], bonus: false }, owned: ['spin', 'glow', 'vine', 'sum', 'sudoku', 'drift', 'ink', 'path', 'forge', 'stones', 'piece', 'odd', 'chain', 'twin', 'nextup'] };
const relaxedVet = { ...veteran, v3: { ...veteran.v3, prefs: { ...(veteran.v3.prefs || {}), clock: 'off', clockAsked: true } } };

const into = (p, id, level) => p.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level); T.howto.close(true); T.shell.begin(); }, [id, level]);
const ready = (p) => p.waitForFunction(() => window.__tilebloom && window.__tilebloom.ready === true);

// DESIGN-v5 §6.10: eight scenes, one caption each
async function captureRaw(w, h, prefix) {
  // 1: Today with two of five done
  let p = await gamePage(w, h, 'jade', veteran);
  await ready(p);
  await p.evaluate(async () => { const D = await import('./js/daily.js'); const T = window.__tilebloom, k = T.progress.today(); D.finish(T.data, k, 'grid', { passed: true, stars: 3 }); D.finish(T.data, k, 'path', { passed: true, stars: 2 }); T.show('games'); T.show('home'); });
  await p.waitForTimeout(500); await clean(p);
  await p.screenshot({ path: `${raw}/${prefix}1.png` });
  await p.context().close();
  // 2: Letter Lock with the A to Z keys, mid-guess
  p = await gamePage(w, h, 'jade', { ...veteran, v3: { ...veteran.v3, prefs: { ...(veteran.v3.prefs || {}), keys: 'az' } } });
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
  // 3: Glow Grid in Relaxed: the Ready overlay with its "no clock" line
  p = await gamePage(w, h, 'lavender', relaxedVet);
  await ready(p);
  await p.evaluate(() => { const T = window.__tilebloom; T.startGame('glow', 26); T.howto.close(true); T.shell.start(); });
  await p.waitForSelector('#p-ready:not(.hidden)');
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${raw}/${prefix}3.png` });
  await p.context().close();
  // 4: Mini Sudoku 6×6, half filled
  p = await gamePage(w, h, 'ocean', relaxedVet);
  await ready(p);
  await into(p, 'sudoku', 34);
  await p.waitForTimeout(1700);
  await p.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug, g = Math.round(Math.sqrt(d.grid().length));
    const e = d.empties();
    for (const i of e.slice(0, Math.floor(e.length / 2))) { d.cellEl(Math.floor(i / g), i % g).click(); d.padEl(d.solution(i)).click(); }
  });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}4.png` });
  await p.context().close();
  // 5: the Games list
  p = await gamePage(w, h, 'night', veteran);
  await ready(p);
  await p.evaluate(() => window.__tilebloom.show('games'));
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}5.png` });
  await p.context().close();
  // 6: the calendar with a full month
  p = await gamePage(w, h, 'jade', veteran);
  await ready(p);
  await p.evaluate(() => {
    const T = window.__tilebloom, days = {};
    for (let d = 1; d <= 30; d++) days[`2026-11-${String(d).padStart(2, '0')}`] = 1;
    T.progress.setToday(() => '2026-11-30');
    T.data.streak = { ...T.data.streak, count: 30, best: 30, last: '2026-11-30', days };
    T.calendar.open();
  });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}6.png` });
  await p.context().close();
  // 7: Settings → Easy to see with Extra large text and High contrast on
  p = await gamePage(w, h, 'jade', { ...veteran, settings: { textSize: 'xl', highContrast: true } });
  await ready(p);
  await p.evaluate(() => window.__tilebloom.show('settings'));
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#set-display').scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${raw}/${prefix}7.png` });
  await p.context().close();
  // 8: three-star results with the Next button
  p = await gamePage(w, h, 'jade', veteran);
  await ready(p);
  await into(p, 'sum', 41);
  for (let i = 0; i < 400; i++) {
    // answer after a human-like pause (about 1.2 s), so the results show a believable average time
    const ph = await p.evaluate(() => { const s = window.__tilebloom.shell.state; const el = s.handle && s.handle.debug.answerEl(); if (el) { const k = s.handle.debug.trial().index; const w = (window.__seen = window.__seen || {}); w[k] = (w[k] || 0) + 1; if (w[k] > 12) el.click(); } return s.phase; });
    if (ph === 'results') break;
    await p.waitForTimeout(100);
  }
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
const BG = ['#0f3d2e,#1d6b4c', '#173a5e,#2c79c9', '#4b2e83,#8a63d2', '#08314f,#1a7fa8', '#0c1222,#24345e', '#0f3d2e,#2a8a62', '#3a1c05,#b5831f', '#6b2848,#e889a8'];

// a caption band on top (72 px on the 1080 canvas), the screenshot below it
async function frame(prefix, outDir, W, H, scale) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const cap = Math.round(W * 72 / 1080);
  for (let i = 0; i < CAPTIONS.length; i++) {
    const img = fs.readFileSync(`${raw}/${prefix}${i + 1}.png`).toString('base64');
    const [a, b] = BG[i].split(',');
    await page.setContent(`<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:system-ui,-apple-system,Roboto,sans-serif;background:linear-gradient(170deg,${a},${b});color:#fff;text-align:center">
      <div style="box-sizing:border-box;height:${Math.round(H * 0.15)}px;padding:0 ${W * 0.06}px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${cap}px;line-height:1.15;letter-spacing:-.5px">${CAPTIONS[i]}</div>
      <img src="data:image/png;base64,${img}" style="display:block;margin:0 auto;width:${W * scale}px;border-radius:${W * 0.05}px;box-shadow:0 30px 80px rgba(0,0,0,.45);border:${W * 0.012}px solid #111">
    </body>`);
    await page.screenshot({ path: `${outDir}/${i + 1}.png` });
  }
  await page.close();
}

await captureRaw(390, 780, 'phone');
await frame('phone', path.join(OUT, 'phoneScreenshots'), 1080, 1920, 0.74);
await captureRaw(800, 1100, 'tab');
await frame('tab', path.join(OUT, 'tenInchScreenshots'), 1600, 2560, 0.82);

// feature graphic 1024x500
const icon = fs.readFileSync(path.join(root, 'www/icons/icon.svg'), 'utf8');
const fg = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await fg.setContent(`<body style="margin:0;width:1024px;height:500px;overflow:hidden;background:radial-gradient(120% 120% at 70% 0%,#2a8a62,#0f3d2e);font-family:system-ui,-apple-system,Roboto,sans-serif;color:#fff;position:relative">
  <div style="position:absolute;left:70px;top:120px;width:260px;height:260px">${icon.replace('<svg ', '<svg width="260" height="260" ')}</div>
  <div style="position:absolute;left:380px;top:135px;font-weight:900;font-size:96px;letter-spacing:-2px;text-shadow:0 5px 0 rgba(0,0,0,.2)">Thinkbloom</div>
  <div style="position:absolute;left:386px;top:262px;font-size:34px;opacity:.92;white-space:nowrap">Brain games: words, math, memory, logic</div>
  <div style="position:absolute;left:386px;top:314px;font-size:26px;color:#f2b544;font-weight:800;white-space:nowrap">3,000 levels · Offline · No ads</div>
</body>`);
await fg.screenshot({ path: path.join(OUT, 'featureGraphic.png') });
// icon.png (512, full square: Play rounds it) is written by tools/make-icons.mjs

await browser.close();
srv.server.close();
fs.rmSync(raw, { recursive: true, force: true });
console.log('store images written to', OUT);
