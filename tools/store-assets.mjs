// Generates the Google Play listing images from the real game:
//   phone screenshots (1080x1920), tablet screenshots, feature graphic (1024x500), icon (512x512).
// Run: node tools/store-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../tests/e2e/harness.mjs';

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
    localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, settings: { sound: false, haptics: false, freeHighlight: true, cornerIndex: true, theme }, ...setup }));
  }, [theme, setup]);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const clean = (p) => p.evaluate(() => { document.getElementById('confetti').innerHTML = ''; document.getElementById('combo').classList.remove('show'); });
const playMoves = async (p, n) => p.evaluate((n) => {
  const { G } = window.__tilebloom;
  for (let k = 0; k < n; k++) { const m = G.game.solveFirstMove(); if (m) G.game.match(...m); }
  document.getElementById('g-hint'); // re-render
  return true;
}, n);
const rerender = (p) => p.evaluate(() => { window.dispatchEvent(new Event('resize')); document.querySelector('#g-undo'); });

const progress = { level: 37, stars: Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, 1 + ((i * 7) % 3 === 0 ? 2 : (i % 3))])) };
// A player a few weeks in (sample state for the store screenshots)
const veteran = (() => {
  const games = {};
  const lv = { spin: 34, glow: 27, sum: 41, ink: 22, odd: 18, nextup: 15 };
  for (const [id, L] of Object.entries(lv)) {
    const stars = {}, best = {};
    for (let n = 1; n < L; n++) { stars[n] = 1 + ((n * 5) % 3 ? ((n % 4) ? 2 : 1) : 2); best[n] = 400 + n * 37; }
    games[id] = { level: L, stars, best, plays: L + 4, top: [{ n: L - 1, p: 300 + L * 9 }, { n: L - 2, p: 290 + L * 9 }, { n: L - 4, p: 280 + L * 9 }] };
  }
  games.mahjong = { level: 37, stars: {}, best: {}, plays: 40, top: [{ n: 36, p: 610 }, { n: 35, p: 590 }, { n: 30, p: 640 }] };
  const days = {};
  const today = new Date();
  for (let i = 1; i <= 23; i++) { const d = new Date(today); d.setDate(d.getDate() - i); days[d.toISOString().slice(0, 10)] = i === 9 ? 2 : 1; }
  const last = new Date(today); last.setDate(last.getDate() - 1);
  return { ...progress, schema: 2, xp: 3900, games, streak: { count: 23, best: 23, last: last.toISOString().slice(0, 10), freezes: 1, days }, hunt: { level: 12, best: {} } };
})();

const into = (p, id, level) => p.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level); T.shell.begin(); }, [id, level]);

async function captureRaw(w, h, prefix) {
  // 1: Spin Hunt mid-game
  let p = await gamePage(w, h, 'night', veteran);
  await into(p, 'spin', 24);
  for (let k = 1; k <= 7; k++) { const q = await p.evaluate((k) => window.__tilebloom.shell.state.handle.debug.pos(k), k); await p.mouse.click(q.x, q.y); await p.waitForTimeout(120); }
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${raw}/${prefix}1.png` });
  await p.context().close();
  // 2: hub with today's workout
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
  for (let i = 0; i < 200; i++) {
    const ph = await p.evaluate(() => { const s = window.__tilebloom.shell.state; const el = s.handle && s.handle.debug.answerEl(); if (el) el.click(); return s.phase; });
    if (ph === 'results') break;
    await p.waitForTimeout(60);
  }
  await p.waitForSelector('#results:not(.hidden)');
  await p.waitForTimeout(1200); await clean(p);
  await p.screenshot({ path: `${raw}/${prefix}5.png` });
  await p.context().close();
  // 6: stats
  p = await gamePage(w, h, 'jade', veteran);
  await p.click('#btn-stats'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}6.png` });
  await p.context().close();
  // 7: mahjong boss level mid-game
  p = await gamePage(w, h, 'jade', veteran);
  await p.evaluate(() => window.__tilebloom.startMahjong('level', { level: 30 }));
  await p.click('#m-actions .btn').catch(() => {});
  await p.evaluate(() => { const { G } = window.__tilebloom; for (let k = 0; k < 8; k++) { const m = G.game.solveFirstMove(); if (m) G.game.match(...m); } const g = G.game; const hh = g.undo(); g.match(hh.a, hh.b); });
  await p.click('#g-hint');
  await p.evaluate(() => { const { G } = window.__tilebloom; document.querySelectorAll('.tile').forEach((el, i) => { el.classList.toggle('gone', !G.game.present[i]); el.classList.toggle('blocked', G.game.present[i] && !G.game.isFree(i)); }); document.getElementById('g-left').textContent = G.game.remaining; document.getElementById('g-progress').style.width = (100 * (1 - G.game.remaining / G.game.pos.length)) + '%'; document.getElementById('g-time').textContent = '1:14'; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}7.png` });
  await p.context().close();
  // 8: Odd Bloom
  p = await gamePage(w, h, 'sakura', veteran);
  await into(p, 'odd', 30);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}8.png` });
  await p.context().close();
}

const CAPTIONS = [
  ['Spin Hunt', 'Find every number before time runs out'],
  ['A daily workout', '3 quick games. About 4 minutes.'],
  ['Train your memory', 'Remember the tiles, then tap them all'],
  ['Stay flexible', 'Follow the rule, even when it switches'],
  ['Endless levels', 'Harder step by step, with boss levels'],
  ['Track your focus', 'Five skills, streaks and personal bests'],
  ['2,000 mahjong levels', 'Every board can be cleared'],
  ['Sharpen your eyes', 'Spot the odd one out, fast'],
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
const tileSvg = (ch, color, rot, x) => `<div style="position:absolute;left:${x}px;top:120px;width:120px;height:160px;border-radius:18px;background:linear-gradient(160deg,#fffaf0 55%,#f1e6cc);box-shadow:9px 12px 0 #c9a86a,12px 18px 30px rgba(0,0,0,.35);transform:rotate(${rot}deg);display:grid;place-items:center;font:700 86px 'Noto Serif CJK SC',serif;color:${color}">${ch}</div>`;
await fg.setContent(`<body style="margin:0;width:1024px;height:500px;overflow:hidden;background:radial-gradient(120% 120% at 70% 0%,#2a8a62,#0f3d2e);font-family:system-ui,-apple-system,Roboto,sans-serif;color:#fff;position:relative">
  <div style="position:absolute;left:70px;top:120px;width:260px;height:260px">${icon.replace('<svg ', '<svg width="260" height="260" ')}</div>
  <div style="position:absolute;left:380px;top:135px;font-weight:900;font-size:96px;letter-spacing:-2px;text-shadow:0 5px 0 rgba(0,0,0,.2)">Tilebloom</div>
  <div style="position:absolute;left:386px;top:262px;font-size:34px;opacity:.92">Daily focus training · 6 mind games</div>
  <div style="position:absolute;left:386px;top:314px;font-size:26px;color:#f2b544;font-weight:800">Plus 2,000 mahjong levels · No ads</div>
</body>`);
await fg.screenshot({ path: path.join(OUT, 'featureGraphic.png') });
fs.copyFileSync(path.join(root, 'www/icons/icon-512.png'), path.join(OUT, 'icon.png'));

await browser.close();
srv.server.close();
fs.rmSync(raw, { recursive: true, force: true });
console.log('store images written to', OUT);
