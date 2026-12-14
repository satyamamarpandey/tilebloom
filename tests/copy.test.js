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
const FORBIDDEN = [/\bIQ\b/, /\b(iq|intelligence) test/i, /\bbrain ?bloom/i, /\bmind ?bloom/i, /\bintelligen/i, /\bsmarter\b/i, /brain[- ]age/i, /\bcur(e|es|ed|ing)\b/i, /\btreat(s|ed|ing|ment)?\b/i, /improves? (your )?memory/i, /\bpercentile/i, /\bclinical/i, /\bdoctor/i];

test('no forbidden claims in README, store text, index.html or the app code', () => {
  const hits = [];
  for (const f of FILES) {
    read(f).split('\n').forEach((line, i) => { for (const re of FORBIDDEN) if (re.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`); });
  }
  assert.deepEqual(hits, []);
});

test('README and store text state "2,000 levels" (4.0: ten brain games)', () => {
  for (const f of ['README.md', `${META}/full_description.txt`]) assert.match(read(f), /2,000 levels in 200 zones/, f);
  assert.match(read('PLAY_STORE.md'), /2,000 levels in 200 zones/);
  assert.match(read(`${META}/short_description.txt`), /2,000 levels/);
  for (const f of ['README.md', 'PLAY_STORE.md', ...walk('fastlane/metadata', ['.txt'])]) assert.doesNotMatch(read(f), /4,100|410 stages/, f);
  // no other publisher's trademark in the listing or the app (DESIGN-v3.3 §7)
  for (const f of FILES) assert.doesNotMatch(read(f), /wordle/i, f);
});

test('the listing and the app are called Thinkbloom', () => {
  assert.equal(read(`${META}/title.txt`).trim(), 'Brain Games: Thinkbloom');
  assert.match(read('www/index.html'), /<title>Thinkbloom[^<]*<\/title>/);
  assert.match(read('www/manifest.webmanifest'), /"name": "Thinkbloom/);
  assert.equal(JSON.parse(read('capacitor.config.json')).appName, 'Thinkbloom');
  assert.match(read('android/app/src/main/res/values/strings.xml'), /<string name="app_name">Thinkbloom<\/string>/);
  assert.match(read('ios/App/App/Info.plist'), /<key>CFBundleDisplayName<\/key>\s*<string>Thinkbloom<\/string>/);
  // no player-facing Tilebloom left (the save key, cache name and keystore file keep the old name)
  for (const f of ['www/index.html', 'www/privacy.html', 'www/licenses.html', 'www/manifest.webmanifest', ...walk('fastlane/metadata', ['.txt'])]) {
    assert.doesNotMatch(read(f), /Tilebloom/, f);
  }
});

test('no Mahjong or Zen Hunt left in the app or the listing (What\'s new and comments aside)', () => {
  const hits = [];
  const files = ['www/index.html', ...walk('www/js', ['.js']).filter((f) => !f.startsWith(path.join('www', 'js', 'words'))), ...walk('www/css', ['.css']), ...walk('fastlane/metadata', ['.txt']).filter((f) => !f.includes('changelogs'))];
  for (const f of files) {
    let src = read(f);
    if (f.endsWith('onboard.js')) src = src.replace(/export const WHATS_NEW = \{[\s\S]*?\n\};/, '');
    // retired trophies keep their names and texts: they are listed under "Classic" for players who earned them
    if (f.endsWith('achievements.js') || f.endsWith('trophies.js')) continue;
    src.split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      if (/mahjong|zen hunt/i.test(code) && !/games\.mahjong|LEGACY|legacyMahjong|'mahjong'/.test(code)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(hits, []);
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
  assert.match(read(`${META}/full_description.txt`), /Thinkbloom is for practice and fun\. It is not a medical product\./);
  assert.match(read('www/index.html'), /Thinkbloom is for practice and fun\. It is not a medical product\./);
  assert.match(read('www/index.html'), /Reflects your play in Thinkbloom only\./);
});

test('no rating pre-prompt anywhere in the app (in-app review policy)', () => {
  // comment lines are skipped (rate.js documents the rule by quoting the forbidden question)
  for (const f of ['www/index.html', ...walk('www/js', ['.js'])]) {
    const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    assert.doesNotMatch(code, /enjoying (tilebloom|thinkbloom)|like (the|this) app|rate us/i, f);
  }
});

// DESIGN-v5 §2.4 rule 4 (WP2): every button shows a word; an icon may sit beside it, never alone.
test('every <button> in index.html has visible text, not only an aria-label', () => {
  const html = read('www/index.html');
  const bad = [];
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, 'x').trim();
    if (!text) bad.push(m[0].slice(0, 90));
  }
  assert.deepEqual(bad, []);
});
