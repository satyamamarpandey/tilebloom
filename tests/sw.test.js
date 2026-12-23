// The offline cache (sw.js) lists every script and style the app can load, and nothing that is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const www = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../www');
const src = fs.readFileSync(path.join(www, 'sw.js'), 'utf8');
const FILES = new Function(`return ${src.match(/const FILES = ([\s\S]*?\]);\n/)[1]}`)();
const walk = (d) => fs.readdirSync(path.join(www, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name).split(path.sep).join('/')]));

test('sw.js precaches every js, css and font file (the games load lazily, so offline needs them all)', () => {
  const all = [...walk('js'), ...walk('css'), ...walk('fonts')].filter((f) => /\.(js|css|woff2|txt)$/.test(f));
  assert.deepEqual(all.filter((f) => !FILES.includes(f)), []);
  assert.deepEqual(FILES.filter((f) => f !== './' && !fs.existsSync(path.join(www, f))), []);
  assert.match(src, /const CACHE = 'tilebloom-v\d+'/);
});
