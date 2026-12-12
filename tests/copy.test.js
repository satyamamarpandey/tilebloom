// Store and in-app copy rules (DESIGN-v2 §1, DESIGN-v3 §11 WP6 and §13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (dir, ext) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, ext) : ext.some((x) => e.name.endsWith(x)) ? [p] : [];
});
const META = 'fastlane/metadata/android/en-US';
// www/js/words/ holds dictionary data ("cure", "treat" are words), not copy: skipped
const FILES = ['README.md', 'PLAY_STORE.md', 'www/index.html', ...walk('fastlane/metadata', ['.txt']),
  ...walk('www/js', ['.js']).filter((f) => !f.startsWith(path.join('www', 'js', 'words')))];

// forbidden anywhere in UI or store text: IQ, intelligence, smarter, brain age, cure, treat,
// improve memory loss, any medical or percentile claim
const FORBIDDEN = [/\bIQ\b/, /\bintelligen/i, /\bsmarter\b/i, /brain[- ]age/i, /\bcur(e|es|ed|ing)\b/i, /\btreat(s|ed|ing|ment)?\b/i, /improves? (your )?memory/i, /\bpercentile/i, /\bclinical/i, /\bdoctor/i];

test('no forbidden claims in README, store text, index.html or the app code', () => {
  const hits = [];
  for (const f of FILES) {
    read(f).split('\n').forEach((line, i) => { for (const re of FORBIDDEN) if (re.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`); });
  }
  assert.deepEqual(hits, []);
});

test('README and store text state "4,100 levels in 410 stages"', () => {
  for (const f of ['README.md', 'PLAY_STORE.md', `${META}/full_description.txt`]) assert.match(read(f), /4,100 levels in 410 stages/, f);
  assert.match(read(`${META}/short_description.txt`), /4,100 levels/);
  // no other publisher's trademark in the listing or the app (DESIGN-v3.3 §7)
  for (const f of FILES) assert.doesNotMatch(read(f), /wordle/i, f);
});

test('Play Store text limits: title ≤ 30, short ≤ 80, full ≤ 4,000, release notes ≤ 500', () => {
  const len = (p) => [...read(p).trim()].length;
  assert.ok(len(`${META}/title.txt`) <= 30);
  assert.ok(len(`${META}/short_description.txt`) <= 80);
  assert.ok(len(`${META}/full_description.txt`) <= 4000);
  for (const f of walk(`${META}/changelogs`, ['.txt'])) assert.ok(len(f) <= 500, f);
  assert.ok(fs.existsSync(path.join(root, META, 'changelogs/default.txt')));
});

test('the disclaimer and the Focus Score caption stay', () => {
  assert.match(read(`${META}/full_description.txt`), /It is not a medical product\./);
  assert.match(read('www/index.html'), /It is not a medical product\./);
  assert.match(read('www/index.html'), /Reflects your play in Tilebloom only\./);
});

test('no rating pre-prompt anywhere in the app (in-app review policy)', () => {
  // comment lines are skipped (rate.js documents the rule by quoting the forbidden question)
  for (const f of ['www/index.html', ...walk('www/js', ['.js'])]) {
    const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    assert.doesNotMatch(code, /enjoying tilebloom|like (the|this) app|rate us/i, f);
  }
});
