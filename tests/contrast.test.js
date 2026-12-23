// Colour contrast (DESIGN-v6 §2.2, §2.3, §2.5): every pair of the spec in light, dark and High
// contrast, and the nine player colours. Colours come from www/css/v3/theme-colors.json, which also
// has to match the CSS (checked below).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { T, cr, modes, PAIRS } from '../tools/contrast.mjs';

const read = (p) => fs.readFileSync(new URL(`../www/${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const styleCss = read('css/style.css');
const tokensCss = read('css/v3/tokens.css');
const rules = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim().replace(/\s+/g, ' '), m[2]]);
const bodyOf = (css, sel) => rules(css).filter(([s]) => s.split(',').some((x) => x.trim() === sel)).map((r) => r[1]).join(';');
const value = (body, name) => { const m = [...body.matchAll(new RegExp(`(?:^|[;\\s])--${name}:\\s*([^;]+)`, 'g'))].pop(); return m && m[1].trim(); };

for (const [mode, t] of Object.entries(modes)) {
  test(`${mode}: every pair of the spec meets its target`, () => {
    for (const [a, b, light, dark] of PAIRS) {
      const least = mode.startsWith('light') ? light : dark, r = cr(t[a], t[b]);
      assert.ok(r >= least, `--${a} on --${b} ${r.toFixed(2)}:1, needs ${least}`);
    }
    if (/high/.test(mode)) {
      for (const k of ['bg', 'surface', 'well']) {
        assert.ok(cr(t.ink, t[k]) >= 13, `ink on ${k}`);
        assert.ok(cr(t.muted, t[k]) >= 13, `muted on ${k}`);
        assert.ok(cr(t.accent, t[k]) >= 7, `accent on ${k}`);
        assert.ok(cr(t['line-strong'], t[k]) >= 7, `edges on ${k}`);
      }
    }
  });
}

test('the nine player colours: 7:1 on a card and under their label, 4.5:1 on the page, the well and their tint', () => {
  assert.deepEqual(Object.keys(T.accents), ['cobalt', 'jade', 'night', 'lavender', 'sunset', 'ocean', 'sakura', 'ink', 'gold']);
  for (const [id, [light, dark, softL, softD, inkD]] of Object.entries(T.accents)) {
    for (const [mode, acc, soft, label] of [['light', light, softL, T.light['accent-ink']], ['dark', dark, softD, inkD]]) {
      const t = T[mode], at = (c, under, least, what) => assert.ok(cr(c, under) >= least, `${id} ${mode}: ${what} ${cr(c, under).toFixed(2)}:1`);
      at(acc, t.surface, 7, 'on a card');
      at(label, acc, 7, 'label');
      at(acc, t.bg, 4.5, 'on the page');
      at(acc, t.well, 4.5, 'on the well');
      at(acc, soft, 4.5, 'on its tint');
      at(t.ink, soft, 7, 'ink on the tint');
    }
  }
});

test('theme-colors.json matches tokens.css (light, dark, high contrast, board)', () => {
  const eq = (sel, name, val) => {
    const got = value(bodyOf(tokensCss, sel), name);
    assert.equal(got && got.toUpperCase(), val.toUpperCase(), `${sel} --${name}`);
  };
  const L = 'html[data-theme="light"]', D = 'html[data-theme="dark"]';
  for (const [sel, set] of [[L, { ...T.light, ...T.board.light }], [D, { ...T.dark, ...T.board.dark }]]) {
    for (const [k, v] of Object.entries(set)) if (!/^(accent|primary)/.test(k)) eq(sel, k, v);
  }
  assert.ok(rules(tokensCss).some(([s]) => /:root/.test(s) && s.includes(L)), 'light is also the fallback on :root');
});

test('theme-colors.json matches style.css: each colour in both themes', () => {
  for (const [id, [light, dark, softL, softD, inkD]] of Object.entries(T.accents)) {
    for (const [mode, acc, soft, label] of [['light', light, softL, T.light['accent-ink']], ['dark', dark, softD, inkD]]) {
      const b = bodyOf(styleCss, `html[data-theme="${mode}"] body.theme-${id}`);
      for (const [k, v] of [['accent', acc], ['accent-soft', soft], ['accent-ink', label]]) {
        assert.equal((value(b, k) || '').toUpperCase(), v.toUpperCase(), `${id} ${mode} --${k}`);
      }
      assert.ok(bodyOf(styleCss, `html[data-theme="${mode}"] [data-swatch="${id}"]`), `${id} ${mode}: the swatch shows the same colour`);
    }
  }
  assert.deepEqual([T.light.accent, T.dark.accent], T.accents.cobalt.slice(0, 2), 'cobalt is the default');
});

test('high contrast values are the ones in the CSS', () => {
  for (const mode of ['light', 'dark']) {
    const all = rules(tokensCss).filter(([s]) => s.includes(`html[data-theme="${mode}"][data-contrast="high"]`)).map((r) => r[1]).join(';');
    for (const [k, v] of Object.entries(T.highContrast[mode])) {
      let got = value(all, k);
      const ref = got && got.match(/^var\(--([a-z-]+)\)$/);
      if (ref) got = value(all, ref[1]) || T[mode][ref[1]];
      assert.equal((got || '').toUpperCase(), v.toUpperCase(), `${mode} high contrast --${k}`);
    }
  }
});

// Letter Lock and Letter Drift (DESIGN-v6 §7.2): a mark is an edge plus a corner glyph (tick, dot) or,
// for Out, no edge and a struck-through letter; each letter must read on its own fill, and each edge
// and glyph against the tile, in both themes, with and without high contrast.
test('Letter Lock: locked, close and out dials and keys read in every mode', () => {
  const css = read('css/games/vine.css');
  const token = (sel, prop) => { const m = bodyOf(css, sel).match(new RegExp(`(?:^|[;\\s])${prop}:[^;]*?var\\(--(?!dial)([a-z-]+)\\)`)); assert.ok(m, `${sel} ${prop}`); return m[1]; };
  const own = { lw: token('.lock-root', '--lw'), lc: token('.lock-root', '--lc'), 'lock-ink': token('.lock-root', '--lock-ink') };
  const col = (t, name) => { const c = t[own[name] || name]; assert.ok(c, `--${name}`); return c; };
  for (const [mode, t] of Object.entries(modes)) {
    const at = (fg, bg, least, what) => { const r = cr(col(t, fg), col(t, bg)); assert.ok(r >= least, `${mode}: ${what} ${r.toFixed(2)}:1`); };
    at(token('.lock-dial.mk-lock', 'color'), token('.lock-dial.mk-lock', 'background'), 4.5, 'locked letter');
    at(token('.lock-key.mk-lock > span', 'color'), token('.lock-key.mk-lock > span', 'background'), 4.5, 'locked key');
    at('ink', token('.lock-dial.mk-close', 'background'), 4.5, 'close letter');
    for (const [mark, name] of [['mk-lock', 'locked'], ['mk-close', 'close']]) {
      const edge = token(`.lock-dial.${mark}`, 'box-shadow');
      at(edge, token(`.lock-dial.${mark}`, 'background'), 3, `${name} edge`);
      at(edge, 'surface', 3, `${name} edge on the board`);
      at(token(`.lock-dial.${mark}::before`, 'background'), token(`.lock-dial.${mark}`, 'background'), 3, `${name} glyph`);
      at(token(`.lock-key.${mark} > span`, 'box-shadow'), token(`.lock-key.${mark} > span`, 'background'), 3, `${name} key edge`);
    }
    at('lock-ink', 'lw', 3, 'the tick on its corner');
    at(token('.lock-dial.mk-out', 'color'), token('.lock-dial.mk-out', 'background'), 4.5, 'out letter');
    at('ink', token('.lock-key > span', 'background'), 4.5, 'key letter');
    at(token('.lock-key.mk-out > span', 'color'), token('.lock-key.mk-out > span', 'background'), 4.5, 'out key');
    at('ink', token('.lock-key.mk-close > span', 'background'), 4.5, 'close key');
  }
});

test('Letter Drift tiles keep their letter contrast', () => {
  const b = bodyOf(read('css/games/drift.css'), '.drift-tile span');
  assert.match(b, /background:\s*var\(--tile\)/);
  assert.match(b, /color:\s*var\(--tile-ink\)/);
  for (const [mode, t] of Object.entries(modes)) assert.ok(cr(t['tile-ink'], t.tile) >= 7, mode);
});

test('Ink Clash inks are at least 3:1 on the word card, light and dark (DESIGN-v6 §7.2)', async () => {
  const { COLOURS } = await import('../www/js/games/ink.js');
  for (const [mode, t] of Object.entries(modes)) for (const c of COLOURS) assert.ok(cr(c.hex, t.tile) >= 3, `${mode} ${c.name} ${cr(c.hex, t.tile).toFixed(2)}:1`);
});
