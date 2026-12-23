// Missing Piece (DESIGN-v5 §6.3): logic. A 3×3 grid of picture tiles with one place empty; the rows
// (later the columns) follow rules. Tap the option that belongs in the empty place. Trial runner
// game. build(), fits(), tileSvg() and describe() are pure.
import { dailyOf } from '../daily.js';
import { baseSpec, clamp, E_MAX } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED } from './trials.js';
import { svg, box, txt, check, goalArt } from './art.js';

const ID = 'piece';
// A tile: { shape 0–5, count 1–4, fill 0–2, turn 0–3 (× 45°), size 0–2 }, or an overlay tile
// { dots: 9-bit mask, shape }. One hue only: shapes, counts, stripes and turns carry the meaning.
export const SHAPES = ['circle', 'triangle', 'square', 'pentagon', 'star', 'cross'];
export const FILLS = ['empty', 'striped', 'solid'];
export const SIZES = ['small', 'medium', 'large'];
const RANGE = { shape: [0, 5], count: [1, 4], fill: [0, 2], turn: [0, 3], size: [0, 2] };
export const ATTRS = Object.keys(RANGE);
const TURNABLE = [1, 3, 4]; // triangle, pentagon, star look different at every 45° turn
const ORDINAL = new Set(['count', 'fill', 'turn', 'size']);

// tiers (§6.3): from e
export const TIER_E = [1, 8, 20, 40, 70, 110];
export const tierOf = (e) => TIER_E.filter((x) => e >= x).length;
// seconds per grid, by tier (5.1: tighter; level 1 is e 9, tier 2)
const CLOCK = [[25, 25], [22, 20], [20, 18], [18, 16], [17, 15], [16, 14]];
export const NEWS = {
  2: 'Two rules at once now.',
  3: 'One of each: every row holds each value once.',
  4: 'Turns join in, and the gap can be anywhere in the last row.',
  5: 'Counts can add up, rules can run down the columns.',
  6: 'Dot tiles: the third is the first two laid together, shared dots removed.',
};
export const FEATS = Object.fromEntries(Object.entries(NEWS).map(([k, v]) => [`tier${k}`, v]));

const lerp = (e, lo, hi, a, b) => a + (b - a) * clamp((e - lo) / Math.max(1, hi - lo), 0, 1);
// share of grids at the level's own tier (the rest one tier below): 0.60 → 0.85 across the tier
export function topShare(e) {
  const t = tierOf(e);
  if (t === 1) return 1;
  const lo = TIER_E[t - 1], hi = t < TIER_E.length ? TIER_E[t] - 1 : E_MAX;
  return +lerp(e, lo, hi, 0.6, 0.85).toFixed(4);
}
export function deadlineFor(e) {
  const t = tierOf(e);
  const lo = TIER_E[t - 1], hi = t < TIER_E.length ? TIER_E[t] - 1 : E_MAX;
  return Math.round(lerp(e, lo, hi, CLOCK[t - 1][0], CLOCK[t - 1][1]) * 1000);
}

// ---------------------------------------------------------------- rules
const LINES = { row: [[0, 1, 2], [3, 4, 5], [6, 7, 8]], col: [[0, 3, 6], [1, 4, 7], [2, 5, 8]] };
const val = (t, attr) => (t ? t[attr] : undefined);
const setKey = (vs) => vs.slice().sort((a, b) => a - b).join(',');
// does a full line [a, b, c] follow the kind? (each: S is the set every line holds)
function lineFits(kind, vs, S) {
  const [a, b, c] = vs;
  switch (kind) {
    case 'same': return a === b && b === c;
    case 'step': return b === a + 1 && c === b + 1;
    case 'each': return new Set(vs).size === 3 && setKey(vs) === S;
    case 'sum': return a + b === c;
    case 'overlay': return (a ^ b) === c && a !== 0 && b !== 0;
  }
  return false;
}
// the set "one of each" rows share, read from the full lines that do not hold the hole
function eachSet(cells, attr, axis, hole) {
  const full = LINES[axis].filter((l) => !l.includes(hole));
  return setKey(full[0].map((i) => cells[i][attr]));
}
// Does `tile` fit the empty place of the grid? Every rule holds along its lines, and every property
// no rule governs equals the value all the other tiles share.
export function fits(trial, tile) {
  const { cells, hole, rules } = trial;
  const all = cells.map((c, i) => (i === hole ? tile : c));
  const attrs = 'dots' in cells[hole === 0 ? 1 : 0] ? ['dots', 'shape'] : ATTRS;
  if (attrs.some((a) => tile[a] === undefined)) return false;
  for (const attr of attrs) {
    const rule = rules.find((r) => r.attr === attr);
    if (!rule) {
      const other = cells.find((c, i) => i !== hole)[attr];
      if (tile[attr] !== other) return false;
      continue;
    }
    const S = rule.kind === 'each' ? eachSet(all, attr, rule.axis, hole) : null;
    for (const line of LINES[rule.axis]) if (!lineFits(rule.kind, line.map((i) => all[i][attr]), S)) return false;
  }
  return true;
}

// Every rule kind and direction the eight visible tiles allow for one property, and what each says
// goes in the gap. Used to reject grids a player could read two ways.
function predictions(cells, hole, attr) {
  const out = new Set();
  const vis = cells.filter((c, i) => i !== hole).map((c) => c[attr]);
  if (vis.every((v) => v === vis[0])) out.add(vis[0]);
  const kinds = attr === 'dots' ? ['overlay', 'same'] : ['same', 'each', ...(ORDINAL.has(attr) ? ['step'] : []), ...(attr === 'count' ? ['sum'] : [])];
  const [lo, hi] = attr === 'dots' ? [1, 511] : RANGE[attr];
  for (const axis of ['row', 'col']) for (const kind of kinds) {
    const S = kind === 'each' ? eachSet(cells, attr, axis, hole) : null;
    const others = LINES[axis].filter((l) => !l.includes(hole));
    if (!others.every((l) => lineFits(kind, l.map((i) => cells[i][attr]), S))) continue;
    const line = LINES[axis].find((l) => l.includes(hole));
    for (let v = lo; v <= hi; v++) if (lineFits(kind, line.map((i) => (i === hole ? v : cells[i][attr])), S)) out.add(v);
  }
  return out;
}

// ---------------------------------------------------------------- generator
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
// three lines of values for a rule
function linesFor(rand, kind, attr, dom) {
  switch (kind) {
    case 'same': return shuffle(dom.slice(), rand).slice(0, 3).map((v) => [v, v, v]);
    case 'step': {
      const starts = dom.filter((v) => dom.includes(v + 2));
      return [0, 1, 2].map(() => { const s = pick(rand, starts); return [s, s + 1, s + 2]; });
    }
    case 'each': {
      const S = shuffle(dom.slice(), rand).slice(0, 3);
      const rows = [0, 1, 2].map((r) => [0, 1, 2].map((c) => S[(c + r) % 3]));
      return shuffle(rows, rand);
    }
    case 'sum': {
      const all = [[1, 1, 2], [1, 2, 3], [2, 1, 3], [1, 3, 4], [3, 1, 4], [2, 2, 4]];
      return shuffle(all, rand).slice(0, 3);
    }
    case 'overlay': return [0, 1, 2].map(() => {
      for (;;) {
        const a = 1 + Math.floor(rand() * 511), b = 1 + Math.floor(rand() * 511);
        const n = (m) => { let k = 0; for (let x = m; x; x &= x - 1) k++; return k; };
        if (n(a) < 2 || n(a) > 5 || n(b) < 2 || n(b) > 5 || !(a & b) || !(a ^ b) || n(a ^ b) > 6) continue;
        return [a, b, a ^ b];
      }
    });
  }
  return null;
}
const domain = (attr, turnable) => {
  if (attr === 'dots') return [];
  if (attr === 'shape' && turnable) return TURNABLE;
  const [lo, hi] = RANGE[attr];
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
};
const KINDS = { shape: ['same', 'each'], count: ['same', 'step', 'each'], fill: ['same', 'step', 'each'], size: ['same', 'step', 'each'], turn: ['same', 'step', 'each'] };

// the rules a grid of this tier uses
function rulesFor(rand, tier, below) {
  const onlySame = below >= 5;
  const k = (attr, list) => (onlySame ? 'same' : pick(rand, list));
  if (tier === 1) { const attr = pick(rand, ['shape', 'count']); return [{ attr, kind: k(attr, KINDS[attr]), axis: 'row' }]; }
  if (tier === 2) {
    const attrs = shuffle(['shape', 'count', 'fill', 'size'], rand).slice(0, 2);
    return attrs.map((attr) => ({ attr, kind: k(attr, attr === 'shape' ? ['same'] : ['same', 'step']), axis: 'row' }));
  }
  if (tier === 3) {
    const n = rand() < 0.5 ? 2 : 3;
    const attrs = shuffle(['shape', 'count', 'fill', 'size'], rand).slice(0, n);
    return attrs.map((attr, i) => ({ attr, kind: i === 0 ? 'each' : pick(rand, KINDS[attr]), axis: 'row' }));
  }
  if (tier === 6) return [{ attr: 'dots', kind: 'overlay', axis: rand() < 0.5 ? 'row' : 'col' }, { attr: 'shape', kind: pick(rand, ['same', 'each']), axis: rand() < 0.5 ? 'row' : 'col' }];
  const axis = tier >= 5 && rand() < 0.5 ? 'col' : 'row';
  const attrs = ['turn', ...shuffle(['shape', 'count', 'fill', 'size'], rand).slice(0, 2)];
  return attrs.map((attr) => ({ attr, kind: tier >= 5 && attr === 'count' && rand() < 0.6 ? 'sum' : pick(rand, KINDS[attr]), axis }));
}

function makeTrial(rand, tier, { nOpt, below }) {
  for (let guard = 0; guard < 400; guard++) {
    const rules = rulesFor(rand, tier, below);
    const overlay = tier === 6;
    const turnable = rules.some((r) => r.attr === 'turn');
    const attrs = overlay ? ['dots', 'shape'] : ATTRS;
    const cells = Array.from({ length: 9 }, () => ({}));
    for (const attr of attrs) {
      const rule = rules.find((r) => r.attr === attr);
      if (!rule) {
        const v = attr === 'turn' ? 0 : pick(rand, domain(attr, turnable && attr === 'shape'));
        for (const c of cells) c[attr] = v;
        continue;
      }
      const lines = linesFor(rand, rule.kind, attr, domain(attr, turnable && attr === 'shape'));
      LINES[rule.axis].forEach((line, r) => line.forEach((i, k) => { cells[i][attr] = lines[r][k]; }));
    }
    // the gap: bottom right (tiers 1–3), the last row (4), anywhere (5, 6)
    const hole = tier <= 3 ? 8 : tier === 4 ? pick(rand, [6, 7, 8]) : Math.floor(rand() * 9);
    const answer = cells[hole];
    // one reading only: every rule kind that fits the eight tiles says the same thing
    if (attrs.some((a) => { const p = predictions(cells, hole, a); return p.size !== 1 || !p.has(answer[a]); })) continue;
    const wrong = wrongOptions(rand, tier, rules, answer, nOpt - 1, turnable, overlay && { plain: plainOverlay(cells, hole, rules[0]) });
    if (!wrong) continue;
    const opts = shuffle([answer, ...wrong], rand);
    const trial = { cells: cells.map((c, i) => (i === hole ? null : c)), hole, options: opts, answer: opts.indexOf(answer), rules, tier };
    return trial;
  }
  throw new Error('piece: no grid');
}

// the plain overlay (shared dots kept) when the gap is the third tile of its overlay line, else null
function plainOverlay(cells, hole, rule) {
  const line = LINES[rule.axis].find((l) => l.includes(hole));
  if (line[2] !== hole) return null;
  return { ...cells[hole], dots: cells[line[0]].dots | cells[line[1]].dots };
}
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
function wrongOptions(rand, tier, rules, answer, n, turnable, overlay) {
  const out = [];
  const add = (t) => { if (!same(t, answer) && !out.some((o) => same(o, t))) out.push(t); };
  if (overlay) {
    // the plain overlay (shared dots kept) is one of the wrong ones when the gap ends a line; the
    // others differ from the answer in one property (one dot more or less, or the shape)
    if (overlay.plain) add(overlay.plain);
    const cand = [];
    for (let b = 0; b < 9; b++) cand.push({ ...answer, dots: answer.dots ^ (1 << b) });
    for (const s of SHAPES.keys()) cand.push({ ...answer, shape: s });
    for (const t of shuffle(cand, rand)) { if (out.length >= n) break; if (t.dots) add(t); }
    return out.length === n ? out : null;
  }
  const ruled = rules.map((r) => r.attr);
  const attrsToChange = tier <= 3 ? ruled : ATTRS.filter((a) => a !== 'turn' || turnable);
  const cand = [];
  for (const a of attrsToChange) for (const v of domain(a, turnable && a === 'shape')) if (v !== answer[a]) cand.push({ ...answer, [a]: v });
  for (const t of shuffle(cand, rand)) { add(t); if (out.length === n) break; }
  return out.length === n ? out : null;
}

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const e = spec.eff;
  const tier = tierOf(e);
  const pTop = topShare(e);
  const bl = spec.below || 0;
  const n = bl >= 3 ? 6 : spec.boss ? 10 : 8;
  const nOpt = bl >= 2 ? 3 : tier === 1 ? 4 : 6;
  const trials = [];
  for (let i = 0; i < n; i++) {
    const t = rand() < pTop ? tier : Math.max(1, tier - 1);
    trials.push(makeTrial(rand, t, { nOpt, below: bl }));
  }
  return {
    ...spec,
    feats: Object.keys(NEWS).filter((k) => +k <= tier && +k > 1).map((k) => `tier${k}`),
    tier, pTop, nOpt,
    deadlineMs: deadlineFor(e),
    trials,
  };
}

// ---------------------------------------------------------------- drawing and words
const r1 = (v) => Math.round(v * 10) / 10;
function shapePath(s, cx, cy, r) {
  const poly = (n, start, rr = r) => Array.from({ length: n }, (_, k) => { const a = start + (k * 2 * Math.PI) / n; return `${r1(cx + rr * Math.cos(a))},${r1(cy + rr * Math.sin(a))}`; }).join(' ');
  switch (s) {
    case 0: return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.9)}"/>`;
    case 1: return `<polygon points="${poly(3, -Math.PI / 2)}"/>`;
    case 2: return `<rect x="${r1(cx - r * 0.8)}" y="${r1(cy - r * 0.8)}" width="${r1(r * 1.6)}" height="${r1(r * 1.6)}"/>`;
    case 3: return `<polygon points="${poly(5, -Math.PI / 2)}"/>`;
    case 4: {
      const pts = Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = (k % 2 ? 0.5 : 1.12) * r; return `${r1(cx + rr * Math.cos(a))},${r1(cy + rr * Math.sin(a))}`; });
      return `<polygon points="${pts.join(' ')}"/>`;
    }
    case 5: { const w = r * 0.36; return `<polygon points="${[[-w, -r], [w, -r], [w, -w], [r, -w], [r, w], [w, w], [w, r], [-w, r], [-w, w], [-r, w], [-r, -w], [-w, -w]].map(([x, y]) => `${r1(cx + x)},${r1(cy + y)}`).join(' ')}"/>`; }
  }
  return '';
}
const SLOTS = { 1: [[50, 50]], 2: [[28, 50], [72, 50]], 3: [[50, 28], [28, 70], [72, 70]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]] };
const HATCH = '<defs><pattern id="pc-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.2" height="7" fill="currentColor"/></pattern></defs>';
// a tile as an SVG (100×100), drawn in currentColor
export function tileSvg(t) {
  if (!t) return '';
  if ('dots' in t) {
    let s = '';
    for (let k = 0; k < 9; k++) {
      const cx = 22 + (k % 3) * 28, cy = 22 + Math.floor(k / 3) * 28;
      s += t.dots & (1 << k) ? `<g class="pc-on">${shapePath(t.shape, cx, cy, 11)}</g>` : `<circle class="pc-off" cx="${cx}" cy="${cy}" r="3"/>`;
    }
    return `<svg class="pc-svg" viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">${s}</svg>`;
  }
  const r = (t.count === 1 ? 30 : 19) * [0.6, 0.8, 1][t.size];
  const fill = t.fill === 0 ? 'none' : t.fill === 1 ? 'url(#pc-hatch)' : 'currentColor';
  const body = SLOTS[t.count].map(([x, y]) => `<g transform="rotate(${t.turn * 45} ${x} ${y})">${shapePath(t.shape, x, y, r)}</g>`).join('');
  return `<svg class="pc-svg" viewBox="0 0 100 100" aria-hidden="true">${t.fill === 1 ? HATCH : ''}<g fill="${fill}" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round">${body}</g></svg>`;
}
const PLURAL = ['circles', 'triangles', 'squares', 'pentagons', 'stars', 'crosses'];
const DOT_NAMES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
export function describe(t) {
  if (!t) return 'empty';
  if ('dots' in t) return `${PLURAL[t.shape]} at ${DOT_NAMES.filter((_, k) => t.dots & (1 << k)).join(', ')}`;
  const name = t.count === 1 ? SHAPES[t.shape] : PLURAL[t.shape];
  return `${t.count} ${FILLS[t.fill]} ${name}, ${SIZES[t.size]}${t.turn ? `, turned ${t.turn * 45}°` : ''}`;
}
const STEP_WORDS = { count: 'The count goes up by one', turn: 'Each one turns a bit more', fill: 'Each one is a bit fuller', size: 'Each one is a bit bigger' };
const RULE_WORDS = {
  same: (a) => `Same ${a} along each row`,
  step: (a) => STEP_WORDS[a],
  each: (a) => `One of each ${a} in a row`,
  sum: () => 'The first two counts add up',
  overlay: () => 'Lay two together, shared dots go',
};
export const ruleWords = (r) => RULE_WORDS[r.kind](r.attr).replace(/\brow\b/, r.axis === 'col' ? 'column' : 'row');
// the rule a mistake broke: the first rule on a property where the chosen tile differs from the answer
// (a timeout, or no such rule, names the first rule; a property no rule governs is the same everywhere)
export function mistakeWords(trial, chosen = null) {
  const ans = trial.options[trial.answer], o = chosen == null ? null : trial.options[chosen];
  const diff = o ? Object.keys(ans).filter((k) => o[k] !== ans[k]) : [];
  const rule = trial.rules.find((r) => diff.includes(r.attr)) || (diff.length ? null : trial.rules[0]);
  return rule ? ruleWords(rule) : `Every tile has the same ${diff[0]}`;
}

// Today's 5 puzzles (DESIGN-v5 §3.1): Sunday's Today's Mix puzzle
export const buildDaily = (dayKey) => dailyOf(build, ID, dayKey);

// how-to scenes: a 3×3 of counts going up, gap bottom right
function pieceArt(f, step) {
  const t = (count) => ({ shape: 1, count, fill: 2, turn: 0, size: 1 });
  const tile = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k})" color="var(--tile-ink)" fill="currentColor">${tileSvg(t(c)).replace(/<\/?svg[^>]*>/g, '')}</g>`;
  let s = box(18, 8, 120, 124, 'var(--tile)', 8);
  for (let i = 0; i < 9; i++) {
    const x = 18 + (i % 3) * 40, y = 8 + Math.floor(i / 3) * 41.3;
    if (i !== 8 || (step === 2 && f)) s += tile(x + 3, y + 3.5, 0.34, (i % 3) + 1);
  }
  s += `<path d="M58 8v124M98 8v124M18 49.3h120M18 90.7h120" stroke="var(--b-grid)" stroke-width="1"/>` + box(18, 8, 120, 124, 'none', 8, 'var(--b-edge)', 1.5);
  if (!(step === 2 && f)) s += `<rect x="102" y="95" width="32" height="33" rx="5" fill="none" stroke="var(--b-edge)" stroke-width="1.5" stroke-dasharray="4 3"/>` + txt(118, 112, '?', 22, 'var(--tile-ink)', 600);
  [2, 3, 1].forEach((c, k) => {
    const y = 8 + k * 43, on = step === 2 && f && c === 3;
    s += box(162, y, 58, 38, 'var(--tile)', 8, on ? 'var(--b-right)' : 'var(--tile-edge)', on ? 3 : 1.5) + tile(on ? 164 : 174, y + 2, 0.34, c);
    if (on) s += check(204, y + 19, 'var(--b-right)');
  });
  return svg(s);
}

export default {
  id: ID,
  name: 'Missing Piece',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Eight tiles follow a rule. One is missing.', art: (f) => pieceArt(f, 1) },
      { text: 'Tap the tile that completes the pattern.', art: (f) => pieceArt(f, 2) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes') },
    ],
  },
  feats: FEATS,
  practice: () => { const s = build(1); return { ...s, level: 1, boss: false, practice: true, untimed: true, feats: [], trials: s.trials.slice(0, 3) }; },
  build,
  buildDaily,
  mount(stage, spec, api) {
    return runTrials(stage, spec, api, {
      deadlineMs: spec.deadlineMs,
      missMs: 2000,
      prompt: () => 'Which tile fits?',
      renderStimulus(trial, el) {
        el.innerHTML = `<div class="pc-grid" role="img" aria-label="${trial.cells.map((c, i) => (i === trial.hole ? 'gap' : describe(c))).join('; ')}">${trial.cells.map((c, i) => `<div class="pc-cell${i === trial.hole ? ' pc-hole' : ''}">${i === trial.hole ? '<span class="pc-q">?</span>' : tileSvg(c)}</div>`).join('')}</div>`;
        const title = document.getElementById('p-prompt');
        if (title) title.style.minHeight = '';
      },
      renderPad(trial, el, choose) {
        el.classList.add('pad-grid', 'pc-pad', `pc-n${trial.options.length}`);
        el.innerHTML = trial.options.map((o, i) => `<button class="pc-opt" data-v="${i}" aria-label="${describe(o)}">${tileSvg(o)}</button>`).join('');
        el.onclick = (e) => { const b = e.target.closest('.pc-opt'); if (b && !b.disabled) choose(+b.dataset.v, b); };
      },
      // after a mistake: ring the right tile and name the rule in the title (§6.3: the game teaches)
      onMiss(trial, root) {
        const a = root.querySelector(`.pc-opt[data-v="${trial.answer}"]`);
        if (a) a.classList.add('is-answer');
        const bad = root.querySelector('.pc-opt.is-bad'), words = mistakeWords(trial, bad ? +bad.dataset.v : null);
        // in the title's place and at its height: nothing covers the pattern and nothing moves
        const title = document.getElementById('p-prompt');
        if (title) title.style.minHeight = `${title.offsetHeight}px`;
        api.setPrompt(`<span class="pc-rule">${words}</span>`);
        if (api.say) api.say(words);
      },
      // removes two wrong options (§5.5)
      hint: { use(trial, root) {
        const wrong = [...root.querySelectorAll('.pc-opt')].filter((b) => +b.dataset.v !== trial.answer && !b.disabled).slice(0, 2);
        if (!wrong.length) return false;
        for (const b of wrong) { b.disabled = true; b.classList.add('pc-gone'); b.setAttribute('aria-label', 'removed'); }
        return true;
      } },
    });
  },
};
