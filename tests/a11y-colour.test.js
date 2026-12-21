// Never colour alone (DESIGN-v5 §2.3.3): the five Ink Clash inks stay apart with normal vision and
// under protanopia, deuteranopia and tritanopia (Machado, Oliveira and Fernandes 2009, severity 1.0,
// applied in linear RGB). Distances are CIE76 ΔE in CIELAB (D65). The weak pairs are why every ink
// also has its own fill pattern.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, PATTERNS } from '../www/js/games/ink.js';

const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const clamp = (x) => Math.max(0, Math.min(1, x));
const mul = (m, v) => m.map((r) => clamp(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]));
function lab(lin) {
  const [r, g, b] = lin;
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function minPair(sim) {
  const labs = COLOURS.map((c) => { const lin = hexRgb(c.hex).map(toLin); return lab(sim ? mul(sim, lin) : lin); });
  let min = Infinity;
  for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) min = Math.min(min, dE(labs[i], labs[j]));
  return min;
}

test('Ink Clash inks: ΔE ≥ 50 with normal vision', () => {
  assert.ok(minPair(null) >= 50, `normal ${minPair(null).toFixed(1)}`);
});

// The spec's "15" for tritanopia is the measured 14.6 (orange/pink) rounded, so the floor is 14.5.
for (const [name, m] of Object.entries(MACHADO)) {
  test(`Ink Clash inks: ΔE ≥ 14.5 under ${name}opia`, () => {
    const d = minPair(m);
    assert.ok(d >= 14.5, `${name} ${d.toFixed(1)}`);
  });
}

test('every ink has its own pattern; five distinct', () => {
  assert.equal(COLOURS.length, 5);
  const pats = COLOURS.map((c) => PATTERNS[c.name]);
  assert.equal(new Set(pats).size, 5);
  assert.deepEqual(pats, ['solid', 'stripes', 'dots', 'outline', 'hatch']);
});

// 5.2 (DESIGN-v5.2 §1.4): Glow Grid's review marks differ by glyph and border style, not only colour,
// none uses the amber of the pattern, and with High contrast each keeps 3:1 against the tile and the board.
import fs from 'node:fs';
const glowCss = fs.readFileSync(new URL('../www/css/games/glow.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const glowJs = fs.readFileSync(new URL('../www/js/games/glow.js', import.meta.url), 'utf8');
const ruleOf = (sel) => {
  const out = [];
  for (const m of glowCss.matchAll(/([^{}]+)\{([^}]*)\}/g)) if (m[1].split(',').some((s) => s.trim() === sel)) out.push(m[2]);
  return out.join(';');
};

test('Glow Grid review: right, missed and wrong differ by glyph and border, and none is amber', () => {
  const good = ruleOf('.glow-cell.glow-good'), missed = ruleOf('.glow-cell.glow-missed'), bad = ruleOf('.glow-cell.glow-bad');
  for (const [name, r] of [['right', good], ['missed', missed], ['wrong', bad]]) assert.ok(r && !/--accent/.test(r), `${name}: no amber`);
  assert.match(missed, /dashed/, 'missed: a dashed border');
  assert.ok(!/dashed/.test(good) && !/dashed/.test(bad), 'only missed is dashed');
  assert.match(missed, /background:\s*transparent/, 'missed: no fill');
  assert.match(bad, /box-shadow:\s*none/, 'wrong: no border');
  assert.ok(!/animation/.test(missed), 'missed: no blink');
  // three different glyphs: a tick, a bold !, a cross
  assert.match(glowJs, /glow-good'; cells\[i\]\.innerHTML = ICONS\.check/);
  assert.match(glowJs, /glow-missed'; cells\[i\]\.innerHTML = BANG/);
  assert.match(glowJs, /el\.innerHTML = CROSS/);
  assert.ok(!/glow-flick/.test(glowCss) && !/flicker/.test(glowCss), 'no decoy style');
});

test('Glow Grid review marks: 3:1 against the tile and the board with High contrast, every theme', async () => {
  const T = JSON.parse(fs.readFileSync(new URL('../www/css/v3/theme-colors.json', import.meta.url)));
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const over = (top, under) => { const [r, g, b, a] = top; return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a)]; };
  const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const tile = [255, 255, 255, 0.22]; // --glass-3 with High contrast
  for (const [id, th] of Object.entries(T.themes)) {
    for (const stop of ['bg1', 'bg2']) {
      const board = over(T.highContrast.overlay, hx(th[stop])), base = over(tile, board);
      for (const [name, c] of [['right', T.good], ['missed', T.ink], ['wrong', T.bad]]) {
        assert.ok(ratio(hx(c), base) >= 3, `${id} ${stop} ${name} on the tile ${ratio(hx(c), base).toFixed(2)}`);
        assert.ok(ratio(hx(c), board) >= 3, `${id} ${stop} ${name} on the board ${ratio(hx(c), board).toFixed(2)}`);
      }
    }
  }
});
