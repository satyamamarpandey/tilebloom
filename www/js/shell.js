// Game shell: intro → play (HUD, clock, pause) → results → workout complete. DESIGN-v2 §5.4–5.7.
import { GAMES, gameById } from './games/index.js';
import * as P from './progress.js';
import { ICONS } from './icons.js';
import * as events from './events.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const skillName = (k) => (P.SKILLS.find((s) => s.key === k) || {}).name || k;

let env = null; // { data, save, show, confetti, toast, sfx, buzz, current() }
export const state = { phase: 'idle', gameId: null, level: 0, spec: null, result: null, summary: null, handle: null, slot: null, wsum: null, from: null, coach: false };

// ---------------------------------------------------------------- clock / loop
let t = 0, lastTs = 0, frames = [], starts = [], paused = false, rafId = 0, finished = false;
// the frame loop only runs while a game is on screen, so the hub and menus stay idle (battery, slow GPUs)
const LIVE = new Set(['ready', 'play', 'paused']);
function ensureLoop() { if (!rafId) { lastTs = 0; rafId = requestAnimationFrame(loop); } }
function loop(ts) {
  if (!LIVE.has(state.phase)) { rafId = 0; return; }
  rafId = requestAnimationFrame(loop);
  const dt = lastTs ? Math.min(100, ts - lastTs) : 16;
  lastTs = ts;
  if (state.phase !== 'play' || paused || document.hidden) return;
  t += dt;
  for (const f of frames) { try { f(t); } catch (e) { console.error(e); } }
}

// ---------------------------------------------------------------- HUD
let lastTick = -1;
const hud = {
  setTimer(frac, secs) {
    const f = Math.max(0, Math.min(1, frac));
    const fill = $('#p-timer-fill');
    fill.style.width = (f * 100).toFixed(2) + '%';
    const bar = $('#p-timer');
    bar.classList.toggle('warn', f < 0.3 && f >= 0.15);
    bar.classList.toggle('low', f < 0.15);
    bar.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    bar.setAttribute('aria-valuetext', `${(+secs).toFixed(1)} seconds left`);
  },
  setLives(n) {
    const el = $('#p-lives');
    el.hidden = false;
    const prev = el.children.length ? el.querySelectorAll('.life:not(.lost)').length : 3;
    el.innerHTML = [0, 1, 2].map((i) => `<span class="life${i < n ? '' : ' lost'}${i === n && n < prev ? ' just' : ''}">${ICONS.heart}</span>`).join('');
    el.setAttribute('aria-label', `${n} lives`);
  },
  setProgress(a, b) { $('#p-progress').textContent = `${a}/${b}`; },
  setPrompt(html) { $('#p-prompt').innerHTML = html; },
  setScore(n) { $('#p-score').textContent = fmtN(n); },
  floater(text, kind = 'good') {
    const f = $('#p-floater');
    f.textContent = text;
    f.className = `p-floater show ${kind}`;
    void f.offsetWidth;
    clearTimeout(hud._ft);
    hud._ft = setTimeout(() => { f.className = 'p-floater'; }, 900);
  },
};

function makeApi(spec) {
  frames = []; starts = [];
  return {
    clock: { now: () => t },
    onFrame: (fn) => frames.push(fn),
    onStart: (fn) => starts.push(fn),
    ...hud,
    feedback(kind, combo = 0) {
      if (kind === 'good') { env.sfx.good(combo); env.buzz('light'); }
      else { env.sfx.bad(); env.buzz('error'); const b = $('#p-timer'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
    },
    sound(name, arg) { if (env.sfx[name]) env.sfx[name](arg); },
    reducedMotion: !!env.data.settings.reduceMotion,
    coach: !!state.coach, // DESIGN-v3 §7.3: guided first workout (games honour it at level 1)
    finish: (r) => finish(r),
    spec,
  };
}

// ---------------------------------------------------------------- intro
export function openIntro(id, level, opts = {}) {
  const g = gameById(id);
  if (!g) return;
  teardown();
  const data = env.data;
  state.gameId = id;
  state.level = level || data.games[id].level;
  state.slot = opts.slot != null ? opts.slot : null;
  state.coach = !!opts.coach; // only the onboarding entry point sets this
  state.spec = g.build(state.level);
  state.phase = 'intro';
  const spec = state.spec;
  $('#intro-title').textContent = g.name;
  $('#intro-icon').innerHTML = g.icon;
  $('#intro-icon').style.color = `var(--sk-${g.skill})`;
  $('#intro-skill').textContent = skillName(g.skill);
  $('#intro-skill').style.color = `var(--sk-${g.skill})`;
  $('#intro-level').innerHTML = `Level ${state.level}${spec.tag ? ` <span class="badge ${spec.tag.toLowerCase()}">${spec.tag}</span>` : ''}`;
  const rules = typeof g.rules === 'function' ? g.rules(spec) : g.rules;
  $('#intro-rules').innerHTML = rules.map((r) => `<li>${esc(r)}</li>`).join('');
  const nw = $('#intro-new');
  nw.hidden = !spec.news;
  nw.innerHTML = spec.news ? `<b>New at this level:</b> ${esc(spec.news)}` : '';
  const best = data.games[id].best[state.level], stars = data.games[id].stars[state.level] || 0;
  $('#intro-best').textContent = best != null ? `Best ${fmtN(best)} · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'Not played yet';
  $('#intro-goal').textContent = g.goal || '';
  const wk = $('#intro-wk');
  wk.hidden = state.slot == null;
  if (state.slot != null) wk.textContent = `Workout · ${state.slot + 1} of 3`;
  data.seen[id] = true;
  env.show('intro');
}

// ---------------------------------------------------------------- play
function teardown() {
  if (state.handle) { try { state.handle.destroy(); } catch (e) { console.error(e); } }
  state.handle = null;
  frames = []; starts = [];
  $('#p-stage').innerHTML = '';
  $('#pause').classList.add('hidden');
  $('#p-ready').classList.add('hidden');
}

function mount() {
  teardown();
  const g = gameById(state.gameId);
  const spec = state.spec = g.build(state.level);
  t = 0; paused = false; finished = false; lastTick = -1;
  state.result = null; state.summary = null;
  $('#p-title').textContent = `${g.name} · Level ${state.level}`;
  $('#p-lives').hidden = true;
  $('#p-lives').innerHTML = '';
  $('#p-prompt').innerHTML = '';
  $('#p-progress').textContent = '';
  hud.setScore(0);
  hud.setTimer(1, 0);
  $('#p-timer').classList.remove('warn', 'low', 'flash');
  env.show('play');
  const api = makeApi(spec);
  const stage = $('#p-stage');
  stage.className = `stage-${g.id}`;
  $('#play').classList.toggle('spin-on', g.id === 'spin');
  state.handle = g.mount(stage, spec, api);
  return api;
}

// start with the 1 s "Ready" overlay (player flow)
export function start() {
  mount();
  state.phase = 'ready';
  ensureLoop();
  $('#p-ready-name').textContent = gameById(state.gameId).name;
  $('#p-ready').classList.remove('hidden');
  setTimeout(() => {
    if (state.phase !== 'ready') return;
    $('#p-ready').classList.add('hidden');
    go();
  }, 1000);
}
// tests: straight to play, no Ready delay
export function begin() {
  if (state.phase !== 'ready' && state.phase !== 'play') mount();
  $('#p-ready').classList.add('hidden');
  go();
}
function go() {
  if (state.phase === 'play') return;
  state.phase = 'play';
  ensureLoop();
  env.sfx.go();
  for (const f of starts) f();
}

export function pause() {
  if (state.phase !== 'play') return;
  paused = true;
  state.phase = 'paused';
  $('#pause').classList.remove('hidden');
}
export function resume() {
  if (state.phase !== 'paused') return;
  paused = false;
  state.phase = 'play';
  ensureLoop();
  $('#pause').classList.add('hidden');
}
export const clockNow = () => t;

// ---------------------------------------------------------------- results
function finish(r) {
  if (finished) return;
  finished = true;
  state.phase = 'results';
  const data = env.data;
  const spec = state.spec;
  const result = { game: state.gameId, level: state.level, d: spec.d, boss: spec.boss, ...r };
  state.result = result;
  const summary = P.record(data, result);
  summary.score = r.score || 0;
  state.summary = summary;
  let wsum = null;
  if (state.slot != null) wsum = P.tickWorkout(data, state.slot, summary);
  state.wsum = wsum;
  env.save();
  events.emit('session', {
    game: result.game, mode: 'level', level: result.level, passed: !!result.passed, stars: summary.stars, score: summary.score,
    firstClear: summary.firstClear, newBest: summary.newBest, levelUp: summary.levelUp, unlocked: summary.unlocked,
    inWorkout: state.slot != null, coach: !!state.coach, summary,
  });
  if (wsum) events.emit('workout', { streak: wsum.streak, milestone: wsum.milestone, xp: wsum.xp });
  setTimeout(() => { teardown(); renderResults(result, summary, wsum); }, r.passed ? 450 : 650);
}

function renderResults(r, s, wsum) {
  const g = gameById(r.game);
  const data = env.data;
  const boss = state.spec.boss;
  $('#r-title').textContent = r.passed ? (boss ? 'Boss cleared!' : `Level ${r.level} complete`)
    : (r.title || (g.id === 'spin' ? 'Time’s up' : 'Out of lives'));
  $('#results .results-card').classList.toggle('failed', !r.passed);
  $('#r-stars').innerHTML = [1, 2, 3].map((i) => `<span class="${i <= s.stars ? 'pop' : 'off'}" style="animation-delay:${(i - 1) * 250}ms">★</span>`).join('');
  $('#r-score').textContent = fmtN(r.score || 0);
  $('#r-best').hidden = !s.newBest;
  $('#r-stats').innerHTML = (r.stats || []).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  const pl = s.player;
  $('#r-xp-label').textContent = s.levelUp ? `+${s.xp} XP · Level up! ${s.levelUp}` : `+${s.xp} XP · Level ${pl.level}`;
  const bar = $('#r-xp-bar');
  bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth;
  bar.style.transition = ''; bar.style.width = (pl.frac * 100).toFixed(1) + '%';
  const fu = $('#r-focus');
  fu.hidden = s.focusAfter <= s.focusBefore;
  fu.textContent = `Focus Score ${s.focusAfter} ▲ ${s.focusAfter - s.focusBefore}`;
  const un = [...(s.unlocked || []), ...((wsum && wsum.unlocked) || [])];
  $('#r-unlock').innerHTML = un.length ? `<div class="reward">Unlocked: <b>${un.map((u) => esc(u.label)).join(', ')}</b></div>`
    : esc(P.nextUnlock(pl.level).text);
  const tip = $('#r-tip');
  if (!r.passed) {
    const pr = Math.max(0, Math.min(1, r.progress || 0));
    tip.hidden = false;
    tip.textContent = pr >= 0.9 ? 'So close. One more go?' : `You got ${Math.round(pr * 100)}% of the way through. One more go?`;
  } else {
    tip.hidden = !(r.tip && s.stars < 3);
    tip.textContent = r.tip || '';
  }

  const next = $('#r-next'), retry = $('#r-retry'), home = $('#r-home');
  retry.hidden = false; home.hidden = false;
  const w = data.workout;
  if (state.slot != null && w) {
    const nextSlot = w.slots.findIndex((x) => !x.done);
    if (nextSlot >= 0) {
      const ng = gameById(w.slots[nextSlot].game);
      next.textContent = `Next: ${ng.name} (${nextSlot + 1} of 3)`;
      next.onclick = () => startSlot(nextSlot);
    } else {
      next.textContent = 'Finish workout';
      next.onclick = () => showWorkoutDone(wsum);
      home.hidden = true;
    }
  } else if (r.passed) {
    next.textContent = 'Next level';
    next.onclick = () => openIntro(r.game, r.level + 1);
  } else {
    next.textContent = 'Try again';
    next.onclick = () => { state.slot = null; state.coach = false; start(); };
    retry.hidden = true;
  }
  retry.onclick = () => { state.slot = null; state.coach = false; state.level = r.level; start(); };
  home.onclick = () => env.show('home');
  env.show('results');
  // celebration
  if (r.passed) {
    env.sfx.win();
    env.buzz('success');
    [1, 2, 3].slice(0, s.stars).forEach((i) => setTimeout(() => { env.sfx.star(i); env.buzz('medium'); }, (i - 1) * 250));
    if (s.stars === 3 || boss || s.newBest || s.levelUp || un.length) env.confetti();
  } else env.sfx.fail();
  if (s.levelUp) setTimeout(() => env.sfx.levelUp(), 800);
  events.emit('results-shown', { passed: !!r.passed, stars: s.stars, inWorkout: state.slot != null, lastSlot: !!wsum || (state.slot != null && !!w && w.slots.every((x) => x.done)) });
}

// ---------------------------------------------------------------- workout
export function startWorkout() {
  const w = P.planWorkout(env.data);
  env.save();
  state.coach = false; // coach mode only comes from onboarding (openIntro with opts.coach)
  const i = w.slots.findIndex((s) => !s.done);
  if (i < 0) return showWorkoutDone(null);
  startSlot(i);
}
function startSlot(i) {
  const w = env.data.workout;
  const slot = w.slots[i];
  slot.level = env.data.games[slot.game].level;
  openIntro(slot.game, slot.level, { slot: i, coach: state.coach });
}
export function timeToMidnight() {
  const now = new Date(), m = new Date(now); m.setHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.round((m - now) / 60000));
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}
export function showWorkoutDone(wsum) {
  const data = env.data;
  const w = data.workout;
  const count = data.streak.count;
  const el = $('#wd-streak');
  el.textContent = String(Math.max(0, count - (wsum ? 1 : 0)));
  setTimeout(() => { el.textContent = String(count); el.classList.add('bump'); }, 400);
  $('#wd-slots').innerHTML = (w ? w.slots : []).map((s) => {
    const g = gameById(s.game);
    return `<div class="wd-slot"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow">${esc(g.name)}</span><span class="stars-sm">${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}</span></div>`;
  }).join('');
  $('#wd-xp').textContent = wsum ? `+${wsum.xp} XP workout bonus${wsum.levelUp ? ` · Level up! ${wsum.levelUp}` : ''}` : 'Workout done';
  const yest = P.addDays(P.today(), -1);
  const delta = data.focusLog[yest] != null ? P.focus(data) - data.focusLog[yest] : 0;
  $('#wd-focus').textContent = `Focus Score ${P.focus(data)}${delta > 0 ? ` ▲ ${delta} today` : ''}`;
  const ms = $('#wd-milestone');
  ms.hidden = !(wsum && wsum.milestone);
  if (wsum && wsum.milestone) ms.innerHTML = `${wsum.milestone}-day streak! <b>+${10 * wsum.milestone} XP</b>`;
  $('#wd-next').textContent = `New workout in ${timeToMidnight()}`;
  state.slot = null;
  state.coach = false;
  state.phase = 'idle';
  env.show('wdone');
  env.sfx.win();
  env.buzz('success');
  if (wsum) env.confetti();
  const first = !!wsum && Object.values(data.streak.days || {}).filter((v) => v === 1).length === 1;
  events.emit('wdone-shown', { first });
}

// ---------------------------------------------------------------- navigation
export function back() {
  const cur = env.current();
  if (cur === 'play') {
    if (state.phase === 'paused') resume();
    else if (state.phase === 'play' || state.phase === 'ready') { if (state.phase === 'ready') go(); pause(); }
    return true;
  }
  if (cur === 'gmap') { if (state.from === 'intro') openIntro(state.gameId, state.level, { slot: state.slot, coach: state.coach }); else env.show('home'); return true; }
  if (cur === 'intro' || cur === 'results' || cur === 'wdone') { state.phase = 'idle'; state.slot = null; state.coach = false; env.show('home'); return true; }
  return false;
}

export function init(e) {
  env = e;
  $('#intro-start').onclick = () => start();
  $('#intro-back').onclick = () => back();
  $('#intro-levels').onclick = () => { state.from = 'intro'; env.showGmap(state.gameId); };
  $('#p-pause').onclick = () => pause();
  $('#pause-resume').onclick = () => resume();
  $('#pause-restart').onclick = () => { $('#pause').classList.add('hidden'); start(); };
  $('#pause-quit').onclick = () => { teardown(); state.phase = 'idle'; state.slot = null; state.coach = false; env.show('home'); };
  $('#wd-home').onclick = () => env.show('home');
  $('#gmap-back').onclick = () => back();
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.phase === 'play') pause(); });
}

export { GAMES };
