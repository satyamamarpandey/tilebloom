// Today, Games and Me (DESIGN-v5 §2.6.1–2.6.3).
// The path level map lives in journey.js; renderGmap below is the fallback app.js uses when
// journey.renderGmap() returns false.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import * as campaigns from './campaigns.js';
import * as calendar from './calendar.js';
import * as daily from './daily.js';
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

// ---------------------------------------------------------------- Today (DESIGN-v5 §2.6.1)
// #wk-line: the daily goal, independent of the stage row. Facts only, no waiting, no countdown.
// The table of §3.2: what today's goal means for the streak.
export function dailyLine(data, D = P.today()) {
  const s = P.shownStreak(data, D);
  if (P.dailyDone(data, D)) return `Today's goal done. ${daysWord(s)} in a row.`;
  const left = Math.max(1, P.GOAL - P.goalOf(data, D));
  const games = `${left} more game${left === 1 ? '' : 's'} today`;
  if (s > 0) {
    const st = data.streak || {};
    const missed = Math.max(0, P.daysBetween(st.last, D) - 1);
    const covered = (st.freezes || 0) - missed >= 1;
    return `${games} make${left === 1 ? 's' : ''} day ${s + 1}.${covered ? ' A rain check has you covered if not.' : ''}`;
  }
  if (P.streakBroken(data, D)) return `Welcome back. ${P.GOAL} games today start a new run.`;
  return `Play ${P.GOAL} games today to start a streak.`;
}
// The goal row on Today: a ring and words ("2 of 3 games today"), then a tick and "Today's goal done".
export function goalRowHTML(data, D = P.today()) {
  const done = P.dailyDone(data, D);
  const n = done ? P.GOAL : Math.min(P.GOAL, P.goalOf(data, D));
  const c = 2 * Math.PI * 18;
  const ring = `<svg class="pring gr-ring" viewBox="0 0 44 44" width="40" height="40" aria-hidden="true"><circle class="ring-bg" cx="22" cy="22" r="18"/><circle class="ring-fg" cx="22" cy="22" r="18" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - n / P.GOAL)).toFixed(1)}"/></svg>`;
  if (done) return `<span class="gr-mark done">${ICONS.check}</span><span class="gr-text">Today's goal done</span>`;
  return `<span class="gr-mark">${ring}<b>${n}</b></span><span class="gr-text">${n} of ${P.GOAL} games today</span>`;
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
// Today's five (§3.1): open once stage 1 is finished.
export const fiveOpen = (data) => P.stagesDone(data) >= 1;
export const fiveRows = (data, D = P.today()) => daily.view(data, D, haveGame);
const haveGame = (id) => !!gameById(id);
const LABEL = { word: "Play today's word", grid: "Play today's grid", path: "Play today's path", forge: "Play today's forge", mix: "Play today's mix" };
// Today's primary button (§2.6.1, first matching rule wins): A a new player (warm-up first);
// S stage 1 not finished; P a daily puzzle unfinished; G all five done, goal not met; K goal met.
export function heroCopy(data) {
  const tv = trailView(data);
  const v3 = data.v3 || {};
  if (!v3.warm && isNewPlayer(data) && tv.stage === 1 && tv.done === 0) return { state: 'A', label: 'Play', line: '3 quick games to start', tv };
  const line = dailyLine(data);
  if (!fiveOpen(data)) return { state: 'S', label: tv.done > 0 ? 'Continue stage 1' : 'Play stage 1', line, tv };
  const nx = daily.nextRow(fiveRows(data));
  if (nx) return { state: 'P', label: LABEL[nx.slot], slot: nx.slot, line, tv };
  if (!P.dailyDone(data)) return { state: 'G', label: 'Play a game', line, tv };
  return { state: 'K', label: 'Keep playing', line, tv };
}
// One row of Today's five: { meta (under the title), end (right side), done }
export function rowCopy(r) {
  if (r.state === 'done') {
    if (!r.won) return { meta: 'Missed', end: '', done: true };
    return { meta: `${r.stars} of 3 stars${r.second ? ' · 2nd try' : ''}`, end: '', done: true };
  }
  if (r.state === 'play') {
    if (r.slot === 'word') return { meta: `Guess ${r.guesses + 1} of 6`, end: 'Play', done: false };
    return { meta: 'One more try', end: '2nd try', done: false };
  }
  return { meta: 'New today', end: 'Play', done: false };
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
  const gr = $('#goal-row');
  gr.hidden = fresh;
  if (!fresh) {
    gr.innerHTML = goalRowHTML(data);
    gr.classList.toggle('done', P.dailyDone(data));
  }

  // Today's five (§3.1): hidden until stage 1 is finished
  const five = $('#daily-five');
  five.hidden = !fiveOpen(data);
  if (!five.hidden) {
    const rows = fiveRows(data);
    const n = daily.left(rows);
    $('#df-title').textContent = n ? "Today's five" : "Today's five · all done";
    $('#df-left').textContent = n ? `${n} left` : '';
    $('#daily-list').innerHTML = rows.map((r) => {
      const g = gameById(r.game);
      const c = rowCopy(r);
      const end = c.done ? `<span class="df-tick${r.won ? '' : ' miss'}">${r.won ? ICONS.check : ICONS.close}</span>` : `<span>${c.end}</span>${ICONS.chevronR}`;
      return `<button class="row daily-row${c.done ? ' done' : ''}" data-slot="${r.slot}" style="--skc:var(--sk-${g.skill})" aria-label="${esc(r.title)}, ${esc(c.meta)}${c.done ? '' : `. ${c.end}`}">`
        + `<span class="row-ic df-ic">${g.icon}</span><span class="row-text"><span>${esc(r.title)}</span><span class="row-sub">${esc(c.meta)}</span></span><span class="row-end">${end}</span></button>`;
    }).join('');
    $('#btn-share-today').hidden = !rows.some((r) => r.state === 'done');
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
export function openCalendar() { calendar.open(); }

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
  calendar.init(e);
  // state A (a new player): Play starts the 20-second warm-up, then stage 1 (§2.6.1)
  $('#btn-today').onclick = () => {
    const hc = heroCopy(env.data);
    if (hc.state === 'A' && env.startPractice) env.startPractice('spin', { warm: true });
    else if (hc.state === 'P' && env.openDailySlot) env.openDailySlot(hc.slot);
    else env.startWorkout();
  };
  $('#daily-list').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-slot]');
    if (b && env.openDailySlot) env.openDailySlot(b.dataset.slot);
  });
  $('#btn-share-today').onclick = () => env.shareToday && env.shareToday();
  $('#stage-row').onclick = () => env.startWorkout();
  $('#btn-workout').onclick = () => env.startWorkout();
  $('#hub-streak').onclick = () => openCalendar();
  $('#me-calendar').onclick = () => openCalendar();
  $('#me-trophies').onclick = () => env.show('trophies');
  $('#me-skills').onclick = () => env.show('skills');
  $('#me-records').onclick = () => env.show('records-screen');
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
