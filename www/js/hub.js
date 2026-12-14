// Play (home) and Me screens. DESIGN-v4 §3.2, §3.4 (builds on DESIGN-v3 §3.1, §3.8).
// The path level map lives in journey.js; renderGmap below is the fallback app.js uses when
// journey.renderGmap() returns false.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import * as campaigns from './campaigns.js';
import * as quests from './quests.js';
import * as meta from './meta.js';
import * as ACH from './achievements.js';
import { medal } from './trophies.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const icon = (name, fb = 'star') => ICONS[name] || ICONS[fb] || '';
let env = null;

export function fillIcons(root = document) {
  root.querySelectorAll('.ic-slot[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}

function starsEarned(id) { return Object.values(env.data.games[id].stars).reduce((a, b) => a + b, 0); }

// ---------------------------------------------------------------- campaign helpers
// campaigns.js is WP3's. These wrappers call its API and fall back to the same maths when it
// returns empty values, so the hub always shows sensible numbers.
export function campInfo(data, id) {
  const total = campaigns.CAMPAIGNS[id] || 200;
  const cur = ((data.games || {})[id] || {}).level || 1;
  let cp = null;
  try { cp = campaigns.campaignProgress(data, id); } catch { cp = null; }
  if (!cp || !cp.total) {
    const cleared = Math.min(cur - 1, total);
    const stars = Object.entries(((data.games || {})[id] || {}).stars || {}).reduce((a, [n, s]) => a + (+n <= total ? +s || 0 : 0), 0);
    cp = { cleared, total, frac: cleared / total, stagesDone: Math.floor(cleared / 10), stages: total / 10, complete: cur > total, stars, maxStars: total * 3 };
  }
  let si = null;
  try { si = campaigns.stageInfo(id, cur); } catch { si = null; }
  if (!si || !si.stages) {
    const stage = Math.floor((cur - 1) / 10);
    si = { stage, name: campaigns.STAGE_NAMES[stage] || '', first: stage * 10 + 1, last: stage * 10 + 10, inStage: ((cur - 1) % 10) + 1, stages: total / 10, endless: cur > total };
  }
  return { cur, total, cp, si, endless: cur > total || !!si.endless };
}

// ---------------------------------------------------------------- week strip (shared with shell.js)
const dowOf = (k) => (new Date(k + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
export function weekDays(day) {
  let ds = null;
  try { ds = quests.weekDays(day); } catch { ds = null; }
  if (ds && ds.length === 7) return ds;
  const mon = P.addDays(day, -dowOf(day));
  return Array.from({ length: 7 }, (_, i) => P.addDays(mon, i));
}
export function weekGoal(data, day = P.today()) {
  let wp = null;
  try { wp = quests.weekKey(day) ? quests.weekProgress(data, day) : null; } catch { wp = null; }
  if (wp) return wp;
  const days = (data.streak || {}).days || {};
  return { done: weekDays(day).filter((k) => days[k] === 1).length, target: 5, paid: false };
}
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export function weekStripHTML(data, { popToday = false } = {}) {
  const today = P.today();
  const days = (data.streak || {}).days || {};
  return weekDays(today).map((k, i) => {
    const v = days[k];
    const cls = v === 1 ? 'done' : v === 2 ? 'rain' : '';
    const label = `${DOW[i]}${v === 1 ? ', daily goal done' : v === 2 ? ', rain check' : k === today ? ', today' : ''}`;
    return `<span class="day dmini ${cls}${k === today ? ' today' : ''}${k > today ? ' future' : ''}${popToday && k === today && v === 1 ? ' pop' : ''}" data-day="${k}" role="img" aria-label="${label}">${v === 1 ? ICONS.check : v === 2 ? ICONS.snow : `<i>${DOW[i]}</i>`}</span>`;
  }).join('');
}

// ---------------------------------------------------------------- Play screen (DESIGN-v4 §3.2)
// #wk-line: the daily goal, independent of the stage row. Facts only, no waiting, no countdown.
export function dailyLine(data, D = P.today()) {
  const s = P.shownStreak(data, D);
  if (P.dailyDone(data, D)) return `Done for today ✓ · ${s}-day streak. Keep going if you like.`;
  if (s > 0) return `Play a stage today to keep your ${s}-day streak`;
  if (P.streakBroken(data, D)) return 'Welcome back. A stage today starts a new streak';
  return 'Finish a stage to start a streak';
}
export const isNewPlayer = (data) => {
  const v3 = data.v3 || {};
  return !(v3.sessions > 0) && !(data.streak || {}).last && Object.values(data.games || {}).every((g) => !g.plays);
};
// → { trail, stage (number shown), done, complete, next (index or -1) } for the stage card
export function trailView(data) {
  const trail = P.ensureTrail(data);
  if (!P.stageComplete(trail)) P.planStage(data);
  const complete = P.stageComplete(trail);
  const done = P.stageDone(trail);
  return { trail, complete, done, stage: trail.stage, next: complete ? -1 : trail.slots.findIndex((x) => !x.done) };
}
// The Play button's two lines for the four states of §3.2 (A new player, B not started, C mid-stage, D done).
export function heroCopy(data) {
  const tv = trailView(data);
  const v3 = data.v3 || {};
  const n = fmtN(tv.stage);
  if (!v3.warm && isNewPlayer(data) && tv.stage === 1 && tv.done === 0) {
    return { state: 'A', stage: 'Stage 1', l1: 'Play', l2: '20-second warm-up first', line: '3 quick games per stage', tv };
  }
  if (tv.complete) return { state: 'D', stage: `Stage ${n} ✓`, l1: 'Play', l2: `Stage ${fmtN(tv.stage + 1)} · 3 games`, line: dailyLine(data), tv };
  if (tv.done > 0) return { state: 'C', stage: `Stage ${n}`, l1: 'Continue', l2: `Next: ${gameById(tv.trail.slots[tv.next].game).name}`, line: dailyLine(data), tv };
  return { state: 'B', stage: `Stage ${n}`, l1: 'Play', l2: `Stage ${n} · 3 games`, line: dailyLine(data), tv };
}

// Daily word row (§6.1): "New today" → "Guess 3 of 6" → "Solved in 4 ✓" / "Not this time".
export function wordMeta(data, D = P.today()) {
  const w = (data.v3 || {}).word || {};
  if (w.day !== D) return 'New today';
  if (w.done) return w.won ? `Solved in ${w.guesses.length} ✓` : 'Not this time';
  if (w.guesses && w.guesses.length) return `Guess ${w.guesses.length + 1} of 6`;
  return 'New today';
}

// One card per game, owned first, in GAME_META order.
function cardHTML(data, g) {
  const owned = P.isUnlocked(g.id, data);
  const style = `style="--skc:var(--sk-${g.skill})"`;
  if (!owned) {
    const m = P.gameMeta(g.id);
    return `<button class="gcard locked" data-game="${g.id}" ${style} aria-label="${esc(g.name)}, locked. Finish stage ${m.stage} to unlock">`
      + `<span class="gc-ic">${ICONS.lock}</span><span class="gc-text"><span class="gc-name">${esc(g.name)}</span><span class="gc-meta">Stage ${m.stage}</span></span></button>`;
  }
  const gs = data.games[g.id];
  const total = campaigns.CAMPAIGNS[g.id] || 200;
  const endless = gs.level > total;
  const frac = Math.min(1, (gs.level - 1) / total);
  const meta = endless ? `Endless · ${fmtN(gs.level)}` : `Level ${fmtN(gs.level)}`;
  return `<button class="gcard" data-game="${g.id}" ${style} aria-label="${esc(g.name)}, ${meta}">`
    + `<span class="gc-ic">${g.icon}</span><span class="gc-text"><span class="gc-name">${esc(g.name)}</span><span class="gc-meta">${meta}</span>`
    + `<span class="gc-bar" aria-hidden="true"><i style="width:${(frac * 100).toFixed(1)}%"></i></span></span></button>`;
}

export function render() {
  const data = env.data;
  P.ensureGames(data);
  // header
  const streak = P.shownStreak(data);
  $('#hub-streak-n').textContent = streak;
  $('#hub-streak').classList.toggle('on', streak > 0);
  $('#hub-streak').setAttribute('aria-label', `Streak: ${streak} day${streak === 1 ? '' : 's'}`);

  // stage card
  const hc = heroCopy(data);
  const tv = hc.tv;
  env.save();
  tv.trail.slots.forEach((s, i) => {
    const g = gameById(s.game);
    const el = $(`#wk-slot-${i}`);
    el.className = `wk-slot${s.done ? ' done' : ''}${i === tv.next ? ' next' : ''}`;
    el.style.setProperty('--skc', `var(--sk-${g.skill})`);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${g.name}, ${s.done ? 'done' : i === tv.next ? 'next' : 'to play'}`);
    el.innerHTML = `<span class="wk-node"><span class="ic-wrap">${g.icon}</span><span class="wk-state ${s.done ? 'done' : ''}">${s.done ? ICONS.check : ''}</span></span>`;
  });
  $('#workout-card').classList.toggle('complete', tv.complete);
  $('#wk-stage').textContent = hc.stage;
  const bar = $('#wk-bar');
  bar.querySelector('i').style.width = `${(tv.done / 3) * 100}%`;
  bar.setAttribute('aria-valuenow', String(tv.done));
  $('#wk-count').textContent = `${tv.done} of 3`;
  const btn = $('#btn-workout');
  btn.hidden = false;
  $('#bw-l1').textContent = hc.l1;
  $('#bw-l2').textContent = hc.l2;
  btn.setAttribute('aria-label', `${hc.l1}. ${hc.l2}`);
  btn.dataset.state = hc.state;
  $('#wk-line').textContent = hc.line;
  // the game the next finished stage brings (hidden once every game is owned)
  const rw = $('#wk-reward');
  const ng = P.nextGameUnlock(data);
  rw.hidden = !ng;
  if (ng) {
    const left = Math.max(1, ng.stage - P.stagesDone(data));
    const g = gameById(ng.id);
    rw.innerHTML = `<span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span>${left === 1 ? `Finish this stage to unlock <b>${esc(ng.name)}</b>` : `${left} stages to <b>${esc(ng.name)}</b>`}</span>`;
  }

  // daily word row: from the second visit, once Letter Lock has been played
  const word = $('#btn-word');
  const wplayed = (data.games.vine || {}).plays > 0 || !!((data.v3 || {}).word || {}).day;
  word.hidden = !wplayed || typeof env.openDaily !== 'function';
  if (!word.hidden) {
    const m = wordMeta(data);
    $('#word-meta').textContent = m;
    word.classList.toggle('done', /✓/.test(m));
    word.setAttribute('aria-label', `Daily word, ${m}`);
  }

  // game grid
  const owned = GAMES.filter((g) => P.isUnlocked(g.id, data));
  const locked = GAMES.filter((g) => !P.isUnlocked(g.id, data));
  $('#game-grid').innerHTML = [...owned, ...locked].map((g) => cardHTML(data, g)).join('');
}

function pulsePlay() {
  const b = $('#btn-workout');
  if (document.body.classList.contains('reduce-motion') || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  b.classList.remove('pulse');
  void b.offsetWidth;
  b.classList.add('pulse');
}

// Moves the Play-screen blocks into two column wrappers for tablets and landscape phones; on phones
// the wrappers are display: contents.
function structureHub() {
  const hub = $('#home .hub');
  if (!hub || hub.querySelector('.hub-cols')) return;
  const cols = document.createElement('div');
  cols.className = 'hub-cols';
  cols.innerHTML = '<div class="hub-col hub-col-a"></div><div class="hub-col hub-col-b"></div>';
  const [a, b] = cols.children;
  hub.insertBefore(cols, $('#workout-card'));
  a.appendChild($('#workout-card'));
  b.appendChild($('#btn-word'));
  b.appendChild($('#home .games-block'));
}

// ---------------------------------------------------------------- per-game level map (v2 fallback)
let openStage = {};
export function renderGmap(id) {
  const data = env.data;
  const g = gameById(id);
  const gs = data.games[id];
  $('#gmap-title').textContent = `${g.name} levels`;
  const cur = gs.level;
  const lastStage = Math.floor((cur - 1) / 10) + 1; // show one locked stage
  if (openStage[id] == null) openStage[id] = Math.floor((cur - 1) / 10);
  let html = '';
  for (let st = 0; st <= lastStage; st++) {
    const a = st * 10 + 1, b = a + 9;
    let earned = 0;
    for (let n = a; n <= b; n++) earned += gs.stars[n] || 0;
    const isOpen = st === openStage[id];
    html += `<button class="item chapter${isOpen ? ' open' : ''}" data-gstage="${st}"><div class="grow"><div class="name">Zone ${st + 1}</div><div class="meta">Levels ${a}–${b} · ★ ${earned}/30</div></div><span>${a > cur ? ICONS.lock : isOpen ? '▾' : '▸'}</span></button>`;
    if (isOpen) {
      html += '<div class="lvl-grid">';
      for (let n = a; n <= b; n++) {
        const s = gs.stars[n] || 0;
        const cls = n < cur ? 'done' : n === cur ? 'current' : 'locked';
        html += `<button class="lvl ${cls}${n % 10 === 0 ? ' boss' : ''}" data-glevel="${n}" ${cls === 'locked' ? 'disabled' : ''}><b>${n}</b><small>${cls === 'done' ? '★'.repeat(s) + '☆'.repeat(3 - s) : n % 10 === 0 ? 'Boss' : ''}</small></button>`;
      }
      html += '</div>';
    }
  }
  const list = $('#gmap-list');
  list.innerHTML = html;
  list.onclick = (e) => {
    const lv = e.target.closest('[data-glevel]');
    if (lv && !lv.disabled) return env.openIntro(id, +lv.dataset.glevel);
    const st = e.target.closest('[data-gstage]');
    if (st) { const k = +st.dataset.gstage; openStage[id] = openStage[id] === k ? -1 : k; renderGmap(id); }
  };
}

// ---------------------------------------------------------------- Me (DESIGN-v4 §3.4)
function recordsHTML(data) {
  let r = null;
  try { r = meta.records(data); } catch { r = null; }
  r = r || {};
  const v3r = (data.v3 || {}).records || {};
  const bestStreak = Math.max(r.bestStreak || 0, (data.streak || {}).best || 0);
  const focusBest = Math.max(r.focusBest || 0, v3r.focusBest || 0, P.focus(data));
  const starsDay = Math.max(r.starsDay || 0, v3r.starsDay || 0);
  const words = r.words || 0;
  const cell = (ic, label, value) => `<div class="rec well"><span class="ic-wrap">${icon(ic)}</span><span class="rec-l">${label}</span><b>${value}</b></div>`;
  const scores = GAMES.filter((g) => P.isUnlocked(g.id, data)).map((g) => {
    const bs = (r.bestScores || {})[g.id];
    const best = bs && typeof bs === 'object' ? bs.score || 0 : bs ?? Math.max(0, ...Object.values(data.games[g.id].best || {}));
    return `<div class="rec-row"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow">${esc(g.name)}</span><b>${fmtN(best)}</b></div>`;
  }).join('');
  return `<div class="h2">Records</div>
    <div class="rec-grid">${cell('flame', 'Best streak', `${bestStreak} day${bestStreak === 1 ? '' : 's'}`)}${cell('bolt', 'Best Focus Score', fmtN(focusBest))}
    ${cell('star', 'Most stars in a day', fmtN(starsDay))}${cell('vine', 'Daily words solved', fmtN(words))}</div>
    <div class="sec-title rec-title">Best score per game</div><div class="rec-scores">${scores}</div>`;
}
function totalsHTML(data) {
  const o = campaigns.overall(data);
  return `<div class="h2">Totals</div>
    <div class="tot-main"><b>${fmtN(o.cleared)}</b> of ${fmtN(o.total)} levels · <b class="tot-z">${fmtN(o.stagesDone)}</b> of ${fmtN(o.stages)} zones</div>
    <div class="bar"><i style="width:${Math.min(100, (o.cleared / o.total) * 100).toFixed(1)}%"></i></div>`;
}
function trophyStripHTML(data) {
  const shown = ACH.shown(data);
  const ach = (data.v3 || {}).ach || {};
  const earned = shown.filter((a) => ach[a.id]);
  const recent = earned.slice().sort((a, b) => (ach[b.id] > ach[a.id] ? 1 : ach[b.id] < ach[a.id] ? -1 : 0)).slice(0, 4);
  const retiredEarned = earned.filter((a) => a.retired).length;
  const total = ACH.ACTIVE.length + retiredEarned;
  return `<div class="mt-head"><div class="h2">Trophies</div><span class="mt-count" id="me-trophy-count">${earned.length} / ${total}</span></div>`
    + `<div class="mt-row">${recent.length ? recent.map((a) => `<span class="mt-medal" title="${esc(a.name)}">${medal(a, true, 40)}</span>`).join('') : '<span class="small">Trophies come from playing. None are secret.</span>'}</div>`
    + `<button class="set-link mt-all" id="me-all-trophies"><span class="grow">All trophies</span><span class="ic-wrap">${ICONS.chevronR}</span></button>`;
}

export function renderStats() {
  const data = env.data;
  const pl = P.playerLevel(data.xp);
  const sk = P.skills(data);
  const today = P.today();
  const dow = (new Date().getDay() + 6) % 7;
  const startDay = P.addDays(today, -(dow + 28));
  let cal = '';
  for (let i = 0; i < 35; i++) {
    const k = P.addDays(startDay, i);
    const v = (data.streak.days || {})[k];
    const cls = v === 1 ? 'done' : v === 2 ? 'rain' : '';
    cal += `<span class="day ${cls}${k === today ? ' today' : ''}${k > today ? ' future' : ''}" data-day="${k}" title="${k}">${v === 1 ? ICONS.check : v === 2 ? ICONS.snow : ''}</span>`;
  }
  const isNew = !data.xp && !Object.values(data.games).some((g) => g.plays);
  const nu = P.nextUnlock(pl.level);
  const wg = weekGoal(data, today);
  const C = 2 * Math.PI * 26;
  const ring = `<span class="st-ring" aria-hidden="true"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" class="sr-bg"/><circle cx="30" cy="30" r="26" class="sr-fg" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pl.frac)).toFixed(1)}" transform="rotate(-90 30 30)"/></svg><b>${pl.level}</b></span>`;
  $('#stats-v2').innerHTML = `
    ${isNew ? `<div class="card2 st-empty"><span class="ic-wrap">${icon('sparkle', 'star')}</span><div class="t-body">Your progress will grow here.</div><button class="btn primary" id="st-start">Play</button></div>` : ''}
    <div class="card2 st-head"><div class="st-lvl-row">${ring}<div class="st-lvl"><div class="h2">Level ${pl.level} · ${P.rankTitle(pl.level)}</div><div class="bar"><i style="width:${(pl.frac * 100).toFixed(0)}%"></i></div><div class="small">${fmtN(pl.into)} / ${fmtN(pl.need)} XP</div>
      <div class="small hub-next" id="hub-next"><span class="ic-wrap">${ICONS.lock}</span><span>${esc(nu.text)}</span></div></div></div>
      <div class="st-fs"><div class="sec-title">Focus Score</div><div class="display">${P.focus(data)}</div><div class="small st-cap">Reflects your play in Thinkbloom only.</div></div></div>
    <div class="card2" id="st-streak"><div class="h2">Streak</div><div class="cal-head">${DOW.map((d) => `<span>${d}</span>`).join('')}</div><div id="streak-cal">${cal}</div>
      <div class="cal-legend"><span><span class="day dmini done">${ICONS.check}</span>Stage done</span><span><span class="day dmini rain">${ICONS.snow}</span>Rain check</span><span><span class="day dmini today"></span>Today</span></div>
      <div class="small">Current ${P.shownStreak(data)} · Best ${data.streak.best || 0} · Rain checks ${data.streak.freezes || 0}</div>
      <div class="small" id="st-week">This week: ${Math.min(wg.done, wg.target)} of ${wg.target} days${wg.done >= wg.target ? ' · goal reached' : ''}</div></div>
    <div class="card2"><div class="h2">Skills</div><div id="skill-bars">${P.SKILLS.map((s) => `<div class="skill-row" data-skill="${s.key}"><span class="ic-wrap" style="color:var(--sk-${s.key})">${ICONS[s.icon]}</span><span class="sk-name">${s.name}</span><div class="bar"><i style="width:${sk[s.key] / 10}%;background:var(--sk-${s.key})"></i></div><b>${sk[s.key]}</b></div>`).join('')}</div></div>`;
  const mt = $('#me-trophies');
  mt.innerHTML = trophyStripHTML(data);
  $('#me-all-trophies').onclick = () => env.show('trophies');
  const rec = $('#records');
  rec.hidden = false;
  rec.innerHTML = recordsHTML(data);
  $('#stats-list').innerHTML = `<div class="card2" id="st-totals">${totalsHTML(data)}</div>`;
  const st = $('#st-start');
  if (st) st.onclick = () => env.startWorkout();
}

export function init(e) {
  env = e;
  structureHub();
  fillIcons();
  const toStats = () => env.show('stats');
  const streak = $('#hub-streak');
  streak.setAttribute('role', 'button');
  streak.tabIndex = 0;
  streak.onclick = toStats;
  streak.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toStats(); } };
  // state A (a new player who skipped nothing yet): Play starts the 20-second warm-up (§3.2, §4.5)
  $('#btn-workout').onclick = () => {
    if (heroCopy(env.data).state === 'A' && env.startPractice) env.startPractice('spin', { warm: true });
    else env.startWorkout();
  };
  $('#btn-word').onclick = () => env.openDaily && env.openDaily();
  $('#game-grid').addEventListener('click', (ev) => {
    const c = ev.target.closest('.gcard[data-game]');
    if (!c) return;
    const id = c.dataset.game;
    if (!P.isUnlocked(id, env.data)) {
      const m = P.gameMeta(id);
      env.toast(`Finish stage ${m.stage} to unlock ${m.name}`);
      pulsePlay();
      return;
    }
    if (env.playGame) env.playGame(id);
    else env.openIntro(id, env.data.games[id].level);
  });
}
