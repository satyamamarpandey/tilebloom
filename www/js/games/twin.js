// Twin Turn (DESIGN-v3.3 §2.4): logic / mental rotation. One of four shapes is the shape on top,
// only turned. The others are mirror images, or the shape with one cell moved, or (later) with its
// hollow cells swapped. Trial runner game. build() and the shape helpers are pure.
import { dailyOf } from '../daily.js';
import { baseSpec, firstLevelWith, trend } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED, practiceOf } from './trials.js';
import { svg, tap, box, disc, timer, goalArt } from './art.js';

const ID = 'twin';
export const TIER_T = [0.25, 0.35, 0.50, 0.70, 0.80]; // tier k+2 starts at t >= TIER_T[k]
export const NEWS = {
  2: 'Mirror images join in: a flipped shape is not a twin.',
  3: 'Bigger shapes on a bigger grid.',
  4: 'Shapes now turn in eighth turns too.',
  5: 'Hollow cells: they turn with the shape.',
  6: 'The shape on top is turned as well.',
};
// size, grid, hollow cells, wrong-option recipe, angle step, target turned
export const TIERS = {
  1: { cells: [4, 4], g: 3, hollow: 0, wrong: ['moved', 'moved', 'moved'], step: 90, turnTarget: false },
  2: { cells: [5, 5], g: 3, hollow: 0, wrong: ['mirror', 'moved', 'moved'], step: 90, turnTarget: false },
  3: { cells: [5, 6], g: 4, hollow: 0, wrong: ['mirror', 'mirrorMoved', 'moved'], step: 90, turnTarget: false },
  4: { cells: [6, 6], g: 4, hollow: 0, wrong: ['mirror', 'mirrorMoved', 'mirrorMoved'], step: 45, turnTarget: false },
  5: { cells: [7, 7], g: 4, hollow: 2, wrong: ['mirror', 'swapped', 'mirrorSwapped'], step: 45, turnTarget: false },
  6: { cells: [8, 8], g: 5, hollow: 2, wrong: ['mirror', 'swapped', 'mirrorSwapped'], step: 45, turnTarget: true },
};

// feature keys (DESIGN-v4 §5.4): one per tier above the tier level 1 starts in
export const FEATS = Object.fromEntries(Object.entries(NEWS).map(([k, v]) => [`tier${k}`, v]));
export const featsFor = (tier) => Object.keys(NEWS).filter((k) => +k > tierFor(trend(1)) && +k <= tier).map((k) => `tier${k}`);

export function tierFor(t) {
  let tier = 1;
  for (const th of TIER_T) if (t >= th) tier++;
  return tier;
}

export function topShare(level, tier = tierFor(trend(level))) {
  const start = tier > 1 ? firstLevelWith(TIER_T[tier - 2]) : 1;
  if (tier <= TIER_T.length) {
    const end = firstLevelWith(TIER_T[tier - 1]);
    return +(0.6 + 0.25 * (level - start) / (end - start)).toFixed(4);
  }
  return +(0.6 + 0.4 * Math.min(1, (level - start) / Math.max(1, 200 - start))).toFixed(4);
}

export const deadlineFor = (spec) => Math.round((9 - 4 * spec.d) * 1000 * spec.ts * (spec.boss ? 0.9 : 1));

// ---------------------------------------------------------------- shapes
// A shape is a list of cells [x, y, h] (h = 1 for a hollow cell).
export function normalise(cells) {
  const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y, h = 0]) => [x - mx, y - my, h]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
export const rotate90 = (cells) => cells.map(([x, y, h = 0]) => [-y, x, h]);
export const mirror = (cells) => normalise(cells.map(([x, y, h = 0]) => [-x, y, h]));
const key = (cells) => normalise(cells).map((c) => c.join(',')).join(' ');
// the smallest of the 4 rotations after normalising: equal canon = same shape, only turned
export function canon(cells) {
  let cur = cells, best = null;
  for (let i = 0; i < 4; i++) {
    const k = key(cur);
    if (best === null || k < best) best = k;
    cur = rotate90(cur);
  }
  return best;
}
export const isChiral = (cells) => canon(cells) !== canon(mirror(cells));
export function connected(cells) {
  const set = new Set(cells.map(([x, y]) => x + ',' + y));
  const seen = new Set([cells[0][0] + ',' + cells[0][1]]);
  const todo = [cells[0]];
  while (todo.length) {
    const [x, y] = todo.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = (x + dx) + ',' + (y + dy);
      if (set.has(k) && !seen.has(k)) { seen.add(k); todo.push([x + dx, y + dy]); }
    }
  }
  return seen.size === cells.length;
}

function grow(rand, n, g) {
  for (;;) {
    const cells = [[Math.floor(rand() * g), Math.floor(rand() * g)]];
    const has = (x, y) => cells.some((c) => c[0] === x && c[1] === y);
    let guard = 0;
    while (cells.length < n && guard++ < 200) {
      const [x, y] = cells[Math.floor(rand() * cells.length)];
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rand() * 4)];
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g && ny < g && !has(nx, ny)) cells.push([nx, ny]);
    }
    if (cells.length === n) return cells.map(([x, y]) => [x, y, 0]);
  }
}

// one cell moved to another free place next to the shape (inside a g + 1 box), still connected
function moved(rand, cells, g) {
  const base = normalise(cells);
  for (let tries = 0; tries < 60; tries++) {
    const i = Math.floor(rand() * base.length);
    const rest = base.filter((_, j) => j !== i);
    const free = [];
    for (const [x, y] of rest) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!rest.some((c) => c[0] === nx && c[1] === ny) && !(nx === base[i][0] && ny === base[i][1])) free.push([nx, ny]);
    }
    if (!free.length) continue;
    const [nx, ny] = free[Math.floor(rand() * free.length)];
    const out = normalise([...rest, [nx, ny, base[i][2]]]);
    const w = Math.max(...out.map((c) => c[0])) + 1, h = Math.max(...out.map((c) => c[1])) + 1;
    if (w > g + 1 || h > g + 1 || !connected(out)) continue;
    return out;
  }
  return null;
}

// the same outline with the hollow marks on other cells
function swapped(rand, cells) {
  const base = normalise(cells);
  const hollow = base.filter((c) => c[2]).length;
  for (let tries = 0; tries < 30; tries++) {
    const pick = new Set(shuffle(base.map((_, i) => i), rand).slice(0, hollow));
    const out = base.map(([x, y], i) => [x, y, pick.has(i) ? 1 : 0]);
    if (key(out) !== key(base)) return out;
  }
  return null;
}

function wrongShape(rand, kind, cells, g) {
  switch (kind) {
    case 'mirror': return mirror(cells);
    case 'moved': return moved(rand, cells, g);
    case 'mirrorMoved': { const m = moved(rand, cells, g); return m && mirror(m); }
    case 'swapped': return swapped(rand, cells);
    case 'mirrorSwapped': { const s = swapped(rand, cells); return s && mirror(s); }
  }
  return null;
}

// below level 1 (DESIGN-v5 §5.2): below.n options (3 from below 2); below.other: wrong options are other
// shapes, never mirror images (from below 4)
function makeTrial(rand, tier, below = {}) {
  const T = TIERS[tier];
  const nOpt = below.n || 4;
  const wrongKinds = T.wrong.slice(0, nOpt - 1).map((k) => (below.other ? 'moved' : k));
  for (;;) {
    const n = T.cells[0] + Math.floor(rand() * (T.cells[1] - T.cells[0] + 1));
    let cells = grow(rand, n, T.g);
    if (T.hollow) {
      const pick = new Set(shuffle(cells.map((_, i) => i), rand).slice(0, T.hollow));
      cells = cells.map(([x, y], i) => [x, y, pick.has(i) ? 1 : 0]);
    }
    cells = normalise(cells);
    if (tier >= 2 && !isChiral(cells)) continue;
    const target = canon(cells);
    const shapes = [cells];
    const seen = new Set([target]);
    if (below.other) seen.add(canon(mirror(cells)));
    let ok = true;
    for (const kind of wrongKinds) {
      const w = wrongShape(rand, kind, cells, T.g);
      if (!w || seen.has(canon(w)) || (below.other && seen.has(canon(mirror(w))))) { ok = false; break; }
      seen.add(canon(w));
      shapes.push(normalise(w));
    }
    if (!ok) continue;
    const angles = Array.from({ length: 360 / T.step }, (_, i) => i * T.step);
    const targetAngle = T.turnTarget ? angles[Math.floor(rand() * angles.length)] : 0;
    // the twin is always turned away from the target; others take any angle
    const twinAngles = angles.filter((a) => a % 360 !== targetAngle);
    const opts = shapes.map((s, i) => ({
      cells: s,
      angle: i === 0 ? twinAngles[Math.floor(rand() * twinAngles.length)] : angles[Math.floor(rand() * angles.length)],
    }));
    const order = shuffle(shapes.map((_, i) => i), rand);
    return {
      tier,
      cells,
      angle: targetAngle,
      options: order.map((i) => opts[i]),
      answer: order.indexOf(0),
    };
  }
}

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const tier = tierFor(spec.t);
  const prev = Math.max(1, tier - 1);
  const pTop = topShare(spec.eff, tier);
  const bl = spec.below || 0;
  const n = bl >= 3 ? 8 : spec.boss ? 12 : 10;
  const opts = { n: bl >= 2 ? 3 : 4, other: bl >= 4 };
  const trials = [];
  for (let i = 0; i < n; i++) trials.push(makeTrial(rand, rand() < pTop ? tier : prev, opts));
  return {
    ...spec,
    feats: featsFor(tier),
    tier,
    pTop,
    deadlineMs: deadlineFor(spec),
    trials,
  };
}

// ---------------------------------------------------------------- drawing
const r3 = (v) => Math.round(v * 1000) / 1000;
// radius that fits every shape of a trial at any turn (one scale for the whole trial)
export function trialRadius(trial) {
  let R = 0;
  for (const s of [trial.cells, ...trial.options.map((o) => o.cells)]) {
    const cx = s.reduce((a, c) => a + c[0] + 0.5, 0) / s.length, cy = s.reduce((a, c) => a + c[1] + 0.5, 0) / s.length;
    for (const [x, y] of s) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) R = Math.max(R, Math.hypot(x + dx - cx, y + dy - cy));
  }
  return r3(R + 0.12);
}

export function shapeSvg(cells, angle, R) {
  const cx = cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, cy = cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length;
  const body = cells.map(([x, y, h]) => `<rect class="${h ? 'tw-hollow' : 'tw-cell'}" x="${r3(x - cx + 0.06)}" y="${r3(y - cy + 0.06)}" width="0.88" height="0.88" rx="0.3"/>`).join('');
  return `<svg class="tw-svg" viewBox="${-R} ${-R} ${2 * R} ${2 * R}" aria-hidden="true"><g transform="rotate(${angle})">${body}</g></svg>`;
}

// how-to scenes: an L shape on top, four options below
const L = [[0, 0], [0, 1], [0, 2], [1, 2]];
function shapeAt(cells, x, y, angle, mirror, color) {
  const u = 9;
  const body = cells.map(([cx, cy]) => box((mirror ? -cx : cx) * u - u, cy * u - 1.5 * u, u - 1, u - 1, color, 2)).join('');
  return `<g transform="translate(${x} ${y}) rotate(${angle})">${body}</g>`;
}
function twinArt(f, mirrorStep) {
  const opts = [[90, false], [0, true], [180, false], [270, true]];
  const ans = 0;
  return svg(timer(f ? 0.55 : 0.85) + box(96, 25, 48, 48, 'var(--tile)', 10, 'var(--tile-edge)', 1.5) + shapeAt(L, 120, 49, 0, false, 'var(--tile-ink)')
    + opts.map(([a, m], i) => {
      const x = 18 + i * 54, no = mirrorStep && m;
      return box(x, 82, 48, 48, 'var(--tile)', 10, no ? 'var(--b-wrong)' : 'var(--tile-edge)', no ? 2.5 : 1.5) + shapeAt(L, x + 24, 106, a, m, 'var(--tile-ink)')
        + (no ? disc(x + 42, 88, 9, 'var(--b-wrong)') + `<path d="M${x + 38.5} 84.5l7 7m0 -7l-7 7" stroke="var(--tile)" stroke-width="2.5" stroke-linecap="round"/>` : '');
    }).join('')
    + (f ? tap(42 + ans * 54, 106) : ''));
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'twin', dayKey);

export default {
  id: ID,
  name: 'Twin Turn',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'One shape below is the top shape, only turned.', art: (f) => twinArt(f, false) },
      { text: 'Mirror images do not count. Tap the twin.', art: (f) => twinArt(f, true) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice: () => practiceOf(build(1)),
  build,
  mount(stage, spec, api) {
    let R = 1;
    return runTrials(stage, spec, api, {
      deadlineMs: spec.deadlineMs,
      prompt: () => 'Find the twin',
      renderStimulus(trial, el) {
        R = trialRadius(trial);
        el.innerHTML = `<div class="tw-target" aria-label="The shape to match">${shapeSvg(trial.cells, trial.angle, R)}</div>`;
      },
      renderPad(trial, el, choose) {
        el.classList.add('pad-grid', 'tw-pad');
        el.innerHTML = trial.options.map((o, i) => `<button class="tw-opt" data-v="${i}" aria-label="option ${i + 1}">${shapeSvg(o.cells, o.angle, R)}</button>`).join('');
        el.onclick = (e) => { const b = e.target.closest('.tw-opt'); if (b && !b.disabled) choose(+b.dataset.v, b); };
      },
      // removes one wrong option (§5.5)
      hint: { use(trial, root) {
        const b = [...root.querySelectorAll('.tw-opt')].find((x) => +x.dataset.v !== trial.answer && !x.disabled);
        if (!b) return false;
        b.disabled = true;
        b.classList.add('tw-gone');
        b.setAttribute('aria-label', 'removed');
        return true;
      } },
    });
  },
  buildDaily,
};
