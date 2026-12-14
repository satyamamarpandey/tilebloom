// Today, Games and Me (DESIGN-v5 §2.6.1–2.6.3).
// The path level map lives in journey.js; renderGmap below is the fallback app.js uses when
// journey.renderGmap() returns false.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import * as campaigns from './campaigns.js';
import * as quests from './quests.js';
import * as meta from './meta.js';
import { hasNew, earnedCount, totalCount } from './trophies.js';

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

// ---------------------------------------------------------------- Today (DESIGN-v5 §2.6.1)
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
// Today's primary button (§2.6.1, first matching rule wins). Until Today's five exists (WP10) the
// button drives the stage: A a new player (warm-up first), B a stage not started, C mid-stage,
// D the stage is done (the next one).
export function heroCopy(data) {
  const tv = trailView(data);
  const v3 = data.v3 || {};
  const n = fmtN(tv.stage);
  if (!v3.warm && isNewPlayer(data) && tv.stage === 1 && tv.done === 0) return { state: 'A', label: 'Play', line: '3 quick games to start', tv };
  if (tv.complete) return { state: 'D', label: `Play stage ${fmtN(tv.stage + 1)}`, line: dailyLine(data), tv };
  if (tv.done > 0) return { state: 'C', label: `Continue stage ${n}`, line: dailyLine(data), tv };
  return { state: 'B', label: `Play stage ${n}`, line: dailyLine(data), tv };
}
// The stage card on Games (§2.6.2) and the stage row on Today.
export function stageCopy(data) {
  const tv = trailView(data);
  const n = fmtN(tv.stage);
  if (tv.complete) return { title: `Stage ${n} done`, button: `Play stage ${fmtN(tv.stage + 1)}`, row: `All 3 done. Next: stage ${fmtN(tv.stage + 1)}`, end: 'Play', tv };
  if (tv.done > 0) return { title: `Stage ${n}`, button: `Continue: ${gameById(tv.trail.slots[tv.next].game).name}`, row: `${tv.done} of 3 done`, end: 'Continue', tv };
  return { title: `Stage ${n}`, button: `Play stage ${n}`, row: '0 of 3 done', end: 'Play', tv };
}
export const daysWord = (n) => `${n} day${n === 1 ? '' : 's'}`;
export const todayDate = (d = new Date()) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

// Daily word row (§6.1): "New today" → "Guess 3 of 6" → "Solved in 4 ✓" / "Not this time".
export function wordMeta(data, D = P.today()) {
  const w = (data.v3 || {}).word || {};
  if (w.day !== D) return 'New today';
  if (w.done) return w.won ? `Solved in ${w.guesses.length} ✓` : 'Not this time';
  if (w.guesses && w.guesses.length) return `Guess ${w.guesses.length + 1} of 6`;
  return 'New today';
}

export function render() {
  const data = env.data;
  P.ensureGames(data);
  const streak = P.shownStreak(data);
  $('#today-date').textContent = todayDate();
  $('#hub-streak-n').textContent = streak;
  $('#hub-streak-u').textContent = streak === 1 ? 'day' : 'days';
  $('#hub-streak').classList.toggle('on', streak > 0);
  $('#hub-streak').setAttribute('aria-label', `Streak: ${daysWord(streak)}. Open the calendar`);

  const hc = heroCopy(data);
  env.save();
  const btn = $('#btn-today');
  $('#bt-label').textContent = hc.label;
  btn.dataset.state = hc.state;
  $('#wk-line').textContent = hc.line;
  const fresh = hc.state === 'A';

  // daily word row: once Letter Lock has been played
  const word = $('#btn-word');
  const wplayed = (data.games.vine || {}).plays > 0 || !!((data.v3 || {}).word || {}).day;
  word.hidden = fresh || !wplayed || typeof env.openDaily !== 'function';
  if (!word.hidden) {
    const m = wordMeta(data);
    $('#word-meta').textContent = m;
    word.classList.toggle('done', /✓/.test(m));
    word.setAttribute('aria-label', `Daily word, ${m}`);
  }
  const sc = stageCopy(data);
  const row = $('#stage-row');
  row.hidden = fresh;
  $('#sr-title').textContent = sc.title;
  $('#sr-sub').textContent = sc.row;
  row.querySelector('.row-end span').textContent = sc.end;
  row.setAttribute('aria-label', `${sc.title}, ${sc.row}. ${sc.end}`);
}

// ---------------------------------------------------------------- Games (DESIGN-v5 §2.6.2)
// One row per game: owned first, in roster order; a locked row says when it opens.
function cardHTML(data, g) {
  const owned = P.isUnlocked(g.id, data);
  const style = `style="--skc:var(--sk-${g.skill})"`;
  if (!owned) {
    const m = P.gameMeta(g.id);
    return `<button class="gcard locked" data-game="${g.id}" ${style} aria-label="${esc(g.name)}, opens after stage ${m.stage}">`
      + `<span class="gc-ic">${ICONS.lock}</span><span class="gc-text"><span class="gc-name">${esc(g.name)}</span><span class="gc-meta">Opens after stage ${m.stage}</span></span></button>`;
  }
  const gs = data.games[g.id];
  const total = campaigns.CAMPAIGNS[g.id] || 200;
  const meta = gs.level > total ? `Endless · level ${fmtN(gs.level)}` : `Level ${fmtN(gs.level)} of ${fmtN(total)}`;
  return `<button class="gcard" data-game="${g.id}" ${style} aria-label="${esc(g.name)}, ${meta}">`
    + `<span class="gc-ic">${g.icon}</span><span class="gc-text"><span class="gc-name">${esc(g.name)}</span><span class="gc-meta">${meta}</span></span>`
    + `<span class="gc-end">${ICONS.chevronR}</span></button>`;
}

export function renderGames() {
  const data = env.data;
  P.ensureGames(data);
  const sc = stageCopy(data);
  const tv = sc.tv;
  env.save();
  tv.trail.slots.forEach((s, i) => {
    const g = gameById(s.game);
    const el = $(`#wk-slot-${i}`);
    el.className = `wk-slot${s.done ? ' done' : ''}${i === tv.next ? ' next' : ''}`;
    el.style.setProperty('--skc', `var(--sk-${g.skill})`);
    el.setAttribute('aria-label', `${g.name}, ${s.done ? 'done' : i === tv.next ? 'next' : 'to play'}`);
    el.innerHTML = `<span class="wk-node"><span class="ic-wrap">${g.icon}</span></span><span class="wk-name">${esc(g.name)}</span><span class="wk-state">${s.done ? `${ICONS.check}<span>Done</span>` : i === tv.next ? '<span>Next</span>' : ''}</span>`;
  });
  $('#workout-card').classList.toggle('complete', tv.complete);
  $('#wk-stage').textContent = sc.title;
  const bar = $('#wk-bar');
  bar.querySelector('i').style.width = `${(tv.done / 3) * 100}%`;
  bar.setAttribute('aria-valuenow', String(tv.done));
  $('#wk-count').textContent = `${tv.done} of 3`;
  $('#bw-l1').textContent = sc.button;
  // the game the next finished stage brings (hidden once every game is owned)
  const rw = $('#wk-reward');
  const ng = P.nextGameUnlock(data);
  rw.hidden = !ng;
  if (ng) {
    const left = Math.max(1, ng.stage - P.stagesDone(data));
    const g = gameById(ng.id);
    rw.innerHTML = `<span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span>${left === 1 ? `Finish this stage to open <b>${esc(ng.name)}</b>` : `${left} stages to <b>${esc(ng.name)}</b>`}</span>`;
  }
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
    html += `<button class="item chapter${isOpen ? ' open' : ''}" data-gstage="${st}"><div class="grow"><div class="name">Levels ${a} to ${b}</div><div class="meta">★ ${earned} of 30</div></div><span>${a > cur ? ICONS.lock : isOpen ? '▾' : '▸'}</span></button>`;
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

// ---------------------------------------------------------------- Me (DESIGN-v5 §2.6.3)
function recordsHTML(data) {
  let r = null;
  try { r = meta.records(data); } catch { r = null; }
  r = r || {};
  const v3r = (data.v3 || {}).records || {};
  const bestStreak = Math.max(r.bestStreak || 0, (data.streak || {}).best || 0);
  const focusBest = Math.max(r.focusBest || 0, v3r.focusBest || 0, P.focus(data));
  const starsDay = Math.max(r.starsDay || 0, v3r.starsDay || 0);
  const goalDays = Object.values((data.streak || {}).days || {}).filter((v) => v === 1).length;
  const words = r.words || 0;
  const o = campaigns.overall(data);
  const cell = (ic, label, value) => `<div class="rec well"><span class="ic-wrap">${icon(ic)}</span><span class="rec-l">${label}</span><b>${value}</b></div>`;
  const scores = GAMES.filter((g) => P.isUnlocked(g.id, data)).map((g) => {
    const bs = (r.bestScores || {})[g.id];
    const best = bs && typeof bs === 'object' ? bs.score || 0 : bs ?? Math.max(0, ...Object.values(data.games[g.id].best || {}));
    return `<div class="rec-row"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow">${esc(g.name)}</span><b>${fmtN(best)}</b></div>`;
  }).join('');
  return `<div class="rec-grid">${cell('flame', 'Best streak', daysWord(bestStreak))}${cell('calendar', 'Days with the goal done', fmtN(goalDays))}
    ${cell('bolt', 'Best Focus Score', fmtN(focusBest))}${cell('star', 'Most stars in a day', fmtN(starsDay))}
    ${cell('vine', 'Daily words solved', fmtN(words))}${cell('flag', 'Levels done', `${fmtN(o.cleared)} of ${fmtN(o.total)}`)}</div>
    <h2 class="sec-title rec-title">Best score per game</h2><div class="rec-scores">${scores}</div>`;
}
export const trophyCount = (data) => ({ earned: earnedCount(data), total: totalCount(data) });
// The last five weeks, Monday first. The month calendar sheet replaces this in WP9.
export function calendarHTML(data) {
  const today = P.today();
  const dow = (new Date().getDay() + 6) % 7;
  const startDay = P.addDays(today, -(dow + 28));
  let cal = '';
  for (let i = 0; i < 35; i++) {
    const k = P.addDays(startDay, i);
    const v = (data.streak.days || {})[k];
    const cls = v === 1 ? 'done' : v === 2 ? 'rain' : '';
    const label = `${k}${v === 1 ? ', goal done' : v === 2 ? ', rain check' : k === today ? ', today' : ''}`;
    cal += `<span class="day ${cls}${k === today ? ' today' : ''}${k > today ? ' future' : ''}" data-day="${k}" role="img" aria-label="${label}">${v === 1 ? ICONS.check : v === 2 ? ICONS.snow : ''}</span>`;
  }
  return `<div id="st-streak"><div class="cal-head">${DOW.map((d) => `<span>${d}</span>`).join('')}</div><div id="streak-cal">${cal}</div>
    <div class="cal-legend"><span><span class="day dmini done">${ICONS.check}</span>Done</span><span><span class="day dmini rain">${ICONS.snow}</span>Rain check</span><span><span class="day dmini today"></span>Today</span></div>
    <p class="small">${daysWord(P.shownStreak(data))} in a row · best ${data.streak.best || 0} · rain checks ${data.streak.freezes || 0}</p></div>`;
}
export function openCalendar() {
  env.modal({ title: 'Calendar', body: calendarHTML(env.data), actions: [['Close', null, true]] });
}

export function renderStats() {
  const data = env.data;
  const pl = P.playerLevel(data.xp);
  const isNew = !data.xp && !Object.values(data.games).some((g) => g.plays);
  const nu = P.nextUnlock(pl.level);
  $('#stats-v2').innerHTML = `<div class="card2 st-head"><div class="h2" id="st-rank">Rank ${pl.level} · ${P.rankTitle(pl.level)}</div>`
    + (isNew ? '<p class="t-body">Play your first game to start growing.</p>'
      : `<div class="bar st-bar"><i style="width:${(pl.frac * 100).toFixed(0)}%"></i></div><div class="small">${fmtN(pl.into)} of ${fmtN(pl.need)} points to rank ${pl.level + 1}</div>`
      + `<div class="small hub-next" id="hub-next"><span class="ic-wrap">${ICONS.lock}</span><span>${esc(nu.text)}</span></div>`)
    + (isNew ? '<button class="btn primary big" id="st-start">Play</button>' : '') + '</div>';
  const s = P.shownStreak(data);
  $('#me-cal-sub').textContent = s > 0 ? `${daysWord(s)} in a row · best ${data.streak.best || s}` : `No streak yet · best ${data.streak.best || 0}`;
  const tc = trophyCount(data);
  $('#me-trophy-count').textContent = `${tc.earned} of ${tc.total}`;
  $('#me-trophy-dot').hidden = !hasNew(data);
  $('#me-fs-sub').textContent = `Focus Score ${fmtN(P.focus(data))}`;
  const st = $('#st-start');
  if (st) st.onclick = () => env.startWorkout();
}
export function renderSkills() {
  const data = env.data;
  const sk = P.skills(data);
  $('#skills-card').innerHTML = `<div class="st-fs"><h2 class="sec-title">Focus Score</h2><div class="display">${fmtN(P.focus(data))}</div></div>
    <div id="skill-bars">${P.SKILLS.map((x) => `<div class="skill-row" data-skill="${x.key}"><span class="ic-wrap" style="color:var(--sk-${x.key})">${ICONS[x.icon]}</span><span class="sk-name">${x.name}</span><div class="bar"><i style="width:${sk[x.key] / 10}%;background:var(--sk-${x.key})"></i></div><b>${sk[x.key]}</b></div>`).join('')}</div>`;
}
export function renderRecords() { $('#records').innerHTML = recordsHTML(env.data); }

export function init(e) {
  env = e;
  fillIcons();
  // state A (a new player): Play starts the 20-second warm-up, then stage 1 (§2.6.1)
  $('#btn-today').onclick = () => {
    if (heroCopy(env.data).state === 'A' && env.startPractice) env.startPractice('spin', { warm: true });
    else env.startWorkout();
  };
  $('#stage-row').onclick = () => env.startWorkout();
  $('#btn-workout').onclick = () => env.startWorkout();
  $('#hub-streak').onclick = () => openCalendar();
  $('#me-calendar').onclick = () => openCalendar();
  $('#me-trophies').onclick = () => env.show('trophies');
  $('#me-skills').onclick = () => env.show('skills');
  $('#me-records').onclick = () => env.show('records-screen');
  $('#btn-word').onclick = () => env.openDaily && env.openDaily();
  $('#game-grid').addEventListener('click', (ev) => {
    const c = ev.target.closest('.gcard[data-game]');
    if (!c) return;
    const id = c.dataset.game;
    if (!P.isUnlocked(id, env.data)) {
      const m = P.gameMeta(id);
      env.toast(`Finish stage ${m.stage} to open ${m.name}`);
      const card = $('#workout-card');
      if (card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      pulsePlay();
      return;
    }
    if (env.playGame) env.playGame(id);
    else env.openIntro(id, env.data.games[id].level);
  });
}
