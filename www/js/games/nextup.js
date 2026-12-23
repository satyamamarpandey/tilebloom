// Next Up (DESIGN-v2 §4.5): find the number that fills the gap in a sequence. Trial runner game.
import { dailyOf } from '../daily.js';
import { baseSpec, firstLevelWith, trend, E_MAX } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED, practiceOf } from './trials.js';
import { svg, txt, C, tileBox, tap, timer, goalArt } from './art.js';

const ID = 'nextup';
const TIER_T = [0.15, 0.30, 0.45, 0.60, 0.75]; // tier k+2 starts at t >= TIER_T[k]
export const NEWS = {
  2: 'Sequences can count down too.',
  3: 'Doubling, alternating and growing steps.',
  4: 'Tripling, squares and up-down steps.',
  5: 'Fibonacci-style sums and two sequences woven together.',
  6: 'Growing steps, mixed weaves and gaps in the middle.',
};

// feature keys (DESIGN-v4 §5.4): one per tier above the tier level 1 starts in
const BASE_TIER = () => tierFor(trend(1));
export const FEATS = Object.fromEntries(Object.entries(NEWS).map(([k, v]) => [`tier${k}`, v]));
export const featsFor = (tier) => Object.keys(NEWS).filter((k) => +k > BASE_TIER() && +k <= tier).map((k) => `tier${k}`);
const seqArt = (terms, opts, ans, f) => svg(timer(f ? 0.5 : 0.85)
  + terms.map((v, i) => { const x = 22 + i * 50, gap = v == null;
    return (gap && !f ? `<rect x="${x}" y="30" width="46" height="38" rx="8" fill="${C.cell}" stroke="${C.edge}" stroke-width="1.75" stroke-dasharray="4 3"/>` : tileBox(x, 30, 46, 38))
      + txt(x + 23, 49, gap ? (f ? ans : '?') : v, 17, gap && f ? C.entry : C.tileInk); }).join('')
  + opts.map((v, i) => tileBox(22 + i * 50, 88, 46, 38) + txt(45 + i * 50, 107, v, 16, C.tileInk)).join('')
  + (f && opts.length ? tap(45 + opts.indexOf(ans) * 50, 107) : ''));

const ri = (rand, a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

// Share of trials drawn from the current tier (the rest come from the tier below), 3.1.0. It climbs
// from 0.6 to 0.85 across each tier, so a tier gets harder level by level instead of staying flat
// until the next one; past the last tier (level 65 since 3.3.0) it climbs to 1.0 by level 200.
export function topShare(level, tier = tierFor(trend(level))) {
  const start = tier > 1 ? firstLevelWith(TIER_T[tier - 2]) : 1;
  if (tier <= TIER_T.length) {
    const end = firstLevelWith(TIER_T[tier - 1]);
    return +(0.6 + 0.25 * (level - start) / (end - start)).toFixed(4);
  }
  return +(0.6 + 0.4 * Math.min(1, (level - start) / Math.max(1, E_MAX - start))).toFixed(4);
}

export function tierFor(t) {
  let tier = 1;
  for (const th of TIER_T) if (t >= th) tier++;
  return tier;
}

// ------------------------------------------------------------- families
// Structural tests on a complete sequence. Each family has a fixed number of terms (4 for
// one-parameter rules, 5 for two-parameter rules, 6 for interleaved), and fits() only tries
// families whose length matches what is shown. Tests are deliberately broader than the
// generators' parameter ranges, so the uniqueness guard is conservative.
const diffs = (s) => s.slice(1).map((v, i) => v - s[i]);
const allEq = (a) => a.every((v) => v === a[0]);
const isArith = (s) => allEq(diffs(s));
const isDouble = (s) => s[0] >= 1 && s.every((v, i) => i === 0 || v === 2 * s[i - 1]);
const evens = (s) => s.filter((_, i) => i % 2 === 0);
const odds = (s) => s.filter((_, i) => i % 2 === 1);

const FAMILIES = {
  add: { len: 4, test: (s) => isArith(s) && s[1] > s[0] },
  sub: { len: 4, test: (s) => isArith(s) && s[1] < s[0] },
  mul2: { len: 4, test: isDouble },
  mul3: { len: 4, test: (s) => s[0] >= 1 && s.every((v, i) => i === 0 || v === 3 * s[i - 1]) },
  grow: { len: 4, test: (s) => diffs(s).every((d, i, a) => i === 0 || d === a[i - 1] + 1) },
  squares: {
    len: 4,
    test: (s) => { const n = Math.round(Math.sqrt(s[0])); return s.every((v, i) => v === (n + i) * (n + i)); },
  },
  alt: { len: 5, test: (s) => { const d = diffs(s); return d[0] === d[2] && d[1] === d[3] && d[0] !== d[1] && d[0] > 0 && d[1] > 0; } },
  altpm: { len: 5, test: (s) => { const d = diffs(s); return d[0] === d[2] && d[1] === d[3] && d[1] < 0 && d[0] > -d[1]; } },
  fib: { len: 5, test: (s) => s.every((v, i) => i < 2 || v === s[i - 1] + s[i - 2]) },
  mul2c: {
    len: 5,
    test: (s) => { const c = s[1] - 2 * s[0]; return c !== 0 && s.every((v, i) => i === 0 || v === 2 * s[i - 1] + c); },
  },
  growc: { len: 5, test: (s) => { const dd = diffs(diffs(s)); return allEq(dd) && dd[0] !== 0; } },
  inter: { len: 6, test: (s) => isArith(evens(s)) && isArith(odds(s)) },
  intermul: {
    len: 6,
    test: (s) => (isDouble(evens(s)) && isArith(odds(s))) || (isArith(evens(s)) && isDouble(odds(s))),
  },
};
const FAMILY_LIST = Object.values(FAMILIES);

// Every gap value in 0..999 that makes the shown terms fit at least one family.
export function fits(shownTerms, gapIndex) {
  const seq = shownTerms.slice();
  const out = [];
  for (let v = 0; v <= 999; v++) {
    seq[gapIndex] = v;
    for (const f of FAMILY_LIST) {
      if (f.len === seq.length && f.test(seq)) { out.push(v); break; }
    }
  }
  return out;
}

// ------------------------------------------------------------- generators
const run = (n, x0, step) => { const s = [x0]; for (let i = 1; i < n; i++) s.push(step(s[i - 1], i)); return s; };

const GEN = {
  // below level 1 (DESIGN-v5 §5.2): counting by 1, 2, 5 or 10 from a multiple of the step
  count: (r) => { const k = pick(r, [1, 2, 5, 10]); return ['add', run(4, k * ri(r, 0, 5), (x) => x + k)]; },
  add1: (r) => { const k = ri(r, 1, 5); return ['add', run(4, ri(r, 0, 20), (x) => x + k)]; },
  add2: (r) => { const k = ri(r, 2, 12); return ['add', run(4, ri(r, 0, 40), (x) => x + k)]; },
  sub2: (r) => { const k = ri(r, 1, 9); return ['sub', run(4, 3 * k + ri(r, 0, 40), (x) => x - k)]; },
  mul2: (r) => ['mul2', run(4, ri(r, 1, 15), (x) => 2 * x)],
  alt: (r) => { const a = ri(r, 1, 12), b = ri(r, 1, 12); return ['alt', run(5, ri(r, 0, 30), (x, i) => x + (i % 2 ? a : b))]; },
  grow: (r) => { const st = ri(r, 1, 6); return ['grow', run(4, ri(r, 0, 30), (x, i) => x + st + i - 1)]; },
  mul3: (r) => ['mul3', run(4, ri(r, 1, 12), (x) => 3 * x)],
  squares: (r) => { const n = ri(r, 1, 12); return ['squares', [0, 1, 2, 3].map((i) => (n + i) * (n + i))]; },
  altpm: (r) => {
    const a = ri(r, 3, 15), b = ri(r, 1, a - 1);
    return ['altpm', run(5, ri(r, 0, 30), (x, i) => (i % 2 ? x + a : x - b))];
  },
  fib: (r) => { const s = [ri(r, 1, 10), ri(r, 1, 15)]; while (s.length < 5) s.push(s[s.length - 1] + s[s.length - 2]); return ['fib', s]; },
  mul2c: (r) => {
    const c = ri(r, 1, 3) * (r() < 0.5 ? 1 : -1);
    return ['mul2c', run(5, Math.max(ri(r, 1, 12), Math.abs(c) + 1), (x) => 2 * x + c)];
  },
  inter: (r) => {
    const a = ri(r, 0, 30), b = ri(r, 0, 30), k1 = ri(r, 1, 9);
    let k2 = ri(r, 1, 9);
    if (k2 === k1) k2 = (k1 % 9) + 1;
    return ['inter', [0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? b + k2 * ((i - 1) / 2) : a + k1 * (i / 2)))];
  },
  growc: (r) => {
    const st = ri(r, 1, 8), c = ri(r, 2, 4);
    return ['growc', run(5, ri(r, 0, 30), (x, i) => x + st + c * (i - 1))];
  },
  intermul: (r) => {
    const a = ri(r, 1, 20), b = ri(r, 0, 40), k = ri(r, 2, 12);
    return ['intermul', [0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? b + k * ((i - 1) / 2) : a * 2 ** (i / 2)))];
  },
};
const MIDDLE_BASES = ['add2', 'sub2', 'mul2', 'alt', 'grow', 'mul3', 'squares', 'altpm', 'fib', 'mul2c', 'inter'];
const TIERS = {
  1: ['add1'],
  2: ['add2', 'sub2'],
  3: ['mul2', 'alt', 'grow'],
  4: ['mul3', 'squares', 'altpm'],
  5: ['fib', 'mul2c', 'inter'],
  6: ['growc', 'intermul', 'middle'],
};

function roll(rand, form) {
  if (form !== 'middle') {
    const [family, seq] = GEN[form](rand);
    return { family, seq, gapIndex: seq.length - 1 };
  }
  const [base, seq] = GEN[pick(rand, MIDDLE_BASES)](rand);
  return { family: 'mid-' + base, seq, gapIndex: seq.length === 4 ? 2 : ri(rand, 2, 3) };
}

function distractors(rand, terms, gapIndex, answer) {
  const vis = terms.map((v, i) => (i === gapIndex ? null : v));
  const last = vis.filter((v) => v !== null).pop();
  let lastStep = 0;
  for (let i = vis.length - 1; i > 0; i--) {
    if (vis[i] !== null && vis[i - 1] !== null) { lastStep = vis[i] - vis[i - 1]; break; }
  }
  const firstStep = vis[1] - vis[0];
  const ok = (v) => Number.isInteger(v) && v >= 0 && v <= 999 && v !== answer;
  const pool = [answer + 1, answer - 1, answer + 2, answer - 2, answer + lastStep, answer - lastStep, last + firstStep, last * 2];
  const out = shuffle([...new Set(pool.filter(ok))], rand).slice(0, 3);
  for (let k = 3; out.length < 3; k++) {
    for (const v of [answer + k, answer - k]) if (out.length < 3 && ok(v) && !out.includes(v)) out.push(v);
  }
  return out;
}

// Hint (DESIGN-v5 §5.5): the step between each pair of shown neighbours, e.g. "+3, +3, +3"
export function steps(terms) {
  const out = [];
  for (let i = 1; i < terms.length; i++) {
    if (terms[i] == null || terms[i - 1] == null) continue;
    const d = terms[i] - terms[i - 1];
    out.push(`${d >= 0 ? '+' : '−'}${Math.abs(d)}`);
  }
  return out.join(', ');
}

function makeTrial(rand, tier, nOpt = 4) {
  const form = tier === 0 ? 'count' : pick(rand, TIERS[tier]);
  for (;;) {
    const { family, seq, gapIndex } = roll(rand, form);
    if (!seq.every((v) => Number.isInteger(v) && v >= 0 && v <= 999)) continue;
    const answer = seq[gapIndex];
    const terms = seq.map((v, i) => (i === gapIndex ? null : v));
    const f = fits(terms, gapIndex);
    if (f.length !== 1 || f[0] !== answer) continue;
    const options = shuffle([answer, ...distractors(rand, seq, gapIndex, answer).slice(0, nOpt - 1)], rand);
    return { terms, gapIndex, answer, options, family };
  }
}

export default {
  id: ID,
  name: 'Next Up',
  skill: 'logic',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'The numbers follow a rule.', art: (f) => seqArt([2, 4, 6, 8], [], null, f) },
      { text: 'Tap the number that fills the gap.', art: (f) => seqArt([3, 6, null, 12], [8, 9, 10, 11], 9, f) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice() { return practiceOf(this.build(1)); },
  buildDaily(dayKey) { return dailyOf((l, sh, sd) => this.build(l, sh, sd), ID, dayKey); },
  build(level, shift = 0, seed = null) {
    const rand = mulberry32(hashString(seed ?? ID + '-' + level));
    const spec = baseSpec(ID, level, shift);
    const tier = tierFor(spec.t);
    const prev = Math.max(1, tier - 1);
    // below level 1 (DESIGN-v5 §5.2): counting by 1, 2, 5 or 10 from 1; 3 options and 8 questions from 3
    const bl = spec.below || 0;
    const n = bl >= 3 ? 8 : spec.boss ? 12 : 10;
    const trials = [];
    const pTop = topShare(spec.eff, tier);
    for (let i = 0; i < n; i++) trials.push(bl >= 1 ? makeTrial(rand, 0, bl >= 3 ? 3 : 4) : makeTrial(rand, rand() < pTop ? tier : prev));
    return {
      ...spec,
      // 3.3.0: level 1 already sits in tier 2 (with 40% tier-1 trials); nothing is new on the first level
      feats: featsFor(tier),
      tier,
      pTop,
      deadlineMs: Math.round((14 - 6 * spec.d) * 1000 * spec.ts),
      trials,
    };
  },
  mount(stage, spec, api) {
    return runTrials(stage, spec, api, {
      deadlineMs: spec.deadlineMs,
      prompt: () => 'What comes next?', // 5.2: every game has a prompt
      renderStimulus(trial, el) {
        const digits = Math.max(2, ...trial.terms.map((v) => (v == null ? 1 : String(v).length)));
        const chips = trial.terms.map((v) => (v === null
          ? '<span class="nextup-chip is-gap" aria-label="missing number">?</span>'
          : `<span class="nextup-chip">${v}</span>`)).join('');
        el.innerHTML = `<div class="nextup-q"><div class="nextup-chips n${trial.terms.length}" style="--n:${trial.terms.length};--d:${digits}">${chips}</div><div class="nextup-steps" hidden></div></div>`;
      },
      // the steps between neighbours, under the numbers
      hint: { use(trial, root) {
        const st = root.querySelector('.nextup-steps');
        if (!st) return false;
        st.textContent = `Steps: ${steps(trial.terms)}`;
        st.hidden = false;
        return true;
      } },
    });
  },
};
