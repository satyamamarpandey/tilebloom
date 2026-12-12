// Hub (home) and the Progress screen. DESIGN-v3 §3.1, §3.8 (v2 §5.3, §5.9).
// Owner: WP2. The path level map lives in journey.js (WP3); renderGmap below is the v2 fallback
// that app.js uses while journey.renderGmap() returns false.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import { levelInfo, TOTAL_LEVELS } from './levels.js';
import * as campaigns from './campaigns.js';
import * as quests from './quests.js';
import * as meta from './meta.js';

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
  const cur = id === 'mahjong' ? data.level || 1 : id === 'zen' ? (data.hunt || {}).level || 1 : ((data.games || {})[id] || {}).level || 1;
  let cp = null;
  try { cp = campaigns.campaignProgress(data, id); } catch { cp = null; }
  if (!cp || !cp.total) {
    const cleared = Math.min(cur - 1, total);
    const stars = id === 'zen' ? 0 : id === 'mahjong'
      ? Object.values(data.stars || {}).reduce((a, b) => a + (+b || 0), 0)
      : Object.entries(((data.games || {})[id] || {}).stars || {}).reduce((a, [n, s]) => a + (+n <= total ? +s || 0 : 0), 0);
    cp = { cleared, total, frac: cleared / total, stagesDone: Math.floor(cleared / 10), stages: total / 10, complete: cur > total, stars, maxStars: id === 'zen' ? 0 : total * 3 };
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

// ---------------------------------------------------------------- hub (DESIGN-v3.2 §2)
// #wk-line: the daily goal, independent of the stage row (§2.3)
export function dailyLine(data, D = P.today()) {
  const s = P.shownStreak(data, D);
  if (P.dailyDone(data, D)) return `Daily goal done ✓ · ${s}-day streak`;
  if (s > 0) return `Finish a stage today to keep your ${s}-day streak`;
  if (P.streakBroken(data, D)) return 'Welcome back. Finish a stage to start a new streak';
  return 'Finish a stage today to start a streak';
}
const isNewPlayer = (data) => {
  const v3 = data.v3 || {};
  return !(v3.sessions > 0) && !(data.streak || {}).last && !(data.stats && data.stats.played > 0)
    && Object.values(data.games || {}).every((g) => !g.plays);
};
// → { trail, stage (number shown), done, complete, next (index or -1) } for the Mind Trail card
export function trailView(data) {
  const trail = P.ensureTrail(data);
  if (!P.stageComplete(trail)) P.planStage(data);
  const complete = P.stageComplete(trail);
  const done = P.stageDone(trail);
  return { trail, complete, done, stage: complete ? trail.stage + 1 : trail.stage, next: complete ? -1 : trail.slots.findIndex((x) => !x.done) };
}

export function render() {
  const data = env.data;
  P.ensureGames(data);
  // header
  const streak = P.shownStreak(data);
  $('#hub-streak-n').textContent = streak;
  $('#hub-streak').classList.toggle('on', streak > 0);
  $('#hub-streak').setAttribute('aria-label', `Streak: ${streak} day${streak === 1 ? '' : 's'}`);

  // Mind Trail card
  const tv = trailView(data);
  env.save();
  const { trail, complete, done } = tv;
  trail.slots.forEach((s, i) => {
    const g = gameById(s.game);
    const el = $(`#wk-slot-${i}`);
    el.className = `wk-slot${s.done ? ' done' : ''}${i === tv.next ? ' next' : ''}`;
    el.style.setProperty('--skc', `var(--sk-${g.skill})`);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${g.name}, ${s.done ? 'done' : i === tv.next ? 'next' : 'to play'}`);
    el.innerHTML = `<span class="wk-node"><span class="ic-wrap">${g.icon}</span><span class="wk-state ${s.done ? 'done' : ''}">${s.done ? ICONS.check : ''}</span></span>`;
  });
  const fill = $('#workout-card .wk-path i');
  if (fill) fill.style.width = `${Math.min(1, done / 2) * 100}%`;
  $('#workout-card').classList.toggle('complete', complete);
  $('#wk-stage').textContent = `Stage ${fmtN(tv.stage)}`;
  $('#wk-meta').textContent = complete ? `Stage ${fmtN(trail.stage)} complete`
    : done > 0 ? `Next: ${gameById(trail.slots[tv.next].game).name}` : 'Short brain games. Three per stage.';
  const btn = $('#btn-workout');
  btn.hidden = false;
  btn.textContent = `${!complete && done > 0 ? 'Continue' : 'Start'} Stage ${fmtN(tv.stage)}`;
  $('#wk-line').textContent = isNewPlayer(data) && tv.stage === 1 && done === 0 ? 'About 4 minutes' : dailyLine(data);
  // 3.3: the game the next finished stage brings (hidden once all ten are owned)
  const rw = $('#wk-reward');
  const ng = P.nextGameUnlock(data);
  if (rw) {
    rw.hidden = !ng;
    if (ng) {
      const left = Math.max(1, ng.stage - P.stagesDone(data));
      const g = gameById(ng.id);
      rw.innerHTML = `<span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span>${left === 1 ? `Unlocks <b>${esc(ng.name)}</b>` : `${left} stages to <b>${esc(ng.name)}</b>`}</span>`;
    }
  }

  // Mahjong card (buttons: app.js refreshHome)
  const mjLevel = Math.min(data.level, TOTAL_LEVELS);
  const info = levelInfo(mjLevel);
  $('#mj-meta').textContent = data.level > TOTAL_LEVELS ? `Endless · Level ${fmtN(data.level)}`
    : `${info.chapterName} · ${data.level.toLocaleString('en-US')} of ${TOTAL_LEVELS.toLocaleString('en-US')}`;

  // More
  const zc = campInfo(data, 'zen');
  $('#zen-meta').textContent = zc.endless ? `Endless, level ${fmtN(zc.cur)}` : `Level ${fmtN(zc.cur)}`;
}

// Moves the hub cards into two column wrappers. On phones the wrappers are display: contents
// and CSS `order` restores the phone order; tablets lay the columns side by side.
function structureHub() {
  const hub = $('#home .hub');
  if (!hub || hub.querySelector('.hub-cols')) return;
  const cols = document.createElement('div');
  cols.className = 'hub-cols';
  cols.innerHTML = '<div class="hub-col hub-col-a"></div><div class="hub-col hub-col-b"></div>';
  const [a, b] = cols.children;
  hub.insertBefore(cols, $('#workout-card'));
  a.appendChild($('#workout-card'));
  for (const el of [$('#mahjong-card'), $('#more-card')]) if (el) b.appendChild(el);
  // trail path line behind the three slot nodes
  const slots = $('#workout-card .wk-slots');
  if (slots && !slots.querySelector('.wk-path')) {
    const path = document.createElement('div');
    path.className = 'wk-path';
    path.setAttribute('aria-hidden', 'true');
    path.innerHTML = '<i></i>';
    slots.prepend(path);
  }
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
    html += `<button class="item chapter${isOpen ? ' open' : ''}" data-gstage="${st}"><div class="grow"><div class="name">Stage ${st + 1}</div><div class="meta">Levels ${a}–${b} · ★ ${earned}/30</div></div><span>${a > cur ? ICONS.lock : isOpen ? '▾' : '▸'}</span></button>`;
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

// ---------------------------------------------------------------- Progress (stats)
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function recordsHTML(data) {
  let r = null;
  try { r = meta.records(data); } catch { r = null; }
  r = r || {};
  const v3r = (data.v3 || {}).records || {};
  const bestStreak = Math.max(r.bestStreak || 0, (data.streak || {}).best || 0);
  const focusBest = Math.max(r.focusBest || 0, v3r.focusBest || 0, P.focus(data));
  const starsDay = Math.max(r.starsDay || 0, v3r.starsDay || 0);
  const bestTimes = Object.values(data.best || {}).filter((v) => v > 0);
  const fastest = r.fastestMahjong || (bestTimes.length ? Math.min(...bestTimes) : null);
  const cell = (ic, label, value) => `<div class="rec well"><span class="ic-wrap">${icon(ic)}</span><span class="rec-l">${label}</span><b>${value}</b></div>`;
  const scores = GAMES.map((g) => {
    const bs = (r.bestScores || {})[g.id];
    const best = bs && typeof bs === 'object' ? bs.score || 0 : bs ?? Math.max(0, ...Object.values(data.games[g.id].best || {}));
    return `<div class="rec-row"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow">${esc(g.name)}</span><b>${fmtN(best)}</b></div>`;
  }).join('');
  return `<div class="h2">Records</div>
    <div class="rec-grid">${cell('flame', 'Best streak', `${bestStreak} day${bestStreak === 1 ? '' : 's'}`)}${cell('bolt', 'Highest Focus Score', fmtN(focusBest))}
    ${cell('star', 'Most stars in a day', fmtN(starsDay))}${cell('mahjong', 'Fastest Mahjong board', fastest ? fmtTime(fastest) : '–')}</div>
    <div class="micro rec-title">Best score per game</div><div class="rec-scores">${scores}</div>`;
}
function totalsHTML(data) {
  let o = null;
  try { o = campaigns.overall(data); } catch { o = null; }
  if (!o || !o.total) {
    const ids = Object.keys(campaigns.CAMPAIGNS);
    const cleared = ids.reduce((a, id) => a + campInfo(data, id).cp.cleared, 0);
    o = { cleared, total: 4100, stagesDone: ids.reduce((a, id) => a + campInfo(data, id).cp.stagesDone, 0), stages: 410 };
  }
  const stars = GAMES.reduce((a, g) => a + starsEarned(g.id), 0) + Object.values(data.stars || {}).reduce((a, b) => a + (+b || 0), 0);
  const v3 = data.v3 || {};
  const sessions = v3.sessions || (GAMES.reduce((a, g) => a + (data.games[g.id].plays || 0), 0) + ((data.stats || {}).played || 0));
  const days = v3.playDays || Object.values((data.streak || {}).days || {}).filter((v) => v === 1).length;
  return `<div class="h2">Totals</div>
    <div class="tot-main"><b>${fmtN(o.cleared)}</b> of ${fmtN(o.total)} levels cleared</div>
    <div class="bar"><i style="width:${Math.min(100, (o.cleared / o.total) * 100).toFixed(1)}%"></i></div>
    <div class="tot-grid"><div class="well"><b>${fmtN(stars)}</b><span>Stars earned</span></div><div class="well"><b>${fmtN(sessions)}</b><span>Sessions played</span></div><div class="well"><b>${fmtN(days)}</b><span>Days played</span></div></div>`;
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
  const isNew = !data.xp && !Object.values(data.games).some((g) => g.plays) && !((data.stats || {}).played);
  const nu = P.nextUnlock(pl.level);
  const wg = weekGoal(data, today);
  const cap = $('#st-caption'); // static text in index.html, shown under the Focus Score
  if (cap) cap.remove();
  $('#stats-v2').innerHTML = `
    ${isNew ? `<div class="card2 st-empty"><span class="ic-wrap">${icon('sparkle', 'star')}</span><div class="t-body">Your progress will grow here. Start with Mind Trail.</div><button class="btn primary" id="st-start">Start Stage 1</button></div>` : ''}
    <div class="card2 st-head"><div class="st-fs"><div class="micro">Focus Score</div><div class="display">${P.focus(data)}</div></div>
      <div class="st-lvl"><div class="h2">Level ${pl.level} · ${P.rankTitle(pl.level)}</div><div class="bar"><i style="width:${(pl.frac * 100).toFixed(0)}%"></i></div><div class="small">${pl.into} / ${pl.need} XP</div>
      <div class="small hub-next" id="hub-next"><span class="ic-wrap">${ICONS.lock}</span><span>${esc(nu.text)}</span></div></div></div>
`;
  // order (DESIGN-v3.2 §2.5): head, quests (#quests, static in index.html), daily streak, skills, records
  let mid = $('#stats-mid');
  if (!mid) {
    mid = document.createElement('div');
    mid.id = 'stats-mid';
    $('#quests').after(mid);
  }
  mid.innerHTML = `<div class="card2" id="st-streak"><div class="h2">Daily streak</div><div class="cal-head">${DOW.map((d) => `<span>${d}</span>`).join('')}</div><div id="streak-cal">${cal}</div>
      <div class="cal-legend"><span><span class="day dmini done">${ICONS.check}</span>Stage done</span><span><span class="day dmini rain">${ICONS.snow}</span>Rain check</span><span><span class="day dmini today"></span>Today</span></div>
      <div class="small">Current ${P.shownStreak(data)} · Best ${data.streak.best || 0} · Rain checks ${data.streak.freezes || 0}</div>
      <div class="small" id="st-week">This week: ${Math.min(wg.done, wg.target)} of ${wg.target} days${wg.done >= wg.target ? ' · goal reached' : ''}</div></div>
    <div class="card2"><div class="h2">Skills</div><div id="skill-bars">${P.SKILLS.map((s) => `<div class="skill-row" data-skill="${s.key}"><span class="ic-wrap" style="color:var(--sk-${s.key})">${ICONS[s.icon]}</span><span class="sk-name">${s.name}</span><div class="bar"><i style="width:${sk[s.key] / 10}%;background:var(--sk-${s.key})"></i></div><b>${sk[s.key]}</b></div>`).join('')}</div></div>`;
  const fs = $('#stats-v2 .st-fs');
  if (cap && fs) { cap.hidden = false; fs.appendChild(cap); }
  const rec = $('#records');
  rec.hidden = false;
  rec.innerHTML = recordsHTML(data);
  let more = $('#stats-more');
  if (!more) {
    more = document.createElement('div');
    more.id = 'stats-more';
    rec.after(more);
  }
  more.innerHTML = `<div class="card2">${totalsHTML(data)}</div>
    <div class="card2"><div class="h2">Games</div><div id="stats-games">${GAMES.map((g) => {
      const gs = data.games[g.id];
      const best = Math.max(0, ...Object.values(gs.best));
      const c = campInfo(data, g.id);
      return `<div class="sg-row"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow"><b>${esc(g.name)}</b><span class="small"> · ${c.endless ? `Endless · Level ${gs.level}` : `Level ${gs.level} of ${c.total}`} · ★ ${starsEarned(g.id)} · best ${best.toLocaleString('en-US')}</span></span></div>`;
    }).join('')}</div></div>
    <div class="micro sec-title">Mahjong &amp; Zen Hunt</div>`;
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
  $('#btn-workout').onclick = () => env.startWorkout();
  $('#btn-trail-games').onclick = () => env.show('journey');
}
