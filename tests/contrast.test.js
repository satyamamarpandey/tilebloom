// Theme contrast (DESIGN-v3 §1.1, §12): text on the dark glass surfaces must stay readable at the
// top (--bg2) and bottom (--bg1) of every theme's gradient. Colours come from
// www/css/v3/theme-colors.json, which also has to match the CSS (checked below).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const T = JSON.parse(fs.readFileSync(new URL('../www/css/v3/theme-colors.json', import.meta.url)));
const styleCss = fs.readFileSync(new URL('../www/css/style.css', import.meta.url), 'utf8');
const tokensCss = fs.readFileSync(new URL('../www/css/v3/tokens.css', import.meta.url), 'utf8');

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const over = (top, under) => { const [r, g, b, a] = top; return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a)]; };
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgba = (a) => `rgba(${a.slice(0, 3).join(', ')}, ${a[3].toFixed(2).replace(/^0/, '')})`;

// the page background at a gradient stop, with the body's dark overlay layer
const page = (bg) => over(T.overlay, hex(bg));

for (const [id, th] of Object.entries(T.themes)) {
  test(`theme ${id}: text on glass meets the contrast targets`, () => {
    for (const stop of ['bg1', 'bg2']) {
      const card = over(T.glass1, page(th[stop]));
      const well = over(T.glass2, page(th[stop]));
      const ink = ratio(hex(T.ink), card), muted = ratio(over(T.muted, card), card);
      assert.ok(ink >= 4.5, `${id} ${stop}: --ink on --glass-1 ${ink.toFixed(2)}:1`);
      assert.ok(muted >= 3.5, `${id} ${stop}: --muted on --glass-1 ${muted.toFixed(2)}:1`);
      for (const [sk, c] of Object.entries(T.skills)) {
        const r = ratio(hex(c), well);
        assert.ok(r >= 3, `${id} ${stop}: --sk-${sk} on --glass-2 ${r.toFixed(2)}:1`);
      }
      const hc = over(T.highContrast.glass1, page(th[stop]));
      assert.ok(ratio(hex(T.ink), hc) >= 7, `${id} ${stop}: high contrast ink ${ratio(hex(T.ink), hc).toFixed(2)}:1`);
    }
  });
}

test('theme-colors.json matches the CSS', () => {
  for (const [id, th] of Object.entries(T.themes)) {
    const block = id === 'jade' ? styleCss.match(/:root[^{]*{[^}]*}/)[0] : styleCss.match(new RegExp(`body\\.theme-${id}[^{]*{[^}]*}`))[0];
    for (const k of ['bg1', 'bg2']) assert.match(block, new RegExp(`--${k}:\\s*${th[k]}\\b`, 'i'), `${id} --${k}`);
  }
  const has = (name, val) => assert.ok(tokensCss.includes(`--${name}: ${val}`), `tokens.css --${name}: ${val}`);
  has('glass-1', rgba(T.glass1));
  has('glass-2', rgba(T.glass2));
  has('muted', rgba(T.muted));
  for (const [sk, c] of Object.entries(T.skills)) has(`sk-${sk}`, c);
  assert.ok(tokensCss.includes(`linear-gradient(${rgba(T.overlay)}, ${rgba(T.overlay)})`), 'body overlay layer');
  assert.ok(tokensCss.includes(`--glass-1: ${rgba(T.highContrast.glass1)}`), 'high contrast glass');
});

// Letter Lock (DESIGN-v4 §6.1) and Letter Drift: marks are told apart by shape first (solid dial with
// a notch, dashed ring, small dim disc with a struck-through letter); each letter must still read on its
// own fill in every theme, with and without high contrast.
const vineCss = fs.readFileSync(new URL('../www/css/games/vine.css', import.meta.url), 'utf8');
const glass3 = (() => { const m = tokensCss.match(/--glass-3:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([.\d]+)\)/); return m.slice(1).map(Number); })();
const rgbaIn = (re) => { const m = vineCss.match(re); assert.ok(m, String(re)); return [0, 0, 0, +m[1]]; };

test('Letter Lock: locked, close and out dials and keys read in all eight themes and high contrast', () => {
  const lockInk = vineCss.match(/--lock-ink:\s*(#[0-9a-f]{6})/i)[1];
  assert.match(vineCss, /--lw:\s*var\(--sk-words/);
  assert.ok(ratio(hex(lockInk), hex(T.skills.words)) >= 4.5, `locked letter on --sk-words ${ratio(hex(lockInk), hex(T.skills.words)).toFixed(2)}:1`);
  const closeBg = rgbaIn(/\.lock-dial\.mk-close\s*{\s*background:\s*rgba\(0,\s*0,\s*0,\s*([.\d]+)\)/);
  const outDot = rgbaIn(/\.lock-dial\.mk-out::before\s*{[^}]*background:\s*rgba\(0,\s*0,\s*0,\s*([.\d]+)\)/);
  const outKey = rgbaIn(/\.lock-key\.mk-out > span\s*{\s*background:\s*rgba\(0,\s*0,\s*0,\s*([.\d]+)\)/);
  const keyBase = rgbaIn(/\.lock-key > span\s*{[^}]*?\)\)\s*rgba\(0,\s*0,\s*0,\s*([.\d]+)\)/);
  const closeKey = rgbaIn(/\.lock-key\.mk-close > span\s*{\s*background:\s*rgba\(0,\s*0,\s*0,\s*([.\d]+)\)/);
  for (const [id, th] of Object.entries(T.themes)) {
    for (const stop of ['bg1', 'bg2']) {
      const pg = page(th[stop]);
      for (const hc of [false, true]) {
        const muted = hc ? [255, 255, 255, 1] : T.muted;
        const tag = `${id} ${stop}${hc ? ' high contrast' : ''}`;
        const close = over(closeBg, pg);
        assert.ok(ratio(hex(T.ink), close) >= 4.5, `${tag}: close letter ${ratio(hex(T.ink), close).toFixed(2)}:1`);
        assert.ok(ratio(hex(T.skills.attention), close) >= 3, `${tag}: close ring`);
        const outDisc = over(outDot, pg);
        assert.ok(ratio(over(muted, outDisc), outDisc) >= 4.5, `${tag}: out letter ${ratio(over(muted, outDisc), outDisc).toFixed(2)}:1`);
        const key = over(glass3, over(keyBase, pg));
        assert.ok(ratio(hex(T.ink), key) >= 4.5, `${tag}: key letter ${ratio(hex(T.ink), key).toFixed(2)}:1`);
        const ok = over(outKey, pg), ck = over(closeKey, pg);
        assert.ok(ratio(over(muted, ok), ok) >= 4.5, `${tag}: out key ${ratio(over(muted, ok), ok).toFixed(2)}:1`);
        assert.ok(ratio(hex(T.ink), ck) >= 4.5, `${tag}: close key`);
      }
    }
  }
});

test('Letter Drift tiles keep their letter contrast', () => {
  const driftCss = fs.readFileSync(new URL('../www/css/games/drift.css', import.meta.url), 'utf8');
  assert.ok(ratio(hex('#2b2b2b'), hex('#fbf6e6')) >= 4.5 && driftCss.includes('#fbf6e6') && driftCss.includes('#2b2b2b'));
});
