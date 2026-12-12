// Share texts (DESIGN-v3 §8.3, WP5 acceptance): snapshots for the four kinds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultText, LISTING_URL } from '../www/js/share.js';

const URL = 'https://play.google.com/store/apps/details?id=com.thinkbloom.braingames';

test('listing URL', () => { assert.equal(LISTING_URL, URL); });

test('snapshots', () => {
  assert.equal(resultText('session', { game: 'spin', level: 34, stars: 3, score: 1621 }), `Tilebloom · Spin Hunt Level 34 · ★★★ · 1,621 points\n${URL}`);
  assert.equal(resultText('workout', { streak: 24 }), `Tilebloom · Mind Trail stage done · 24-day streak\n${URL}`);
  assert.equal(resultText('campaign', { game: 'spin', levels: 200 }), `Tilebloom · Spin Hunt campaign complete · 200 levels\n${URL}`);
  assert.equal(resultText('app'), `Tilebloom: calm daily focus games and Mahjong. Offline, no ads.\n${URL}`);
});

test('partial stars and other games', () => {
  assert.equal(resultText('session', { game: 'sum', level: 2, stars: 1, score: 80 }), `Tilebloom · Sum Sprint Level 2 · ★☆☆ · 80 points\n${URL}`);
  assert.equal(resultText('campaign', { game: 'mahjong', levels: 2000 }), `Tilebloom · Mahjong campaign complete · 2,000 levels\n${URL}`);
});

test('every text ends with the listing URL and makes no claims', () => {
  for (const k of ['session', 'workout', 'campaign', 'app', 'unknown']) {
    const t = resultText(k, { game: 'glow', level: 1, stars: 2, score: 10, streak: 1 });
    assert.ok(t.endsWith(URL), k);
    assert.doesNotMatch(t, /\bIQ\b|brain|smarter|medical|percentile/i);
  }
});
