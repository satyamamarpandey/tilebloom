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

async function captureRaw(w, h, prefix) {
  const shots = [];
  // 1: a fresh level
  let p = await gamePage(w, h, 'jade', progress);
  await p.evaluate(() => window.__tilebloom.startMahjong('level', { level: 21 }));
  await p.click('#m-actions .btn').catch(() => {});
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${raw}/${prefix}1.png` }); shots.push('1');
  // 2: boss level mid-game with a selection
  await p.evaluate(() => window.__tilebloom.startMahjong('level', { level: 30 }));
  await p.click('#m-actions .btn').catch(() => {});
  await p.evaluate(() => {
    const { G } = window.__tilebloom;
    for (let k = 0; k < 8; k++) { const m = G.game.solveFirstMove(); if (m) G.game.match(...m); }
  });
  await p.evaluate(() => window.__tilebloom.startMahjong); // no-op
  await p.evaluate(() => { const t = window.__tilebloom; t.G.elapsed = 74; });
  // re-render via a no-op undo/redo pair
  await p.evaluate(() => { const g = window.__tilebloom.G.game; const h = g.undo(); g.match(h.a, h.b); });
  await p.click('#g-hint'); // highlights a pair and refreshes the board
  await p.evaluate(() => { const { G } = window.__tilebloom; document.querySelectorAll('.tile').forEach((el, i) => { el.classList.toggle('gone', !G.game.present[i]); el.classList.toggle('blocked', G.game.present[i] && !G.game.isFree(i)); }); document.getElementById('g-left').textContent = G.game.remaining; document.getElementById('g-progress').style.width = (100 * (1 - G.game.remaining / G.game.pos.length)) + '%'; document.getElementById('g-time').textContent = '1:14'; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${raw}/${prefix}2.png` });
  // 3: win screen
  await p.evaluate(() => window.__tilebloom.startMahjong('level', { level: 36 }));
  await p.evaluate(() => { const { G } = window.__tilebloom; while (G.game.remaining > 2) { const m = G.game.solveFirstMove(); G.game.match(...m); } G.elapsed = 151; G.score = 2830; });
  const last = await p.evaluate(() => window.__tilebloom.G.game.matches()[0]);
  await p.evaluate(() => window.__tilebloom.G.els.forEach((el, i) => el.classList.toggle('gone', !window.__tilebloom.G.game.present[i])));
  for (const i of last) await p.locator(`.tile[data-i="${i}"]`).click();
  await p.waitForTimeout(900); await clean(p);
  await p.screenshot({ path: `${raw}/${prefix}3.png` });
  await p.context().close();
  // 4: level map
  p = await gamePage(w, h, 'jade', progress);
  await p.click('#btn-levels'); await p.waitForTimeout(150);
  await p.screenshot({ path: `${raw}/${prefix}4.png` });
  await p.context().close();
  // 5: number hunt, half solved
  p = await gamePage(w, h, 'lavender', progress);
  await p.click('#btn-hunt'); await p.waitForSelector('.hex');
  const cells = await p.evaluate(() => window.__tilebloom.H.puzzle.cells.map((c) => c.n));
  for (let n = 1; n <= Math.floor(cells.length * 0.55); n++) await p.locator(`.hex[data-i="${cells.indexOf(n)}"]`).dispatchEvent('pointerdown');
  await p.evaluate(() => { window.__tilebloom.H.elapsed = 48; document.getElementById('h-time').textContent = '0:48'; });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${raw}/${prefix}5.png` });
  await p.context().close();
  // 6: sakura theme, big board
  p = await gamePage(w, h, 'sakura', progress);
  await p.evaluate(() => window.__tilebloom.startMahjong('free', { layoutId: 'flower' }));
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${raw}/${prefix}6.png` });
  await p.context().close();
}

const CAPTIONS = [
  ['2,000 levels', 'Every board can be cleared'],
  ['Boss levels', 'A fresh challenge every 10 stages'],
  ['Earn stars', 'Beat the clock for three'],
  ['100 chapters', 'Unlock themes as you go'],
  ['Number Hunt', 'A second puzzle to sharpen your eyes'],
  ['Make it yours', '8 beautiful themes'],
];
const BG = ['#0f3d2e,#1d6b4c', '#4a1414,#b8432f', '#0f3d2e,#2a8a62', '#173a5e,#2c79c9', '#4b2e83,#8a63d2', '#6b2848,#e889a8'];

async function frame(prefix, outDir, W, H, scale) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (let i = 0; i < 6; i++) {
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
  <div style="position:absolute;left:386px;top:262px;font-size:34px;opacity:.92">Mahjong solitaire · 2,000 levels</div>
  <div style="position:absolute;left:386px;top:314px;font-size:26px;color:#f2b544;font-weight:800">No ads · Every board solvable</div>
</body>`);
await fg.screenshot({ path: path.join(OUT, 'featureGraphic.png') });
fs.copyFileSync(path.join(root, 'www/icons/icon-512.png'), path.join(OUT, 'icon.png'));

await browser.close();
srv.server.close();
fs.rmSync(raw, { recursive: true, force: true });
console.log('store images written to', OUT);
