// Shared progression for the focus games: difficulty curve, stars, XP and player
// level, Overall score, streaks, the daily workout and unlocks.
// Pure module (no DOM) so node --test can import it. See docs/DESIGN-v2.md §2.
import { mulberry32, hashString, shuffle, todayKey } from './rng.js';
// Mahjong's difficulty number (the retired levels.js), kept only for backfill() of 1.x saves (DESIGN-v4 §2.3).
const legacyMahjongD = (n) => Math.min(1, 0.82 * (1 - Math.exp(-(n - 1) / 130)) + (n % 10 === 0 ? 0.05 : 0));

// ---------------------------------------------------------------- curve
// 3.1.0: the curve is strictly increasing. Every level is a little harder than the one before
// (the old sawtooth made a third of all levels easier than their predecessor). The trend rises fast
// early; a slow linear ramp of +0.10 over levels 1..200 keeps it climbing where the trend flattens.
// 3.3.0 (DESIGN-v3.3 §4.1): starts higher (0.16, about old level 7) and climbs faster (40 levels, was
// 45); the ceiling stays 0.90, so the late game is unchanged.
export const TREND_START = 0.16, TREND_SPAN = 0.74, TREND_TAU = 40;
// 5.1 (DESIGN-v5 "5.1 changes"): a head start of HEAD levels (see baseSpec); the level tables run to
// E_MAX, the effective level of level 200 at shift 0.
export const HEAD = 8;
export const E_MAX = 200 + HEAD;
export const trend = (n) => TREND_START + TREND_SPAN * (1 - Math.exp(-(n - 1) / TREND_TAU));
export const ramp = (n) => 0.10 * Math.min(1, (n - 1) / 199);
export const curve = (n) => Math.max(0, Math.min(1, trend(n) + ramp(n)));
export const late = (n) => Math.min(1, Math.max(0, n - 150) / 850);
export const timeScale = (n) => 1 - 0.2 * late(n);
export const levelTag = (n) => (n % 10 === 0 ? 'Boss' : '');
export function firstLevelWith(th) {
  if (trend(1) >= th) return 1;
  // trend is monotone: invert, then fix rounding
  let n = Math.max(1, Math.ceil(1 - TREND_TAU * Math.log(1 - (th - TREND_START) / TREND_SPAN)) - 2);
  while (trend(n) < th) n++;
  return n;
}
// Common fields every game spec starts with (DESIGN-v4 §5.3). Difficulty knobs read eff / d / t / ts
// (the effective level = level + shift); content stays seeded by the real level; boss and tag follow
// the real level; k is the clock scale for shifts below effective level 1 (the shell applies it).
// below (DESIGN-v5 §5.2): how far under effective level 1 the position is (0..7); each game
// simplifies its content by it.
// 5.1 (DESIGN-v5 "5.1 changes"): a head start. Level 1 at shift 0 plays like 5.0's level 9: the
// effective level is level + shift + HEAD. Below level 1 the head start fades out step by step, so the
// floor build(1, −7) is exactly 5.0's (§5.2) and each miss still makes the next try easier.
export function baseSpec(id, level, shift = 0) {
  const eff = effLevel(level, shift || 0);
  return { id, level, shift: shift || 0, eff, below: belowOf(level, shift || 0), d: curve(eff), t: trend(eff), ts: timeScale(eff),
    boss: level % 10 === 0, tag: levelTag(level), k: clockScale(level, shift || 0) };
}
export const belowOf = (level, shift = 0) => Math.max(0, Math.min(7, 1 - (level + (shift || 0))));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Every clock in the spec is scaled by k (top-level deadlineMs, limit, timeMs, perLetterMs, recallMs,
// and recallMs / deadlineMs inside rounds and trials). build() stays pure; the shell applies this
// when spec.k > 1 (adaptive pace below effective level 1, DESIGN-v4 §5.2).
export const EASE = 1.25;
export function easeSpec(spec, k = EASE) {
  const s = JSON.parse(JSON.stringify(spec));
  const scale = (o, key) => { if (typeof o[key] === 'number') o[key] = +(o[key] * k).toFixed(3); };
  for (const key of ['deadlineMs', 'limit', 'timeMs', 'perLetterMs', 'recallMs']) scale(s, key);
  for (const list of [s.rounds, s.trials]) if (Array.isArray(list)) for (const r of list) for (const key of ['recallMs', 'deadlineMs']) scale(r, key);
  s.eased = true;
  return s;
}

// ---------------------------------------------------------------- games and skills
export const SKILLS = [
  { key: 'attention', name: 'Attention', icon: 'eye' },
  { key: 'memory', name: 'Memory', icon: 'grid' },
  { key: 'speed', name: 'Speed', icon: 'bolt' },
  { key: 'flex', name: 'Flexibility', icon: 'swap' },
  { key: 'logic', name: 'Logic', icon: 'nodes' },
  { key: 'words', name: 'Words', icon: 'text' },
];
// Order matters for workout tie-breaks and for which new game comes first (DESIGN-v3.3 §4.2).
// `stage`: Mind Trail stages finished before the game unlocks. `plv`: the 3.2 player-level rule,
// kept only for migrating old saves (new games have none).
export const GAME_META = [
  { id: 'spin', name: 'Spin Hunt', skill: 'attention', stage: 0, plv: 1 },
  { id: 'glow', name: 'Glow Grid', skill: 'memory', stage: 0, plv: 1 },
  { id: 'vine', name: 'Letter Lock', skill: 'words', stage: 0, long: true },
  { id: 'sum', name: 'Math Rush', skill: 'speed', stage: 1, plv: 1 },
  { id: 'sudoku', name: 'Mini Sudoku', skill: 'logic', stage: 2, long: true },
  { id: 'drift', name: 'Letter Drift', skill: 'words', stage: 3 },
  { id: 'ink', name: 'Ink Clash', skill: 'flex', stage: 4, plv: 2 },
  { id: 'path', name: 'One Path', skill: 'logic', stage: 5, long: true },
  { id: 'forge', name: 'Number Forge', skill: 'logic', stage: 6, long: true },
  { id: 'stones', name: 'Stepping Stones', skill: 'memory', stage: 7 },
  { id: 'piece', name: 'Missing Piece', skill: 'logic', stage: 9 },
  { id: 'odd', name: 'Odd Bloom', skill: 'attention', stage: 11, plv: 3 },
  { id: 'chain', name: 'Number Chain', skill: 'memory', stage: 13 },
  { id: 'twin', name: 'Twin Turn', skill: 'logic', stage: 15 },
  { id: 'nextup', name: 'Next Up', skill: 'logic', stage: 17, plv: 4 },
];
export const STARTERS = GAME_META.filter((g) => g.stage === 0).map((g) => g.id);
export const ALL_GAME_IDS = GAME_META.map((g) => g.id);
const META = Object.fromEntries(GAME_META.map((g) => [g.id, g]));
export const gameMeta = (id) => META[id];
// Retired games whose saved rating still counts in a skill's best-K, frozen (DESIGN-v4 §2.3): the Focus
// Score never drops on the update. games.mahjong is read when it exists and never written again.
export const LEGACY = { mahjong: 'logic' };
// A skill's rating is the mean of its best K game ratings, K = how many games it had in 3.2, so
// adding a game to a skill can only raise it (DESIGN-v3.3 §5.1).
export const SKILL_K = { attention: 2, memory: 1, speed: 1, flex: 1, logic: 2, words: 1 };
export const FOCUS_BEST = 5; // Overall score: mean of the best five of the six skills

export function freshGame() { return { level: 1, stars: {}, best: {}, plays: 0, top: [] }; }
export function ensureGames(data) {
  data.games = data.games || {};
  for (const id of ALL_GAME_IDS) {
    const g = data.games[id] || {};
    data.games[id] = { ...freshGame(), ...g };
  }
  return data.games;
}

// ---------------------------------------------------------------- stars, XP, levels
export function starsFor(passed, q) { return !passed ? 0 : q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1; }
// Relaxed (DESIGN-v5 §2.8): stars come from mistakes only, and q stays at or under 0.85, so the fastest
// pace steps and the top of the Overall score are reached only on the clock. A fail keeps its q.
// r: { passed, q, mistakes, hint }; game: the game id (Letter Lock and Spin Hunt have their own rules).
export const RELAXED_Q = [0.85, 0.65, 0.4];
export function relaxedQ(r, game) {
  if (!r || !r.passed) return (r && r.q) || 0;
  const mistakes = Math.max(0, +r.mistakes || 0);
  if (game === 'vine') return Math.min(+r.q || 0, RELAXED_Q[0]); // the guess rule, no clock term
  if (game === 'spin') return mistakes === 0 ? RELAXED_Q[0] : mistakes <= 2 ? RELAXED_Q[1] : RELAXED_Q[2];
  if (mistakes >= 2) return RELAXED_Q[2];
  if (mistakes === 1 || r.hint) return RELAXED_Q[1];
  return RELAXED_Q[0];
}
export const qForStars = (s) => ({ 1: 0.4, 2: 0.7, 3: 1.0 }[s] || 0);

export const xpForLevel = (L) => 20 * (L - 1) * (L + 3);
export function playerLevel(xp = 0) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  const base = xpForLevel(L), next = xpForLevel(L + 1);
  return { level: L, into: xp - base, need: next - base, frac: (xp - base) / (next - base), next };
}

// ---------------------------------------------------------------- unlocks
export const THEME_PLV = { cobalt: 1, jade: 1, night: 1, lavender: 5, sunset: 7, ocean: 9, sakura: 12, ink: 15, gold: 20 };
const THEME_NAMES = { lavender: 'Lavender', sunset: 'Sunset', ocean: 'Ocean', sakura: 'Sakura', ink: 'Ink', gold: 'Gold' };
// Colours (kind 'theme') unlock by rank; games by Mind Trail stages (DESIGN-v3.3 §4.2).
export const UNLOCKS = Object.entries(THEME_PLV).filter(([, v]) => v > 1)
  .map(([id, plv]) => ({ plv, kind: 'theme', id, label: `${THEME_NAMES[id]} colour` }))
  .sort((a, b) => a.plv - b.plv);

// Stages finished so far (derived from the trail; no counter of its own).
export function stagesDone(data) {
  const t = data && data.v3 && data.v3.trail;
  if (!t || !(t.stage >= 1)) return 0;
  return t.stage - 1 + (stageComplete(t) ? 1 : 0);
}
// The owned list a save would get from the migration rule (starters, the 3.2 player-level rule,
// anything played, anything stage-earned). Used when data.v3.owned is not set yet.
export function ownedFor(data) {
  const L = playerLevel((data && data.xp) || 0).level;
  const done = stagesDone(data);
  const games = (data && data.games) || {};
  // the 3.2 player-level rule only counts for a save that was played before (a new player starts
  // with the three starters; Sum Sprint is the stage 1 reward)
  const old = ((data && data.xp) || 0) > 0 || Object.values(games).some((g) => g && g.plays > 0) || done > 0;
  return GAME_META.filter((g) => g.stage === 0 || (old && g.plv && L >= g.plv) || ((games[g.id] || {}).plays > 0) || g.stage <= done).map((g) => g.id);
}
const ownedList = (data) => (data && data.v3 && Array.isArray(data.v3.owned) ? data.v3.owned : ownedFor(data));
export function isUnlocked(id, data) {
  const m = META[id];
  if (!m) return false; // retired or unknown games (4.0)
  return ownedList(data).includes(id);
}
// Runs once per save (owned null): never removes a game an existing player has. Returns owned.
export function migrateUnlocks(data) {
  data.v3 = data.v3 && typeof data.v3 === 'object' ? data.v3 : {};
  if (!Array.isArray(data.v3.owned)) data.v3.owned = ownedFor(data);
  grantUnlocks(data);
  return data.v3.owned;
}
// Adds every game whose stage is reached. Returns the newly added games [{ id, label, kind: 'game' }].
export function grantUnlocks(data) {
  data.v3 = data.v3 && typeof data.v3 === 'object' ? data.v3 : {};
  if (!Array.isArray(data.v3.owned)) data.v3.owned = ownedFor(data);
  const owned = data.v3.owned;
  const done = stagesDone(data);
  const added = [];
  for (const g of GAME_META) {
    if (g.stage <= done && !owned.includes(g.id)) { owned.push(g.id); added.push({ kind: 'game', id: g.id, label: g.name }); }
  }
  return added;
}
// The next game a stage will unlock: { id, name, stage, left } (left = stages still to finish).
export function nextGameUnlock(data) {
  const owned = ownedList(data);
  const g = GAME_META.find((m) => !owned.includes(m.id));
  if (!g) return null;
  const done = stagesDone(data);
  return { id: g.id, name: g.name, stage: g.stage, left: Math.max(1, g.stage - done) };
}
export function unlocksBetween(fromL, toL) { return UNLOCKS.filter((u) => u.plv > fromL && u.plv <= toL); }
export function nextUnlock(L) {
  const u = UNLOCKS.find((x) => x.plv > L);
  if (u) return { plv: u.plv, label: u.label, text: `${u.label} at rank ${u.plv}` };
  const nextRank = Math.ceil((L + 1) / 5) * 5;
  const ranks = [5, 10, 15, 25, 40];
  const r = ranks.find((x) => x > L);
  if (r) return { plv: r, label: `Rank ${r}`, text: `Rank ${r}` };
  return { plv: L + 1, label: `Level ${L + 1}`, text: `Rank ${L + 1}`, nextRank };
}

// ---------------------------------------------------------------- Overall score
export function perf(d, q, passed, progress = 0) {
  return passed ? Math.round(1000 * d * (0.5 + 0.5 * q)) : Math.round(1000 * d * 0.4 * progress);
}
export function rating(g) {
  const top = (g && g.top) || [];
  return Math.round((((top[0] || {}).p || 0) + ((top[1] || {}).p || 0) + ((top[2] || {}).p || 0)) / 3);
}
function pushTop(g, n, p) {
  const top = (g.top || []).slice();
  const at = top.findIndex((e) => e.n === n);
  if (at >= 0) { if (top[at].p >= p) return; top.splice(at, 1); }
  top.push({ n, p });
  top.sort((a, b) => b.p - a.p);
  g.top = top.slice(0, 3);
}
export function skills(data) {
  const games = data.games || {};
  const out = {};
  for (const s of SKILLS) {
    const ids = [...ALL_GAME_IDS.filter((id) => META[id].skill === s.key), ...Object.keys(LEGACY).filter((id) => LEGACY[id] === s.key && games[id])];
    const K = SKILL_K[s.key] || ids.length;
    const best = ids.map((id) => rating(games[id])).sort((a, b) => b - a).slice(0, K);
    while (best.length < K) best.push(0);
    out[s.key] = Math.round(best.reduce((a, b) => a + b, 0) / K);
  }
  return out;
}
export function focus(data) {
  const s = skills(data);
  const best = SKILLS.map((k) => s[k.key]).sort((a, b) => b - a).slice(0, FOCUS_BEST);
  return Math.round(best.reduce((a, b) => a + b, 0) / FOCUS_BEST);
}


// ---------------------------------------------------------------- dates / streak
let todayFn = () => todayKey();
export function setToday(fn) { todayFn = fn || (() => todayKey()); }
export const today = () => todayFn();
const dayNum = (k) => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
export function daysBetween(a, b) { return a == null ? Infinity : dayNum(b) - dayNum(a); }
export function addDays(k, n) {
  const t = new Date((dayNum(k) + n) * 86400000);
  const p = (x) => String(x).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`;
}
export function freshStreak() { return { count: 0, best: 0, last: null, freezes: 0, days: {} }; }

// Spare days (DESIGN-v5 §3.3): a gift at day 2 (once ever), then one every 5th day; at most 3, and
// they cover up to 3 missed days in a row. Days are kept for 400 days (the calendar shows a year).
export const RAIN = { gift: 2, every: 5, cap: 3, keepDays: 400 };
// Returns { count, milestone, changed, rain } after marking day D as done (rain: a spare day earned).
export function completeWorkoutDay(data, D = today()) {
  const s = (data.streak = { ...freshStreak(), ...(data.streak || {}) });
  s.days = { ...(s.days || {}) };
  if (s.last === D) return { count: s.count, milestone: 0, changed: false, rain: false };
  let gap = daysBetween(s.last, D);
  if (gap <= 0) gap = 1;
  if (gap === 1) s.count += 1;
  else if (gap - 1 <= s.freezes) {
    s.freezes -= gap - 1;
    for (let i = 1; i < gap; i++) s.days[addDays(s.last, i)] = 2;
    s.count += 1;
  } else s.count = 1;
  s.last = D;
  s.days[D] = 1;
  s.best = Math.max(s.best, s.count);
  const had = s.freezes;
  const v3 = (data.v3 = data.v3 || {});
  if (s.count >= RAIN.gift && !v3.rcGift) { v3.rcGift = true; s.freezes = Math.min(RAIN.cap, s.freezes + 1); }
  if (s.count % RAIN.every === 0) s.freezes = Math.min(RAIN.cap, s.freezes + 1);
  for (const k of Object.keys(s.days)) if (daysBetween(k, D) > RAIN.keepDays) delete s.days[k];
  const milestone = [3, 7, 14, 30, 60, 100].includes(s.count) ? s.count : 0;
  return { count: s.count, milestone, changed: true, rain: s.freezes > had };
}

// ---------------------------------------------------------------- the day's goal (DESIGN-v5 §3.2)
// "Play 3 games a day": any finished round counts (stage, Games list, daily puzzle; win or miss),
// practice and the warm-up do not (the caller does not tick for those).
export const GOAL = 3;
export const goalOf = (data, D = today()) => { const g = ((data && data.v3) || {}).goal; return g && g.day === D ? g.n || 0 : 0; };
export const goalBonus = (count, milestone) => 50 + 5 * Math.min(count, 10) + 10 * milestone;
// → { n, reached, streak, milestone, rain, xp, levelUp, unlocked }; reached is true exactly once a day
// game: the finished game's id, for the week log below.
export function tickGoal(data, D = today(), game = null) {
  const v3 = (data.v3 = data.v3 || {});
  logDay(data, D, game);
  const g = (v3.goal = { day: null, n: 0, ...(v3.goal || {}) });
  if (g.day !== D) { g.day = D; g.n = 0; }
  g.n += 1;
  if (g.n !== GOAL || dailyDone(data, D)) return { n: g.n, reached: false, streak: shownStreak(data, D) };
  const st = completeWorkoutDay(data, D);
  const xp = goalBonus(st.count, st.milestone);
  const lv = addXp(data, xp);
  logFocus(data, D);
  return { n: g.n, reached: true, streak: st.count, milestone: st.milestone, rain: st.rain, xp,
    levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked };
}

// ---------------------------------------------------------------- this week (DESIGN-v6 §11.2, §12)
// v3.days: 'YYYY-MM-DD' -> { n: games finished, sk: { memory: 2, ... } }, kept for 14 days.
export const DAYS_KEPT = 14;
export function logDay(data, D = today(), game = null) {
  const v3 = (data.v3 = data.v3 || {});
  const days = (v3.days = { ...(v3.days || {}) });
  const day = (days[D] = { ...(days[D] || {}) });
  day.n = (day.n || 0) + 1;
  day.sk = { ...(day.sk || {}) };
  const skill = META[game] && META[game].skill;
  if (skill) day.sk[skill] = (day.sk[skill] || 0) + 1;
  for (const k of Object.keys(days)) if (daysBetween(k, D) >= DAYS_KEPT) delete days[k];
  return day;
}
// The last seven days, oldest first, for the card on Me:
// { days: [{ day, n, today }], games, played (days with a game), most, least (skill names or ''), ready }.
// ready: the second day of play has come (before that there is no week to draw).
// Most and least go by the number of games, never by score, among the skills the player has a game for;
// both are '' when every skill was played equally often.
export function weekView(data, D = today()) {
  const log = ((data && data.v3) || {}).days || {};
  const at = (k) => Math.max(0, +(log[k] || {}).n || 0);
  const days = Array.from({ length: 7 }, (_, i) => { const day = addDays(D, i - 6); return { day, n: at(day), today: i === 6 }; });
  const games = days.reduce((a, d) => a + d.n, 0);
  const everPlayed = Object.keys(log).filter((k) => at(k) > 0 && daysBetween(k, D) >= 0 && daysBetween(k, D) < DAYS_KEPT).length;
  const counts = SKILLS.filter((s) => GAME_META.some((g) => g.skill === s.key && isUnlocked(g.id, data)))
    .map((s) => ({ name: s.name, n: days.reduce((a, d) => a + (+(((log[d.day] || {}).sk || {})[s.key]) || 0), 0) }));
  let most = null, least = null;
  for (const c of counts) { if (!most || c.n > most.n) most = c; if (!least || c.n < least.n) least = c; }
  const differ = !!most && most.n > least.n;
  return { days, games, played: days.filter((d) => d.n > 0).length, most: differ ? most.name : '', least: differ ? least.name : '',
    ready: games > 0 && everPlayed >= 2 };
}

export function shownStreak(data, D = today()) {
  const s = data.streak;
  if (!s || !s.last) return 0;
  if (s.last === D) return s.count;
  return daysBetween(s.last, D) - 1 <= s.freezes ? s.count : 0;
}
export function streakBroken(data, D = today()) {
  const s = data.streak;
  return !!(s && s.last && s.count > 0 && shownStreak(data, D) === 0);
}

// ---------------------------------------------------------------- stage slots
export const workoutDoneCount = (w) => (w ? w.slots.filter((s) => s.done).length : 0);
export const workoutComplete = (w) => !!w && w.slots.length > 0 && w.slots.every((s) => s.done);

// ---------------------------------------------------------------- recording sessions
function addXp(data, amount) {
  const before = playerLevel(data.xp || 0).level;
  data.xp = (data.xp || 0) + amount;
  const after = playerLevel(data.xp).level;
  return { before, after, unlocked: unlocksBetween(before, after) };
}
// Extra XP outside a session (quests, weekly goal). DESIGN-v3 §6.3. Callers emit the `xp` event.
// Returns { levelUp (new level or 0), unlocked }.
export function grantXp(data, amount) {
  const lv = addXp(data, Math.max(0, Math.round(amount || 0)));
  return { levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked };
}
function logFocus(data, D) {
  data.focusLog = data.focusLog || {};
  data.focusLog[D] = focus(data);
  for (const k of Object.keys(data.focusLog)) if (daysBetween(k, D) > 90) delete data.focusLog[k];
}

// result: { game, level, passed, q, score, progress, d?, boss?, stars?, mode? }
// Returns a summary used by the results screen.
export function record(data, r) {
  ensureGames(data);
  const D = today();
  const focusBefore = focus(data);
  let xp = 0, stars = 0, newBest = false, firstClear = false;
  if (r.mode === 'daily' && r.slot && r.slot !== 'word') {
    // one of Today's 5 puzzles (DESIGN-v5 §3.1): 20 + 10 per star for a solve (2 stars at most on a second
    // try), 5 for a miss; no level, record, pace or top list. daily.finish keeps the day's state.
    stars = r.passed ? starsFor(true, r.q || 0) : 0;
    if (r.second) stars = Math.min(2, stars);
    xp = r.passed ? 20 + 10 * Math.max(1, stars) : 5;
    const lv = addXp(data, xp);
    return { xp, stars, newBest: false, firstClear: false, levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked,
      focusBefore, focusAfter: focusBefore, player: playerLevel(data.xp), daily: true };
  }
  if (r.mode === 'challenge') {
    // a friend's challenge (DESIGN-v5 §6.9): one round at their level; points as a daily puzzle, and
    // no level, stars on the map, record, pace or top list (it does not move the player's level)
    stars = r.passed ? starsFor(true, r.q || 0) : 0;
    xp = r.passed ? 20 + 10 * Math.max(1, stars) : 5;
    const lv = addXp(data, xp);
    return { xp, stars, newBest: false, firstClear: false, levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked,
      focusBefore, focusAfter: focusBefore, player: playerLevel(data.xp), challenge: true };
  }
  if (r.mode === 'daily') {
    // the word of the day (DESIGN-v4 §6.1): +30 XP for a solve, +5 for a miss; no level, stars or streak
    data.v3 = data.v3 || {};
    const w = data.v3.word = { day: null, guesses: [], done: false, won: false, n: 0, best: 0, ...(data.v3.word || {}) };
    const used = r.guesses || (w.guesses || []).length;
    xp = r.passed ? 30 : 5;
    stars = r.passed ? starsFor(true, r.q || 0) : 0;
    w.day = r.day || D;
    w.done = true;
    w.won = !!r.passed;
    if (r.passed) { w.n = (w.n || 0) + 1; w.best = w.best ? Math.min(w.best, used) : used; }
    const lv = addXp(data, xp);
    return { xp, stars, newBest: false, firstClear: false, levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked,
      focusBefore, focusAfter: focusBefore, player: playerLevel(data.xp), daily: true };
  }
  {
    const g = data.games[r.game];
    const n = r.level, d = r.d != null ? r.d : curve(n);
    const prev = g.stars[n] || 0;
    stars = starsFor(r.passed, r.q || 0);
    g.plays++;
    if (r.passed) {
      firstClear = !prev;
      xp = 20 + 10 * stars + Math.round(40 * d);
      if (r.boss || n % 10 === 0) xp *= 1.5;
      if (firstClear) xp += 15;
      g.stars[n] = Math.max(prev, stars);
      if (n >= g.level) g.level = n + 1;
    } else {
      xp = 5 + Math.round(15 * (r.progress || 0));
    }
    if (prev === 3) xp *= 0.25;
    if ((r.score || 0) > (g.best[n] || 0)) { newBest = r.passed && g.best[n] != null; g.best[n] = r.score || 0; }
    pushTop(g, n, perf(d, r.q || 0, r.passed, r.progress || 0));
  }
  xp = Math.round(xp);
  const lv = addXp(data, xp);
  logFocus(data, D);
  return { xp, stars, newBest, firstClear, levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked,
    focusBefore, focusAfter: focus(data), player: playerLevel(data.xp) };
}

// ---------------------------------------------------------------- Mind Trail (DESIGN-v3.2 §3)
// A stage is three games, each at that game's current level. Stages are numbered from 1 and never
// run out; they are not tied to a calendar day. State lives in data.v3.trail.
export const freshTrail = () => ({ stage: 1, slots: null, prev: [], bonus: false });
export function ensureTrail(data) {
  data.v3 = data.v3 && typeof data.v3 === 'object' ? data.v3 : {};
  const t = data.v3.trail;
  if (!t || typeof t !== 'object') data.v3.trail = freshTrail();
  else {
    const f = freshTrail();
    for (const k of Object.keys(f)) if (t[k] === undefined) t[k] = f[k];
    if (!(t.stage >= 1)) t.stage = 1;
    if (!Array.isArray(t.prev)) t.prev = [];
    if (t.slots != null && !(Array.isArray(t.slots) && t.slots.length)) t.slots = null;
  }
  return data.v3.trail;
}

// Fills trail.slots when null (§3.2): unlocked games not in the previous stage, weakest skill first
// (ties by a shuffle seeded with the stage number), distinct skills preferred, topped up from the
// previous stage when fewer than three are fresh.
// 3.3 (§4.3): stage 1 is always Spin Hunt, Glow Grid, Letter Lock; an unlocked game never played yet
// takes slot 1 (one per stage, earliest in GAME_META order), the other slots skip unplayed games.
export const FIRST_STAGE = ['spin', 'glow', 'vine'];
export function planStage(data) {
  const trail = ensureTrail(data);
  if (trail.slots) return trail;
  ensureGames(data);
  const eligible = GAME_META.filter((g) => isUnlocked(g.id, data));
  const slot = (g) => ({ game: g.id, level: data.games[g.id].level, done: false, stars: 0, score: 0 });
  if (trail.stage === 1 && FIRST_STAGE.every((id) => isUnlocked(id, data)) && FIRST_STAGE.every((id) => !data.games[id].plays)) {
    trail.slots = FIRST_STAGE.map((id) => slot(META[id]));
    return trail;
  }
  const sk = skills(data);
  const rng = mulberry32(hashString('trail-' + trail.stage));
  const prev = new Set(trail.prev || []);
  const unplayed = eligible.filter((g) => !data.games[g.id].plays);
  const first = unplayed[0] || null;
  const pool = eligible.filter((g) => !unplayed.includes(g));
  const fresh = shuffle(pool.filter((g) => !prev.has(g.id)), rng)
    .map((g, i) => ({ g, i }))
    .sort((a, b) => sk[a.g.skill] - sk[b.g.skill] || a.i - b.i)
    .map((x) => x.g);
  const chosen = first ? [first] : [];
  // at most one long game (Letter Lock, Mini Sudoku, One Path, Number Forge) per stage (DESIGN-v5 §6.6)
  const fits = (g) => chosen.length < 3 && !chosen.includes(g) && !(g.long && chosen.some((c) => c.long));
  for (const g of fresh) if (fits(g) && !chosen.some((c) => c.skill === g.skill)) chosen.push(g);
  for (const g of fresh) if (fits(g)) chosen.push(g);
  if (chosen.length < 3) for (const g of shuffle(pool.filter((g) => prev.has(g.id)), rng)) if (fits(g)) chosen.push(g);
  // too few games to keep the rule: fill the stage anyway
  if (chosen.length < 3) for (const g of [...fresh, ...pool, ...unplayed]) if (chosen.length < 3 && !chosen.includes(g)) chosen.push(g);
  trail.slots = chosen.map(slot);
  return trail;
}
export const stageDone = (trail) => (trail && trail.slots ? workoutDoneCount(trail) : 0);
export const stageComplete = (trail) => !!(trail && trail.slots) && workoutComplete(trail);
export const dailyDone = (data, D = today()) => !!(data.streak && data.streak.days && data.streak.days[D] === 1);
// Marks slot i done (stars and score keep the best). Returns null unless this tick completed the
// stage and its bonus was not paid yet; then { stage, daily, streak, milestone, xp, levelUp, unlocked }.
// The first stage finished on a day pays the daily bonus and extends the streak; later ones pay 15 XP.
export function tickStage(data, i, summary = {}, D = today()) {
  const trail = ensureTrail(data);
  const s = trail.slots && trail.slots[i];
  if (!s) return null;
  if (!Array.isArray(data.v3.owned)) data.v3.owned = ownedFor(data); // before the stage counts as done
  s.done = true;
  s.stars = Math.max(s.stars || 0, summary.stars || 0);
  s.score = Math.max(s.score || 0, summary.score || 0);
  if (!stageComplete(trail) || trail.bonus) return null;
  trail.bonus = true;
  // 5.0 (§3.2): the stage no longer makes the day itself; its three games tick the goal like any other
  const daily = false, streak = shownStreak(data, D), milestone = 0, xp = 15;
  const lv = addXp(data, xp);
  const games = grantUnlocks(data);
  logFocus(data, D);
  return { stage: trail.stage, daily, streak, milestone, xp, levelUp: lv.after > lv.before ? lv.after : 0, unlocked: lv.unlocked, games };
}
// Moves on to the next stage (only when the current one is complete) and plans it.
export function advanceStage(data) {
  const trail = ensureTrail(data);
  if (!stageComplete(trail)) return trail;
  trail.prev = trail.slots.map((s) => s.game);
  trail.stage += 1;
  trail.slots = null;
  trail.bonus = false;
  return planStage(data);
}

// One-time credit for play before v2 (DESIGN-v2 §6.1).
export function backfill(data) {
  ensureGames(data);
  if (!data.needsBackfill) return false;
  const starSum = Object.values(data.stars || {}).reduce((a, b) => a + (+b || 0), 0);
  const fresh = 25 * ((data.level || 1) - 1) + 5 * starSum + 10 * (((data.hunt || {}).level || 1) - 1);
  data.xp = Math.max(data.xp || 0, fresh);
  const lv = Object.keys(data.stars || {}).map(Number).sort((a, b) => b - a).slice(0, 3);
  if (lv.length || (data.level || 1) > 1) {
    const g = (data.games.mahjong = { ...freshGame(), ...(data.games.mahjong || {}) });
    for (const n of lv) pushTop(g, n, perf(legacyMahjongD(n), qForStars(data.stars[n]), true));
    g.level = data.level || 1;
  }
  delete data.needsBackfill;
  return true;
}

// ---------------------------------------------------------------- adaptive pace (DESIGN-v4 §5)
// Every game keeps one number per player, `shift` (in levels). A level is built for the effective level
// level + shift; everything the player sees uses the level number. Fails lower shift, clean 3-star
// passes raise it. Pure and deterministic: no clock, no random numbers.
export const PACE = { min: -30, max: 20, failSteps: [2, 4, 6], belowOne: 7, easePerLevel: 0.06, rustDays: 14, rust: 3 };
export const freshPace = () => ({ shift: 0, fr: 0, wr: 0, last: null });
// → [lo, hi]: the effective level stays at most 7 below 1; a new player is pushed at most 3 ahead
export function shiftBounds(level) {
  const L = Math.max(1, level | 0);
  return [Math.max(PACE.min, -PACE.belowOne - L), Math.min(PACE.max, 3 + Math.floor(L / 3))];
}
export const effLevel = (level, shift = 0) => {
  const p = level + (shift || 0);
  return p >= 1 ? p + HEAD : 1 + Math.round(HEAD * (1 - belowOf(level, shift) / PACE.belowOne));
};
// below effective level 1 the game cannot get simpler: every step adds 6% to every clock (× 1 … 1.48)
export const clockScale = (level, shift = 0) => +(1 + PACE.easePerLevel * Math.max(0, 1 - (level + shift))).toFixed(4);
const clampShift = (shift, level) => { const [lo, hi] = shiftBounds(level); return Math.max(lo, Math.min(hi, shift)); };
// result: { passed, stars, q, progress }; level: the level just played. Returns a new pace object.
export function nextPace(pace, result, level, day = null) {
  const p = { ...freshPace(), ...(pace || {}) };
  const r = result || {};
  let { shift, fr, wr } = p;
  if (!r.passed) {
    fr += 1;
    wr = 0;
    let step = PACE.failSteps[Math.min(fr, 3) - 1];
    if ((r.progress || 0) >= 0.75) step = Math.ceil(step / 2);
    shift -= step;
    shift = clampShift(shift, level);
  } else {
    const stars = r.stars != null ? r.stars : starsFor(true, r.q || 0);
    fr = 0;
    if (stars >= 3) {
      wr += 1;
      shift += wr >= 2 ? ((r.q || 0) >= 0.95 ? 3 : 2) : 1;
    } else if (stars === 2) {
      if (shift < 0) shift += 1;
    } else wr = 0;
    shift = clampShift(shift, level + 1);
  }
  return { ...p, shift, fr, wr, last: day != null ? day : p.last };
}
// Coming back after 14+ days starts a little slower (once: the caller then sets last = day).
export function rested(pace, level, day) {
  const p = { ...freshPace(), ...(pace || {}) };
  if (p.last && day && daysBetween(p.last, day) >= PACE.rustDays) return { ...p, shift: clampShift(p.shift - PACE.rust, level), last: day };
  return p;
}
// 5.1: the clock follows the pace too. Each miss in a row adds 10% to every clock of the next try (up
// to four), two 3-star passes in a row take 8% off and four take 15% off. Together with k (the stretch
// below effective level 1) the factor stays within CLOCK_LIMITS, so a clock is never cut below 85% of
// the level's own nor stretched past 160%.
export const CLOCK_LIMITS = [0.85, 1.6];
export function clockFactor(pace, k = 1) {
  const p = { ...freshPace(), ...(pace || {}) };
  const more = 1 + 0.1 * Math.min(p.fr || 0, 4);
  const less = (p.wr || 0) >= 4 ? 0.85 : (p.wr || 0) >= 2 ? 0.92 : 1;
  return +clamp((k || 1) * more * less, CLOCK_LIMITS[0], CLOCK_LIMITS[1]).toFixed(4);
}
// The safety ladder (DESIGN-v5 §5.3), read from misses in a row (pace.fr):
// extra hearts 0 / 1 (3 misses) / 2 (4 and more); a free first hint at 2; a practice offer from 4.
export const heartBonus = (fr = 0) => (fr >= 4 ? 2 : fr === 3 ? 1 : 0);
export const freeHint = (fr = 0) => fr === 2;
export const offerPractice = (fr = 0) => fr >= 4;
// Stars with a hint (§5.5): at most 2, unless the hint was the free one.
export const HINT_Q = { relaxed: 0.65, timed: 0.79 };
export const hintCap = (q, relaxed) => Math.min(q, relaxed ? HINT_Q.relaxed : HINT_Q.timed);
// A sensible start for a game never played (§5.4): the rounded mean shift of the games with at least
// three plays, within ±6; 0 when fewer than two such games.
export function startShift(data) {
  const games = (data && data.games) || {};
  const pace = (data && data.v3 && data.v3.pace) || {};
  const xs = Object.keys(games).filter((id) => (games[id].plays || 0) >= 3).map((id) => (pace[id] && pace[id].shift) || 0);
  if (xs.length < 2) return 0;
  return clamp(Math.round(xs.reduce((a, b) => a + b, 0) / xs.length), -6, 6) + 0;
}
export function paceOf(data, id) {
  const v = (data && data.v3) || {};
  return { ...freshPace(), ...((v.pace || {})[id] || {}) };
}
