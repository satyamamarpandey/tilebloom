// In-app review eligibility and prompt. DESIGN-v3 §8.1. Owner: WP5.
// Google Play policy: no pre-prompt of any kind ("Enjoying Tilebloom?"), no incentive, no own
// star widget, never from a button. The native review sheet is the only thing the player sees,
// and we never assume it appeared. eligible() and recordAsk() are pure.
import { api as native, APP_VERSION } from './native.js';
import { today as progressToday } from './progress.js';

export const RATE = { minSessions: 8, minPlayDays: 3, minDaysSinceInstall: 2, cooldownDays: 60, maxPerYear: 3, noFailWithinMs: 120000 };
// delay after each trigger screen appears (tunable), so the celebration settles first
export const DELAY = { results3: 2500, wdone: 2000, mahjong3: 1500 };
const MAX_KEPT = 6;

const dayNum = (k) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : NaN;
};
// whole days from a to b ('yyyy-mm-dd'); NaN when either is missing
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);

// ctx: { today, platform, moment: 'results3' | 'wdone' | 'mahjong3', lastFailAt, now, version, coach }
export function eligible(v3, ctx = {}) {
  if (!v3 || !ctx) return false;
  if (ctx.platform !== 'android' && ctx.platform !== 'ios') return false;
  if (v3.onboarded !== true || ctx.coach) return false;
  if (!((v3.sessions || 0) >= RATE.minSessions)) return false;
  if (!((v3.playDays || 0) >= RATE.minPlayDays)) return false;
  const today = ctx.today;
  if (!(daysBetween(v3.firstDay, today) >= RATE.minDaysSinceInstall)) return false;
  const asks = ((v3.rate && v3.rate.asks) || []).filter((d) => !Number.isNaN(dayNum(d)));
  const ago = asks.map((d) => daysBetween(d, today));
  if (ago.some((n) => n < RATE.cooldownDays)) return false;
  if (ago.filter((n) => n < 365).length >= RATE.maxPerYear) return false;
  // "lastVersion !== version OR the cooldown has passed": implied by the cooldown check above
  if (ctx.lastFailAt != null && (ctx.now ?? Date.now()) - ctx.lastFailAt < RATE.noFailWithinMs) return false;
  return true;
}

// pushes today to v3.rate.asks (keeps the last 6), sets lastVersion
export function recordAsk(v3, today, version) {
  if (!v3.rate || typeof v3.rate !== 'object') v3.rate = { asks: [], lastVersion: null };
  const asks = Array.isArray(v3.rate.asks) ? v3.rate.asks.slice() : [];
  asks.push(today);
  v3.rate.asks = asks.slice(-MAX_KEPT);
  v3.rate.lastVersion = version;
  return v3;
}

// ---------------------------------------------------------------- runtime (browser only)
let env = null;
let platformOverride = null;
let lastFailAt = null;     // ms timestamp of the last failed session (any mode)
let lastSession = null;    // payload of the last `session` event
let lastInputAt = 0;       // any tap / key since a trigger screen appeared cancels that ask
let pending = null;

const today = () => progressToday(); // follows progress.setToday (tests)
const plat = () => platformOverride || native.platform;

// eligible → recordAsk + save → native.requestReview(). Resolves true when it asked.
export async function maybeAsk(moment) {
  if (!env) return false;
  const v3 = env.data.v3;
  const ctx = {
    today: today(), platform: plat(), moment, lastFailAt, now: Date.now(), version: APP_VERSION,
    coach: !!(lastSession && lastSession.coach),
  };
  if (!eligible(v3, ctx)) return false;
  recordAsk(v3, ctx.today, APP_VERSION);
  try { env.save(); } catch { /* ignore */ }
  try { await native.requestReview(); } catch { /* the OS may or may not show the sheet */ }
  return true;
}

// Waits `ms`, then asks only if the player is still on that screen and has not pressed anything.
function schedule(moment, stillThere) {
  clearTimeout(pending);
  const shownAt = Date.now();
  pending = setTimeout(() => {
    pending = null;
    if (lastInputAt > shownAt) return;
    if (!stillThere()) return;
    maybeAsk(moment).catch(() => {});
  }, DELAY[moment]);
}
const onScreen = (id) => env && env.current && env.current() === id;

// Subscribes to results-shown / wdone-shown / mahjong-win-shown.
export function init(e) {
  env = e;
  const ev = e.events;
  ev.on('session', (s) => {
    lastSession = s || null;
    if (s && !s.passed) lastFailAt = Date.now();
  });
  // 1. results of a passed focus session with 3 stars, in free play
  ev.on('results-shown', (p) => {
    if (!p || !p.passed || p.stars !== 3 || p.inWorkout) return;
    if (lastSession && lastSession.coach) return;
    schedule('results3', () => onScreen('results'));
  });
  // 2. workout complete
  ev.on('wdone-shown', () => {
    if (lastSession && lastSession.coach) return;
    schedule('wdone', () => onScreen('wdone'));
  });
  // 3. Mahjong level win with 3 stars (the win dialog is still open)
  ev.on('mahjong-win-shown', (p) => {
    if (!p || p.stars !== 3 || (p.mode && p.mode !== 'level')) return;
    schedule('mahjong3', () => onScreen('game') && !document.querySelector('#modal').classList.contains('hidden'));
  });
  // leaving a trigger screen or pressing anything cancels a pending ask
  ev.on('screen', () => { clearTimeout(pending); pending = null; });
  const mark = () => { lastInputAt = Date.now(); };
  document.addEventListener('pointerdown', mark, true);
  document.addEventListener('keydown', mark, true);
  // expose the mutable native facade to tests (window.__tilebloom is assigned right after init)
  queueMicrotask(() => { if (window.__tilebloom && window.__tilebloom.native !== native) window.__tilebloom.native = native; });
}
// test hook: override the platform ('android' | 'ios' | 'web'; null restores the real one)
export function __platform(p) { platformOverride = p || null; }
export const _env = () => env;
