// campaigns.AVG_SECONDS must stay within 10% of tools/time-estimate.mjs (DESIGN-v3 §5, §11 WP6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../tools/time-estimate.mjs';
import { AVG_SECONDS, CAMPAIGNS } from '../www/js/campaigns.js';

const e = estimate({ mahjongStep: 10 }); // every 10th Mahjong level keeps the test fast

test('campaigns.AVG_SECONDS is within 10% of the time-estimate tool for every campaign', () => {
  assert.deepEqual(Object.keys(e).sort(), Object.keys(CAMPAIGNS).sort());
  for (const [id, r] of Object.entries(e)) {
    const ratio = AVG_SECONDS[id] / r.avgSeconds;
    assert.ok(ratio > 0.9 && ratio < 1.1, `${id}: AVG_SECONDS ${AVG_SECONDS[id]} vs tool ${r.avgSeconds.toFixed(1)}`);
  }
});

test('the whole app is about 360 hours (range 270–450 h)', () => {
  const h = Object.values(e).reduce((a, r) => a + r.hours, 0);
  assert.ok(h > 300 && h < 420, `total ${h.toFixed(0)} h`);
});
