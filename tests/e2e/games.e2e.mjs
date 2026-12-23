// End-to-end tests for the brain games, Home, stages, streak and the Me screen (DESIGN-v4 §8.3).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, openAt, DEVICES, FRESH, playLock, unlockAll, levelsFromResults, veteranSave, tapEl, passSpin } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');
const phase = (page) => page.evaluate(() => window.__tilebloom.shell.state.phase);
const dbg = (page, expr, arg) => page.evaluate(([e, a]) => {
  const d = window.__tilebloom.shell.state.handle && window.__tilebloom.shell.state.handle.debug;
  return d ? new Function('d', 'a', `return (${e})`)(d, a) : null;
}, [expr, arg]);

async function begin(page, id, level, { all = true } = {}) {
  if (all) await unlockAll(page);
  await page.evaluate(([id, level]) => {
    const T = window.__tilebloom;
    T.startGame(id, level);
    T.howto.close(true);
    T.shell.begin();
  }, [id, level]);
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
// time-based: loops until the level ends (a slow runner gets as long as it needs)
async function playGlow(page, { ms = 120000 } = {}) {
  const end = Date.now() + ms;
  while (Date.now() < end && (await phase(page)) === 'play') {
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
const playVine = playLock;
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
// Mini Sudoku through its debug hooks (squares and keys clicked in the page)
async function playSudoku(page) {
  for (let guard = 0; guard < 6 && (await phase(page)) === 'play'; guard++) {
    await page.evaluate(() => {
      const d = window.__tilebloom.shell.state.handle.debug, g = Math.sqrt(d.grid().length);
      for (const i of d.empties()) { d.cellEl(Math.floor(i / g), i % g).click(); d.padEl(d.solution(i)).click(); }
    });
    await page.waitForTimeout(700);
  }
  await waitResults(page);
}
// One Path through its debug hooks: tap the stored path's corners (a straight run between each)
async function playPath(page) {
  for (let guard = 0; guard < 4 && (await phase(page)) === 'play'; guard++) {
    await page.evaluate(() => {
      const d = window.__tilebloom.shell.state.handle.debug, s = d.solution();
      for (const i of s.slice(1)) d.cellEl(i).click();
    });
    await page.waitForTimeout(800);
  }
  await waitResults(page);
}
// Number Chain: wait through each show, then tap the answer (OK after the total is typed)
async function playChain(page) {
  for (let guard = 0; guard < 2000 && (await phase(page)) === 'play'; guard++) {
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
    await page.waitForTimeout(sel ? 80 : 150);
  }
  await waitResults(page);
}
// Number Forge through its debug hooks: tile, sign, tile for each stored join
async function playForge(page) {
  for (let guard = 0; guard < 6 && (await phase(page)) === 'play'; guard++) {
    await page.evaluate(() => {
      const d = window.__tilebloom.shell.state.handle.debug;
      for (const [i, op, j] of d.solution()) { const a = d.tileEl(i), b = d.tileEl(j); a.click(); d.opEl(op).click(); b.click(); }
    });
    await page.waitForTimeout(900);
  }
  await waitResults(page);
}
const PLAY = { spin: playSpin, glow: playGlow, sum: playTrials, ink: playTrials, odd: playTrials, nextup: playTrials,
  vine: playVine, drift: playTrials, stones: playStones, twin: playTrials, sudoku: playSudoku, path: playPath, piece: playTrials, chain: playChain, forge: playForge };

for (const [w, h] of [[320, 568], [360, 800]]) {
  test(`Today at ${w}×${h}: one Play button in the first viewport; Games lists every game in one column`, async () => {
    const page = await openAt(browser, srv.url, [w, h], FRESH);
    const tab = await page.locator('#tabbar').boundingBox();
    const b = await page.locator('#btn-today').boundingBox();
    assert.ok(b.y + b.height <= tab.y, `Play bottom ${b.y + b.height}`);
    assert.ok(b.height >= 59.5, `Play height ${b.height}`);
    assert.equal((await page.textContent('#bt-label')).trim(), 'Play');
    for (const id of ['#tab-home', '#tab-games', '#btn-stats']) assert.ok(await page.isVisible(id), id);
    assert.equal(await page.isVisible('#hub-streak'), false, '5.2: no "0 days" chip');
    assert.equal(await page.locator('#tabbar .tab').count(), 3);
    await page.click('#tab-games');
    await page.waitForSelector('#games:not(.hidden)');
    const cards = await page.locator('#game-grid .gcard').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, height: r.height }; }));
    // 6.0: all fifteen games, locked ones included, in one grouped card
    assert.equal(cards.length, 15);
    assert.equal((await page.textContent('#gg-count')).trim(), '3 of 15 unlocked');
    assert.ok(cards.every((c) => Math.abs(c.left - cards[0].left) < 1), 'one column');
    assert.ok(cards.every((c) => c.height >= 67.5), 'rows 68 high');
    noErrors(page);
    await page.context().close();
  });
}

test('Games: all fifteen, locked rows say when they open and explain themselves on tap', async () => {
  const page = await open(browser, srv.url);
  await page.click('#tab-games');
  const ids = await page.locator('#game-grid .gcard').evaluateAll((els) => els.map((e) => e.dataset.game));
  assert.deepEqual(ids.slice(0, 3), ['spin', 'glow', 'vine']);
  assert.equal(await page.locator('#game-grid .gcard.locked').count(), 12);
  assert.match(await page.textContent('.gcard[data-game="spin"]'), /Attention · Level 1$/);
  assert.match(await page.textContent('.gcard[data-game="sum"]'), /Speed · Unlocks at stage 1$/);
  assert.match(await page.textContent('.gcard[data-game="sudoku"]'), /Logic · Unlocks at stage 2$/);
  assert.match(await page.textContent('.gcard[data-game="nextup"]'), /Logic · Unlocks at stage 17$/);
  assert.equal((await page.textContent('#btn-workout')).trim(), 'Play Spin Hunt');
  assert.equal((await page.textContent('#wk-reward')).trim(), 'Stage 1 unlocks Math Rush');
  await page.click('.gcard[data-game="sudoku"]');
  await page.waitForFunction(() => /Finish stage 2 to open Mini Sudoku/.test(document.body.innerText));
  assert.ok(await page.isVisible('#games'), 'stays on Games');
  await page.waitForFunction(() => { const r = document.querySelector('#workout-card').getBoundingClientRect(); return r.top >= -1 && r.top < innerHeight; });
  // an owned card opens its game (5.2: a first play opens its how-to, no intro card)
  await page.click('.gcard[data-game="glow"]');
  await page.waitForSelector('#howto:not(.hidden)');
  assert.equal(await page.isVisible('#intro'), false);
  noErrors(page);
  await page.context().close();
});

test('Games: the skill chips filter the list, one at a time, locked games stay, the choice is not saved', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await page.click('#tab-games');
  assert.deepEqual(await page.$$eval('#skill-chips .chip', (els) => els.map((e) => e.textContent.trim())), ['All', 'Memory', 'Logic', 'Words', 'Attention', 'Speed', 'Flexibility']);
  // the cue: a chip is cut off at the right edge
  const cut = await page.$$eval('#skill-chips .chip', (els) => els.some((e) => { const r = e.getBoundingClientRect(); return r.left < innerWidth - 8 && r.right > innerWidth + 8; }));
  assert.ok(cut, 'one chip is visibly cut off');
  const pressed = () => page.$$eval('#skill-chips [aria-pressed="true"]', (els) => els.map((e) => [e.textContent.trim(), getComputedStyle(e.querySelector('.ic')).display !== 'none']));
  const rows = () => page.$$eval('#game-grid .gcard', (els) => els.map((e) => e.dataset.game));
  assert.deepEqual(await pressed(), [['All', true]]);
  assert.equal(await page.getAttribute('#gg-count', 'aria-live'), 'polite');
  await page.click('.chip[data-skill="memory"]');
  assert.deepEqual(await pressed(), [['Memory', true]], 'one pressed chip, with a tick');
  assert.deepEqual(await rows(), ['glow', 'stones', 'chain']);
  assert.equal(await page.locator('#game-grid .gcard.locked').count(), 2, 'locked games of the skill stay');
  assert.equal((await page.textContent('#gg-count')).trim(), '3 games');
  await page.click('.chip[data-skill="flex"]');
  assert.deepEqual(await rows(), ['ink']);
  assert.equal((await page.textContent('#gg-count')).trim(), '1 game');
  await page.reload();
  await page.waitForSelector('#home:not(.hidden)');
  await page.click('#tab-games');
  assert.deepEqual(await pressed(), [['All', true]]);
  assert.equal((await rows()).length, 15);
  noErrors(page);
  await page.context().close();
});

test('Me on a short phone with Extra large text: the four rows keep their height and scroll into reach', async () => {
  const page = await openAt(browser, srv.url, [320, 568], FRESH, { textSize: 'xl' });
  await page.click('#btn-stats');
  const rows = await page.$$eval('.me-rows > .row', (els) => els.map((e) => e.getBoundingClientRect().height));
  const card = await page.$eval('.me-rows', (e) => e.getBoundingClientRect().height);
  assert.equal(rows.length, 4);
  assert.ok(card >= rows.reduce((a, b) => a + b, 0) - 1, `the card is ${card} px high, its rows ${rows}`);
  await page.click('#me-trophies');
  await page.waitForSelector('#trophies:not(.hidden)');
  noErrors(page);
  await page.context().close();
});

test('Me: This week fills from finished games, in light and dark; a finished game lands in the day log', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await page.click('#btn-stats');
  assert.match(await page.textContent('.week-card'), /Play today to start your week\./);
  await passSpin(page, 1);
  assert.deepEqual(await page.evaluate(() => { const T = window.__tilebloom; return T.data.v3.days[T.progress.today()]; }), { n: 1, sk: { attention: 1 } });
  await page.evaluate(() => { const T = window.__tilebloom, P = T.progress; T.shell.state.phase = 'idle'; T.data.v3.days[P.addDays(P.today(), -2)] = { n: 4, sk: { memory: 4 } }; T.show('stats'); });
  assert.match(await page.textContent('.week-card'), /5 games · 2 of 7 days/);
  // passSpin opens every game, so Speed is the first of the skills not played this week
  assert.match(await page.textContent('.week-line'), /Most played: Memory · Least: Speed/);
  assert.equal(await page.locator('.week .wd').count(), 7);
  assert.equal(await page.locator('.week .wd.today').count(), 1);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    const h = await page.$$eval('.week .wd-bar', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    assert.deepEqual([h[4], h[6], h[5]], [40, 10, 5], `${theme}: bars by count, an empty day is a hollow stub`);
  }
  noErrors(page);
  await page.context().close();
});

test('Spin Hunt: start from its Games row, a slip costs 2 s, pass unlocks level 2', async () => {
  const page = await open(browser, srv.url);
  await page.click('#tab-games');
  await page.click('.gcard[data-game="spin"]');
  // 5.2: a first play is the how-to, then Play → Ready (a tap starts at once)
  await page.waitForSelector('#howto:not(.hidden)');
  while ((await page.textContent('#ht-next')).trim() !== 'Play') await page.click('#ht-next');
  await page.click('#ht-next');
  await page.waitForSelector('#p-ready:not(.hidden)');
  assert.match(await page.textContent('#p-ready'), /Level 1/);
  await page.click('#p-ready');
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
  await page.waitForFunction(() => window.__tilebloom.shell.state.level === 2 && ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id), null, { timeout: 5000 });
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
  assert.match(await page.textContent('#r-title'), /^Out of time$/);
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
  // (a slow CI runner can drop frames, so each step only has to move; the whole window must move clearly)
  const first = await dbg(page, 'd.angles()');
  let prev = first;
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(250);
    const cur = await dbg(page, 'd.angles()');
    assert.ok(Math.abs(cur[1] - prev[1]) > 0.2, `ring 1 turned between samples (${prev[1]} -> ${cur[1]})`);
    prev = cur;
  }
  assert.ok(Math.abs(prev[1] - first[1]) > 6, `ring 1 turned over 1.5 s (${first[1]} -> ${prev[1]})`);
  noErrors(page);
  await page.context().close();
});

for (const id of ['sum', 'ink', 'nextup', 'odd']) {
  test(`${id}: a full level passes and unlocks the next`, async () => {
    const page = await open(browser, srv.url);
    await begin(page, id, 1);
    await playTrials(page);
    assert.match(await page.textContent('#r-title'), /^Level complete$/);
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
  assert.match(await page.textContent('#r-title'), /^Out of (time|lives)$/);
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

// 5.2 (DESIGN-v5.2 §1, WP1): nothing lights between the end of the show and the start of recall.
// Sampled every animation frame in the page from the start of round 1 until 300 ms into recall.
for (const level of [1, 10, 17, 32, 52]) {
  test(`Glow Grid level ${level}: no tile lights after the pattern goes dark (no decoys)`, async () => {
    const page = await open(browser, srv.url);
    await begin(page, 'glow', level);
    const res = await page.evaluate(() => new Promise((resolve) => {
      const T = window.__tilebloom, bad = [], seen = new Set();
      let showSeen = false, recallAt = 0;
      const t0 = performance.now();
      (function frame() {
        const d = T.shell.state.handle && T.shell.state.handle.debug;
        const ph = d ? d.phase() : 'none';
        seen.add(ph);
        if (ph === 'show') showSeen = true;
        if (showSeen && ph !== 'show' && ph !== 'gap') {
          for (const el of document.querySelectorAll('#p-stage .glow-cell')) {
            if (el.className !== 'cell glow-cell') bad.push(`${ph}: tile ${+el.dataset.i + 1} "${el.className}"`);
          }
          if (ph === 'recall' && !recallAt) recallAt = performance.now();
        }
        if ((recallAt && performance.now() - recallAt > 300) || performance.now() - t0 > 60000) return resolve({ bad: bad.slice(0, 5), seen: [...seen], recallAt });
        requestAnimationFrame(frame);
      })();
    }));
    assert.ok(res.recallAt > 0, `recall reached (${res.seen})`);
    assert.ok(!res.seen.includes('flicker'), 'no flicker phase');
    assert.deepEqual(res.bad, [], 'every tile is plain between the show and recall');
    noErrors(page);
    await page.context().close();
  });
}

// 5.2 (DESIGN-v5.2 §1.4), 6.0 (DESIGN-v6 §6.8): every round ends with a review. Right = lit ∩ tapped (edge, ✓),
// missed = lit − tapped (the lit tile in a dashed edge), wrong = tapped − lit (edge, ✕).
const glowWait = (page, ph, ms = 60000) => page.waitForFunction((ph) => { const d = window.__tilebloom.shell.state.handle?.debug; return d && d.phase() === ph; }, ph, { timeout: ms });
const glowClick = (page, list) => page.evaluate((list) => { const d = window.__tilebloom.shell.state.handle.debug; for (const i of list) d.cellEl(i).click(); }, list);
const glowNonLit = (page, n) => page.evaluate((n) => {
  const d = window.__tilebloom.shell.state.handle.debug, lit = new Set(d.lit()), rings = new Set(d.rings());
  const out = [];
  for (let i = 0; out.length < n; i++) if (!lit.has(i) && !rings.has(i)) out.push(i);
  return out;
}, n);
const glowTiles = (page) => page.evaluate(() => [...document.querySelectorAll('#p-stage .glow-cell')].map((el) => ({
  i: +el.dataset.i, cls: el.className, label: el.getAttribute('aria-label'), glyph: el.querySelector('.glow-mark') ? '■' : el.querySelector('path[d^="M6 6"]') ? '✕' : el.querySelector('svg') ? '✓' : '',
})));
// the tiles that carry the lit colour (the accent) in a fill, an edge or an outline
const glowAccent = (page) => page.evaluate(() => {
  const probe = document.createElement('div');
  probe.style.color = 'var(--accent)';
  document.body.appendChild(probe);
  const acc = getComputedStyle(probe).color.replace(/\s/g, '');
  probe.remove();
  return [...document.querySelectorAll('#p-stage .glow-cell')].filter((el) => {
    const cs = getComputedStyle(el);
    return (cs.backgroundColor + cs.boxShadow + cs.outlineColor).replace(/\s/g, '').includes(acc);
  }).map((el) => +el.dataset.i);
});
function checkMarks(tiles, lit, tapped, wrong) {
  for (const t of tiles) {
    const n = t.i + 1;
    if (lit.includes(t.i) && tapped.includes(t.i)) assert.deepEqual([t.cls, t.glyph, t.label], ['cell glow-cell glow-good', '✓', `Tile ${n}, right`], `tile ${n} right`);
    else if (lit.includes(t.i)) assert.deepEqual([t.cls, t.glyph, t.label], ['cell glow-cell glow-missed', '■', `Tile ${n}, missed`], `tile ${n} missed`);
    else if (wrong.includes(t.i)) assert.deepEqual([t.cls.includes('glow-bad'), t.glyph, t.label], [true, '✕', `Tile ${n}, wrong`], `tile ${n} wrong`);
    else assert.deepEqual([t.cls, t.glyph, t.label], ['cell glow-cell', '', `Tile ${n}`], `tile ${n} plain`);
  }
}

test('Glow Grid review: two right, one wrong, the rest left to the clock', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'glow', 1);
  await glowWait(page, 'recall');
  const lit = await dbg(page, 'd.lit()');
  assert.equal(lit.length, 6);
  const [w] = await glowNonLit(page, 1);
  await glowClick(page, [lit[0], lit[1], w]);
  assert.equal(await dbg(page, 'd.phase()'), 'recall', 'no review during recall');
  assert.equal(await page.locator('#p-stage .glow-missed').count(), 0, 'a missed tile is never shown during recall');
  assert.equal((await page.textContent('#p-prompt')).trim(), 'Tap the lit tiles');
  await glowWait(page, 'review');
  checkMarks(await glowTiles(page), lit, [lit[0], lit[1]], [w]);
  assert.equal((await page.textContent('#p-prompt')).trim(), 'Time is up · 2 right · 4 missed · 1 wrong');
  assert.match(await page.textContent('#sr-live'), /Time is up, 2 right, 4 missed, 1 wrong\./);
  assert.equal((await page.textContent('#p-timer-secs')).trim(), '', 'the clock row is cleared');
  assert.deepEqual(await glowAccent(page), lit.slice(2).sort((a, b) => a - b), 'only the missed tiles keep the lit colour');
  // a tap in the first 500 ms changes nothing
  const before = await page.evaluate(() => ({ lives: window.__tilebloom.shell.state.handle.debug.lives(), score: document.getElementById('p-score').textContent }));
  await glowClick(page, [lit[2], w + 1]);
  const after = await page.evaluate(() => ({ lives: window.__tilebloom.shell.state.handle.debug.lives(), score: document.getElementById('p-score').textContent }));
  assert.deepEqual(after, before, 'a tap in the review is not an answer');
  await glowWait(page, 'ready');
  const [r] = await dbg(page, 'd.reviews()');
  assert.ok(r.ms >= 2000 && r.ms <= 2100, `review ${r.ms} ms`);
  assert.equal((await page.textContent('#p-prompt')).trim(), 'Watch');
  noErrors(page);
  await page.context().close();
});

test('Glow Grid review: a tap after 500 ms ends it early; a clean round shows "All N right!" for 700 ms', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'glow', 1);
  await glowWait(page, 'recall');
  let lit = await dbg(page, 'd.lit()');
  const [w] = await glowNonLit(page, 1);
  await glowClick(page, [w, ...lit]);
  await glowWait(page, 'review');
  assert.equal((await page.textContent('#p-prompt')).trim(), '6 right · 1 wrong');
  const t0 = await page.evaluate(() => window.__tilebloom.shell.clockNow());
  await page.waitForFunction((t0) => window.__tilebloom.shell.clockNow() - t0 >= 600, t0);
  await glowClick(page, [w]);
  await glowWait(page, 'ready');
  const [r1] = await dbg(page, 'd.reviews()');
  assert.ok(r1.ms >= 500 && r1.ms < 1500, `ended early at ${r1.ms} ms`);
  assert.equal(await dbg(page, 'd.lives()'), 2, 'only the wrong recall tap cost a heart');
  await glowWait(page, 'recall');
  lit = await dbg(page, 'd.lit()');
  await glowClick(page, lit);
  await glowWait(page, 'review');
  assert.equal((await page.textContent('#p-prompt')).trim(), `All ${lit.length} right!`);
  assert.deepEqual(await glowAccent(page), []);
  await glowWait(page, 'ready');
  const r2 = (await dbg(page, 'd.reviews()'))[1];
  assert.ok(r2.ms >= 700 && r2.ms <= 800, `clean review ${r2.ms} ms`);
  noErrors(page);
  await page.context().close();
});

// the marks land on the right tiles after a turn (16), a mirror (52) and a turn with a mirror (122)
for (const level of [16, 52, 122]) {
  test(`Glow Grid level ${level}: review marks follow the turn or mirror`, async () => {
    const { moveIndex } = await import('../../www/js/games/glow.js');
    const page = await open(browser, srv.url);
    await begin(page, 'glow', level);
    await glowWait(page, 'recall');
    const { r, g } = await page.evaluate(() => { const s = window.__tilebloom.shell.state.spec; return { r: s.rounds[0], g: s.g }; });
    const lit = r.cells.map((i) => moveIndex(i, g, r)).sort((a, b) => a - b);
    assert.deepEqual((await dbg(page, 'd.lit()')).slice().sort((a, b) => a - b), lit, 'the moved pattern');
    const wrong = await glowNonLit(page, 3);
    await glowClick(page, [lit[0], lit[1], ...wrong]); // three wrong taps end the level
    await glowWait(page, 'review');
    checkMarks(await glowTiles(page), lit, [lit[0], lit[1]], wrong);
    assert.equal((await page.textContent('#p-prompt')).trim(), `2 right · ${lit.length - 2} missed · 3 wrong`);
    // the last heart: the review still runs its full 2000 ms (a tap does not cut it). The game is
    // torn down with the results, so the page samples the game clock while the review is up.
    const span = page.evaluate(() => new Promise((resolve) => {
      const T = window.__tilebloom, t0 = T.shell.clockNow();
      let last = t0;
      (function frame() {
        const d = T.shell.state.handle && T.shell.state.handle.debug;
        if (d && d.phase() === 'review') { last = T.shell.clockNow(); requestAnimationFrame(frame); } else resolve(last - t0);
      })();
    }));
    const t0 = await page.evaluate(() => window.__tilebloom.shell.clockNow());
    await page.waitForFunction((t0) => window.__tilebloom.shell.clockNow() - t0 >= 700, t0);
    await glowClick(page, [lit[2]]);
    const ms = await span;
    await waitResults(page);
    assert.ok(ms >= 1850, `last-heart review stayed up ${ms} ms`);
    noErrors(page);
    await page.context().close();
  });
}

// 5.2 (B1): Glow Grid's lit count no longer overwrites spec.k, so level 1 round 1 has an 8 s recall
// clock whether Adjust to me is on or off, on a replay from a save on level 5, and from a challenge link.
test('Glow Grid level 1: the recall clock is 8 s in all four cases (B1)', async () => {
  const recall = (page) => page.evaluate(() => window.__tilebloom.shell.state.spec.rounds[0].recallMs);
  const SEEN = { ...FRESH, v3: { ...FRESH.v3, help: { seen: { glow: true }, auto: {}, repeat: {} } } };
  // Adjust to me on (a fresh game)
  let page = await open(browser, srv.url, 'Pixel 7', { seed: SEEN });
  await begin(page, 'glow', 1);
  assert.equal(await recall(page), 8000, 'Adjust to me on');
  await page.context().close();
  // Adjust to me off
  page = await open(browser, srv.url, 'Pixel 7', { seed: SEEN });
  await page.evaluate(() => { window.__tilebloom.data.settings.adaptive = false; });
  await begin(page, 'glow', 1);
  assert.equal(await recall(page), 8000, 'Adjust to me off');
  await page.context().close();
  // a replay of level 1 from a save on level 5
  page = await open(browser, srv.url, 'Pixel 7', { seed: SEEN });
  await page.evaluate(() => { const T = window.__tilebloom; T.data.games.glow = { level: 5, stars: { 1: 3, 2: 3, 3: 3, 4: 3 }, best: {}, plays: 4 }; });
  await begin(page, 'glow', 1);
  assert.equal(await recall(page), 8000, 'replay of level 1');
  await page.context().close();
  // a challenge link
  page = await open(browser, srv.url, 'Pixel 7', { seed: SEEN });
  await page.goto(`${srv.url}?g=glow&l=1&s=500&m=r`);
  await page.waitForFunction(() => window.__tilebloom && window.__tilebloom.ready === true && window.__tilebloom.shell.state.mode === 'challenge' && !!window.__tilebloom.shell.state.spec);
  assert.equal(await recall(page), 8000, 'challenge link');
  noErrors(page);
  await page.context().close();
});

// Stages (DESIGN-v4 §3.2, §3.5): a stage is three games; "Next: <game>" goes straight on; the first
// stage of a day extends the streak, later ones do not.
const screenId = (page) => page.evaluate(() => document.querySelector('.screen:not(.hidden)').id);
async function playStage(page, stage) {
  let sheets = 0;
  for (let s = 0; s < 3; s++) {
    // 5.2: a first play opens the how-to over the screen, a later one goes straight to play
    await page.waitForFunction(() => ['intro', 'play'].includes(document.querySelector('.screen:not(.hidden)').id) || !document.getElementById('howto').classList.contains('hidden'));
    if ((await screenId(page)) === 'intro') assert.match(await page.textContent('#intro-wk'), new RegExp(`Stage ${stage} · Game ${s + 1} of 3`));
    assert.equal(await page.evaluate(() => window.__tilebloom.shell.state.slot), s);
    const id = await page.evaluate(() => { const T = window.__tilebloom; T.howto.close(true); T.shell.begin(); return T.shell.state.gameId; });
    await PLAY[id](page);
    // the third game of the day: the goal sheet over the results (DESIGN-v5 §3.2)
    if (await page.isVisible('#goal')) { sheets++; await page.click('#gs-continue'); await page.waitForSelector('#goal', { state: 'hidden' }); }
    if (await page.isVisible('#results')) {
      assert.match(await page.textContent('#r-next'), s < 2 ? /^Continue with / : /^Continue$/);
      await page.click('#r-next');
    }
  }
  await page.waitForSelector('#wdone:not(.hidden)');
  return sheets;
}
test('Stages: Play, three games, Play stage 2, the streak counts once a day', async () => {
  const page = await open(browser, srv.url);
  await page.evaluate(() => window.__tilebloom.progress.setToday(() => '2026-03-02'));
  await page.evaluate(() => window.__tilebloom.show('home'));
  assert.equal((await page.textContent('#bt-label')).trim(), 'Play');
  await page.click('#btn-today');
  assert.equal(await playStage(page, 1), 1, 'the goal sheet once');
  await page.waitForTimeout(500);
  assert.match(await page.textContent('#wd-title'), /^Stage 1 complete$/);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 1);
  assert.equal((await page.textContent('#wd-continue')).trim(), 'Next stage');
  assert.equal((await page.textContent('#wd-reward')).trim(), 'Math Rush, New game', 'stage 1 unlocks Math Rush: one row');
  // Play stage 2: straight in, no waiting
  await page.click('#wd-continue');
  assert.equal(await playStage(page, 2), 0, 'not twice a day');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 1, 'same day: streak unchanged');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.trail.stage), 2);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.v3.counters.workouts), 1);
  await page.click('#wd-home');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isVisible('#btn-today'));
  assert.equal((await page.textContent('#btn-today')).trim(), 'Play Letter Lock', 'after stage 1: Today\'s 5 puzzles first');
  assert.equal(await page.locator('#stage-row').count(), 0, '5.2: no stage row on Today');
  assert.equal((await page.textContent('#goal-row .gr-sub')).trim(), "Today's goal done");
  // next day: the first stage makes the streak 2
  await page.evaluate(() => { window.__tilebloom.progress.setToday(() => '2026-03-03'); window.__tilebloom.show('home'); });
  assert.equal(await page.textContent('#hub-streak-n'), '1');
  assert.equal((await page.textContent('#goal-row .gr-text')).trim(), '0 of 3 games played');
  await page.click('#tab-games');
  await page.click('#btn-workout');
  assert.equal(await playStage(page, 3), 1, 'a new day: the sheet again');
  assert.equal(await page.evaluate(() => window.__tilebloom.data.streak.count), 2);
  noErrors(page);
  await page.context().close();
});

test('games unlock by finished stages, not by player level (stage 1 → Math Rush, 2 → Mini Sudoku, 3 → Letter Drift, 4 → Ink Clash)', async () => {
  const page = await open(browser, srv.url);
  const locked = (id) => page.evaluate((id) => { const c = document.querySelector(`.gcard[data-game="${id}"]`); return c.classList.contains('locked'); }, id);
  await page.click('#tab-games');
  for (const id of ['spin', 'glow', 'vine']) assert.equal(await locked(id), false, id);
  assert.equal(await locked('sum'), true);
  await page.evaluate(() => { window.__tilebloom.data.xp = 50000; window.__tilebloom.show('games'); });
  assert.equal(await locked('sum'), true, 'XP alone does not unlock a game');
  const finish = (n) => page.evaluate((n) => { const T = window.__tilebloom; T.data.v3.trail = { stage: n + 1, slots: null, prev: [], bonus: false }; T.progress.grantUnlocks(T.data); T.show('games'); }, n);
  await finish(1);
  assert.equal(await locked('sum'), false, 'one stage finished: Math Rush');
  assert.equal(await locked('ink'), true);
  assert.equal(await locked('sudoku'), true);
  await finish(2);
  assert.equal(await locked('sudoku'), false, 'two stages finished: Mini Sudoku');
  assert.equal(await locked('drift'), true);
  assert.equal(await locked('ink'), true);
  await finish(3);
  assert.equal(await locked('drift'), false, 'three stages finished: Letter Drift');
  assert.equal(await locked('ink'), true);
  await finish(4);
  assert.equal(await locked('ink'), false, 'four stages finished: Ink Clash');
  assert.equal(await locked('path'), true);
  noErrors(page);
  await page.context().close();
});

test('per-game level map shows stars, the current level and a locked group of ten', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'spin', 1);
  await playSpin(page);
  await page.evaluate(() => { const T = window.__tilebloom; T.startGame('spin', 2); T.howto.close(true); });
  await page.waitForSelector('#intro:not(.hidden)');
  await levelsFromResults(page);
  assert.match(await page.getAttribute('.lvl[data-glevel="1"]', 'aria-label'), /^Level 1, [123] stars?$/);
  assert.equal(await page.locator('.lvl[data-glevel="1"] .lvl-stars .ic').count(), 3);
  assert.ok(await page.locator('.lvl.current[data-glevel="2"]').count());
  assert.ok(await page.locator('[data-gstage="1"]').count(), 'next group shown (locked)');
  assert.match(await page.textContent('[data-gstage="1"] .stage-head'), /^Levels 11 to 20\s*Locked$/);
  await page.click('.lvl[data-glevel="1"]');
  await page.waitForSelector('#intro:not(.hidden)');
  assert.match(await page.textContent('#intro-level'), /Level 1/);
  noErrors(page);
  await page.context().close();
});

test('back during play pauses and asks to leave; Keep playing resumes; Leave goes home (DESIGN-v5 §2.6.4)', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'sum', 1);
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  assert.ok(await page.isVisible('#pause'));
  assert.ok(await page.isVisible('#modal'));
  assert.equal((await page.textContent('#m-title')).trim(), 'Leave this game?');
  assert.deepEqual(await page.$$eval('#m-actions .btn', (bs) => bs.map((b) => b.textContent.trim())), ['Keep playing', 'Leave']);
  const t1 = await page.evaluate(() => window.__tilebloom.shell.clockNow());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__tilebloom.shell.clockNow()), t1, 'the clock is frozen');
  await page.click('#m-actions .btn:first-child'); // Keep playing
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  assert.equal(await page.isVisible('#pause'), false);
  assert.equal(await page.isVisible('#modal'), false);
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => window.__tilebloom.shell.clockNow()) > t1);
  // back again: the question; Back on the question leaves (repeated Back always gets out)
  await page.keyboard.press('Escape');
  assert.equal((await page.textContent('#m-title')).trim(), 'Leave this game?');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#home:not(.hidden)');
  assert.equal(await page.isVisible('#modal'), false);
  assert.equal(await page.isVisible('#pause'), false);
  // Quit on the pause sheet asks too; Leave goes home
  await begin(page, 'sum', 1);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__tilebloom.shell.pause());
  await page.click('#pause-quit');
  await page.click('#m-actions .btn:last-child');
  await page.waitForSelector('#home:not(.hidden)');
  assert.ok(await page.isVisible('#home'));
  noErrors(page);
  await page.context().close();
});

test('Me: the rank card and four rows; each row opens its screen and Back returns', async () => {
  const page = await openAt(browser, srv.url, [390, 844], veteranSave());
  await page.click('#btn-stats');
  await page.waitForSelector('#stats:not(.hidden)');
  assert.match(await page.textContent('#st-rank'), /^Rank 13$/);
  assert.match(await page.textContent('#stats-v2'), /points to rank 14/);
  assert.deepEqual(await page.$$eval('.me-rows .row', (els) => els.map((e) => e.querySelector('.row-text > span').textContent)), ['Calendar', 'Trophies', 'My scores', 'Settings']);
  assert.match(await page.textContent('#me-cal-sub'), /23 days in a row/);
  assert.match(await page.textContent('#st-score'), /^Overall score \d/);
  assert.equal((await page.textContent('#me-streak')).replace(/\s+/g, ' ').trim(), '23 days');
  assert.equal(await page.locator('#quests').count(), 0, 'no quests');
  // the calendar
  await page.click('#me-calendar');
  await page.waitForSelector('#calendar:not(.hidden)');
  assert.ok(await page.locator('#cal-grid .cal-cell:not(.pad)').count() >= 28);
  await page.click('#cal-close');
  await page.waitForSelector('#calendar', { state: 'hidden' });
  // sub-screens and Back
  for (const [row, screen, check] of [['#me-skills', 'skills', '.skill-row'], ['#me-skills', 'skills', '.rec'], ['#me-trophies', 'trophies', '#trophy-grid .trophy']]) {
    await page.click(row);
    await page.waitForSelector(`#${screen}:not(.hidden)`);
    assert.ok(await page.locator(check).count() > 0, check);
    assert.equal(await page.isVisible('#tabbar'), false, 'sub-screens have no tab bar');
    await page.click(`#${screen} .topbar .bar-btn:not(.spacer)`);
    await page.waitForSelector('#stats:not(.hidden)');
  }
  assert.equal(await page.locator('.skill-row').count(), 6);
  // My scores: six bars, three records, the per-game list and one caption (5.2)
  await page.click('#me-skills');
  await page.waitForSelector('#skills:not(.hidden)');
  assert.equal((await page.textContent('#skills .g-title')).trim(), 'My scores');
  assert.deepEqual(await page.$$eval('#records .rec-l', (els) => els.map((e) => e.textContent)), ['Best run', 'Days played', 'Levels done']);
  assert.match(await page.textContent('#records'), /Best run\s*23 days/);
  assert.doesNotMatch(await page.textContent('#records'), / of 3,000|Most stars in a day/);
  assert.equal((await page.textContent('#skills .st-cap')).trim(), 'Based on your play in Brain Games only.');
  assert.equal(await page.locator('#records-screen, #me-records').count(), 0);
  // Android back from a sub-screen returns to Me
  await page.keyboard.press('Escape');
  await page.waitForSelector('#stats:not(.hidden)');
  await page.click('#me-settings');
  await page.waitForSelector('#settings:not(.hidden)');
  await page.click('#settings-back');
  await page.waitForSelector('#stats:not(.hidden)');
  noErrors(page);
  await page.context().close();
});

test('Me for a new player: Rank 1 and one line', async () => {
  const page = await open(browser, srv.url);
  await page.click('#btn-stats');
  assert.match(await page.textContent('#st-rank'), /^Rank 1$/);
  assert.match(await page.textContent('#stats-v2'), /Play your first game to start\./);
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
  const d = await page.evaluate(() => window.__tilebloom.data);
  assert.equal(d.schema, 2);
  assert.equal(d.level, 12, 'the old level number is kept in the save');
  assert.ok(d.xp >= 25 * 11);
  assert.equal(await page.locator('.gcard[data-game="mahjong"]').count(), 0);
  noErrors(page);
  await ctx.close();
});

for (const device of Object.keys(DEVICES)) {
  test(`focus games fit on ${device}`, async () => {
    const page = await open(browser, srv.url, device);
    const vp = page.viewportSize();
    for (const id of ['spin', 'glow', 'sum', 'ink', 'odd', 'nextup', 'vine', 'drift', 'stones', 'twin', 'sudoku', 'path', 'piece', 'chain', 'forge']) {
      await begin(page, id, id === 'odd' ? 60 : 30);
      // let the screen-enter slide finish before measuring (slow CI machines lag behind timers)
      await page.evaluate(() => Promise.all(document.querySelector('#play').getAnimations().map((x) => x.finished)));
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const st = document.querySelector('#p-stage').getBoundingClientRect();
        const targets = [...document.querySelectorAll('#p-stage .ans, #p-stage .cell, #p-stage .glyph:not(g), #p-stage .lock-enter, #p-stage .lock-del, #p-stage .np-key, #p-stage .drift-tile, #p-stage .drift-slot, #p-stage .drift-shuffle, #p-stage .stone, #p-stage .tw-opt, #p-stage .sdk-cell, #p-stage .sdk-key, #p-stage .sdk-notes, #p-stage .path-cell, #p-stage .path-bar .btn, #p-stage .pc-opt, #p-stage .fg-tile:not([hidden]), #p-stage .fg-op, #p-stage .fg-bar .btn')].map((e) => e.getBoundingClientRect());
        // the Letter Lock keyboard is the one exception: keys ≥ 26 × 44 (DESIGN-v4 §6.1)
        const keys = [...document.querySelectorAll('#p-stage .lock-key')].map((e) => e.getBoundingClientRect());
        const se = document.scrollingElement;
        return { st: { l: st.left, t: st.top, r: st.right, b: st.bottom }, min: Math.min(...targets.map((t) => Math.min(t.width, t.height))), max: Math.max(...targets.map((t) => t.bottom), ...keys.map((t) => t.bottom)), n: targets.length,
          kw: Math.min(...keys.map((k) => k.width)), kh: Math.min(...keys.map((k) => k.height)), nk: keys.length, scroll: se.scrollHeight > se.clientHeight + 1 };
      });
      assert.ok(r.st.b <= vp.height + 1 && r.st.r <= vp.width + 1 && r.st.l >= -1, `${id} stage inside viewport on ${device}: ${JSON.stringify(r.st)} vs ${vp.width}x${vp.height}`);
      assert.ok(!r.scroll, `${id} no page scroll on ${device}`);
      if (r.n) {
        assert.ok(r.min >= 40, `${id} targets ${r.min.toFixed(1)}px on ${device}`);
        assert.ok(r.max <= vp.height + 1, `${id} targets visible on ${device}`);
      }
      // landscape phones (under 500 px tall) get 40 px keys so six rows still fit beside them
      if (r.nk) assert.ok(r.kw >= 25.5 && r.kh >= (vp.height < 500 ? 39.5 : 43.5), `${id} keys ${r.kw.toFixed(1)}×${r.kh.toFixed(1)} on ${device}`);
      if (id === 'spin') { const u = await dbg(page, 'd.unitPx()'); assert.ok(u * 27 >= 40, `spin spacing ${(u * 27).toFixed(1)}px on ${device}`); }
      await page.evaluate(() => { window.__tilebloom.shell.pause(); });
      await page.click('#pause-quit');
      await page.click('#m-actions .btn:last-child');
    }
    noErrors(page);
    await page.context().close();
  });
}

// Letter Lock fits the smallest phone at every word length with six rows (DESIGN-v4 §8.3)
test('Letter Lock fits at 320×568 for lengths 4, 5, 6 and 7 with 6 rows', async () => {
  const page = await openAt(browser, srv.url, [320, 568], FRESH);
  // the first level of each length, played with six rows (the tallest board; later levels have fewer)
  const levels = await page.evaluate(() => {
    const g = window.__tilebloom.games.find((x) => x.id === 'vine');
    const out = {};
    for (let n = 1; n <= 400 && Object.keys(out).length < 4; n++) {
      const s = g.build(n);
      if (!out[s.len]) out[s.len] = n;
    }
    const build = g.build;
    g.build = (n, shift) => ({ ...build(n, shift), guesses: 6 });
    return out;
  });
  assert.deepEqual(Object.keys(levels).map(Number).sort(), [4, 5, 6, 7], JSON.stringify(levels));
  for (const [len, level] of Object.entries(levels)) {
    await begin(page, 'vine', level);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const q = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
      const els = q('#p-stage .lock-key, #p-stage .lock-enter, #p-stage .lock-del, #p-stage .lock-dial');
      const se = document.scrollingElement;
      return { rows: document.querySelectorAll('#p-stage .lock-row').length, dials: q('#p-stage .lock-dial').length, keyH: Math.min(...q('#p-stage .lock-key').map((b) => b.height)), keyW: Math.min(...q('#p-stage .lock-key').map((b) => b.width)), bottom: Math.max(...els.map((b) => b.bottom)), right: Math.max(...els.map((b) => b.right)), left: Math.min(...els.map((b) => b.left)), scroll: se.scrollHeight > se.clientHeight + 1 || se.scrollWidth > se.clientWidth + 1 };
    });
    assert.equal(r.rows, 6, `length ${len}: six rows`);
    assert.equal(r.dials, 6 * len, `length ${len}: dials`);
    assert.ok(!r.scroll, `length ${len}: no scrolling`);
    assert.ok(r.bottom <= 568 && r.right <= 320 && r.left >= 0, `length ${len}: inside the screen ${JSON.stringify(r)}`);
    assert.ok(r.keyH >= 43.5 && r.keyW >= 25.5, `length ${len}: keys ${r.keyW}×${r.keyH}`);
    await page.evaluate(() => { window.__tilebloom.shell.pause(); });
    await page.click('#pause-quit');
    await page.click('#m-actions .btn:last-child');
  }
  noErrors(page);
  await page.context().close();
});

test('Letter Lock: a level is won by typing on the drawn keyboard', async () => {
  const page = await open(browser, srv.url);
  await begin(page, 'vine', 3);
  await playVine(page);
  assert.match(await page.textContent('#r-title'), /^Level complete$/);
  assert.equal(await page.evaluate(() => window.__tilebloom.data.games.vine.level), 4);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- Mini Sudoku (DESIGN-v5 §6.1)
// Tap a drawn square or key: mark it, then tap its centre (fails if something covers it).
async function sdkTap(page, expr, arg) {
  await page.evaluate(([e, a]) => {
    document.querySelectorAll('[data-e2e-t]').forEach((x) => x.removeAttribute('data-e2e-t'));
    const d = window.__tilebloom.shell.state.handle.debug;
    new Function('d', 'a', `return (${e})`)(d, a).setAttribute('data-e2e-t', '1');
  }, [expr, arg]);
  await tapEl(page, '[data-e2e-t]');
}
// Solve the puzzle on screen square by square (square first, then its number).
async function solveSudoku(page) {
  const g = await dbg(page, 'Math.sqrt(d.grid().length)');
  const empties = await dbg(page, 'd.empties()');
  for (const i of empties) {
    const n = await dbg(page, 'd.solution(a)', i);
    await sdkTap(page, 'd.cellEl(Math.floor(a / ' + g + '), a % ' + g + ')', i);
    await sdkTap(page, 'd.padEl(a)', n);
  }
  return empties.length;
}
for (const [w, h] of [[320, 568], [800, 1280]]) {
  test(`Mini Sudoku at ${w}×${h}: a 4×4 level and a 6×6 level solved by tapping squares and keys (squares ≥ 48 px)`, async () => {
    const page = await openAt(browser, srv.url, [w, h], FRESH);
    page.useMouse = true;
    for (const level of [1, 31]) {
      await begin(page, 'sudoku', level);
      const sizes = await page.evaluate(() => [...document.querySelectorAll('#p-stage .sdk-cell, #p-stage .sdk-key')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
      assert.ok(Math.min(...sizes) >= 47.5, `level ${level}: squares and keys ${Math.min(...sizes).toFixed(1)} px`);
      const puzzles = await page.evaluate(() => window.__tilebloom.shell.state.handle.debug && window.__tilebloom.shell.state.spec.puzzles.length);
      for (let k = 0; k < puzzles; k++) {
        await page.waitForFunction((k) => window.__tilebloom.shell.state.handle.debug.puzzle() === k, k);
        await solveSudoku(page);
      }
      await waitResults(page);
      assert.match(await page.textContent('#r-title'), /^Level complete$/);
      assert.equal(await page.locator('#r-stars span:not(.off)').count(), 3);
      await page.evaluate(() => window.__tilebloom.show('home'));
    }
    noErrors(page);
    await page.context().close();
  });
}

test('Mini Sudoku: a wrong number costs a heart and is not placed; number-first entry; notes; a hint caps the stars', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  page.useMouse = true;
  await begin(page, 'sudoku', 30);
  const g = 6;
  const at = (i) => `d.cellEl(${Math.floor(i / g)}, ${i % g})`;
  let empties = await dbg(page, 'd.empties()');
  // wrong number: not placed, a heart gone, a cross shown
  const i0 = empties[0], right = await dbg(page, 'd.solution(a)', i0), wrong = right === 1 ? 2 : 1;
  await sdkTap(page, at(i0));
  await sdkTap(page, 'd.padEl(a)', wrong);
  assert.equal(await dbg(page, 'd.lives()'), 2);
  assert.equal(await dbg(page, 'd.grid()[a]', i0), 0);
  assert.match(await page.evaluate((s) => new Function('d', `return (${s})`)(window.__tilebloom.shell.state.handle.debug).textContent, at(i0)), /✕/);
  await page.waitForTimeout(700);
  // notes: switch on, pencil two numbers, erase one, switch off
  await sdkTap(page, 'd.notesEl()');
  assert.equal(await page.getAttribute('.sdk-notes', 'aria-pressed'), 'true');
  await sdkTap(page, at(i0));
  await sdkTap(page, 'd.padEl(a)', 1);
  await sdkTap(page, 'd.padEl(a)', 2);
  await sdkTap(page, 'd.padEl(a)', 1);
  const noteText = await page.evaluate((s) => new Function('d', `return (${s})`)(window.__tilebloom.shell.state.handle.debug).textContent.trim(), at(i0));
  assert.equal(noteText, '2');
  assert.equal(await dbg(page, 'd.grid()[a]', i0), 0, 'notes are not answers');
  await sdkTap(page, 'd.notesEl()');
  // number first: choose the number, then every empty square tapped gets it
  const want = await dbg(page, 'd.solution(a)', i0);
  empties = await dbg(page, 'd.empties()');
  const same = [];
  for (const i of empties) if ((await dbg(page, 'd.solution(a)', i)) === want) same.push(i);
  // tap a given square (nothing empty is selected), then pick the number first
  const givenAt = (await dbg(page, 'd.given()')).findIndex(Boolean);
  await sdkTap(page, at(givenAt));
  await sdkTap(page, 'd.padEl(a)', want);
  assert.equal(await page.getAttribute(`.sdk-key[data-n="${want}"]`, 'aria-pressed'), 'true');
  for (const i of same) await sdkTap(page, at(i));
  for (const i of same) assert.equal(await dbg(page, 'd.grid()[a]', i), want);
  // hint: fills one square
  const before = (await dbg(page, 'd.empties()')).length;
  await page.click('#p-hint');
  assert.equal((await dbg(page, 'd.empties()')).length, before - 1);
  assert.equal(await page.isDisabled('#p-hint'), true, 'one hint per puzzle');
  await solveSudoku(page);
  await waitResults(page);
  assert.ok(await page.locator('#r-stars span:not(.off)').count() <= 2, 'a slip and a hint: at most 2 stars');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- One Path (DESIGN-v5 §6.2): taps only
// The squares where the stored path turns, and its last square: tapping them in order draws it.
const corners = (s, g) => s.filter((c, k) => k > 0 && (k === s.length - 1 || (s[k + 1] - c) !== (c - s[k - 1])));
async function pathTap(page, i) {
  await page.evaluate((i) => {
    document.querySelectorAll('[data-e2e-t]').forEach((x) => x.removeAttribute('data-e2e-t'));
    window.__tilebloom.shell.state.handle.debug.cellEl(i).setAttribute('data-e2e-t', '1');
  }, i);
  await tapEl(page, '[data-e2e-t]');
}
for (const [w, h] of [[320, 568], [800, 1280]]) {
  test(`One Path at ${w}×${h}: levels 1 and 60 solved by tapping the corners of the line, no drag`, async () => {
    const page = await openAt(browser, srv.url, [w, h], FRESH);
    page.useMouse = true;
    for (const level of [1, 60]) {
      await begin(page, 'path', level);
      const boards = await page.evaluate(() => window.__tilebloom.shell.state.spec.boards.length);
      const g = await page.evaluate(() => window.__tilebloom.shell.state.spec.g);
      const sizes = await page.evaluate(() => [...document.querySelectorAll('#p-stage .path-cell')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
      assert.ok(Math.min(...sizes) >= 47.5, `level ${level}: squares ${Math.min(...sizes).toFixed(1)} px`);
      for (let k = 0; k < boards; k++) {
        await page.waitForFunction((k) => window.__tilebloom.shell.state.handle.debug.board() === k && window.__tilebloom.shell.state.handle.debug.line().length === 1, k);
        const sol = await dbg(page, 'd.solution()');
        for (const c of corners(sol, g)) await pathTap(page, c);
      }
      await waitResults(page);
      assert.match(await page.textContent('#r-title'), /^Level complete$/);
      await page.evaluate(() => window.__tilebloom.show('home'));
    }
    noErrors(page);
    await page.context().close();
  });
}

test('One Path: Undo, cut back and Clear; a blocked tap changes nothing and says why; four buttons on pause', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  page.useMouse = true;
  await begin(page, 'path', 30);
  const sol = await dbg(page, 'd.solution()');
  const g = 5;
  const cs = corners(sol, g);
  await pathTap(page, cs[0]);
  await pathTap(page, cs[1]);
  const two = await dbg(page, 'd.line()');
  assert.equal(two[two.length - 1], cs[1]);
  // Undo takes back the last run
  await page.click('.path-undo');
  assert.equal((await dbg(page, 'd.line()')).at(-1), cs[0]);
  await pathTap(page, cs[1]);
  // a tap on the line cuts it back
  await pathTap(page, cs[0]);
  assert.equal((await dbg(page, 'd.line()')).at(-1), cs[0]);
  // a blocked tap: a square off the head's row and column (or taken) changes nothing and says why
  const line = await dbg(page, 'd.line()');
  const head = line.at(-1);
  const off = [...Array(g * g).keys()].find((i) => !line.includes(i) && Math.floor(i / g) !== Math.floor(head / g) && i % g !== head % g);
  await pathTap(page, off);
  assert.deepEqual(await dbg(page, 'd.line()'), line);
  assert.equal(await dbg(page, 'd.msg()'), 'Pick a square in line with the end');
  // Clear takes the board back to 1
  assert.equal((await page.textContent('.path-again')).trim(), 'Clear');
  await page.click('.path-again');
  assert.equal((await dbg(page, 'd.line()')).length, 1);
  // 5.2: one prompt and one counter (boards)
  assert.match(await page.textContent('#p-prompt'), /^Draw one line from 1 to \d+$/);
  assert.match(await page.textContent('#p-progress'), /^Board 1 of \d+$/);
  // the pause sheet: Resume, Restart, How to play, Leave game (no Give up, no All levels)
  await page.evaluate(() => window.__tilebloom.shell.pause());
  assert.deepEqual(await page.$$eval('#pause .btn', (bs) => bs.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim())), ['Resume', 'Restart', 'How to play', 'Leave game']);
  assert.equal(await page.locator('#pause-giveup').count(), 0);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- Missing Piece (DESIGN-v5 §6.3)
test('Missing Piece at 320×568: options ≥ 92×64, levels 1 and 45 passed by tapping the answer', async () => {
  const page = await openAt(browser, srv.url, [320, 568], FRESH);
  for (const level of [1, 45]) {
    await begin(page, 'piece', level);
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer');
    const r = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const opts = [...document.querySelectorAll('#p-stage .pc-opt')].map(box);
      const cells = [...document.querySelectorAll('#p-stage .pc-cell')].map(box);
      const st = box(document.querySelector('#p-stage'));
      return { w: Math.min(...opts.map((b) => b.width)), h: Math.min(...opts.map((b) => b.height)), n: opts.length, cells: cells.length,
        inside: [...opts, ...cells].every((b) => b.top >= st.top - 1 && b.bottom <= st.bottom + 1 && b.left >= st.left - 1 && b.right <= st.right + 1) };
    });
    assert.equal(r.cells, 9);
    assert.equal(r.n, 6); // 5.1: level 1 is already tier 2, with six options
    assert.ok(r.w >= 92 && r.h >= 64, `level ${level}: options ${r.w.toFixed(1)}×${r.h.toFixed(1)}`);
    assert.ok(r.inside, `level ${level}: grid and options inside the stage`);
    await playTrials(page);
    assert.match(await page.textContent('#r-title'), /^Level complete$/);
    await page.evaluate(() => window.__tilebloom.show('home'));
  }
  noErrors(page);
  await page.context().close();
});

test('Missing Piece: a slip rings the answer and names the rule; the hint removes two options', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await begin(page, 'piece', 12);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer');
  // the hint takes away two wrong tiles, never the answer
  await page.click('#p-hint');
  const gone = await page.evaluate(() => {
    const a = window.__tilebloom.shell.state.handle.debug.trial().answer;
    const g = [...document.querySelectorAll('.pc-opt.pc-gone')].map((b) => +b.dataset.v);
    return { n: g.length, hasAnswer: g.includes(a), disabled: [...document.querySelectorAll('.pc-opt.pc-gone')].every((b) => b.disabled) };
  });
  assert.deepEqual(gone, { n: 2, hasAnswer: false, disabled: true });
  // a wrong tap: the right tile is ringed and the rule is named while the slip shows
  await page.evaluate(() => {
    const a = window.__tilebloom.shell.state.handle.debug.trial().answer;
    [...document.querySelectorAll('.pc-opt:not(.pc-gone)')].find((b) => +b.dataset.v !== a).setAttribute('data-e2e-wrong', '1');
  });
  await tapEl(page, '[data-e2e-wrong]');
  assert.ok(await page.isVisible('.pc-rule'), 'the rule line shows');
  assert.ok((await page.textContent('.pc-rule')).length > 10);
  const [rule, grid] = await page.evaluate(() => ['.pc-rule', '.pc-grid'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; }));
  assert.ok(rule.bottom <= grid.top, 'the rule covers nothing of the pattern');
  assert.equal(await page.locator('.pc-opt.is-answer').count(), 1);
  assert.equal(await dbg(page, 'd.trial().phase'), 'feedback');
  // it stays up for the 2 s slip and is gone with the next grid
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.trial().index === 1, null, { timeout: 6000 });
  assert.equal(await page.isVisible('.pc-rule'), false);
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- Number Chain (DESIGN-v5 §6.4)
test('Number Chain at 320×568: level 1 with buttons and level 30 typed; card text ≥ 48 px', async () => {
  const page = await openAt(browser, srv.url, [320, 568], FRESH);
  for (const level of [1, 30]) {
    await begin(page, 'chain', level);
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'show');
    const fs = await page.evaluate(() => parseFloat(getComputedStyle(window.__tilebloom.shell.state.handle.debug.cardEl()).fontSize));
    assert.ok(fs >= 48, `card text ${fs}px`);
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer', null, { timeout: 20000 });
    const r = await page.evaluate(() => ({ keys: document.querySelectorAll('#p-stage .np-key').length, ans: document.querySelectorAll('#p-stage .chain-opts .ans').length }));
    assert.deepEqual(r, level === 1 ? { keys: 0, ans: 4 } : { keys: 12, ans: 0 });
    await playChain(page);
    assert.match(await page.textContent('#r-title'), /^Level complete$/);
    await page.evaluate(() => window.__tilebloom.show('home'));
  }
  noErrors(page);
  await page.context().close();
});

test('Number Chain: Show again replays the round without losing a heart; Help during the show restarts it', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await begin(page, 'chain', 4); // answer buttons (5.1: typed answers start at level 12)
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer', null, { timeout: 20000 });
  const lives = await dbg(page, 'd.lives()');
  await page.click('#p-hint');
  await page.waitForFunction(() => ['ready', 'show', 'gap'].includes(window.__tilebloom.shell.state.handle.debug.phase()));
  assert.equal(await dbg(page, 'd.round()'), 0, 'the same round');
  assert.equal(await dbg(page, 'd.lives()'), lives, 'no heart lost');
  assert.equal(await page.isDisabled('#p-hint'), true, 'once per level');
  // Help during the show: the round starts again from its start card
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.step() >= 1, null, { timeout: 10000 });
  await tapEl(page, '#p-help');
  await page.waitForSelector('#howto:not(.hidden)');
  await tapEl(page, '#ht-close');
  await page.waitForFunction(() => ['ready', 'show'].includes(window.__tilebloom.shell.state.handle.debug.phase()) && window.__tilebloom.shell.state.handle.debug.step() <= 0, null, { timeout: 3000 });
  assert.equal(await dbg(page, 'd.round()'), 0);
  // a slip replays the chain with the totals shown
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'answer', null, { timeout: 20000 });
  await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; [...document.querySelectorAll('.chain-opts .ans')].find((b) => +b.dataset.v !== d.answer()).setAttribute('data-e2e-wrong', '1'); });
  await tapEl(page, '[data-e2e-wrong]');
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'replay', null, { timeout: 3000 });
  assert.equal(await dbg(page, 'd.lives()'), lives - 1);
  await page.waitForFunction(() => /^= \d+$/.test(document.querySelector('.chain-sub.chain-tot')?.textContent || ''), null, { timeout: 3000 });
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- Number Forge (DESIGN-v5 §6.5)
async function forgeTap(page, what) {
  await page.evaluate((w) => {
    document.querySelectorAll('[data-e2e-t]').forEach((x) => x.removeAttribute('data-e2e-t'));
    const d = window.__tilebloom.shell.state.handle.debug;
    (w.op ? d.opEl(w.op) : d.tileEl(w.i)).setAttribute('data-e2e-t', '1');
  }, what);
  await tapEl(page, '[data-e2e-t]');
}
test('Number Forge at 320×568: tiles ≥ 96×72, levels 1 and 110 solved by tapping the stored joins', async () => {
  const page = await openAt(browser, srv.url, [320, 568], FRESH);
  for (const level of [1, 110]) {
    await begin(page, 'forge', level);
    const r = await page.evaluate(() => {
      const st = document.querySelector('#p-stage').getBoundingClientRect();
      const b = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
      const tiles = b('#p-stage .fg-tile'), ops = b('#p-stage .fg-op'), all = [...tiles, ...ops, ...b('#p-stage .fg-bar .btn'), ...b('#p-stage .fg-target')];
      return { tw: Math.min(...tiles.map((x) => x.width)), th: Math.min(...tiles.map((x) => x.height)), ow: Math.min(...ops.map((x) => x.width)), oh: Math.min(...ops.map((x) => x.height)),
        inside: all.every((x) => x.top >= st.top - 1 && x.bottom <= st.bottom + 1 && x.left >= st.left - 1 && x.right <= st.right + 1),
        tnum: parseFloat(getComputedStyle(document.querySelector('.fg-tnum')).fontSize) };
    });
    assert.ok(r.tw >= 95.5 && r.th >= 71.5, `level ${level}: tiles ${r.tw}×${r.th}`);
    assert.ok(r.ow >= 55.5 && r.oh >= 55.5, `level ${level}: signs ${r.ow}×${r.oh}`);
    assert.ok(r.tnum >= 48, `target ${r.tnum}px`);
    assert.ok(r.inside, `level ${level}: everything inside the stage`);
    const boards = await page.evaluate(() => window.__tilebloom.shell.state.spec.boards.length);
    for (let k = 0; k < boards; k++) {
      await page.waitForFunction((k) => window.__tilebloom.shell.state.handle.debug.board() === k && !document.querySelector('.fg-solved'), k);
      for (const [i, op, j] of await dbg(page, 'd.solution()')) {
        await forgeTap(page, { i });
        await forgeTap(page, { op });
        await forgeTap(page, { i: j });
      }
    }
    await waitResults(page);
    assert.match(await page.textContent('#r-title'), /^Level complete$/);
    await page.evaluate(() => window.__tilebloom.show('home'));
  }
  noErrors(page);
  await page.context().close();
});

test('Number Forge: an illegal join says why and changes nothing; Undo restores; the hint rings two tiles and a sign', async () => {
  const page = await openAt(browser, srv.url, [360, 800], FRESH);
  await begin(page, 'forge', 30);
  const tiles = await dbg(page, 'd.tiles()');
  // a − that goes below 1: the smallest tile minus the largest
  const lo = tiles.indexOf(Math.min(...tiles)), hi = tiles.indexOf(Math.max(...tiles));
  await forgeTap(page, { i: lo });
  await forgeTap(page, { op: '−' });
  await forgeTap(page, { i: hi });
  assert.deepEqual(await dbg(page, 'd.tiles()'), tiles, 'nothing changed');
  assert.equal(await dbg(page, 'd.msg()'), 'That would go below 1');
  // a good join, then Undo
  const [i, op, j] = await dbg(page, 'd.sol(0)');
  await forgeTap(page, { i });
  await forgeTap(page, { op });
  await forgeTap(page, { i: j });
  assert.equal((await dbg(page, 'd.tiles()')).length, tiles.length - 1);
  await page.click('.fg-undo');
  assert.deepEqual(await dbg(page, 'd.tiles()'), tiles, 'Undo restores the tiles');
  // the hint rings two tiles and one sign
  await page.click('#p-hint');
  assert.equal(await page.locator('.fg-tile.fg-hint').count(), 2);
  assert.equal(await page.locator('.fg-op.fg-hint').count(), 1);
  assert.equal(await page.locator(`.fg-op.fg-hint[data-op="${op}"]`).count(), 1);
  // 5.2: Clear (not Start again), one prompt, the boards counter
  assert.equal((await page.textContent('.fg-again')).trim(), 'Clear');
  assert.match(await page.textContent('#p-prompt'), /^(Make the number|Use every tile)$/);
  assert.match(await page.textContent('#p-progress'), /^Board 1 of \d+$/);
  noErrors(page);
  await page.context().close();
});
