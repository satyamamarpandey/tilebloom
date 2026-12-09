// Shared helpers: a tiny static server for www/ and a browser launcher.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../www');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

export function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(root, url === '/' ? 'index.html' : url);
      if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

export const BROWSER = process.env.BROWSER || 'chromium';
export const DEVICES = {
  'Pixel 7': pw.devices['Pixel 7'],
  'Galaxy S9+ (small)': { ...pw.devices['Galaxy S9+'], viewport: { width: 320, height: 658 } },
  'iPhone 14': { ...pw.devices['iPhone 14'], defaultBrowserType: undefined },
  'Galaxy Tab S4': pw.devices['Galaxy Tab S4'],
  'Pixel 7 landscape': pw.devices['Pixel 7 landscape'],
};

export async function launch() {
  return pw[BROWSER].launch();
}

// Open the app with fresh storage, failing the test on any page error.
export async function open(browser, url, device = 'Pixel 7', { tutorialDone = true } = {}) {
  const ctx = await browser.newContext({ ...DEVICES[device], ...(BROWSER === 'chromium' ? {} : { isMobile: undefined }) });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  if (tutorialDone) await page.addInitScript(() => {
    if (!localStorage.getItem('tilebloom.v1')) localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true }));
  });
  await page.goto(url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}

// Tap the visible centre of a tile, checking the finger really lands on it.
export async function tapTile(page, i) {
  const box = await page.locator(`.tile[data-i="${i}"]`).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.tile')?.dataset.i, [x, y]);
  if (hit !== String(i)) throw new Error(`tap on tile ${i} would hit ${hit}`);
  if (page.useMouse) await page.mouse.click(x, y); // CDP-attached WebViews have no touch emulation
  else await page.touchscreen.tap(x, y);
}

export const state = (page) => page.evaluate(() => {
  const { G } = window.__tilebloom;
  return { remaining: G.game.remaining, won: G.game.isWon(), sel: G.sel, elapsed: G.elapsed, title: G.title, layout: G.game.layout.id };
});

// Play the current board to the end by tapping, using the solver for moves.
export async function playToWin(page) {
  for (let guard = 0; guard < 200; guard++) {
    const m = await page.evaluate(() => { const g = window.__tilebloom.G.game; return g.isWon() ? null : (g.solveFirstMove(4000, 2000) || g.matches()[0]); });
    if (!m) break;
    await tapTile(page, m[0]);
    await tapTile(page, m[1]);
  }
  await page.waitForSelector('#modal:not(.hidden)');
}

export const modalTitle = (page) => page.textContent('#m-title');
export async function modalButton(page, text) {
  await page.locator('#m-actions .btn', { hasText: text }).first().click();
}
