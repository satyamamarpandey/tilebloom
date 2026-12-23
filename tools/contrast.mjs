// WCAG 2.x contrast of the 6.0 colours (DESIGN-v6 §2.2, §2.3, §2.5). The colours come from
// www/css/v3/theme-colors.json; tests/contrast.test.js checks the same pairs. Run: node tools/contrast.mjs
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const T = JSON.parse(fs.readFileSync(new URL('../www/css/v3/theme-colors.json', import.meta.url), 'utf8'));
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v * t + hex(b)[i] * (1 - t)).toString(16).padStart(2, '0')).join('').toUpperCase();

// In light the main button is the accent; in dark it is paper (its own tokens).
const full = (t, board) => ({ ...t, ...board, primary: t.primary || t.accent, 'primary-ink': t['primary-ink'] || t['accent-ink'] });
export const modes = {
  light: full(T.light, T.board.light),
  dark: full(T.dark, T.board.dark),
  'light high contrast': full({ ...T.light, ...T.highContrast.light }, T.board.light),
  'dark high contrast': full({ ...T.dark, ...T.highContrast.dark }, T.board.dark),
};

// [text or mark, ground, least ratio in light, in dark]
export const PAIRS = [
  ['ink', 'surface', 7, 7], ['ink', 'bg', 7, 7], ['ink', 'well', 7, 7],
  ['muted', 'surface', 7, 7], ['muted', 'bg', 4.5, 7], ['muted', 'well', 4.5, 7],
  ['accent', 'surface', 7, 7], ['accent', 'bg', 4.5, 4.5], ['accent', 'well', 4.5, 4.5],
  ['accent-ink', 'accent', 7, 7], ['primary-ink', 'primary', 7, 7],
  ['good', 'surface', 4.5, 4.5], ['bad', 'surface', 4.5, 4.5], ['bad', 'bg', 4.5, 4.5],
  ['line-strong', 'bg', 3, 3], ['line-strong', 'surface', 3, 3], ['line-strong', 'well', 3, 3],
  ['reward', 'panel', 4.5, 4.5], ['reward-ink', 'surface', 4.5, 4.5], ['reward-ink', 'bg', 4.5, 4.5],
  ['reward-deep', 'surface', 3, 3], ['reward-deep', 'bg', 3, 3],
  ['panel-ink', 'panel', 7, 7], ['panel-muted', 'panel', 7, 7],
  ['tile-ink', 'tile', 7, 7],
];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = (n) => n.toFixed(2).padStart(6);
  console.log('pair'.padEnd(28), Object.keys(modes).join(' | '));
  for (const [a, b] of PAIRS) console.log(`${a} on ${b}`.padEnd(28), Object.values(modes).map((t) => f(cr(t[a], t[b]))).join('  '));
  console.log('\ncolour: light on card, page, soft; label | dark on card, page, soft; label');
  for (const [id, [l, d, ls, ds, di]] of Object.entries(T.accents)) {
    console.log(id.padEnd(9), f(cr(l, T.light.surface)), f(cr(l, T.light.bg)), f(cr(l, ls)), f(cr(T.light['accent-ink'], l)), ' |', f(cr(d, T.dark.surface)), f(cr(d, T.dark.bg)), f(cr(d, ds)), f(cr(di, d)));
  }
}
