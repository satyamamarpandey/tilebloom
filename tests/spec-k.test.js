// 5.2 (DESIGN-v5.2 §1.1, B1): build(l, s).k is the shell's clock scale for every game. Glow Grid used
// to overwrite it with its lit count, which stretched every Glow clock by 1.6 to 14 times.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockScale } from '../www/js/progress.js';

const IDS = ['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'sudoku', 'path', 'piece', 'chain', 'forge'];

for (const id of IDS) {
  test(`${id}: spec.k === clockScale(level, shift), levels 1 to 200, shifts -7, 0, +5`, async () => {
    const mod = await import(`../www/js/games/${id}.js`);
    const build = mod.build || mod.default.build;
    for (let l = 1; l <= 200; l++) {
      for (const s of [-7, 0, 5]) assert.equal(build(l, s).k, clockScale(l, s), `${id} level ${l} shift ${s}`);
    }
  });
}
