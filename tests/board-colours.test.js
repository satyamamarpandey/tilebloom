// The boards take every colour from the board tokens (DESIGN-v6 §7.1), so one definition serves light,
// dark and High contrast: no colour literal is left in css/games/ or js/games/. The one allowed place is
// the five inks of Ink Clash, whose content is colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(|[:\s'"](?:white|black)(?=[;\s'"])/gi;
const dir = (d) => new URL(`../www/${d}/games/`, import.meta.url);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
export const literals = (file, src) => {
  let s = strip(src);
  if (file === 'ink.js') s = s.replace(/export const COLOURS = \[[\s\S]*?\];/, '');
  return s.match(LITERAL) || [];
};

test('the check finds a literal, and allows only the inks', () => {
  assert.equal(literals('a.css', '.a { color: #fff; background: rgba(0, 0, 0, .2) } /* #123 */').length, 2);
  assert.equal(literals('ink.js', "export const COLOURS = [{ hex: '#217bf8' }];\nconst x = '#fff';").length, 1);
});

for (const d of ['css', 'js']) for (const file of fs.readdirSync(dir(d)).filter((f) => /\.(css|js)$/.test(f))) {
  test(`${d}/games/${file}: no colour literal`, () => {
    assert.deepEqual(literals(file, fs.readFileSync(new URL(file, dir(d)), 'utf8')), []);
  });
}
