// Type and scale tokens (DESIGN-v5 §2.2, WP1): the 16 px floor, every font-size scales with the
// text-size setting, and the three text sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cssFiles = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.css')) cssFiles.push(p); } };
walk(path.join(ROOT, 'www/css'));
const tokens = fs.readFileSync(path.join(ROOT, 'www/css/v3/tokens.css'), 'utf8');

// Values that size text from the game's own box rather than the setting (board digits that fit a
// cell, the Math Rush card that fits its expression): allowed when their floor is ≥ 16 px or they
// are capped from a container size. (SVG art in how-to pictures uses attributes, not CSS.)
const SIZED_FROM_BOX = /cqi|var\(--dial\)|var\(--cell|var\(--tile|var\(--key/;

test('no font-size in www/css resolves under 16 px, and every one scales with --fs', () => {
  const bad = [];
  for (const f of cssFiles) {
    const css = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/font-size:\s*([^;}]+)/g)) {
      const v = m[1].trim();
      if (v === '0' || v === 'inherit' || /^\d*\.?\d+em$/.test(v) || v === '100%' || /^var\(--t-(display|title|h2|btn|body|small)\)$/.test(v)) continue; // type tokens are checked below
      const rel = path.relative(ROOT, f);
      if (/^[\d.]+px$/.test(v)) { bad.push(`${rel}: bare ${v}`); continue; }
      const px = [...v.matchAll(/([\d.]+)px/g)].map((x) => +x[1]);
      if (/var\(--dev\)/.test(v) && !/var\(--fs\)/.test(v)) { const n = (v.match(/calc\(\s*([\d.]+)px/) || [])[1]; if (n == null || +n < 16) bad.push(`${rel}: ${v}`); continue; }
      if (/var\(--fs\)/.test(v)) {
        const n = (v.match(/calc\(\s*([\d.]+)px\s*\*\s*var\(--fs\)\s*\)/) || [])[1];
        if (n != null && +n < 16) bad.push(`${rel}: ${v}`);
        continue;
      }
      if (SIZED_FROM_BOX.test(v) && px.length && px[0] >= 16) continue;
      bad.push(`${rel}: ${v}`);
    }
    for (const m of css.matchAll(/font:\s*([^;}]+)/g)) {
      const v = m[1].trim();
      if (!/\dpx/.test(v) || v === 'inherit') continue;
      const n = (v.match(/calc\(\s*([\d.]+)px\s*\*\s*var\(--fs\)\s*\)/) || [])[1];
      if (n == null || +n < 16) bad.push(`${path.relative(ROOT, f)}: font: ${v}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('three text sizes: Normal 1, Large 1.15, Extra large 1.3; --fs and --ui multiply by --dev', () => {
  assert.match(tokens, /html\[data-text="m"\]\s*{\s*--ts:\s*1;/);
  assert.match(tokens, /html\[data-text="l"\]\s*{\s*--ts:\s*1\.15;/);
  assert.match(tokens, /html\[data-text="xl"\]\s*{\s*--ts:\s*1\.3;/);
  assert.doesNotMatch(tokens, /data-text="s"/);
  assert.match(tokens, /--fs:\s*calc\(var\(--ts\)\s*\*\s*var\(--dev\)\)/);
  assert.match(tokens, /--ui:\s*calc\(\(1 \+ \(var\(--ts\) - 1\) \* \.5\) \* var\(--dev\)\)/);
  assert.match(tokens, /--dev:\s*1\.2/);
  assert.match(tokens, /--dev:\s*1\.35/);
});

test('body text is 18 px and the type scale matches DESIGN-v6 §3', () => {
  assert.match(tokens, /body\s*{[^}]*font-size:\s*calc\(18px \* var\(--fs\)\)/);
  for (const [cls, px] of [['display', 48], ['h1', 36], ['h2', 20], ['t-body', 18], ['small', 16]]) {
    assert.match(tokens, new RegExp(`\\.${cls}[ ,{][^}]*font-size:\\s*(?:min\\()?calc\\(${px}px \\* var\\(--fs\\)\\)`), cls);
  }
});

test('.micro capitals are gone from the markup and styles', () => {
  const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
  assert.doesNotMatch(html, /class="[^"]*\bmicro\b/);
  for (const f of cssFiles) assert.doesNotMatch(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /\.micro\b/, f);
  assert.doesNotMatch(html, /<option value="s">/);
});

test('the two fonts are bundled with their licences, declared, preloaded and cached offline', () => {
  const sw = new Function(`return ${fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8').match(/const FILES = ([\s\S]*?\]);\n/)[1]}`)();
  const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
  for (const f of ['Inter-latin-wght.woff2', 'Newsreader-latin-opsz.woff2']) {
    const buf = fs.readFileSync(path.join(ROOT, 'www/fonts', f));
    assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2', f);
    assert.ok(tokens.includes(`fonts/${f}`), `${f}: @font-face`);
    assert.ok(html.includes(`fonts/${f}`), `${f}: preload`);
    assert.ok(sw.includes(`fonts/${f}`), `${f}: sw.js`);
  }
  for (const f of ['Inter-LICENSE.txt', 'Newsreader-LICENSE.txt']) {
    assert.match(fs.readFileSync(path.join(ROOT, 'www/fonts', f), 'utf8'), /SIL OPEN FONT LICENSE/i, f);
    assert.ok(sw.includes(`fonts/${f}`), `${f}: sw.js`);
  }
  assert.doesNotMatch(tokens + html, /fonts\.(googleapis|gstatic)/, 'nothing is fetched from the network');
});

test('light, dark and high contrast are chosen by attributes, never by prefers-color-scheme in CSS', () => {
  for (const f of cssFiles) assert.doesNotMatch(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /prefers-color-scheme/, f);
});
