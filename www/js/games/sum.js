// Sum Sprint (DESIGN-v2 §4.3): solve the sum before the bar runs out. Trial runner game.
import { baseSpec, firstLevelWith, trend, easeSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL } from './trials.js';

const ID = 'sum';
const PLUS = '+', MINUS = '−', TIMES = '×', DIV = '÷';
const TIER_T = [0.15, 0.30, 0.45, 0.60, 0.75]; // tier k+2 starts at t >= TIER_T[k]
const NEWS = {
  2: 'Subtraction joins in.',
  3: 'Two-digit sums and small times tables.',
  4: 'The full times table and two-digit sums.',
  5: 'Three-number sums and division.',
  6: 'Mixed operations and missing numbers.',
};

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
  return +(0.6 + 0.4 * Math.min(1, (level - start) / Math.max(1, 200 - start))).toFixed(4);
}

export function tierFor(t) {
  let tier = 1;
  for (const th of TIER_T) if (t >= th) tier++;
  return tier;
}

// Each form returns { text, answer, alt } where alt is the same operands under the
// neighbouring operator (+ -> -, - -> +, x -> +, / -> -), used as a distractor.
const add = (a, b) => ({ text: `${a} ${PLUS} ${b} = ?`, answer: a + b, alt: a - b });
const sub = (a, b) => ({ text: `${a} ${MINUS} ${b} = ?`, answer: a - b, alt: a + b });
const addOrSub = (rand, a, b) => (rand() < 0.5 ? add(a, b) : sub(Math.max(a, b), Math.min(a, b)));

const FORMS = {
  1: [(r) => add(ri(r, 1, 9), ri(r, 1, 9))],
  2: [
    (r) => add(ri(r, 2, 20), ri(r, 2, 20)),
    (r) => { const a = ri(r, 2, 20), b = ri(r, 2, 20); return sub(Math.max(a, b), Math.min(a, b)); },
  ],
  3: [
    (r) => {
      for (;;) {
        const a = ri(r, 10, 99), b = r() < 0.5 ? ri(r, 2, 9) : ri(r, 10, 99);
        const p = r() < 0.5 ? add(a, b) : sub(a, b);
        if (p.answer >= 0 && p.answer <= 99) return p;
      }
    },
    (r) => { const a = ri(r, 2, 5), b = ri(r, 2, 9); return { text: `${a} ${TIMES} ${b} = ?`, answer: a * b, alt: a + b }; },
  ],
  4: [
    (r) => { const a = ri(r, 2, 9), b = ri(r, 2, 9); return { text: `${a} ${TIMES} ${b} = ?`, answer: a * b, alt: a + b }; },
    (r) => addOrSub(r, ri(r, 10, 99), ri(r, 10, 99)),
  ],
  5: [
    (r) => {
      for (;;) {
        const a = ri(r, 10, 60), b = ri(r, 10, 60), c = ri(r, 2, 30);
        if (a + b - c >= 0) return { text: `${a} ${PLUS} ${b} ${MINUS} ${c} = ?`, answer: a + b - c, alt: a + b + c };
      }
    },
    (r) => { const a = ri(r, 2, 12), b = ri(r, 2, 12); return { text: `${a} ${TIMES} ${b} = ?`, answer: a * b, alt: a + b }; },
    (r) => { const b = ri(r, 2, 12), q = ri(r, 2, 12), a = b * q; return { text: `${a} ${DIV} ${b} = ?`, answer: q, alt: a - b }; },
  ],
  6: [
    (r) => {
      for (;;) {
        const a = ri(r, 2, 12), b = ri(r, 2, 12), c = ri(r, 1, 20);
        if (r() < 0.5) return { text: `${a} ${TIMES} ${b} ${PLUS} ${c} = ?`, answer: a * b + c, alt: a * b - c };
        if (a * b - c >= 0) return { text: `${a} ${TIMES} ${b} ${MINUS} ${c} = ?`, answer: a * b - c, alt: a * b + c };
      }
    },
    (r) => { const a = ri(r, 12, 39), c = ri(r, 3, 9); return { text: `${a} ${TIMES} ${c} = ?`, answer: a * c, alt: a + c }; },
    (r) => {
      if (r() < 0.5) {
        const x = ri(r, 2, 12), b = ri(r, 2, 12), c = x * b;
        return { text: `? ${TIMES} ${b} = ${c}`, answer: x, alt: c - b };
      }
      const a = ri(r, 20, 99), x = ri(r, 2, Math.min(a, 60)), c = a - x;
      return { text: `${a} ${MINUS} ? = ${c}`, answer: x, alt: a + c };
    },
  ],
};

const swapDigits = (n) => +String(n).split('').reverse().join('');

function distractors(rand, answer, alt) {
  const ok = (v) => Number.isInteger(v) && v >= 0 && v <= 999 && v !== answer;
  const pool = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, swapDigits(answer), alt];
  const cand = shuffle([...new Set(pool.filter(ok))], rand);
  const out = cand.slice(0, 3);
  for (let k = 3; out.length < 3; k++) {
    for (const v of [answer + k, answer - k]) if (out.length < 3 && ok(v) && !out.includes(v)) out.push(v);
  }
  return out;
}

function makeTrial(rand, tier) {
  const p = pick(rand, FORMS[tier])(rand);
  const options = shuffle([p.answer, ...distractors(rand, p.answer, p.alt)], rand);
  return { text: p.text, answer: p.answer, options };
}

// Independent evaluator for a trial's text ("17 + 8 = ?", "? × 7 = 56", "45 − ? = 12").
export function evaluate(text) {
  const norm = String(text).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const [lhs, rhs] = norm.split('=').map((s) => s.trim());
  const calc = (expr) => {
    const tok = expr.match(/\d+|[-+*/]/g);
    if (!tok) return NaN;
    const terms = [];
    let sign = 1, cur = +tok[0];
    for (let i = 1; i < tok.length; i += 2) {
      const op = tok[i], v = +tok[i + 1];
      if (op === '*') cur *= v;
      else if (op === '/') cur /= v;
      else { terms.push(sign * cur); sign = op === '+' ? 1 : -1; cur = v; }
    }
    terms.push(sign * cur);
    const s = terms.reduce((a, b) => a + b, 0);
    return Number.isInteger(s) ? s : NaN;
  };
  if (rhs === '?') return calc(lhs);
  for (let x = 0; x <= 999; x++) if (calc(lhs.replace('?', String(x))) === +rhs) return x;
  return NaN;
}

export default {
  id: ID,
  name: 'Sum Sprint',
  skill: 'speed',
  icon: ICONS[ID],
  rules: ['Solve the sum.', 'Tap the right answer before the bar runs out.', 'Three slips and the level ends.'],
  goal: GOAL,
  ease: (spec) => easeSpec(spec),
  build(level) {
    const rand = mulberry32(hashString(ID + '-' + level));
    const spec = baseSpec(ID, level);
    const tier = tierFor(spec.t);
    const prev = Math.max(1, tier - 1);
    const n = spec.boss ? 25 : 20;
    const trials = [];
    const pTop = topShare(level, tier);
    for (let i = 0; i < n; i++) trials.push(makeTrial(rand, rand() < pTop ? tier : prev));
    const first = tier > 1 ? firstLevelWith(TIER_T[tier - 2]) : 0;
    return {
      ...spec,
      // 3.3.0: level 1 already sits in tier 2 (with 40% tier-1 trials); nothing is new on the first level
      news: level === first && level > 1 ? NEWS[tier] : null,
      tier,
      pTop,
      deadlineMs: Math.round((6.0 - 2.5 * spec.d) * 1000 * spec.ts),
      trials,
    };
  },
  mount(stage, spec, api) {
    return runTrials(stage, spec, api, {
      deadlineMs: spec.deadlineMs,
      renderStimulus(trial, el) {
        const html = trial.text.replace(/\?/, '<span class="sum-q">?</span>');
        el.innerHTML = `<div class="sum-card" style="--len:${trial.text.length}"><span class="sum-expr">${html}</span></div>`;
      },
    });
  },
};
