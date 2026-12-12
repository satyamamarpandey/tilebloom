// Meta progress: migration, event subscriber (sessions, quests, weekly goal, stages, badges), records,
// and the WP4 views (#quests, #trophy-grid via trophies.js, #toasts); helpers for the WP2-rendered week, badges and records.
// DESIGN-v3 §6, §9.2, §9.3. Owner: WP4. Nothing touches window/document at import time, so the pure
// parts (migrate, handleSession, handleWorkout, records) run under node --test.
import * as P from './progress.js';
import * as Q from './quests.js';
import * as ACH from './achievements.js';
import { CAMPAIGNS, STAGE, STAGE_NAMES } from './campaigns.js';
import { chapterName, LEVELS_PER_CHAPTER } from './levels.js';
import { APP_VERSION } from './native.js';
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
  ach: {}, achSeen: {}, counters: { workouts: 0, threeStar: 0, questsDone: 0, vineIn2: 0 }, records: { starsDay: 0, focusBest: 0 },
  today: null, week: { key: null, paid: false }, campaignsDone: {}, rate: { asks: [], lastVersion: null },
  remind: { on: false, hour: 19, minute: 0, asked: 0 }, coached: false, trail: null, owned: null, fails: {},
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
  for (const s of Object.values(obj(data.stars))) if (+s === 3) three++;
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
function payQuests(data, out) {
  const v = data.v3;
  const c = Q.claim(v.today);
  if (!c.xp) return;
  v.counters.questsDone = (v.counters.questsDone || 0) + c.newlyDone.length;
  const grant = addGrant(data, out, c.xp, 'quest');
  for (const id of c.newlyDone) out.quests.push({ id, text: Q.questById(id).text, xp: Q.TUNING.questXp });
  if (c.bonus) out.bonus = Q.TUNING.bonusXp;
  grant.quests = c.newlyDone.slice();
  grant.bonus = c.bonus;
}
function checkWeek(data, out, day) {
  const v = data.v3;
  const key = Q.weekKey(day);
  if (v.week.key !== key) v.week = { key, paid: false };
  const wp = Q.weekProgress(data, day);
  if (wp.done >= wp.target && !v.week.paid) {
    v.week.paid = true;
    addGrant(data, out, Q.TUNING.weekXp, 'week');
    out.week = { xp: Q.TUNING.weekXp, done: wp.done, target: wp.target };
  }
}
function updateRecords(data) {
  const v = data.v3;
  v.records.starsDay = Math.max(v.records.starsDay || 0, (v.today && v.today.stars) || 0);
  v.records.focusBest = Math.max(v.records.focusBest || 0, ACH.focusScore(data));
}
// Stage / campaign completion: a first clear of a boss level (every 10th).
function stageOutcome(data, ev) {
  const id = ev.game;
  if (!(id in CAMPAIGNS) || !ev.passed || !ev.firstClear || (ev.mode || 'level') !== 'level') return null;
  const n = +ev.level;
  if (!(n > 0) || n % STAGE !== 0) return null;
  const k = n / STAGE - 1;
  const stars = id === 'mahjong' ? obj(data.stars) : id === 'zen' ? null : obj(obj(obj(data.games)[id]).stars);
  let earned = 0, perfect = !!stars;
  if (stars) for (let i = n - STAGE + 1; i <= n; i++) { const s = +stars[i] || 0; earned += s; if (s < 3) perfect = false; }
  let name;
  if (id === 'mahjong') { const ch = Math.floor((n - 1) / LEVELS_PER_CHAPTER); name = `${chapterName(ch)} · part ${((n - 1) % LEVELS_PER_CHAPTER) < STAGE ? 1 : 2}`; }
  else name = STAGE_NAMES[k] || `Stage ${k + 1}`;
  return {
    game: id, stage: k, number: k + 1, name, first: n - STAGE + 1, last: n, earned, max: stars ? 30 : 0, perfect,
    stages: CAMPAIGNS[id] / STAGE, endless: n > CAMPAIGNS[id], campaignComplete: n === CAMPAIGNS[id],
  };
}

// `session` handler. Order per §9.3: counters/playDays/records, quests, weekly goal, stage/campaign, badges.
export function handleSession(data, ev, day = P.today()) {
  const v = ensureV3(data);
  const out = emptyOutcome(ev);
  const today = Q.ensureToday(v, day);
  v.sessions = (v.sessions || 0) + 1;
  if (v.lastPlayDay !== day) { v.playDays = (v.playDays || 0) + 1; v.lastPlayDay = day; }
  if (ev.passed && +ev.stars === 3) v.counters.threeStar = (v.counters.threeStar || 0) + 1;
  if (ev.game === 'vine' && ev.passed && ev.guesses != null && +ev.guesses <= 2) v.counters.vineIn2 = (v.counters.vineIn2 || 0) + 1;
  Q.track(today, { ...ev, kind: 'session' });
  updateRecords(data);
  payQuests(data, out);
  checkWeek(data, out, day);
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
  const today = Q.ensureToday(v, day);
  v.counters.workouts = (v.counters.workouts || 0) + 1;
  Q.track(today, { ...ev, kind: 'workout' });
  updateRecords(data);
  const q0 = out.quests.length, b0 = out.badges.length;
  payQuests(data, out);
  checkWeek(data, out, day);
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
  const today = obj(v.today);
  const bestScores = {};
  for (const id of ACH.FOCUS_IDS) {
    const best = obj(obj(obj(data.games)[id]).best);
    let top = null;
    for (const [n, s] of Object.entries(best)) if (+s > 0 && (!top || +s > top.score)) top = { score: +s, level: +n };
    bestScores[id] = top;
  }
  let zen = null;
  for (const [n, s] of Object.entries(obj(obj(data.hunt).best))) if (+s > 0 && (!zen || +s > zen.score)) zen = { score: +s, level: +n };
  bestScores.zen = zen;
  const times = [...Object.values(obj(data.best)), ...Object.values(obj(data.daily))].map(Number).filter((x) => x > 0 && Number.isFinite(x));
  return {
    bestStreak: +obj(data.streak).best || 0,
    focusBest: Math.max(+rec.focusBest || 0, ACH.focusScore(data)),
    starsDay: Math.max(+rec.starsDay || 0, P.today() === today.day ? +today.stars || 0 : 0),
    bestScores,
    fastestMahjong: times.length ? Math.min(...times) : null, // seconds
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
  mahjong: '<rect x="3.5" y="4" width="8" height="12" rx="2"/><rect x="12.5" y="8" width="8" height="12" rx="2"/><circle cx="7.5" cy="10" r="1.3"/><circle cx="16.5" cy="14" r="1.3"/>',
  zen: '<path d="M12 21c-4-2-7-5-7-9 3 0 5 1 7 3 2-2 4-3 7-3 0 4-3 7-7 9z"/><path d="M12 15c-1.2-3.8-1.2-7.4 0-11 1.2 3.6 1.2 7.2 0 11z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
  sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><path d="M12 8l1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};
const ICON_BY_METRIC = { workout: 'workout', stars: 'stars', threeStar: 'threeStar', clears: 'clears', games: 'games', mahjong: 'mahjong', zen: 'zen' };

// ---------------------------------------------------------------- views
// #quests: title with a ring "1 / 3", rows #quest-0..2 (.well.quest, .done when complete).
export function renderQuests() {
  const el = $('#quests');
  if (!el || !env) return;
  const v = ensureV3(env.data);
  const today = Q.ensureToday(v, P.today());
  const st = Q.status(today);
  const done = st.filter((q) => q.done).length;
  const C = 2 * Math.PI * 15;
  const ring = `<span class="q-ring" role="img" aria-label="${done} of ${st.length} quests done"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="q-ring-bg"/><circle cx="18" cy="18" r="15" class="q-ring-fg" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - done / (st.length || 1))).toFixed(1)}"/></svg><b>${done} / ${st.length}</b></span>`;
  const rows = st.map((q, i) => {
    const metric = Q.questById(q.id).metric;
    const right = q.done ? `<span class="q-xp">+${Q.TUNING.questXp} XP</span>` : `<span class="q-val">${q.value} / ${q.target}</span>`;
    return `<div class="quest well${q.done ? ' done' : ''}" id="quest-${i}" data-quest="${q.id}">`
      + `<span class="q-ic">${svg(QI[ICON_BY_METRIC[metric]] || QI.check)}</span>`
      + `<span class="q-main"><span class="q-text">${esc(q.text)}</span>${q.target > 1 && !q.done ? `<span class="q-bar" aria-hidden="true"><i style="width:${Math.round((100 * q.value) / q.target)}%"></i></span>` : ''}</span>`
      + right + `<span class="q-check" aria-label="${q.done ? 'Done' : 'Not done yet'}">${q.done ? svg(QI.check) : ''}</span></div>`;
  }).join('');
  const foot = done === st.length && today.bonus ? `<div class="q-foot small">All done for today · +${Q.TUNING.bonusXp} XP bonus</div>` : `<div class="q-foot small">Finish all three for a +${Q.TUNING.bonusXp} XP bonus</div>`;
  el.innerHTML = `<div class="q-head"><div class="q-title">Today’s quests</div>${ring}</div>${rows}${foot}`;
  el.hidden = false;
}

// Seven day dots, Monday to Sunday (check = daily goal done, snowflake = rain check, ring = today).
export function weekDotsHtml(data, day = P.today()) {
  const L = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return Q.weekDots(data, day).map((d, i) => {
    const icon = d.state === 'done' ? svg(QI.check) : d.state === 'rain' ? svg(QI.snow) : '';
    const what = d.state === 'done' ? 'daily goal done' : d.state === 'rain' ? 'rain check' : d.today ? 'today' : d.state === 'future' ? 'coming up' : 'no stage';
    return `<span class="wk-d"><span class="day ${d.state}${d.today ? ' today' : ''}" role="img" aria-label="${NAMES[i]}: ${what}">${icon}</span><span class="wk-l" aria-hidden="true">${L[i]}</span></span>`;
  }).join('');
}
export function weekGoalText(data, day = P.today(), long = false) {
  const wp = Q.weekProgress(data, day);
  const n = Math.min(wp.done, wp.target);
  if (long) return wp.done >= wp.target ? `Weekly goal reached: ${wp.done} of ${wp.target} days this week` : `${wp.done} of ${wp.target} days this week`;
  return wp.done >= wp.target ? `Weekly goal ${n} / ${wp.target} · done` : `Weekly goal ${n} / ${wp.target}`;
}
// Chips for #r-badges (shell.renderResults owns the element and calls this).
export function badgeChips(o = outcome) {
  const chips = [];
  for (const b of o.badges) chips.push(`<span class="r-chip r-chip-badge" data-ach="${b.id}">${medal(b.id, true, 22)}<span>Badge · ${esc(b.name)}</span></span>`);
  for (const q of o.quests) chips.push(`<span class="r-chip r-chip-quest" data-quest="${q.id}">${svg(QI.check)}<span>Quest done · +${q.xp} XP</span></span>`);
  if (o.bonus) chips.push(`<span class="r-chip r-chip-quest">${svg(QI.sparkle)}<span>All quests done · +${o.bonus} XP</span></span>`);
  if (o.week) chips.push(`<span class="r-chip r-chip-quest">${svg(QI.calendar)}<span>Weekly goal · +${o.week.xp} XP</span></span>`);
  return chips.join('');
}
// Records and totals as rows (hub.js renders the #records card itself from records()).
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export function recordsHtml(data) {
  const r = records(data);
  const names = Object.fromEntries(P.GAME_META.map((g) => [g.id, g.name]));
  names.zen = 'Zen Hunt';
  const row = (label, value) => `<div class="rec-row"><span>${esc(label)}</span><b>${value}</b></div>`;
  let h = '<div class="micro rec-title">Records</div>'
    + row('Best streak', `${fmtN(r.bestStreak)} ${r.bestStreak === 1 ? 'day' : 'days'}`)
    + row('Highest Focus Score', fmtN(r.focusBest))
    + row('Most stars in a day', fmtN(r.starsDay))
    + row('Fastest Mahjong board', r.fastestMahjong ? fmtTime(r.fastestMahjong) : '–');
  for (const [id, b] of Object.entries(r.bestScores)) if (b) h += row(`Best ${names[id] || id}`, `${fmtN(b.score)} <small>Lv ${b.level}</small>`);
  h += '<div class="micro rec-title">Totals</div>'
    + row('Levels cleared', `${fmtN(r.totals.levels)} of ${fmtN(r.totals.levelsTotal)}`)
    + row('Stars earned', fmtN(r.totals.stars))
    + row('Sessions played', fmtN(r.totals.sessions))
    + row('Days played', fmtN(r.totals.playDays));
  return h;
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
export function toast(text, kind = 'quest', iconHtml = '') {
  const box = $('#toasts');
  if (!box) return null;
  const t = document.createElement('div');
  t.className = `tb-toast toast-${kind}`;
  t.setAttribute('role', 'status');
  t.innerHTML = `${iconHtml}<span>${esc(text)}</span>`;
  placeToasts(box);
  box.appendChild(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => t.classList.add('out'), 3000);
  setTimeout(() => t.remove(), 3300);
  return t;
}
function announce(out, { silentBadges = false } = {}) {
  const sfx = (env && env.sfx) || {};
  const buzz = (env && env.buzz) || (() => {});
  for (const g of out.grants || []) {
    const lvl = g.levelUp ? ` · Level up! ${g.levelUp}` : '';
    if (g.source === 'quest') {
      const n = (g.quests || []).length;
      g.quests.forEach((id, i) => toast(`Quest done · +${Q.TUNING.questXp} XP${!g.bonus && i === n - 1 ? lvl : ''}`, 'quest', svg(QI.check)));
      if (g.bonus) toast(`All quests done · +${Q.TUNING.bonusXp} XP${lvl}`, 'quest', svg(QI.sparkle));
      if (sfx.quest) sfx.quest();
    } else if (g.source === 'week') {
      toast(`Weekly goal reached · +${Q.TUNING.weekXp} XP${lvl}`, 'quest', svg(QI.calendar));
      if (sfx.quest) sfx.quest();
    }
    for (const u of g.unlocked || []) toast(`Unlocked: ${u.label}`, 'quest', svg(QI.sparkle));
    if (env && env.events) env.events.emit('xp', { amount: g.amount, levelUp: g.levelUp, unlocked: g.unlocked, source: g.source });
  }
  out.grants = [];
  if (!silentBadges && out.badges.length) {
    for (const b of out.badges.slice(-3)) toast(`Badge earned · ${b.name}`, 'badge', medal(b.id, true, 26));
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
  // #quests (on the Progress tab since 3.2) and #trophy-grid are rendered here. #wd-week, #wd-goal,
  // #r-badges and #records are rendered by hub.js / shell.js (WP2) from the helpers in this module.
  env.events.on('screen', ({ id }) => { if (id === 'stats') renderQuests(); });
  // toasts from a session are raised just before the results card shows: re-place them then
  env.events.on('screen', () => requestAnimationFrame(() => { const box = $('#toasts'); if (box) placeToasts(box); }));
  // the hub is already showing when init runs from app.js
  if (env.current && env.current() === 'stats') renderQuests();
  updateDot();
}
export const _env = () => env;
