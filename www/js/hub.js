// Today, Games, Me and My scores (DESIGN-v6 §6.2, §6.3, §6.10, §6.11).
// The path level map lives in journey.js; renderGmap below is the fallback app.js uses when
// journey.renderGmap() returns false.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import * as campaigns from './campaigns.js';
import * as calendar from './calendar.js';
import * as daily from './daily.js';
import * as meta from './meta.js';
import { newCount, earnedCount, totalCount } from './trophies.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
let env = null;

export function fillIcons(root = document) {
  root.querySelectorAll('.ic-slot[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}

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
    si = { stage, name: campaigns.groupName(stage), first: stage * 10 + 1, last: stage * 10 + 10, inStage: ((cur - 1) % 10) + 1, stages: total / 10, endless: cur > total };
  }
  return { cur, total, cp, si, endless: cur > total || !!si.endless };
}

// ---------------------------------------------------------------- Today (DESIGN-v5 §2.6.1)
// #wk-line (5.2, DESIGN-v5.2 §2.3): shown in two states only, a new player ("3 short games to
// start", see heroCopy) and a broken streak. The goal row says the rest.
export function dailyLine(data, D = P.today()) {
  if (!P.dailyDone(data, D) && !(P.shownStreak(data, D) > 0) && P.streakBroken(data, D)) return 'Welcome back!';
  return '';
}
// The goal row on Today: a ring with the count, "1 of 3 games played", and what is left (or a tick and
// "Today's goal done").
export function goalRowHTML(data, D = P.today()) {
  const done = P.dailyDone(data, D);
  const n = done ? P.GOAL : Math.min(P.GOAL, P.goalOf(data, D));
  const c = 2 * Math.PI * 26;
  const ring = `<svg class="pring gr-ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="ring-bg" cx="30" cy="30" r="26"/>${n ? `<circle class="ring-fg" cx="30" cy="30" r="26" stroke-dasharray="${((c * n) / P.GOAL).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg>`;
  const sub = done ? `${ICONS.done}<span>Today's goal done</span>` : `<span>${P.GOAL - n} more to reach today's goal</span>`;
  return `<span class="gr-mark" aria-hidden="true">${ring}<b>${n}/${P.GOAL}</b></span>`
    + `<span class="gr-words"><span class="gr-text">${n} of ${P.GOAL} games played</span> <span class="gr-sub${done ? ' done' : ''}">${sub}</span></span>`;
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
// Today's 5 puzzles (§3.1): open once stage 1 is finished.
export const fiveOpen = (data) => P.stagesDone(data) >= 1;
export const fiveRows = (data, D = P.today()) => daily.view(data, D, haveGame);
const haveGame = (id) => !!gameById(id);
// Today's primary button (DESIGN-v5.2 §2.3, first matching rule wins): A a new player (warm-up
// first); S stage 1 not finished; P a daily puzzle unfinished ("Play Letter Lock"); G all five done,
// goal not met; K goal met. The label is a verb (#bt-label) and what it opens (`rest`, #bt-game).
export function heroCopy(data) {
  const tv = trailView(data);
  const v3 = data.v3 || {};
  if (!v3.warm && isNewPlayer(data) && tv.stage === 1 && tv.done === 0) return { state: 'A', label: 'Play', rest: '', line: '3 short games to start', tv };
  const line = dailyLine(data);
  if (!fiveOpen(data)) return { state: 'S', ...stageButton(tv), line, tv };
  const nx = daily.nextRow(fiveRows(data));
  if (nx) return { state: 'P', label: 'Play', rest: ` ${nx.title}`, slot: nx.slot, line, tv };
  if (!P.dailyDone(data)) return { state: 'G', label: 'Play', rest: ' a game', line, tv };
  return { state: 'K', label: 'Keep playing', rest: '', line, tv };
}
// "Play Letter Lock", "Continue with Ink Clash", or "Play stage 2" once the stage is done
function stageButton(tv) {
  if (tv.complete) return { label: 'Play', rest: ` stage ${fmtN(tv.stage + 1)}` };
  const g = gameById(tv.trail.slots[tv.next].game);
  return tv.done > 0 ? { label: 'Continue', rest: ` with ${g.name}` } : { label: 'Play', rest: ` ${g.name}` };
}
// One row of Today's 5 puzzles: { meta (under the title), end (right side), done, won }
export function rowCopy(r) {
  if (r.state === 'done') return r.won ? { meta: `${r.stars} of 3 stars`, end: 'Done', done: true, won: true } : { meta: '', end: 'Missed', done: true, won: false };
  if (r.state === 'play') {
    if (r.slot === 'word') return { meta: `Guess ${r.guesses + 1} of 6`, end: 'Play', done: false };
    return { meta: '1 try left', end: 'Try again', done: false };
  }
  return { meta: '', end: 'Play', done: false }; // 5.2: no sub-line on an untouched puzzle
}
// The stage card on Games
export function stageCopy(data) {
  const tv = trailView(data);
  const n = fmtN(tv.stage);
  return { title: tv.complete ? `Stage ${n} done` : `Stage ${n}`, ...stageButton(tv), tv };
}
export const daysWord = (n) => `${n} day${n === 1 ? '' : 's'}`;
export const todayDate = (d = new Date()) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

// The streak button (Today and Me): opens the calendar; hidden at 0
function streakButton(el, n) {
  el.hidden = !(n > 0);
  el.querySelector('.hs-n').textContent = n;
  el.querySelector('.hs-u').textContent = n === 1 ? 'day' : 'days';
  el.setAttribute('aria-label', `${daysWord(n)} in a row. Open calendar`);
}

export function render() {
  const data = env.data;
  P.ensureGames(data);
  $('#today-date').textContent = todayDate();
  streakButton($('#hub-streak'), P.shownStreak(data));

  const hc = heroCopy(data);
  env.save();
  const btn = $('#btn-today');
  $('#bt-label').textContent = hc.label;
  $('#bt-game').textContent = hc.rest;
  btn.dataset.state = hc.state;
  $('#wk-line').textContent = hc.line;
  const fresh = hc.state === 'A';
  const gr = $('#goal-row');
  gr.hidden = fresh;
  if (!fresh) gr.innerHTML = goalRowHTML(data);

  // Today's 5 puzzles (§3.1): hidden until stage 1 is finished
  const five = $('#daily-five');
  five.hidden = !fiveOpen(data);
  if (!five.hidden) {
    const rows = fiveRows(data);
    const n = daily.left(rows);
    $('#df-title').textContent = "Today's 5 puzzles";
    $('#df-left').textContent = `${rows.length - n} of ${rows.length} done`;
    $('#daily-list').innerHTML = rows.map((r) => {
      const g = gameById(r.game);
      const c = rowCopy(r);
      const end = c.done ? `${c.won ? ICONS.done : ICONS.close}<span>${c.end}</span>` : `<span>${c.end}</span>${ICONS.chevronR}`;
      const label = [r.title, c.meta].filter(Boolean).join(', ') + `. ${c.end}`;
      return `<button class="row daily-row${c.done ? ' done' : ''}" data-slot="${r.slot}" aria-label="${esc(label)}">`
        + `<span class="row-ic">${g.icon}</span><span class="row-text"><span>${esc(r.title)}</span>${c.meta ? `<span class="row-sub">${esc(c.meta)}</span>` : ''}</span>`
        + `<span class="row-end ${c.done ? (c.won ? 'is-done' : 'is-missed') : 'is-go'}">${end}</span></button>`;
    }).join('');
    // 5.2: Share today once all five are done
    $('#btn-share-today').hidden = n > 0;
  }
}

// ---------------------------------------------------------------- Games (DESIGN-v6 §6.3, §11.3)
const SKILL_NAME = Object.fromEntries(P.SKILLS.map((x) => [x.key, x.name]));
export const FILTERS = ['all', 'memory', 'logic', 'words', 'attention', 'speed', 'flex'];
let filter = 'all'; // the pressed chip; kept while the app is open, never saved

// One row per game, all fifteen in roster order; a locked row says when it opens.
function rowHTML(data, g) {
  const skill = SKILL_NAME[g.skill];
  if (!P.isUnlocked(g.id, data)) {
    const sub = `Unlocks at stage ${P.gameMeta(g.id).stage}`;
    return `<button class="row gcard locked" data-game="${g.id}" aria-label="${esc(g.name)}, ${skill}. ${sub}">`
      + `<span class="row-ic">${ICONS.lock}</span><span class="row-text"><span>${esc(g.name)}</span><span class="row-sub">${skill} · ${sub}</span></span></button>`;
  }
  const level = `Level ${fmtN(data.games[g.id].level)}`;
  return `<button class="row gcard" data-game="${g.id}" aria-label="${esc(g.name)}, ${skill}, ${level}">`
    + `<span class="row-ic">${g.icon}</span><span class="row-text"><span>${esc(g.name)}</span><span class="row-sub">${skill} · ${level}</span></span>`
    + `<span class="row-end is-chev">${ICONS.chevronR}</span></button>`;
}
function renderList() {
  const data = env.data;
  const list = GAMES.filter((g) => filter === 'all' || g.skill === filter);
  $('#gg-count').textContent = filter === 'all' ? `${GAMES.filter((g) => P.isUnlocked(g.id, data)).length} of ${GAMES.length} unlocked` : `${list.length} game${list.length === 1 ? '' : 's'}`;
  $('#game-grid').innerHTML = list.map((g) => rowHTML(data, g)).join('');
  // the chips are updated in place: the scroll position and the focus stay
  const box = $('#skill-chips');
  if (!box.firstChild) box.innerHTML = FILTERS.map((k) => `<button class="chip" data-skill="${k}">${ICONS.tick}<span>${k === 'all' ? 'All' : SKILL_NAME[k]}</span></button>`).join('');
  box.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.skill === filter)));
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
    const next = i === tv.next;
    el.className = `wk-slot${s.done ? ' done' : ''}${next ? ' next' : ''}`;
    el.setAttribute('aria-label', `${g.name}, ${s.done ? 'done' : next ? 'next' : 'to play'}`);
    el.innerHTML = `<span class="wk-node">${s.done ? ICONS.tick : i + 1}</span><span class="wk-name">${esc(g.name)}</span>`
      + (s.done ? '<span class="wk-state">Done</span>' : next ? '<span class="badge">Next</span>' : '');
  });
  $('#wk-stage').textContent = sc.title;
  $('#wk-count').textContent = `${tv.done} of 3 done`;
  $('#bw-l1').textContent = sc.label;
  $('#bw-game').textContent = sc.rest;
  // the next game a stage brings (hidden once every game is owned)
  const rw = $('#wk-reward');
  const ng = P.nextGameUnlock(data);
  rw.hidden = !ng;
  if (ng) rw.innerHTML = `${ICONS.lock}<span>Stage ${fmtN(ng.stage)} unlocks <b>${esc(ng.name)}</b></span>`;
  renderList();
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

// ---------------------------------------------------------------- Me (DESIGN-v6 §6.10) and My scores (§6.11)
function recordsHTML(data) {
  let r = null;
  try { r = meta.records(data); } catch { r = null; }
  r = r || {};
  const bestStreak = Math.max(r.bestStreak || 0, (data.streak || {}).best || 0);
  const goalDays = Object.values((data.streak || {}).days || {}).filter((v) => v === 1).length;
  const cell = (label, value) => `<div class="rec"><span class="rec-l">${label}</span> <b>${value}</b></div>`;
  return `<h2 class="sec-title">Records</h2><div class="rec-grid">${cell('Best run', daysWord(bestStreak))}${cell('Days played', fmtN(goalDays))}${cell('Levels done', fmtN(campaigns.overall(data).cleared))}</div>`;
}
function bestScoresHTML(data) {
  let r = null;
  try { r = meta.records(data); } catch { r = null; }
  return GAMES.filter((g) => P.isUnlocked(g.id, data)).map((g) => {
    const bs = ((r || {}).bestScores || {})[g.id];
    const best = bs && typeof bs === 'object' ? bs.score || 0 : bs ?? Math.max(0, ...Object.values(data.games[g.id].best || {}));
    return `<div class="row rec-row"><span class="row-ic">${g.icon}</span><span class="row-text"><span>${esc(g.name)}</span></span><b class="rec-n">${fmtN(best)}</b></div>`;
  }).join('');
}
export const trophyCount = (data) => ({ earned: earnedCount(data), total: totalCount(data) });
export function openCalendar() { calendar.open(); }

export function renderStats() {
  const data = env.data;
  const pl = P.playerLevel(data.xp);
  const isNew = !data.xp && !Object.values(data.games).some((g) => g.plays);
  $('#stats-v2').innerHTML = `<div class="card2 st-head"><div class="card-top"><h2 class="h2" id="st-rank">Rank ${pl.level}</h2>${isNew ? '' : `<span class="small" id="st-score">Overall score <b>${fmtN(P.focus(data))}</b></span>`}</div>`
    + (isNew ? '<p class="t-body">Play your first game to start.</p><button class="btn primary big" id="st-start">Play</button>'
      : `<div class="bar st-bar" aria-hidden="true"><i style="width:${(pl.frac * 100).toFixed(0)}%"></i></div><div class="small">${fmtN(pl.into)} of ${fmtN(pl.need)} points to rank ${pl.level + 1}</div>`) + '</div>'
    + weekHTML(data);
  const s = P.shownStreak(data);
  streakButton($('#me-streak'), s);
  $('#me-cal-sub').textContent = s > 0 ? `${daysWord(s)} in a row · best ${data.streak.best || s}` : `No streak yet · best ${data.streak.best || 0}`;
  const tc = trophyCount(data);
  $('#me-trophy-count').textContent = `${tc.earned} of ${tc.total}`;
  const fresh = newCount(data);
  $('#me-trophy-new').hidden = !fresh;
  $('#me-trophy-new').textContent = `${fresh} new`;
  const st = $('#st-start');
  if (st) st.onclick = () => env.startWorkout();
}
// "This week" (§11.2): one bar a day for the last seven days
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (k) => DAY[new Date(`${k}T00:00:00Z`).getUTCDay()];
const gamesWord = (n) => `${fmtN(n)} game${n === 1 ? '' : 's'}`;
export function weekHTML(data, D = P.today()) {
  const w = P.weekView(data, D);
  const open = '<section class="card2 week-card" aria-labelledby="week-title"><div class="card-top"><h2 class="h2" id="week-title">This week</h2>';
  if (!w.ready) {
    const line = w.days[6].n ? `${gamesWord(w.days[6].n)} today. Your week starts to fill in tomorrow.` : 'Play today to start your week.';
    return `${open}</div><p class="small week-empty">${line}</p></section>`;
  }
  const top = Math.max(4, ...w.days.map((d) => d.n));
  const bars = w.days.map((d) => `<div class="wd${d.n ? '' : ' zero'}${d.today ? ' today' : ''}"><span class="wd-n">${d.n}</span><span class="wd-bar"${d.n ? ` style="height:${Math.max(8, Math.round((40 * d.n) / top))}px"` : ''}></span><span class="wd-l">${dayName(d.day)[0]}</span></div>`).join('');
  const said = w.days.map((d) => `${d.today ? 'Today' : dayName(d.day)} ${d.n}`).join(', ');
  return `${open}<span class="small">${gamesWord(w.games)} · ${w.played} of 7 days</span></div>`
    + `<div class="week" role="img" aria-label="Games per day. ${said}">${bars}</div>`
    + (w.most ? `<p class="small week-line"><span>Most played: <b>${w.most}</b></span> · <span>Least: <b>${w.least}</b></span></p>` : '') + '</section>';
}
export function renderSkills() {
  const data = env.data;
  const sk = P.skills(data);
  $('#skills-card').innerHTML = `<div class="st-fs"><h2 class="sec-title">Overall score</h2><div class="display">${fmtN(P.focus(data))}</div></div>
    <div id="skill-bars">${P.SKILLS.map((x) => `<div class="skill-row" data-skill="${x.key}"><span class="row-ic">${ICONS[x.icon]}</span><span class="sk-name">${x.name}</span><b>${sk[x.key]}</b><div class="bar" aria-hidden="true"><i style="width:${sk[x.key] / 10}%"></i></div></div>`).join('')}</div>`;
}
export function renderRecords() { $('#records').innerHTML = recordsHTML(env.data); $('#best-scores').innerHTML = bestScoresHTML(env.data); }
// My scores: the skills, the records and the best score of each game on one screen
export function renderScores() { renderSkills(); renderRecords(); }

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
  $('#btn-workout').onclick = () => env.startWorkout();
  $('#hub-streak').onclick = () => openCalendar();
  $('#me-streak').onclick = () => openCalendar();
  $('#me-calendar').onclick = () => openCalendar();
  $('#me-trophies').onclick = () => env.show('trophies');
  $('#me-skills').onclick = () => env.show('skills');
  $('#skill-chips').addEventListener('click', (ev) => {
    const c = ev.target.closest('.chip[data-skill]');
    if (!c || c.dataset.skill === filter) return;
    filter = c.dataset.skill;
    renderList();
    const box = $('#skill-chips'), b = box.getBoundingClientRect(), r = c.getBoundingClientRect();
    // a chip cut off at the edge comes into view with its neighbour still showing
    if (r.left < b.left + 40) box.scrollBy({ left: r.left - b.left - 60 });
    else if (r.right > b.right - 40) box.scrollBy({ left: r.right - b.right + 60 });
  });
  $('#game-grid').addEventListener('click', (ev) => {
    const c = ev.target.closest('.gcard[data-game]');
    if (!c) return;
    const id = c.dataset.game;
    if (!P.isUnlocked(id, env.data)) {
      const m = P.gameMeta(id);
      env.toast(`Finish stage ${m.stage} to open ${m.name}`);
      const card = $('#workout-card');
      if (card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (env.playGame) env.playGame(id);
    else env.openIntro(id, env.data.games[id].level);
  });
}
