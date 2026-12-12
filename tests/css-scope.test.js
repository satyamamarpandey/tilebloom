// CSS scoping guard. Every game's markup uses short class names (ring, tok, cell, hex, tile …).
// A rule in some other stylesheet whose selector names one of those classes without a scope that
// keeps it away from the game silently restyles the game. That is how the v3 progress-ring
// component (`.ring { transform: rotate(-90deg) } .ring circle { fill: none }` in tokens.css)
// froze Spin Hunt's rotating rings and hid its number discs (fixed in 990377d).
//
// For each game we collect the classes its markup creates (from the game's JS) and the ids/classes
// of the page containers it is mounted in (from index.html). A selector in a stylesheet the game
// does not own is a collision when it names one of the game's classes and every other id/class in
// it is also something the game's elements or containers carry (or a page-wide html/body class),
// i.e. nothing in the selector keeps it out of the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const read = (rel) => fs.readFileSync(path.join(WWW, rel), 'utf8');

// ---------------------------------------------------------------- CSS parsing
// Flat list of { selector, file } for every style rule (inside @media/@supports/@container/@layer
// too); @keyframes, @font-face and friends are skipped.
export function cssSelectors(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const walk = (src) => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) break;
      const prelude = src.slice(i, open).trim();
      // find the matching close brace (strings in CSS here never contain braces)
      let depth = 1, j = open + 1;
      while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      const body = src.slice(open + 1, j - 1);
      // a prelude may start after stray `;` (e.g. @import / @charset lines)
      const pre = prelude.slice(prelude.lastIndexOf(';') + 1).trim();
      if (pre.startsWith('@')) {
        if (/^@(media|supports|container|layer|document)\b/.test(pre)) walk(body);
      } else if (pre) {
        for (const s of splitTop(pre, ',')) if (s.trim()) out.push(s.trim());
      }
      i = j;
    }
  };
  walk(css);
  return out;
}
function splitTop(s, ch) {
  const parts = [];
  let depth = 0, cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (c === ch && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  return parts;
}

// Split a complex selector into compounds; for each compound list its type, ids and classes.
// Arguments of functional pseudo-classes (:not(.x), :is(...), :nth-child(...)) and attribute
// selectors are dropped: a `:not(.ring)` does not make a rule apply to `.ring`.
export function compounds(sel) {
  let s = '', depth = 0;
  for (const c of sel) {
    if (c === '(' || c === '[') { depth++; continue; }
    if (c === ')' || c === ']') { depth--; continue; }
    if (!depth) s += c;
  }
  s = s.replace(/::?[\w-]+/g, ''); // pseudo-classes / pseudo-elements
  return s.split(/\s*[>+~]\s*|\s+/).filter(Boolean).map((c) => ({
    type: (c.match(/^[a-zA-Z][\w-]*|^\*/) || [''])[0].toLowerCase(),
    ids: [...c.matchAll(/#([\w-]+)/g)].map((m) => m[1]),
    classes: [...c.matchAll(/\.([\w-]+)/g)].map((m) => m[1]),
  }));
}

// ---------------------------------------------------------------- markup classes from JS
// Class tokens created by a piece of JS: class="…" in templates, { class: '…' } for SVG,
// className = '…', classList.add/toggle/contains('…'). Interpolated parts (${…}, '+ x') are
// dropped; the literal prefix of a token built by concatenation ('spin-c' + n) is kept as is.
export function jsClasses(src) {
  const set = new Set();
  const addAll = (str) => {
    str = str.replace(/\$\{[^}]*\}/g, ' ');
    for (const t of str.split(/\s+/)) if (/^-?[a-zA-Z_][\w-]*$/.test(t)) set.add(t);
  };
  const str = String.raw`(?:'([^']*)'|"([^"]*)"|\x60([^\x60]*)\x60)`;
  const pats = [
    /class="([^"]*)"/g,
    /class='([^']*)'/g,
    new RegExp(String.raw`\bclass\s*:\s*` + str, 'g'),
    new RegExp(String.raw`\bclassName\s*=\s*` + str, 'g'),
    new RegExp(String.raw`classList\.(?:add|toggle|contains|remove)\(\s*` + str, 'g'),
  ];
  for (const re of pats) for (const m of src.matchAll(re)) addAll(m.slice(1).find((x) => x != null) || '');
  // classList.add('a', 'b') with several arguments
  for (const m of src.matchAll(/classList\.(?:add|remove)\(([^)]*)\)/g)) for (const a of m[1].matchAll(/'([^']*)'/g)) addAll(a[1]);
  // cls arrays: const cls = ['tok', 'spin-tok', …]; cls.push('x')
  for (const m of src.matchAll(/\bcls\s*=\s*\[([^\]]*)\]/g)) for (const a of m[1].matchAll(/'([^']*)'/g)) addAll(a[1]);
  for (const m of src.matchAll(/\bcls\.push\(\s*'([^']*)'/g)) addAll(m[1]);
  return set;
}

// Slice app.js between two section markers ("// ---- name").
function section(src, startRe, endRe = /\n\/\/ -{20,}/) {
  const a = src.search(startRe);
  assert.ok(a >= 0, `section ${startRe} not found`);
  const rest = src.slice(a + 1);
  const b = rest.search(endRe);
  return b < 0 ? rest : rest.slice(0, b);
}

// ---------------------------------------------------------------- index.html containers
// Ancestors (ids, classes, tags) of the element with the given id, by a small tag-stack parse.
export function ancestorsOf(html, id) {
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const [, close, tagRaw, attrs, selfClose] = m;
    const tag = tagRaw.toLowerCase();
    if (close) {
      const k = stack.map((e) => e.tag).lastIndexOf(tag);
      if (k >= 0) stack.length = k;
      continue;
    }
    const idM = attrs.match(/\bid="([^"]*)"/), clsM = attrs.match(/\bclass="([^"]*)"/);
    const e = { tag, id: idM ? idM[1] : null, classes: clsM ? clsM[1].split(/\s+/).filter(Boolean) : [] };
    if (e.id === id) return [...stack, e];
    if (!VOID.has(tag) && !selfClose) stack.push(e);
  }
  throw new Error(`#${id} not in index.html`);
}

// ---------------------------------------------------------------- the games
const numpadJs = read('js/games/numpad.js');
const trialsJs = read('js/games/trials.js');
const GAMES = {
  spin: { js: [read('js/games/spin.js')], own: ['css/games/spin.css'], mount: 'p-stage' },
  glow: { js: [read('js/games/glow.js')], own: ['css/games/glow.css'], mount: 'p-stage' },
  sum: { js: [read('js/games/sum.js'), trialsJs, numpadJs], own: ['css/games/sum.css', 'css/games/trials.css', 'css/games/numpad.css'], mount: 'p-stage' },
  ink: { js: [read('js/games/ink.js'), trialsJs], own: ['css/games/ink.css', 'css/games/trials.css'], mount: 'p-stage' },
  odd: { js: [read('js/games/odd.js'), trialsJs], own: ['css/games/odd.css', 'css/games/trials.css'], mount: 'p-stage' },
  nextup: { js: [read('js/games/nextup.js'), trialsJs], own: ['css/games/nextup.css', 'css/games/trials.css'], mount: 'p-stage' },
  vine: { js: [read('js/games/vine.js')], own: ['css/games/vine.css'], mount: 'p-stage' },
  drift: { js: [read('js/games/drift.js'), trialsJs], own: ['css/games/drift.css', 'css/games/trials.css'], mount: 'p-stage' },
  stones: { js: [read('js/games/stones.js')], own: ['css/games/stones.css'], mount: 'p-stage' },
  twin: { js: [read('js/games/twin.js'), trialsJs], own: ['css/games/twin.css', 'css/games/trials.css'], mount: 'p-stage' },
};
// Collisions that are intended, with the reason. Key: `${file} ${selector}` → reason.
const ALLOW = {
  'css/games.css .ic': 'shared inline-icon component (ICONS markup); Glow Grid uses the icons as-is',
  'css/v3/tokens.css .ic': 'shared inline-icon component (ICONS markup); Glow Grid uses the icons as-is',
};
// Real collisions found by this test that the app still has. Each one is reported by a todo test
// below (so the suite stays green) until the app is fixed; then delete the entry.
const KNOWN_BUGS = {
  // (none: the Spin coach-token / coach-bubble collision was fixed in 3.1.0 by renaming the token
  // class to spin-next and scoping the bubble rules to #coach)
};
const known = (h) => KNOWN_BUGS[`${h.file} ${h.sel}`];
// Stylesheets that must keep every rule under one root (4.0): the how-to sheet and the number pad.
const ROOTED = { 'css/v3/howto.css': /^(?:(?:html|body)[.\w-]*\s+)?#howto\b/, 'css/games/numpad.css': /^(?:(?:html|body)[.\w-]*\s+)?\.numpad\b/ };

// The classes a game's markup uses and the ids/classes of the containers it is mounted in.
export function gameInfo(id) {
  const g = GAMES[id];
  const markup = new Set();
  for (const src of g.js) for (const c of jsClasses(src)) if (!isGlobalClass(c) && !(g.notBoard || []).includes(c)) markup.add(c);
  const anc = ancestorsOf(read('index.html'), g.mount);
  const scopeOk = new Set(); // ids/classes of the containers: a selector naming them still reaches the game
  for (const e of anc) { if (e.id) scopeOk.add('#' + e.id); for (const c of e.classes) scopeOk.add('.' + c); }
  return { markup, scopeOk };
}

// All collisions for one game across the given stylesheets ({ file: css }).
export function collisions(id, sheets, info = gameInfo(id)) {
  const { markup, scopeOk } = info;
  const own = new Set(GAMES[id].own);
  const hits = [];
  for (const [file, css] of Object.entries(sheets)) {
    if (own.has(file)) continue;
    for (const sel of cssSelectors(css)) {
      const cs = compounds(sel);
      const named = cs.flatMap((c) => c.classes).filter((c) => markup.has(c));
      if (!named.length) continue;
      // something in the selector that the game's elements/containers do not carry keeps it out
      const scoped = cs.some((c) => {
        if (c.type === 'html' || c.type === 'body') return false; // theme / setting classes
        return c.ids.some((x) => !scopeOk.has('#' + x)) || c.classes.some((k) => !markup.has(k) && !scopeOk.has('.' + k) && !isGlobalClass(k));
      });
      if (scoped) continue;
      if (ALLOW[`${file} ${sel}`]) continue;
      hits.push({ file, sel, classes: named });
    }
  }
  return hits;
}
// body/html classes set by app.js applySettings (body.className = theme-x [reduce-motion])
const isGlobalClass = (k) => k === 'reduce-motion' || /^theme-/.test(k);

function allSheets() {
  const sheets = {};
  const walk = (dir) => {
    for (const f of fs.readdirSync(path.join(WWW, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, f.name);
      if (f.isDirectory()) walk(rel);
      else if (f.name.endsWith('.css')) sheets[rel] = read(rel);
    }
  };
  walk('css');
  return sheets;
}

// ---------------------------------------------------------------- tests
test('parser sanity: selectors, compounds and markup classes', () => {
  assert.deepEqual(cssSelectors('@media (x) { .a, .b > c:not(.d) { x: 1 } } @keyframes k { 50% { y: 2 } } /* .z {} */ .e{}'),
    ['.a', '.b > c:not(.d)', '.e']);
  assert.deepEqual(compounds('body.reduce-motion .spin-tok:not(.x)::after').map((c) => c.classes), [['reduce-motion'], ['spin-tok']]);
  const cls = jsClasses(`el('g', { class: \`ring spin-ring spin-ring\${k}\` }); const cls = ['tok', 'spin-tok']; x.className = 'a b'; y.classList.toggle('c', 1); \`<b class="d \${e}">\``);
  for (const c of ['ring', 'spin-ring', 'tok', 'spin-tok', 'a', 'b', 'c', 'd']) assert.ok(cls.has(c), c);
  assert.deepEqual(ancestorsOf('<div id="a" class="x"><br><p>hi</p><div class="y"><svg id="t"></svg></div></div>', 't').map((e) => e.id || e.classes.join()), ['a', 'y', 't']);
});

test('every game\'s markup classes were found (guards the extractor)', () => {
  const expect = {
    spin: ['ring', 'spin-ring', 'tok', 'spin-tok', 'glyph', 'spin-disk', 'spin-num'],
    glow: ['cell', 'glow-cell', 'glow-grid', 'glow-lit'],
    sum: ['trials', 'stim', 'pad', 'ans', 'sum-card'],
    ink: ['ans', 'ink-sw', 'ink-word'],
    odd: ['glyph', 'odd-grid', 'odd-svg'],
    nextup: ['nextup-chip', 'ans'],
    vine: ['lock-key', 'lock-dial', 'lock-kb'],
  };
  for (const [id, want] of Object.entries(expect)) {
    const { markup } = gameInfo(id);
    for (const c of want) assert.ok(markup.has(c), `${id}: class "${c}" not extracted`);
  }
});

test('the checker catches the 990377d regression (.ring in tokens.css vs Spin Hunt)', () => {
  const sheets = allSheets();
  const old = sheets['css/v3/tokens.css'] + '\n.ring { transform: rotate(-90deg); }\n.ring circle { fill: none; stroke-width: 4; }\n.ring .ring-bg { stroke: red; }\n';
  const hits = collisions('spin', { ...sheets, 'css/v3/tokens.css': old }).map((h) => `${h.file} ${h.sel}`);
  assert.ok(hits.includes('css/v3/tokens.css .ring'), hits.join('\n'));
  assert.ok(hits.includes('css/v3/tokens.css .ring circle'), hits.join('\n'));
  // scoped versions are fine
  const ok = collisions('spin', { 'css/x.css': '#hub .ring { transform: none } .pring circle { fill: none } .hub-card .tok { x: 1 }' });
  assert.deepEqual(ok, []);
});

test('the checker fails on the real pre-990377d tokens.css (from git history)', (t) => {
  let old;
  try { old = execFileSync('git', ['show', '990377d~1:www/css/v3/tokens.css'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return t.skip('git history not available'); }
  const hits = collisions('spin', { ...allSheets(), 'css/v3/tokens.css': old }).filter((h) => h.file === 'css/v3/tokens.css');
  assert.ok(hits.some((h) => h.sel === '.ring'), JSON.stringify(hits));
});

for (const id of Object.keys(GAMES)) {
  test(`no stylesheet but ${GAMES[id].own.join(' / ')} styles ${id}'s markup classes unscoped`, () => {
    const hits = collisions(id, allSheets()).filter((h) => !known(h));
    assert.deepEqual(hits.map((h) => `${h.file}: "${h.sel}" hits ${id} class .${h.classes.join(', .')}`), [],
      'scope the rule (e.g. under its screen id or a component prefix) or add it to ALLOW with a reason');
  });
}

for (const id of Object.keys(GAMES)) {
  const bugs = collisions(id, allSheets()).filter(known);
  if (!bugs.length) continue;
  test(`known collision still present for ${id} (app bug, fix pending)`, { todo: [...new Set(bugs.map(known))].join(' | ') }, () => {
    assert.deepEqual(bugs.map((h) => `${h.file}: "${h.sel}"`), []);
  });
}

test('every ALLOW entry still matches a rule (no stale exceptions)', () => {
  const sheets = allSheets();
  for (const key of Object.keys(ALLOW)) {
    const sp = key.indexOf(' ');
    const file = key.slice(0, sp), sel = key.slice(sp + 1);
    assert.ok(sheets[file] && cssSelectors(sheets[file]).includes(sel), `stale ALLOW entry: ${key}`);
  }
});

for (const [file, re] of Object.entries(ROOTED)) {
  test(`${file}: every rule is scoped under its root`, () => {
    const bad = cssSelectors(read(file)).filter((sel) => !re.test(sel));
    assert.deepEqual(bad, []);
  });
}

test('4.0: no stylesheet or game module refers to the retired Mahjong / Zen Hunt screens', () => {
  for (const f of ['js/engine.js', 'js/layouts.js', 'js/faces.js', 'js/hunt.js', 'js/levels.js']) assert.ok(!fs.existsSync(path.join(WWW, f)), f);
  const html = read('index.html');
  for (const id of ['board', 'hunt-svg', 'btn-hunt', 'btn-continue']) assert.doesNotMatch(html, new RegExp(`id="${id}"`), id);
});
