// End-to-end checks for Home and the session flow (DESIGN-v3 §11 WP2; DESIGN-v4 §3.2, §3.5).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, STATES, veteranSave, targetAudit } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

// 5.0: these checks play Timed (DESIGN-v5 §2.8); a new save would be Relaxed
const FRESH = { tutorialDone: true, settings: { sound: false, haptics: false, theme: 'jade' }, v3: { warm: true, coached: true, prefs: { clock: 'on', clockAsked: true, keys: 'qwerty' } } };

async function openAt(w, h, seed = FRESH, { reduce = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.addInitScript((s) => { if (!localStorage.getItem('tilebloom.v1')) localStorage.setItem('tilebloom.v1', JSON.stringify(s)); }, seed);
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  return page;
}
const close = (page) => page.context().close();
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const rect = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }, sel);
const inside = async (page, sel, w, h) => {
  const r = await rect(page, sel);
  assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.r <= w + 0.5 && r.b <= h + 0.5, `${sel} inside ${w}x${h}: ${JSON.stringify(r)}`);
};

async function passSum(page, level) {
  await page.evaluate((l) => { const T = window.__tilebloom; T.data.v3.trail = { stage: 2, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.startGame('sum', l); T.howto.close(true); T.shell.begin(); }, level);
  for (let g = 0; g < 1000; g++) { // 5.0: each question waits out its 350 ms guard
    if ((await page.evaluate(() => window.__tilebloom.shell.state.phase)) !== 'play') break;
    await page.evaluate(() => { const el = window.__tilebloom.shell.state.handle?.debug.answerEl(); if (el) el.click(); });
    await page.waitForTimeout(40);
  }
  await page.waitForSelector('#results:not(.hidden)');
}

test('fresh Today: the 60 px Play button (DESIGN-v6 §5) above the fold at 320x658; game rows show their level', async () => {
  const page = await openAt(320, 658);
  const r = await rect(page, '#btn-today');
  assert.ok(r.b <= 586, `#btn-today bottom ${r.b}`);
  assert.ok(r.h >= 59.5, `#btn-today height ${r.h}`);
  await page.click('#tab-games');
  assert.match(await page.textContent('.gcard[data-game="spin"]'), /Attention · Level 1$/);
  assert.equal(await page.evaluate(() => document.body.className), 'theme-cobalt');
  noErrors(page); await close(page);
});

test('the Play button fits in landscape', async () => {
  for (const [w, h] of [[640, 360], [844, 390]]) {
    const page = await openAt(w, h);
    await inside(page, '#btn-today', w, h);
    const r = await rect(page, '#btn-today');
    assert.ok(r.h >= 59.5, `Play ${r.h} px tall at ${w}x${h}`);
    noErrors(page); await close(page);
  }
});

test('intro, results and stage-complete primary buttons fit in landscape and small phones', async () => {
  for (const [w, h] of [[640, 360], [844, 390], [320, 568]]) {
    const page = await openAt(w, h);
    // 45: a level with news (5.2: news only for a game played before)
    await page.evaluate(() => { const T = window.__tilebloom; T.data.games.glow.plays = 3; T.startGame('glow', 45); T.howto.close(true); });
    await page.waitForSelector('#intro:not(.hidden)');
    if (w === 320) assert.match(await page.textContent('#intro'), /New:/);
    await inside(page, '#intro-start', w, h);
    await page.evaluate(() => window.__tilebloom.shell.back && window.__tilebloom.show('home'));
    if (w !== 320) {
      await passSum(page, 1);
      await inside(page, '#r-next', w, h);
      await page.evaluate(() => window.__tilebloom.shell.showWorkoutDone({ stage: 1, daily: true, streak: 2, milestone: 0, xp: 120, levelUp: 0, unlocked: [] }));
      await page.waitForSelector('#wdone:not(.hidden)');
      await inside(page, '#wd-continue', w, h);
      await inside(page, '#wd-home', w, h);
    }
    noErrors(page); await close(page);
  }
});

test('tablet: Math Rush answers and Spin board are centred in the stage', async () => {
  for (const [w, h] of [[768, 1024], [1024, 1366]]) {
    const page = await openAt(w, h);
    const centre = (sel) => page.evaluate((s) => {
      const st = document.querySelector('#p-stage').getBoundingClientRect();
      const rs = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
      const el = { top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)), left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)) };
      return { dy: Math.abs((el.top + el.bottom) / 2 - (st.top + st.bottom) / 2) / st.height, dx: Math.abs((el.left + el.right) / 2 - (st.left + st.right) / 2) / st.width };
    }, sel);
    await page.evaluate(() => { const T = window.__tilebloom; T.data.v3.trail = { stage: 2, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.startGame('sum', 12); T.howto.close(true); T.shell.begin(); });
    await page.waitForTimeout(600);
    const s = await centre('#p-stage .stim, #p-stage .pad');
    assert.ok(s.dy <= 0.12, `sum group off-centre ${JSON.stringify(s)}`);
    await page.evaluate(() => { const T = window.__tilebloom; T.shell.pause(); T.show('home'); T.startGame('spin', 12); T.howto.close(true); T.shell.begin(); });
    await page.waitForTimeout(600);
    const b = await centre('#p-stage .spin-wrap svg');
    assert.ok(b.dy <= 0.04 && b.dx <= 0.04, `spin board off-centre ${JSON.stringify(b)}`);
    noErrors(page); await close(page);
  }
});

test('results: Next clickable at once; one new thing in the list, then the rank row (6.0)', async () => {
  const page = await openAt(390, 844);
  await page.evaluate(() => { window.__tilebloom.data.xp = 95; });
  await passSum(page, 1);
  const hit = await page.evaluate(() => {
    const n = document.querySelector('#r-next').getBoundingClientRect();
    const top = document.elementsFromPoint(n.x + n.width / 2, n.y + n.height / 2)[0];
    return !!top.closest('#r-next');
  });
  assert.ok(hit, 'nothing covers #r-next');
  await page.waitForSelector('#r-banner:not([hidden])');
  // one new thing, in the order game, trophy: a first clear also earns a trophy, so that shows
  assert.match(await page.textContent('#r-banner'), /^\S.*, New trophy$/);
  assert.match(await page.textContent('#r-rank'), /^Rank 2, New rank, \d+ of \d+ points$/);
  // the row opens the trophy
  await page.click('#r-banner');
  assert.match(await page.textContent('body'), /First Bloom/);
  noErrors(page); await close(page);
});

test('fail state: outline stars, how far it got in words, and Try again', async () => {
  const page = await openAt(390, 844);
  await page.evaluate(() => { const T = window.__tilebloom; T.startGame('spin', 3); T.howto.close(true); T.shell.begin(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.setTimeLeft(0.1));
  await page.waitForSelector('#results:not(.hidden)');
  assert.equal(await page.isVisible('#r-progress'), true);
  assert.equal(await page.getAttribute('#r-stars', 'aria-label'), '0 of 3 stars');
  assert.equal(await page.locator('#r-stars .st').count(), 0, 'outlines only');
  assert.match(await page.textContent('#r-prog-words'), /^\d+ of \d+ numbers done$/);
  assert.equal((await page.textContent('#r-title')).trim(), 'Out of time');
  assert.match(await page.textContent('#r-next'), /Try again/);
  noErrors(page); await close(page);
});

test('reduced motion: results are final immediately', async () => {
  const page = await openAt(390, 844, { ...FRESH, settings: { ...FRESH.settings, reduceMotion: true } }, { reduce: true });
  await passSum(page, 1);
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => {
    const score = window.__tilebloom.shell.state.result?.score ?? window.__tilebloom.shell.state.score;
    const long = document.getAnimations().filter((a) => {
      const t = a.effect?.target; const d = a.effect?.getComputedTiming().duration;
      return t && t.closest && t.closest('#results') && typeof d === 'number' && d > 150;
    }).length;
    return { text: document.querySelector('#r-score').textContent, score, long };
  });
  assert.equal(r.long, 0, 'no long animations on #results');
  if (r.score != null) assert.ok(r.text.includes(String(r.score)), `score ${r.text} vs ${r.score}`);
  noErrors(page); await close(page);
});

test('stage complete: stars and Next stage; no points bonus, Share, flame, week strip or daily lines (5.2)', async () => {
  const page = await openAt(390, 844);
  await page.evaluate(() => window.__tilebloom.shell.showWorkoutDone({ stage: 1, daily: false, streak: 4, milestone: 0, xp: 15, levelUp: 0, unlocked: [] }));
  await page.waitForTimeout(1500);
  for (const gone of ['#wd-week', '#wd-streak', '#wd-daily', '#wd-goal', '#wd-tomorrow', '#wd-milestone', '#wd-rain']) assert.equal(await page.locator(gone).count(), 0, gone);
  for (const gone of ['#wd-xp', '#wd-share']) assert.equal(await page.locator(gone).count(), 0, gone);
  assert.doesNotMatch(await page.textContent('#wdone'), /points/);
  assert.deepEqual(await page.$$eval('#wdone .actions .btn', (b) => b.filter((x) => x.getClientRects().length).map((x) => x.textContent.trim())), ['Next stage', 'Home']);
  await page.evaluate(() => window.__tilebloom.shell.showWorkoutDone({ stage: 2, daily: false, streak: 4, milestone: 0, xp: 15, levelUp: 0, unlocked: [] }));
  await page.waitForTimeout(1500);
  assert.match(await page.textContent('#wd-title'), /^Stage 2 complete$/);
  assert.equal((await page.textContent('#wd-continue')).trim(), 'Next stage');
  noErrors(page); await close(page);
});

test('coach mode: clock frozen until first tap, bubble then hides', async () => {
  const page = await openAt(390, 844);
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.openIntro('spin', 1, { coach: true }); T.howto.close(true); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  assert.equal(await page.isVisible('#coach'), true);
  const t0 = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.timeLeft());
  await page.waitForTimeout(1000);
  const t1 = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.timeLeft());
  assert.ok(Math.abs(t1 - t0) < 0.05, `frozen ${t0} -> ${t1}`);
  const p = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; return d.pos(d.next()); });
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(600);
  const t2 = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug.timeLeft());
  assert.ok(t2 < t1, `clock running ${t1} -> ${t2}`);
  assert.equal(await page.isVisible('#coach'), false);
  noErrors(page); await close(page);
});

// Instant next (§3.5): from results in a stage, the next game starts at its Ready overlay with no
// intro when there is nothing new to show. 5.2: Play on Today goes straight to Ready too, and an
// unseen how-to opens by itself (no intro card).
test('instant next: Ready without #intro when nothing is new; the how-to alone when it is unseen', async () => {
  // 5.1: Glow Grid level 1 already has a 5×5 grid; here it was announced before (5.2: no decoys)
  const seed = { ...FRESH, v3: { ...FRESH.v3, help: { seen: { spin: true, glow: true }, auto: {}, repeat: {} }, feats: { glow: ['grid5'] } } };
  const page = await openAt(390, 844, seed);
  await page.evaluate(() => window.__tilebloom.startWorkout());
  await page.waitForSelector('#p-ready:not(.hidden)');
  assert.equal(await page.isVisible('#intro'), false);
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.gameId), 'spin');
  await page.evaluate(() => window.__tilebloom.shell.begin());
  for (let g = 0; g < 80 && (await page.evaluate(() => window.__tilebloom.shell.state.phase)) === 'play'; g++) {
    const p = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; const n = d.next(); return n == null ? null : d.pos(n); });
    if (!p) break;
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(25);
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.match(await page.textContent('#r-next'), /^Continue with Glow Grid$/);
  await page.click('#r-next');
  await page.waitForSelector('#p-ready:not(.hidden)', { timeout: 3000 });
  assert.equal(await page.isVisible('#intro'), false, 'no intro: straight to Ready');
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.gameId), 'glow');
  // Letter Lock's how-to is unseen: the sheet opens by itself, with no intro card
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play' || window.__tilebloom.shell.state.phase === 'ready');
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.begin(); T.data.v3.trail.slots[1].done = true; T.shell.pause(); document.querySelector('#pause-quit').click(); document.querySelector('#m-actions .btn:last-child').click(); T.startWorkout(); });
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.gameId), 'vine');
  assert.equal(await page.isVisible('#intro'), false);
  assert.equal((await page.textContent('#ht-title')).trim(), 'Letter Lock');
  noErrors(page); await close(page);
});

// 5.2 (DESIGN-v5.2 §2.10, WP8): Settings is one card of everyday rows; the rest is under More settings.
test('Settings at 360 wide: the everyday rows on one level under 1,300 px, sub-lines at most two lines; More settings holds the rest', async () => {
  const page = await openAt(360, 800);
  // the reminder rows show where notifications exist (native); stub that so the first level is complete
  await page.evaluate(() => { window.__tilebloom.native.notifPermission = async () => 'prompt'; window.__tilebloom.show('settings'); });
  await page.waitForSelector('#set-remind:not([hidden])');
  const labels = (scr) => page.$$eval(`#${scr} .setting .s-label`, (els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
  assert.deepEqual(await labels('settings'), ['Appearance', 'Colour', 'Text size', 'Sound', 'Vibration', 'High contrast', 'Play without a clock', 'Patterns on colours', 'Daily reminder', 'More settings']);
  assert.equal(await page.isVisible('#set-remind-time'), false, 'the time shows only while the reminder is on');
  const h = await page.evaluate(() => document.querySelector('#settings > .list').scrollHeight + document.querySelector('#settings .topbar').getBoundingClientRect().height);
  assert.ok(h <= 1300, `first level ${h} px tall`);
  const tall = async (scr) => page.$$eval(`#${scr} .s-sub`, (els) => els.filter((e) => e.getClientRects().length).map((e) => [e.textContent, Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))]).filter(([, n]) => n > 2));
  assert.deepEqual(await tall('settings'), []);
  // the sub-line sits under the label and the switch, the full width of the row
  const row = await page.evaluate(() => { const l = document.querySelector('#set-notimer'); const sub = l.querySelector('.s-sub').getBoundingClientRect(), sw = l.querySelector('input').getBoundingClientRect(), lab = l.querySelector('.s-label').getBoundingClientRect(); return { subTop: sub.top, swBottom: sw.bottom, labTop: lab.top, swTop: sw.top, subW: sub.width, rowW: l.getBoundingClientRect().width }; });
  assert.ok(row.subTop >= row.swBottom - 1 && Math.abs(row.labTop - row.swTop) < 24, JSON.stringify(row));
  // the row's width less its 16 px sides and the 40 px icon column (the page gutter is 20 px since 6.0)
  assert.ok(row.subW >= row.rowW - 73, `sub-line ${row.subW} px wide in a ${row.rowW} px row`);
  await page.click('#btn-settings-more');
  await page.waitForSelector('#settings-more:not(.hidden)');
  assert.equal((await page.textContent('#settings-more .g-title')).trim(), 'More settings');
  assert.deepEqual((await labels('settings-more')).slice(0, 6), ['Adjust to me', 'Reduce motion', 'Word keyboard', 'Back up', 'Restore', 'Share Brain Games']);
  for (const id of ['#btn-reset', '#btn-rate', '#btn-whatsnew', '#btn-tour', '#privacy-link', '#licenses-link', '#app-version']) assert.equal(await page.locator(`#settings-more ${id}`).count(), 1, id);
  assert.deepEqual(await tall('settings-more'), []);
  // Back returns to Settings, then to Me
  await page.click('#settings-more-back');
  await page.waitForSelector('#settings:not(.hidden)');
  noErrors(page); await close(page);
});

test('every Settings switch keeps its id and survives a reload', async () => {
  const page = await openAt(360, 800);
  await page.evaluate(() => window.__tilebloom.show('settings'));
  const flips = [['settings', 'input[data-set="haptics"]'], ['settings', 'input[data-set="highContrast"]'], ['settings', 'input[data-pref="notimer"]'],
    ['settings-more', 'input[data-set="adaptive"]'], ['settings-more', 'input[data-set="reduceMotion"]']];
  const before = {};
  for (const [scr, sel] of flips) {
    await page.evaluate((s) => window.__tilebloom.show(s), scr);
    before[sel] = await page.isChecked(sel);
    await page.click(`label:has(${sel})`);
    assert.equal(await page.isChecked(sel), !before[sel], `${sel} flips`);
  }
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  for (const [scr, sel] of flips) {
    await page.evaluate((s) => window.__tilebloom.show(s), scr);
    assert.equal(await page.isChecked(sel), !before[sel], `${sel} after a reload`);
  }
  noErrors(page); await close(page);
});

// 5.2 (DESIGN-v5.2 §3, WP9: B5, B6, B13): targets 12 px apart on Today, pause, the reset and backup
// sheets and Trophies (rows of one card excepted); Close fits its button; theme names never break
// inside a word at 360 wide.
test('B13: no two targets closer than 12 px on Today, pause, reset, backup and Trophies at 360 wide', async () => {
  const bad = [];
  for (const name of ['home-five', 'pause', 'modal-reset', 'backup-sheet', 'trophies']) {
    const page = await openAt(360, 800, veteranSave());
    await page.evaluate(() => { const m = document.getElementById('modal'); if (/What’s new/.test(document.getElementById('m-title').textContent)) m.classList.add('hidden'); });
    await STATES[name].run(page);
    await page.waitForTimeout(350);
    const t = await page.evaluate(targetAudit, {});
    for (const c of t.close) bad.push(`${name}: ${c}`);
    if (name === 'backup-sheet') {
      const b = await page.evaluate(() => { const c = document.querySelector('#backup-panel .bk-close'); const r = c.getBoundingClientRect(); return { w: r.width, sw: c.scrollWidth, cw: c.clientWidth, ic: [...c.children].every((k) => { const q = k.getBoundingClientRect(); return q.left >= r.left - 0.5 && q.right <= r.right + 0.5; }) }; });
      if (!(b.ic && b.sw <= b.cw + 1)) bad.push(`backup Close spills: ${JSON.stringify(b)}`);
      // Download .txt only where there is no share sheet (the web without navigator.share)
      const share = await page.evaluate(() => !!navigator.share);
      assert.deepEqual(await page.$$eval('#backup-panel .bk-row .btn', (els) => els.map((e) => e.textContent.trim())), share ? ['Copy', 'Share or save'] : ['Copy', 'Share or save', 'Download .txt']);
    }
    await close(page);
  }
  assert.deepEqual(bad, []);
});

test('6.0: colour names and segment labels fit their buttons at 320, 360 and 412 wide in every text size', async () => {
  const bad = [];
  for (const w of [320, 360, 412]) for (const textSize of ['m', 'l', 'xl']) {
    const page = await openAt(w, 800, { ...veteranSave(), settings: { ...(veteranSave().settings || {}), textSize } });
    await page.evaluate(() => window.__tilebloom.show('settings'));
    await page.waitForTimeout(150);
    bad.push(...await page.$$eval('#settings .swatch, #settings .seg > button', (els, at) => els.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => `${at}: ${e.textContent.trim()} ${e.scrollWidth} in ${e.clientWidth}`), `${w} ${textSize}`));
    await close(page);
  }
  assert.deepEqual(bad, []);
});

test('B6: theme names break only at spaces at 360 wide', async () => {
  const page = await openAt(360, 800, veteranSave());
  await page.evaluate(() => window.__tilebloom.show('settings'));
  await page.waitForTimeout(300);
  const broken = await page.$$eval('#theme-swatches .sw-name', (els) => els.flatMap((el) => {
    const out = [], text = el.textContent, node = el.firstChild;
    let i = 0;
    for (const w of text.split(' ')) {
      const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + w.length);
      const lines = new Set([...r.getClientRects()].map((q) => Math.round(q.top)));
      if (lines.size > 1) out.push(`${text}: "${w}" on ${lines.size} lines`);
      i += w.length + 1;
    }
    return out;
  }));
  assert.deepEqual(broken, []);
  noErrors(page); await close(page);
});
