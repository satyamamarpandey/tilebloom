// Spin Hunt (DESIGN-v2 §3): tap 1..N in order on a rotating ringed board.
// Pure parts (build, positions, ringAngles, flipState) touch no DOM so node --test can import them.
import { baseSpec, clamp, firstLevelWith, easeSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';

// ---------------------------------------------------------------- geometry
export const RING_R = [0, 27, 54, 81];
export const RING_COUNT = [1, 6, 12, 18];
export const SLOT_COUNT = 37;
export const TOKEN_R = 11.5;
export const HIT_R = 13.5;
const FLIP_MS = 0.4, FADE_MS = 0.3;
// slot index -> [ring, index within ring]
export function slotRing(s) {
  let k = 0;
  while (s >= RING_COUNT[k]) { s -= RING_COUNT[k]; k++; }
  return [k, s];
}

// ---------------------------------------------------------------- features (§3.2)
export const FEATURES = [
  { key: 'counter', th: 0.25, news: 'The middle ring spins the other way.' },
  { key: 'colors', th: 0.30, news: 'Colours are just noise. Ignore them.' },
  { key: 'tumble', th: 0.35, news: 'Numbers tumble now. The underline marks the bottom.' },
  { key: 'ghosts', th: 0.45, news: 'Hollow tokens are decoys.' },
  { key: 'sway', th: 0.50, news: 'The board changes direction.' },
  { key: 'speeds', th: 0.60, news: 'Every ring has its own speed.' },
  { key: 'flip', th: 0.75, news: 'The board flips. Stay sharp.' },
];
export const featureLevel = (key) => firstLevelWith(FEATURES.find((f) => f.key === key).th);

export const targetCount = (d, boss) => {
  const n = Math.round(6 + 19 * d);
  return boss ? Math.min(25, n + 2) : n;
};
export const timeLimit = (N, d, ts) => (3 + N * (2.8 - 1.1 * d)) * ts;
export const ghostCount = (t) => (t < 0.45 ? 0 : Math.round((t - 0.45) * 20));

export function build(level) {
  const rand = mulberry32(hashString('spin-' + level));
  const spec = baseSpec('spin', level);
  const { d, t, boss, ts } = spec;
  const f = {};
  for (const x of FEATURES) f[x.key] = t >= x.th;
  const news = FEATURES.find((x) => firstLevelWith(x.th) === level);
  const N = targetCount(d, boss);
  const G = f.ghosts ? ghostCount(t) : 0;
  // DESIGN-v2 §3.2 (3.1.0): level 1 turns once every 18 s, the late game once every 7.5 s
  const omega = 18 + 30 * d;
  const dir = level % 2 === 1 ? 1 : -1;
  // signed speed multiplier per ring (centre never moves)
  const mul = f.speeds ? [0, 1.3, -1, 0.7] : f.counter ? [0, 1, -1, 1] : [0, 1, 1, 1];
  const phase = RING_COUNT.map((c, k) => (k === 0 ? 0 : +(rand() * 360 / c).toFixed(3)));
  const slots = shuffle([...Array(SLOT_COUNT).keys()], rand).slice(0, N + G);
  const nums = [];
  for (let n = 1; n <= N; n++) nums.push({ n, ghost: false });
  for (let g = 0; g < G; g++) nums.push({ n: 1 + Math.floor(rand() * N), ghost: true });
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
  return {
    ...spec,
    news: news ? news.news : null,
    N, ghosts: G, omega: +omega.toFixed(4), dir, mul, phase,
    limit: +timeLimit(N, d, ts).toFixed(3),
    f, tokens,
  };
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

// Token centres in board units at time T, aligned with spec.tokens.
export function positions(spec, T, rm) {
  const th = ringAngles(spec, T);
  const { fx } = flipState(spec, T, rm);
  return spec.tokens.map((tk) => {
    const r = RING_R[tk.ring];
    const a = (th[tk.ring] + tk.a) * Math.PI / 180;
    return { x: fx * r * Math.cos(a), y: r * Math.sin(a), n: tk.n, ghost: tk.ghost };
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
  const toks = spec.tokens.map((tk, i) => {
    const r = RING_R[tk.ring], a = tk.a * Math.PI / 180;
    const cls = ['tok', 'spin-tok', tk.ghost ? 'spin-ghost' : 'spin-solid'];
    if (!tk.ghost && tk.color != null) cls.push('spin-c' + tk.color);
    const g = el('g', { class: cls.join(' '), 'data-i': i, 'data-n': tk.n,
      transform: `translate(${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))})` }, rings[tk.ring]);
    const glyph = el('g', { class: 'glyph spin-glyph' }, g);
    const fx = el('g', { class: 'spin-fx' }, glyph);
    el('circle', { r: TOKEN_R, class: 'spin-disk' }, fx);
    const tx = el('text', { class: 'spin-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, fx);
    tx.textContent = tk.n;
    if (spec.f.tumble) el('rect', { class: 'spin-bar', x: -5, y: 7.5, width: 10, height: 1.4, rx: 0.7 }, fx);
    return { g, glyph, fx, tk, found: false, fxUntil: 0 };
  });

  let started = false, done = false, destroyed = false;
  let next = 1, found = 0, wrong = 0, combo = 0, adj = 0, lastTick = null, score = 0;
  // Coach mode (DESIGN-v3 §7.3, level 1 of the guided first workout): the clock waits for the first
  // correct tap (game time T stays at 0 while waiting). The board keeps turning on its own motion
  // clock M, so a new player sees what the game is about.
  const coach = !!api.coach && spec.level === 1;
  let waiting = coach, tOff = 0;
  const M = () => api.clock.now() / 1000;
  const T = () => {
    const raw = api.clock.now() / 1000;
    if (waiting) tOff = raw;
    return raw - tOff;
  };
  function coachMark() {
    for (const o of toks) o.g.classList.toggle('spin-next', coach && !o.tk.ghost && !o.found && o.tk.n === next && next <= 3);
  }
  const timeLeft = () => Math.min(limit, Math.max(0, limit - T() + adj));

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
    lastMirror = fl.mirrored;
  }

  function hud() {
    const left = timeLeft();
    api.setTimer(left / limit, left);
    api.setProgress(found, N);
    api.setPrompt(found < N ? `Find <b>${next}</b>` : 'Done!');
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
      passed, q: +q.toFixed(4), score, progress: found / N,
      near: passed ? null : `${N - found} ${N - found === 1 ? 'number' : 'numbers'} left`,
      stats: [['Time left', `${left.toFixed(1)} s`], ['Slips', String(wrong)]],
      tip: stars < 3 ? `3 stars needs about ${need} s left with no slips. You had ${left.toFixed(1)} s.` : null,
    });
  }

  function frame() {
    if (destroyed) return;
    T(); // keeps the coach offset current while waiting
    const m = M();
    draw(m);
    for (const o of toks) if (o.fxUntil && m >= o.fxUntil) { o.fx.classList.remove('spin-shake', 'spin-pop'); o.fxUntil = 0; }
    if (done || !started) return;
    const left = timeLeft();
    if (left <= 0) { hud(); end(false); return; }
    const sec = Math.ceil(left);
    if (left <= 5 && sec !== lastTick) { if (lastTick !== null) api.sound('tick'); lastTick = sec; }
    else if (left > 5) lastTick = sec;
    hud();
  }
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
    const ps = positions(spec, m, rm);
    let best = -1, bd = HIT_R;
    ps.forEach((p, i) => {
      if (toks[i].found) return;
      const dd = Math.hypot(p.x - u, p.y - v);
      if (dd <= bd) { bd = dd; best = i; }
    });
    if (best < 0) return;
    const o = toks[best];
    if (!o.tk.ghost && o.tk.n === next) {
      if (waiting) { waiting = false; if (api.coachDone) api.coachDone(); }
      o.found = true;
      o.g.classList.add('spin-found');
      flash(o, 'spin-pop', 0.15);
      found++; next++; combo++;
      api.feedback('good', combo);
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
      if (!waiting) { adj -= 2; api.floater('−2 s', 'bad'); } // the clock has not started yet in coach mode
      flash(o, 'spin-shake', 0.3);
      api.feedback('bad');
      score = scoreOf(spec, found, 0, false, wrong);
      hud();
      if (timeLeft() <= 0) end(false);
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
    const p = positions(spec, M(), rm)[i];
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
      pos: posOf,
      timeLeft,
      setTimeLeft: (s) => { adj = s - limit + T(); },
      angles: () => ringAngles(spec, M()),
      unitPx: () => svg.getBoundingClientRect().width / 200,
      found: () => found,
    },
  };
}

export default {
  id: 'spin',
  name: 'Spin Hunt',
  skill: 'attention',
  icon: ICONS.spin,
  rules: (spec) => [
    'Tap the numbers in order: 1, 2, 3 ...',
    'The board spins. Beat the clock.',
    ...(spec && spec.ghosts > 0 ? ['Hollow tokens are decoys. Only solid ones count.'] : []),
  ],
  goal: '3 stars: no slips, 25% of the time left',
  build,
  ease: (spec) => easeSpec(spec),
  mount,
};
