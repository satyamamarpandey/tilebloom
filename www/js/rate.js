// In-app review eligibility and prompt. DESIGN-v3 §8.1. Owner: WP5. SKELETON STUB.
export const RATE = { minSessions: 8, minPlayDays: 3, minDaysSinceInstall: 2, cooldownDays: 60, maxPerYear: 3, noFailWithinMs: 120000 };
let env = null;
// ctx: { today, platform, moment: 'results3' | 'wdone' | 'mahjong3', lastFailAt, now, version }
export function eligible(v3, ctx) { return false; }
// pushes today to v3.rate.asks (keeps the last 6), sets lastVersion
export function recordAsk(v3, today, version) {}
// eligible → recordAsk + save → native.requestReview(). Resolves true when it asked.
export async function maybeAsk(moment) { return false; }
// Subscribes to results-shown / wdone-shown / mahjong-win-shown.
export function init(e) { env = e; }
// test hook: override the platform
export function __platform(p) {}
export const _env = () => env;
