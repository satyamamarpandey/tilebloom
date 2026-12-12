// End-to-end tests for the v2 focus games, hub, Mind Trail, streak and stats (DESIGN-v2 §7.5, v3.2).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, DEVICES } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
const dbg = (page, expr, arg) => page.evaluate(([e, a]) => {
  const d = window.__tilebloom.shell.state.handle && window.__tilebloom.shell.state.handle.debug;
  return d ? new Function('d', 'a', `return (${e})`)(d, a) : null;
}, [expr, arg]);

async function begin(page, id, level, { unlockAll = true } = {}) {
  await page.evaluate(([id, level, u]) => {
    const T = window.__tilebloom;
    if (u) T.data.xp = Math.max(T.data.xp, 2000);
    T.startGame(id, level);
    T.shell.begin();
  }, [id, level, unlockAll]);
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
}
async function waitResults(page) {
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
}
async function tapAt(page, x, y) {
  if (page.useMouse) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y);
}

async function playSpin(page) {
  for (let guard = 0; guard < 60 && (await phase(page)) === 'play'; guard++) {
    const n = await dbg(page, 'd.next()');
    if (n == null) break;
    const p = await dbg(page, 'd.pos(a)', n);
    await tapAt(page, p.x, p.y);
    await page.waitForTimeout(30);
  }
  await waitResults(page);
}
async function playTrials(page) {
  for (let guard = 0; guard < 200 && (await phase(page)) === 'play'; guard++) {
    const sel = await page.evaluate(() => {
      const el = window.__tilebloom.shell.state.handle?.debug.answerEl();
      if (!el) return null;
      el.setAttribute('data-e2e-answer', '1');
      return '[data-e2e-answer]';
    });
    if (sel) {
      const box = await page.locator(sel).boundingBox();
      await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
      await page.evaluate(() => document.querySelectorAll('[data-e2e-answer]').forEach((e) => e.removeAttribute('data-e2e-answer')));
    }
    await page.waitForTimeout(sel ? 60 : 120);
  }
  await waitResults(page);
}
async function playGlow(page) {
  for (let guard = 0; guard < 200 && (await phase(page)) === 'play'; guard++) {
    if ((await dbg(page, 'd.phase()')) === 'recall') {
      const cells = await dbg(page, 'd.pattern()');
      for (const i of cells) {
        const box = await page.locator(`.cell[data-i="${i}"]`).boundingBox();
        await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(40);
      }
    }
    await page.waitForTimeout(100);
  }
  await waitResults(page);
}
async function playVine(page) {
  const answer = await dbg(page, 'd.answer()');
  for (let i = 0; i < answer.length; i++) {
    if ((await page.evaluate((i) => window.__tilebloom.shell.state.handle.debug.slotEl(i).textContent.trim(), i))) continue;
    const box = await page.locator(`#p-stage .vine-key[data-k="${answer[i]}"]`).boundingBox();
    await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(40);
  }
  const box = await page.locator('#p-stage .vine-check').boundingBox();
  await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
  await waitResults(page);
}
async function playStones(page) {
  for (let guard = 0; guard < 400 && (await phase(page)) === 'play'; guard++) {
    if ((await dbg(page, 'd.phase()')) === 'recall') {
      for (const i of await dbg(page, 'd.want()')) {
        const box = await page.locator(`#p-stage .stone[data-i="${i}"]`).boundingBox();
        await tapAt(page, box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(40);
      }
    }
    await page.waitForTimeout(100);
  }
  await waitResults(page);
}
const PLAY = { spin: playSpin, glow: playGlow, sum: playTrials, ink: playTrials, odd: playTrials, nextup: playTrials,
  vine: playVine, drift: playTrials, stones: playStones, twin: playTrials };

test('hub renders; Mahjong play button is in the first viewport on a small phone', async () => {
  const page = await open(browser, srv.url, 'Galaxy S9+ (small)');
  for (const id of ['#workout-card', '#mahjong-card', '#more-card']) assert.ok(await page.isVisible(id), id);
  for (const id of ['#hub-focus', '#game-grid', '#card-spin', '#hub-level', '#quests']) assert.equal(await page.isVisible(id), false, id);
  const box = await page.locator('#btn-play').boundingBox();
  assert.ok(box.y + box.height <= 658, `btn-play bottom ${box.y + box.height}`);
  assert.match(await page.textContent('#btn-play'), /Level 1/);
  // locked games are listed in Journey (the map button on the Mind Trail card goes there)
  await page.click('#btn-trail-games');
  await page.waitForSelector('#journey:not(.hidden)');
  assert.match(await page.textContent('#jc-nextup'), /Finish Mind Trail stage 12 to unlock/);
  noErrors(page);
  await page.context().close();
});

test('Spin Hunt: start from the Journey map, a slip costs 2 s, pass unlocks level 2', async () => {
  const page = await open(browser, srv.url);
  await page.click('#tab-journey');
  await page.click('#jc-spin .jc-open');
  await page.waitForSelector('#gmap:not(.hidden)');
  await page.click('#gmap-list [data-glevel="1"]');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-level'), /Level 1/);
  await page.click('#intro-start');
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play', null, { timeout: 5000 });
  // deliberate wrong tap: the token holding number N while we need 1
  const before = await dbg(page, 'd.timeLeft()');
  const N = await page.evaluate(() => window.__tilebloom.shell.state.spec.N);
  const p = await dbg(page, 'd.pos(a)', N);
  await tapAt(page, p.x, p.y);
  const afterT = await dbg(page, 'd.timeLeft()');
  assert.ok(before - afterT >= 1.9 && before - afterT < 2.6, `slip cost ${before - afterT}`);
  await playSpin(page);
  assert.ok(await page.locator('#r-stars span:not(.off)').count() >= 1);
  assert.equal((await page.textContent('#r-next')).trim(), 'Next level');
  const d = await page.evaluate(() => window.__tilebloom.data);
  assert.equal(d.games.spin.level, 2);
  assert.ok(d.xp > 0);
  await page.click('#r-next');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-level'), /Level 2/);
  noErrors(page);
  await page.context().close();
});

test('Spin Hunt: taps on rotating targets register at a high level', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'spin', 60);
  for (let k = 1; k <= 4; k++) {
    const p = await dbg(page, 'd.pos(a)', k);
    await tapAt(page, p.x, p.y);
    await page.waitForTimeout(150);
    assert.equal(await dbg(page, 'd.found()'), k, `found ${k}`);
  }
  noErrors(page);
  await page.context().close();
});

test('Spin Hunt: running out of time fails and offers a retry', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'spin', 3);
  await dbg(page, 'd.setTimeLeft(0.2)');
  await waitResults(page);
  assert.match(await page.textContent('#r-title'), /Time/);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.games.spin.level), 1);
  noErrors(page);
  await page.context().close();
});

test('Spin Hunt: reduced motion keeps the rings turning (it only drops flips, pops and shakes)', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => { window.__tilebloom.data.settings.reduceMotion = true; });
  await begin(page, 'spin', 5);
  await page.waitForFunction(() => window.__tilebloom.shell.clockNow() > 700);
  // sampled every 250 ms over 1.5 s, the rings move every time (no rest window)
  let prev = await dbg(page, 'd.angles()');
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(250);
    const cur = await dbg(page, 'd.angles()');
    assert.ok(Math.abs(cur[1] - prev[1]) > 1, `ring 1 turned between samples (${prev[1]} -> ${cur[1]})`);
    prev = cur;
  }
  noErrors(page);
  await page.context().close();
});

for (const id of ['sum', 'ink', 'nextup', 'odd']) {
  test(`${id}: a full level passes and unlocks the next`, async () => {
    const page = await open(browser, srv.url);
    await begin(page, id, 1);
    await playTrials(page);
    assert.match(await page.textContent('#r-title'), /complete/);
    assert.equal(await page.evaluate((id) => window.__tilebloom.data.games[id].level, id), 2);
    noErrors(page);
    await page.context().close();
  });
}

test('trial games: three wrong answers end the level', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'sum', 2);
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug.phase() === 'answer');
    const ans = await dbg(page, 'd.trial().answer');
    await page.click(`.ans:not([data-v="${ans}"])`);
  }
  await waitResults(page);
  assert.match(await page.textContent('#r-title'), /Out of lives/);
  assert.equal((await page.textContent('#r-next')).trim(), 'Try again');
  noErrors(page);
  await page.context().close();
});

test('Glow Grid: recalling every pattern gives 3 stars', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'glow', 1);
  await playGlow(page);
  assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
  noErrors(page);
  await page.context().close();
});

// Mind Trail (DESIGN-v3.2 §3): a stage is three games; "Next stage" goes straight on; the first
// stage of a day extends the streak, later ones do not.
async function playStage(page, stage) {
  for (let s = 0; s < 3; s++) {
    await page.waitForSelector('#intro:not(.hidden)');
    assert.match(await page.textContent('#intro-wk'), new RegExp(`Stage ${stage} · Game ${s + 1} of 3`));
    const id = await page.evaluate(() => window.__tilebloom.shell.state.gameId);
    await page.evaluate(() => window.__tilebloom.shell.begin());
    await PLAY[id](page);
    assert.match(await page.textContent('#r-next'), s < 2 ? /^Next: / : /^Finish stage$/);
    await page.click('#r-next');
  }
  await page.waitForSelector('#wdone:not(.hidden)');
}
test('Mind Trail: Start Stage 1, three games, Next stage, the streak counts once a day', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => window.__tilebloom.progress.setToday(() => '2026-03-02'));
  await page.evaluate(() => window.__tilebloom.show('home'));
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 1');
  await page.click('#btn-workout');
  await playStage(page, 1);
  await page.waitForTimeout(500);
  assert.match(await page.textContent('#wd-title'), /Stage 1 complete/);
  assert.equal(await page.textContent('#wd-streak'), '1');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 1);
  // Next stage: straight into stage 2, no waiting
  await page.click('#wd-continue');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-wk'), /Stage 2 · Game 1 of 3/);
  await playStage(page, 2);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 1, 'same day: streak unchanged');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.trail.stage), 2);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.counters.workouts), 1);
  await page.click('#wd-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isVisible('#btn-workout'));
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Start Stage 3');
  assert.match(await page.textContent('#wk-line'), /Daily goal done/);
  // next day: the first stage makes the streak 2
  await page.evaluate(() => { window.__tilebloom.progress.setToday(() => '2026-03-03'); window.__tilebloom.show('home'); });
  assert.equal(await page.textContent('#hub-streak-n'), '1');
  assert.match(await page.textContent('#wk-line'), /keep your 1-day streak/);
  await page.click('#btn-workout');
  await playStage(page, 3);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 2);
  noErrors(page);
  await page.context().close();
});

test('games unlock by finished Mind Trail stages (3.3), not by player level', async () => {
  const page = await open(browser, srv.url);
  await page.click('#tab-journey');
  for (const id of ['spin', 'glow', 'vine']) assert.doesNotMatch(await page.getAttribute(`#jc-${id}`, 'class'), /\blocked\b/, id);
  assert.match(await page.getAttribute('#jc-ink', 'class'), /\blocked\b/);
  await page.evaluate(() => { window.__tilebloom.data.xp = 5000; window.__tilebloom.show('journey'); });
  assert.match(await page.getAttribute('#jc-ink', 'class'), /\blocked\b/, 'XP alone does not unlock a game');
  await page.evaluate(() => { const T = window.__tilebloom; T.data.v3.trail = { stage: 3, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.show('journey'); });
  assert.doesNotMatch(await page.getAttribute('#jc-ink', 'class'), /\blocked\b/, 'two stages finished: Ink Clash');
  assert.match(await page.getAttribute('#jc-drift', 'class'), /\blocked\b/);
  await page.click('#btn-stats');
  assert.match(await page.textContent('#hub-next'), /theme/);
  noErrors(page);
  await page.context().close();
});

test('per-game level map shows stars, the current level and a locked stage', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'sum', 1);
  await playTrials(page);
  await page.click('#r-next');
  await page.click('#intro-levels');
  await page.waitForSelector('#gmap:not(.hidden)');
  assert.match(await page.textContent('.lvl[data-glevel="1"]'), /★/);
  assert.ok(await page.locator('.lvl.current[data-glevel="2"]').count());
  assert.ok(await page.locator('[data-gstage="1"]').count(), 'next stage shown (locked)');
  await page.click('.lvl[data-glevel="1"]');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-level'), /Level 1/);
  noErrors(page);
  await page.context().close();
});

test('back pauses play and freezes the clock; back again resumes', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'sum', 1);
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  assert.ok(await page.isVisible('#pause'));
  const t1 = await page.evaluate(() => window.__tilebloom.shell.clockNow());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.clockNow()), t1);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#pause'), false);
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => window.__tilebloom.shell.clockNow()) > t1);
  await page.keyboard.press('Escape');
  await page.click('#pause-quit');
  assert.ok(await page.isVisible('#home'));
  noErrors(page);
  await page.context().close();
});

test('stats shows skills, the streak calendar and the old stats', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-stats');
  assert.equal(await page.locator('.skill-row').count(), 6); // 3.3: Words
  assert.equal(await page.locator('#streak-cal .day').count(), 35);
  assert.ok(await page.isVisible('#stats-list'));
  assert.ok(await page.isVisible('#quests'), 'quests moved to Progress (3.2)');
  assert.match(await page.textContent('#stats'), /Daily streak/);
  noErrors(page);
  await page.context().close();
});

test('a v1 save migrates: level kept, schema 2, XP credited', async () => {
  const ctx = await browser.newContext(DEVICES['Pixel 7']);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tilebloom.v1', JSON.stringify({ tutorialDone: true, level: 12, stars: { 1: 3, 2: 2, 5: 1 }, hunt: { level: 2, best: {} } }));
    }
  });
  await page.goto(srv.url);
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.textContent('#home-level'), 'Level 12');
  const d = await page.evaluate(() => window.__tilebloom.data);
  assert.equal(d.schema, 2);
  assert.ok(d.xp >= 25 * 11);
  assert.ok(d.games.mahjong.top.length === 3);
  noErrors(page);
  await ctx.close();
});

for (const device of Object.keys(DEVICES)) {
  test(`focus games fit on ${device}`, async () => {
    const page = await open(browser, srv.url, device);
    const vp = page.viewportSize();
    for (const id of ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup', 'vine', 'drift', 'stones', 'twin']) {
      await begin(page, id, id === 'odd' ? 60 : 30);
      // let the screen-enter slide finish before measuring (slow CI machines lag behind timers)
      await page.evaluate(() => Promise.all(document.querySelector('#play').getAnimations().map((x) => x.finished)));
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const st = document.querySelector('#p-stage').getBoundingClientRect();
        const targets = [...document.querySelectorAll('#p-stage .ans, #p-stage .cell, #p-stage .glyph:not(g), #p-stage .vine-key, #p-stage .vine-slot, #p-stage .vine-btn, #p-stage .drift-tile, #p-stage .drift-slot, #p-stage .drift-shuffle, #p-stage .stone, #p-stage .tw-opt')].map((e) => e.getBoundingClientRect());
        const se = document.scrollingElement;
        return { st: { l: st.left, t: st.top, r: st.right, b: st.bottom }, min: Math.min(...targets.map((t) => Math.min(t.width, t.height))), max: Math.max(...targets.map((t) => t.bottom)), n: targets.length, scroll: se.scrollHeight > se.clientHeight + 1 };
      });
      assert.ok(r.st.b <= vp.height + 1 && r.st.r <= vp.width + 1 && r.st.l >= -1, `${id} stage inside viewport on ${device}: ${JSON.stringify(r.st)} vs ${vp.width}x${vp.height}`);
      assert.ok(!r.scroll, `${id} no page scroll on ${device}`);
      if (r.n) {
        assert.ok(r.min >= 40, `${id} targets ${r.min.toFixed(1)}px on ${device}`);
        assert.ok(r.max <= vp.height + 1, `${id} targets visible on ${device}`);
      }
      if (id === 'spin') { const u = await dbg(page, 'd.unitPx()'); assert.ok(u * 27 >= 40, `spin spacing ${(u * 27).toFixed(1)}px on ${device}`); }
      await page.evaluate(() => { window.__tilebloom.shell.pause(); });
      await page.click('#pause-quit');
    }
    noErrors(page);
    await page.context().close();
  });
}

// 3.3: the Word Vine tray and buttons fit without scrolling on the smallest phone, at every word length
test('Word Vine fits at 320×568 for levels 1, 26, 54 and 200', async () => {
  const { openAt, FRESH } = await import('./harness.mjs');
  const page = await openAt(browser, srv.url, [320, 568], FRESH);
  for (const level of [1, 26, 54, 200]) {
    await begin(page, 'vine', level);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const els = [...document.querySelectorAll('#p-stage .vine-key, #p-stage .vine-slot, #p-stage .vine-btn')].map((e) => e.getBoundingClientRect());
      const se = document.scrollingElement;
      return { n: els.length, min: Math.min(...els.map((b) => Math.min(b.width, b.height))), bottom: Math.max(...els.map((b) => b.bottom)), right: Math.max(...els.map((b) => b.right)), left: Math.min(...els.map((b) => b.left)), scroll: se.scrollHeight > se.clientHeight + 1 || se.scrollWidth > se.clientWidth + 1 };
    });
    assert.ok(r.n > 8, `level ${level}: keys drawn`);
    assert.ok(!r.scroll, `level ${level}: no scrolling`);
    assert.ok(r.bottom <= 568 && r.right <= 320 && r.left >= 0, `level ${level}: inside the screen ${JSON.stringify(r)}`);
    assert.ok(r.min >= 40, `level ${level}: targets ${r.min.toFixed(1)} px`);
    await page.evaluate(() => { window.__tilebloom.shell.pause(); });
    await page.click('#pause-quit');
  }
  noErrors(page);
  await page.context().close();
});
