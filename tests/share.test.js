// Share texts (DESIGN-v3 §8.3, WP5 acceptance): snapshots for the four kinds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultText, LISTING_URL } from '../www/js/share.js';

const URL = 'https://play.google.com/store/apps/details?id=com.thinkbloom.braingames';

test('listing URL', () => { assert.equal(LISTING_URL, URL); });

test('snapshots', () => {
  assert.equal(resultText('session', { game: 'spin', level: 34, stars: 3, score: 1621 }), `Brain Games · Spin Hunt level 34 · ★★★ · 1,621 points\n${URL}`);
  assert.equal(resultText('workout', { streak: 24 }), `Brain Games · Stage done · 24-day streak\n${URL}`);
  assert.equal(resultText('workout', { streak: 3, stage: 12 }), `Brain Games · Stage 12 done · 3-day streak\n${URL}`);
  assert.equal(resultText('campaign', { game: 'spin', levels: 200 }), `Brain Games · Spin Hunt campaign complete · 200 levels\n${URL}`);
  assert.equal(resultText('app'), `Brain Games: quick puzzles for words, math, memory and logic. Offline, no ads.\n${URL}`);
});

test('partial stars and renamed games', () => {
  assert.equal(resultText('session', { game: 'sum', level: 2, stars: 1, score: 80 }), `Brain Games · Math Rush level 2 · ★☆☆ · 80 points\n${URL}`);
  assert.equal(resultText('session', { game: 'vine', level: 7, stars: 2, score: 5 }), `Brain Games · Letter Lock level 7 · ★★☆ · 5 points\n${URL}`);
});

test('every text ends with the listing URL and makes no claims', () => {
  for (const k of ['session', 'workout', 'campaign', 'app', 'unknown']) {
    const t = resultText(k, { game: 'glow', level: 1, stars: 2, score: 10, streak: 1 });
    assert.ok(t.endsWith(URL), k);
    assert.doesNotMatch(t, /\bIQ\b|brain ?(training|health|age)|smarter|medical|percentile|mahjong|tilebloom/i);
  }
});

test('gameNameOf names all fifteen games (share cards, WP18)', async () => {
  const { gameNameOf } = await import('../www/js/share.js');
  const { GAME_META } = await import('../www/js/progress.js');
  for (const g of GAME_META) assert.equal(gameNameOf(g.id), g.name, g.id);
  assert.equal(gameNameOf('nope'), 'Brain Games');
});
