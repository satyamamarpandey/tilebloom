// Store and in-app copy rules (DESIGN-v2 §1, DESIGN-v3 §11 WP6 and §13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PILLARS } from '../tools/brand.mjs';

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

test('README, PLAY_STORE.md and both store descriptions state "3,000 levels" (5.0: fifteen brain games)', () => {
  for (const f of ['README.md', 'PLAY_STORE.md', `${META}/full_description.txt`]) assert.match(read(f), /3,000 levels, in groups of ten,/, f);
  // the app never says "zone" to the player, so the listing does not either
  for (const f of walk('fastlane/metadata', ['.txt'])) assert.doesNotMatch(read(f), /\bzones?\b/i, f);
  for (const f of ['README.md', 'PLAY_STORE.md', ...walk('fastlane/metadata', ['.txt'])]) assert.doesNotMatch(read(f), /2,000 levels|200 zones|4,100|410 stages/, f);
  // the owner's short description, exactly (78 of 80)
  const short = read(`${META}/short_description.txt`).trim();
  assert.equal(short, 'Daily brain games: memory, focus, logic, word and math puzzles to play offline');
  assert.ok([...short].length <= 80);
  assert.match(read(`${META}/full_description.txt`), /fifteen brain games/);
  // the topics people look for, in sentences; nothing about conditions or getting better at concentrating
  const full = read(`${META}/full_description.txt`);
  for (const w of ['brain games', 'focus', 'memory games', 'logic puzzles', 'word games', 'math games', 'brain training']) assert.ok(full.toLowerCase().includes(w), w);
  for (const f of FILES) assert.doesNotMatch(read(f), /\bADHD\b|\b(improves?|boosts?|sharpens?|increases?) (your )?(focus|concentration|attention|memory)/i, f);
  // no other publisher's trademark in the listing or the app (DESIGN-v3.3 §7)
  for (const f of FILES) assert.doesNotMatch(read(f), /wordle/i, f);
});

test('the icon is an H around a brass point on flat ink (6.0 §9), with no petals and no Mahjong tile artwork; the splash has a dark twin', () => {
  const svg = read('www/icons/icon.svg');
  assert.doesNotMatch(svg, /<ellipse|Gradient|<text/);
  for (const d of [...PILLARS, '<circle cx="256" cy="256" r="52" fill="#E2B04A"/>']) assert.ok(svg.includes(d), d);
  // the same mark on the challenge page and the share card
  for (const d of PILLARS) for (const f of ['site/c/index.html', 'www/js/sharecard.js']) assert.ok(read(f).includes(d), f);
  for (const f of ['site/c/index.html', 'www/js/sharecard.js', 'www/icons/icon.svg', 'android/app/src/main/res/drawable/ic_stat_petal.xml']) assert.doesNotMatch(read(f), /68[ ,]68/, `${f}: the old B`);
  assert.deepEqual([...new Set(svg.match(/#[0-9A-F]{6}/gi))].sort(), ['#16202A', '#2F3B48', '#E2B04A', '#F5F2EA']); // ink, keyline, brass, paper
  assert.match(read('android/app/src/main/res/values/ic_launcher_background.xml'), /#16202A/);
  const res = path.join(root, 'android/app/src/main/res');
  for (const d of fs.readdirSync(res).filter((x) => /^drawable/.test(x) && !/-night/.test(x) && fs.existsSync(`${res}/${x}/splash.png`))) {
    assert.ok(fs.existsSync(`${res}/${d.replace(/^drawable(-port|-land)?/, '$&-night')}/splash.png`), `${d}: dark splash`);
  }
  assert.doesNotMatch(svg, /#c62f2b|#c9a86a|#fffaf0|tile|mahjong/i);
  for (const f of ['README.md', 'PLAY_STORE.md', 'tools/store-assets.mjs', 'tools/make-icons.mjs']) assert.doesNotMatch(read(f), /mahjong (tile|artwork|icon)/i, f);
  assert.match(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), /<monochrome android:drawable="@mipmap\/ic_launcher_monochrome"\/>/);
});

test('the store title is HyperFocus: Brain Games and the launcher label HyperFocus', () => {
  assert.equal(read(`${META}/title.txt`).trim(), 'HyperFocus: Brain Games');
  assert.match(read('www/index.html'), /<title>HyperFocus: Brain Games<\/title>/);
  const man = JSON.parse(read('www/manifest.webmanifest'));
  assert.deepEqual([man.name, man.short_name], ['HyperFocus: Brain Games', 'HyperFocus']);
  assert.equal(JSON.parse(read('capacitor.config.json')).appName, 'HyperFocus');
  assert.match(read('android/app/src/main/res/values/strings.xml'), /<string name="app_name">HyperFocus<\/string>/);
  assert.match(read('android/app/src/main/res/values/strings.xml'), /<string name="title_activity_main">HyperFocus<\/string>/);
  assert.match(read('ios/App/App/Info.plist'), /<key>CFBundleDisplayName<\/key>\s*<string>HyperFocus<\/string>/);
  const keys = read('fastlane/metadata/en-US/keywords.txt').trim();
  assert.equal(keys, 'focus,memory,logic,puzzle,sudoku,word,math,training,concentration,daily');
  assert.ok(keys.length <= 100);
  // "Brain Games" is only ever the second half of the full name (the What's-new history aside)
  for (const f of ['README.md', 'PLAY_STORE.md', 'PRIVACY.html', 'site/c/index.html', 'capacitor.config.json', 'www/index.html', 'www/privacy.html', 'www/licenses.html', 'www/manifest.webmanifest', ...walk('www/js', ['.js']), ...walk('fastlane/metadata', ['.txt'])]) {
    const src = read(f).replace(/export const WHATS_NEW = \{[\s\S]*?\n\};/, '').replace('called Brain Games until 6.0', '');
    assert.doesNotMatch(src.replaceAll('HyperFocus: Brain Games', ''), /Brain Games/, f);
  }
  // the root privacy page is www/privacy.html with its two paths written from the root
  assert.equal(read('PRIVACY.html'), read('www/privacy.html').replace('url(fonts/', 'url(www/fonts/').replace('href="index.html"', 'href="www/index.html"'));
  // no player-facing Tilebloom left (the save key, cache name and keystore file keep the old name)
  for (const f of ['PRIVACY.html', 'site/c/index.html', 'www/index.html', 'www/privacy.html', 'www/licenses.html', 'www/manifest.webmanifest', ...walk('fastlane/metadata', ['.txt'])]) {
    assert.doesNotMatch(read(f), /Tilebloom/, f);
  }
  // the files a player shares or saves carry the current name
  assert.match(read('www/js/native.js'), /name = 'hyperfocus\.png'/);
  assert.match(read('www/js/settings2.js'), /download="hyperfocus-backup\.txt"/);
  for (const f of ['www/index.html', ...walk('www/js', ['.js'])]) assert.doesNotMatch(read(f), /(thinkbloom|tilebloom)[\w-]*\.(png|txt)/i, f);
  assert.match(read('ios/App/App/Info.plist'), /<key>CFBundleName<\/key>\s*<string>HyperFocus<\/string>/);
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

test('the disclaimer and the Overall score caption stay', () => {
  assert.match(read(`${META}/full_description.txt`), /HyperFocus is for practice and fun\. It is not a medical product\./);
  assert.match(read('www/index.html'), /HyperFocus is for practice and fun\. It is not a medical product\./);
  assert.match(read('www/index.html'), /Based on your play in HyperFocus only\./);
});

test('no rating pre-prompt anywhere in the app (in-app review policy)', () => {
  // comment lines are skipped (rate.js documents the rule by quoting the forbidden question)
  for (const f of ['www/index.html', ...walk('www/js', ['.js'])]) {
    const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    assert.doesNotMatch(code, /enjoying (tilebloom|thinkbloom|brain games|hyperfocus)|like (the|this) app|rate us/i, f);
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

// ---------------------------------------------------------------- words (DESIGN-v5 §2.9)
// string literals of a JS source, with ${…} replaced by N (nested templates handled)
function literals(src){
  const out=[]; let i=0;
  const readTpl=()=>{ let s=''; i++; while(i<src.length&&src[i]!=='`'){ if(src[i]==='\\'){s+=src[i+1];i+=2;continue;} if(src[i]==='$'&&src[i+1]==='{'){ i+=2; let d=1; while(i<src.length&&d>0){ const c=src[i]; if(c==='`'){ out.push(readTpl()); continue;} if(c==="'"||c==='"'){ out.push(readQ(c)); continue;} if(c==='{')d++; if(c==='}')d--; i++; } s+='N'; continue;} s+=src[i++]; } i++; return s; };
  const readQ=(q)=>{ let s=''; i++; while(i<src.length&&src[i]!==q&&src[i]!=='\n'){ if(src[i]==='\\'){s+=src[i+1];i+=2;continue;} s+=src[i++]; } i++; return s; };
  while(i<src.length){ const c=src[i];
    if(c==='/'&&src[i+1]==='/'){ while(i<src.length&&src[i]!=='\n') i++; continue; }
    if(c==='/'&&src[i+1]==='*'){ i=src.indexOf('*/',i+2); i=i<0?src.length:i+2; continue; }
    if(c==='`'){ out.push(readTpl()); continue; }
    if(c==="'"||c==='"'){ out.push(readQ(c)); continue; }
    if(c==='/'&&/[=(,:!&|?]\s*$/.test(src.slice(Math.max(0,i-3),i))){ i++; while(i<src.length&&src[i]!=='/'&&src[i]!=='\n'){ if(src[i]==='\\') i++; if(src[i]==='['){ while(i<src.length&&src[i]!==']') i++; } i++; } i++; continue; }
    i++; }
  return out;
}
// UI strings: string literals in www/js that read as words (the word lists and comments skipped,
// selectors, class lists and code-like strings skipped), and the text of index.html.
function uiStrings() {
  const out = [];
  for (const f of walk('www/js', ['.js']).filter((x) => !x.startsWith(path.join('www', 'js', 'words')))) {
    let src = read(f);
    // the What's-new history keeps its old wording
    if (f.endsWith('onboard.js')) src = src.replace(/export const WHATS_NEW = \{[\s\S]*?\n\};/, '');
    for (let t of literals(src)) {
      t = t.replace(/<[^>]*>/g, ' | ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
      if (!/[A-Za-z]{2,}/.test(t) || !/ /.test(t) || /^[#.[:]|=>|[;{}=]|^[a-z-]+( [a-z-]+)*$/.test(t)) continue;
      out.push([f, t]);
    }
  }
  const html = read('www/index.html').replace(/<script[\s\S]*?<\/script>/g, '');
  for (const t of html.replace(/<[^>]*>/g, '\n').split('\n').map((x) => x.trim()).filter(Boolean)) out.push(['www/index.html', t]);
  return out;
}

test('UI words: no zone (outside the level map), XP, fail, lose or "lost your"', () => {
  const BANNED = [/\bzones?\b/i, /\bXP\b/, /\bfail(ed|s)?\b/i, /\blose\b/i, /lost your/i];
  const hits = [];
  for (const [f, t] of uiStrings()) {
    for (const re of BANNED) if (re.test(t) && !(f.endsWith('journey.js') && /zone/i.test(t))) hits.push(`${f}: ${t.slice(0, 90)}`);
  }
  assert.deepEqual(hits, []);
});

test('UI sentences are at most 14 words', () => {
  const long = [];
  for (const [f, t] of uiStrings()) {
    for (const sen of t.split(/[.!?:;·|]\s|\s\|\s/)) {
      const words = sen.split(/\s+/).filter((x) => /[A-Za-z0-9]/.test(x));
      if (words.length > 14) long.push(`${f}: ${words.length} words: ${sen.slice(0, 100)}`);
    }
  }
  assert.deepEqual(long, []);
});

test('6.0.0 everywhere: package, app, settings row, Android fallback, iOS, What\'s new lines, store text', async () => {
  const V = '6.0.0';
  assert.equal(JSON.parse(read('package.json')).version, V);
  assert.equal(JSON.parse(read('package-lock.json')).version, V);
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, V);
  assert.match(read('www/js/native.js'), /APP_VERSION = '6\.0\.0'/);
  assert.match(read('www/index.html'), /id="app-version">6\.0\.0</);
  assert.match(read('android/app/build.gradle'), /VERSION_NAME'\) \?: '6\.0\.0'/);
  assert.match(read('android/app/build.gradle'), /VERSION_CODE'\) \?: '5'\)/);
  assert.match(read('.github/workflows/build.yml'), /VERSION_NAME: 6\.0\.0/);
  assert.match(read('ios/App/App.xcodeproj/project.pbxproj'), /MARKETING_VERSION = 6\.0\.0;/);
  assert.match(read('ios/App/App.xcodeproj/project.pbxproj'), /CURRENT_PROJECT_VERSION = 5;/);
  assert.doesNotMatch(read('ios/App/App.xcodeproj/project.pbxproj'), /MARKETING_VERSION = 5\.2\.0;|CURRENT_PROJECT_VERSION = 4;/);
  assert.match(read('android/app/build.gradle'), /applicationId "com\.thinkbloom\.braingames"/);
  assert.match(read('www/sw.js'), /const CACHE = 'tilebloom-v27'/);
  const { WHATS_NEW, whatsNewLines } = await import('../www/js/onboard.js');
  const lines = [
    'The app is now called HyperFocus.',
    'A new look, in light and dark.',
    'Your colours are in Settings, under Colour.',
    'See your week on Me.',
  ];
  assert.deepEqual(WHATS_NEW[V], lines);
  assert.deepEqual(whatsNewLines('5.2.0'), lines, 'from 5.2: the four lines');
  assert.deepEqual(whatsNewLines('5.1.0'), lines, 'from 5.1: the same four (the 5.2 words have changed again)');
  // the store listing's What's new: the same four lines
  assert.equal(read(`${META}/changelogs/default.txt`).trim(), lines.join('\n'));
  // from 5.0: also 5.1's line
  assert.deepEqual(whatsNewLines('5.0.0'), [...lines, WHATS_NEW['5.1.0'][0]]);
  // a player coming from 4.x hears about the clock too, but not about Relaxed; five lines at most
  const from4 = whatsNewLines('4.0.0');
  assert.deepEqual(from4, [...lines, WHATS_NEW['5.1.0'][0]]);
  assert.ok(!from4.some((l) => /Relaxed/.test(l)));
  assert.deepEqual(whatsNewLines(null), from4, 'the Settings row shows the same five');
  assert.deepEqual(WHATS_NEW['5.0.0'].length, 5, '5.0.0 kept as history');
  assert.deepEqual(WHATS_NEW['5.1.0'], ['Every game now has a clock. Turn it off in Settings if you need to.'], '5.1.0 kept as history');
  assert.equal(WHATS_NEW['5.2.0'].length, 3, '5.2.0 kept as history');
});

// 5.2 (DESIGN-v5.2 §2.1, WP3): one set of plain words. None of these appears anywhere in the app code or
// pages (comments included), case-insensitive.
const BANNED = ['rain check', 'Focus Score', 'Zone ', 'slip', "Today's five", 'Today’s five', 'Daily Grid', 'Daily Forge', 'Daily Mix',
  'Daily Word', 'Daily Path', '2nd try', 'Adapt difficulty', 'No timer', 'Boss beaten', 'Twists so far', 'Player level', 'h left',
  ' · Seedling', ' · Sprout', ' · Bud', ' · Bloom', ' · Garden', ' · Grove'];
test('5.2: banned words are gone from www (WP3)', () => {
  const files = [...walk('www', ['.html']), ...walk('www/js', ['.js']).filter((f) => !f.startsWith(path.join('www', 'js', 'words')))];
  const hits = [];
  for (const f of files) {
    read(f).split('\n').forEach((line, i) => {
      const low = line.toLowerCase();
      for (const w of BANNED) if (low.includes(w.toLowerCase())) hits.push(`${f}:${i + 1}: "${w}" in ${line.trim().slice(0, 90)}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('5.2: the new words are used (spare day, Overall score, Today\'s 5 puzzles, Adjust to me, Play without a clock)', () => {
  const html = read('www/index.html');
  for (const w of ["Today's 5 puzzles", 'Adjust to me', 'Easier after misses, harder after wins', 'Play without a clock', 'For anyone who needs more time',
    'Adds stripes and dots to colours', 'Leave game', 'All levels', 'Spare day', 'All 5 puzzles']) assert.ok(html.includes(w), w);
  assert.match(read('www/js/calendar.js'), / spare day/);
  assert.ok(html.includes('A spare day covers a day you miss.'));
  assert.match(read('www/js/hub.js'), /Overall score /);
  // 6.0 (DESIGN-v6 §6.9): "Brain score" is only left in the What's-new history
  for (const f of ['www/index.html', ...walk('www/js', ['.js'])]) {
    if (f.includes(`${path.sep}words${path.sep}`)) continue;
    const src = f.endsWith('onboard.js') ? read(f).replace(/export const WHATS_NEW = \{[\s\S]*?\n\};/, '') : read(f);
    assert.doesNotMatch(src, /Brain score/i, f);
  }
});

test('6.0 icons (DESIGN-v6 §8): one family, every key the code reads, no fixed colours', async () => {
  const { ICONS } = await import('../www/js/icons.js');
  const { ALL_GAME_IDS, SKILLS } = await import('../www/js/progress.js');
  const need = [...ALL_GAME_IDS, ...SKILLS.map((x) => x.icon), 'check', 'chevronR', 'chevronD', 'close', 'lock', 'share', 'map', 'info', 'flame', 'calendar', 'flag', 'drop',
    'sparkle', 'clock', 'tick', 'up', 'redo', 'back', 'appearance', 'palette', 'sound', 'vib', 'contrast', 'text'];
  for (const m of read('www/index.html').matchAll(/data-icon="(\w+)"/g)) need.push(m[1]);
  for (const f of walk('www/js', ['.js'])) for (const m of read(f).matchAll(/\bICONS\.(\w+)/g)) need.push(m[1]);
  for (const k of new Set(need)) assert.ok(ICONS[k], k);
  for (const [k, v] of Object.entries(ICONS)) {
    assert.match(v, /viewBox="0 0 24 24"/, k);
    assert.match(v, /stroke-width="1\.75" stroke-linecap="round" stroke-linejoin="round"/, k);
    assert.doesNotMatch(v, /#[0-9a-f]{3,8}\b|rgb/i, k);
  }
});
