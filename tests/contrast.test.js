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

// Word Vine and Letter Drift (DESIGN-v3.3 §2.1, §2.2): marks are told apart by fill and shape; each
// letter must still read at 4.5:1 on its own fill in every theme.
test('word games: letter contrast on rooted, bare and loose marks and on drift tiles', () => {
  const vineCss = fs.readFileSync(new URL('../www/css/games/vine.css', import.meta.url), 'utf8');
  const driftCss = fs.readFileSync(new URL('../www/css/games/drift.css', import.meta.url), 'utf8');
  const vink = vineCss.match(/--vink:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(ratio(hex(vink), hex(T.skills.words)) >= 4.5, `rooted letter on --sk-words ${ratio(hex(vink), hex(T.skills.words)).toFixed(2)}:1`);
  const bare = vineCss.match(/background:\s*(#[0-9a-f]{6});\s*color:\s*(#[0-9a-f]{6})/i);
  assert.ok(bare, 'bare tray key colours');
  assert.ok(ratio(hex(bare[2]), hex(bare[1])) >= 4.5, `bare key ${ratio(hex(bare[2]), hex(bare[1])).toFixed(2)}:1`);
  assert.ok(ratio(hex('#2b2b2b'), hex('#fbf6e6')) >= 4.5 && driftCss.includes('#fbf6e6') && driftCss.includes('#2b2b2b'));
  for (const [id, th] of Object.entries(T.themes)) {
    for (const stop of ['bg1', 'bg2']) {
      const well = over(T.glass2, page(th[stop]));
      const loose = over([0, 0, 0, 0.18], well);
      assert.ok(ratio(hex(T.ink), loose) >= 4.5, `${id} ${stop}: loose letter`);
    }
  }
});
