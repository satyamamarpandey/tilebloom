// On-device tests for the Android app, run against an emulator in CI.
//
//   node tests/device/android.mjs debug   <apk>   drives the game inside the app's WebView over
//                                                   Chrome DevTools (debug builds only)
//   node tests/device/android.mjs release <apk>   black-box smoke test of the signed, minified
//                                                   release build via the accessibility tree
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const [mode, apk] = process.argv.slice(2);
const PKG = 'com.thinkbloom.braingames';
const OUT = process.env.DEVICE_OUT || 'device-results';
fs.mkdirSync(OUT, { recursive: true });
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => fs.writeFileSync(`${OUT}/${name}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 64 << 20, timeout: 30000 }));
const step = (msg) => console.log(`✔ ${msg}`);

// A cold-booted CI emulator often shows "System UI / Pixel Launcher isn't responding"
// dialogs. They take key focus and swallow the back key, so turn them off and close
// any that are already showing before each back press.
function quietSystemDialogs() {
  // keep the display on and unlocked: a sleeping screen gives the WebView no layout to tap
  try { adb('shell svc power stayon true'); } catch { /* ignore */ }
  adb('shell input keyevent 224'); // WAKEUP
  try { adb('shell wm dismiss-keyguard'); } catch { /* ignore */ }
  try { adb('shell settings put global hide_error_dialogs 1'); } catch { /* older images */ }
  try { adb('shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS'); } catch { /* ignore */ }
  let win = '';
  try { win = execSync(`adb shell "dumpsys window | grep -E 'Not Responding|isn.t responding' || true"`, { encoding: 'utf8', timeout: 25000 }); } catch { /* busy: skip */ }
  if (/Application Not Responding|isn't responding/.test(win)) {
    console.log('  closing a system "not responding" dialog');
    adb('shell input keyevent 111'); // ESC dismisses the dialog (= Wait)
  }
}
// a freshly booted emulator stays busy (and Play services, where present, can be) for minutes; on a starved CPU they ANR and
// Android kills every app bound to them (WebView fonts come from their provider), so wait for calm first
async function settle(maxMs = 120000) {
  const t0 = Date.now();
  for (;;) {
    let load = 99;
    try { load = parseFloat(adb('shell cat /proc/loadavg').split(' ')[0]); } catch { /* ignore */ }
    if (load < 3 || Date.now() - t0 > maxMs) { console.log(`  emulator load ${load} after ${Math.round((Date.now() - t0) / 1000)}s`); return; }
    await sleep(5000);
  }
}
// true when Android itself killed our process (system pressure), as opposed to the app crashing
function killedBySystem() {
  try { return new RegExp(`Killing \\d+:${PKG.replace(/\./g, '\\.')}/\\S+ \\(adj \\d+\\): (depends on provider|bg anr|lowmem|empty)`).test(adb('logcat -d -b main,system')); }
  catch { return false; }
}
function pressBack() { quietSystemDialogs(); adb('shell input keyevent 4'); }
// which activity is on top. Filtered on the device (small output), with a timeout and retries because dumpsys
// can stall for a while on a busy CI emulator. (`mCurrentFocus` is unreliable here: it can name the launcher
// during a transition while the app is visibly in front.)
function resumedActivity() {
  let last;
  const q = (cmd) => execSync(`adb shell "${cmd}"`, { encoding: 'utf8', timeout: 25000 }).trim();
  for (let i = 0; i < 3; i++) {
    try {
      const top = q("dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity'");
      if (top) return top;
      return q("dumpsys window | grep -m1 mFocusedApp");
    } catch (e) { last = e; execSync('sleep 3'); }
  }
  throw last;
}

async function launchApp() {
  quietSystemDialogs();
  adb(`shell am start -W -n ${PKG}/.MainActivity`);
  for (let i = 0; i < 60; i++) {
    if (adb(`shell pidof ${PKG}`).trim()) return;
    await sleep(500);
  }
  throw new Error('app process did not start');
}
const stopApp = () => adb(`shell am force-stop ${PKG}`);

// Capacitor's SystemBars plugin pushes safe-area values with evaluateJavascript and can race a page
// load, when document.documentElement is still null. It catches and logs this itself; it is not an app error.
const CAPACITOR_INSETS_RACE = /Error injecting safe area CSS/;

function checkLogcat() {
  const log = adb('logcat -d');
  fs.writeFileSync(`${OUT}/logcat-${mode}.txt`, log);
  const fatal = log.split('\n').filter((l) => /FATAL EXCEPTION|AndroidRuntime: .*Exception|Capacitor\/Console.*(Uncaught|TypeError|ReferenceError|SyntaxError)/.test(l) && !CAPACITOR_INSETS_RACE.test(l));
  assert.deepEqual(fatal, [], 'no crashes or JavaScript errors in logcat');
}

// Accessibility tree (what TalkBack sees), including the WebView's content.
// The dump sometimes fails while the window is starting ("null root node"): treat it as empty and poll again.
function ui() {
  let xml = '';
  try {
    adb('shell rm -f /sdcard/ui.xml');
    adb('shell uiautomator dump /sdcard/ui.xml');
    xml = adb('shell cat /sdcard/ui.xml');
  } catch { return []; }
  return [...xml.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)]
    .map(([, text, desc, x1, y1, x2, y2]) => ({ label: (text || desc).trim(), x: (+x1 + +x2) >> 1, y: (+y1 + +y2) >> 1 }))
    .filter((n) => n.label);
}
// waits until a matching node is on screen at the same spot in two dumps in a row, so a tap never lands on a
// stale position while the page is still laying out (screen fade-in, fonts)
async function waitFor(re, timeout = 20000) {
  const end = Date.now() + timeout;
  let prev = null;
  while (Date.now() < end) {
    const hit = ui().find((n) => re.test(n.label));
    if (hit && prev && hit.x === prev.x && hit.y === prev.y) return hit;
    prev = hit || null;
    await sleep(hit ? 600 : 1000);
  }
  throw new Error(`nothing on screen matches ${re}. Screen had: ${ui().map((n) => n.label).join(' | ')}`);
}

// Minimal Chrome DevTools Protocol client. (Playwright's connectOverCDP needs
// browser-context APIs that Android WebView doesn't implement.)
class Cdp {
  static async connect(port) {
    let target;
    for (let i = 0; i < 60 && !target; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        target = list.find((t) => t.type === 'page' && t.url.startsWith('https://localhost'));
      } catch { /* socket not ready */ }
      if (!target) await sleep(500);
    }
    assert.ok(target, 'game page found in the WebView');
    const c = new Cdp();
    await c.open(target.webSocketDebuggerUrl);
    return c;
  }
  open(url) {
    this.id = 0; this.waiting = new Map(); this.errors = [];
    this.ws = new WebSocket(url);
    this.ws.onclose = () => { this.closed = true; for (const [, f] of this.waiting) f({ result: { exceptionDetails: { text: 'connection closed' } } }); this.waiting.clear(); };
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.waiting.has(msg.id)) { this.waiting.get(msg.id)(msg); this.waiting.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') this.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') this.errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    };
    return new Promise((res, rej) => { this.ws.onopen = () => this.send('Runtime.enable').then(res); this.ws.onerror = rej; });
  }
  send(method, params = {}) {
    const id = ++this.id;
    if (this.ws.readyState !== 1) return Promise.reject(new Error(`DevTools connection closed (${method})`));
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.waiting.delete(id); rej(new Error(`no reply to ${method} within 15s`)); }, 15000);
      this.waiting.set(id, (m) => { clearTimeout(t); res(m); });
    });
  }
  async eval(fn, ...args) {
    const expr = `(${fn})(...${JSON.stringify(args)})`;
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error('in page: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result?.result?.value;
  }
  async waitFor(fn, what, timeout = 30000, ...args) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await this.eval(fn, ...args).catch(() => false)) return;
      await sleep(250);
    }
    throw new Error(`timed out waiting for ${what}`);
  }
  // A real tap at the element's centre (mouse events become click on touch devices too).
  async tap(selector) {
    const p = await this.eval((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, ok: !!hit && (hit === el || el.contains(hit)) };
    }, selector);
    assert.ok(p, `${selector} exists`);
    assert.ok(p.ok, `${selector} is the topmost element where we tap`);
    for (const type of ['mousePressed', 'mouseReleased'])
      await this.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  }
  async tapAt(x, y) {
    for (const type of ['mousePressed', 'mouseReleased'])
      await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  text(selector) { return this.eval((s) => document.querySelector(s)?.textContent ?? null, selector); }
  close() { this.ws.close(); }
}

async function attachWebView() {
  let sock = null;
  for (let i = 0; i < 40 && !sock; i++) {
    const m = adb('shell cat /proc/net/unix').match(/@(webview_devtools_remote_\d+)/);
    if (m) sock = m[1]; else await sleep(500);
  }
  assert.ok(sock, 'WebView debugging socket found (debug build)');
  adb('forward --remove-all');
  adb(`forward tcp:9333 localabstract:${sock}`);
  const page = await Cdp.connect(9333);
  await page.waitFor(() => !!document.querySelector('#home:not(.hidden)') && !!window.__tilebloom, 'home screen');
  return page;
}

// Spin Hunt: tap each token in order at the position the game draws it (the rings turn, so the
// position is read right before each tap).
async function playSpin(page) {
  for (let guard = 0; guard < 80; guard++) {
    const p = await page.eval(() => {
      const T = window.__tilebloom;
      if (T.shell.state.phase !== 'play') return null;
      const d = T.shell.state.handle.debug;
      const n = d.next();
      return n == null ? null : d.pos(n);
    });
    if (!p) break;
    await page.tapAt(p.x, p.y);
    await sleep(60);
  }
  await page.waitFor(() => !document.querySelector('#results').classList.contains('hidden'), 'results', 30000);
}

async function debugSuite() {
  quietSystemDialogs();
  adb(`install -r -g ${apk}`);
  adb(`shell pm clear ${PKG}`);
  adb('logcat -c');
  await launchApp();
  let page = await attachWebView();
  step('app starts and the game loads in the WebView');
  const native = await page.eval(() => ({ native: window.Capacitor?.isNativePlatform?.(), platform: window.Capacitor?.getPlatform?.() }));
  assert.deepEqual(native, { native: true, platform: 'android' });
  step('running as a native Android app');
  console.log('  WebView:', (await page.eval(() => navigator.userAgent)).match(/Chrome\/[\d.]+/)?.[0]);
  // 4.0: an empty save opens the welcome page over Home; Back leaves the player on Home
  await page.waitFor(() => !document.querySelector('#onboard').classList.contains('hidden'), 'welcome sheet');
  shot('01-welcome');
  adb('shell input keyevent 4');
  await page.waitFor(() => document.querySelector('#onboard').classList.contains('hidden'), 'welcome sheet closed');
  step('welcome sheet shows on a fresh install and Back closes it');
  // Today: the Play button and the three tabs; Games: fifteen game rows
  assert.equal((await page.text('#btn-today')).trim(), 'Play Spin Hunt');
  assert.equal(await page.eval(() => document.querySelectorAll('#tabbar .tab').length), 3);
  shot('02-home');
  await page.tap('#tab-games');
  await page.waitFor(() => !!document.querySelector('#games:not(.hidden)'), 'Games screen');
  assert.equal(await page.eval(() => document.querySelectorAll('#game-grid .gcard').length), 15);
  shot('02b-games');
  step('Today shows Play Spin Hunt and three tabs; Games lists all 15 games, locked ones marked');
  await page.tap('#btn-stats');
  await page.waitFor(() => !!document.querySelector('#stats:not(.hidden)'), 'Me screen');
  shot('03-me');
  await page.tap('#tab-home');
  await page.waitFor(() => !!document.querySelector('#home:not(.hidden)'), 'Today again');
  step('the Me tab opens and Today returns');

  // Stage 1, game 1: Spin Hunt. 5.2: its first play opens the how-to sheet at once (no intro card);
  // the last page's Play goes to Ready, then play.
  await page.tap('#btn-today');
  await page.waitFor(() => !document.querySelector('#howto').classList.contains('hidden'), 'how-to sheet');
  assert.equal(await page.eval(() => window.__tilebloom.shell.state.gameId), 'spin');
  assert.equal(await page.eval(() => !!document.querySelector('#intro:not(.hidden)')), false, 'no intro card');
  shot('04-howto');
  await sleep(400);
  for (let i = 0; i < 4 && (await page.text('#ht-next')).trim() !== 'Play'; i++) { await page.tap('#ht-next'); await sleep(300); }
  assert.equal((await page.text('#ht-next')).trim(), 'Play');
  await page.tap('#ht-next');
  await page.waitFor(() => document.querySelector('#howto').classList.contains('hidden'), 'how-to closed');
  step('the first play shows the how-to sheet, ending on Play');
  await page.waitFor(() => window.__tilebloom.shell.state.phase === 'play', 'Spin Hunt play', 10000);
  shot('05-spin');
  await playSpin(page);
  await sleep(600);
  shot('06-results');
  assert.equal(await page.eval(() => window.__tilebloom.shell.state.result.passed), true);
  assert.match(await page.text('#r-next'), /^Continue with /);
  step(`Spin Hunt level 1 won by tapping: "${(await page.text('#r-title')).trim()}"`);

  const haptic = await page.eval(async () => {
    try { await window.Capacitor.registerPlugin('Haptics').impact({ style: 'LIGHT' }); return 'ok'; } catch (e) { return String(e); }
  });
  assert.equal(haptic, 'ok', 'Haptics plugin works');
  step('vibration plugin responds');

  pressBack(); // hardware back on results
  await sleep(1500);
  const resumed = resumedActivity();
  console.log('  after back:', resumed, '| devtools connected:', !page.closed);
  shot('07-after-back');
  assert.ok(!page.closed && /thinkbloom/.test(resumed || ''), 'app stays open when back is pressed after a game');
  await page.waitFor(() => !!document.querySelector('#home:not(.hidden)'), 'home after back');
  assert.equal((await page.text('#btn-today')).trim(), 'Continue with Glow Grid');
  step('Android back button returns to Today, the stage continues');

  page.close();
  stopApp();
  await launchApp();
  page = await attachWebView();
  const saved = await page.eval(() => ({ level: window.__tilebloom.data.games.spin.level, done: window.__tilebloom.data.v3.trail.slots.filter((s) => s.done).length }));
  assert.deepEqual(saved, { level: 2, done: 1 });
  assert.equal((await page.text('#btn-today')).trim(), 'Continue with Glow Grid');
  shot('08-restarted');
  step('progress survives an app restart');

  // the next game of the stage opens from Continue (its first play: the how-to sheet)
  await page.tap('#btn-today');
  await page.waitFor(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)')?.id) || !document.querySelector('#howto').classList.contains('hidden'), 'game 2');
  assert.equal(await page.eval(() => window.__tilebloom.shell.state.gameId), 'glow');
  step('Continue opens game 2 of the stage (Glow Grid)');

  // a challenge link (DESIGN-v5 §6.9): the app link intent reaches the running app (appUrlOpen).
  // The debug build's host is the placeholder from build.gradle; the intent names the package.
  adb(`shell am start -W -a android.intent.action.VIEW -d "'https://thinkbloom.invalid/c/?g=spin&l=12&s=2340&m=r'" ${PKG}`);
  await page.waitFor(() => window.__tilebloom.shell.state.mode === 'challenge', 'challenge round');
  const ch = await page.eval(() => ({ id: window.__tilebloom.shell.state.gameId, level: window.__tilebloom.shell.state.level, title: document.querySelector('#p-title').textContent, own: window.__tilebloom.data.games.spin.level }));
  assert.deepEqual(ch, { id: 'spin', level: 12, title: 'Spin Hunt · Beat 2,340', own: 2 });
  shot('09-challenge');
  step('a challenge link opens Spin Hunt level 12, "Beat 2,340"');
  assert.deepEqual(page.errors.filter((e) => !CAPACITOR_INSETS_RACE.test(e)), [], 'no JavaScript errors');
  page.close();

  pressBack(); // how-to sheet or intro → closes / goes Home
  await sleep(800);
  for (let i = 0; i < 5; i++) {
    pressBack(); // ... → Home → leave the app
    await sleep(1200);
    if (!/thinkbloom/.test(resumedActivity())) break;
  }
  assert.ok(!/thinkbloom/.test(resumedActivity()), 'app closed by back on Home');
  step('back on the Home screen leaves the app');
  checkLogcat();
  step('no crashes in logcat');
}

const TODAY_PLAY = /^Play Spin Hunt$/;
async function releaseSuite() {
  quietSystemDialogs();
  try { adb(`uninstall ${PKG}`); } catch { /* not installed */ }
  const sig = execSync(`"${process.env.ANDROID_HOME}/build-tools/$(ls ${process.env.ANDROID_HOME}/build-tools | sort -V | tail -1)/apksigner" verify --print-certs ${apk}`, { encoding: 'utf8', shell: '/bin/bash' });
  assert.ok(!/Android Debug/.test(sig), 'release APK is not signed with the debug key');
  console.log('  ' + sig.split('\n').find((l) => /certificate DN/.test(l)));
  step('release APK signature verifies');
  const badging = execSync(`"${process.env.ANDROID_HOME}/build-tools/$(ls ${process.env.ANDROID_HOME}/build-tools | sort -V | tail -1)/aapt2" dump badging ${apk}`, { encoding: 'utf8', shell: '/bin/bash', maxBuffer: 16 << 20 });
  assert.match(badging, /^application-label:'HyperFocus'$/m, 'the name under the launcher icon');
  step('the launcher label is HyperFocus');
  adb(`install -r -g ${apk}`);
  adb(`shell pm clear ${PKG}`);
  adb('logcat -c');
  await launchApp();
  // 6.0: a fresh install opens the welcome page (an aria-modal dialog that hides Home from the
  // accessibility tree); Back leaves it
  await waitFor(/^HyperFocus$/, 40000);
  await waitFor(/^Short puzzles for every day\.$/, 40000);
  shot('10-release-welcome');
  adb('shell input keyevent 4');
  step('release build shows the welcome page; Back closes it');
  // 6.0: the button names the game. TalkBack reads one label, "Play Spin Hunt"
  await waitFor(TODAY_PLAY, 20000);
  shot('11-release-home');
  const games = await waitFor(/^Games$/);
  adb(`shell input tap ${games.x} ${games.y}`);
  await waitFor(/^Spin Hunt, Attention, Level 1$/);
  shot('11b-release-games');
  const today = await waitFor(/^Today$/);
  adb(`shell input tap ${today.x} ${today.y}`);
  const play = await waitFor(TODAY_PLAY);
  step('release build shows Today with Play Spin Hunt, and the Games list');
  adb(`shell input tap ${play.x} ${play.y}`);
  // 5.2: the first play opens the how-to sheet straight away; Next, Next, then Play on its last page
  await waitFor(/^Close$/);
  shot('12-release-howto');
  for (let i = 0; i < 4; i++) {
    const nodes = ui();
    // Today's own button ("Play Spin Hunt") stays in the tree under the sheet: take the lowest "Play"
    const go = nodes.filter((n) => n.label === 'Play').sort((a, b) => b.y - a.y)[0];
    if (go && nodes.some((n) => n.label === 'Try a practice round')) { adb(`shell input tap ${go.x} ${go.y}`); break; }
    const next = await waitFor(/^Next$/);
    adb(`shell input tap ${next.x} ${next.y}`);
    await sleep(800);
  }
  // While Spin Hunt plays its rings never stop turning, so uiautomator cannot get an idle screen to
  // dump. Give the game a moment, then pause with back: the pause sheet (only reachable from a running
  // game) is static and readable.
  await sleep(3000);
  shot('13-release-game');
  pressBack(); // pauses and asks "Leave this game?"
  const leave = await waitFor(/^Leave$/);
  await waitFor(/^Keep playing$/);
  step('release build starts Spin Hunt level 1 (how-to sheet first, ending on Play)');
  adb(`shell input tap ${leave.x} ${leave.y}`);
  await waitFor(TODAY_PLAY);
  shot('14-release-back');
  step('back pauses the game and asks first; Leave returns Home');
  assert.ok(adb(`shell pidof ${PKG}`).trim(), 'app still running');
  checkLogcat();
  step('no crashes or JavaScript errors in logcat');
}

// keep the process alive while waiting on the device (a pending promise alone would let Node exit silently)
const keepAlive = setInterval(() => {}, 1000);
const suite = mode === 'release' ? releaseSuite : debugSuite;
(async () => {
  await settle();
  try { await suite(); }
  catch (e) {
    if (!killedBySystem()) throw e;
    console.log(`  Android killed the app for system reasons (${e.message}); settling and running the ${mode} suite again`);
    try { fs.writeFileSync(`${OUT}/logcat-${mode}-attempt1.txt`, adb('logcat -d')); } catch {}
    await settle();
    await suite();
  }
})().then(
  () => { console.log(`\nAll ${mode} device checks passed.`); process.exit(0); },
  (e) => {
    console.error(e);
    try { console.error('focus:', resumedActivity()); } catch {}
    try { shot(`zz-failure-${mode}`); } catch {}
    try { fs.writeFileSync(`${OUT}/logcat-${mode}.txt`, adb('logcat -d')); } catch {}
    process.exit(1);
  },
);
