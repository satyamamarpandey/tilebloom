// This week on Me (DESIGN-v6 §11.2, §12): the per-day log v3.days and the most / least played line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../www/js/progress.js';
import { weekHTML } from '../www/js/hub.js';

const D = '2026-12-23'; // a Wednesday
const ago = (n) => P.addDays(D, -n);
const save = (days = {}) => ({ xp: 0, games: {}, v3: { days, owned: [...P.ALL_GAME_IDS] } });

test('every finished game counts once in the day log, under its skill; the goal still counts the same', () => {
  const d = save();
  P.tickGoal(d, D, 'glow'); P.tickGoal(d, D, 'stones'); P.tickGoal(d, D, 'sum');
  assert.deepEqual(d.v3.days, { [D]: { n: 3, sk: { memory: 2, speed: 1 } } });
  assert.equal(d.v3.goal.n, 3);
  P.tickGoal(d, D, 'mahjong'); // a retired game has no skill, but it was a game
  assert.deepEqual(d.v3.days[D], { n: 4, sk: { memory: 2, speed: 1 } });
});

test('the log keeps 14 days', () => {
  const d = save({ [ago(14)]: { n: 1, sk: {} }, [ago(13)]: { n: 2, sk: {} }, [ago(1)]: { n: 1, sk: {} } });
  P.logDay(d, D, 'spin');
  assert.deepEqual(Object.keys(d.v3.days).sort(), [ago(13), ago(1), D]);
});

test('weekView: the last seven days ending today, games and days played', () => {
  const d = save({ [ago(7)]: { n: 9, sk: { words: 9 } }, [ago(6)]: { n: 3, sk: { memory: 3 } }, [ago(2)]: { n: 2, sk: { logic: 2 } }, [D]: { n: 1, sk: { memory: 1 } } });
  const w = P.weekView(d, D);
  assert.deepEqual(w.days.map((x) => x.day), [ago(6), ago(5), ago(4), ago(3), ago(2), ago(1), D]);
  assert.deepEqual(w.days.map((x) => x.n), [3, 0, 0, 0, 2, 0, 1]);
  assert.deepEqual(w.days.map((x) => x.today), [false, false, false, false, false, false, true]);
  assert.deepEqual([w.games, w.played, w.ready], [6, 3, true], 'the eighth day back is not in the week');
  assert.equal(w.most, 'Memory');
});

test('most and least played: by number of games, only skills the player has a game for', () => {
  const sk = { attention: 2, memory: 5, speed: 2, flex: 2, logic: 3, words: 1 };
  const d = save({ [ago(1)]: { n: 15, sk }, [D]: { n: 1, sk: { memory: 1 } } });
  let w = P.weekView(d, D);
  assert.deepEqual([w.most, w.least], ['Memory', 'Words']);
  // three starters: Speed, Flexibility and Logic have no game yet, so they are never "least"
  d.v3.owned = ['spin', 'glow', 'vine'];
  d.v3.days = { [ago(1)]: { n: 5, sk: { memory: 3, words: 2 } }, [D]: { n: 1, sk: { attention: 1 } } };
  w = P.weekView(d, D);
  assert.deepEqual([w.most, w.least], ['Memory', 'Attention']);
  // evenly spread: neither word is shown
  d.v3.days = { [ago(1)]: { n: 3, sk: { memory: 1, words: 1, attention: 1 } }, [D]: { n: 3, sk: { memory: 1, words: 1, attention: 1 } } };
  w = P.weekView(d, D);
  assert.deepEqual([w.most, w.least], ['', '']);
  assert.doesNotMatch(weekHTML(d, D), /Most played/);
});

test('the card: a sentence until the second day of play, then the chart with words for every day', () => {
  assert.match(weekHTML(save(), D), /Play today to start your week\./);
  assert.match(weekHTML({ games: {} }, D), /Play today to start your week\./, 'a save without the log');
  assert.match(weekHTML(save({ [D]: { n: 1, sk: {} } }), D), /1 game today\. Your week starts to fill in tomorrow\./);
  const html = weekHTML(save({ [ago(1)]: { n: 2, sk: { words: 2 } }, [D]: { n: 1, sk: { logic: 1 } } }), D);
  assert.match(html, /3 games · 2 of 7 days/);
  assert.match(html, /aria-label="Games per day\. Thursday 0, Friday 0, Saturday 0, Sunday 0, Monday 0, Tuesday 2, Today 1"/);
  assert.equal((html.match(/class="wd /g) || []).length + (html.match(/class="wd"/g) || []).length, 7);
  assert.equal((html.match(/wd zero/g) || []).length, 5);
  assert.match(html, /Most played: <b>Words<\/b>/);
});
