// Shared helpers: a tiny static server for www/, a browser launcher, sample saves, screen drivers
// and the layout audit used by the v3 viewport matrix (DESIGN-v3 §11 WP6).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../www');
// the app version (a save that has seen it gets no What's-new sheet)
export const APP_VERSION = fs.readFileSync(path.join(root, 'js/native.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(root, url === '/' ? 'index.html' : url);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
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

// The ten viewports of the v2 audit (docs/AUDIT-v3.md §1).
export const VIEWPORTS = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [640, 360], [844, 390], [768, 1024], [1024, 1366]];

// The theme the pages open in: { theme: 'light' | 'dark' } per page, or THEME=dark for a whole run
// (DESIGN-v6 §13). It is the emulated system scheme, so it applies while Appearance is on Auto.
export const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
export async function launch() {
  return pw[BROWSER].launch();
}

const watchErrors = (page) => {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
};
const seedScript = (s) => { if (!localStorage.getItem('tilebloom.v1')) localStorage.setItem('tilebloom.v1', JSON.stringify(s)); };
// A seed with a v3 block and no seenVersion has seen this version (no What's-new sheet over the test);
// a seed that names an older seenVersion, or has no v3 block (an update from v2), still gets it.
// A seed with a v3 block and no play style plays Timed, so the 4.0 timing tests keep their meaning
// (DESIGN-v5 §2.8, WP6). Name prefs.clock to choose ('off' = the No timer switch of 5.1). Such a seed
// has also had the 5.1 move to Timed (v3.clock51) unless it names clock51.
// Likewise Letter Lock keeps the 4.0 QWERTY keys unless the seed names prefs.keys (WP7).
const seenNow = (s) => {
  if (!s || !s.v3) return s;
  const v3 = { ...s.v3 };
  if (!('seenVersion' in v3)) v3.seenVersion = APP_VERSION;
  if (!v3.prefs || !v3.prefs.clock) v3.prefs = { clockAsked: true, ...(v3.prefs || {}), clock: 'on' };
  if (!('clock51' in v3)) v3.clock51 = true;
  if (!('keys' in v3.prefs)) v3.prefs = { ...v3.prefs, keys: 'qwerty' };
  return { ...s, v3 };
};

// The game modules load lazily after first paint (DESIGN-v5 §6.6): wait for all of them, so a test
// can start any game synchronously.
export const gamesReady = (page) => page.waitForFunction(() => window.__tilebloom && window.__tilebloom.ready === true);

// Open the app, failing the test on any page error.
//   default: the seed FRESH (no welcome sheet, warm-up done, no what's-new card)
//   { tutorialDone: false } or { fresh: true }: empty storage (shows the v3 onboarding; §10 item 3)
//   { seed }: any save object
export async function open(browser, url, device = 'Pixel 7', { tutorialDone = true, fresh = false, seed = null, theme = THEME } = {}) {
  const ctx = await browser.newContext({ ...DEVICES[device], colorScheme: theme, ...(BROWSER === 'chromium' ? {} : { isMobile: undefined }) });
  const page = await ctx.newPage();
  watchErrors(page);
  const s = fresh ? null : seed || (tutorialDone ? FRESH : null);
  if (s) await page.addInitScript(seedScript, seenNow(s));
  await page.goto(url);
  await page.waitForSelector('#home:not(.hidden)');
  await gamesReady(page);
  return page;
}

// Open at an exact viewport (deviceScaleFactor 1, touch) with a seed save; a null seed = empty storage.
export async function openAt(browser, url, [width, height], seed = FRESH, { textSize = null, highContrast = false, theme = THEME } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, deviceScaleFactor: 1, hasTouch: true, ...(BROWSER === 'chromium' ? { isMobile: true } : {}) });
  const page = await ctx.newPage();
  watchErrors(page);
  let s = seed;
  if (textSize || highContrast) s = { ...(seed || {}), settings: { ...((seed && seed.settings) || {}), ...(textSize ? { textSize } : {}), ...(highContrast ? { highContrast: true } : {}) } };
  if (s) await page.addInitScript(seedScript, seenNow(s));
  await page.goto(url);
  await page.waitForSelector('#home:not(.hidden)');
  await gamesReady(page);
  return page;
}

// ---------------------------------------------------------------- sample saves
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// a new player past the welcome sheet and warm-up (Play starts stage 1)
export const FRESH = { tutorialDone: true, v3: { warm: true, coached: true, seenVersion: APP_VERSION, prefs: { clock: 'on', clockAsked: true, keys: 'qwerty' } } };
// A player a few weeks in: player level 13, 23-day streak, games at levels 15–41, Mahjong 37
// (the audit's "veteran" save; tools/store-assets.mjs uses it too). v3: false = an update from v2.
export function veteranSave({ v3 = true } = {}) {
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
  for (let i = 1; i <= 23; i++) { const d = new Date(today); d.setDate(d.getDate() - i); days[dayKey(d)] = i === 9 ? 2 : 1; }
  const last = new Date(today); last.setDate(last.getDate() - 1);
  const stars = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, 1 + ((i * 7) % 3 === 0 ? 2 : (i % 3))]));
  const save = {
    tutorialDone: true, schema: 2, level: 37, stars, xp: 3900, games, best: { turtle: 412, sprout: 95 },
    stats: { played: 40, won: 36, matches: 2000, streak: 3, lastDaily: null },
    streak: { count: 23, best: 23, last: dayKey(last), freezes: 1, days }, hunt: { level: 12, best: { 1: 140 } },
  };
  if (v3) save.v3 = { onboarded: true, seenVersion: APP_VERSION, firstDay: dayKey(new Date(today.getTime() - 30 * 864e5)), prefs: { clock: 'on', clockAsked: true, keys: 'qwerty' } };
  return save;
}

// ---------------------------------------------------------------- driving the focus games
export const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
export const dbg = (page, expr, arg) => page.evaluate(([e, a]) => {
  const d = window.__tilebloom.shell.state.handle && window.__tilebloom.shell.state.handle.debug;
  return d ? new Function('d', 'a', `return (${e})`)(d, a) : null;
}, [expr, arg]);
// Unlock every game (tests): as if the first seventeen stages were done.
export const unlockAll = (page) => page.evaluate(() => {
  const T = window.__tilebloom;
  const tr = T.data.v3.trail || {};
  if (!(tr.stage > 18)) T.data.v3.trail = { stage: 18, slots: null, prev: [], bonus: false };
  T.progress.grantUnlocks(T.data);
});
// The intro of a game (its first-play how-to closed as seen).
export async function openIntro(page, id, level) {
  await unlockAll(page);
  await page.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level || T.data.games[id].level); T.howto.close(true); }, [id, level]);
  await page.waitForSelector('#intro:not(.hidden)');
}
// An older save sees the one-time What's new sheet on Today; close it so a test can carry on.
export async function closeWhatsNew(page) {
  if (!(await page.isVisible('#modal'))) return;
  if (/What’s new/.test(await page.textContent('#m-title'))) {
    await page.click('#m-actions .btn');
    await page.waitForFunction(() => document.getElementById('modal').classList.contains('hidden') || !/What’s new/.test(document.getElementById('m-title').textContent));
    await page.waitForTimeout(50);
  }
}
// Settings is a row on Me (DESIGN-v5 §2.6.3).
export async function openSettings(page) {
  await page.click('#btn-stats');
  await page.click('#me-settings');
  await page.waitForSelector('#settings:not(.hidden)');
}
// 5.2 (DESIGN-v5.2 §2.10): the rarer rows are one tap deeper, under More settings
export async function openMoreSettings(page) {
  await openSettings(page);
  await page.click('#btn-settings-more');
  await page.waitForSelector('#settings-more:not(.hidden)');
}
// The level map (5.2): results → More → All levels only. From an open intro, the level is played
// and lost at once (Spin Hunt's clock runs out), then More opens and All levels is tapped. Back from
// the map returns to the intro.
export async function levelsFromResults(page) {
  await page.evaluate(() => window.__tilebloom.shell.begin());
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await forceFail(page);
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  await page.waitForTimeout(300);
  for (const [sheet, btn] of [['#goal', '#gs-continue'], ['#modal', '#m-actions .btn:last-child']]) {
    if (await page.isVisible(sheet)) { await page.click(btn); await page.waitForTimeout(250); }
  }
  await skipSequence(page);
  await page.click('#r-levels');
  await page.waitForSelector('#gmap:not(.hidden)');
}
export async function beginGame(page, id, level) {
  await unlockAll(page);
  await page.evaluate(([id, level]) => { const T = window.__tilebloom; T.startGame(id, level); T.howto.close(true); T.shell.begin(); }, [id, level]);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
}
// Pass a Spin Hunt level by clicking the targets in order (mouse clicks work in every engine).
export async function passSpin(page, level = 1) {
  await beginGame(page, 'spin', level);
  for (let guard = 0; guard < 80 && (await phase(page)) === 'play'; guard++) {
    const n = await dbg(page, 'd.next()');
    if (n == null) break;
    const p = await dbg(page, 'd.pos(a)', n);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(25);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}
export async function failSpin(page, level = 3) {
  await beginGame(page, 'spin', level);
  await dbg(page, 'd.setTimeLeft(0.1)');
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}
// Jump to the end of a results / workout-complete sequence (a tap on the card does the same).
export const skipSequence = (page) => page.evaluate(() => {
  for (const c of document.querySelectorAll('.screen:not(.hidden) .results-card')) c.click();
  document.getElementById('confetti').innerHTML = '';
});

// ---------------------------------------------------------------- the screen list (AUDIT-v3 §6 + v3)
// Each driver brings an opened page (hub showing) to one state. `primary`: the screen's primary
// button, which must be fully inside the viewport (DESIGN-v3 §11 WP6).
const T = (fn, arg) => (page) => page.evaluate(fn, arg);
const scrollEnd = (sel) => (page) => page.evaluate((sel) => { for (const el of document.querySelectorAll(sel)) el.scrollTop = el.scrollHeight; }, sel);
export const STATES = {
  home: { primary: '#btn-today', run: T(() => window.__tilebloom.show('home')) },
  games: { primary: '#btn-workout', run: (p) => p.click('#tab-games') },
  'games-bottom': { run: async (p) => { await p.click('#tab-games'); await p.waitForTimeout(250); await scrollEnd('#games, #games .list')(p); } },
  // 5.2: My scores (the skills and the records on one screen)
  scores: { run: async (p) => { await p.click('#btn-stats'); await p.click('#me-skills'); await p.waitForSelector('#skills:not(.hidden)'); } },
  'scores-bottom': { run: async (p) => { await STATES.scores.run(p); await p.waitForTimeout(250); await scrollEnd('#skills, #skills .list')(p); } },
  calendar: { primary: '#cal-close', run: async (p) => { await p.click('#btn-stats'); await p.click('#me-calendar'); await p.waitForSelector('#calendar:not(.hidden)'); } },
  // Today with Today's five open (stage 1 done), one puzzle finished and one with its second try
  'home-five': { primary: '#btn-today', run: async (p) => { await p.evaluate(async () => { const D = await import('./js/daily.js'); const T = window.__tilebloom, k = T.progress.today(); T.data.v3.trail = { stage: 13, slots: null, prev: [], bonus: false }; D.finish(T.data, k, 'grid', { passed: true, stars: 2 }); D.finish(T.data, k, 'path', { passed: false }); T.show('games'); T.show('home'); }); } },
  'home-five-bottom': { run: async (p) => { await STATES['home-five'].run(p); await p.waitForTimeout(250); await scrollEnd('#home, #home .hub')(p); } },
  // the goal sheet over a result (the third game of the day)
  'goal-sheet': { primary: '#gs-continue', run: async (p) => { await p.evaluate(() => { const T = window.__tilebloom; T.data.v3.goal = { day: T.progress.today(), n: 2 }; }); await failSpin(p, 3); await p.waitForSelector('#goal:not(.hidden)'); } },
  'home-bottom': { run: async (p) => { await p.evaluate(() => window.__tilebloom.show('home')); await p.waitForTimeout(250); await scrollEnd('#home, #home .hub')(p); } },
  stats: { run: (p) => p.click('#btn-stats') },
  'stats-bottom': { run: async (p) => { await p.click('#btn-stats'); await p.waitForTimeout(250); await scrollEnd('#stats, #stats .list')(p); } },
  trophies: { run: async (p) => { await p.click('#btn-stats'); await p.waitForTimeout(250); await p.click('#me-trophies'); await p.waitForSelector('#trophies:not(.hidden)'); } },
  'trophy-sheet': { run: async (p) => { await STATES.trophies.run(p); await p.waitForTimeout(250); await p.locator('.trophy').first().click(); await p.waitForSelector('#modal:not(.hidden)'); } },
  settings: { run: T(() => window.__tilebloom.show('settings')) },
  'settings-bottom': { run: async (p) => { await p.evaluate(() => window.__tilebloom.show('settings')); await p.waitForTimeout(250); await scrollEnd('#settings, #settings .list')(p); } },
  'settings-more': { run: T(() => window.__tilebloom.show('settings-more')) },
  'settings-more-bottom': { run: async (p) => { await p.evaluate(() => window.__tilebloom.show('settings-more')); await p.waitForTimeout(250); await scrollEnd('#settings-more, #settings-more .list')(p); } },
  'backup-sheet': { run: async (p) => { await p.evaluate(() => window.__tilebloom.show('settings-more')); await p.click('#btn-export'); await p.waitForSelector('#backup-code', { state: 'visible' }); } },
  // 5.2: the reminder question, its own sheet (as after Continue on a first goal sheet)
  'remind-sheet': { primary: '#m-actions .btn.primary', run: async (p) => {
    await p.evaluate(async () => {
      const T = window.__tilebloom;
      T.native.notifPermission = async () => 'prompt';
      T.data.v3.remind = { ...(T.data.v3.remind || {}), on: false, asked: 0 };
      const R = await import('./js/remind.js');
      await R._askNow(true);
    });
    await p.waitForSelector('#modal:not(.hidden)');
  } },
  'modal-reset': { run: async (p) => { await p.evaluate(() => window.__tilebloom.show('settings-more')); await p.click('#btn-reset'); await p.waitForSelector('#modal:not(.hidden)'); } },
  gmap: { run: async (p) => { await openIntro(p, 'spin'); await p.waitForTimeout(250); await levelsFromResults(p); } },
  intro: { primary: '#intro-start', run: (p) => openIntro(p, 'glow', 41) },
  'intro-spin1': { primary: '#intro-start', run: (p) => openIntro(p, 'spin', 1) },
  howto: { primary: '#ht-next', run: async (p) => { await openIntro(p, 'vine', 1); await p.click('#intro-help'); await p.waitForSelector('#howto:not(.hidden)'); } },
  'play-spin': { run: (p) => beginGame(p, 'spin', 12) },
  'play-sum': { run: (p) => beginGame(p, 'sum', 41) },
  'play-glow': { run: (p) => beginGame(p, 'glow', 60) },
  'play-vine': { run: (p) => beginGame(p, 'vine', 120) },
  // 5.2: Glow Grid's end-of-round review with right, missed and wrong marks (held on screen)
  'glow-review': { run: async (p) => {
    await beginGame(p, 'glow', 1);
    await p.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'recall', null, { timeout: 60000 });
    await p.evaluate(() => {
      const d = window.__tilebloom.shell.state.handle.debug, lit = d.lit();
      const off = [...Array(25).keys()].filter((i) => !lit.includes(i)).slice(0, 3);
      for (const i of [lit[0], lit[1], ...off]) d.cellEl(i).click();
      d.holdReview();
    });
  } },
  pause: { primary: '#pause-resume', run: async (p) => { await beginGame(p, 'sum', 20); await p.evaluate(() => window.__tilebloom.shell.pause()); } },
  'results-pass': { primary: '#r-next', run: async (p) => { await passSpin(p, 1); await p.waitForTimeout(300); await skipSequence(p); } },
  'results-fail': { primary: '#r-next', run: async (p) => { await failSpin(p, 3); await p.waitForTimeout(300); await skipSequence(p); } },
  wdone: { primary: '#wd-continue', run: async (p) => { await p.evaluate(() => window.__tilebloom.shell.showWorkoutDone({ stage: 1, daily: true, streak: 2, milestone: 0, xp: 120, levelUp: 0, unlocked: [] })); await p.waitForTimeout(300); await skipSequence(p); } },
};
// the welcome sheet (empty storage)
export const ONBOARD_STATES = {
  'onboard-1': { primary: '#ob-start', run: async () => {} },
};

// ---------------------------------------------------------------- the layout audit (runs in the page)
// For the visible screen (plus the tab bar and an open modal; or the onboarding overlay):
//   doc: horizontal document overflow;
//   off: visible elements whose visible part leaves the viewport horizontally;
//   small: visible interactive elements under 44×44 (Spin tokens excepted; Letter Lock keys need 26×44);
//   clipped: single-line text cut by overflow:hidden (scrollWidth > clientWidth + 1) outside .clip-ok;
//   primary: the primary button's box and whether it is fully inside the viewport.
export function auditPage(primarySel) {
  const vw = innerWidth, vh = innerHeight;
  const overlay = document.querySelector('#onboard:not(.hidden)');
  const sheet = document.querySelector('#howto:not(.hidden)');
  const roots = overlay ? [overlay] : sheet ? [sheet] : [document.querySelector('.screen:not(.hidden)'), document.querySelector('#tabbar:not(.hidden)'), document.querySelector('#modal:not(.hidden)')].filter(Boolean);
  const off = [], small = [], clipped = [];
  const visible = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
  for (const root of roots) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let l = r.left, rt = r.right, t = r.top, b = r.bottom;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const ar = a.getBoundingClientRect(); l = Math.max(l, ar.left); rt = Math.min(rt, ar.right); t = Math.max(t, ar.top); b = Math.min(b, ar.bottom); }
      }
      const cs = getComputedStyle(el);
      // the skill chips on Games are the one row that scrolls sideways on purpose (DESIGN-v6 §11.3)
      if (el.id !== 'skill-chips' && (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) off.push(`${name(el)} scrolls sideways ${el.scrollWidth}/${el.clientWidth}`);
      if (rt - l <= 0 || b - t <= 0) continue; // scrolled out of its container
      if (l < -1 || rt > vw + 1) off.push(`${name(el)} x[${Math.round(l)},${Math.round(rt)}]`);
      const interactive = el.matches('button, a[href], input, select, textarea, [role="button"]');
      const keyOk = el.matches('.lock-key') && r.width >= 25.5 && r.height >= (vh < 500 ? 39.5 : 43.5); // Letter Lock keyboard (DESIGN-v4 §6.1); 40 px on landscape phones
      if (interactive && !keyOk && !el.matches('.tok, .vh') && (r.width < 43.5 || r.height < 43.5)) small.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      const text = el.childElementCount === 0 && r.width > 2 && r.height > 2 && el.textContent.trim(); // visually-hidden live regions are 1 px
      if (text && !el.closest('.clip-ok') && (cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) clipped.push(`${name(el)} "${text.slice(0, 30)}" ${el.scrollWidth}/${el.clientWidth}`);
    }
  }
  let primary = null;
  if (primarySel) {
    const el = document.querySelector(primarySel);
    const r = el && el.getBoundingClientRect();
    primary = el ? { visible: visible(el), inside: r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round) } : { visible: false, inside: false, box: null };
  }
  return { off, small, clipped, primary, doc: document.documentElement.scrollWidth > vw + 1 };
}

// Tap the drawn centre of an element (touch, or mouse for CDP-attached WebViews), checking the
// finger really lands on it.
export async function tapEl(page, sel) {
  const box = await page.locator(sel).boundingBox();
  if (!box) throw new Error(`${sel} is not drawn`);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const ok = await page.evaluate(([sel, x, y]) => { const el = document.querySelector(sel); const h = document.elementFromPoint(x, y); return !!(el && h && (h === el || el.contains(h))); }, [sel, x, y]);
  if (!ok) throw new Error(`tap on ${sel} would miss it`);
  if (page.useMouse) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y);
}

// Letter Lock: type a word by tapping the drawn keys, then Enter. Letters already on the row
// (hints) are skipped; returns after Enter.
export async function typeLock(page, word) {
  const row = await dbg(page, 'Array.from({ length: d.answer().length }, (_, i) => d.dialEl(d.used(), i).querySelector("b").textContent.toLowerCase())');
  for (let i = 0; i < word.length; i++) {
    if (row && row[i]) continue;
    await page.evaluate((c) => { document.querySelectorAll('[data-e2e-key]').forEach((e) => e.removeAttribute('data-e2e-key')); window.__tilebloom.shell.state.handle.debug.keyEl(c).setAttribute('data-e2e-key', '1'); }, word[i]);
    await tapEl(page, '[data-e2e-key]');
    await page.waitForTimeout(30);
  }
  await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.enterEl().setAttribute('data-e2e-enter', '1'));
  await tapEl(page, '[data-e2e-enter]');
}
export async function playLock(page) {
  await typeLock(page, await dbg(page, 'd.answer()'));
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}

// Adaptive pace: set a game's stored pace (shift, fail run, win run).
export const setPace = (page, id, pace) => page.evaluate(([id, pace]) => {
  const T = window.__tilebloom;
  T.data.v3.pace = T.data.v3.pace || {};
  T.data.v3.pace[id] = { ...T.progress.freshPace(), ...pace };
}, [id, pace]);
// Fail the running Spin Hunt or (timed) Letter Lock level at once: run its clock out.
export async function forceFail(page) {
  const id = await page.evaluate(() => window.__tilebloom.shell.state.gameId);
  if (id === 'spin') await dbg(page, 'd.setTimeLeft(0.05)');
  else if (id === 'vine') await dbg(page, 'd.setTimeLeft(50)');
  else throw new Error(`forceFail: no clock hook for ${id}`);
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}

// ---------------------------------------------------------------- all-ages audits (DESIGN-v5 §2)
// Smallest visible text: chrome text must be ≥ 16 px × --fs (the text-size setting times the device
// scale); text inside the game stage is sized from its cell and must be ≥ 16 px. SVG art and
// visually hidden live regions are skipped. Returns { fs, small: [...] }.
export function fontAudit() {
  const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || (() => {
    const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;width:calc(100px * var(--fs))';
    document.body.appendChild(p); const w = p.getBoundingClientRect().width / 100; p.remove(); return w;
  })();
  const overlay = document.querySelector('#onboard:not(.hidden), #howto:not(.hidden)');
  const roots = overlay ? [overlay] : [document.querySelector('.screen:not(.hidden)'), document.querySelector('#tabbar:not(.hidden)'), document.querySelector('#modal:not(.hidden)')].filter(Boolean);
  const small = [];
  for (const root of roots) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('svg') || el.closest('.vh, .sr-only, [hidden], .hidden')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (parseFloat(cs.opacity) === 0) continue;
      const size = parseFloat(cs.fontSize);
      // the text-size segments are drawn in their own size (§2.6.7), so only the 16 px floor applies
      const floor = el.closest('#p-stage, [data-seg="textSize"]') ? 16 : 16 * fs;
      if (size < floor - 0.6) small.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className).split(' ')[0]} "${n.textContent.trim().slice(0, 24)}" ${size.toFixed(1)} < ${floor.toFixed(1)}`);
    }
  }
  return { fs, small };
}
// Target sizes (§2.4): every visible interactive element ≥ 48×48 (Spin Hunt tokens and Letter Lock
// QWERTY keys excepted: the player's own choice, with a 56 px preview) and its centre gap to the
// nearest neighbour leaves ≥ 12 px between their boxes along at least one axis.
export function targetAudit({ gap = 12, min = 47.5 } = {}) {
  const overlay = document.querySelector('#onboard:not(.hidden), #howto:not(.hidden), #modal:not(.hidden)'); // an open sheet covers the screen
  const roots = overlay ? [overlay] : [document.querySelector('.screen:not(.hidden)'), document.querySelector('#tabbar:not(.hidden)'), document.querySelector('#modal:not(.hidden)')].filter(Boolean);
  const els = [];
  for (const root of roots) for (const el of root.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')) {
    if (el.closest('.vh, [hidden], .hidden') || el.matches('.vh')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
    if (el.matches('select[data-set], .tok, .spin-tok, .lock-key.qw, .no-audit, .no-audit *, .lock-key')) continue; // Letter Lock keys: WP7
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // the part not scrolled out of view inside its scrollers (gaps are measured on that part)
    let l = r.left, rt = r.right, t = r.top, bt = r.bottom;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const as = getComputedStyle(a);
      if (as.overflowY !== 'visible' || as.overflowX !== 'visible') { const ar = a.getBoundingClientRect(); l = Math.max(l, ar.left); rt = Math.min(rt, ar.right); t = Math.max(t, ar.top); bt = Math.min(bt, ar.bottom); }
    }
    // the fixed tab bar covers what scrolls under it: only the part above it counts
    const bar = document.querySelector('#tabbar:not(.hidden)');
    let under = false;
    if (bar && !overlay && !bar.contains(el)) { const top = bar.getBoundingClientRect().top; under = r.bottom > top + 0.5; bt = Math.min(bt, top); }
    if (rt - l < 1 || bt - t < 1) continue;
    const vis = { left: l, right: rt, top: t, bottom: bt };
    els.push({ el, r, v: vis, part: under || bt - t < r.height - 1 || rt - l < r.width - 1 });
  }
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const small = [], close = [];
  for (const { el, r } of els) if (r.width < min || r.height < min) small.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (a.part || b.part) continue; // cut by its scroller: the edge, not a neighbour
    if (a.el.closest('.seg') && a.el.closest('.seg') === b.el.closest('.seg')) continue; // segments of one control touch
    if (a.el.closest('.no-gap') && a.el.closest('.no-gap') === b.el.closest('.no-gap')) continue;
    // 5.2 (DESIGN-v5.2 B13): the rows of one settings card are one list (Back up / Restore)
    if (a.el.closest('.set-card .setting') && b.el.closest('.set-card .setting') && a.el.closest('.set-card') === b.el.closest('.set-card')) continue;
    // board cells inside a game touch by design (their hit areas meet half way, §2.7); answer buttons keep 12 px
    if (a.el.closest('#p-stage') && b.el.closest('#p-stage') && !(a.el.matches('.ans') && b.el.matches('.ans'))) continue;
    const dx = Math.max(a.v.left - b.v.right, b.v.left - a.v.right);
    const dy = Math.max(a.v.top - b.v.bottom, b.v.top - a.v.bottom);
    if (Math.max(dx, dy) < gap - 0.6) close.push(`${name(a.el)} / ${name(b.el)} ${Math.round(Math.max(dx, dy))} px`);
  }
  return { small, close };
}
