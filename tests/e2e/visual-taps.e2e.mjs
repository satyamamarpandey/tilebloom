// Visual tap tests: play every game the way a finger does, on a Pixel 7.
//
// The other e2e suites tap at the game's own logical coordinates (debug.pos, solver indices). That
// hid a real bug: a stray CSS rule (`.ring { transform: rotate(-90deg) }`, fixed in 990377d) froze
// Spin Hunt's rings on screen and drew every number a quarter turn away from the tap logic, while
// all the tests kept passing. Here every tap goes to the centre of the target as it is *drawn*
// (getBoundingClientRect), and for each tap we check that
//   (a) document.elementFromPoint at that point is inside the target,
//   (b) the game accepts the tap (progress advances / tile selected / pair matched),
//   (c) the target is painted: not hidden, opacity > 0.5, a real fill, and its text (or face)
//       contrasts with its own fill (>= 3:1),
//   (d) motion is visible in drawn coordinates: Spin Hunt's rings turn on screen and the drawn
//       token centre equals debug.pos (<= 2 px); Odd Bloom's grid sways; Glow Grid's board turns;
//       a selected Mahjong tile lifts.
// Each game is played through level 1 and a late level (120: every feature on).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, beginGame, dbg, phase, BROWSER } from './harness.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.server.close(); });

const LATE = 120;
const noErrors = (page) => assert.deepEqual(page.errors, [], 'no console/page errors');

// ---------------------------------------------------------------- in-page probe
// Installed as window.__vt. probe(el, opts) measures the drawn target:
//   opts.hit: selector the elementFromPoint result must be inside (closest(hit) === el)
//   opts.fill: element whose own fill is the target's paint (SVG shape: computed fill; HTML: background)
//   opts.text: element whose text colour must contrast with that fill
function installProbe() {
  const parse = (s) => {
    if (!s || s === 'none' || s === 'transparent') return [0, 0, 0, 0];
    let m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
    if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
    m = s.match(/^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
    if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
    // anything else (named colours, other spaces): let the browser resolve it
    const c = document.createElement('canvas').getContext('2d');
    c.fillStyle = '#000'; c.fillStyle = s;
    const v = c.fillStyle;
    if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
    m = v.match(/^rgba\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\)$/);
    return m ? [+m[1], +m[2], +m[3], +m[4]] : null;
  };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const gradientColors = (img) => (img.match(/(rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi) || []).map(parse).filter(Boolean);
  const splitImages = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  // Opaque colours the element's box may show (several when a gradient is underneath).
  const backdrops = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (e instanceof SVGElement && !(e instanceof SVGSVGElement)) continue;
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && gradientColors(cs.backgroundImage).length) {
        // background images paint over the background colour, the first listed on top
        const bg = parse(cs.backgroundColor);
        let cands = [bg && bg[3] >= 1 ? bg : [255, 255, 255, 1]];
        for (const img of splitImages(cs.backgroundImage).reverse()) {
          const cols = gradientColors(img);
          if (cols.length) cands = cands.flatMap((u) => cols.map((c) => over(c, u)));
        }
        return cands.map((base) => layers.reduceRight((acc, l) => over(l, acc), base));
      }
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) layers.push(c);
      if (c && c[3] >= 1) return [layers.reduceRight((acc, l) => over(l, acc), [0, 0, 0, 1])];
    }
    return [layers.reduceRight((acc, l) => over(l, acc), [255, 255, 255, 1])];
  };
  const opacity = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const shown = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
  const isSvgShape = (el) => el instanceof SVGElement && !(el instanceof SVGSVGElement);
  // The colours a fill element paints with: SVG shapes their fill (composited over what is below),
  // HTML elements their background (with the backdrop when translucent).
  const paint = (el) => {
    if (isSvgShape(el)) {
      const f = parse(getComputedStyle(el).fill);
      const under = backdrops(el.ownerSVGElement || el.parentElement);
      return { alpha: f ? f[3] : 0, colors: f ? under.map((u) => over(f, u)) : [], raw: getComputedStyle(el).fill };
    }
    const cs = getComputedStyle(el);
    const own = parse(cs.backgroundColor);
    const grad = cs.backgroundImage !== 'none' && gradientColors(cs.backgroundImage).length;
    return { alpha: grad ? 1 : own ? own[3] : 0, colors: backdrops(el), raw: grad ? cs.backgroundImage : cs.backgroundColor };
  };
  const textColor = (el) => parse(isSvgShape(el) ? getComputedStyle(el).fill : getComputedStyle(el).color);
  window.__vt = {
    parse, ratio, backdrops, paint,
    centre(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; },
    probe(el, { hit, fill = el, text = null, scroll = false } = {}) {
      if (scroll) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const c = this.centre(el);
      const at = document.elementFromPoint(c.x, c.y);
      const out = {
        x: c.x, y: c.y, w: c.w, h: c.h,
        inView: c.x >= 0 && c.y >= 0 && c.x <= innerWidth && c.y <= innerHeight,
        hitOk: !!at && (hit ? at.closest(hit) === el : el.contains(at)),
        at: at ? `${at.tagName.toLowerCase()}.${String(at.className.baseVal ?? at.className).trim().replace(/\s+/g, '.')}` : null,
        shown: shown(el), opacity: +opacity(el).toFixed(3),
      };
      const p = paint(fill);
      out.fillAlpha = +p.alpha.toFixed(3);
      out.fill = p.raw;
      if (text) {
        const tc = textColor(text);
        out.text = isSvgShape(text) ? getComputedStyle(text).fill : getComputedStyle(text).color;
        // against what is directly behind the text: its own box's background for HTML, the shape's fill for SVG
        const bgs = isSvgShape(text) ? p.colors : backdrops(text);
        if (!isSvgShape(text)) out.fill += ` (text box ${getComputedStyle(text).backgroundColor})`;
        out.contrast = tc && bgs.length ? +Math.min(...bgs.map((bg) => ratio(over(tc, bg), bg))).toFixed(2) : 0;
      }
      return out;
    },
  };
}

async function openGame(device = 'Pixel 7') {
  const page = await open(browser, srv.url, device, { seed: { tutorialDone: true, settings: { sound: false, haptics: false } } });
  await page.evaluate(installProbe);
  return page;
}
const tap = (page, p) => page.touchscreen.tap(p.x, p.y);
// Let the screen-enter animation (a fade/slide of the whole screen) finish before measuring.
const settle = (page) => page.evaluate(() => Promise.all([...document.querySelectorAll('.screen:not(.hidden)')].flatMap((s) => s.getAnimations()).map((a) => a.finished.catch(() => {}))));
// Results show a pass as "Next level" on the primary button.
async function assertPassed(page, what) {
  await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
  assert.equal((await page.textContent('#r-next')).trim(), 'Next level', `${what} passed (results: ${await page.textContent('#r-title')})`);
}

// (a) and (c) for one probe result
function assertDrawn(p, what, { contrast = 3, minFill = 0.5 } = {}) {
  assert.ok(p.inView, `${what}: drawn centre (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) is on screen`);
  assert.ok(p.hitOk, `${what}: elementFromPoint at its drawn centre hits ${p.at}, not the target`);
  assert.ok(p.shown && p.opacity > 0.5, `${what}: visible (shown ${p.shown}, opacity ${p.opacity})`);
  assert.ok(p.fillAlpha >= minFill, `${what}: painted fill (${p.fill}, alpha ${p.fillAlpha})`);
  if (contrast && p.contrast != null) assert.ok(p.contrast >= contrast, `${what}: text ${p.text} on ${p.fill} contrast ${p.contrast} < ${contrast}`);
}

// ---------------------------------------------------------------- Spin Hunt
// Drawn centre of a token's disc vs the game's logical position, measured in one synchronous
// evaluate (the game clock only advances between animation frames, so both use the same t).
const spinSample = (page, n) => page.evaluate((n) => {
  const d = window.__tilebloom.shell.state.handle.debug;
  const g = document.querySelector(`#spin-svg .spin-tok.spin-solid[data-n="${n}"]`);
  const c = window.__vt.centre(g.querySelector('.spin-disk'));
  const p = d.pos(n);
  return { x: c.x, y: c.y, lx: p.x, ly: p.y, t: window.__tilebloom.shell.clockNow(), ring: +g.parentNode.getAttribute('class').match(/spin-ring(\d)/)[1] };
}, n);

async function checkSpinMotion(page) {
  // a solid, unfound token on a moving ring (1..3)
  const n = await page.evaluate(() => {
    const d = window.__tilebloom.shell.state.handle.debug;
    const toks = [...document.querySelectorAll('#spin-svg .spin-tok.spin-solid:not(.spin-found)')];
    const t = toks.find((g) => !/spin-ring0/.test(g.parentNode.getAttribute('class')) && +g.dataset.n > d.next()) || toks.find((g) => !/spin-ring0/.test(g.parentNode.getAttribute('class')));
    return t ? +t.dataset.n : null;
  });
  assert.ok(n != null, 'a token on a moving ring');
  const samples = [];
  for (let k = 0; k < 6; k++) { samples.push(await spinSample(page, n)); await page.waitForTimeout(200); }
  for (const s of samples) {
    const err = Math.hypot(s.x - s.lx, s.y - s.ly);
    assert.ok(err <= 2, `spin token ${n} (ring ${s.ring}) drawn at (${s.x.toFixed(1)}, ${s.y.toFixed(1)}) but the game tests taps at (${s.lx.toFixed(1)}, ${s.ly.toFixed(1)}): ${err.toFixed(1)} px apart at t=${s.t.toFixed(0)} ms`);
  }
  const moved = Math.max(...samples.map((s) => Math.hypot(s.x - samples[0].x, s.y - samples[0].y)));
  assert.ok(moved >= 3, `spin token ${n} (ring ${samples[0].ring}) moved only ${moved.toFixed(2)} px on screen in 1 s: the rings do not visibly turn`);
}

// Is a board flip about to start or running? (taps are ignored for 0.4 s every 9 s once flips are on)
const flipSoon = (page) => page.evaluate(() => {
  const s = window.__tilebloom.shell.state.spec;
  const T = window.__tilebloom.shell.clockNow() / 1000;
  return !!(s.f && s.f.flip) && T > 8 && ((T % 9) > 8.75 || (T % 9) < 0.45);
});

async function playSpin(page, level, { coach = false } = {}) {
  if (coach) {
    await page.evaluate(() => { const T = window.__tilebloom; T.shell.openIntro('spin', 1, { coach: true }); T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  } else await beginGame(page, 'spin', level);
  await settle(page);
  await page.waitForTimeout(300);
  if (!coach) await checkSpinMotion(page);
  const N = await page.evaluate(() => window.__tilebloom.shell.state.spec.N);
  for (let guard = 0; guard < 3 * N && (await phase(page)) === 'play'; guard++) {
    while (await flipSoon(page)) await page.waitForTimeout(50);
    const n = await dbg(page, 'd.next()');
    const before = await dbg(page, 'd.found()');
    const p = await page.evaluate((n) => {
      const g = document.querySelector(`#spin-svg .spin-tok.spin-solid[data-n="${n}"]`);
      return window.__vt.probe(g, { hit: '.spin-tok', fill: g.querySelector('.spin-disk'), text: g.querySelector('.spin-num') });
    }, n);
    assertDrawn(p, `spin level ${level} token ${n}`);
    await tap(page, p);
    await page.waitForTimeout(40);
    if ((await phase(page)) !== 'play') break;
    assert.equal(await dbg(page, 'd.found()'), before + 1, `spin level ${level}: tap on the drawn token ${n} was accepted`);
    if (n % 8 === 0 && n < N - 2) await checkSpinMotion(page); // still turning, still aligned, mid-level
  }
  await assertPassed(page, `spin level ${level}`);
}

for (const level of [1, LATE]) {
  test(`Spin Hunt level ${level}: rings turn on screen, numbers drawn where taps land, every tap on a drawn token counts`, async () => {
    const page = await openGame();
    await playSpin(page, level);
    noErrors(page);
    await page.context().close();
  });
}

// Coach mode (the guided first workout of a new install) marks the next token with class
// "spin-next". Before 3.1.0 that class was "coach", which also matched the coach *bubble* rule in
// css/games.css (`.coach { position:absolute; transform:translateX(-50%) … }`): on an SVG <g> the CSS
// transform replaced the translate() attribute, so the coached "1" was drawn ~70 px from where the
// game tested taps. tests/css-scope.test.js guards the same collision statically.
test('Spin Hunt coach mode (first workout): the coached token is drawn where taps land', async (t) => {
  const page = await openGame();
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.openIntro('spin', 1, { coach: true }); T.shell.begin(); });
  await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  await settle(page);
  await page.waitForTimeout(300);
  const s = await spinSample(page, 1);
  const err = Math.hypot(s.x - s.lx, s.y - s.ly);
  const p = await page.evaluate(() => {
    const g = document.querySelector('#spin-svg .spin-tok.spin-solid[data-n="1"]');
    return { ...window.__vt.probe(g, { hit: '.spin-tok', fill: g.querySelector('.spin-disk'), text: g.querySelector('.spin-num') }), coach: g.classList.contains('spin-next'), css: getComputedStyle(g).transform };
  });
  assert.ok(p.coach, 'token 1 is coach-marked');
  await t.test('coached token 1 drawn at its logical position (<= 2 px)', () => {
    assert.ok(err <= 2, `drawn (${s.x.toFixed(1)}, ${s.y.toFixed(1)}) vs logical (${s.lx.toFixed(1)}, ${s.ly.toFixed(1)}): ${err.toFixed(1)} px`);
  });
  await t.test('coached token 1 is hit and painted at its drawn centre', () => assertDrawn(p, 'coached token 1'));
  await tap(page, p);
  await page.waitForTimeout(80);
  const found = await dbg(page, 'd.found()');
  await t.test('a tap on the drawn coached token counts', () => assert.equal(found, 1, 'found after tapping the drawn token 1'));
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- trial games (sum, ink, odd, nextup)
async function checkOddSway(page) {
  const pts = [];
  for (let k = 0; k < 6; k++) {
    pts.push(await page.evaluate(() => {
      const g = document.querySelector('#p-stage .odd-grid .glyph');
      return g ? { ...window.__vt.centre(g), i: window.__tilebloom.shell.state.handle.debug.trial().index } : null;
    }));
    await page.waitForTimeout(150);
  }
  const same = pts.filter((p) => p && p.i === pts[0].i);
  const moved = Math.max(...same.map((p) => Math.hypot(p.x - same[0].x, p.y - same[0].y)));
  assert.ok(moved >= 0.5, `odd: the late-level grid should turn on screen; its corner tile moved ${moved.toFixed(2)} px`);
}

async function playTrials(page, id, level) {
  await beginGame(page, id, level);
  await settle(page);
  const total = await page.evaluate(() => window.__tilebloom.shell.state.spec.trials.length);
  let swayChecked = false;
  for (let guard = 0; guard < 400 && (await phase(page)) === 'play'; guard++) {
    const p = await page.evaluate(([id]) => {
      const d = window.__tilebloom.shell.state.handle.debug;
      const el = d.answerEl();
      if (!el) return null;
      const text = id === 'odd' ? el.querySelector('svg') : id === 'ink' ? (el.querySelector('span') || el) : el;
      const r = window.__vt.probe(el, { hit: id === 'odd' ? '.glyph' : id === 'twin' ? '.tw-opt' : '.ans', fill: el, text: id === 'odd' || id === 'twin' ? null : text });
      if (id === 'odd') {
        // the bloom's own colour against the tile it sits on
        const c = window.__vt.parse(getComputedStyle(el).color);
        r.text = getComputedStyle(el).color;
        r.contrast = +Math.min(...window.__vt.backdrops(el).map((bg) => window.__vt.ratio(c, bg))).toFixed(2);
      }
      r.index = d.trial().index;
      return r;
    }, [id]);
    if (!p) { await page.waitForTimeout(30); continue; }
    if (id === 'odd' && level >= 98 && !swayChecked) {
      swayChecked = true;
      await checkOddSway(page);
      continue; // re-measure: the trial may have moved on
    }
    assertDrawn(p, `${id} level ${level} trial ${p.index + 1} answer`, { minFill: 0.1 });
    if (id === 'twin') assert.ok(p.w >= 136 - 8 && p.h >= 96, `twin option card ${p.w.toFixed(0)}×${p.h.toFixed(0)} px`);
    await tap(page, p);
    await page.waitForFunction((i) => { const d = window.__tilebloom.shell.state.handle?.debug; return !d || d.phase() !== 'answer' || d.trial().index !== i; }, p.index, { timeout: 2000 });
    const tr = await dbg(page, 'd.trial()');
    if (tr) assert.ok(tr.phase === 'feedback' || tr.phase === 'done' || tr.index > p.index, `${id} level ${level} trial ${p.index + 1}: the tap was accepted (${JSON.stringify(tr)})`);
    const good = await page.evaluate(() => !!document.querySelector('#p-stage .trials.fb-good, #p-stage .is-good') || window.__tilebloom.shell.state.phase !== 'play');
    assert.ok(good, `${id} level ${level} trial ${p.index + 1}: answer counted as correct`);
  }
  if (id === 'odd' && level >= 98) assert.ok(swayChecked, 'odd sway checked');
  await assertPassed(page, `${id} level ${level} (${total} trials)`);
}

for (const id of ['sum', 'ink', 'odd', 'nextup', 'twin']) {
  for (const level of [1, LATE]) {
    test(`${id} level ${level}: every answer tapped at its drawn centre, painted and readable`, async () => {
      const page = await openGame();
      await playTrials(page, id, level);
      noErrors(page);
      await page.context().close();
    });
  }
}

// ---------------------------------------------------------------- Glow Grid
async function playGlow(page, level) {
  await beginGame(page, 'glow', level);
  await settle(page);
  const turns = await page.evaluate(() => window.__tilebloom.shell.state.spec.rounds.filter((r) => r.turn).length);
  let sawLit = false, sawTurn = false;
  for (let guard = 0; guard < 2000 && (await phase(page)) === 'play'; guard++) {
    const ph = await dbg(page, 'd.phase()');
    if (ph === 'show' && !sawLit) {
      // lit tiles must stand out from dark ones (non-text contrast >= 3:1)
      const r = await page.evaluate(() => {
        const lit = document.querySelector('#p-stage .glow-cell.glow-lit'), dark = document.querySelector('#p-stage .glow-cell:not(.glow-lit)');
        if (!lit || !dark) return null;
        const a = window.__vt.backdrops(lit), b = window.__vt.backdrops(dark);
        return { ratio: +Math.min(...a.flatMap((x) => b.map((y) => window.__vt.ratio(x, y)))).toFixed(2), lit: getComputedStyle(lit).backgroundColor, dark: getComputedStyle(dark).backgroundColor, op: +getComputedStyle(lit).opacity };
      });
      if (r) {
        sawLit = true;
        assert.ok(r.ratio >= 3 && r.op > 0.5, `glow: lit tile ${r.lit} vs dark tile ${r.dark} contrast ${r.ratio}`);
      }
    }
    if (ph === 'turn' && !sawTurn) {
      // the quarter turn is visible: a corner tile's drawn centre moves during the turn
      const a = await page.evaluate(() => window.__vt.centre(document.querySelector('#p-stage .glow-cell')));
      await page.waitForTimeout(150);
      const b = await page.evaluate(() => (window.__tilebloom.shell.state.handle.debug.phase() === 'turn' ? window.__vt.centre(document.querySelector('#p-stage .glow-cell')) : null));
      if (b) {
        sawTurn = true;
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 3, `glow: the board turn is visible (corner tile moved ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)} px)`);
      }
      continue;
    }
    if (ph !== 'recall') { await page.waitForTimeout(30); continue; }
    const cells = await dbg(page, 'd.pattern()');
    if (!cells.length) { await page.waitForTimeout(30); continue; }
    const i = cells[0];
    const p = await page.evaluate((i) => {
      const el = document.querySelector(`#p-stage .glow-cell[data-i="${i}"]`);
      return window.__vt.probe(el, { hit: '.glow-cell' });
    }, i);
    assertDrawn(p, `glow level ${level} tile ${i}`, { minFill: 0.1 });
    const lives = await dbg(page, 'd.lives()');
    await tap(page, p);
    await page.waitForTimeout(40);
    if ((await phase(page)) !== 'play') break;
    const after = await page.evaluate((i) => ({ good: document.querySelector(`#p-stage .glow-cell[data-i="${i}"]`).classList.contains('glow-good'), lives: window.__tilebloom.shell.state.handle.debug.lives() }), i);
    assert.ok(after.good && after.lives === lives, `glow level ${level}: tap on drawn tile ${i} accepted (${JSON.stringify(after)})`);
  }
  assert.ok(sawLit, 'glow: saw the lit pattern');
  if (turns && level >= 41) assert.ok(sawTurn, 'glow: saw a board turn');
  await assertPassed(page, `glow level ${level}`);
}

for (const level of [1, LATE]) {
  test(`Glow Grid level ${level}: lit tiles visible, the turn is visible, every recall tap on a drawn tile counts`, async () => {
    const page = await openGame();
    await playGlow(page, level);
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- Zen / Number Hunt
// Before 3.1.0 Zen Hunt handled taps on pointerdown and opened the win dialog right away, so the
// click that ended the same tap landed on the dialog: if the last number sat under the "Next level"
// button the dialog was skipped; if it sat outside the card, the backdrop click closed it. Hexes now
// react on click and the dialog ignores a click whose press did not start on it.

async function playHunt(page, level) {
  await page.evaluate((l) => window.__tilebloom.startHunt(l), level);
  await page.waitForSelector('#hunt:not(.hidden)');
  await settle(page);
  await page.waitForTimeout(300);
  const total = await page.evaluate(() => window.__tilebloom.H.puzzle.total);
  for (let n = 1; n <= total; n++) {
    const p = await page.evaluate((n) => {
      const { H } = window.__tilebloom;
      const i = H.puzzle.cells.findIndex((c) => c.n === n);
      const g = document.querySelector(`#hunt-svg .hex[data-i="${i}"]`);
      return window.__vt.probe(g, { hit: '.hex', fill: g.querySelector('polygon'), text: g.querySelector('text'), scroll: true });
    }, n);
    assertDrawn(p, `hunt level ${level} number ${n}`);
    await tap(page, p);
    if (n < total) assert.equal(await page.evaluate(() => window.__tilebloom.H.next), n + 1, `hunt level ${level}: tap on the drawn ${n} accepted`);
  }
  await page.waitForTimeout(300);
  // the win was recorded whatever happened to the dialog afterwards
  assert.ok(await page.evaluate((l) => window.__tilebloom.data.hunt.best[l] > 0 && window.__tilebloom.data.hunt.level > l, level), `hunt level ${level} won`);
  return page.evaluate((l) => ({ open: !document.getElementById('modal').classList.contains('hidden'), title: document.getElementById('m-title').textContent, level: window.__tilebloom.H.level, expected: l }), level);
}

for (const level of [1, LATE]) {
  test(`Zen Hunt level ${level}: every number tapped at its drawn hex, painted and readable`, async (t) => {
    const page = await openGame();
    const dlg = await playHunt(page, level);
    await t.test('the win dialog is still up after the last tap', () => {
      assert.ok(dlg.open && /All found/.test(dlg.title) && dlg.level === dlg.expected, `after the last tap: ${JSON.stringify(dlg)}`);
    });
    noErrors(page);
    await page.context().close();
  });
}

// A zoomed board is bigger than the screen: a pan hint says so, and dragging the board scrolls it
// without counting as a mistake (taps are handled on click, which a drag never produces).
test('Zen Hunt zoomed board: pan hint shows, a drag pans without a mistake and hides the hint', async () => {
  const page = await openGame();
  await page.evaluate(() => window.__tilebloom.startHunt(120));
  await page.waitForSelector('#hunt:not(.hidden)');
  await settle(page);
  await page.waitForTimeout(400);
  const zoomed = await page.evaluate(() => document.getElementById('hunt-wrap').classList.contains('zoomed'));
  assert.ok(zoomed, 'level 120 opens zoomed on a Pixel 7');
  const hint = await page.evaluate(() => {
    const h = document.getElementById('hunt-pan'), w = document.getElementById('hunt-wrap').getBoundingClientRect();
    const r = h.getBoundingClientRect();
    return { shown: !h.hidden && r.width > 0, text: h.textContent.trim(), inside: r.left >= w.left && r.right <= w.right && r.top >= w.top && r.bottom <= w.bottom };
  });
  assert.ok(hint.shown && /Drag/.test(hint.text) && hint.inside, `pan hint over the board: ${JSON.stringify(hint)}`);
  const before = await page.evaluate(() => ({ x: document.getElementById('hunt-wrap').scrollLeft, y: document.getElementById('hunt-wrap').scrollTop }));
  if (BROWSER !== 'chromium') { await page.context().close(); return; } // the touch drag below needs CDP (Chromium only)
  const cdp = await page.context().newCDPSession(page);
  // a finger drag that starts on a hex which is not the next number (old code: a mistake)
  const start = await page.evaluate(() => {
    const { H } = window.__tilebloom;
    const w = document.getElementById('hunt-wrap').getBoundingClientRect();
    const g = [...document.querySelectorAll('#hunt-svg .hex')].find((e) => {
      const r = e.getBoundingClientRect();
      return H.puzzle.cells[+e.dataset.i].n !== H.next && r.left > w.left + w.width * 0.55 && r.right < w.right - 10 && r.top > w.top + w.height * 0.55 && r.bottom < w.bottom - 10;
    });
    const r = g.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x, y: start.y }] });
  for (let k = 1; k <= 8; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x - 16 * k, y: start.y - 10 * k }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ x: document.getElementById('hunt-wrap').scrollLeft, y: document.getElementById('hunt-wrap').scrollTop, mistakes: window.__tilebloom.H.mistakes, hint: !document.getElementById('hunt-pan').hidden }));
  assert.ok(Math.abs(after.x - before.x) + Math.abs(after.y - before.y) > 40, `the drag scrolled the board (${JSON.stringify(before)} -> ${JSON.stringify(after)})`);
  assert.equal(after.mistakes, 0, 'a drag is not a mistake');
  assert.equal(after.hint, false, 'the hint hides after the first drag');
  noErrors(page);
  await page.context().close();
});

// ---------------------------------------------------------------- Mahjong
const tileProbe = (page, i) => page.evaluate((i) => {
  const el = document.querySelector(`#board .tile[data-i="${i}"]`);
  const wrap = document.getElementById('board-wrap').getBoundingClientRect();
  let r = el.getBoundingClientRect();
  if (r.left < wrap.left || r.right > wrap.right || r.top < wrap.top || r.bottom > wrap.bottom) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const p = window.__vt.probe(el, { hit: '.tile' });
  // the face drawing must stand out from the tile: its darkest stroke/fill vs the tile's colours
  const svg = el.querySelector('svg');
  const sr = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
  r = el.getBoundingClientRect();
  const inks = svg ? [...svg.querySelectorAll('*')].flatMap((s) => [s.getAttribute('fill'), s.getAttribute('stroke')]).filter((c) => c && c !== 'none').map(window.__vt.parse).filter(Boolean) : [];
  const bgs = window.__vt.backdrops(el);
  p.face = { area: (sr.width * sr.height) / (r.width * r.height), opacity: svg ? +getComputedStyle(svg).opacity : 0, display: svg ? getComputedStyle(svg).display : 'none' };
  p.contrast = inks.length ? +Math.max(...inks.map((c) => Math.min(...bgs.map((b) => window.__vt.ratio(c, b))))).toFixed(2) : 0;
  p.text = 'face ink';
  p.top = r.top;
  return p;
}, i);

async function playMahjong(page, level) {
  await page.evaluate((l) => { window.__tilebloom.data.saved = null; window.__tilebloom.startMahjong('level', { level: l }); }, level);
  await page.waitForSelector('#game:not(.hidden)');
  await settle(page);
  await page.waitForTimeout(300);
  if (await page.isVisible('#modal')) { // boss / new-feature intro: tap its button like a player
    const box = await page.locator('#m-actions .btn.primary').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('#modal', { state: 'hidden' });
  }
  let liftChecked = false;
  for (let guard = 0; guard < 200; guard++) {
    const m = await page.evaluate(() => { const g = window.__tilebloom.G.game; return g.isWon() ? null : (g.solveFirstMove(4000, 2000) || g.matches()[0]); });
    if (!m) break;
    const rem = await page.evaluate(() => window.__tilebloom.G.game.remaining);
    const a = await tileProbe(page, m[0]);
    assertDrawn(a, `mahjong level ${level} tile ${m[0]}`);
    assert.ok(a.face.display !== 'none' && a.face.opacity > 0.5 && a.face.area > 0.5, `mahjong tile ${m[0]} face drawn: ${JSON.stringify(a.face)}`);
    await tap(page, a);
    assert.equal(await page.evaluate(() => window.__tilebloom.G.sel), m[0], `mahjong level ${level}: tap on drawn tile ${m[0]} selects it`);
    if (!liftChecked) {
      // the selection is visible: the tile lifts on screen
      // wait for the lift transition rather than sampling mid-animation on a slow runner
      await page.waitForFunction(([i, top]) => document.querySelector(`#board .tile[data-i="${i}"]`).getBoundingClientRect().top < top - 1, [m[0], a.top], { timeout: 3000 }).catch(() => {});
      const lifted = await page.evaluate((i) => document.querySelector(`#board .tile[data-i="${i}"]`).getBoundingClientRect().top, m[0]);
      assert.ok(lifted < a.top - 1, `mahjong: selected tile lifts on screen (${a.top.toFixed(1)} -> ${lifted.toFixed(1)})`);
      liftChecked = true;
    }
    const b = await tileProbe(page, m[1]);
    assertDrawn(b, `mahjong level ${level} tile ${m[1]}`);
    await tap(page, b);
    assert.equal(await page.evaluate(() => window.__tilebloom.G.game.remaining), rem - 2, `mahjong level ${level}: pair ${m} matched`);
  }
  await page.waitForSelector('#modal:not(.hidden)');
  assert.equal(await page.evaluate(() => window.__tilebloom.G.game.isWon()), true);
}

for (const level of [1, LATE]) {
  test(`Mahjong level ${level}: every tile tapped at its drawn centre, painted, face readable; the board is won`, async () => {
    const page = await openGame();
    await playMahjong(page, level);
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- 3.3: Word Vine
// Type the answer by tapping tray keys at their drawn centres; Check at its drawn centre.
async function vineType(page, word, what) {
  for (let i = 0; i < word.length; i++) {
    const filled = await page.evaluate((i) => (window.__tilebloom.shell.state.handle.debug.slotEl(i).textContent || '').trim(), i);
    if (filled) continue; // a starting hint or a root carried up
    const before = await dbg(page, 'd.row()');
    const p = await page.evaluate((c) => {
      const el = window.__tilebloom.shell.state.handle.debug.keyEl(c);
      return window.__vt.probe(el, { hit: '.vine-key', fill: el, text: el });
    }, word[i]);
    assertDrawn(p, `${what}: key ${word[i]}`);
    assert.ok(p.w >= 40 && p.h >= 40, `${what}: key ${word[i]} is ${p.w.toFixed(0)}×${p.h.toFixed(0)} px`);
    await tap(page, p);
    await page.waitForFunction((b) => window.__tilebloom.shell.state.handle.debug.row() !== b, before, { timeout: 2000 });
  }
  assert.equal((await dbg(page, 'd.row()')).toLowerCase(), word, `${what}: the slots spell ${word}`);
}
async function vineCheck(page, what) {
  const p = await page.evaluate(() => { const el = window.__tilebloom.shell.state.handle.debug.checkEl(); return window.__vt.probe(el, { hit: '.vine-check', fill: el, text: el }); });
  assertDrawn(p, `${what}: Check`, { minFill: 0.1 });
  await tap(page, p);
}

for (const level of [1, LATE]) {
  test(`Word Vine level ${level}: tray keys and Check tapped where drawn; rooted letters readable`, async () => {
    const page = await openGame();
    await beginGame(page, 'vine', level);
    await settle(page);
    const answer = await dbg(page, 'd.answer()');
    if (level === LATE) {
      // a non-word costs no guess (real words only from level 10)
      const junk = await page.evaluate(async (answer) => {
        const { isWord } = await import('./js/words/valid.js');
        const tray = window.__tilebloom.shell.state.handle.debug.tray();
        for (let k = 0; k < 500; k++) {
          let w = '';
          for (let i = 0; i < answer.length; i++) w += tray[(k * 7 + i * 3 + i * i) % tray.length];
          if (!isWord(w)) return w;
        }
        return null;
      }, answer);
      assert.ok(junk, 'a non-word from the tray');
      // clear any prefilled letters first so the junk word fits
      await vineType(page, junk, `vine ${level} non-word`);
      const used0 = await dbg(page, 'd.used()');
      await vineCheck(page, `vine ${level} non-word`);
      await page.waitForTimeout(400);
      assert.equal(await dbg(page, 'd.used()'), used0, 'a non-word used no guess');
      for (let k = 0; k < answer.length; k++) {
        const del = await page.evaluate(() => window.__vt.probe(window.__tilebloom.shell.state.handle.debug.delEl(), { hit: '.vine-del' }));
        if (!(await dbg(page, 'd.row()'))) break;
        await tap(page, del);
        await page.waitForTimeout(40);
      }
    }
    await vineType(page, answer, `vine ${level}`);
    await vineCheck(page, `vine ${level}`);
    const roots = await page.evaluate(() => [...document.querySelectorAll('#p-stage .vine-slot.mk-root, #p-stage .vine-leaf.mk-root')].map((el) => window.__vt.probe(el, { fill: el, text: el })));
    assert.ok(roots.length >= answer.length, `rooted slots after the win (${roots.length})`);
    for (const r of roots.slice(-answer.length)) {
      assert.ok(r.fillAlpha >= 0.9, `rooted fill ${r.fill}`);
      assert.ok(r.contrast >= 4.5, `rooted letter ${r.text} on ${r.fill}: ${r.contrast}`);
    }
    await assertPassed(page, `vine level ${level}`);
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- 3.3: Letter Drift
for (const level of [1, LATE]) {
  test(`Letter Drift level ${level}: bobbing tiles tapped where drawn, in solution order`, async () => {
    const page = await openGame();
    await page.evaluate(() => { window.__tilebloom.data.settings.reduceMotion = false; });
    await beginGame(page, 'drift', level);
    await settle(page);
    // the tiles bob on screen (inner face moves; the button's box stays put)
    const a = await page.evaluate(() => { const s = document.querySelector('#p-stage .drift-tile span'); return window.__vt.centre(s); });
    await page.waitForTimeout(500);
    const b = await page.evaluate(() => { const s = document.querySelector('#p-stage .drift-tile span'); return window.__vt.centre(s); });
    assert.ok(Math.abs(a.y - b.y) >= 0.5, `a tile face moves between frames (${a.y.toFixed(1)} -> ${b.y.toFixed(1)})`);
    for (let guard = 0; guard < 200 && (await phase(page)) === 'play'; guard++) {
      const p = await page.evaluate(() => {
        const d = window.__tilebloom.shell.state.handle.debug;
        const el = d.answerEl();
        if (!el || !el.classList.contains('drift-tile')) return null;
        const r = window.__vt.probe(el, { hit: '.drift-tile', fill: el.querySelector('span'), text: el.querySelector('span') });
        r.word = d.word();
        r.index = d.trial().index;
        return r;
      });
      if (!p) { await page.waitForTimeout(40); continue; }
      assertDrawn(p, `drift level ${level} trial ${p.index + 1} tile`, { contrast: 4.5 });
      assert.ok(p.w >= 52 && p.h >= 52, `tile ${p.w}×${p.h}`);
      await tap(page, p);
      await page.waitForFunction(([w, i]) => { const d = window.__tilebloom.shell.state.handle?.debug; return !d || d.word() !== w || d.trial().index !== i; }, [p.word, p.index], { timeout: 2000 });
    }
    await assertPassed(page, `drift level ${level}`);
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- 3.3: Stepping Stones
// The lit order is read from the DOM (class changes), not from debug.
const watchStones = (page) => page.evaluate(() => {
  const pond = document.querySelector('#p-stage .stones-pond');
  window.__lit = [];
  window.__pos0 = null;
  const obs = new MutationObserver((ms) => {
    for (const m of ms) {
      const el = m.target;
      if (el.classList.contains('st-lit') && !el.classList.contains('st-replay') && window.__lit.at(-1) !== +el.dataset.i) {
        if (!window.__pos0) window.__pos0 = [...pond.querySelectorAll('.stone')].map((s) => window.__vt.centre(s));
        window.__lit.push(+el.dataset.i);
      }
    }
  });
  obs.observe(pond, { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.__stonesObs = obs;
});

for (const level of [1, LATE]) {
  test(`Stepping Stones level ${level}: the lit path, read from the screen, tapped back where drawn`, async () => {
    const page = await openGame();
    await beginGame(page, 'stones', level);
    await settle(page);
    await watchStones(page);
    const R = await page.evaluate(() => window.__tilebloom.shell.state.spec.rounds.length);
    let moved = false;
    for (let round = 0; round < R && (await phase(page)) === 'play'; round++) {
      await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.phase() === 'recall', null, { timeout: 30000 });
      const info = await page.evaluate(() => {
        const pond = document.querySelector('#p-stage .stones-pond');
        const now = [...pond.querySelectorAll('.stone')].map((s) => window.__vt.centre(s));
        const shift = window.__pos0 ? Math.max(...now.map((c, i) => Math.hypot(c.x - window.__pos0[i].x, c.y - window.__pos0[i].y))) : 0;
        const out = { lit: window.__lit.slice(), reverse: /reverse/.test(document.getElementById('p-prompt').textContent), shift };
        window.__lit = []; window.__pos0 = null;
        return out;
      });
      if (info.shift > 20) moved = true;
      const order = info.reverse ? info.lit.slice().reverse() : info.lit;
      assert.deepEqual(order, await dbg(page, 'd.want()'), `stones level ${level} round ${round + 1}: the path read from the screen`);
      for (const i of order) {
        const p = await page.evaluate((i) => { const el = window.__tilebloom.shell.state.handle.debug.stoneEl(i); return window.__vt.probe(el, { hit: '.stone', fill: el }); }, i);
        assertDrawn(p, `stones level ${level} round ${round + 1} stone ${i + 1}`, { minFill: 0.1 });
        assert.ok(p.w >= 52, `stone ${p.w.toFixed(0)} px`);
        const left = (await dbg(page, 'd.want()')).length;
        await tap(page, p);
        await page.waitForFunction((n) => { const d = window.__tilebloom.shell.state.handle?.debug; return !d || d.want().length < n; }, left, { timeout: 2000 });
      }
    }
    if (level === LATE) assert.ok(moved, 'the stones drifted after the show and the taps at their new places counted');
    await assertPassed(page, `stones level ${level}`);
    noErrors(page);
    await page.context().close();
  });
}

// ---------------------------------------------------------------- 3.3: a fail in each new game
test('new games fail cleanly: Word Vine time out, Letter Drift three timeouts, Stepping Stones three slips, Twin Turn three wrong taps', async () => {
  const page = await openGame();
  const failed = async (what) => {
    await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
    assert.equal((await page.textContent('#r-next')).trim(), 'Try again', `${what} failed`);
    assert.ok((await page.textContent('#r-tip')).trim().length > 0, `${what}: the results tip line`);
  };
  await beginGame(page, 'vine', 5);
  await dbg(page, 'd.setTimeLeft(50)');
  await failed('vine');
  await beginGame(page, 'drift', 5);
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug?.phase() === 'answer', null, { timeout: 5000 });
    await dbg(page, 'd.expire()');
    await page.waitForTimeout(800);
  }
  await failed('drift');
  await beginGame(page, 'stones', 5);
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug?.phase() === 'recall', null, { timeout: 30000 });
    const wrong = await page.evaluate(() => { const d = window.__tilebloom.shell.state.handle.debug; const w = d.want()[0]; return w === 0 ? 1 : 0; });
    const p = await page.evaluate((i) => window.__vt.probe(window.__tilebloom.shell.state.handle.debug.stoneEl(i), { hit: '.stone' }), wrong);
    await tap(page, p);
  }
  await failed('stones');
  await beginGame(page, 'twin', 5);
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => window.__tilebloom.shell.state.handle?.debug?.phase() === 'answer', null, { timeout: 5000 });
    const p = await page.evaluate(() => {
      const d = window.__tilebloom.shell.state.handle.debug;
      const right = d.trial().answer;
      const el = document.querySelector(`#p-stage .tw-opt[data-v="${right === 0 ? 1 : 0}"]`);
      return window.__vt.probe(el, { hit: '.tw-opt' });
    });
    await tap(page, p);
    await page.waitForTimeout(800);
  }
  await failed('twin');
  noErrors(page);
  await page.context().close();
});
