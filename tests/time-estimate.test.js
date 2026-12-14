// campaigns.AVG_SECONDS must stay within 10% of tools/time-estimate.mjs (DESIGN-v3 §5, §11 WP6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../tools/time-estimate.mjs';
import { AVG_SECONDS, CAMPAIGNS } from '../www/js/campaigns.js';

const e = estimate();

test('campaigns.AVG_SECONDS is within 10% of the time-estimate tool for every campaign', () => {
  assert.deepEqual(Object.keys(e).sort(), Object.keys(CAMPAIGNS).sort());
  for (const [id, r] of Object.entries(e)) {
    const ratio = AVG_SECONDS[id] / r.avgSeconds;
    assert.ok(ratio > 0.9 && ratio < 1.1, `${id}: AVG_SECONDS ${AVG_SECONDS[id]} vs tool ${r.avgSeconds.toFixed(1)}`);
  }
});

test('about 3.5 to 7 hours a game on average (4.0: ten games, 47 h; 5.0 adds long games)', () => {
  const list = Object.values(e), h = list.reduce((a, r) => a + r.hours, 0);
  assert.ok(h / list.length > 3.5 && h / list.length < 7, `total ${h.toFixed(0)} h over ${list.length} games`);
});
