// Challenge links (DESIGN-v5 §6.9): build and parse, and every check on the way in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../www/js/challenge.js';
import * as P from '../www/js/progress.js';
import { LISTING_URL } from '../www/js/share.js';

const SITE = 'https://example.test/thinkbloom';

test('URL round trip for every game, both styles', () => {
  for (const game of P.ALL_GAME_IDS) {
    for (const mode of ['r', 't']) {
      const c = { game, level: 12, score: 2340, mode };
      const u = C.url(c, SITE);
      assert.equal(u, `${SITE}/c/?g=${game}&l=12&s=2340&m=${mode}`);
      assert.deepEqual(C.parse(u), c);
      assert.deepEqual(C.parse(new URL(u).search), c);
      assert.deepEqual(C.parse(new URL(u).searchParams), c);
    }
  }
  assert.deepEqual(C.parse('https://example.test/c/?g=sum&l=9999&s=10000000&m=t#x'), { game: 'sum', level: 9999, score: 1e7, mode: 't' });
  assert.deepEqual(C.parse('?g=sum&l=1&s=0&m=r'), { game: 'sum', level: 1, score: 0, mode: 'r' });
});

test('the share text: the score, the game and level, the link (the listing while no site is set)', () => {
  const c = { game: 'sum', level: 12, score: 2340, mode: 'r' };
  assert.equal(C.text(c, SITE), `I scored 2,340 in Math Rush level 12. Can you beat it? ${SITE}/c/?g=sum&l=12&s=2340&m=r`);
  assert.equal(C.text(c, ''), `I scored 2,340 in Math Rush level 12. Can you beat it? ${LISTING_URL}`);
  assert.equal(C.url(c, ''), null);
  assert.equal(C.text(c), C.SITE ? C.text(c, C.SITE) : C.text(c, ''));
});

test('rejects unknown games, levels out of range, bad scores and modes', () => {
  const bad = [
    '', '?', 'g=sum', '?g=mahjong&l=1&s=1&m=r', '?g=SUM&l=1&s=1&m=r', '?g=__proto__&l=1&s=1&m=r', '?g=constructor&l=1&s=1&m=r',
    '?g=sum&l=0&s=1&m=r', '?g=sum&l=10000&s=1&m=r', '?g=sum&l=-3&s=1&m=r', '?g=sum&l=1.5&s=1&m=r', '?g=sum&l=abc&s=1&m=r', '?g=sum&s=1&m=r',
    '?g=sum&l=1&s=-1&m=r', '?g=sum&l=1&s=10000001&m=r', '?g=sum&l=1&s=1e5&m=r', '?g=sum&l=1&s=&m=r', '?g=sum&l=1&m=r',
    '?g=sum&l=1&s=1&m=x', '?g=sum&l=1&s=1&m=', '?g=sum&l=1&s=1', '?g=sum&l=1&s=1&m=R', null, undefined, 42,
  ];
  for (const b of bad) assert.equal(C.parse(b), null, String(b));
});

test('the challenge page and the asset links template', () => {
  const page = fs.readFileSync(new URL('../site/c/index.html', import.meta.url), 'utf8');
  assert.match(page, /referrer=utm_source%3Dchallenge%26utm_medium%3Dshare%26utm_campaign%3D\$\{g\}/);
  assert.match(page, /Already installed\? Open the app/);
  assert.doesNotMatch(page, /analytics|gtag|googletagmanager|cookie\s*=|fetch\(|XMLHttpRequest|sendBeacon/i);
  for (const id of P.ALL_GAME_IDS) assert.match(page, new RegExp(`\\b${id}: '${P.gameMeta(id).name}'`), id);
  const links = JSON.parse(fs.readFileSync(new URL('../site/.well-known/assetlinks.json', import.meta.url), 'utf8'));
  assert.equal(links[0].target.package_name, 'com.thinkbloom.braingames');
  const manifest = fs.readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /android:autoVerify="true"/);
  assert.match(manifest, /android:scheme="https" android:host="\$\{challengeHost\}"/);
});

test('a challenge round records points only: the level, stars and records stay', () => {
  const d = { xp: 0, level: 1, stars: {}, hunt: { level: 1, best: {} }, streak: P.freshStreak(), v3: {} };
  P.ensureGames(d);
  d.games.sum.level = 3;
  const s = P.record(d, { game: 'sum', level: 40, mode: 'challenge', passed: true, q: 0.9, score: 5000 });
  assert.equal(d.games.sum.level, 3);
  assert.deepEqual(d.games.sum.stars, {});
  assert.deepEqual(d.games.sum.best, {});
  assert.equal(s.challenge, true);
  assert.ok(s.xp > 0 && s.stars > 0);
  assert.equal(d.xp, s.xp);
});
