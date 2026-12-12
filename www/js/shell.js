// Game shell: intro → play (HUD, clock, pause) → results → Mind Trail stage complete.
// DESIGN-v3 §3.4–3.7, §7.3 (builds on DESIGN-v2 §5.4–5.7); Mind Trail flow: DESIGN-v3.2 §3.6. Owner: WP2.
import { GAMES, gameById } from './games/index.js';
import * as P from './progress.js';
import { ICONS } from './icons.js';
import * as events from './events.js';
import * as campaigns from './campaigns.js';
import * as meta from './meta.js';
import * as achievements from './achievements.js';
import * as quests from './quests.js';
import * as journey from './journey.js';
import { weekStripHTML, weekGoal, campInfo } from './hub.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const icon = (name, fb = 'star') => ICONS[name] || ICONS[fb] || '';
const skillOf = (k) => P.SKILLS.find((s) => s.key === k) || { name: k, icon: 'eye' };
const THEME_SWATCH = { lavender: ['#4b2e83', '#8a63d2'], sunset: ['#7a2b3a', '#e07a4f'], ocean: ['#08314f', '#1a7fa8'], sakura: ['#6b2848', '#e889a8'], ink: ['#2b2a28', '#6e6a62'], gold: ['#3a1c05', '#b5831f'] };

let env = null; // { data, save, show, confetti, toast, sfx, buzz, current(), showGmap, applySettings? }
export const state = {
  phase: 'idle', gameId: null, level: 0, spec: null, result: null, summary: null, handle: null, slot: null, wsum: null, from: null,
  coach: false,
  xpFrom: 0,      // player-level fraction before the last session (results XP bar starts here)
  xpBefore: 0,    // data.xp before the last session
  xpPreBonus: 0,  // data.xp after the session, before the stage bonus
  freezesBefore: 0,
};

// reduced motion: the setting, the body class or the OS preference (DESIGN-v3 §1.5)
export function reducedMotion() {
  try {
    return !!(env && env.data.settings.reduceMotion) || document.body.classList.contains('reduce-motion')
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch { return false; }
}

// 14 small sparks from an element's centre, drawn in #confetti (pointer-events: none). §1.5
export function burst(el, n = 14) {
  if (!el || reducedMotion()) return;
  const box = document.getElementById('confetti');
  if (!box) return;
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const colors = ['var(--accent)', 'var(--star, #ffd76a)', 'var(--sk-attention, #6fd3ff)', 'var(--sk-memory, #c4a5ff)', 'var(--sk-speed, #ffc266)', 'var(--sk-flex, #ff9cc7)', 'var(--sk-logic, #5fe3ab)'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('b');
    s.className = 'spark';
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 28 + Math.random() * 26;
    s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d).toFixed(1)}px;background:${colors[i % colors.length]}`;
    box.appendChild(s);
    setTimeout(() => s.remove(), 750);
  }
}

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

// ---------------------------------------------------------------- HUD (§3.5)
let streakRun = 0, lastScore = 0;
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
    // under 5 s the seconds also show as a number (the bar is never the only cue)
    const sx = $('#p-timer-secs');
    if (sx) {
      const show = secs > 0 && secs < 5 && f < 1;
      sx.textContent = show ? String(Math.ceil(secs)) : '';
      sx.classList.toggle('on', show);
    }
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
  setScore(n) {
    $('#p-score').textContent = fmtN(n);
    const gain = Math.round(n - lastScore);
    if (gain > 0 && state.phase === 'play') {
      const g = $('#p-gain');
      if (g && !reducedMotion()) {
        g.textContent = `+${fmtN(gain)}`;
        g.classList.remove('show');
        void g.offsetWidth;
        g.classList.add('show');
      }
    }
    lastScore = n;
  },
  floater(text, kind = 'good') {
    const f = $('#p-floater');
    f.textContent = text;
    f.className = `p-floater show ${kind}`;
    void f.offsetWidth;
    clearTimeout(hud._ft);
    hud._ft = setTimeout(() => { f.className = 'p-floater'; }, 900);
  },
};
function setCombo(n) {
  const c = $('#p-combo');
  if (!c) return;
  if (n >= 5) {
    c.hidden = false;
    c.textContent = `×${n}`;
    c.classList.remove('bump');
    void c.offsetWidth;
    c.classList.add('bump');
  } else c.hidden = true;
}

// coach bubble (§7.3)
function coachHint(text) {
  const c = $('#coach');
  if (!c) return;
  c.textContent = text;
  c.hidden = false;
  const stage = $('#p-stage').getBoundingClientRect(), play = $('#play').getBoundingClientRect();
  c.style.setProperty('--coach-top', `${Math.max(0, stage.top - play.top + 6)}px`);
  c.style.setProperty('--coach-x', `${stage.left - play.left + stage.width / 2}px`);
}
function coachDone() { const c = $('#coach'); if (c) c.hidden = true; }

function makeApi(spec) {
  frames = []; starts = [];
  streakRun = 0;
  return {
    clock: { now: () => t },
    onFrame: (fn) => frames.push(fn),
    onStart: (fn) => starts.push(fn),
    ...hud,
    feedback(kind, combo = 0) {
      if (kind === 'good') { env.sfx.good(combo); env.buzz('light'); setCombo(++streakRun); }
      else if (kind === 'soft') { env.sfx.bad(); env.buzz('light'); } // not counted: no slip, the run goes on
      else {
        env.sfx.bad(); env.buzz('error'); streakRun = 0; setCombo(0);
        const b = $('#p-timer'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
      }
    },
    sound(name, arg) { if (env.sfx[name]) env.sfx[name](arg); },
    reducedMotion: !!env.data.settings.reduceMotion,
    coach: !!state.coach, // DESIGN-v3 §7.3: guided first workout (games honour it at level 1)
    coachHint,
    coachDone,
    finish: (r) => finish(r),
    spec,
  };
}

// ---------------------------------------------------------------- results sequencer
// Steps run on timers; a tap on the card (outside a button) or reduced motion jumps every step
// to its end state. Buttons never wait for the sequence (constraint 4).
const SEQ = { timers: [], anims: [], pending: [], card: null, confetti: 0 };
function seqStop() {
  SEQ.timers.forEach(clearTimeout);
  SEQ.anims.forEach((a) => a.kill());
  SEQ.timers = []; SEQ.anims = []; SEQ.pending = [];
}
function seqSkip() {
  SEQ.timers.forEach(clearTimeout);
  SEQ.timers = [];
  const anims = SEQ.anims; SEQ.anims = [];
  anims.forEach((a) => { a.kill(); a.final(); });
  if (SEQ.card) SEQ.card.classList.add('skip');
  const p = SEQ.pending; SEQ.pending = [];
  for (const st of p) { try { st.fn(true); } catch (e) { console.error(e); } }
}
function seqStart(card, steps, instant) {
  seqStop();
  SEQ.card = card;
  SEQ.confetti = 0;
  card.classList.toggle('skip', !!instant);
  SEQ.pending = steps.slice().sort((a, b) => a.at - b.at);
  if (instant) return seqSkip();
  for (const st of SEQ.pending.slice()) {
    SEQ.timers.push(setTimeout(() => {
      const i = SEQ.pending.indexOf(st);
      if (i < 0) return;
      SEQ.pending.splice(i, 1);
      try { st.fn(false); } catch (e) { console.error(e); }
    }, st.at));
  }
}
const later = (ms, fn) => SEQ.timers.push(setTimeout(fn, ms));
function confettiOnce() {
  if (reducedMotion() || SEQ.confetti >= 2) return;
  SEQ.confetti++;
  env.confetti();
}
function reveal(el, instant) {
  if (!el) return;
  if (!instant) void el.offsetWidth;
  el.classList.add('in');
}
function countUp(el, from, to, ms, fmt, ticks = 0) {
  let raf = 0, t0 = 0, ticked = 0;
  const fin = () => { el.textContent = fmt(to); };
  const step = (ts) => {
    if (!t0) t0 = ts;
    const p = Math.min(1, (ts - t0) / ms);
    el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - p, 3)));
    if (ticks && ticked < ticks && p >= (ticked + 1) / (ticks + 1)) { env.sfx.count(ticked); ticked++; }
    if (p < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  SEQ.anims.push({ kill: () => cancelAnimationFrame(raf), final: fin });
}
function setBar(el, frac, ms = 0) {
  el.style.transition = ms ? `width ${ms}ms var(--ease, cubic-bezier(.2,.8,.2,1))` : 'none';
  el.style.width = (Math.max(0, Math.min(1, frac)) * 100).toFixed(2) + '%';
}
// XP bar from the pre-session fraction to now, with the level-up moment in between (H6)
function xpFill(bar, chip, from, to, instant) {
  const chipTo = () => { if (chip) chip.innerHTML = `Level <b>${to.level}</b>`; };
  if (instant) { setBar(bar, to.frac); chipTo(); return; }
  env.sfx.fill();
  if (to.level > from.level) {
    setBar(bar, 1, 450);
    later(520, () => {
      const wrapEl = bar.parentElement;
      wrapEl.classList.remove('flash'); void wrapEl.offsetWidth; wrapEl.classList.add('flash');
      chipTo();
      if (chip) { chip.classList.remove('pop'); void chip.offsetWidth; chip.classList.add('pop'); burst(chip); }
      env.sfx.levelUp();
      env.buzz('success');
      confettiOnce();
      setBar(bar, 0);
      void bar.offsetWidth;
      later(80, () => setBar(bar, to.frac, 420));
    });
    SEQ.anims.push({ kill() {}, final() { setBar(bar, to.frac); chipTo(); } });
  } else {
    void bar.offsetWidth;
    setBar(bar, to.frac, 600);
  }
}

// ---------------------------------------------------------------- intro (§3.4)
function stageDots(id, level, data) {
  const first = Math.floor((level - 1) / 10) * 10 + 1;
  const gs = data.games[id];
  let h = '<span class="st-dots" aria-hidden="true">';
  for (let n = first; n < first + 10; n++) {
    const cls = n < gs.level ? 'done' : n === level ? 'cur' : '';
    h += `<i class="${cls}${n % 10 === 0 ? ' boss' : ''}"></i>`;
  }
  return h + '</span>';
}
export function openIntro(id, level, opts = {}) {
  const g = gameById(id);
  if (!g) return;
  seqStop();
  teardown();
  const data = env.data;
  state.gameId = id;
  state.level = level || data.games[id].level;
  state.slot = opts.slot != null ? opts.slot : null;
  state.coach = !!opts.coach; // only the onboarding entry point sets this
  state.spec = buildSpec(g, state.level);
  state.phase = 'intro';
  const spec = state.spec;
  const sk = skillOf(g.skill);
  $('#intro-title').textContent = g.name;
  const ic = $('#intro-icon');
  ic.innerHTML = g.icon;
  ic.style.setProperty('--skc', `var(--sk-${g.skill})`);
  $('#intro .intro-card').style.setProperty('--skc', `var(--sk-${g.skill})`);
  ic.style.color = `var(--sk-${g.skill})`;
  const skel = $('#intro-skill');
  skel.innerHTML = `<span class="ic-wrap" style="color:var(--sk-${g.skill})">${ICONS[sk.icon] || ''}</span>${esc(sk.name)}`;
  skel.style.color = '';
  $('#intro-level').innerHTML = `Level ${state.level}${spec.tag ? ` <span class="badge ${spec.tag.toLowerCase()}">${spec.tag}</span>` : ''}`;
  const c = campInfo(data, id);
  let si = null;
  try { si = campaigns.stageInfo(id, state.level); } catch { si = null; }
  const stage = si && si.stages ? si.stage : Math.floor((state.level - 1) / 10);
  const sname = (si && si.name) || campaigns.STAGE_NAMES[stage] || '';
  const inStage = ((state.level - 1) % 10) + 1;
  const stEl = $('#intro-stage');
  stEl.hidden = state.slot != null; // hidden in a Mind Trail run: one meaning of 'stage' per screen
  stEl.innerHTML = state.level > c.total
    ? `<span>Endless · beyond Level ${c.total}</span>`
    : `<span>Stage ${stage + 1}${sname ? ` · ${esc(sname)}` : ''} · ${inStage} of 10</span>${stageDots(id, state.level, data)}`;
  const rules = typeof g.rules === 'function' ? g.rules(spec) : g.rules;
  $('#intro-rules').innerHTML = rules.map((r) => `<li>${esc(r)}</li>`).join('');
  const collapse = (data.games[id].plays || 0) >= 3;
  const how = $('#intro-howto');
  if (how) {
    how.hidden = !collapse;
    how.setAttribute('aria-expanded', 'false');
    $('#intro-rules').hidden = collapse;
  }
  const nw = $('#intro-new');
  nw.hidden = !spec.news;
  nw.innerHTML = spec.news ? `<span class="ic-wrap">${icon('sparkle')}</span><span><b>New at this level:</b> ${esc(spec.news)}</span>` : '';
  const best = data.games[id].best[state.level], stars = data.games[id].stars[state.level] || 0;
  $('#intro-best').innerHTML = best != null
    ? `<span class="ic-wrap">${ICONS.star}</span><span><span class="cell-l">Best</span> <b>${fmtN(best)}</b> <span class="stars-sm">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></span>`
    : `<span class="ic-wrap">${ICONS.star}</span><span><span class="cell-l">Best</span> <b>Not played yet</b></span>`;
  $('#intro-goal').innerHTML = g.goal ? `<span class="ic-wrap">${icon('target', 'check')}</span><span>${esc(g.goal)}</span>` : '';
  const wk = $('#intro-wk');
  wk.hidden = state.slot == null;
  if (state.slot != null) {
    const tr = P.ensureTrail(data);
    const sl = tr.slots || [];
    const dots = [0, 1, 2].map((i) => `<i class="${sl[i] && sl[i].done ? 'done' : i === state.slot ? 'cur' : ''}"></i>`).join('');
    wk.innerHTML = `<span class="wk-dots" aria-hidden="true">${dots}</span><span class="iw-t"><span>Mind Trail ·</span> <span>Stage ${fmtN(tr.stage)} · Game ${state.slot + 1} of 3</span></span>`;
  }
  const ez = $('#intro-ease');
  if (ez) {
    ez.hidden = !state.eased;
    ez.innerHTML = state.eased ? `<span class="ic-wrap">${icon('clock')}</span><span>Extra time on this try</span>` : '';
  }
  const co = $('#intro-coach');
  if (co) co.hidden = !state.coach;
  data.seen[id] = true;
  env.show('intro');
  if (reducedMotion()) $('#intro').classList.remove('enter');
  const body = $('#intro .intro-body');
  if (body) body.scrollTop = 0;
}

// ---------------------------------------------------------------- second wind (DESIGN-v3.3 §4.4)
// After two fails in a row on the same level of a game, the next try is eased.
function failsOf(data) {
  data.v3 = data.v3 || {};
  if (!data.v3.fails || typeof data.v3.fails !== 'object') data.v3.fails = {};
  return data.v3.fails;
}
export function easedFor(id, level, data = env.data) {
  const f = failsOf(data)[id];
  return !!(f && f.level === level && f.n >= 2 && gameById(id) && typeof gameById(id).ease === 'function');
}
function buildSpec(g, level) {
  const spec = g.build(level);
  state.eased = easedFor(g.id, level);
  return state.eased ? g.ease(spec) : spec;
}
function noteOutcome(data, id, level, passed) {
  const fails = failsOf(data);
  if (passed) { delete fails[id]; return; }
  const f = fails[id];
  fails[id] = f && f.level === level ? { level, n: f.n + 1 } : { level, n: 1 };
}

// ---------------------------------------------------------------- play
function teardown() {
  if (state.handle) { try { state.handle.destroy(); } catch (e) { console.error(e); } }
  state.handle = null;
  frames = []; starts = [];
  $('#p-stage').innerHTML = '';
  $('#pause').classList.add('hidden');
  $('#p-ready').classList.add('hidden');
  coachDone();
}

function mount() {
  teardown();
  const g = gameById(state.gameId);
  const spec = state.spec = buildSpec(g, state.level);
  t = 0; paused = false; finished = false;
  state.result = null; state.summary = null;
  lastScore = 0;
  $('#p-title').textContent = `${g.name} · Level ${state.level}`;
  $('#p-lives').hidden = true;
  $('#p-lives').innerHTML = '';
  $('#p-prompt').innerHTML = '';
  $('#p-progress').textContent = '';
  setCombo(0);
  hud.setScore(0);
  hud.setTimer(1, 0);
  $('#p-timer').classList.remove('warn', 'low', 'flash');
  const ps = $('#pause .pause-sub');
  if (ps) {
    const stage = Math.floor((state.level - 1) / 10) + 1;
    ps.textContent = `${g.name} · Level ${state.level}${state.level <= (campaigns.CAMPAIGNS[g.id] || 200) ? ` · Stage ${stage}` : ''}`;
  }
  env.show('play');
  const api = makeApi(spec);
  const stage = $('#p-stage');
  stage.className = `stage-${g.id}`;
  $('#play').classList.toggle('spin-on', g.id === 'spin');
  $('#play').style.setProperty('--skc', `var(--sk-${g.skill})`);
  state.handle = g.mount(stage, spec, api);
  return api;
}

// start with the 1 s "Ready" overlay (player flow)
export function start() {
  seqStop();
  mount();
  state.phase = 'ready';
  ensureLoop();
  const g = gameById(state.gameId);
  $('#p-ready-name').textContent = g.name;
  const pi = $('#p-ready .pr-icon');
  if (pi) { pi.innerHTML = g.icon; pi.style.color = `var(--sk-${g.skill})`; }
  const pl = $('#p-ready .pr-level');
  if (pl) pl.textContent = `Level ${state.level}`;
  const rd = $('#p-ready');
  rd.classList.remove('hidden', 'go');
  void rd.offsetWidth;
  rd.classList.add('go');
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

// ---------------------------------------------------------------- results (§3.6)
function finish(r) {
  if (finished) return;
  finished = true;
  state.phase = 'results';
  const data = env.data;
  const spec = state.spec;
  const result = { game: state.gameId, level: state.level, d: spec.d, boss: spec.boss, ...r };
  if (state.eased && result.passed) result.q = Math.min(result.q || 0, P.EASED_Q); // an eased try earns at most 2 stars
  noteOutcome(data, state.gameId, state.level, !!result.passed);
  state.result = result;
  state.xpBefore = data.xp || 0;
  state.xpFrom = P.playerLevel(state.xpBefore).frac;
  state.freezesBefore = (data.streak || {}).freezes || 0;
  const summary = P.record(data, result);
  summary.score = r.score || 0;
  state.summary = summary;
  state.xpPreBonus = data.xp || 0;
  // Mind Trail: the stage summary is kept for the whole run, so "Finish stage" still has it after a retry
  let wsum = null;
  if (state.slot != null) {
    wsum = P.tickStage(data, state.slot, summary);
    if (wsum) state.wsum = wsum;
  } else state.wsum = null;
  env.save();
  events.emit('session', {
    game: result.game, mode: 'level', level: result.level, passed: !!result.passed, stars: summary.stars, score: summary.score,
    firstClear: summary.firstClear, newBest: summary.newBest, levelUp: summary.levelUp, unlocked: summary.unlocked,
    inWorkout: state.slot != null, coach: !!state.coach, summary,
    ...(result.guesses != null ? { guesses: result.guesses } : {}),
  });
  // `workout` keeps its meaning: the daily goal was reached (at most once a day)
  if (wsum && wsum.daily) events.emit('workout', { streak: wsum.streak, milestone: wsum.milestone, xp: wsum.xp });
  if (wsum) events.emit('stage', { stage: wsum.stage, daily: wsum.daily });
  setTimeout(() => { teardown(); renderResults(result, summary, wsum); }, r.passed ? 450 : 650);
}

function outcome() {
  try { return meta.lastOutcome() || {}; } catch { return {}; }
}
function achName(id) {
  const a = (achievements.ACHIEVEMENTS || []).find((x) => x.id === id);
  return a ? a.name : String(id).replace(/-/g, ' ');
}
function badgesHTML(out) {
  // chips come from meta.js (WP4) so badges, quests, the all-quests bonus and the weekly goal match
  try { if (Array.isArray(out.badges) && Array.isArray(out.quests)) return meta.badgeChips(out); } catch { /* fall back */ }
  const chips = [];
  for (const q of out.quests || []) {
    const text = typeof q === 'string' ? ((quests.QUEST_POOL || []).find((x) => x.id === q) || {}).text : q.text;
    const xp = (q && q.xp) || 25;
    chips.push(`<span class="r-chip quest" title="${esc(text || '')}"><span class="ic-wrap">${icon('target', 'check')}</span>Quest done · +${xp} XP</span>`);
  }
  for (const b of out.badges || []) {
    const id = typeof b === 'string' ? b : b.id;
    const name = (b && b.name) || achName(id);
    chips.push(`<span class="r-chip badge" data-ach="${esc(id)}"><span class="ic-wrap">${icon('trophy')}</span>${esc(name)}</span>`);
  }
  return chips.join('');
}
function stageHTML(id, level, stageIdx, campaignDone, data) {
  const total = campaigns.CAMPAIGNS[id] || 200;
  if (campaignDone) {
    return `<div class="rs-crown">${icon('crown')}</div><div class="h2">Campaign complete: ${total} levels</div><div class="small">Endless mode is open. Levels keep getting faster.</div>`;
  }
  let name = campaigns.STAGE_NAMES[stageIdx] || '';
  try { const si = campaigns.stageInfo(id, level); if (si && si.name) name = si.name; } catch { /* stub */ }
  const gs = data.games[id];
  const first = stageIdx * 10 + 1;
  let earned = 0, nodes = '';
  for (let n = first; n < first + 10; n++) {
    const s = gs.stars[n] || 0;
    earned += s;
    nodes += `<i class="s${s}${n % 10 === 0 ? ' boss' : ''}"></i>`;
  }
  try { const ss = campaigns.stageStars(data, id, stageIdx); if (ss && ss.earned) earned = ss.earned; } catch { /* stub */ }
  const gname = (gameById(id) || {}).name || '';
  return `<div class="h2">${esc(gname)}${name ? ` · ${esc(name)}` : ''} complete</div><div class="small">★ ${earned} / 30</div><div class="rs-nodes" aria-hidden="true">${nodes}</div>`;
}

function unlockHTML(list) {
  return list.map((u) => {
    const g = u.kind === 'game' ? gameById(u.id) : null;
    const sw = THEME_SWATCH[u.id] || ['#333', '#777'];
    const art = g ? `<span class="ut-ic" style="color:var(--sk-${g.skill})">${g.icon}</span>`
      : `<span class="ut-ic ut-swatch" style="background:linear-gradient(135deg, ${sw[1]}, ${sw[0]})"></span>`;
    const btn = g ? `<button class="btn tonal ut-btn" data-try="${u.id}">Try it</button>` : `<button class="btn tonal ut-btn" data-theme="${u.id}">Use theme</button>`;
    return `<div class="unlock-tile">${art}<div class="grow"><div class="micro">New</div><div class="ut-name">Unlocked: <b>${esc(u.label)}</b></div></div>${btn}</div>`;
  }).join('');
}


let coachTipShown = false;
function renderResults(r, s, wsum) {
  seqStop();
  const g = gameById(r.game);
  const data = env.data;
  const boss = state.spec.boss;
  const rm = reducedMotion();
  const card = $('#results .results-card');
  card.classList.toggle('failed', !r.passed);
  card.classList.toggle('passed', !!r.passed);
  card.classList.remove('skip');
  card.querySelectorAll('.rv').forEach((e) => e.classList.remove('in'));
  const nearMiss = !r.passed && (r.progress || 0) >= 0.75 && !!r.near;
  const title = r.passed ? (boss ? 'Boss cleared!' : `Level ${r.level} complete`)
    : nearMiss ? 'So close' : (r.title || (g.id === 'spin' ? 'Time’s up' : 'Out of lives'));
  $('#r-title').textContent = title;

  // stars (pass) or progress ring (fail)
  const starsEl = $('#r-stars');
  starsEl.hidden = !r.passed;
  starsEl.innerHTML = r.passed ? [1, 2, 3].map((i) => `<span class="${i <= s.stars ? 'st' : 'off'}">${ICONS.star}</span>`).join('') : '';
  starsEl.setAttribute('aria-label', `${s.stars} of 3 stars`);
  const prEl = $('#r-progress');
  const pr = Math.max(0, Math.min(1, r.progress || 0));
  prEl.hidden = !!r.passed;
  if (!r.passed) {
    const C = 2 * Math.PI * 52;
    prEl.innerHTML = `<div class="rp-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${C.toFixed(1)}"/></svg><div class="rp-in"><b class="rp-pct">0%</b><span>of the way</span></div></div><div class="small rp-score">Score ${fmtN(r.score || 0)}</div>`;
  }
  const scoreEl = $('#r-score');
  scoreEl.hidden = !r.passed;
  scoreEl.textContent = rm ? fmtN(r.score || 0) : '0';
  $('#r-best').hidden = !s.newBest;
  $('#r-stats').innerHTML = (r.stats || []).map(([k, v], i) => `<div class="well" style="--i:${i}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  const tipC = $('#r-coach-tip');
  if (tipC) {
    tipC.hidden = !(state.coach && r.passed && !coachTipShown);
    if (!tipC.hidden) coachTipShown = true;
  }

  // XP: from the fraction before this session to now (includes workout bonus and quest XP)
  const from = P.playerLevel(state.xpBefore);
  const to = P.playerLevel(data.xp);
  const lvUp = to.level > from.level ? to.level : 0;
  $('#r-xp-label').textContent = lvUp ? `+${s.xp} XP · Level up! ${lvUp}` : `+${s.xp} XP · Level ${to.level}`;
  const chip = $('#r-level');
  chip.hidden = false;
  chip.classList.remove('pop');
  chip.innerHTML = `Level <b>${rm ? to.level : from.level}</b>`;
  const bar = $('#r-xp-bar');
  bar.parentElement.classList.remove('flash');
  setBar(bar, state.xpFrom);
  const fu = $('#r-focus');
  const fDelta = s.focusAfter - s.focusBefore;
  fu.hidden = fDelta <= 0;
  fu.innerHTML = `Focus Score <b>${s.focusAfter}</b> <span class="up">▲ <span class="fd">${rm ? fDelta : 0}</span></span>`;
  const un = P.unlocksBetween(from.level, to.level);
  const unEl = $('#r-unlock');
  const ng = P.nextGameUnlock(data);
  if (un.length) unEl.innerHTML = unlockHTML(un);
  else if (ng) {
    const done = P.stagesDone(data);
    const f = Math.max(0, Math.min(1, done / Math.max(1, ng.stage)));
    unEl.innerHTML = `<div class="r-next-line"><span class="ic-wrap" style="color:var(--sk-${P.gameMeta(ng.id).skill})">${gameById(ng.id).icon}</span><span class="grow">${esc(`Stage ${Math.min(ng.stage, done + 1)} of ${ng.stage} to ${ng.name}`)}</span></div><div class="hn-bar"><i style="width:${(f * 100).toFixed(0)}%"></i></div>`;
  } else {
    const nu = P.nextUnlock(to.level);
    const a = P.xpForLevel(to.level), b = P.xpForLevel(nu.plv);
    const f = b > a ? Math.max(0, Math.min(1, (data.xp - a) / (b - a))) : 0;
    unEl.innerHTML = `<div class="r-next-line"><span class="ic-wrap">${ICONS.lock}</span><span class="grow">${esc(nu.text)}</span></div><div class="hn-bar"><i style="width:${(f * 100).toFixed(0)}%"></i></div>`;
  }
  unEl.classList.toggle('has-unlock', !!un.length);
  const out = outcome();
  const bEl = $('#r-badges');
  const bh = badgesHTML(out);
  bEl.innerHTML = bh;
  bEl.hidden = !bh;
  // stage / campaign moment: the first clear of a boss, or of the campaign's last level
  const total = campaigns.CAMPAIGNS[r.game] || 200;
  const campaignDone = !!r.passed && (out.campaign === r.game || (!!s.firstClear && r.level === total));
  const stageIdx = out.stage && out.stage.stage != null ? out.stage.stage : (r.passed && boss && s.firstClear && r.level <= total ? Math.floor((r.level - 1) / 10) : -1);
  const sEl = $('#r-stage');
  sEl.hidden = !(campaignDone || stageIdx >= 0);
  sEl.classList.toggle('campaign', campaignDone);
  if (!sEl.hidden) sEl.innerHTML = stageHTML(r.game, r.level, stageIdx, campaignDone, data);
  const tip = $('#r-tip');
  if (!r.passed) {
    tip.hidden = false;
    tip.textContent = nearMiss ? `${r.near.charAt(0).toUpperCase()}${r.near.slice(1)}. One more go?`
      : pr >= 0.9 ? 'So close. One more go?' : `You got ${Math.round(pr * 100)}% of the way through. One more go?`;
    tip.classList.toggle('r-near', nearMiss);
  } else {
    tip.hidden = !(r.tip && s.stars < 3);
    tip.textContent = r.tip || '';
  }
  const live = $('#r-live');
  if (live) live.textContent = r.passed ? `Level ${r.level} complete, ${s.stars} star${s.stars === 1 ? '' : 's'}, score ${fmtN(r.score || 0)}` : `${title}. ${Math.round(pr * 100)}% of the way through.`;

  // actions (texts exactly as v2)
  // #r-share / #wd-share are wired by settings2.js (WP5) on results-shown / wdone-shown
  const next = $('#r-next'), retry = $('#r-retry'), home = $('#r-home');
  retry.hidden = false; home.hidden = false;
  const tr = P.ensureTrail(data);
  const inRun = state.slot != null && !!tr.slots;
  const again = () => { seqStop(); state.level = r.level; start(); }; // keeps state.slot: the run goes on
  if (inRun) {
    // DESIGN-v3.2 §3.6: pass → on to the next game; fail → "Try again" first, moving on second
    const nextSlot = tr.slots.findIndex((x) => !x.done);
    const onward = nextSlot >= 0
      ? { text: `Next: ${gameById(tr.slots[nextSlot].game).name}`, go: () => { seqStop(); startSlot(nextSlot); } }
      : { text: 'Finish stage', go: () => { seqStop(); showWorkoutDone(state.wsum); } };
    if (nextSlot < 0) home.hidden = true;
    if (r.passed) {
      next.textContent = onward.text; next.onclick = onward.go;
      retry.textContent = 'Play again'; retry.onclick = again;
    } else {
      next.textContent = 'Try again'; next.onclick = again;
      retry.textContent = onward.text; retry.onclick = onward.go;
    }
  } else if (r.passed) {
    next.textContent = 'Next level';
    next.onclick = () => { seqStop(); openIntro(r.game, r.level + 1); };
    retry.textContent = 'Play again';
    retry.onclick = () => { seqStop(); state.slot = null; state.coach = false; state.level = r.level; start(); };
  } else {
    next.textContent = 'Try again';
    next.onclick = () => { seqStop(); state.slot = null; state.coach = false; start(); };
    retry.hidden = true;
  }
  home.onclick = () => { seqStop(); state.phase = 'idle'; env.show('home'); };
  unEl.onclick = (e) => {
    const tr = e.target.closest('[data-try]');
    if (tr) { seqStop(); state.slot = null; state.coach = false; return openIntro(tr.dataset.try, data.games[tr.dataset.try].level); }
    const th = e.target.closest('[data-theme]');
    if (th) {
      data.settings.theme = th.dataset.theme;
      env.save();
      if (env.applySettings) env.applySettings();
      else document.body.className = `theme-${data.settings.theme}${data.settings.reduceMotion ? ' reduce-motion' : ''}`;
      th.textContent = 'In use';
      th.disabled = true;
    }
  };
  env.show('results');
  if (rm) $('#results').classList.remove('enter');
  const body = card.querySelector('.rc-body');
  if (body) body.scrollTop = 0;

  // the sequence (§3.6)
  const $rv = (sel) => card.querySelector(sel);
  const steps = [{ at: 0, fn: (i) => reveal($rv('#r-title'), i) }];
  if (r.passed) {
    env.sfx.win();
    env.buzz('success');
    [...starsEl.children].forEach((sp, k) => {
      steps.push({ at: 150 + 250 * k, fn: (i) => {
        if (i) { sp.classList.add('shown'); return; }
        const off = sp.classList.contains('off');
        sp.classList.add(off ? 'in' : 'pop');
        if (!off) { env.sfx.star(k + 1); env.buzz('medium'); later(120, () => burst(sp)); }
      } });
    });
    if (s.stars === 3 || boss) steps.push({ at: 800, fn: (i) => { if (!i) confettiOnce(); } });
    steps.push({ at: 900, fn: (i) => {
      reveal(tipC, i); reveal(scoreEl, i);
      if (!i) countUp(scoreEl, 0, r.score || 0, 500, fmtN, 8); else scoreEl.textContent = fmtN(r.score || 0);
    } });
    steps.push({ at: 1400, fn: (i) => {
      reveal($rv('#r-best'), i); reveal($rv('#r-stats'), i); reveal(tip, i);
      if (!i && s.newBest) { later(150, () => burst($('#r-best'))); confettiOnce(); }
    } });
  } else {
    env.sfx.fail();
    steps.push({ at: 150, fn: (i) => {
      reveal(prEl, i);
      const fg = prEl.querySelector('.ring-fg'), pct = prEl.querySelector('.rp-pct');
      if (!fg) return;
      const C = 2 * Math.PI * 52;
      fg.style.transition = i ? 'none' : 'stroke-dashoffset 600ms var(--ease, ease-out)';
      void fg.getBoundingClientRect();
      fg.style.strokeDashoffset = (C * (1 - pr)).toFixed(1);
      if (i) pct.textContent = `${Math.round(pr * 100)}%`;
      else countUp(pct, 0, pr * 100, 600, (v) => `${Math.round(v)}%`);
    } });
    steps.push({ at: 600, fn: (i) => { reveal($rv('#r-stats'), i); reveal(tip, i); } });
  }
  const xpAt = r.passed ? 1600 : 900;
  steps.push({ at: xpAt, fn: (i) => { reveal($rv('#r-xp'), i); xpFill(bar, chip, from, to, i); } });
  steps.push({ at: xpAt + 600, fn: (i) => {
    reveal(fu, i);
    if (fDelta > 0 && !i) countUp(fu.querySelector('.fd'), 0, fDelta, 400, fmtN);
    else fu.querySelector('.fd').textContent = fDelta;
  } });
  steps.push({ at: xpAt + 800, fn: (i) => {
    reveal(unEl, i);
    if (!i && un.length) { burst(unEl.querySelector('.ut-ic')); env.sfx.badge(); confettiOnce(); }
  } });
  steps.push({ at: xpAt + 1000, fn: (i) => {
    reveal(bEl, i);
    if (!i && bh) {
      [...bEl.children].forEach((c2, k) => later(k * 120, () => { c2.classList.add('pop'); burst(c2, 10); }));
      if ((out.badges || []).length) env.sfx.badge(); else env.sfx.quest();
      env.buzz('success');
    }
  } });
  steps.push({ at: xpAt + 1200, fn: (i) => {
    reveal(sEl, i);
    if (!i && !sEl.hidden) {
      if (campaignDone) { env.sfx.campaign(); confettiOnce(); } else env.sfx.stage();
      env.buzz('success');
      burst(sEl.querySelector('.rs-crown, .rs-nodes'));
    }
  } });
  seqStart(card, steps, rm);
  events.emit('results-shown', { passed: !!r.passed, stars: s.stars, inWorkout: inRun, lastSlot: inRun && P.stageComplete(tr) });
}

// ---------------------------------------------------------------- Mind Trail (DESIGN-v3.2 §3.6)
// Home #btn-workout: a finished stage moves on to the next one; otherwise the first open game of the
// current stage. It never stops at the stage-complete screen and never does nothing.
export function startWorkout() {
  const data = env.data;
  const tr = P.ensureTrail(data);
  if (P.stageComplete(tr)) P.advanceStage(data);
  else P.planStage(data);
  env.save();
  state.coach = false; // coach mode only comes from onboarding (openIntro with opts.coach)
  state.wsum = null;
  const i = tr.slots.findIndex((s) => !s.done);
  startSlot(Math.max(0, i));
}
// #wd-continue: straight into stage N+1
export function nextStage() {
  const data = env.data;
  P.advanceStage(data);
  env.save();
  state.coach = false;
  state.wsum = null;
  const tr = P.ensureTrail(data);
  startSlot(Math.max(0, tr.slots.findIndex((s) => !s.done)));
}
function startSlot(i) {
  const tr = P.ensureTrail(env.data);
  const slot = tr.slots[i];
  slot.level = env.data.games[slot.game].level;
  openIntro(slot.game, slot.level, { slot: i, coach: state.coach });
}

// Stage complete (#wdone). wsum: tickStage's summary { stage, daily, streak, milestone, xp, ... } or null.
export function showWorkoutDone(wsum) {
  seqStop();
  const data = env.data;
  const tr = P.ensureTrail(data);
  const daily = !!(wsum && wsum.daily);
  const count = P.shownStreak(data);
  const rm = reducedMotion();
  const card = $('#wdone .results-card');
  card.classList.remove('skip');
  card.classList.toggle('daily', daily);
  card.querySelectorAll('.rv').forEach((e) => e.classList.remove('in'));
  const el = $('#wd-streak');
  const old = Math.max(0, count - (daily ? 1 : 0));
  el.classList.remove('bump');
  el.textContent = String(rm ? count : old);
  $('#wdone .wd-badge').setAttribute('aria-label', daily ? `${count}-day streak` : 'Stage complete');
  $('#wd-title').textContent = `Stage ${fmtN((wsum && wsum.stage) || tr.stage)} complete`;
  const week = $('#wd-week');
  week.hidden = !daily;
  week.innerHTML = daily ? weekStripHTML(data, { popToday: !rm }) : '';
  $('#wd-slots').innerHTML = (tr.slots || []).map((s, i) => {
    const g = gameById(s.game);
    return `<div class="wd-slot well" style="--i:${i}"><span class="ic-wrap" style="color:var(--sk-${g.skill})">${g.icon}</span><span class="grow">${esc(g.name)}</span><span class="stars-sm" aria-label="${s.stars} stars">${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}</span></div>`;
  }).join('');
  // 3.3: stars for the stage, the game this stage unlocked, and where the next stage starts
  const got = (tr.slots || []).reduce((a, s) => a + (s.stars || 0), 0);
  $('#wd-stars').innerHTML = `<span class="stars-sm" aria-hidden="true">★</span> ${got} of ${3 * (tr.slots || []).length} stars`;
  const won = (wsum && wsum.games) || [];
  const rw = $('#wd-reward');
  rw.hidden = !won.length;
  rw.innerHTML = won.map((u) => {
    const g = gameById(u.id);
    return `<div class="unlock-tile wd-reward-tile"><span class="ut-ic" style="color:var(--sk-${g.skill})">${g.icon}</span><div class="grow"><div class="micro">New game</div><div class="ut-name"><b>${esc(g.name)}</b> unlocked</div></div></div>`;
  }).join('');
  const contBtn = $('#wd-continue');
  // the next stage opens with the earliest unlocked game never played (progress.planStage)
  const inStage = (tr.slots || []).map((x) => x.game);
  const nextNew = P.GAME_META.find((m) => P.isUnlocked(m.id, data) && !(data.games[m.id] || {}).plays && !inStage.includes(m.id));
  if (contBtn) contBtn.textContent = nextNew ? `Next stage: ${nextNew.name}` : 'Next stage';
  const firstDay = daily && count === 1 && Object.values((data.streak || {}).days || {}).filter((v) => v === 1).length === 1;
  const tm = $('#wd-tomorrow');
  if (tm) tm.hidden = !firstDay;
  const pre = wsum ? P.playerLevel(state.xpPreBonus || Math.max(0, data.xp - wsum.xp)) : P.playerLevel(data.xp);
  const now = P.playerLevel(data.xp);
  const lvUp = now.level > pre.level ? now.level : 0;
  $('#wd-xp').textContent = wsum ? `+${wsum.xp} XP ${daily ? 'daily' : 'stage'} bonus${lvUp ? ` · Level up! ${lvUp}` : ''}` : `Level ${now.level}`;
  const xbar = $('#wd-xp-bar');
  if (xbar) setBar(xbar, pre.frac);
  const wchip = $('#wd-level');
  if (wchip) { wchip.classList.remove('pop'); wchip.innerHTML = `Level <b>${pre.level}</b>`; }
  const dl = $('#wd-daily');
  dl.hidden = !daily;
  dl.textContent = daily ? `Daily goal done · ${count}-day streak` : '';
  const ms = $('#wd-milestone');
  ms.hidden = !(daily && wsum.milestone);
  if (daily && wsum.milestone) ms.innerHTML = `<span class="ic-wrap">${ICONS.flame}</span>${wsum.milestone}-day streak! <b>+${10 * wsum.milestone} XP</b>`;
  const rain = $('#wd-rain');
  if (rain) rain.hidden = !(daily && ((data.streak || {}).freezes || 0) > state.freezesBefore);
  const goal = $('#wd-goal');
  const wg = weekGoal(data);
  goal.hidden = !daily;
  goal.innerHTML = `<span class="ic-wrap">${icon('calendar', 'check')}</span>${Math.min(wg.done, wg.target)} of ${wg.target} days this week${wg.done >= wg.target ? ' · goal reached' : ''}`;
  if (!daily) { const rmd = $('#wd-remind'); if (rmd) { rmd.hidden = true; rmd.innerHTML = ''; } }
  state.slot = null;
  state.coach = false;
  state.phase = 'idle';
  env.show('wdone');
  if (rm) $('#wdone').classList.remove('enter');
  const body = card.querySelector('.rc-body');
  if (body) body.scrollTop = 0;
  env.sfx.win();
  env.buzz('success');
  const $rv = (sel) => card.querySelector(sel);
  const steps = [
    { at: 0, fn: (i) => { reveal($rv('.wd-badge'), i); reveal($rv('.wd-title'), i); } },
    { at: 300, fn: (i) => {
      el.textContent = String(count);
      if (!i && count !== old) { el.classList.add('bump'); env.sfx.star(3); burst(el); }
    } },
    { at: 450, fn: (i) => { reveal($rv('#wd-slots'), i); reveal($rv('#wd-stars'), i); if (!i && daily) confettiOnce(); } },
    { at: 600, fn: (i) => {
      reveal($rv('#wd-reward'), i);
      if (!i && won.length) { burst(rw.querySelector('.ut-ic')); env.sfx.badge(); confettiOnce(); }
    } },
    { at: 750, fn: (i) => { reveal($rv('.wd-xp-wrap'), i); if (xbar) xpFill(xbar, wchip, pre, now, i || !wsum); } },
    { at: 1100, fn: (i) => { for (const s of ['#wd-daily', '#wd-week', '#wd-milestone', '#wd-rain', '#wd-goal', '#wd-tomorrow']) reveal($rv(s), i); if (!i && daily && wsum.milestone) burst(ms); } },
  ];
  seqStart(card, steps, rm);
  const first = daily && Object.values(data.streak.days || {}).filter((v) => v === 1).length === 1;
  events.emit('wdone-shown', { first, daily, stage: (wsum && wsum.stage) || tr.stage });
}

// ---------------------------------------------------------------- navigation
export function back() {
  const cur = env.current();
  if (cur === 'play') {
    if (state.phase === 'paused') resume();
    else if (state.phase === 'play' || state.phase === 'ready') { if (state.phase === 'ready') go(); pause(); }
    return true;
  }
  if (cur === 'gmap' && journey.mapOrigin && journey.mapOrigin() === 'journey') { env.show('journey'); return true; }
  if (cur === 'gmap') { if (state.from === 'intro') openIntro(state.gameId, state.level, { slot: state.slot, coach: state.coach }); else env.show('home'); return true; }
  if (cur === 'intro' || cur === 'results' || cur === 'wdone') { seqStop(); state.phase = 'idle'; state.slot = null; state.coach = false; env.show('home'); return true; }
  return false;
}

// ---------------------------------------------------------------- one-time DOM structure
// index.html (WP1) holds the elements; these wrappers give intro, HUD, results and workout
// complete their v3 layout (sticky action row, two columns in landscape) without changing ids.
function wrap(cls, nodes) {
  const w = document.createElement('div');
  w.className = cls;
  const first = nodes.find(Boolean);
  first.parentNode.insertBefore(w, first);
  for (const n of nodes) if (n) w.appendChild(n);
  return w;
}
function mk(tag, cls, html = '', attrs = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.innerHTML = html;
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}
function structure() {
  // intro: head (badge, level, stage) · body (new, rules, best/goal) · sticky actions
  const ic = $('.intro-card');
  if (ic && !ic.querySelector('.intro-body')) {
    const head = wrap('intro-head', ['#intro-wk', '#intro-icon', '#intro-skill', '#intro-level', '#intro-stage'].map($));
    const how = mk('button', 'intro-howto', `<span class="ic-wrap">${icon('info', 'map')}</span><span class="grow">How to play</span><span class="ic-wrap chev${ICONS.chevronD ? '' : ' fb'}">${icon('chevronD', 'back')}</span>`, { id: 'intro-howto', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'intro-rules' });
    how.hidden = true;
    $('#intro-rules').before(how);
    $('#intro-best').classList.add('well');
    $('#intro-goal').classList.add('well');
    const cells = wrap('intro-cells', [$('#intro-best'), $('#intro-goal')]);
    const body = wrap('intro-body', [$('#intro-new'), $('#intro-ease'), how, $('#intro-rules'), cells]);
    head.after(body);
    const coach = mk('div', 'intro-coach', `<span class="ic-wrap">${icon('sparkle')}</span>No rush. The first round waits for you.`, { id: 'intro-coach' });
    coach.hidden = true;
    $('#intro-start').before(coach);
    wrap('intro-actions', [coach, $('#intro-start')]);
    how.onclick = () => {
      const open = how.getAttribute('aria-expanded') !== 'true';
      how.setAttribute('aria-expanded', String(open));
      $('#intro-rules').hidden = !open;
    };
  }
  // HUD: [pause | prompt (+title) | combo, score] / [lives | timer | progress]
  const rows = document.querySelectorAll('#play .hud-row');
  if (rows.length === 2 && !$('#play .hud-mid')) {
    const [top, small] = rows;
    top.classList.add('hud-top');
    const tb = top.querySelector('.title-block');
    const mid = mk('div', 'hud-mid');
    top.insertBefore(mid, tb);
    mid.appendChild($('#p-prompt'));
    mid.appendChild(tb);
    const sc = mk('div', 'hud-score');
    top.appendChild(sc);
    sc.appendChild($('#p-combo'));
    sc.appendChild($('#p-score'));
    sc.appendChild(mk('span', 'p-gain', '', { id: 'p-gain', 'aria-hidden': 'true' }));
    small.insertBefore($('#p-timer'), $('#p-progress'));
    $('#p-timer').appendChild(mk('span', 'p-timer-secs', '', { id: 'p-timer-secs', 'aria-hidden': 'true' }));
  }
  // Ready overlay and pause sheet
  const rn = $('#p-ready-name');
  if (rn && !$('#p-ready .pr-icon')) {
    rn.before(mk('div', 'pr-icon'));
    rn.after(mk('div', 'pr-level'));
    rn.parentNode.appendChild(mk('div', 'pr-dots', '<i></i><i></i><i></i>', { 'aria-hidden': 'true' }));
  }
  const pc = $('#pause .pause-card');
  if (pc && !pc.querySelector('.pause-sub')) pc.querySelector('.h1').after(mk('div', 'small pause-sub'));
  // results: scrolling body + sticky action row
  const rc = $('#results .results-card');
  if (rc && !rc.querySelector('.rc-body')) {
    const xp = $('#r-xp');
    xp.prepend(wrap('r-xp-head', [$('#r-xp-label'), $('#r-level')]));
    const tip = mk('div', 'r-coach-tip', 'Stars reward clean, quick runs. One star is enough to move on.', { id: 'r-coach-tip' });
    tip.hidden = true;
    $('#r-stars').after(tip);
    const body = wrap('rc-body', [...rc.children].filter((c) => !c.classList.contains('actions')));
    body.appendChild(mk('div', 'sr-only', '', { id: 'r-live', 'aria-live': 'polite' }));
    for (const id of ['#r-title', '#r-progress', '#r-score', '#r-best', '#r-stats', '#r-xp', '#r-focus', '#r-unlock', '#r-badges', '#r-stage', '#r-tip', '#r-coach-tip']) $(id).classList.add('rv');
    const sb = $('#r-share');
    if (!sb.firstChild) sb.innerHTML = icon('share', 'turn');
    rc.addEventListener('click', (e) => { if (!e.target.closest('button')) seqSkip(); });
  }
  // stage complete
  const wc = $('#wdone .results-card');
  if (wc && !wc.querySelector('.rc-body')) {
    const flame = wc.querySelector('.wd-flame');
    flame.classList.add('wd-badge', 'rv');
    flame.setAttribute('role', 'img');
    flame.appendChild(mk('div', 'wd-label', 'day streak'));
    wc.querySelector('h2').classList.add('wd-title', 'rv');
    const xpw = $('#wd-xp').parentNode;
    xpw.classList.add('wd-xp-wrap', 'rv');
    const head = wrap('r-xp-head', [$('#wd-xp')]);
    head.appendChild(mk('div', 'r-level', '', { id: 'wd-level' }));
    xpw.appendChild(mk('div', 'bar', '<i id="wd-xp-bar"></i>'));
    const rain = mk('div', 'small wd-rain', `<span class="ic-wrap">${ICONS.snow}</span>Rain check earned. It covers one missed day.`, { id: 'wd-rain' });
    rain.hidden = true;
    $('#wd-milestone').after(rain);
    for (const id of ['#wd-week', '#wd-slots', '#wd-stars', '#wd-reward', '#wd-milestone', '#wd-rain', '#wd-goal', '#wd-daily', '#wd-tomorrow']) $(id).classList.add('rv');
    wrap('rc-body', [...wc.children].filter((c) => !c.classList.contains('actions')));
    const sb = $('#wd-share');
    if (!sb.firstChild) sb.innerHTML = icon('share', 'turn');
    wc.addEventListener('click', (e) => { if (!e.target.closest('button')) seqSkip(); });
  }
}

export function init(e) {
  env = e;
  structure();
  $('#intro-start').onclick = () => start();
  $('#intro-back').onclick = () => back();
  $('#intro-levels').onclick = () => { state.from = 'intro'; env.showGmap(state.gameId); };
  $('#p-pause').onclick = () => pause();
  $('#pause-resume').onclick = () => resume();
  $('#pause-restart').onclick = () => { $('#pause').classList.add('hidden'); start(); };
  $('#pause-quit').onclick = () => { teardown(); state.phase = 'idle'; state.slot = null; state.coach = false; env.show('home'); };
  $('#wd-home').onclick = () => { seqStop(); env.show('home'); };
  $('#wd-continue').onclick = () => { seqStop(); nextStage(); };
  $('#gmap-back').onclick = () => back();
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.phase === 'play') pause(); });
}

export { GAMES };
