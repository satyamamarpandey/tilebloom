// Odd Bloom (DESIGN-v2 §4.4): a grid of identical parametric glyphs, except one. Tap it.
// Trial runner game with the grid itself as the input. build() and glyphSvg() are pure.
import { dailyOf } from '../daily.js';
import { baseSpec } from '../progress.js';
import { mulberry32, hashString } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED, practiceOf } from './trials.js';
import { svg, box, tap, timer, goalArt } from './art.js';

export const T_NOISE = 0.50;
export const T_ROTATE = 0.80;
export const ROTATE_DEG_PER_S = 6;

// [min t, grid size, difference kinds]
export const TIERS = [
  { t: 0, size: 3, kinds: ['petal+2'] },
  { t: 0.20, size: 4, kinds: ['petal+1', 'gap90'] },
  { t: 0.40, size: 5, kinds: ['leafMirror', 'gap45', 'dotMissing'] },
  { t: 0.65, size: 6, kinds: ['leaf20', 'gap30', 'petal+1hi'] },
];
export const tierFor = (t) => TIERS.reduce((acc, tier) => (t >= tier.t ? tier : acc), TIERS[0]);
export const deadlineFor = (spec) => (7.0 - 3.5 * spec.d) * 1000 * spec.ts;

// The shape parameters of a glyph (no tint/size: those are per-cell noise).
export const shapeKey = (g) => JSON.stringify(g.f === 'petal' ? [g.f, g.n, g.dot]
  : g.f === 'leaf' ? [g.f, g.angle, g.mirrored] : [g.f, g.angle]);
export const cellGlyph = (trial, i) => (i === trial.oddIndex ? trial.odd : trial.base);

// ---------------------------------------------------------------- glyphs (original, parametric)
const r2 = (v) => Math.round(v * 100) / 100;
const norm = (a) => ((a % 360) + 360) % 360;

export function petal(n, dot) { return { f: 'petal', n, dot }; }
export function leaf(angle, mirrored) { return { f: 'leaf', angle: norm(angle), mirrored }; }
export function gap(angle) { return { f: 'gap', angle: norm(angle) }; }

function petalBody(n, dot) {
  const cy = -27, ry = 17;
  const rx = r2(Math.min(12, 0.34 * 2 * Math.PI * Math.abs(cy) / n));
  let s = '';
  for (let k = 0; k < n; k++) s += `<ellipse cx="0" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${r2((360 * k) / n)})"/>`;
  if (dot) s += '<circle r="7"/>';
  return s;
}

function leafBody(angle, mirrored) {
  // asymmetric leaf: fuller on the left, a notch cut into the right edge, a stem bending left
  const body = 'M0 30C-30 18-28-20 0-44C16-28 25-10 21 0L9 4L19 12C15 23 8 28 0 30Z';
  return `<g transform="rotate(${angle})${mirrored ? ' scale(-1 1)' : ''}"><path d="${body}"/>`
    + '<path d="M0 30Q-2 38-8 45" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></g>';
}

function gapBody(angle) {
  // ring of radius 30 with a 56 degree opening centred on `angle` (0 = up, clockwise)
  const R = 30, half = 28;
  const pt = (a) => { const rad = ((a - 90) * Math.PI) / 180; return `${r2(R * Math.cos(rad))} ${r2(R * Math.sin(rad))}`; };
  return `<path d="M${pt(angle + half)}A${R} ${R} 0 1 1 ${pt(angle - half)}" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/>`;
}

// a glyph placed inside a how-to scene
function artGlyph(g, x, y, size, color = 'var(--tile-ink)') {
  const body = g.f === 'petal' ? petalBody(g.n, g.dot) : g.f === 'leaf' ? leafBody(g.angle, g.mirrored) : gapBody(g.angle);
  return `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="-50 -50 100 100" fill="${color}" color="${color}">${body}</svg>`;
}
function artGrid(odd, f, ring = false) {
  let h = '';
  for (let i = 0; i < 9; i++) {
    const x = 84 + (i % 3) * 36, y = 41 + Math.floor(i / 3) * 36;
    h += box(x - 16, y - 16, 32, 32, 'var(--tile)', 7, 'var(--tile-edge)', 1.5) + artGlyph(ring ? gap(i === odd ? 90 : 0) : petal(i === odd ? 7 : 5, true), x, y, 26);
  }
  const x = 84 + (odd % 3) * 36, y = 41 + Math.floor(odd / 3) * 36;
  return svg(timer(f ? 0.6 : 0.9) + h + (f ? tap(x, y) : ''));
}

export function glyphSvg(g, opts = {}) {
  const body = g.f === 'petal' ? petalBody(g.n, g.dot) : g.f === 'leaf' ? leafBody(g.angle, g.mirrored) : gapBody(g.angle);
  const s = opts.scale && opts.scale !== 1 ? ` style="transform:scale(${opts.scale})"` : '';
  return `<svg class="odd-svg" viewBox="-50 -50 100 100" fill="currentColor" aria-hidden="true"${s}>${body}</svg>`;
}

// ---------------------------------------------------------------- build
function makePair(kind, rand) {
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const angle = () => int(0, 23) * 15;
  const sign = () => (rand() < 0.5 ? -1 : 1);
  switch (kind) {
    case 'petal+3': { const n = int(4, 5), dot = rand() < 0.5; return [petal(n, dot), petal(n + 3, dot)]; }
    case 'petal+2': { const n = int(4, 6), dot = rand() < 0.5; return [petal(n, dot), petal(n + 2, dot)]; }
    case 'petal+1': { const n = int(5, 7), dot = rand() < 0.5; return [petal(n, dot), petal(n + 1, dot)]; }
    case 'petal+1hi': { const n = int(7, 9), dot = rand() < 0.5; return [petal(n, dot), petal(n + 1, dot)]; }
    case 'dotMissing': { const n = int(5, 8); return [petal(n, true), petal(n, false)]; }
    case 'gap90': case 'gap45': case 'gap30': {
      const a = angle(), delta = { gap90: 90, gap45: 45, gap30: 30 }[kind];
      return [gap(a), gap(a + sign() * delta)];
    }
    case 'leafMirror': { const a = angle(), m = rand() < 0.5; return [leaf(a, m), leaf(a, !m)]; }
    case 'leaf20': { const a = angle(), m = rand() < 0.5; return [leaf(a, m), leaf(a + sign() * 20, m)]; }
    default: throw new Error('unknown kind ' + kind);
  }
}

// feature keys (DESIGN-v4 §5.4)
export const FEATS = {
  grid4: 'Bigger 4 × 4 grids, and rings with an opening.',
  grid5: '5 × 5 grids and leaves: watch which side the notch is on.',
  noise: 'Blooms vary a little in size and tint. Find the shape.',
  grid6: '6 × 6 grids with finer differences.',
  rotate: 'The whole grid turns slowly.',
};
export const featsFor = (t) => [t >= TIERS[1].t && 'grid4', t >= TIERS[2].t && 'grid5', t >= T_NOISE && 'noise',
  t >= TIERS[3].t && 'grid6', t >= T_ROTATE && 'rotate'].filter(Boolean);

export function build(level, shift = 0, seed = null) {
  const spec = baseSpec('odd', level, shift);
  const { t } = spec;
  const rand = mulberry32(hashString(seed ?? 'odd-' + level));
  const tier = tierFor(t);
  const rows = tier.size, cols = tier.size, cells = rows * cols;
  // below level 1 (DESIGN-v5 §5.2): 3 more petals from 2, 10 boards from 3, the odd one 15% bigger
  // from 4, 8 boards from 6
  const bl = spec.below || 0;
  const count = bl >= 6 ? 8 : bl >= 3 ? 10 : spec.boss ? 15 : 12;
  const trials = [];
  for (let i = 0; i < count; i++) {
    const kind = bl >= 2 ? 'petal+3' : tier.kinds[Math.floor(rand() * tier.kinds.length)];
    const [base, odd] = makePair(kind, rand);
    const oddIndex = Math.floor(rand() * cells);
    const noise = [];
    for (let c = 0; c < cells; c++) {
      noise.push(t >= T_NOISE ? { s: r2(0.9 + 0.2 * rand()), tint: Math.floor(rand() * 3) } : { s: 1, tint: 0 });
    }
    if (bl >= 4) noise[oddIndex] = { ...noise[oddIndex], s: 1.15 };
    trials.push({ rows, cols, kind, base, odd, oddIndex, noise, answer: oddIndex });
  }
  return { ...spec, feats: featsFor(t), rotate: t >= T_ROTATE, deadlineMs: deadlineFor(spec), trials };
}

// ---------------------------------------------------------------- mount
function mount(stage, spec, api) {
  const rotate = spec.rotate && !api.reducedMotion;
  let choose = null, grid = null, current = null;

  function layout() {
    if (!grid || !current) return;
    const r = stage.getBoundingClientRect();
    const pad = 6; // room for the edge of a right or wrong tile
    let side = Math.min(r.width, r.height) - pad;
    // the grid sways ±8°: a square of side s then needs s·(cos8°+sin8°) ≈ 1.13·s of room
    if (rotate) side = Math.min(side, (Math.min(r.width, r.height) - pad) / 1.13);
    const gapPx = current.cols >= 6 ? 4 : 6;
    const cell = Math.max(44, Math.min(120, Math.floor((side - gapPx * (current.cols - 1)) / current.cols)));
    grid.style.setProperty('--odd-cell', cell + 'px');
    grid.style.setProperty('--odd-gap', gapPx + 'px');
  }

  const handle = runTrials(stage, spec, api, {
    deadlineMs: spec.deadlineMs,
    prompt: () => 'Tap the odd one out',
    renderStimulus(tr, el) {
      current = tr;
      el.classList.add('odd-stim');
      const n = tr.rows * tr.cols;
      let html = `<div class="odd-grid" style="grid-template-columns:repeat(${tr.cols},var(--odd-cell))">`;
      for (let i = 0; i < n; i++) {
        const nz = tr.noise[i] || { s: 1, tint: 0 };
        html += `<button class="glyph odd-t${nz.tint}" data-i="${i}" data-v="${i}" aria-label="bloom ${i + 1}">${glyphSvg(cellGlyph(tr, i), { scale: nz.s })}</button>`;
      }
      el.innerHTML = html + '</div>';
      grid = el.firstChild;
      grid.onclick = (e) => {
        const b = e.target.closest('.glyph');
        if (b && choose) choose(+b.dataset.i, b);
      };
      layout();
      if (rotate) spin(api.clock.now());
    },
    // runTrials gives `choose` only to renderPad, so a hidden pad hands it to the grid.
    renderPad(tr, el, ch) { choose = ch; el.hidden = true; el.style.display = 'none'; },
  });
  handle.root.classList.add('no-pad', 'odd-root');

  function spin(now) {
    // gentle sway (peak speed ROTATE_DEG_PER_S) so a 6×6 grid stays on a 320 px screen
    if (grid) grid.style.transform = `rotate(${(8 * Math.sin((now / 1000) * ROTATE_DEG_PER_S / 8)).toFixed(2)}deg)`;
  }
  if (rotate) api.onFrame(spin);
  window.addEventListener('resize', layout);
  // the title and the status row settle after the first grid is drawn: size it again for the room that is left
  const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
  if (seen) seen.observe(stage);

  return {
    destroy() { if (seen) seen.disconnect(); window.removeEventListener('resize', layout); handle.destroy(); },
    debug: handle.debug,
  };
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'odd', dayKey);

export default {
  id: 'odd',
  name: 'Odd Bloom',
  skill: 'attention',
  icon: ICONS.odd,
  help: {
    steps: [
      { text: 'All the blooms match, except one.', art: (f) => artGrid(f ? 5 : 5, 0) },
      { text: 'Tap the odd one out before the bar runs out.', art: (f) => artGrid(7, f, true) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice: () => practiceOf(build(1)),
  build,
  mount,
  buildDaily,
};
