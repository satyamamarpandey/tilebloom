// In-app review eligibility and prompt. DESIGN-v3 §8.1. Owner: WP5.
// Google Play policy: no pre-prompt of any kind ("Enjoying Brain Games?"), no incentive, no own
// star widget, never from a button. The native review sheet is the only thing the player sees,
// and we never assume it appeared. eligible() and recordAsk() are pure.
import { api as native, APP_VERSION } from './native.js';
import { today as progressToday } from './progress.js';

// 5.0 (DESIGN-v5 §6.7): earlier, at happier moments; the policy rules are unchanged
export const RATE = { minSessions: 6, minPlayDays: 2, minDaysSinceInstall: 1, cooldownDays: 60, maxPerYear: 3, noFailWithinMs: 120000 };
// delay after each trigger screen appears (tunable), so the celebration settles first
export const DELAY = { goal: 2000, boss3: 2500, daily5: 2500, unlock: 2500 };
export const MOMENTS = Object.keys(DELAY);
const MAX_KEPT = 6;

const dayNum = (k) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : NaN;
};
// whole days from a to b ('yyyy-mm-dd'); NaN when either is missing
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);

// ctx: { today, platform, moment (one of MOMENTS), lastFailAt, now, version, coach, firstSession, struggled }
//   firstSession: the app's first session; struggled: this session the how-to opened by itself or the
//   safety ladder reached rung 3 (three misses in a row)
export function eligible(v3, ctx = {}) {
  if (!v3 || !ctx) return false;
  if (ctx.platform !== 'android' && ctx.platform !== 'ios') return false;
  if (v3.onboarded !== true || ctx.coach) return false;
  if (!MOMENTS.includes(ctx.moment)) return false;
  if (ctx.firstSession || ctx.struggled) return false;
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

// One sheet at a time (DESIGN-v5.2 §2.9): after a result at most one of the goal sheet (then its
// reminder question), the rating prompt and What's new opens. A rating moment that comes while a goal
// sheet is up, or after one in the same visit, waits for the next visit to Today. Pure:
// st { sheet, deferred }, ev { type: 'goal-shown' | 'moment' | 'home', moment, goal } → { st, ask }.
export function route(st, ev) {
  const s = { sheet: !!(st && st.sheet), deferred: (st && st.deferred) || null };
  if (ev.type === 'goal-shown') { s.sheet = true; return { st: s, ask: null }; }
  if (ev.type === 'moment') {
    if (s.sheet || ev.goal) { s.deferred = s.deferred || ev.moment; return { st: s, ask: null }; }
    return { st: s, ask: ev.moment };
  }
  if (ev.type === 'home') { const ask = s.deferred; return { st: { sheet: false, deferred: null }, ask }; }
  return { st: s, ask: null };
}

// ---------------------------------------------------------------- runtime (browser only)
let env = null;
let platformOverride = null;
let lastFailAt = null;     // ms timestamp of the last failed session (any mode)
let lastSession = null;    // payload of the last `session` event
let lastInputAt = 0;       // any tap / key since a trigger screen appeared cancels that ask
let pending = null;
let firstSession = false; // set at init: the save's first session
let struggled = false;    // this session: an automatic how-to or rung 3 of the ladder

const today = () => progressToday(); // follows progress.setToday (tests)
const plat = () => platformOverride || native.platform;

// eligible → recordAsk + save → native.requestReview(). Resolves true when it asked.
export async function maybeAsk(moment) {
  if (!env) return false;
  const v3 = env.data.v3;
  const ctx = {
    today: today(), platform: plat(), moment, lastFailAt, now: Date.now(), version: APP_VERSION,
    coach: !!(lastSession && lastSession.coach), firstSession, struggled,
  };
  if (!eligible(v3, ctx)) return false;
  recordAsk(v3, ctx.today, APP_VERSION);
  try { env.save(); } catch { /* ignore */ }
  try { await native.requestReview(); } catch { /* the OS may or may not show the sheet */ }
  return true;
}

// Waits `ms`, then asks only if the player is still on that screen and has not pressed anything.
let pendingMoment = null;
function schedule(moment, stillThere) {
  clearTimeout(pending);
  const shownAt = Date.now();
  pendingMoment = moment;
  pending = setTimeout(() => {
    pending = null; pendingMoment = null;
    if (lastInputAt > shownAt) return;
    if (!stillThere()) return;
    maybeAsk(moment).catch(() => {});
  }, DELAY[moment]);
}
const onScreen = (id) => env && env.current && env.current() === id;

// The four moments (§6.7): the goal sheet closed on a day that makes the streak 2 or more (asked on
// the screen underneath); a 3-star boss; all five daily puzzles solved; a new-game banner.
export function init(e) {
  env = e;
  const ev = e.events;
  firstSession = ((e.data.v3 && e.data.v3.sessions) || 0) <= 1;
  ev.on('session', (s) => {
    lastSession = s || null;
    if (s && !s.passed) lastFailAt = Date.now();
    // rung 3 of the safety ladder: three misses in a row in one game
    const fr = (((env.data.v3 || {}).pace || {})[s && s.game] || {}).fr || 0;
    if (s && !s.passed && fr >= 3) struggled = true;
  });
  ev.on('howto-auto', () => { struggled = true; });
  const coach = () => !!(lastSession && lastSession.coach);
  let gate = { sheet: false, deferred: null };
  const moment = (m, screen, goal = false) => {
    const r = route(gate, { type: 'moment', moment: m, goal });
    gate = r.st;
    if (r.ask) schedule(r.ask, () => onScreen(screen));
  };
  ev.on('goal-shown', () => { gate = route(gate, { type: 'goal-shown' }).st; });
  ev.on('results-shown', (p) => {
    if (!p || !p.passed || coach()) return;
    if (p.daily5) moment('daily5', 'results', !!p.goal);
    else if (p.boss && p.stars === 3) moment('boss3', 'results', !!p.goal);
  });
  ev.on('wdone-shown', (p) => {
    if (!p || !p.newGame || coach()) return;
    moment('unlock', 'wdone');
  });
  ev.on('goal-closed', (p) => {
    if (!p || !(p.streak >= 2) || coach()) return;
    moment('goal', 'home'); // 5.2: never straight after the goal sheet; it waits for Today
  });
  // leaving a trigger screen or pressing anything cancels a pending ask; arriving on Today asks a
  // moment that waited (after the usual delay, cancelled by a tap)
  ev.on('screen', (p) => {
    clearTimeout(pending); pending = null; pendingMoment = null;
    if (p && p.id === 'home') {
      const r = route(gate, { type: 'home' });
      gate = r.st;
      if (r.ask) schedule(r.ask, () => onScreen('home'));
    }
  });
  const mark = () => { lastInputAt = Date.now(); };
  document.addEventListener('pointerdown', mark, true);
  document.addEventListener('keydown', mark, true);
  // expose the mutable native facade to tests (window.__tilebloom is assigned right after init)
  queueMicrotask(() => { if (window.__tilebloom && window.__tilebloom.native !== native) window.__tilebloom.native = native; });
}
// test hook: override the platform ('android' | 'ios' | 'web'; null restores the real one)
export function __platform(p) { platformOverride = p || null; }
export const _env = () => env;
