// Game shell: intro → play (HUD, clock, pause) → results → stage complete. DESIGN-v3 §3.4–3.7;
// stage flow DESIGN-v3.2 §3.6; 4.0 (DESIGN-v4): adaptive pace (§5), how-to sheet and auto-help (§4),
// practice rounds and the warm-up (§4.4, §4.5), instant next and the results buttons (§3.5), word of the day (§6.1).
import { GAMES, gameById, isLoaded, withGame } from './games/index.js';
import * as P from './progress.js';
import { ICONS } from './icons.js';
import * as events from './events.js';
import * as meta from './meta.js';
import * as howto from './howto.js';
import * as daily from './daily.js';
import { resultTitle, resultLine, bannerFor, progressWords, phaseHint, countWord } from './flowcopy.js';
import { campInfo } from './hub.js';
import { openSheet as trophySheet } from './trophies.js';
import { centreArt } from './games/art.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const icon = (name, fb = 'star') => ICONS[name] || ICONS[fb] || '';
const skillOf = (k) => P.SKILLS.find((s) => s.key === k) || { name: k, icon: 'eye' };

let env = null; // { data, save, show, toast, sfx, buzz, current(), showGmap, applySettings? }
export const state = {
  phase: 'idle', gameId: null, level: 0, spec: null, result: null, summary: null, handle: null, slot: null, wsum: null, from: null,
  coach: false,
  mode: 'level',  // 'level' | 'daily' (one of Today's 5 puzzles) | 'practice' (a practice round or the warm-up)
  dslot: null,    // the daily slot ('word', 'grid', 'path', 'forge', 'mix') while mode is 'daily'
  dday: null,     // its day key
  practice: null, // { id, warm } while a practice round runs
  chip: null,     // pace chip for this play: 'slower' | 'up' | null (DESIGN-v4 §5.5)
  news: [],       // feature keys announced for this play (§5.4)
  xpBefore: 0,    // data.xp before the last session
};

// reduced motion: the setting, the body class or the OS preference (DESIGN-v3 §1.5)
export function reducedMotion() {
  try {
    return !!(env && env.data.settings.reduceMotion) || document.body.classList.contains('reduce-motion')
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch { return false; }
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
let streakRun = 0;
const CROSS_SVG = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function markOn(el, good) {
  const r = el.getBoundingClientRect && el.getBoundingClientRect();
  const host = document.getElementById('play');
  if (!r || !r.width || !host) return;
  const m = document.createElement('span');
  // an answer keeps its content in view: the mark sits on its top right corner
  const ans = !!el.matches && el.matches('.ans'); // over the tick or cross these draw in the same corner
  const corner = !!el.matches && el.matches('.ans, .tw-opt, .pc-opt, .glyph[data-v]');
  m.className = `fb-mark ${good ? 'mark-tick' : 'mark-cross'}${corner ? ' fb-corner' : ''}`;
  m.setAttribute('aria-hidden', 'true');
  m.innerHTML = good ? ICONS.check : CROSS_SVG;
  m.style.left = `${(corner ? r.right - (ans ? 18 : 8) : r.left + r.width / 2).toFixed(1)}px`;
  m.style.top = `${(corner ? r.top + (ans ? 16 : 8) : r.top + r.height / 2).toFixed(1)}px`;
  host.appendChild(m);
  setTimeout(() => m.remove(), 600);
}
// One polite live region (§2.10). Words said in the same moment are joined, not overwritten.
let srAt = 0, said10 = false, secsMax = 0;
let livesTop = null, livesLeft = null; // the hearts a level started with and has left (mistakes = the difference)
// Hints and Show again (DESIGN-v5 §5.5): one bar button under the board, registered by the game
let promptHtml = null, promptSub = null;
let hintCfg = null, hintsUsed = 0, hintCapped = false, hintFree = false;
export function say(text) {
  const el = document.getElementById('sr-live');
  if (!el || !text) return;
  const now = Date.now();
  el.textContent = now - srAt < 80 && el.textContent ? `${el.textContent} ${text}` : text;
  srAt = now;
}
// "2:29", "42 s", and close to zero "9 s left"
export function clockWords(secs, low = false) {
  const n = Math.ceil(secs);
  if (low) return `${n} s left`;
  return n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${n} s`;
}
const hud = {
  setTimer(frac, secs) {
    const f = Math.max(0, Math.min(1, frac));
    const fill = $('#p-timer-fill');
    fill.style.width = (f * 100).toFixed(2) + '%';
    const bar = $('#p-timer');
    bar.classList.toggle('low', f < 0.15);
    bar.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    bar.setAttribute('aria-valuetext', `${(+secs).toFixed(1)} seconds left`);
    // the seconds always show as words beside the bar, in large digits (the bar is never the only cue)
    const sx = $('#p-timer-secs');
    // a whole-level clock (20 s or more) is said once at 10 s; short per-answer clocks are not
    secsMax = Math.max(secsMax, +secs || 0);
    if (secsMax >= 20 && secs > 0 && secs <= 10 && !said10) { said10 = true; say('10 seconds left.'); }
    // close to zero (5.1): the last 10 s of a long clock, the last third of a short one. Colour, a
    // shape (a warning sign) and words ("9 s left") change together.
    const low = secs > 0 && f < 1 && (secsMax >= 20 ? secs <= 10 : f < 0.34);
    const row = bar.closest('.p-clock');
    if (row && row.classList.contains('low') !== low) {
      row.classList.toggle('low', low);
      const ic = row.querySelector('.p-clock-ic');
      if (ic) ic.innerHTML = icon(low ? 'alert' : 'clock');
    }
    if (sx) sx.textContent = secs > 0 ? clockWords(secs, low) : '';
  },
  setLives(n) {
    const el = $('#p-lives');
    el.hidden = false;
    const prev = el.querySelectorAll('.life').length ? el.querySelectorAll('.life:not(.lost)').length : Math.max(3, n);
    if (livesTop == null) livesTop = Math.max(3, n);
    livesTop = Math.max(livesTop, n);
    livesLeft = n;
    el.innerHTML = Array.from({ length: livesTop }, (_, i) => `<span class="life${i < n ? '' : ' lost'}${i === n && n < prev ? ' just' : ''}">${ICONS.heart}</span>`).join('') + `<span class="life-n">${n} ${n === 1 ? 'life' : 'lives'}</span>`;
    el.setAttribute('aria-label', `${n} ${n === 1 ? 'life' : 'lives'}`);
    if (n < prev) say(`${n} ${n === 1 ? 'life' : 'lives'} left.`);
  },
  // unit: 'squares' etc. (One Path counts squares; those changes are not read out)
  setProgress(a, b, unit = '') {
    const el = $('#p-progress');
    const word = countWord(state.gameId);
    const t = `${word} ${a} of ${b}${unit ? ' ' + unit : ''}`;
    if (el.textContent === t) return;
    if (!unit) say(`${word} ${a} of ${b}.`);
    // the word and the unit are their own spans: on a narrow row they are read out but not drawn
    el.innerHTML = `<span class="p-word">${word} </span>${a} of ${b}${unit ? `<span class="p-unit"> ${esc(unit)}</span>` : ''}`;
  },
  // the phase title ("Watch") and, for some, a one-line instruction under it (DESIGN-v6 §6.6)
  setPrompt(html, sub = null) {
    if (html === promptHtml && sub === promptSub) return;
    promptHtml = html; promptSub = sub;
    const el = $('#p-prompt'), se = $('#p-sub');
    el.innerHTML = html;
    const text = el.textContent.trim();
    el.classList.toggle('is-mid', text.length > 18 && text.length <= 30);
    el.classList.toggle('is-long', text.length > 30);
    const line = sub != null ? sub : phaseHint(state.gameId, text);
    se.hidden = line == null; // '' keeps the line's room, so the board does not move between phases
    se.textContent = line || '\u00a0';
  },
  setScore(n) {
    $('#p-score').textContent = fmtN(n);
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
    keys: () => (env.data.v3.prefs || {}).keys || null,
    setKeys: (v) => { env.data.v3.prefs.keys = v; env.save(); syncKeySegs(); },
    onFrame: (fn) => frames.push(fn),
    onStart: (fn) => starts.push(fn),
    ...hud,
    // el: the tapped thing; a tick or a cross is drawn on it for 600 ms (§2.3.3: never colour alone)
    feedback(kind, combo = 0, el = null) {
      if (el && kind !== 'soft') markOn(el, kind === 'good');
      if (kind === 'good') { env.sfx.good(combo); env.buzz('light'); setCombo(++streakRun); say('Correct.'); }
      else if (kind === 'soft') { env.sfx.bad(); env.buzz('light'); } // not counted: no mistake, the run goes on
      else {
        env.sfx.bad(); env.buzz('error'); streakRun = 0; setCombo(0); say('Not quite.');
        const b = $('#p-timer'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
      }
    },
    sound(name, arg) { if (env.sfx[name]) env.sfx[name](arg); },
    say, // the polite live region (5.2: Glow Grid reads out its review)
    reducedMotion: !!env.data.settings.reduceMotion,
    coach: !!state.coach, // DESIGN-v3 §7.3: guided first workout (games honour it at level 1)
    coachHint,
    coachDone,
    // word of the day: each accepted guess is saved, so the board resumes after a reload (DESIGN-v4 §6.1)
    guessMade: isWord() ? (word, all) => {
      const w = wordOf(env.data);
      w.day = spec.day; w.guesses = all.slice();
      env.save();
    } : null,
    // Hint / Show again (§5.5): cfg { label, icon, onUse() → false when nothing was done }.
    // Returns { enable(on) }. The button is disabled after each use; the game re-enables it.
    hint(cfg) {
      hintCfg = { label: 'Hint', icon: 'bulb', ...cfg };
      const tools = $('#p-tools'), b = $('#p-hint');
      if (!tools || !b) return { enable() {} };
      b.innerHTML = `<span class="ic-wrap">${icon(hintCfg.icon)}</span><span>${hintCfg.label}</span>`;
      b.disabled = false;
      // cfg.host: a place inside the game's own bar (Letter Lock), else the row under the board
      if (cfg.host) { cfg.host.appendChild(b); b.classList.add('in-game'); } else tools.hidden = false;
      const mine = hintCfg;
      return { enable(on) { if (hintCfg === mine) b.disabled = !on; } };
    },
    hintUsed: () => hintsUsed,
    finish: (r) => finish(r),
    spec,
  };
}
function useHint() {
  const b = $('#p-hint');
  if (!hintCfg || state.phase !== 'play' || !b || b.disabled) return;
  if (hintCfg.onUse() === false) return;
  hintsUsed++;
  if (!(hintFree && hintsUsed === 1)) hintCapped = true;
  b.disabled = true;
  say(hintCfg.label === 'Hint' ? 'Hint used.' : 'Showing it again.');
}

// ---------------------------------------------------------------- results sequencer
// Steps run on timers; a tap on the card (outside a button) or reduced motion jumps every step
// to its end state. Buttons never wait for the sequence (constraint 4).
const SEQ = { timers: [], pending: [], card: null };
function seqStop() {
  SEQ.timers.forEach(clearTimeout);
  SEQ.timers = []; SEQ.pending = [];
}
function seqSkip() {
  SEQ.timers.forEach(clearTimeout);
  SEQ.timers = [];
  if (SEQ.card) SEQ.card.classList.add('skip');
  const p = SEQ.pending; SEQ.pending = [];
  for (const st of p) { try { st.fn(true); } catch (e) { console.error(e); } }
}
function seqStart(card, steps, instant) {
  seqStop();
  SEQ.card = card;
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
function reveal(el, instant) {
  if (!el) return;
  if (!instant) void el.offsetWidth;
  el.classList.add('in');
}
// ---------------------------------------------------------------- intro (§3.4)
export function openIntro(id, level, opts = {}) {
  if (!isLoaded(id)) return void withGame(id, () => openIntro(id, level, opts)); // lazy game code (§6.6)
  const g = gameById(id);
  if (!g) return;
  seqStop();
  teardown();
  const data = env.data;
  state.gameId = id;
  state.level = level || data.games[id].level;
  state.slot = opts.slot != null ? opts.slot : null;
  state.coach = !!opts.coach; // only the onboarding entry point sets this
  state.mode = 'level';
  state.spec = buildSpec(g, state.level);
  state.phase = 'intro';
  const spec = state.spec;
  $('#intro-name').textContent = g.name;
  $('#intro-skill').textContent = skillOf(g.skill).name;
  const c = campInfo(data, id);
  $('#intro-level').innerHTML = (state.level > c.total ? `Endless · level ${state.level}` : `Level ${state.level}`)
    + (spec.tag ? ` <span class="badge ${spec.tag.toLowerCase()}">${spec.tag}</span>` : '');
  // the first how-to picture and its line
  const st = g.help && g.help.steps && g.help.steps[0];
  $('#intro-art').innerHTML = st ? st.art(1) : '';
  requestAnimationFrame(() => centreArt($('#intro-art'))); // measured once the screen is up
  $('#intro-line').textContent = st ? (!relaxed(data) && st.textTimed) || st.text : '';
  quietFirstFeats(g, spec);
  const lines = newsLines(g, spec);
  const nw = $('#intro-new');
  nw.hidden = !lines.length;
  // at most one "New:" line (§2.6.5); every twist is on the how-to sheet's last page
  nw.innerHTML = lines.slice(0, 1).map((l) => `<span class="ic-wrap">${icon('sparkle')}</span><span><b>New:</b> ${esc(l)}</span>`).join('');
  const wk = $('#intro-wk');
  wk.hidden = state.slot == null;
  if (state.slot != null) {
    const tr = P.ensureTrail(data);
    wk.textContent = `Stage ${fmtN(tr.stage)} · Game ${state.slot + 1} of 3`;
  }
  const ez = $('#intro-ease');
  if (ez) {
    const c = CHIPS[state.chip];
    ez.hidden = !c;
    ez.dataset.chip = state.chip || '';
    ez.innerHTML = c ? `<span class="ic-wrap">${icon(c.icon, 'clock')}</span><span><b>${c.title}.</b> <span class="ez-sub">${c.sub}</span></span>` : '';
  }
  const co = $('#intro-coach');
  if (co) co.hidden = !state.coach;
  data.seen[id] = true;
  env.show('intro');
  if (reducedMotion()) $('#intro').classList.remove('enter');
  const body = $('#intro .intro-body');
  if (body) body.scrollTop = 0;
  // first play of a game: the how-to opens over the intro (DESIGN-v4 §4.3)
  if (state.mode === 'level' && !helpOf(data).seen[id]) howto.open(id, { auto: true });
}

// ---------------------------------------------------------------- adaptive pace (DESIGN-v4 §5)
const CHIPS = {
  slower: { icon: 'clock', title: 'Taking it slower', sub: 'A bit more room this time.' },
  up: { icon: 'bolt', title: 'Stepping it up', sub: 'This one is a notch harder.' },
};
function helpOf(data) {
  data.v3 = data.v3 || {};
  const h = data.v3.help = data.v3.help || {};
  h.seen = h.seen || {}; h.auto = h.auto || {}; h.repeat = h.repeat || {};
  return h;
}
function featsOf(data, id) {
  data.v3.feats = data.v3.feats || {};
  return data.v3.feats[id] || [];
}
// Is pace on for this play? Frontier level, setting on, a real level (not the word of the day or practice).
export function paceOn(id, level, data = env.data, mode = state.mode) {
  const gs = (data.games || {})[id];
  return !!gs && data.settings.adaptive !== false && level === gs.level && mode === 'level';
}
// The chip for a play, compared with the shift this game was last played at (§5.5).
export function chipFor(pace) {
  const used = pace.used != null ? pace.used : 0;
  if (pace.shift < used && pace.shift < 0) return 'slower';
  if (pace.shift > used && pace.shift > 0) return 'up';
  return null;
}
function buildSpec(g, level) {
  const data = env.data;
  state.paceOn = false;
  state.chip = null;
  if (state.mode === 'practice') return { ...g.practice(), practice: true };
  // 5.1: the word of the day, Today's 5 puzzles and challenge rounds have their clock too, unless Play without a clock is on
  const noTimer = relaxed(data);
  if (isWord()) { const w = wordOf(data); return { ...g.buildDaily(w.day), prior: w.guesses.slice(), untimed: noTimer }; }
  // Today's 5 puzzles (§3.1): built from the date, no pace shift, three hearts
  if (state.mode === 'daily') return { ...g.buildDaily(state.dday), bonus: 0, lives: 3, untimed: noTimer };
  // a friend's challenge (§6.9): their level with shift 0, on the clock (whatever style the link names)
  if (state.mode === 'challenge') {
    let cs = g.build(level, 0);
    if (cs.k > 1) cs = P.easeSpec(cs, cs.k);
    return { ...cs, bonus: 0, lives: 3, untimed: noTimer };
  }
  const on = paceOn(g.id, level, data);
  let p = P.paceOf(data, g.id);
  if (on) {
    data.v3.pace = data.v3.pace || {};
    // a sensible start for a game never played (§5.4)
    if (!data.v3.pace[g.id] && !((data.games[g.id] || {}).plays > 0)) {
      const [lo, hi] = P.shiftBounds(level);
      p = { ...p, shift: Math.max(lo, Math.min(hi, P.startShift(data))) };
    }
    p = data.v3.pace[g.id] = P.rested(p, level, P.today());
    state.chip = chipFor(p);
  }
  state.paceOn = on;
  let spec = g.build(level, on ? p.shift : 0);
  // clocks: k below level 1, and (5.1) more time after misses in a row, less after strong wins
  const cf = on ? P.clockFactor(p, spec.k) : spec.k;
  if (cf !== 1) spec = { ...P.easeSpec(spec, cf), clockF: cf };
  // the safety ladder (§5.3): extra hearts after 3 and 4+ misses in a row
  const bonus = state.mode === 'level' ? P.heartBonus(p.fr || 0) : 0;
  spec = { ...spec, bonus, lives: 3 + bonus };
  return relaxed(data) ? { ...spec, untimed: true } : spec;
}
// Play style (DESIGN-v5 §2.8): 'off' = Relaxed (no clocks), 'on' = Timed
export const relaxed = (data = env.data) => !(data.v3.prefs && data.v3.prefs.clock === 'on');
// "New:" lines for a spec: features not yet announced in this game (at most two), plus the lines
// of a failed first-seen level, repeated (§4.3, §5.4).
// 5.2 (B3): a game never played announces nothing; its level's twists are recorded as seen
function quietFirstFeats(g, spec, data = env.data) {
  if (state.mode !== 'level' || !g.feats || !Array.isArray(spec.feats) || (((data.games || {})[g.id] || {}).plays > 0)) return;
  const seen = featsOf(data, g.id);
  const add = spec.feats.filter((k) => g.feats[k] && !seen.includes(k));
  if (add.length) { data.v3.feats[g.id] = [...seen, ...add]; env.save(); }
}
function newsKeys(g, spec, data = env.data) {
  if (!g.feats || !Array.isArray(spec.feats)) return [];
  const seen = featsOf(data, g.id);
  const rep = (helpOf(data).repeat[g.id] || []).filter((k) => spec.feats.includes(k));
  const fresh = spec.feats.filter((k) => !seen.includes(k) && g.feats[k] && !rep.includes(k));
  return [...rep, ...fresh].slice(0, 2);
}
function newsLines(g, spec) {
  if (state.mode !== 'level') return [];
  return newsKeys(g, spec).map((k) => g.feats[k]).filter(Boolean);
}
// Does this play need the intro screen? Pure given `data`. 5.2 (DESIGN-v5.2 §2.8): only for a new
// twist in a game played before, the pace line, or a level opened from the level map. A first play
// shows the how-to instead (firstPlay).
export function needsIntro(id, level, data = env.data, opts = {}) {
  const g = gameById(id);
  if (!g || !isLoaded(id)) return true; // not loaded yet: the intro loads it
  if (opts.fromMap) return true;
  if (paceOn(id, level, data, 'level') && chipFor(P.rested(P.paceOf(data, id), level, P.today()))) return true;
  if (!(((data.games || {})[id] || {}).plays > 0)) return false; // never played: nothing is announced (B3)
  const p = P.paceOf(data, id);
  const on = paceOn(id, level, data, 'level');
  let spec;
  try { spec = g.build(level, on ? P.rested(p, level, P.today()).shift : 0); } catch { return true; }
  return newsKeys(g, spec, data).length > 0;
}
// Repeated fails reopen the how-to before the next try, at fr = 2, 5 and 8 (§4.3).
export function autoHelpDue(id, data = env.data) {
  const fr = P.paceOf(data, id).fr || 0;
  return [2, 5, 8].includes(fr) && helpOf(data).auto[id] !== fr ? fr : 0;
}

// ---------------------------------------------------------------- play
function teardown() {
  // the Hint button may sit inside a game's bar: bring it home before the stage is emptied
  const hb = $('#p-hint'), tl = $('#p-tools');
  if (hb && tl && hb.parentElement !== tl) { tl.appendChild(hb); hb.classList.remove('in-game'); }
  if (state.handle) { try { state.handle.destroy(); } catch (e) { console.error(e); } }
  state.handle = null;
  frames = []; starts = [];
  $('#p-stage').innerHTML = '';
  $('#pause').classList.add('hidden');
  $('#p-ready').classList.add('hidden');
  const pd = $('#pdone');
  if (pd) pd.classList.add('hidden');
  coachDone();
}

// "Glow Grid" over "Level 27" in the bar; read out as one line
function setTitle(name, sub, beat = false) {
  $('#p-title').innerHTML = `<span class="pt-name">${esc(name)}</span><span class="vh"> · </span><span class="pt-sub"${beat ? ' id="p-beat"' : ''}>${esc(sub)}</span>`;
}
function mount() {
  dropGoal(); // a new round: the goal sheet of the last one is gone
  teardown();
  const g = gameById(state.gameId);
  const spec = state.spec = buildSpec(g, state.level);
  if (state.paceOn) env.data.v3.pace[g.id] = { ...env.data.v3.pace[g.id], used: spec.shift || 0 };
  quietFirstFeats(g, spec);
  state.news = newsKeys(g, spec);
  t = 0; paused = false; finished = false;
  state.result = null; state.summary = null;
  const sub = state.mode === 'practice' ? 'Practice' : state.mode === 'daily' ? 'Today' : state.mode === 'challenge' ? `Beat ${fmtN(state.challenge.score)}` : `Level ${state.level}`;
  setTitle(g.name, sub, state.mode === 'challenge');
  $('#p-lives').hidden = true;
  $('#p-lives').innerHTML = '';
  promptHtml = null;
  hud.setPrompt('');
  $('#p-progress').textContent = '';
  said10 = false; secsMax = 0;
  livesTop = null; livesLeft = null;
  hintCfg = null; hintsUsed = 0; hintCapped = false;
  hintFree = state.mode === 'level' && P.freeHint(P.paceOf(env.data, g.id).fr || 0);
  const tools = $('#p-tools');
  if (tools) tools.hidden = true;
  $('#play').classList.toggle('untimed', !!spec.untimed);
  setCombo(0);
  hud.setScore(0);
  hud.setTimer(1, 0);
  $('#p-timer').classList.remove('low', 'flash');
  const ps = $('#pause .pause-sub');
  if (ps) ps.textContent = $('#p-title').textContent;
  env.show('play');
  const api = makeApi(spec);
  const stage = $('#p-stage');
  stage.className = `stage-${g.id}`;
  $('#play').classList.toggle('spin-on', g.id === 'spin');
  state.handle = g.mount(stage, spec, api);
  // a game without hearts on the clock: "4 of 12" joins the clock row, so the HUD keeps one row less
  const small = $('#play .small-row'), crow = $('#play .p-clock'), prog = $('#p-progress');
  if (small && crow && prog) {
    const solo = $('#p-lives').hidden && !spec.untimed;
    (solo ? crow : small).appendChild(prog);
    small.classList.toggle('solo', solo);
  }
  // the prompt, the status row and a Hint button under the board take room from the stage: measure again
  window.dispatchEvent(new Event('resize'));
  return api;
}

// start with the 1 s "Ready" overlay (player flow). After repeated fails the how-to opens first.
export function start() {
  seqStop();
  const id = state.gameId;
  const fr = state.mode === 'level' ? autoHelpDue(id) : 0;
  if (fr) {
    helpOf(env.data).auto[id] = fr;
    env.save();
    events.emit('howto-auto', { id, fr }); // the player is struggling: no rating ask this session (§6.7)
    howto.open(id, {
      auto: true, again: true,
      onShow: () => startPractice(id, { then: { id, level: state.level, slot: state.slot } }),
      onClose: () => start(),
    });
    if (env.current() !== 'intro' && env.current() !== 'play') { /* sheet sits over results */ }
    return;
  }
  mount();
  ready();
}
function ready(resume = false) {
  state.phase = 'ready';
  ensureLoop();
  const g = gameById(state.gameId);
  $('#p-ready-name').textContent = g.name;
  const pi = $('#p-ready .pr-icon');
  if (pi) pi.innerHTML = g.icon;
  const pl = $('#p-ready .pr-level');
  if (pl) pl.textContent = state.mode === 'practice' ? 'Practice' : state.mode === 'daily' ? 'Today’s puzzle'
    : state.mode === 'challenge' ? `Level ${state.level} · Beat ${fmtN(state.challenge.score)}` : `Level ${state.level}`;
  const pr = $('#p-ready .pr-relaxed');
  if (pr) pr.hidden = !(state.spec && state.spec.untimed);
  const pc = $('#p-ready .pr-chip');
  if (pc) {
    const c = !resume && env.current() === 'play' ? CHIPS[state.chip] : null;
    pc.hidden = !c;
    pc.innerHTML = c ? `<span class="ic-wrap">${icon(c.icon, 'clock')}</span>${c.title}` : '';
  }
  const rd = $('#p-ready');
  rd.classList.remove('hidden', 'go');
  void rd.offsetWidth;
  rd.classList.add('go');
  const done = () => {
    clearTimeout(readyTimer);
    rd.onclick = null;
    if (state.phase !== 'ready') return;
    rd.classList.add('hidden');
    if (resume) { paused = false; state.phase = 'play'; ensureLoop(); } else go();
  };
  clearTimeout(readyTimer);
  readyTimer = setTimeout(done, READY_MS);
  rd.onclick = done; // a tap starts at once
}
const READY_MS = 1500;
let readyTimer = 0;
// "i" during play: freeze the clock, open the sheet; closing it shows Ready, then play resumes (§4.1)
export function helpDuringPlay() {
  if (state.phase !== 'play' && state.phase !== 'paused' && state.phase !== 'ready') return;
  const wasReady = state.phase === 'ready';
  paused = true;
  state.phase = 'paused';
  $('#pause').classList.add('hidden');
  howto.open(state.gameId, {
    onClose: () => {
      if (env.current() !== 'play' || finished) return;
      if (state.handle && typeof state.handle.replay === 'function') { try { state.handle.replay(); } catch (e) { console.error(e); } }
      if (wasReady) { state.phase = 'idle'; ready(); } else ready(true);
    },
  });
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
  if (state.mode === 'level' && state.news.length) {
    const d = env.data;
    const seen = featsOf(d, state.gameId);
    d.v3.feats[state.gameId] = [...new Set([...seen, ...state.news])];
    env.save();
  }
  for (const f of starts) f();
}

export function pause() {
  if (state.phase !== 'play') return;
  paused = true;
  state.phase = 'paused';
  syncStyleSegs();
  // Resume, Restart, How to play, Leave game; Leave asks first. The board is hidden behind the sheet
  // (games.css), so a pause is no longer look at what must be remembered
  $('#pause').classList.remove('hidden');
  $('#pause-resume').focus({ preventScroll: true });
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
  if (state.mode === 'practice') { setTimeout(() => practiceDone(r), r.passed ? 450 : 650); return; }
  const result = { game: state.gameId, level: state.level, d: spec.d, boss: spec.boss, mode: state.mode, ...r };
  if (state.mode === 'daily') {
    result.day = spec.day || state.dday;
    result.slot = state.dslot;
    const row = dailyRow(state.dslot, result.day);
    result.second = !!row && row.slot !== 'word' && row.tries === 1;
  }
  if (spec.untimed) {
    if (result.mistakes == null && livesTop != null) result.mistakes = Math.max(0, livesTop - livesLeft);
    result.q = P.relaxedQ(result, state.gameId);
    if (result.passed) result.tip = null; // the timed tips talk about the clock
  }
  result.relaxed = !!spec.untimed;
  // a hinted pass earns at most 2 stars, except with the free hint of the ladder's second rung (§5.5)
  if (hintsUsed) result.hints = hintsUsed;
  if (hintCapped && result.passed) { result.q = P.hintCap(result.q || 0, result.relaxed); result.hint = true; }
  state.result = result;
  state.xpBefore = data.xp || 0;
  const summary = P.record(data, result);
  summary.score = r.score || 0;
  if (state.mode === 'daily') {
    const df = daily.finish(data, result.day, state.dslot, { passed: !!result.passed, stars: summary.stars, guesses: result.guesses });
    summary.stars = df.stars;
    if (df.bonus) { P.grantXp(data, df.bonus); summary.xp += df.bonus; }
    summary.dailyFull = df.firstFull;
    state.dfinish = df;
  }
  state.summary = summary;
  // adaptive pace and help bookkeeping (§4.3, §5.3)
  const id = state.gameId;
  const h = helpOf(data);
  if (state.paceOn) {
    const day = P.today();
    const prev = data.v3.pace[id] || P.freshPace();
    data.v3.pace[id] = { ...P.nextPace(prev, { passed: !!result.passed, stars: summary.stars, q: result.q || 0, progress: result.progress || 0 }, state.level, day), last: day };
    state.eased = !result.passed && (data.v3.pace[id].shift || 0) < (prev.shift || 0);
  } else state.eased = false;
  if (state.mode === 'level') {
    if (result.passed) { delete h.auto[id]; delete h.repeat[id]; }
    else if (state.news.length) h.repeat[id] = state.news.slice();
  }
  // stage run: the stage summary is kept for the whole run, so "Finish stage" still has it after a retry
  let wsum = null;
  if (state.slot != null) {
    wsum = P.tickStage(data, state.slot, summary);
    if (wsum) state.wsum = wsum;
  } else state.wsum = null;
  // the day's goal (§3.2): every finished round counts, win or miss (practice returned above)
  const goal = P.tickGoal(data, P.today(), id);
  state.goal = goal.reached ? goal : null;
  env.save();
  events.emit('session', {
    game: result.game, mode: state.mode, level: result.level, passed: !!result.passed, stars: summary.stars, score: summary.score,
    firstClear: summary.firstClear, newBest: summary.newBest, levelUp: summary.levelUp, unlocked: summary.unlocked,
    inWorkout: state.slot != null, coach: !!state.coach, summary, relaxed: !!result.relaxed, d: result.d,
    ...(result.guesses != null ? { guesses: result.guesses } : {}),
  });
  // `workout` keeps its meaning: the day's goal was reached (at most once a day)
  if (goal.reached) events.emit('workout', { streak: goal.streak, milestone: goal.milestone, xp: goal.xp });
  if (wsum) events.emit('stage', { stage: wsum.stage, daily: goal.reached });
  setTimeout(() => { teardown(); renderResults(result, summary, wsum); }, r.passed ? 450 : 650);
}

// the row of something new: a brass tile, its name and what it is
const wonRow = (art, name, sub, chev = false) => `<span class="row-ic">${art}</span><span class="row-text"><span>${esc(name)}</span><span class="vh">, </span><span class="row-sub">${esc(sub)}</span></span>${chev ? `<span class="row-end is-chev">${icon('chevronR')}</span>` : ''}`;
// mistakes made, as the game counts them, else the lives lost (null: the game counts none)
function missesOf(r) {
  const st = (r.stats || []).find(([k]) => k === 'Mistakes');
  if (st) return +st[1];
  if (r.mistakes != null) return r.mistakes;
  return livesTop != null ? livesTop - livesLeft : null;
}
function outcome() {
  try { return meta.lastOutcome() || {}; } catch { return {}; }
}


// A dock button's words, with an optional icon before them and a chevron after
function label(btn, text, { lead = '', next = false } = {}) {
  btn.innerHTML = `${lead ? icon(lead) : ''}<span>${esc(text)}</span>${next ? icon('chevronR') : ''}`;
}
// Results (DESIGN-v6 §6.9): the level, a serif title, the score panel (stars, words, score, two stats),
// a list (new trophy or game, rank, tip) and a fixed dock whose main button is the next sensible step (§11.4).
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
  const timed = !(state.spec && state.spec.untimed);
  const title = resultTitle({ ...r, mode: state.mode }, { timed, livesOut: livesLeft === 0 });
  $('#r-title').textContent = title;
  const daily5 = state.mode === 'daily';
  $('#r-game').textContent = `${g.name} · ${daily5 ? 'Today' : `Level ${r.level}`}`;

  // solid stars for the earned ones, outlines for the rest; the words say the same
  const starsEl = $('#r-stars');
  starsEl.innerHTML = [1, 2, 3].map((i) => `<span class="${i <= s.stars ? 'st' : 'off'}">${i <= s.stars ? ICONS.star : ICONS.starOutline}</span>`).join('');
  starsEl.setAttribute('aria-label', `${s.stars} of 3 stars`);
  const sn = $('#r-stars-n');
  sn.hidden = !r.passed || isWord();
  sn.textContent = `${s.stars} of 3 stars`;
  // a miss says how far it got
  const pw = r.passed ? '' : progressWords(r) || '';
  $('#r-progress').hidden = !pw;
  $('#r-prog-words').textContent = pw;
  $('#r-sep').hidden = sn.hidden && !pw;
  if (state.mode === 'challenge') {
    const goal = state.challenge.score;
    $('#r-line').textContent = r.passed && (r.score || 0) > goal ? `You beat ${fmtN(goal)}.` : r.passed ? `Level done. ${fmtN(goal)} still to beat.` : `${fmtN(goal)} to beat. Try again?`;
  } else $('#r-line').textContent = isWord() ? (r.passed ? 'See you tomorrow for a new word.' : 'A new word comes tomorrow.') : state.mode === 'daily' ? dailyLine(r, s) : resultLine(r, { ...s, eased: !!state.eased, misses: missesOf(r) });

  const scoreEl = $('#r-score');
  scoreEl.textContent = fmtN(r.score || 0);
  $('#r-best').hidden = !s.newBest;
  $('#r-stats').innerHTML = (r.stats || []).map(([k, v]) => `<div class="r-stat"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('');
  const tip = $('#r-tip');
  tip.hidden = !(r.tip && (!r.passed || s.stars < 3));
  tip.textContent = r.tip || '';
  // the rank row: where the points of this game went
  const from = P.playerLevel(state.xpBefore), to = P.playerLevel(data.xp);
  $('#r-rank').innerHTML = `<div class="r-rank-l"><b>Rank ${to.level}</b>${to.level > from.level ? '<span class="vh">, </span><span class="r-new">New rank</span>' : ''}<span class="vh">, </span><span class="small">${fmtN(to.into)} of ${fmtN(to.need)} points</span></div>`
    + `<div class="bar" aria-hidden="true"><i style="width:${(to.frac * 100).toFixed(1)}%"></i></div>`;
  const out = outcome();
  $('#r-levels').hidden = state.mode !== 'level';
  $('#r-levels').onclick = () => { seqStop(); state.phase = 'idle'; state.from = 'intro'; state.level = data.games[r.game].level; env.showGmap(r.game); };

  // one new thing at most: a game, else a trophy (its row opens the trophy)
  const games = ((wsum && wsum.games) || []).map((u) => ({ id: u.id, name: u.label || (gameById(u.id) || {}).name }));
  const banner = bannerFor({ games, badges: out.badges || [] });
  const ban = $('#r-banner');
  ban.hidden = !banner;
  if (banner) {
    const trophy = banner.kind === 'trophy';
    ban.dataset.kind = banner.kind;
    ban.disabled = !trophy;
    ban.innerHTML = wonRow(trophy ? icon('trophy') : (gameById(banner.id) || {}).icon || '', banner.name, banner.sub, trophy);
    ban.onclick = trophy ? () => { seqSkip(); trophySheet(banner.id); } : null;
  }
  const live = $('#sr-live');
  if (live) live.textContent = r.passed ? `${title}. ${s.stars} of 3 stars.` : `${title}. ${progressWords(r) || ''}`.trim();

  // actions
  // #r-share / #wd-share are wired by settings2.js on results-shown / wdone-shown
  const next = $('#r-next'), retry = $('#r-retry'), home = $('#r-home'), help = $('#r-help'), skip = $('#r-skip');
  label(retry, 'Play again', { lead: 'redo' });
  retry.hidden = !r.passed; home.hidden = false; help.hidden = !!r.passed || state.mode === 'daily'; skip.hidden = true;
  // four misses in a row and more: offer a practice round (§5.3)
  const prac = $('#r-practice');
  if (prac) {
    prac.hidden = !!r.passed || state.mode !== 'level' || !P.offerPractice(P.paceOf(data, r.game).fr || 0);
    prac.onclick = () => { seqStop(); startPractice(r.game, { then: { id: r.game, level: r.level, slot: state.slot } }); };
  }
  help.onclick = () => howto.open(r.game);
  const tr = P.ensureTrail(data);
  const inRun = state.slot != null && !!tr.slots;
  const again = () => { seqStop(); state.level = r.level; start(); }; // keeps state.slot: the run goes on
  state.autoNext = null;
  if (state.mode === 'daily') {
    // a miss earns one second try (not Word of the day); otherwise on to the next unfinished puzzle
    const day = r.day, slot = state.dslot;
    const rows = daily.view(data, day, haveGame);
    const me = rows.find((x) => x.slot === slot);
    const nx = daily.nextRow(rows);
    retry.hidden = true; home.hidden = true;
    if (daily.secondTryOpen(me)) {
      label(next, 'Try again');
      next.onclick = () => { seqStop(); openDailySlot(slot); };
      home.hidden = false;
    } else if (nx) {
      label(next, `Next puzzle: ${nx.title}`, { next: true });
      next.onclick = () => { seqStop(); openDailySlot(nx.slot); };
      home.hidden = false;
    } else {
      label(next, 'Back to Today');
      next.onclick = () => { seqStop(); state.phase = 'idle'; state.mode = 'level'; env.show('home'); };
    }
  } else if (state.mode === 'challenge') {
    // one round at the friend's level: again, or back to the player's own level
    label(retry, 'Try again', { lead: 'redo' });
    retry.hidden = false;
    retry.onclick = () => { seqStop(); start(); };
    label(next, 'Play my level', { next: true });
    next.onclick = () => { seqStop(); state.challenge = null; playGame(r.game); };
  } else if (inRun) {
    const nextSlot = tr.slots.findIndex((x) => !x.done);
    if (nextSlot < 0) {
      // last game of the stage: Continue → stage complete (also automatic after the sequence)
      label(next, r.passed ? 'Continue' : 'Try again', { next: !!r.passed });
      if (r.passed) {
        next.onclick = () => { seqStop(); showWorkoutDone(state.wsum); };
        retry.hidden = true;
        state.autoNext = () => showWorkoutDone(state.wsum);
      } else {
        next.onclick = again;
        skip.hidden = false; skip.onclick = () => { seqStop(); showWorkoutDone(state.wsum); };
      }
    } else {
      const ng2 = gameById(tr.slots[nextSlot].game);
      const onward = () => { seqStop(); startSlot(nextSlot); };
      if (r.passed) {
        label(next, `Continue with ${ng2.name}`, { next: true }); next.onclick = onward;
        retry.onclick = again;
      } else {
        label(next, 'Try again'); next.onclick = again;
        skip.hidden = false; skip.onclick = onward;
      }
    }
  } else if (r.passed) {
    label(next, 'Next level', { next: true });
    next.onclick = () => {
      seqStop(); state.slot = null; state.coach = false;
      enterGame(r.game, r.level + 1);
    };
    retry.onclick = () => { seqStop(); state.slot = null; state.coach = false; state.level = r.level; start(); };
  } else {
    label(next, 'Try again');
    next.onclick = () => { seqStop(); state.slot = null; state.coach = false; start(); };
  }
  home.onclick = () => { seqStop(); state.phase = 'idle'; env.show('home'); };
  env.show('results');
  if (rm) $('#results').classList.remove('enter');
  const body = card.querySelector('.rc-body');
  if (body) body.scrollTop = 0;

  // the sequence (§3.6): title, stars one by one, the line and the banner
  const $rv = (sel) => card.querySelector(sel);
  const steps = [{ at: 0, fn: (i) => reveal($rv('#r-title'), i) }];
  if (r.passed) {
    env.sfx.win();
    env.buzz('success');
    [...starsEl.children].forEach((sp, k) => {
      steps.push({ at: 150 + 250 * k, fn: (i) => {
        if (i) { sp.classList.add('shown'); return; }
        const off = sp.classList.contains('off');
        sp.classList.add('in');
        if (!off) { env.sfx.star(k + 1); env.buzz('medium'); }
      } });
    });
  } else {
    env.sfx.fail();
    [...starsEl.children].forEach((sp) => sp.classList.add('shown'));
  }
  steps.push({ at: r.passed ? 900 : 300, fn: (i) => {
    reveal(ban, i);
    if (!i && banner) { env.sfx.badge(); env.buzz('success'); }
  } });
  if (state.autoNext) {
    const go2 = state.autoNext;
    steps.push({ at: 3200, fn: (i) => {
      if (i || env.current() !== 'results' || state.autoNext !== go2) return;
      if (goalOpen()) { goalAfter = go2; return; } // runs on Continue
      state.autoNext = null; seqStop(); go2();
    } });
  }
  seqStart(card, steps, rm);
  events.emit('results-shown', { passed: !!r.passed, stars: s.stars, inWorkout: inRun, lastSlot: inRun && P.stageComplete(tr), goal: !!state.goal,
    boss: state.mode === 'level' && !!(r.boss || r.level % 10 === 0), daily5: state.mode === 'daily' && !!s.dailyFull });
  if (state.goal) { const gl = state.goal; state.goal = null; openGoal(gl); }
  if (state.mode === 'daily') {
    const sb = $('#r-share');
    if (sb) {
      sb.hidden = false;
      // Word of the day keeps its own mark rows; the other four share the day (§3.5)
      sb.onclick = () => (isWord() ? events.emit('share-daily', { text: dailyShareText(data) }) : shareToday());
    }
  }
}

// ---------------------------------------------------------------- stages (DESIGN-v3.2 §3.6, v4 §3.5)
// Home #btn-workout: a finished stage moves on to the next one; otherwise the first open game of the
// current stage. It never stops at the stage-complete screen and never does nothing.
let sittingStages = 0; // stages finished since the app opened (the calm "break" line after 5)
export function startWorkout() {
  const data = env.data;
  const tr = P.ensureTrail(data);
  if (P.stageComplete(tr)) P.advanceStage(data);
  else P.planStage(data);
  env.save();
  state.coach = false; // coach mode only comes from onboarding
  state.wsum = null;
  state.mode = 'level';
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
  state.mode = 'level';
  const tr = P.ensureTrail(data);
  startSlot(Math.max(0, tr.slots.findIndex((s) => !s.done)));
}
function startSlot(i) {
  const tr = P.ensureTrail(env.data);
  const slot = tr.slots[i];
  slot.level = env.data.games[slot.game].level;
  state.mode = 'level';
  enterGame(slot.game, slot.level, { slot: i, coach: state.coach });
}
// 5.2 (DESIGN-v5.2 §2.8): how a game starts. A first play opens the how-to at once (its last page:
// Play → Ready, or Try a practice round); later plays go straight to Ready unless the intro has
// something to say.
export function enterGame(id, level, opts = {}) {
  if (!isLoaded(id)) return void withGame(id, () => enterGame(id, level, opts));
  state.mode = 'level';
  if (!helpOf(env.data).seen[id]) return firstPlay(id, level, opts);
  if (needsIntro(id, level, env.data, opts)) return openIntro(id, level, opts);
  playNow(id, level, opts);
}
function firstPlay(id, level, opts = {}) {
  seqStop();
  teardown();
  state.gameId = id;
  state.level = level || env.data.games[id].level;
  state.slot = opts.slot != null ? opts.slot : null;
  state.coach = !!opts.coach;
  state.mode = 'level';
  state.phase = 'idle';
  env.data.seen[id] = true;
  const then = { id, level: state.level, slot: state.slot };
  const shown = howto.open(id, {
    auto: true, playLabel: 'Play',
    onShow: () => startPractice(id, { then }),
    onClose: (gotIt) => { if (gotIt) start(); }, // Close: back where the player was
  });
  if (!shown) start();
}
// Instant next: straight to the 1-second Ready overlay, no intro (§3.5)
export function playNow(id, level, opts = {}) {
  if (!isLoaded(id)) return void withGame(id, () => playNow(id, level, opts));
  seqStop();
  teardown();
  state.gameId = id;
  state.level = level || env.data.games[id].level;
  state.slot = opts.slot != null ? opts.slot : null;
  state.mode = 'level';
  env.data.seen[id] = true;
  start();
}
// Home grid: an owned game at its frontier level (free play). Like instant next, the intro is
// skipped unless it has something to show (DESIGN-v4 §3.2, §3.5).
export function playGame(id) {
  state.slot = null; state.coach = false; state.mode = 'level';
  enterGame(id, env.data.games[id].level);
}
// ---------------------------------------------------------------- Today's 5 puzzles (DESIGN-v5 §3.1)
const haveGame = (id) => !!gameById(id);
const isWord = () => state.mode === 'daily' && state.dslot === 'word';
const dailyRow = (slot, day = P.today()) => daily.view(env.data, day, haveGame).find((x) => x.slot === slot) || null;
function dailyTitle() { const row = dailyRow(state.dslot, state.dday); return row ? row.title : 'Daily'; }
function dailyLine(r, s) {
  if (!r.passed) return daily.secondTryOpen(dailyRow(state.dslot, r.day)) ? 'One more try is open today.' : 'A new puzzle comes tomorrow.';
  if (r.second) return 'Solved on the second try: 2 stars at most.';
  return s.dailyFull ? 'All five solved today. +50 points.' : 'See you tomorrow for new puzzles.';
}
export function shareToday() {
  const data = env.data;
  events.emit('share-daily', { text: daily.shareText(data, P.today(), P.shownStreak(data), haveGame), card: { kind: 'daily', info: daily.cardInfo(data, P.today(), haveGame) } });
}
// Opens a slot: Word of the day, a finished puzzle's result (read-only, with Share), or the puzzle itself.
// Open to every player once stage 1 is done, including games not yet unlocked (their how-to first).
export function openDailySlot(slot) {
  if (slot === 'word') return openDaily();
  const row = dailyRow(slot);
  if (!row) return;
  if (row.state !== 'done' && !isLoaded(row.game)) return void withGame(row.game, () => openDailySlot(slot));
  seqStop();
  teardown();
  if (row.state === 'done') { state.phase = 'idle'; dailyResult(row); return; }
  state.gameId = row.game;
  state.level = daily.dailyLevel(P.today());
  state.slot = null; state.coach = false;
  state.mode = 'daily'; state.dslot = slot; state.dday = P.today();
  env.data.seen[row.game] = true;
  if (!helpOf(env.data).seen[row.game]) {
    env.show('home');
    howto.open(row.game, { auto: true, playLabel: 'Play', onClose: () => { mount(); ready(); } });
    return;
  }
  mount();
  ready();
}
// A friend's challenge (DESIGN-v5 §6.9): c = challenge.parse(...) → { game, level, score, mode }. One
// round of that level, open to any player (a locked game or a level past their own included); it
// does not move their level. A first meeting with the game shows its how-to first.
export function startChallenge(c) {
  if (!c || !gameById(c.game)) return false;
  if (!isLoaded(c.game)) { withGame(c.game, () => startChallenge(c)); return true; }
  seqStop();
  teardown();
  state.challenge = { ...c };
  state.gameId = c.game;
  state.level = c.level;
  state.slot = null; state.coach = false;
  state.mode = 'challenge';
  env.data.seen[c.game] = true;
  if (!helpOf(env.data).seen[c.game]) {
    env.show('home');
    howto.open(c.game, { auto: true, playLabel: 'Play', onClose: () => { mount(); ready(); } });
    return true;
  }
  mount();
  ready();
  return true;
}
function dailyResult(row) {
  const box = $('#pdone');
  $('#pd-title').textContent = row.won ? `${row.stars} of 3 stars` : 'Missed';
  $('#pd-sub').innerHTML = `<div class="small">${row.won ? (row.second ? 'Solved on the second try.' : 'Solved.') : 'Not this time.'} A new puzzle comes tomorrow.</div>`;
  const go2 = $('#pd-go');
  go2.textContent = 'Share today';
  go2.onclick = () => shareToday();
  env.show('play');
  setTitle(row.title, 'Today');
  box.classList.remove('hidden');
}

// Word of the day (§6.1): Letter Lock's word of the day, no pace, no level change
export function wordOf(data) {
  data.v3 = data.v3 || {};
  const w = data.v3.word = { day: null, guesses: [], done: false, won: false, n: 0, best: 0, ...(data.v3.word || {}) };
  const day = P.today();
  if (w.day !== day) { w.day = day; w.guesses = []; w.done = false; w.won = false; }
  return w;
}
export function dailyShareText(data = env.data) {
  const g = gameById('vine');
  const w = wordOf(data);
  const answer = g.buildDaily(w.day).answer;
  const d = new Date(w.day + 'T12:00:00');
  const date = `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`;
  const score = w.won ? `${w.guesses.length}/6` : 'X/6';
  return `Brain Games · Letter Lock · ${date} · ${score}\n${g.shareRows ? g.shareRows(w.guesses, answer) : ''}`;
}
function dailyDone() {
  const data = env.data;
  const w = wordOf(data);
  const box = $('#pdone');
  $('#pd-title').textContent = w.won ? `Solved in ${w.guesses.length}` : 'Not this time';
  const g = gameById('vine');
  const answer = g.buildDaily(w.day).answer;
  const rows = g.shareRows ? g.shareRows(w.guesses, answer).split('\n') : [];
  $('#pd-sub').innerHTML = `<div class="pd-word">The word was <b>${esc(answer.toUpperCase())}</b></div><div class="pd-rows" aria-label="Your guesses">${rows.map((r) => `<div>${esc(r)}</div>`).join('')}</div><div class="small">A new word tomorrow.</div>`;
  const go2 = $('#pd-go');
  go2.textContent = 'Share';
  go2.onclick = () => events.emit('share-daily', { text: dailyShareText(data) });
  env.show('play');
  setTitle('Letter Lock', 'Today');
  box.classList.remove('hidden');
}
export function openDaily() {
  if (!isLoaded('vine')) return void withGame('vine', openDaily);
  const g = gameById('vine');
  if (!g || typeof g.buildDaily !== 'function') return;
  seqStop();
  teardown();
  if (wordOf(env.data).done) { state.phase = 'idle'; dailyDone(); return; }
  state.gameId = 'vine';
  state.level = env.data.games.vine.level;
  state.slot = null; state.coach = false;
  state.mode = 'daily'; state.dslot = 'word'; state.dday = P.today();
  if (!helpOf(env.data).seen.vine) {
    env.show('home');
    howto.open('vine', { auto: true, onClose: () => { mount(); ready(); } });
    return;
  }
  mount();
  ready();
}
// Practice round (§4.4) and the first-launch warm-up (§4.5): no clock, no XP, no record, no pace.
export function startPractice(id, opts = {}) {
  if (!isLoaded(id)) return void withGame(id, () => startPractice(id, opts));
  const g = gameById(id);
  if (!g || typeof g.practice !== 'function') return;
  seqStop();
  teardown();
  state.practice = { id, warm: !!opts.warm, then: opts.then || null };
  state.gameId = id;
  state.level = env.data.games[id].level;
  state.slot = null;
  state.mode = 'practice';
  state.coach = true;
  mount();
  ready();
}
function practiceDone(r) {
  const pr = state.practice || { id: state.gameId };
  teardown();
  state.phase = 'idle';
  state.mode = 'level';
  state.coach = false;
  const data = env.data;
  const box = $('#pdone');
  const title = $('#pd-title'), sub = $('#pd-sub'), go2 = $('#pd-go');
  if (pr.warm) {
    data.v3.warm = true;
    data.v3.coached = true;
    data.v3.onboarded = true;
    data.xp = (data.xp || 0) + 10;
    helpOf(data).seen[pr.id] = true;
    env.save();
    title.textContent = 'Warm-up done';
    sub.innerHTML = `<b>+10 points</b>`;
    go2.textContent = 'Start stage 1';
    go2.onclick = () => { box.classList.add('hidden'); startWorkout(); };
    env.sfx.win();
  } else {
    helpOf(data).seen[pr.id] = true;
    env.save();
    const g = gameById(pr.id);
    const th = pr.then;
    const lv = th ? th.level : data.games[pr.id].level;
    title.textContent = r && r.passed === false ? 'Nice try' : 'Got it';
    sub.textContent = `${g.name} is ready when you are.`;
    go2.textContent = `Play level ${lv}`;
    go2.onclick = () => {
      box.classList.add('hidden');
      state.gameId = pr.id; state.level = lv; state.slot = th ? th.slot : null; state.mode = 'level';
      mount(); ready();
    };
  }
  state.practice = null;
  env.show('play');
  box.classList.remove('hidden');
  setTimeout(() => go2.focus(), 0);
  events.emit('practice-done', { game: pr.id, warm: !!pr.warm });
}

// ---------------------------------------------------------------- the goal sheet (§3.2)
let goalAfter = null; // a held autoNext, run on Continue
const goalOpen = () => { const el = $('#goal'); return !!el && !el.classList.contains('hidden'); };
export const isGoalOpen = goalOpen;
function openGoal(g) {
  const data = env.data;
  const el = $('#goal');
  if (!el) return;
  goalAfter = null;
  const n = g.streak || P.shownStreak(data);
  // DESIGN-v6 §6.15: the full ring, "Today's goal done", "24 days in a row", "You earned a spare day." when
  // it applies; Keep playing stays on the result, Done goes to Today. No points.
  $('#gs-line').textContent = `${fmtN(n)} day${n === 1 ? '' : 's'} in a row`;
  $('#gs-rain').hidden = !g.rain;
  el.classList.remove('hidden');
  const cont = $('#gs-continue');
  cont.onclick = closeGoal;
  $('#gs-done').onclick = () => {
    goalAfter = null; state.autoNext = null;
    closeGoal();
    seqStop(); state.phase = 'idle'; env.show('home');
  };
  setTimeout(() => cont.focus({ preventScroll: true }), 0);
  const passed = !!(state.result && state.result.passed);
  env.sfx.badge();
  const first = Object.values((data.streak || {}).days || {}).filter((v) => v === 1).length === 1;
  events.emit('goal-shown', { first, streak: n, milestone: g.milestone || 0, passed });
}
function dropGoal() { const el = $('#goal'); if (el) el.classList.add('hidden'); goalAfter = null; }
export function closeGoal() {
  const el = $('#goal');
  if (!el || el.classList.contains('hidden')) return false;
  el.classList.add('hidden');
  const go2 = goalAfter;
  goalAfter = null;
  if (go2 && state.autoNext === go2 && env.current() === 'results') { state.autoNext = null; seqStop(); go2(); }
  else { const nb = $('#r-next'); if (nb && env.current() === 'results') nb.focus(); }
  // the rating moment asks on the screen the player is now on (§6.7)
  events.emit('goal-closed', { streak: P.shownStreak(env.data) });
  return true;
}

// Stage complete (#wdone). wsum: tickStage's summary { stage, daily, streak, milestone, xp, ... } or null.
export function showWorkoutDone(wsum) {
  seqStop();
  const data = env.data;
  const tr = P.ensureTrail(data);
  const rm = reducedMotion();
  const card = $('#wdone .results-card');
  card.classList.remove('skip');
  card.querySelectorAll('.rv').forEach((e) => e.classList.remove('in'));
  $('#wd-title').textContent = `Stage ${fmtN((wsum && wsum.stage) || tr.stage)} complete`;
  $('#wd-slots').innerHTML = (tr.slots || []).map((s) => {
    const g = gameById(s.game);
    return `<div class="row"><span class="row-ic">${g.icon}</span><span class="row-text">${esc(g.name)}</span><span class="row-end"><span class="stars-sm" aria-hidden="true">${[1, 2, 3].map((i) => (i <= s.stars ? ICONS.star : ICONS.starOutline)).join('')}</span><span class="vh">${s.stars} of 3 stars</span></span></div>`;
  }).join('');
  // stars for the stage and the game this stage unlocked
  const got = (tr.slots || []).reduce((a, s) => a + (s.stars || 0), 0);
  $('#wd-stars').innerHTML = `${got} of ${3 * (tr.slots || []).length} stars`;
  const won = (wsum && wsum.games) || [];
  const rw = $('#wd-reward');
  rw.hidden = !won.length;
  // the game this stage opened
  rw.innerHTML = won.slice(0, 1).map((u) => {
    const g = gameById(u.id);
    return `<div class="row r-won">${wonRow(g.icon, g.name, 'New game')}</div>`;
  }).join('');
  sittingStages++;
  const brk = $('#wd-break');
  if (brk) brk.hidden = sittingStages < 5;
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
    { at: 0, fn: (i) => reveal($rv('.wd-title'), i) },
    { at: 300, fn: (i) => { reveal($rv('#wd-slots'), i); reveal($rv('#wd-stars'), i); } },
    { at: 450, fn: (i) => {
      reveal($rv('#wd-reward'), i);
      if (!i && won.length) { env.sfx.badge(); }
    } },
    { at: 600, fn: (i) => { reveal($rv('#wd-break'), i); } },
  ];
  seqStart(card, steps, rm);
  // daily: today's goal is done (the streak share shows then)
  events.emit('wdone-shown', { first: false, daily: P.dailyDone(data), stage: (wsum && wsum.stage) || tr.stage, newGame: won.length > 0 });
}

// ---------------------------------------------------------------- navigation
let askLeave = () => {};
// a daily puzzle (not the word) left after its first lost heart counts as the attempt (§3.1)
const dailyForfeit = () => state.mode === 'daily' && !isWord() && livesTop != null && livesLeft < livesTop;
// Back on the "Leave this level?" question leaves: pressing Back again and again
// always gets a player out of a game (and out of the app from Today).
let leaveNow = null;
export function leavePending() {
  return env.current() === 'play' && /^Leave this/.test($('#m-title')?.textContent || '');
}
export function leaveByBack() { if (leaveNow) leaveNow(); }

export function back() {
  const cur = env.current();
  if (closeGoal()) return true;
  if (cur === 'play') {
    const pd = $('#pdone');
    if (pd && !pd.classList.contains('hidden')) { pd.classList.add('hidden'); state.phase = 'idle'; env.show('home'); return true; }
    if (state.phase === 'paused') resume();
    else if (state.phase === 'play' || state.phase === 'ready') { if (state.phase === 'ready') go(); pause(); askLeave(true); }
    return true;
  }
  if (cur === 'gmap') { if (state.from === 'intro') openIntro(state.gameId, state.level, { slot: state.slot, coach: state.coach }); else env.show('home'); return true; }
  if (cur === 'intro' || cur === 'results' || cur === 'wdone') { seqStop(); state.phase = 'idle'; state.slot = null; state.coach = false; state.mode = 'level'; env.show('home'); return true; }
  return false;
}

// a tap on the page (outside a button) ends the results sequence
function structure() {
  $('#play .p-clock-ic').innerHTML = icon('clock');
  for (const c of document.querySelectorAll('.results-card')) c.addEventListener('click', (e) => { if (!e.target.closest('button')) seqSkip(); });
}

export function init(e) {
  env = e;
  structure();
  $('#intro-start').onclick = () => start();
  $('#intro-help').onclick = () => howto.open(state.gameId);
  $('#p-help').onclick = () => helpDuringPlay();
  const hb = $('#p-hint');
  if (hb) hb.onclick = useHint;
  $('#pause-help').onclick = () => helpDuringPlay();
  $('#pd-home').onclick = () => { $('#pdone').classList.add('hidden'); state.phase = 'idle'; env.show('home'); };
  $('#intro-back').onclick = () => back();
  $('#p-pause').onclick = () => pause();
  $('#pause-resume').onclick = () => resume();
  $('#pause-restart').onclick = () => { $('#pause').classList.add('hidden'); start(); };
  const quitNow = () => {
    if (dailyForfeit()) { daily.finish(env.data, state.dday, state.dslot, { passed: false }); env.save(); }
    teardown(); paused = false; state.phase = 'idle'; state.slot = null; state.coach = false; state.mode = 'level'; env.show('home');
  };
  leaveNow = quitNow;
  $('#pause-quit').onclick = () => askLeave(false);
  // Quit asks first (§2.6.4). From Back during play, "Keep playing" resumes at once.
  askLeave = (resumeOnStay) => {
    if (!env.modal) return quitNow();
    env.modal({ title: dailyForfeit() || (state.mode === 'daily' && !isWord()) ? 'Leave this puzzle?' : 'Leave this game?', body: dailyForfeit() ? 'You lost a life, so this counts as your try.' : 'This try will not count.', actions: [['Keep playing', resumeOnStay ? () => { if (state.phase === 'paused') resume(); } : null, true], ['Leave', quitNow, false]] });
  };
  $('#wd-home').onclick = () => { seqStop(); env.show('home'); };
  $('#wd-continue').onclick = () => { seqStop(); nextStage(); };
  $('#gmap-back').onclick = () => back();
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.phase === 'play') pause(); });
}

export { GAMES };

// ---------------------------------------------------------------- play style (DESIGN-v5 §2.8, 5.1)
// Timed ('on') is the default; 'off' is the "Play without a clock" accessibility switch in Settings (5.1). Mirrors
// it on <html data-clock> and on the switch.
export function setClock(v) {
  const pf = env.data.v3.prefs;
  pf.clock = v === 'on' ? 'on' : 'off';
  pf.run = 0;
  env.save();
  if (env.applySettings) env.applySettings();
  syncStyleSegs();
}
export function syncStyleSegs() {
  const sw = document.querySelector('[data-pref="notimer"]');
  if (sw) sw.checked = relaxed();
}

// Word keyboard (DESIGN-v5 §2.7.3): the Settings segments show the choice, or the device's default
export function syncKeySegs() {
  const pref = (env.data.v3.prefs || {}).keys;
  const v = pref === 'az' || pref === 'qwerty' ? pref : (innerWidth >= 600 ? 'qwerty' : 'az');
  document.querySelectorAll('[data-keys-seg] [data-v]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.v === v));
  });
}
