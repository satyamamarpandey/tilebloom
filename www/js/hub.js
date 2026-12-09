// Hub (home), per-game level map and the v2 stats section. DESIGN-v2 §5.3, §5.8, §5.9.
import * as P from './progress.js';
import { GAMES, gameById } from './games/index.js';
import { ICONS } from './icons.js';
import { levelInfo, TOTAL_LEVELS } from './levels.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let env = null;

export function fillIcons(root = document) {
  root.querySelectorAll('.ic-slot[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}

function starsEarned(id) { return Object.values(env.data.games[id].stars).reduce((a, b) => a + b, 0); }

export function render() {
  const data = env.data;
  P.ensureGames(data);
  const pl = P.playerLevel(data.xp);
  // header
  $('#hub-plv').textContent = pl.level;
  const C = 2 * Math.PI * 19;
  const ring = $('#hub-ring');
  ring.style.strokeDasharray = `${C}`;
  ring.style.strokeDashoffset = `${C * (1 - pl.frac)}`;
  $('#hub-level').setAttribute('aria-label', `Player level ${pl.level}, ${pl.into} of ${pl.need} XP`);
  $('#hub-rank').textContent = P.rankTitle(pl.level);
  $('#hub-next').textContent = P.nextUnlock(pl.level).text;
  const streak = P.shownStreak(data);
  $('#hub-streak-n').textContent = streak;
  $('#hub-streak').classList.toggle('on', streak > 0);

  // workout card
  const w = P.planWorkout(data);
  env.save();
  const done = P.workoutDoneCount(w), complete = P.workoutComplete(w);
  w.slots.forEach((s, i) => {
    const g = gameById(s.game);
    $(`#wk-slot-${i}`).innerHTML = `<span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="wk-name">${esc(g.name)}</span>`
      + `<span class="wk-state ${s.done ? 'done' : ''}">${s.done ? ICONS.check : ''}</span>${s.done ? `<span class="stars-sm">${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}</span>` : ''}`;
  });
  const card = $('#workout-card'), btn = $('#btn-workout'), line = $('#wk-line');
  card.classList.toggle('hero', !complete);
  card.classList.toggle('complete', complete);
  btn.hidden = complete;
  const first = !data.streak.last && done === 0 && Object.values(data.games).every((g) => !g.plays);
  if (complete) {
    line.innerHTML = `<b>Done for today ✓</b> · Streak: ${streak} day${streak === 1 ? '' : 's'} · New workout in ${env.timeToMidnight()}`
      + (data.streak.freezes ? ` · ${data.streak.freezes} rain check${data.streak.freezes > 1 ? 's' : ''} saved` : '');
  } else if (done > 0) {
    btn.textContent = `Continue · ${done + 1} of 3`;
    line.textContent = '';
  } else {
    btn.textContent = 'Start workout';
    line.textContent = first ? 'New here? Start with these three short games.'
      : P.streakBroken(data) ? 'Welcome back. A new streak starts today.'
        : data.streak.freezes ? `${data.streak.freezes} rain check${data.streak.freezes > 1 ? 's' : ''} saved` : '';
  }

  // focus strip
  const fscore = P.focus(data);
  $('#hub-focus-n').textContent = fscore;
  $('#hub-focus-cap').textContent = fscore > 0 ? 'Reflects your play in Tilebloom only.' : 'Play a workout to set your Focus Score.';
  const sk = P.skills(data);
  $('#hub-focus-bars').innerHTML = P.SKILLS.map((s) =>
    `<div class="fs-bar" title="${s.name} ${sk[s.key]}"><span class="ic-wrap" style="color:var(--sk-${s.key})">${ICONS[s.icon]}</span><div class="bar"><i style="width:${sk[s.key] / 10}%;background:var(--sk-${s.key})"></i></div></div>`).join('');

  // mahjong card
  const info = levelInfo(Math.min(data.level, TOTAL_LEVELS));
  $('#mj-meta').textContent = `${info.chapterName} · ${data.level.toLocaleString('en-US')} of ${TOTAL_LEVELS.toLocaleString('en-US')}`;
  for (const id of ['#btn-play', '#btn-continue']) {
    $(id).classList.toggle('primary', complete);
    $(id).classList.toggle('tonal', !complete);
  }

  // game grid
  $('#game-grid').innerHTML = GAMES.map((g) => {
    const unlocked = P.isUnlocked(g.id, data);
    const gs = data.games[g.id];
    const cleared = gs.level - 1;
    const frac = cleared ? starsEarned(g.id) / (3 * cleared) : 0;
    return `<button class="gcard${unlocked ? '' : ' locked'}" id="card-${g.id}" data-game="${g.id}" style="--skc:var(--sk-${g.skill})" ${unlocked ? '' : 'aria-disabled="true"'}>
      <span class="gc-icon">${unlocked ? g.icon : ICONS.lock}</span>
      <span class="gc-name">${esc(g.name)}</span>
      <span class="micro gc-skill">${esc((P.SKILLS.find((s) => s.key === g.skill) || {}).name)}</span>
      <span class="small gc-level">${unlocked ? `Level ${gs.level}` : `Player level ${g.plv}`}</span>
      <span class="gc-bar"><i style="width:${(frac * 100).toFixed(0)}%"></i></span>
    </button>`;
  }).join('');
  $('#zen-meta').textContent = ` · Level ${data.hunt.level}`;
}

// ---------------------------------------------------------------- per-game level map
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

// ---------------------------------------------------------------- stats v2
export function renderStats() {
  const data = env.data;
  const pl = P.playerLevel(data.xp);
  const sk = P.skills(data);
  const today = P.today();
  // calendar: last 5 weeks ending this week (Mon..Sun columns)
  const dow = (new Date().getDay() + 6) % 7;
  const startDay = P.addDays(today, -(dow + 28));
  let cal = '';
  for (let i = 0; i < 35; i++) {
    const k = P.addDays(startDay, i);
    const v = (data.streak.days || {})[k];
    const cls = v === 1 ? 'done' : v === 2 ? 'rain' : '';
    cal += `<span class="day ${cls}${k === today ? ' today' : ''}${k > today ? ' future' : ''}" data-day="${k}" title="${k}">${v === 1 ? ICONS.check : v === 2 ? ICONS.snow : ''}</span>`;
  }
  $('#stats-v2').innerHTML = `
    <div class="card2 st-head"><div><div class="micro">Focus Score</div><div class="display">${P.focus(data)}</div><div class="small">Reflects your play in Tilebloom only.</div></div>
      <div class="st-lvl"><div class="h2">Level ${pl.level} · ${P.rankTitle(pl.level)}</div><div class="bar"><i style="width:${(pl.frac * 100).toFixed(0)}%"></i></div><div class="small">${pl.into} / ${pl.need} XP</div></div></div>
    <div class="card2"><div class="h2">Skills</div><div id="skill-bars">${P.SKILLS.map((s) => `<div class="skill-row" data-skill="${s.key}"><span class="ic-wrap" style="color:var(--sk-${s.key})">${ICONS[s.icon]}</span><span class="sk-name">${s.name}</span><div class="bar"><i style="width:${sk[s.key] / 10}%;background:var(--sk-${s.key})"></i></div><b>${sk[s.key]}</b></div>`).join('')}</div></div>
    <div class="card2"><div class="h2">Workout streak</div><div class="cal-head">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span>${d}</span>`).join('')}</div><div id="streak-cal">${cal}</div>
      <div class="small">Current ${P.shownStreak(data)} · Best ${data.streak.best || 0} · Rain checks ${data.streak.freezes || 0}</div></div>
    <div class="card2"><div class="h2">Games</div><div id="stats-games">${GAMES.map((g) => {
      const gs = data.games[g.id];
      const best = Math.max(0, ...Object.values(gs.best));
      return `<div class="sg-row"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow"><b>${esc(g.name)}</b><span class="small"> · Level ${gs.level} · ★ ${starsEarned(g.id)} · best ${best.toLocaleString('en-US')}</span></span></div>`;
    }).join('')}</div></div>
    <div class="micro sec-title">Mahjong &amp; Zen Hunt</div>`;
}

export function init(e) {
  env = e;
  fillIcons();
  $('#game-grid').addEventListener('click', (ev) => {
    const c = ev.target.closest('[data-game]');
    if (!c) return;
    const id = c.dataset.game;
    if (!P.isUnlocked(id, env.data)) return env.toast(`Unlocks at player level ${gameById(id).plv}`);
    env.openIntro(id, env.data.games[id].level);
  });
  $('#hub-focus').onclick = () => env.show('stats');
  $('#hub-level').onclick = () => env.show('stats');
  $('#btn-workout').onclick = () => env.startWorkout();
}
