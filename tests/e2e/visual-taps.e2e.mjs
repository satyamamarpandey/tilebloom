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
//       Letter Lock's dials show their marks.
// Each game is played through level 1 and a late level (120: most features on).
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
        // a translucent background colour shows what is below it (white at the root)
        let cands = bg && bg[3] >= 1 ? [bg] : (e.parentElement ? backdrops(e.parentElement) : [[255, 255, 255, 1]]).map((u) => (bg && bg[3] > 0 ? over(bg, u) : u));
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
  return { x: c.x, y: c.y, lx: p.x, ly: p.y, t: window.__tilebloom.shell.clockNow(), ring: +((g.parentNode.getAttribute('class') || '').match(/spin-ring(\d)/) || [0, -1])[1] };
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
    await page.evaluate(() => { const T = window.__tilebloom; T.shell.openIntro('spin', 1, { coach: true }); T.howto.close(true); T.shell.begin(); });
    await page.waitForFunction(() => window.__tilebloom.shell.state.phase === 'play');
  } else await beginGame(page, 'spin', level);
  await settle(page);
  await page.waitForTimeout(300);
  if (!coach) await checkSpinMotion(page);
  const { N, down, swap } = await page.evaluate(() => { const s = window.__tilebloom.shell.state.spec; return { N: s.N, down: !!s.f.down, swap: !!s.f.swap }; });
  let sawSwap = false;
  for (let guard = 0; guard < 3 * N && (await phase(page)) === 'play'; guard++) {
    while (await flipSoon(page)) await page.waitForTimeout(50);
    // swaps (e ≥ 110): tap a token right after a swap ends, at its new drawn place
    let swapped = false;
    while ((await dbg(page, 'd.moving().length')) > 0) { swapped = true; await page.waitForTimeout(20); }
    if (swapped) sawSwap = true;
    const n = await dbg(page, 'd.next()');
    if (guard === 0 && down) assert.equal(n, N, `spin level ${level}: a count-down level takes ${N} first`);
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
  return { down, swap, sawSwap };
}

for (const level of [1, 33, 60, LATE]) {
  test(`Spin Hunt level ${level}: rings turn on screen, numbers drawn where taps land, every tap on a drawn token counts`, async () => {
    const page = await openGame();
    const r = await playSpin(page, level);
    if (level === 33) assert.ok(r.down, 'level 33 counts down');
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
  await page.evaluate(() => { const T = window.__tilebloom; T.shell.openIntro('spin', 1, { coach: true }); T.howto.close(true); T.shell.begin(); });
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
  let swayChecked = false, sawTyped = false;
  for (let guard = 0; guard < 2000 && (await phase(page)) === 'play'; guard++) {
    const p = await page.evaluate(([id]) => {
      const d = window.__tilebloom.shell.state.handle.debug;
      const el = d.answerEl();
      if (!el) return null;
      const text = id === 'odd' ? el.querySelector('svg') : id === 'ink' ? (el.querySelector('span') || el) : el;
      const r = window.__vt.probe(el, { hit: id === 'odd' ? '.glyph' : id === 'twin' ? '.tw-opt' : el.matches('.np-key') ? '.np-key' : '.ans', fill: el, text: id === 'odd' || id === 'twin' ? null : text });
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
    // Math Rush typed answers (tier 8+): the digits through the number pad at its drawn keys, then OK
    const typed = id === 'sum' && await page.evaluate((i) => !!window.__tilebloom.shell.state.spec.trials[i].typed, p.index);
    if (typed) {
      sawTyped = true;
      const ans = String(await dbg(page, 'd.trial().answer'));
      for (const dg of ans) {
        const k = await page.evaluate((dg) => { const el = document.querySelector(`#p-stage .np-key[data-k="${dg}"]`); return window.__vt.probe(el, { hit: '.np-key', fill: el, text: el }); }, dg);
        assertDrawn(k, `sum level ${level} pad key ${dg}`, { minFill: 0.1 });
        assert.ok(k.w >= 44 && k.h >= 44, `pad key ${k.w.toFixed(0)}×${k.h.toFixed(0)}`);
        await tap(page, k);
        await page.waitForTimeout(30);
      }
    }
    await tap(page, p);
    await page.waitForFunction((i) => { const d = window.__tilebloom.shell.state.handle?.debug; return !d || d.phase() !== 'answer' || d.trial().index !== i; }, p.index, { timeout: 2000 });
    const tr = await dbg(page, 'd.trial()');
    if (tr) assert.ok(tr.phase === 'feedback' || tr.phase === 'done' || tr.index > p.index, `${id} level ${level} trial ${p.index + 1}: the tap was accepted (${JSON.stringify(tr)})`);
    const good = await page.evaluate(() => !!document.querySelector('#p-stage .trials.fb-good, #p-stage .is-good') || window.__tilebloom.shell.state.phase !== 'play');
    assert.ok(good, `${id} level ${level} trial ${p.index + 1}: answer counted as correct`);
  }
  if (id === 'odd' && level >= 98) assert.ok(swayChecked, 'odd sway checked');
  if (id === 'sum' && level >= 100) assert.ok(sawTyped, 'sum: typed answers at a late level');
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
  let sawLit = false, sawTurn = false, sawMove = false, ringTried = false;
  const litSeen = {}, checkedRound = new Set();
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
    if (ph === 'show') {
      // read the lit set from the screen (split rounds show it in two halves)
      const r = await page.evaluate(() => ({ round: window.__tilebloom.shell.state.handle.debug.round(), lit: [...document.querySelectorAll('#p-stage .glow-cell.glow-lit')].map((c) => +c.dataset.i) }));
      litSeen[r.round] = [...new Set([...(litSeen[r.round] || []), ...r.lit])];
    }
    if (ph !== 'recall') { await page.waitForTimeout(30); continue; }
    const round = await dbg(page, 'd.round()');
    if (!checkedRound.has(round)) {
      // after a turn and/or mirror the tiles to tap are the ones seen lit, moved the same way
      checkedRound.add(round);
      const want = await page.evaluate(async ([seen, round]) => {
        const { moveIndex } = await import('./js/games/glow.js');
        const s = window.__tilebloom.shell.state.spec;
        return seen.map((i) => moveIndex(i, s.g, s.rounds[round])).sort((a, b) => a - b);
      }, [litSeen[round] || [], round]);
      const pat = (await dbg(page, 'd.pattern()')).slice().sort((a, b) => a - b);
      assert.deepEqual(pat, want, `glow level ${level} round ${round + 1}: the tiles to tap are the lit ones seen on screen, moved`);
      const rd = await page.evaluate((round) => window.__tilebloom.shell.state.spec.rounds[round], round);
      if (rd.turn || rd.mirror) sawMove = true;
      // a ring tile (the second kind of light) is not to be tapped: it costs a life
      const rings = await dbg(page, 'd.rings()');
      if (rings.length && !ringTried) {
        ringTried = true;
        const lives0 = await dbg(page, 'd.lives()');
        const rp = await page.evaluate((i) => window.__vt.probe(document.querySelector(`#p-stage .glow-cell[data-i="${i}"]`), { hit: '.glow-cell' }), rings[0]);
        await tap(page, rp);
        await page.waitForTimeout(60);
        assert.equal(await dbg(page, 'd.lives()'), lives0 - 1, `glow level ${level}: a tap on a ring tile is rejected`);
      }
    }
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
  if (turns && level >= 41) assert.ok(sawTurn && sawMove, 'glow: saw a board turn');
  if (level >= 60) assert.ok(ringTried, 'glow: a ring tile was tried');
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

// ---------------------------------------------------------------- Letter Lock (DESIGN-v4 §6.1)
// The keyboard is drawn by the game (no system keyboard): every letter is typed by tapping the
// key's drawn centre. A non-word shakes the row and uses no guess; a real word paints the dials.
async function keyProbe(page, c) {
  return page.evaluate((c) => {
    const d = window.__tilebloom.shell.state.handle.debug;
    const el = c === 'enter' ? d.enterEl() : c === 'del' ? d.delEl() : d.keyEl(c);
    return window.__vt.probe(el, { hit: '.lock-key', fill: el.querySelector('span') || el, text: c.length === 1 ? (el.querySelector('span') || el) : null });
  }, c);
}
async function lockType(page, word, what) {
  for (let i = 0; i < word.length; i++) {
    const shown = await dbg(page, '(d.dialEl(d.used(), a).querySelector("b").textContent || "").toLowerCase()', i);
    if (shown) continue; // a hint letter
    const p = await keyProbe(page, word[i]);
    assertDrawn(p, `${what}: key ${word[i]}`, { minFill: 0.1 });
    await tap(page, p);
    await page.waitForFunction(([i, c]) => (window.__tilebloom.shell.state.handle.debug.dialEl(window.__tilebloom.shell.state.handle.debug.used(), i).querySelector('b').textContent || '').toLowerCase() === c, [i, word[i]], { timeout: 2000 });
  }
}
async function lockEnter(page, what) {
  const p = await keyProbe(page, 'enter');
  assertDrawn(p, `${what}: Enter`, { minFill: 0.1, contrast: 0 });
  await tap(page, p);
}
async function lockClear(page, len) {
  for (let k = 0; k < len; k++) {
    await tap(page, await keyProbe(page, 'del'));
    await page.waitForTimeout(30);
  }
}

async function playLetterLock(page, level, what) {
  await beginGame(page, 'vine', level);
  await settle(page);
  await page.waitForTimeout(200);
  // the keyboard: big enough, no overlaps, every key hit at its own centre
  const kb = await page.evaluate(() => {
    const keys = [...document.querySelectorAll('#p-stage .lock-key')];
    const rs = keys.map((k) => k.getBoundingClientRect());
    let overlap = null;
    for (let i = 0; i < rs.length && !overlap; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) { overlap = [keys[i].dataset.k, keys[j].dataset.k]; break; }
    }
    const miss = keys.filter((k, i) => { const r = rs[i]; const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !at || at.closest('.lock-key') !== k; }).map((k) => k.dataset.k);
    return { n: keys.length, minW: Math.min(...rs.map((r) => r.width)), minH: Math.min(...rs.map((r) => r.height)), overlap, miss, inputs: document.querySelectorAll('#p-stage input, #p-stage textarea, #p-stage [contenteditable]').length };
  });
  assert.equal(kb.n, 28, `${what}: 26 letters + Enter + Delete`);
  assert.ok(kb.minH >= 48 && kb.minW >= 26, `${what}: keys at least 26×48 (${kb.minW.toFixed(1)}×${kb.minH.toFixed(1)})`);
  assert.equal(kb.overlap, null, `${what}: keys overlap ${kb.overlap}`);
  assert.deepEqual(kb.miss, [], `${what}: keys hit at their drawn centres`);
  assert.equal(kb.inputs, 0, `${what}: no text input (the system keyboard never opens)`);
  const answer = await dbg(page, 'd.answer()');
  // a non-word is rejected and uses no guess
  const junk = await page.evaluate(async (answer) => {
    const { isGuess } = await import('./js/words/guess.js');
    for (const c of 'qxzjvkw') { const w = answer[0] + c.repeat(answer.length - 1); if (!isGuess(w)) return w; }
    return null;
  }, answer);
  await lockType(page, junk, `${what} non-word`);
  await lockEnter(page, `${what} non-word`);
  await page.waitForTimeout(300);
  assert.equal(await dbg(page, 'd.used()'), 0, `${what}: a non-word used no guess`);
  await lockClear(page, answer.length);
  // a real word that is not the answer: accepted, and its dials are painted with their marks
  const other = await page.evaluate(async (answer) => {
    const { answersOf } = await import('./js/words/answers.js');
    return answersOf(answer.length).find((w) => w !== answer && w[0] === answer[0]) || null;
  }, answer);
  assert.ok(other, `${what}: a second word`);
  await lockType(page, other, `${what} guess 1`);
  await lockEnter(page, `${what} guess 1`);
  await page.waitForFunction(() => window.__tilebloom.shell.state.handle.debug.used() === 1, null, { timeout: 2000 });
  await page.waitForTimeout(answer.length * 120 + 500); // the dial turn
  const dials = await page.evaluate((len) => {
    const d = window.__tilebloom.shell.state.handle.debug;
    return Array.from({ length: len }, (_, i) => { const el = d.dialEl(0, i); return { cls: el.className, ...window.__vt.probe(el, { fill: el, text: el.querySelector('b') }) }; });
  }, answer.length);
  for (const [i, dl] of dials.entries()) {
    assert.match(dl.cls, /mk-(lock|close|out)/, `${what}: dial ${i} marked`);
    assert.ok(dl.contrast >= 3, `${what}: dial ${i} letter ${dl.text} on ${dl.fill}: ${dl.contrast}`);
  }
  assert.ok(!(await page.evaluate(() => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName); })), 'no focused input');
  await lockType(page, answer, `${what} answer`);
  await lockEnter(page, `${what} answer`);
  await assertPassed(page, what);
}

for (const level of [1, LATE]) {
  test(`Letter Lock level ${level}: keys tapped at their drawn centres, non-words rejected, dials painted`, async () => {
    const page = await openGame();
    await playLetterLock(page, level, `lock level ${level}`);
    noErrors(page);
    await page.context().close();
  });
}
test('Letter Lock at 320×568: the same, on the smallest phone', async () => {
  const { openAt } = await import('./harness.mjs');
  const page = await openAt(browser, srv.url, [320, 568], { tutorialDone: true, settings: { sound: false, haptics: false } });
  await page.evaluate(installProbe);
  for (const level of [1, LATE]) await playLetterLock(page, level, `lock level ${level} at 320×568`);
  noErrors(page);
  await page.context().close();
});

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
test('new games fail cleanly: Letter Lock time out, Letter Drift three timeouts, Stepping Stones three slips, Twin Turn three wrong taps', async () => {
  const page = await openGame();
  const failed = async (what) => {
    await page.waitForSelector('#results:not(.hidden)', { timeout: 30000 });
    assert.equal((await page.textContent('#r-next')).trim(), 'Try again', `${what} failed`);
    assert.ok((await page.textContent('#r-line')).trim().length > 0, `${what}: the results line`);
  };
  // on the clock (5.1: every save plays Timed unless No timer is on): run Letter Lock's clock out
  await page.evaluate(() => { window.__tilebloom.data.v3.prefs.clock = 'on'; });
  await beginGame(page, 'vine', 26);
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
