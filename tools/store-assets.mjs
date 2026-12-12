// Generates the Google Play listing images from the real game:
//   phone screenshots (1080x1920), tablet screenshots, feature graphic (1024x500), icon (512x512).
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
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, ...setup, settings: { sound: false, haptics: false, theme } }));
  }, [theme, setup]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const clean = (p) => p.evaluate(() => { document.getElementById('confetti').innerHTML = ''; document.getElementById('toasts').innerHTML = ''; });

// A player a few weeks in (the audit's veteran save; v3 onboarded, what's new seen)
const veteran = veteranSave();

const into = (p, id, level) => p.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level); T.shell.begin(); }, [id, level]);

async function captureRaw(w, h, prefix) {
  // 1: Spin Hunt mid-game
  let p = await gamePage(w, h, 'night', veteran);
  await into(p, 'spin', 24);
  for (let k = 1; k <= 7; k++) { const q = await p.evaluate((k) => window.__tilebloom.shell.state.handle.debug.pos(k), k); await p.mouse.click(q.x, q.y); await p.waitForTimeout(120); }
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${raw}/${prefix}1.png` });
  await p.context().close();
  // 2: Home with the Play button, the daily word and the games
  p = await gamePage(w, h, 'jade', veteran);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${raw}/${prefix}2.png` });
  await p.context().close();
  // 3: Glow Grid while the pattern shows
  p = await gamePage(w, h, 'lavender', veteran);
  await into(p, 'glow', 26);
  await p.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'show');
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${raw}/${prefix}3.png` });
  await p.context().close();
  // 4: Ink Clash
  p = await gamePage(w, h, 'ocean', veteran);
  await into(p, 'ink', 22);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}4.png` });
  await p.context().close();
  // 5: three-star results
  p = await gamePage(w, h, 'jade', veteran);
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
  await p.screenshot({ path: `${raw}/${prefix}5.png` });
  await p.context().close();
  // 6: Letter Lock with two guesses made
  p = await gamePage(w, h, 'jade', veteran);
  await into(p, 'vine', 12);
  await p.waitForTimeout(400);
  await p.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug, ans = d.answer();
    for (const w of ['crane', 'pilot']) { if (w === ans) continue; for (const c of w) d.keyEl(c).click(); d.enterEl().click(); }
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${raw}/${prefix}6.png` });
  await p.context().close();
  // 7: Math Rush with × and ÷
  p = await gamePage(w, h, 'ocean', veteran);
  await into(p, 'sum', 60);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}7.png` });
  await p.context().close();
  // 8: Me (Focus Score, skills, streak)
  p = await gamePage(w, h, 'sakura', veteran);
  await p.click('#btn-stats'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${raw}/${prefix}8.png` });
  await p.context().close();
}

const CAPTIONS = [
  ['Spin Hunt', 'Find every number while the board turns'],
  ['One tap to play', '3 quick brain games per stage'],
  ['Memory games', 'Remember the tiles, then tap them all'],
  ['Stay flexible', 'Follow the rule, even when it switches'],
  ['2,000 levels', 'Then endless, with a boss every 10 levels'],
  ['Letter Lock', 'Guess the hidden word, plus a daily word'],
  ['Math Rush', '+ − × ÷ against the clock'],
  ['Track your progress', 'Six skills, streaks and personal records'],
];
const BG = ['#0c1222,#24345e', '#0f3d2e,#1d6b4c', '#4b2e83,#8a63d2', '#08314f,#1a7fa8', '#0f3d2e,#2a8a62', '#173a5e,#2c79c9', '#4a1414,#b8432f', '#6b2848,#e889a8'];

async function frame(prefix, outDir, W, H, scale) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (let i = 0; i < CAPTIONS.length; i++) {
    const img = fs.readFileSync(`${raw}/${prefix}${i + 1}.png`).toString('base64');
    const [a, b] = BG[i].split(',');
    await page.setContent(`<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:system-ui,-apple-system,Roboto,sans-serif;background:linear-gradient(170deg,${a},${b});color:#fff;text-align:center">
      <div style="padding-top:${H * 0.045}px;font-weight:900;font-size:${W * 0.083}px;letter-spacing:-1px">${CAPTIONS[i][0]}</div>
      <div style="font-size:${W * 0.043}px;opacity:.9;margin-top:6px">${CAPTIONS[i][1]}</div>
      <img src="data:image/png;base64,${img}" style="display:block;margin:${H * 0.03}px auto 0;width:${W * scale}px;border-radius:${W * 0.05}px;box-shadow:0 30px 80px rgba(0,0,0,.45);border:${W * 0.012}px solid #111">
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
  <div style="position:absolute;left:386px;top:314px;font-size:26px;color:#f2b544;font-weight:800;white-space:nowrap">2,000 levels · Offline · No ads</div>
</body>`);
await fg.screenshot({ path: path.join(OUT, 'featureGraphic.png') });
fs.copyFileSync(path.join(root, 'www/icons/icon-512.png'), path.join(OUT, 'icon.png'));

await browser.close();
srv.server.close();
fs.rmSync(raw, { recursive: true, force: true });
console.log('store images written to', OUT);
