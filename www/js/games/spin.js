// Spin Hunt (DESIGN-v2 §3; DESIGN-v4 §6.2): tap the numbers in order on a rotating ringed board.
// 4.0: level 1 plays like 3.3's level 15 (curve knobs use b = eff + 14), and new twists keyed on the
// effective level keep adding difficulty to level 200: count down, times table, swap and blink.
// Pure parts (build, positions, ringAngles, flipState, swapEvent, blinkSet) touch no DOM.
import { dailyOf } from '../daily.js';
import { baseSpec, clamp, curve, trend, timeScale } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { svg as artSvg, disc, txt, tap as tapRing, timer, goalArt } from './art.js';

// ---------------------------------------------------------------- geometry
export const RING_R = [0, 27, 54, 81];
export const RING_COUNT = [1, 6, 12, 18];
export const SLOT_COUNT = 37;
export const TOKEN_R = 11.5;
export const HIT_R = 13.5;
// Hit test (DESIGN-v5 §2.7.1): the nearest token centre within r (board units); -1 when none.
// ps: [{ x, y }], skip(i): tokens that cannot be picked (found, gliding).
export function pick(ps, u, v, r, skip = () => false) {
  let best = -1, bd = r;
  ps.forEach((p, i) => {
    if (skip(i)) return;
    const dd = Math.hypot(p.x - u, p.y - v);
    if (dd < bd || (best < 0 && dd <= bd)) { bd = dd; best = i; }
  });
  return best;
}
// 30 px × --ui on screen, or the token's own radius, whichever is larger, in board units
export const hitRadius = (unitPx, ui = 1) => Math.max(HIT_R, unitPx > 0 ? (30 * ui) / unitPx : HIT_R);
const FLIP_MS = 0.4, FADE_MS = 0.3;
export const SWAP_EVERY = 6, SWAP_S = 0.4, BLINK_EVERY = 4, BLINK_S = 1.2;
// slot index -> [ring, index within ring]
export function slotRing(s) {
  let k = 0;
  while (s >= RING_COUNT[k]) { s -= RING_COUNT[k]; k++; }
  return [k, s];
}

// ---------------------------------------------------------------- features (§3.2, v4 §6.2)
export const OFFSET = 14; // b = eff + 14
export const FEATURES = [
  { key: 'counter', th: 0.25, news: 'The middle ring spins the other way.' },
  { key: 'colors', th: 0.30, news: 'Colours are just noise. Ignore them.' },
  { key: 'tumble', th: 0.35, news: 'Numbers tumble. The underline marks the bottom.' },
  { key: 'ghosts', th: 0.45, news: 'Hollow tokens are decoys.' },
  { key: 'sway', th: 0.50, news: 'The board changes direction.' },
  { key: 'speeds', th: 0.60, news: 'Every ring has its own speed.' },
  { key: 'flip', th: 0.75, news: 'The board flips. Stay sharp.' },
];
// twists keyed on the effective level e
export const TWISTS = { down: 30, step: 80, swap: 110, blink: 150 };
export const FEATS = {
  ...Object.fromEntries(FEATURES.map((f) => [f.key, f.news])),
  down: 'Some levels count down: find the biggest number first.',
  step: 'Times tables: find 3, 6, 9 … in order.',
  swap: 'Swap: two tokens trade places every few seconds.',
  blink: 'Blink: some tokens fade for a moment. Still tappable.',
};

export const targetCount = (d, boss, e = 1) => {
  const n = Math.min(28, Math.round(6 + 19 * d) + Math.floor(e / 50));
  return boss ? Math.min(28, n + 2) : n;
};
export const timeLimit = (N, d, ts, e = 1) => (3 + N * (2.8 - 1.1 * d)) * ts * (1 - 0.15 * clamp((e - 60) / 140, 0, 1));
export const ghostCount = (t, e = 1, N = 0) => Math.min(SLOT_COUNT - N, (t < 0.45 ? 0 : Math.round((t - 0.45) * 20)) + Math.floor(e / 40));
export const omegaFor = (d, e) => 18 + 30 * d + 12 * clamp((e - 50) / 150, 0, 1);

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? 'spin-' + level));
  const base = baseSpec('spin', level, shift);
  const e = base.eff, b = e + OFFSET;
  const spec = { ...base, d: curve(b), t: trend(b), ts: timeScale(b) };
  const { d, t, boss, ts } = spec;
  const f = {};
  for (const x of FEATURES) f[x.key] = t >= x.th;
  f.down = e >= TWISTS.down && level % 5 === 3;
  f.step = e >= TWISTS.step && level % 5 === 1;
  f.swap = e >= TWISTS.swap;
  f.blink = e >= TWISTS.blink;
  // below level 1 (DESIGN-v5 §5.2): fewer numbers, then upright, one colour, one direction, slower
  const bl = base.below || 0;
  if (bl >= 2) f.tumble = false;
  if (bl >= 3) f.colors = false;
  if (bl >= 4) { f.counter = false; f.speeds = false; }
  const N = bl ? Math.max(6, targetCount(d, boss, e) - bl) : targetCount(d, boss, e);
  const G = f.ghosts || e >= 40 ? ghostCount(t, e, N) : 0;
  const omega = omegaFor(d, e) * (1 - 0.08 * bl);
  const dir = level % 2 === 1 ? 1 : -1;
  // signed speed multiplier per ring (centre never moves)
  const mul = f.speeds ? [0, 1.3, -1, 0.7] : f.counter ? [0, 1, -1, 1] : [0, 1, 1, 1];
  const phase = RING_COUNT.map((c, k) => (k === 0 ? 0 : +(rand() * 360 / c).toFixed(3)));
  const slots = shuffle([...Array(SLOT_COUNT).keys()], rand).slice(0, N + G);
  const m = f.step ? [2, 3, 5][Math.floor(rand() * 3)] : 1;
  const vals = Array.from({ length: N }, (_, i) => (i + 1) * m);
  const order = f.down ? vals.slice().reverse() : vals.slice();
  const nums = vals.map((n) => ({ n, ghost: false }));
  for (let g = 0; g < G; g++) nums.push({ n: vals[Math.floor(rand() * N)], ghost: true });
  shuffle(nums, rand);
  const tokens = nums.map((x, i) => {
    const [ring, j] = slotRing(slots[i]);
    return {
      n: x.n, ghost: x.ghost, slot: slots[i], ring,
      a: +(360 * j / RING_COUNT[ring]).toFixed(6),
      base: f.tumble ? Math.floor(rand() * 360) : 0,
      color: f.colors ? Math.floor(rand() * 4) : null,
    };
  });
  const feats = [...FEATURES.map((x) => x.key), 'down', 'step', 'swap', 'blink'].filter((k) => f[k] || (k === 'ghosts' && G > 0));
  return {
    ...spec,
    feats,
    N, ghosts: G, omega: +omega.toFixed(4), dir, mul, phase, m, order,
    limit: +timeLimit(N, d, ts, e).toFixed(3),
    f, tokens,
  };
}

// Practice and warm-up (DESIGN-v4 §4.4, §4.5): 5 numbers, slow, no twists, no clock.
export function practice() {
  const rand = mulberry32(hashString('spin-practice'));
  const spec = { ...baseSpec('spin', 1), level: 1, boss: false, practice: true, untimed: true };
  const slots = [7, 10, 13, 16, 19]; // ring 2, spread around
  const nums = shuffle([1, 2, 3, 4, 5], rand);
  const tokens = nums.map((n, i) => { const [ring, j] = slotRing(slots[i]); return { n, ghost: false, slot: slots[i], ring, a: 360 * j / RING_COUNT[ring], base: 0, color: null }; });
  const f = {};
  for (const x of FEATURES) f[x.key] = false;
  Object.assign(f, { down: false, step: false, swap: false, blink: false });
  return { ...spec, feats: [], N: 5, ghosts: 0, omega: 12, dir: 1, mul: [0, 1, 1, 1], phase: [0, 0, 0, 0], m: 1, order: [1, 2, 3, 4, 5], limit: 60, f, tokens };
}

// Swap event k (at T = 6·(k+1) s): two unfound tokens, chosen by a seeded draw. Pure.
export function swapEvent(spec, k, found = new Set()) {
  const free = spec.tokens.map((_, i) => i).filter((i) => !found.has(i));
  if (free.length < 2) return null;
  const r = mulberry32(hashString(`spin-swap-${spec.seed || spec.level}-${k}`));
  const a = free[Math.floor(r() * free.length)];
  const rest = free.filter((i) => i !== a);
  return [a, rest[Math.floor(r() * rest.length)]];
}
// Blink window k (from T = 4·(k+1) s for 1.2 s): a third of the unfound tokens. Pure.
export function blinkSet(spec, k, found = new Set()) {
  const free = spec.tokens.map((_, i) => i).filter((i) => !found.has(i));
  const r = mulberry32(hashString(`spin-blink-${spec.seed || spec.level}-${k}`));
  return shuffle(free, r).slice(0, Math.floor(free.length / 3));
}

// ---------------------------------------------------------------- motion model (§3.3)
// The rings always turn continuously: turning is the game. Reduced motion only swaps the flip for a
// cross-fade and drops the pop / shake / pulse animations (spin.css).
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const mod = (a, b) => ((a % b) + b) % b;
export function sway(T) { return 6 * (1 - Math.abs(mod(T / 6, 2) - 1)); }
const rmOf = (spec, rm) => (rm != null ? !!rm : !!spec.rm);

// Ring angles in degrees at game time T (s).
export function ringAngles(spec, T) {
  const g = spec.f.sway ? sway(T) : T;
  return spec.mul.map((m, k) => (k === 0 ? 0 : spec.phase[k] + spec.dir * m * spec.omega * g));
}

// Flip state: fx = horizontal board scale (1 normal, -1 mirrored), busy = taps ignored,
// opacity for the reduced-motion cross-fade.
export function flipState(spec, T, rm) {
  if (!spec.f.flip || T < 9) return { fx: 1, busy: false, opacity: 1, mirrored: false };
  const k = Math.floor(T / 9), into = T - 9 * k;
  const now = k % 2 ? -1 : 1, prev = -now;
  const busy = into < FLIP_MS;
  if (rmOf(spec, rm)) {
    const p = Math.min(1, into / FADE_MS);
    const fx = p < 0.5 ? prev : now;
    return { fx, busy, opacity: p < 1 ? Math.abs(1 - 2 * p) : 1, mirrored: fx < 0 };
  }
  const p = Math.min(1, into / FLIP_MS);
  const fx = prev + (now - prev) * ease(p);
  return { fx, busy, opacity: 1, mirrored: fx < 0 };
}

// Token centres in board units at time T, aligned with spec.tokens. `place` (optional) holds the
// current [ring, angle] of each token after swaps, and `move` a swap in progress { i, j, t0 }.
export function positions(spec, T, rm, place = null, move = null) {
  const th = ringAngles(spec, T);
  const { fx } = flipState(spec, T, rm);
  const at = (i) => {
    const [ring, a0] = place ? place[i] : [spec.tokens[i].ring, spec.tokens[i].a];
    const r = RING_R[ring], a = (th[ring] + a0) * Math.PI / 180;
    return [fx * r * Math.cos(a), r * Math.sin(a)];
  };
  return spec.tokens.map((tk, i) => {
    let [x, y] = at(i);
    if (move && (i === move.i || i === move.j) && T < move.t0 + SWAP_S) {
      // during a swap a token glides from its old spot to the other token's spot
      const p = Math.max(0, Math.min(1, (T - move.t0) / SWAP_S));
      const [ox, oy] = at(i === move.i ? move.j : move.i);
      const e = 0.5 - 0.5 * Math.cos(Math.PI * p);
      x = ox + (x - ox) * e; y = oy + (y - oy) * e;
    }
    return { x, y, n: tk.n, ghost: tk.ghost };
  });
}

export function quality(spec, timeLeft, wrong) {
  return 0.7 * clamp(timeLeft / spec.limit / 0.35, 0, 1) + 0.3 * spec.N / (spec.N + wrong);
}
export function scoreOf(spec, found, secondsLeft, passed, wrong) {
  return Math.max(0, Math.round((60 * found + 25 * secondsLeft * (passed ? 1 : 0) - 30 * wrong) * (1 + spec.d)));
}

// ---------------------------------------------------------------- mount
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const fmt = (a) => (Math.round(a * 100) / 100).toString();

function mount(stage, spec, api) {
  const rm = !!api.reducedMotion
    || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
    || document.body.classList.contains('reduce-motion');
  const N = spec.N, limit = spec.limit;

  const wrap = document.createElement('div');
  wrap.className = 'spin-wrap';
  stage.appendChild(wrap);
  const svg = el('svg', { id: 'spin-svg', class: 'spin-svg', viewBox: '-100 -100 200 200', role: 'img',
    'aria-label': `Spin Hunt board, find 1 to ${N}` }, wrap);
  el('circle', { class: 'spin-disc', r: 96 }, svg);
  for (const r of RING_R.slice(1)) el('circle', { class: 'spin-guide', r }, svg);
  const board = el('g', { class: 'board spin-board' }, svg);
  const rings = RING_R.map((_, k) => el('g', { class: `ring spin-ring spin-ring${k}` }, board));
  const moving = el('g', { class: 'spin-moving' }, svg); // tokens gliding during a swap
  const toks = spec.tokens.map((tk, i) => {
    const r = RING_R[tk.ring], a = tk.a * Math.PI / 180;
    const cls = ['tok', 'spin-tok', tk.ghost ? 'spin-ghost' : 'spin-solid'];
    if (tk.n >= 100) cls.push('spin-3d');
    else if (tk.n < 10) cls.push('spin-1d');
    if (!tk.ghost && tk.color != null) cls.push('spin-c' + tk.color);
    const g = el('g', { class: cls.join(' '), 'data-i': i, 'data-n': tk.n,
      transform: `translate(${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))})` }, rings[tk.ring]);
    const glyph = el('g', { class: 'glyph spin-glyph' }, g);
    const fx = el('g', { class: 'spin-fx' }, glyph);
    el('circle', { r: TOKEN_R, class: 'spin-disk' }, fx);
    const tx = el('text', { class: 'spin-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, fx);
    tx.textContent = tk.n;
    if (tk.n >= 100) { tx.setAttribute('textLength', 19.5); tx.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    if (spec.f.tumble) el('rect', { class: 'spin-bar', x: -5, y: 7.5, width: 10, height: 1.4, rx: 0.7 }, fx);
    el('path', { class: 'spin-tick', d: 'M-5 .5L-1.5 4L5.2 -3.6' }, fx);
    return { g, glyph, fx, tk, found: false, fxUntil: 0 };
  });

  let started = false, done = false, destroyed = false;
  const order = spec.order || Array.from({ length: N }, (_, i) => i + 1);
  const place = spec.tokens.map((tk) => [tk.ring, tk.a]);
  let move = null, swaps = 0, blinkK = -1, blinkOn = [];
  const foundSet = new Set();
  let next = order[0], found = 0, wrong = 0, combo = 0, adj = 0, lastTick = null, score = 0;
  // Coach mode (DESIGN-v3 §7.3, level 1 of the guided first workout): the clock waits for the first
  // correct tap (game time T stays at 0 while waiting). The board keeps turning on its own motion
  // clock M, so a new player sees what the game is about.
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  const untimed = !!spec.untimed;
  // Relaxed (DESIGN-v5 §2.8): no clock; 5 hearts, a wrong tap costs one (not in practice)
  const hearts = untimed && !spec.practice;
  let lives = hearts ? 2 + (spec.lives || 3) : 0; // 5, plus the safety ladder's extra hearts
  let waiting = coach, tOff = 0;
  const M = () => api.clock.now() / 1000;
  const T = () => {
    const raw = api.clock.now() / 1000;
    if (waiting) tOff = raw;
    return raw - tOff;
  };
  function coachMark() {
    for (const o of toks) o.g.classList.toggle('spin-next', coach && !o.tk.ghost && !o.found && o.tk.n === next && found < 3);
  }
  const timeLeft = () => (untimed ? limit : Math.min(limit, Math.max(0, limit - T() + adj)));

  // ---- sizing: square of side min(w, h, 600), centred (DESIGN-v3 §2.4)
  function size() {
    const r = wrap.getBoundingClientRect();
    const S = Math.max(0, Math.floor(Math.min(r.width, r.height, 600)));
    svg.setAttribute('width', S);
    svg.setAttribute('height', S);
  }
  size();
  let ro = null;
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(size); ro.observe(wrap); }
  window.addEventListener('resize', size);

  // ---- drawing
  let lastMirror = null;
  function draw(t) {
    const th = ringAngles(spec, t);
    const fl = flipState(spec, t, rm);
    for (let k = 1; k < 4; k++) rings[k].setAttribute('transform', `rotate(${fmt(th[k])})`);
    board.setAttribute('transform', fl.fx === 1 ? '' : `scale(${fl.fx.toFixed(4)} 1)`);
    board.style.opacity = fl.opacity === 1 ? '' : fl.opacity.toFixed(3);
    const m = fl.mirrored ? ' scale(-1 1)' : '';
    if (spec.f.tumble) {
      if (lastMirror !== fl.mirrored) {
        for (const o of toks) o.glyph.setAttribute('transform', `${m ? 'scale(-1 1) ' : ''}rotate(${o.tk.base})`);
      }
    } else {
      for (const o of toks) o.glyph.setAttribute('transform', `rotate(${fmt(-th[o.tk.ring])})${m}`);
    }
    // a found token's tick stays upright while the board turns (place: its ring after any swap)
    if (spec.f.tumble) toks.forEach((o, i) => { if (o.found) o.glyph.setAttribute('transform', `rotate(${fmt(-th[place[i][0]])})${m}`); });
    lastMirror = fl.mirrored;
    if (move) {
      const ps = positions(spec, t, rm, place, move);
      for (const i of [move.i, move.j]) toks[i].g.setAttribute('transform', `translate(${fmt(ps[i].x)} ${fmt(ps[i].y)})`);
    }
  }

  // ---- swap (e ≥ 110) and blink (e ≥ 150), DESIGN-v4 §6.2
  function settle(i) {
    const [ring, a0] = place[i];
    const r = RING_R[ring], a = a0 * Math.PI / 180;
    toks[i].g.setAttribute('transform', `translate(${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))})`);
    rings[ring].appendChild(toks[i].g);
  }
  function twists(m) {
    if (spec.f.swap) {
      if (move && m >= move.t0 + SWAP_S) { const mv = move; move = null; settle(mv.i); settle(mv.j); }
      const due = Math.floor(m / SWAP_EVERY);
      if (!move && due > swaps) {
        swaps = due;
        const pair = swapEvent(spec, due - 1, foundSet);
        if (pair) {
          const [i, j] = pair;
          [place[i], place[j]] = [place[j], place[i]];
          if (rm) { settle(i); settle(j); for (const k of pair) flash(toks[k], 'spin-pop', 0.2); }
          else { move = { i, j, t0: m }; moving.appendChild(toks[i].g); moving.appendChild(toks[j].g); }
        }
      }
    }
    if (spec.f.blink) {
      const k = Math.floor(m / BLINK_EVERY) - 1;
      const on = k >= 0 && m - BLINK_EVERY * (k + 1) < BLINK_S;
      if (on && k !== blinkK) { blinkK = k; blinkOn = blinkSet(spec, k, foundSet); }
      const set = on ? blinkOn : [];
      toks.forEach((o, i) => o.g.classList.toggle('spin-blink', set.includes(i)));
    }
  }

  function hud() {
    const left = timeLeft();
    api.setTimer(left / limit, left);
    api.setProgress(found, N);
    let pr = found < N ? `Find <b>${next}</b>` : 'Done!';
    if (found === 0 && spec.f.down) pr = `Count down from <b>${N}</b>`;
    else if (found === 0 && spec.f.step) pr = `Find <b>${order[0]}, ${order[1]}, ${order[2]}</b> …`;
    api.setPrompt(pr);
    api.setScore(score);
  }

  function end(passed) {
    if (done) return;
    done = true;
    const left = passed ? timeLeft() : 0;
    const q = passed ? quality(spec, left, wrong) : 0;
    score = scoreOf(spec, found, left, passed, wrong);
    api.setScore(score);
    api.setTimer(left / limit, left);
    const stars = !passed ? 0 : q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1;
    const need = (0.25 * limit).toFixed(1);
    api.finish({
      passed, q: +q.toFixed(4), score, progress: found / N, count: { done: found, of: N, unit: 'numbers' }, timeUp: !passed && !hearts, mistakes: wrong,
      near: passed ? null : `${N - found} ${N - found === 1 ? 'number' : 'numbers'} left`,
      stats: [...(untimed ? [] : [['Time left', `${left.toFixed(1)} s`]]), ['Mistakes', String(wrong)]],
      tip: stars < 3 ? `3 stars needs about ${need} s left with no mistakes. You had ${left.toFixed(1)} s.` : null,
    });
  }

  function frame() {
    if (destroyed) return;
    T(); // keeps the coach offset current while waiting
    const m = M();
    if (started && !done) twists(m);
    draw(m);
    for (const o of toks) if (o.fxUntil && m >= o.fxUntil) { o.fx.classList.remove('spin-shake', 'spin-pop'); o.fxUntil = 0; }
    if (done || !started) return;
    const left = timeLeft();
    if (untimed) { hud(); return; }
    if (left <= 0) { hud(); end(false); return; }
    const sec = Math.ceil(left);
    if (left <= 5 && sec !== lastTick) { if (lastTick !== null) api.sound('tick'); lastTick = sec; }
    else if (left > 5) lastTick = sec;
    hud();
  }
  if (hearts) api.setLives(lives);
  api.onFrame(frame);
  api.onStart(() => { started = true; hud(); });

  function flash(o, cls, dur) {
    o.fx.classList.remove('spin-shake', 'spin-pop');
    o.fx.getBoundingClientRect(); // reflow so the animation restarts
    o.fx.classList.add(cls);
    o.fxUntil = M() + dur;
  }

  function tap(u, v) {
    if (!started || done) return;
    const m = M();
    if (flipState(spec, m, rm).busy) return;
    const ps = positions(spec, m, rm, place, move);
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    const best = pick(ps, u, v, hitRadius(svg.getBoundingClientRect().width / 200, ui),
      (i) => toks[i].found || (move && (i === move.i || i === move.j))); // taps on gliding tokens are ignored
    if (best < 0) return;
    const o = toks[best];
    if (!o.tk.ghost && o.tk.n === next) {
      if (waiting) { waiting = false; if (api.coachDone) api.coachDone(); }
      o.found = true;
      foundSet.add(best);
      o.g.classList.add('spin-found');
      flash(o, 'spin-pop', 0.15);
      found++; next = order[found]; combo++;
      api.feedback('good', combo, o.g);
      if (combo % 5 === 0) {
        const room = limit - timeLeft();
        adj += Math.min(1, room);
        api.floater('+1s', 'good');
      }
      score = scoreOf(spec, found, 0, false, wrong);
      if (coach) coachMark();
      hud();
      if (found === N) end(true);
    } else {
      wrong++; combo = 0;
      if (!waiting && !untimed) { adj -= 2; api.floater('−2 s', 'bad'); } // the clock has not started yet in coach mode
      flash(o, 'spin-shake', 0.3);
      api.feedback('bad', 0, o.g);
      score = scoreOf(spec, found, 0, false, wrong);
      hud();
      if (hearts) { lives--; api.setLives(lives); if (lives <= 0) end(false); }
      else if (timeLeft() <= 0) end(false);
    }
  }

  const toBoard = (cx, cy) => {
    const r = svg.getBoundingClientRect();
    return [(cx - r.left) / r.width * 200 - 100, (cy - r.top) / r.height * 200 - 100];
  };
  const onDown = (e) => {
    e.preventDefault();
    const [u, v] = toBoard(e.clientX, e.clientY);
    tap(u, v);
  };
  svg.addEventListener('pointerdown', onDown);

  draw(0);
  hud();
  if (coach) { coachMark(); if (api.coachHint) api.coachHint('Tap 1, then 2, then 3 …'); }

  const posOf = (n) => {
    const i = spec.tokens.findIndex((tk) => !tk.ghost && tk.n === n);
    if (i < 0) return null;
    const p = positions(spec, M(), rm, place, move)[i];
    const r = svg.getBoundingClientRect();
    return { x: r.left + (p.x + 100) / 200 * r.width, y: r.top + (p.y + 100) / 200 * r.height };
  };

  return {
    destroy() {
      destroyed = true;
      svg.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', size);
      if (ro) ro.disconnect();
      wrap.remove();
    },
    debug: {
      next: () => next,
      order: () => order.slice(),
      moving: () => (move ? [move.i, move.j] : []),
      tokenOf: (n) => spec.tokens.findIndex((tk) => !tk.ghost && tk.n === n),
      pos: posOf,
      timeLeft,
      setTimeLeft: (s) => { adj = s - limit + T(); },
      angles: () => ringAngles(spec, M()),
      unitPx: () => svg.getBoundingClientRect().width / 200,
      found: () => found,
    },
  };
}

// how-to scenes (DESIGN-v4 §4.2): the same discs as the board
const ART_TOK = [[70, 52, 3], [120, 40, 1], [170, 58, 5], [92, 98, 2], [150, 102, 4]];
function boardArt(f, turn, mark) {
  const rot = turn ? (f ? 24 : 0) : 0;
  const toks = ART_TOK.map(([x, y, n]) => {
    const done = n < mark;
    return disc(x, y, 17, done ? 'var(--b-cell)' : 'var(--tile)', done ? 'var(--b-right)' : 'var(--tile-edge)', 1.5)
      + (done ? `<path d="M${x - 7} ${y + 1}l5 5l9 -10" fill="none" stroke="var(--b-right)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : txt(x, y, n, 16, 'var(--tile-ink)', 600));
  }).join('');
  const target = ART_TOK.find((t) => t[2] === mark);
  return artSvg(`<circle cx="120" cy="72" r="66" fill="none" stroke="var(--b-edge)" stroke-width="1.5"/><g transform="rotate(${rot} 120 72)">${toks}</g>`
    + (target && !turn ? tapRing(target[0], target[1]) : '') + (turn ? timer(f ? 0.55 : 0.8, 6) : ''));
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'spin', dayKey);

export default {
  id: 'spin',
  name: 'Spin Hunt',
  skill: 'attention',
  icon: ICONS.spin,
  help: {
    steps: [
      { text: 'Tap 1, 2, 3 … in order.', art: (f) => boardArt(f, false, f ? 2 : 1) },
      { text: 'The board keeps turning. A wrong tap costs 2 seconds.', art: (f) => boardArt(f, true, 1) },
      { text: '3 stars: no wrong taps.', textTimed: '3 stars: no mistakes and a quarter of the time left.', art: goalArt('No mistakes, beat the clock') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  mount,
  buildDaily,
};
