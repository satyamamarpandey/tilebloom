// Share cards (DESIGN-v5 §6.8): every box of every kind inside 1080×1080, no overlaps, text ≥ 44 px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../www/js/sharecard.js';
import * as D from '../www/js/daily.js';
import { gameNameOf } from '../www/js/share.js';

const rows = (n) => ['Word', 'Grid', 'Path', 'Forge', 'Mix'].map((label, i) => ({ label, stars: i < n ? 3 - (i % 3) : 0, state: i < n ? 'done' : 'new', won: i < n, tries: i < n ? 1 : 0 }));
const CASES = [
  ['daily', { rows: rows(4), day: '2026-12-14', solved: 4 }],
  ['daily', { rows: rows(0), day: '2026-01-01', solved: 0 }],
  ['daily', { rows: rows(5).map((r, i) => (i === 2 ? { ...r, won: false, stars: 0 } : r)), day: '2026-02-28', solved: 4 }],
  ['session', { name: 'Math Rush', level: 12, stars: 3, score: 2340 }],
  ['session', { name: 'Stepping Stones', level: 9999, stars: 1, score: 9876543 }],
  ['stage', { stage: 9, streak: 24 }],
  ['stage', { stage: 1234, streak: 0 }],
  ['streak', { streak: 7 }],
  ['streak', { streak: 100 }],
];
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('every box inside the card, none overlapping, every text at least 44 px and fitting its box', () => {
  for (const [kind, info] of CASES) {
    const L = S.layout(kind, info);
    assert.equal(L.w, 1080); assert.equal(L.h, 1080);
    assert.equal(L.boxes.filter((b) => b.type === 'icon').length, 1, kind);
    for (const b of L.boxes) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1080 && b.y + b.h <= 1080, `${kind}: ${b.text || b.type} inside`);
      if (b.type !== 'text') continue;
      assert.ok(b.size >= 44, `${kind}: ${b.text} ${b.size}px`);
      assert.ok(b.size <= b.h, `${kind}: ${b.text} fits its height`);
      assert.ok(S.textWidth(b.text, b.size) <= b.w, `${kind}: ${b.text} fits its width`);
    }
    for (let i = 0; i < L.boxes.length; i++) for (let j = i + 1; j < L.boxes.length; j++) assert.ok(!overlap(L.boxes[i], L.boxes[j]), `${kind}: ${i} and ${j} overlap`);
  }
});

test('the lines of each kind (§6.8 table), the name and the listing lines; no personal data', () => {
  const texts = (k, i) => S.layout(k, i).boxes.filter((b) => b.type === 'text').map((b) => b.text);
  assert.deepEqual(texts('session', { name: 'Math Rush', level: 12, stars: 3, score: 2340 }), ['★★★ 2,340', 'Math Rush · level 12', 'Brain Games', 'Free on Google Play']);
  assert.deepEqual(texts('stage', { stage: 9, streak: 24 }).slice(0, 2), ['Stage 9 done', '24 days in a row']);
  assert.deepEqual(texts('streak', { streak: 30 }).slice(0, 1), ['30 days in a row']);
  const d = texts('daily', { rows: rows(4), day: '2026-12-14', solved: 4 });
  assert.equal(d.length, 8);
  assert.deepEqual(d.slice(0, 5), ['Word ★★★', 'Grid ★★☆', 'Path ★☆☆', 'Forge ★★★', 'Mix –']);
  assert.equal(d[5], "Today's 5 puzzles · 14 Dec · 4 of 5");
  for (const [k, i] of CASES) for (const t of texts(k, i)) assert.doesNotMatch(t, /\bIQ\b|smarter|health|@|https?:/i, t);
});

test('daily.cardInfo gives five rows from the day\'s state', () => {
  const day = '2026-12-14';
  const data = { v3: {} };
  D.finish(data, day, 'grid', { passed: true, stars: 2 });
  D.finish(data, day, 'path', { passed: false });
  const c = D.cardInfo(data, day);
  assert.equal(c.rows.length, 5);
  assert.equal(c.day, day);
  assert.equal(c.solved, 1);
  const L = S.layout('daily', c).boxes.filter((b) => b.type === 'text').map((b) => b.text);
  assert.ok(L.includes('Mini Sudoku ★★☆'), L.join('|')); // 5.2: the game's own name
  assert.ok(L.includes('One Path ✕'), L.join('|'));
  assert.equal(gameNameOf('forge'), 'Number Forge');
});
