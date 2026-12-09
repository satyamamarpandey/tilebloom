// On-device tests for the Android app, run against an emulator in CI.
//
//   node tests/device/android.mjs debug   <apk>   drives the game inside the app's WebView over
//                                                   Chrome DevTools (debug builds only)
//   node tests/device/android.mjs release <apk>   black-box smoke test of the signed, minified
//                                                   release build via the accessibility tree
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import pw from 'playwright';
import { playToWin, modalTitle } from '../e2e/harness.mjs';

const [mode, apk] = process.argv.slice(2);
const PKG = 'com.tilebloom.mahjong';
const OUT = process.env.DEVICE_OUT || 'device-results';
fs.mkdirSync(OUT, { recursive: true });
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => fs.writeFileSync(`${OUT}/${name}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 64 << 20 }));
const step = (msg) => console.log(`✔ ${msg}`);

async function launchApp() {
  adb(`shell am start -W -n ${PKG}/.MainActivity`);
  for (let i = 0; i < 60; i++) {
    if (adb(`shell pidof ${PKG}`).trim()) return;
    await sleep(500);
  }
  throw new Error('app process did not start');
}
const stopApp = () => adb(`shell am force-stop ${PKG}`);

function checkLogcat() {
  const log = adb('logcat -d');
  fs.writeFileSync(`${OUT}/logcat-${mode}.txt`, log);
  const fatal = log.split('\n').filter((l) => /FATAL EXCEPTION|AndroidRuntime: .*Exception|Capacitor\/Console.*(Uncaught|TypeError|ReferenceError|SyntaxError)/.test(l));
  assert.deepEqual(fatal, [], 'no crashes or JavaScript errors in logcat');
}

// Accessibility tree (what TalkBack sees), including the WebView's content.
function ui() {
  adb('shell uiautomator dump /sdcard/ui.xml');
  const xml = adb('shell cat /sdcard/ui.xml');
  return [...xml.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)]
    .map(([, text, desc, x1, y1, x2, y2]) => ({ label: (text || desc).trim(), x: (+x1 + +x2) >> 1, y: (+y1 + +y2) >> 1 }))
    .filter((n) => n.label);
}
async function waitFor(re, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const hit = ui().find((n) => re.test(n.label));
    if (hit) return hit;
    await sleep(1000);
  }
  throw new Error(`nothing on screen matches ${re}. Screen had: ${ui().map((n) => n.label).join(' | ')}`);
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
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9333');
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith('https://localhost'));
    if (!page) await sleep(500);
  }
  assert.ok(page, 'game page found in WebView');
  page.useMouse = true;
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.waitForSelector('#home:not(.hidden)', { timeout: 30000 });
  return { browser, page };
}

async function debugSuite() {
  adb(`install -r -g ${apk}`);
  adb(`shell pm clear ${PKG}`);
  adb('logcat -c');
  await launchApp();
  let { browser, page } = await attachWebView();
  step('app starts and the game loads in the WebView');
  const native = await page.evaluate(() => ({ native: window.Capacitor?.isNativePlatform?.(), platform: window.Capacitor?.getPlatform?.() }));
  assert.deepEqual(native, { native: true, platform: 'android' });
  step('running as a native Android app');
  const ua = await page.evaluate(() => navigator.userAgent);
  console.log('  WebView:', ua.match(/Chrome\/[\d.]+/)?.[0]);
  shot('01-home');

  await page.click('#btn-play');
  await page.waitForSelector('.tile');
  assert.equal(await modalTitle(page), 'How to play');
  await page.click('#m-actions .btn');
  shot('02-level1');
  await playToWin(page);
  shot('03-win');
  step(`level 1 won by tapping: "${await modalTitle(page)}"`);
  await page.click('#m-actions .btn.primary');
  await page.waitForSelector('.tile');
  const [a, b] = await page.evaluate(() => window.__tilebloom.G.game.hint());
  for (const i of [a, b]) await page.locator(`.tile[data-i="${i}"]`).click();
  const left = await page.textContent('#g-left');
  step('level 2 started and a pair matched');

  const haptic = await page.evaluate(async () => {
    try { await window.Capacitor.registerPlugin('Haptics').impact({ style: 'LIGHT' }); return 'ok'; } catch (e) { return String(e); }
  });
  assert.equal(haptic, 'ok', 'Haptics plugin works');
  step('vibration plugin responds');

  // hardware back button: game → home
  adb('shell input keyevent 4');
  await page.waitForSelector('#home:not(.hidden)');
  assert.match(await page.textContent('#btn-continue'), /Level 2/);
  step('Android back button returns home, game saved');

  // kill and relaunch: progress must survive
  await browser.close();
  stopApp();
  await launchApp();
  ({ browser, page } = await attachWebView());
  assert.match(await page.textContent('#home-level'), /Level 2/);
  await page.click('#btn-continue');
  assert.equal(await page.textContent('#g-left'), left);
  shot('04-resumed');
  step('progress survives an app restart');

  await page.click('#g-back');
  await page.click('#btn-hunt');
  await page.waitForSelector('.hex');
  shot('05-hunt');
  step('number hunt opens');
  assert.deepEqual(page.errors, [], 'no JavaScript errors');
  await browser.close();

  // back on the home screen closes the app
  adb('shell input keyevent 4');
  await sleep(500);
  adb('shell input keyevent 4');
  await sleep(1500);
  assert.ok(!/mResumedActivity.*tilebloom/.test(adb('shell dumpsys activity activities')), 'app closed by back on home');
  step('back on the home screen leaves the app');
  checkLogcat();
  step('no crashes in logcat');
}

async function releaseSuite() {
  const sig = execSync(`"${process.env.ANDROID_HOME}/build-tools/$(ls ${process.env.ANDROID_HOME}/build-tools | sort -V | tail -1)/apksigner" verify --print-certs ${apk}`, { encoding: 'utf8', shell: '/bin/bash' });
  assert.ok(!/Android Debug/.test(sig), 'release APK is not signed with the debug key');
  console.log('  ' + sig.split('\n').find((l) => /certificate DN/.test(l)));
  step('release APK signature verifies');
  adb(`install -r -g ${apk}`);
  adb(`shell pm clear ${PKG}`);
  adb('logcat -c');
  await launchApp();
  const play = await waitFor(/Play Level 1/, 40000);
  shot('11-release-home');
  step('release build shows the home screen');
  adb(`shell input tap ${play.x} ${play.y}`);
  const go = await waitFor(/Let’s go|Let's go/);
  adb(`shell input tap ${go.x} ${go.y}`);
  await waitFor(/Shuffle/);
  await waitFor(/Hint/);
  shot('12-release-game');
  step('release build starts level 1');
  // tap some tiles (exercises the Haptics plugin through minified code)
  const tiles = ui().filter((n) => /of (Circles|Bamboo|Characters)|Wind|Dragon|Flower|Season/.test(n.label)).slice(0, 6);
  for (const t of tiles) { adb(`shell input tap ${t.x} ${t.y}`); await sleep(250); }
  adb('shell input keyevent 4');
  await waitFor(/Continue Level 1/);
  shot('13-release-back');
  step('back button returns home with the game saved');
  assert.ok(adb(`shell pidof ${PKG}`).trim(), 'app still running');
  checkLogcat();
  step('no crashes or JavaScript errors in logcat');
}

(mode === 'release' ? releaseSuite() : debugSuite()).then(
  () => { console.log(`\nAll ${mode} device checks passed.`); process.exit(0); },
  (e) => { console.error(e); try { shot(`zz-failure-${mode}`); checkLogcat(); } catch {} process.exit(1); },
);
