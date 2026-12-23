// Meta progress: migrations, event subscriber (sessions, zones, badges), records and
// #toasts; helpers for the week, badges and records. DESIGN-v3 §6, §9.2, §9.3; DESIGN-v4 §2.3.
// Nothing touches window/document at import time, so the pure parts (migrate*, handleSession,
// handleWorkout, records) run under node --test.
import * as P from './progress.js';
import * as ACH from './achievements.js';
import { CAMPAIGNS, STAGE, groupName } from './campaigns.js';
import { APP_VERSION } from './native.js';
import { gameById } from './games/index.js';
import { medal, updateDot } from './trophies.js';

let env = null;
let outcome = emptyOutcome();
const hasDom = () => typeof document !== 'undefined';
const $ = (s) => (hasDom() ? document.querySelector(s) : null);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function emptyOutcome(ev = null) {
  return { game: ev ? ev.game : null, level: ev ? ev.level : null, quests: [], bonus: 0, week: null, badges: [], stage: null, campaign: null, xp: 0, levelUp: 0, unlocked: [] };
}

// ---------------------------------------------------------------- v3 state
const V3_DEFAULTS = () => ({
  rev: 1, onboarded: false, firstDay: null, seenVersion: null, sessions: 0, playDays: 0, lastPlayDay: null,
  ach: {}, achSeen: {}, counters: { workouts: 0, threeStar: 0, vineIn2: 0 }, records: { starsDay: 0, focusBest: 0, dayKey: null, dayStars: 0 },
  week: { key: null, paid: false }, campaignsDone: {}, rate: { asks: [], lastVersion: null },
  remind: { on: false, hour: 19, minute: 0, asked: 0, lapses: 0, lastOpen: null, paused: false, timeSet: false }, coached: false, trail: null, owned: null,
  gen: 3, pace: {}, help: { seen: {}, auto: {} }, feats: {}, word: { day: null, guesses: [], done: false, won: false, n: 0, best: 0 }, warm: false,
  prefs: { clockAsked: false, timedTip: false, patterns: false, keys: null, run: 0, appearance: 'auto' }, days: {},
  goal: { day: null, n: 0 }, daily: { day: null, slots: {}, log: {}, full: 0 }, rcGift: false,
});
// Fills missing v3 keys (storage.js does the same on load; this keeps raw test fixtures safe).
export function ensureV3(data) {
  const d = V3_DEFAULTS();
  const v = (data.v3 = obj(data.v3));
  for (const [k, def] of Object.entries(d)) {
    if (v[k] === undefined) v[k] = def;
    else if (def && typeof def === 'object' && !Array.isArray(def)) v[k] = { ...def, ...obj(v[k]) };
  }
  return v;
}
const isFresh = (data) => !data.tutorialDone && !(data.xp > 0) && (data.level || 1) === 1
  && !Object.values(obj(data.games)).some((g) => g && g.plays > 0);
// no progress at all (tutorialDone alone does not count): used by migrateV4 step 7
const isEmpty = (data) => !(data.xp > 0) && (data.level || 1) === 1 && !Object.values(obj(data.games)).some((g) => g && g.plays > 0)
  && !(obj(data.streak).last) && !(obj(data.v3).sessions > 0);

// ---------------------------------------------------------------- migration (§9.2)
// First v3 launch. Called once from app.js after progress.backfill. Returns true when it changed data.
export function migrate(data, day = P.today()) {
  const v = ensureV3(data);
  if (v.firstDay) return false;
  v.firstDay = day;
  const fresh = isFresh(data);
  if (!fresh) v.onboarded = true;
  const days = obj(obj(data.streak).days);
  v.counters.workouts = Math.max(v.counters.workouts || 0, Object.values(days).filter((x) => x === 1).length);
  let three = 0;
  for (const g of Object.values(obj(data.games))) for (const s of Object.values(obj(g && g.stars))) if (+s === 3) three++;
  v.counters.threeStar = Math.max(v.counters.threeStar || 0, three);
  v.records.focusBest = Math.max(v.records.focusBest || 0, ACH.focusScore(data));
  for (const id of Object.keys(CAMPAIGNS)) if (ACH.nextLevel(data, id) > CAMPAIGNS[id] && !v.campaignsDone[id]) v.campaignsDone[id] = day;
  ACH.grant(data, day); // silent: no toasts; the Trophies tab shows a dot
  if (fresh) v.seenVersion = APP_VERSION;
  const plays = Object.values(obj(data.games)).reduce((s, g) => s + ((g && +g.plays) || 0), 0);
  v.sessions = Math.max(v.sessions || 0, plays + ((obj(data.stats).played) || 0));
  return true;
}

// Mind Trail (DESIGN-v3.2 §3.4). Runs once, while data.v3.trail is null; returns true when it set it.
// W = workouts ever finished. Today's workout carries over as the current stage (complete or not);
// data.workout itself is left untouched so an older build still loads the save.
export function migrateTrail(data, day = P.today()) {
  const v = ensureV3(data);
  if (v.trail != null) return false;
  const W = Math.max(0, +v.counters.workouts || 0);
  const w = data.workout;
  const today = w && w.day === day && Array.isArray(w.slots) && w.slots.length ? w : null;
  const slots = today ? today.slots.map((s) => ({ game: s.game, level: s.level, done: !!s.done, stars: +s.stars || 0, score: +s.score || 0 })) : null;
  if (today && P.workoutComplete(today)) v.trail = { stage: Math.max(1, W), slots, prev: [], bonus: true };
  else v.trail = { stage: W + 1, slots, prev: [], bonus: false };
  return true;
}

// Game unlocks by stage (DESIGN-v3.3 §4.2). Fills data.v3.owned once (starters, every game the 3.2
// player-level rule had unlocked, every game played, every game the finished stages earn) and grants
// anything a finished stage has earned since. No existing player loses a game. Runs after migrateTrail.
export function migrateUnlocks(data) {
  ensureV3(data);
  const was = Array.isArray(data.v3.owned);
  P.migrateUnlocks(data);
  return !was;
}

// 4.0 (DESIGN-v4 §2.3): brain games only. Runs while data.v3.gen < 4; idempotent. Old keys stay in
// the save and are ignored; nothing earned is removed. Returns true when it ran.
export const CUSHION = { spin: -6, glow: -6, sum: -3 };
export function migrateV4(data, day = P.today()) {
  const v = ensureV3(data);
  if (v.gen >= 4) return false;
  const games = P.ensureGames(data);
  const fresh = isEmpty(data);
  // 1. the in-progress Mahjong board cannot be opened any more
  data.saved = null;
  // 2. second wind merges into pace: 2+ fails in a row start a little slower
  const fails = obj(v.fails);
  v.pace = obj(v.pace);
  for (const id of P.ALL_GAME_IDS) {
    const p = { ...P.freshPace(), ...obj(v.pace[id]) };
    const f = obj(fails[id]);
    if (+f.n >= 2) { p.shift = -4; p.fr = +f.n; }
    v.pace[id] = p;
  }
  delete v.fails;
  // 3. cushion for the games that got harder at the same level number (played games only)
  for (const [id, k] of Object.entries(CUSHION)) {
    if (!(games[id].plays > 0)) continue;
    const p = v.pace[id];
    const [lo, hi] = P.shiftBounds(games[id].level);
    p.shift = Math.max(lo, Math.min(hi, p.shift + k));
  }
  // 4. no how-to for games a veteran knows (the word game's controls changed, so not vine)
  v.help = { seen: { ...obj(obj(v.help).seen) }, auto: { ...obj(obj(v.help).auto) } };
  for (const id of P.ALL_GAME_IDS) if (games[id].plays > 0 && id !== 'vine') v.help.seen[id] = true;
  // 5. features already met are not announced again
  v.feats = obj(v.feats);
  for (const id of P.ALL_GAME_IDS) {
    if (!(games[id].plays > 0)) continue;
    const g = gameById(id);
    let keys = [];
    try { keys = (g && g.build(Math.max(1, (games[id].level || 1) - 1)).feats) || []; } catch { keys = []; }
    v.feats[id] = [...new Set([...(Array.isArray(v.feats[id]) ? v.feats[id] : []), ...keys])];
  }
  // 6. games the finished stages have earned (nobody loses a game)
  P.grantUnlocks(data);
  // 7. no warm-up and no coach for existing players
  if (!fresh) { v.warm = true; v.coached = true; }
  // 8. retired trophies: nothing to do, earned ids stay in v3.ach
  // 9.
  v.gen = 4;
  return true;
}

// 5.0 (DESIGN-v5 §6.11): runs after migrateV4 while v3.gen !== 5, then writes gen = 5. Every step
// checks its own key first, so running it again changes nothing.
export const PREFS_DEFAULTS = () => ({ clockAsked: false, timedTip: false, patterns: false, keys: null, run: 0, appearance: 'auto' });
export function migrateV5(data, day = P.today()) {
  const v = ensureV3(data);
  if (v.gen === 5) return false;
  // prefs (WP5): the object and its keys, keeping any value already chosen
  v.prefs = { ...PREFS_DEFAULTS(), ...obj(v.prefs) };
  v.prefs.patterns = v.prefs.patterns === true;
  // 2 (WP6): Relaxed for new players; a save with plays keeps the clock and is asked once
  if (v.prefs.clock !== 'on' && v.prefs.clock !== 'off') {
    const played = Object.values(obj(data.games)).some((g) => g && g.plays > 0);
    v.prefs.clock = played ? 'on' : 'off';
    v.prefs.clockAsked = false;
  }
  // 3 (WP9): goal and daily exist (ensureV3); today's 4.0 word of the day carries over
  const w = obj(v.word);
  if (w.day === day && w.done && !obj(v.daily.slots).word) {
    v.daily = { ...v.daily, day, slots: { ...obj(v.daily.slots), word: { tries: 1, won: !!w.won, guesses: (w.guesses || []).length } } };
  }
  // 4: a day already done in 4.0 counts as the goal reached (the goal sheet is not shown again)
  const days = obj(obj(data.streak).days);
  if (days[day] === 1 && v.goal.day !== day) v.goal = { day, n: P.GOAL };
  // 5: no late day-2 gift for a player who already had a streak; spare days kept
  if (!v.rcGift && (obj(data.streak).best || 0) >= 2) v.rcGift = true;
  // 6 (WP17): games the finished stages have earned under the 5.0 table (nobody loses a game)
  P.grantUnlocks(data);
  // 7: v3.week is left in place and ignored
  // 8: done
  v.gen = 5;
  return true;
}

// 5.1 (DESIGN-v5 "5.1 changes"): every game has a clock by default. Runs once, after migrateV5, and
// moves every player on Relaxed (prefs.clock 'off') to Timed; v3.clock51 marks it done, so a player
// who then turns on "Play without a clock" in Settings keeps it. The Relaxed question is never asked again.
export function migrateV51(data) {
  const v = ensureV3(data);
  if (v.clock51 === true) return false;
  v.prefs = { ...PREFS_DEFAULTS(), ...obj(v.prefs) };
  v.prefs.clock = 'on';
  v.prefs.clockAsked = true;
  v.prefs.timedTip = true;
  v.prefs.run = 0;
  v.clock51 = true;
  return true;
}

// 6.0 (DESIGN-v6 §10, §12): the full-screen themes became colours. Runs once: a save still on jade, the
// old default, moves to cobalt; any other theme stays as that colour. v3.look marks it done, so a player
// who then picks Jade keeps it. A 5.2 backup restored later has no marker and is moved on load.
export const LOOK = 6;
export function migrateLook(data) {
  const v = ensureV3(data);
  if (v.look === LOOK) return false;
  data.settings = obj(data.settings);
  if (!data.settings.theme || data.settings.theme === 'jade') data.settings.theme = 'cobalt';
  v.look = LOOK;
  return true;
}

// ---------------------------------------------------------------- event handling (pure core)
const badgeInfo = (id) => { const a = ACH.byId(id); return { id, name: a.name, tier: a.tier, group: a.group, desc: a.desc }; };

function addGrant(data, out, amount, source) {
  const g = P.grantXp(data, amount);
  out.xp += amount;
  if (g.levelUp) out.levelUp = g.levelUp;
  if (g.unlocked && g.unlocked.length) out.unlocked.push(...g.unlocked);
  const grant = { amount, source, levelUp: g.levelUp, unlocked: g.unlocked || [] };
  (out.grants = out.grants || []).push(grant);
  return grant;
}
function updateRecords(data, ev = null, day = P.today()) {
  const v = data.v3;
  const r = v.records;
  if (r.dayKey !== day) { r.dayKey = day; r.dayStars = 0; }
  if (ev && ev.passed) r.dayStars = (r.dayStars || 0) + (+ev.stars || 0);
  r.starsDay = Math.max(r.starsDay || 0, r.dayStars || 0);
  r.focusBest = Math.max(r.focusBest || 0, ACH.focusScore(data));
}
// Group of ten / campaign completion: a first clear of a boss level (every 10th).
function stageOutcome(data, ev) {
  const id = ev.game;
  if (!(id in CAMPAIGNS) || !ev.passed || !ev.firstClear || (ev.mode || 'level') !== 'level') return null;
  const n = +ev.level;
  if (!(n > 0) || n % STAGE !== 0) return null;
  const k = n / STAGE - 1;
  const stars = obj(obj(obj(data.games)[id]).stars);
  let earned = 0, perfect = true;
  for (let i = n - STAGE + 1; i <= n; i++) { const s = +stars[i] || 0; earned += s; if (s < 3) perfect = false; }
  const name = groupName(k);
  return {
    game: id, stage: k, number: k + 1, name, first: n - STAGE + 1, last: n, earned, max: 30, perfect,
    stages: CAMPAIGNS[id] / STAGE, endless: n > CAMPAIGNS[id], campaignComplete: n === CAMPAIGNS[id],
  };
}

// `session` handler. Order per §9.3: counters/playDays/records, zone/campaign, badges (5.0: no weekly goal).
export function handleSession(data, ev, day = P.today()) {
  const v = ensureV3(data);
  const out = emptyOutcome(ev);
  v.sessions = (v.sessions || 0) + 1;
  if (v.lastPlayDay !== day) { v.playDays = (v.playDays || 0) + 1; v.lastPlayDay = day; }
  if (ev.passed && +ev.stars === 3) v.counters.threeStar = (v.counters.threeStar || 0) + 1;
  if (ev.game === 'vine' && ev.passed && ev.guesses != null && +ev.guesses <= 2) v.counters.vineIn2 = (v.counters.vineIn2 || 0) + 1;
  updateRecords(data, ev, day);
  out.stage = stageOutcome(data, ev);
  const id = ev.game;
  if (id in CAMPAIGNS && ACH.nextLevel(data, id) > CAMPAIGNS[id] && !v.campaignsDone[id]) {
    v.campaignsDone[id] = day;
    if (out.stage && out.stage.campaignComplete) out.campaign = id; // celebrate only the clear itself
  }
  out.badges = ACH.grant(data, day).map(badgeInfo);
  return out;
}
// `workout` handler (fires right after the session that finished the workout); merges into `into`.
export function handleWorkout(data, ev, day = P.today(), into = null) {
  const v = ensureV3(data);
  const out = into || emptyOutcome();
  v.counters.workouts = (v.counters.workouts || 0) + 1;
  updateRecords(data, null, day);
  const q0 = out.quests.length, b0 = out.badges.length;
  out.badges.push(...ACH.grant(data, day).map(badgeInfo));
  out.workout = { streak: ev && ev.streak, newQuests: out.quests.length - q0, newBadges: out.badges.length - b0 };
  return out;
}

// → { quests: [{ id, text, xp }], badges: [{ id, name, tier, group, desc }], stage: {...} | null, campaign: id | null,
//     bonus, week, xp, levelUp, unlocked, game, level } for the last session (workout findings merged in)
export function lastOutcome() { return outcome; }

// ---------------------------------------------------------------- records (§3.8)
export function records(data) {
  const v = obj(data.v3);
  const rec = obj(v.records);
  const bestScores = {};
  for (const id of ACH.FOCUS_IDS) {
    const best = obj(obj(obj(data.games)[id]).best);
    let top = null;
    for (const [n, s] of Object.entries(best)) if (+s > 0 && (!top || +s > top.score)) top = { score: +s, level: +n };
    bestScores[id] = top;
  }
  return {
    bestStreak: +obj(data.streak).best || 0,
    focusBest: Math.max(+rec.focusBest || 0, ACH.focusScore(data)),
    starsDay: Math.max(+rec.starsDay || 0, P.today() === rec.dayKey ? +rec.dayStars || 0 : 0),
    bestScores,
    words: +obj(v.word).n || 0,
    totals: {
      levels: ACH.levelsCleared(data), levelsTotal: Object.values(CAMPAIGNS).reduce((a, b) => a + b, 0),
      stars: ACH.totalStars(data), sessions: +v.sessions || 0, playDays: +v.playDays || 0,
    },
  };
}

// ---------------------------------------------------------------- icons (local, stroked 24×24)
const svg = (body, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const QI = {
  workout: '<path d="M13 2.5L4.5 14H11l-1 7.5L18.5 10H12z"/>',
  stars: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  threeStar: '<path d="M12 3l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 11.2l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z"/><path d="M5.5 14l1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z"/><path d="M18.5 14l1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z"/>',
  clears: '<path d="M6 21V3.5"/><path d="M6 4h11l-2.5 4 2.5 4H6"/>',
  games: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
  sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><path d="M12 8l1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};

// ---------------------------------------------------------------- views
// Chips for #r-badges (shell.renderResults owns the element and calls this).
export function badgeChips(o = outcome) {
  const chips = [];
  for (const b of o.badges) chips.push(`<span class="r-chip r-chip-badge" data-ach="${b.id}">${medal(b.id, true, 22)}<span>Badge · ${esc(b.name)}</span></span>`);
  return chips.join('');
}
// ---------------------------------------------------------------- toasts (#toasts, pointer-events: none)
// On the results and workout-complete cards (portrait) the toasts stack just above the action
// buttons, so they never cover the title and stars; elsewhere the stylesheet places them.
function placeToasts(box) {
  box.style.top = ''; box.style.bottom = '';
  const scr = document.documentElement.dataset.screen;
  if (scr !== 'results' && scr !== 'wdone') return;
  if (typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 560px)').matches) return;
  const a = document.querySelector(`#${scr} .actions`);
  const r = a && a.getBoundingClientRect();
  if (!r || !r.height) return;
  box.style.top = 'auto';
  box.style.bottom = `${Math.round(innerHeight - r.top + 8)}px`;
}
// 5.0 (DESIGN-v5 §2.4): one toast at a time, 5 s, never over the results or stage screens (those show
// banners inside the card instead).
export function toast(text, kind = 'quest', iconHtml = '') {
  const box = $('#toasts');
  if (!box) return null;
  const scr = document.documentElement.dataset.screen;
  if (scr === 'results' || scr === 'wdone') return null;
  const t = document.createElement('div');
  t.className = `tb-toast toast-${kind}`;
  t.setAttribute('role', 'status');
  t.innerHTML = `${iconHtml}<span>${esc(text)}</span>`;
  placeToasts(box);
  box.appendChild(t);
  while (box.children.length > 1) box.firstElementChild.remove();
  setTimeout(() => t.classList.add('out'), 5000);
  setTimeout(() => t.remove(), 5300);
  return t;
}
function announce(out, { silentBadges = false } = {}) {
  const sfx = (env && env.sfx) || {};
  const buzz = (env && env.buzz) || (() => {});
  for (const g of out.grants || []) {
    const lvl = g.levelUp ? ` · New rank! ${g.levelUp}` : '';
    for (const u of g.unlocked || []) toast(`Unlocked: ${u.label}`, 'quest', svg(QI.sparkle));
    if (env && env.events) env.events.emit('xp', { amount: g.amount, levelUp: g.levelUp, unlocked: g.unlocked, source: g.source });
  }
  out.grants = [];
  if (!silentBadges && out.badges.length) {
    for (const b of out.badges.slice(-3)) toast(`New trophy: ${b.name}`, 'badge', medal(b.id, true, 26));
    if (sfx.badge) sfx.badge();
    buzz('success');
  }
}

// Subscribes to `session` and `workout` (events.js). env: { data, save, toast, sfx, events, ... }
export function init(e) {
  env = e;
  ensureV3(env.data);
  // badges that became due outside a session (restored backup, older builds): silent, dot only
  if (ACH.grant(env.data).length && env.save) env.save();
  if (!env.events) return;
  env.events.on('session', (ev) => {
    outcome = handleSession(env.data, ev);
    env.save && env.save();
    announce(outcome);
    updateDot();
  });
  env.events.on('workout', (ev) => {
    const before = outcome.badges.length;
    handleWorkout(env.data, ev, P.today(), outcome);
    env.save && env.save();
    announce({ ...outcome, badges: outcome.badges.slice(before), grants: outcome.grants }, {});
    outcome.grants = [];
    updateDot();
  });
  // toasts from a session are raised just before the results card shows: re-place them then
  env.events.on('screen', () => requestAnimationFrame(() => { const box = $('#toasts'); if (box) placeToasts(box); }));
  updateDot();
}
export const _env = () => env;
