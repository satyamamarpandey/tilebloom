// Math Rush (was Sum Sprint; DESIGN-v2 §4.3, DESIGN-v4 §6.3): one problem at a time, four answer
// buttons (or a number pad for typed answers), 3 lives, a deadline per problem. All four operations
// arrive early, deeper problem types later. Answers are whole numbers ≥ 0; division is always exact.
// Trial runner game; build() is pure. The id, CSS prefix and save key stay `sum`.
import { dailyOf } from '../daily.js';
import { baseSpec, clamp, curve, trend, timeScale, E_MAX } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED } from './trials.js';
import { renderNumpad } from './numpad.js';
import { svg, txt, box, tap, timer, goalArt } from './art.js';

const ID = 'sum';
export const OFFSET = 7; // d = curve(eff + 7)
const PLUS = '+', MINUS = '−', TIMES = '×', DIV = '÷';
export const SIGNS = [PLUS, MINUS, TIMES, DIV];
// tier k starts at effective level TIER_E[k - 1]
export const TIER_E = [1, 4, 8, 15, 25, 40, 60, 80, 120];
export const tierFor = (e) => TIER_E.reduce((k, from, i) => (e >= from ? i + 1 : k), 1);
const TIER_FEATS = { 2: ['mul'], 3: ['div'], 4: ['table'], 5: ['missing'], 6: ['twostep', 'sign'], 7: ['order'], 8: ['typed'], 9: ['percent'] };
export const FEATS = {
  mul: 'Multiplication joins in.',
  div: 'Division joins in.',
  table: 'The full times table.',
  missing: 'Find the missing number.',
  twostep: 'Two steps in one.',
  sign: 'Which sign? Tap the sign that makes it true.',
  order: 'Mind the order: × and ÷ before + and −.',
  typed: 'Type the answer on the number pad.',
  percent: 'Percent and three steps.',
};
export const featsFor = (tier) => Object.keys(TIER_FEATS).filter((k) => +k <= tier).flatMap((k) => TIER_FEATS[k]);

const ri = (rand, a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

// Share of problems from the level's tier (the rest from the tier below): 0.60 → 0.85 across a
// tier, then up to 1.0 by level 200 in the last tier.
export function topShare(e, tier = tierFor(e)) {
  const start = TIER_E[tier - 1];
  if (tier < TIER_E.length) return +(0.6 + 0.25 * clamp((e - start) / (TIER_E[tier] - start), 0, 1)).toFixed(4);
  return +(0.6 + 0.4 * clamp((e - start) / Math.max(1, E_MAX - start), 0, 1)).toFixed(4);
}

// ---------------------------------------------------------------- problem forms
// Each returns { text, answer, alt, steps } (steps: 1 plain, 2 two-step, 3 three-step or order of
// operations); alt is a plausible wrong answer (the neighbouring operation or left-to-right result).
const P = (text, answer, alt, steps = 1) => ({ text: `${text} = ?`, answer, alt, steps });
const add = (a, b) => P(`${a} ${PLUS} ${b}`, a + b, Math.abs(a - b));
const sub = (a, b) => P(`${a} ${MINUS} ${b}`, a - b, a + b);
const mul = (a, b) => P(`${a} ${TIMES} ${b}`, a * b, a + b);
const div = (b, q) => P(`${b * q} ${DIV} ${b}`, q, b * q - b);
const noCarry = (a, b) => (a % 10) + (b % 10) < 10;
const noBorrow = (a, b) => a % 10 >= b % 10;
function gcd(a, b) { return b ? gcd(b, a % b) : a; }

const FORMS = {
  // below level 1 (DESIGN-v5 §5.2): + and − within 10
  0: [
    (r) => { const a = ri(r, 1, 8), b = ri(r, 1, 10 - a); return add(a, b); },
    (r) => { const a = ri(r, 3, 10), b = ri(r, 1, a - 1); return sub(a, b); },
  ],
  1: [
    (r) => { const a = ri(r, 1, 12), b = ri(r, 1, 20 - a); return add(a, b); },
    (r) => { const a = ri(r, 5, 20), b = ri(r, 1, a); return sub(a, b); },
  ],
  2: [(r) => { const a = pick(r, [2, 3, 4, 5, 10]), b = ri(r, 1, 10); return r() < 0.5 ? mul(a, b) : mul(b, a); }],
  3: [
    (r) => div(pick(r, [2, 3, 4, 5, 10]), ri(r, 1, 10)),
    (r) => { for (;;) { const a = ri(r, 11, 89), b = ri(r, 11, 89); if (r() < 0.5) { if (noCarry(a, b) && a + b < 100) return add(a, b); } else if (a > b && noBorrow(a, b)) return sub(a, b); } },
  ],
  4: [
    (r) => mul(ri(r, 2, 9), ri(r, 2, 9)),
    (r) => div(ri(r, 2, 9), ri(r, 2, 9)),
    (r) => { for (;;) { const a = ri(r, 15, 89), b = ri(r, 12, 79); if (r() < 0.5) { if (!noCarry(a, b) && a + b < 160) return add(a, b); } else if (a > b && !noBorrow(a, b)) return sub(a, b); } },
  ],
  5: [
    (r) => { const x = ri(r, 2, 12), b = ri(r, 2, 12); return { text: `? ${TIMES} ${b} = ${x * b}`, answer: x, alt: x * b - b, steps: 1 }; },
    (r) => { const a = ri(r, 20, 99), x = ri(r, 2, a - 1); return { text: `${a} ${MINUS} ? = ${a - x}`, answer: x, alt: a + (a - x), steps: 1 }; },
    (r) => { const b = ri(r, 2, 9), q = ri(r, 2, 9); return { text: `? ${DIV} ${b} = ${q}`, answer: b * q, alt: b + q, steps: 1 }; },
    (r) => mul(ri(r, 2, 12), ri(r, 2, 12)),
  ],
  6: [
    (r) => { for (;;) { const a = ri(r, 2, 9), b = ri(r, 2, 9), c = ri(r, 1, 20); if (r() < 0.5) return P(`${a} ${TIMES} ${b} ${PLUS} ${c}`, a * b + c, a * (b + c), 2); if (a * b - c >= 0) return P(`${a} ${TIMES} ${b} ${MINUS} ${c}`, a * b - c, a * b + c, 2); } },
    (r) => { for (;;) { const a = ri(r, 10, 60), b = ri(r, 5, 40), c = ri(r, 2, 30); if (a + b - c >= 0) return P(`${a} ${PLUS} ${b} ${MINUS} ${c}`, a + b - c, a + b + c, 2); } },
    (r) => signTrial(r),
  ],
  7: [
    (r) => { const a = ri(r, 2, 20), b = ri(r, 2, 9), c = ri(r, 2, 9); return P(`${a} ${PLUS} ${b} ${TIMES} ${c}`, a + b * c, (a + b) * c, 3); },
    (r) => { const a = ri(r, 2, 9), b = ri(r, 2, 9), c = ri(r, 2, 9); return P(`(${a} ${PLUS} ${b}) ${TIMES} ${c}`, (a + b) * c, a + b * c, 3); },
    (r) => mul(ri(r, 12, 49), ri(r, 3, 9)),
  ],
  8: [
    (r) => div(ri(r, 3, 9), ri(r, 12, 99)),
    (r) => { const n = ri(r, 4, 15); return { text: `${n}² = ?`, answer: n * n, alt: 2 * n, steps: 1 }; },
    (r) => { for (;;) { const a = ri(r, 20, 60), b = ri(r, 2, 9), c = ri(r, 2, 9); if (a - b * c >= 0) return P(`${a} ${MINUS} ${b} ${TIMES} ${c}`, a - b * c, (a - b) * c, 3); } },
  ],
  9: [
    (r) => {
      for (;;) {
        const a = ri(r, 3, 12), b = ri(r, 3, 12), d = ri(r, 2, 9), c = d * ri(r, 2, 9);
        const v = a * b - c / d, ltr = (a * b - c) / d;
        if (v >= 0) return P(`${a} ${TIMES} ${b} ${MINUS} ${c} ${DIV} ${d}`, v, Number.isInteger(ltr) && ltr >= 0 ? ltr : v + 10, 3);
      }
    },
    (r) => {
      const p = pick(r, [10, 20, 25, 50]), step = 100 / gcd(p, 100), n = step * ri(r, 1, Math.floor(400 / step));
      return { text: `${p}% of ${n} = ?`, answer: (p * n) / 100, alt: n - (p * n) / 100, steps: 1 };
    },
  ],
};

// "Which sign?": a ? b = c with exactly one of + − × ÷ that works.
export function signWorks(a, b, c) {
  return SIGNS.filter((s) => (s === PLUS ? a + b === c : s === MINUS ? a - b === c : s === TIMES ? a * b === c : b !== 0 && a % b === 0 && a / b === c));
}
function signTrial(r) {
  for (;;) {
    const s = pick(r, SIGNS);
    let a = ri(r, 2, 12), b = ri(r, 2, 12);
    if (s === MINUS && a < b) [a, b] = [b, a];
    if (s === DIV) a *= b;
    const c = s === PLUS ? a + b : s === MINUS ? a - b : s === TIMES ? a * b : a / b;
    if (signWorks(a, b, c).length === 1) return { text: `${a} ? ${b} = ${c}`, answer: s, sign: true, steps: 1, options: SIGNS.slice(), a, b, c };
  }
}

const swapDigits = (n) => +String(n).split('').reverse().join('');
function distractors(rand, answer, alt) {
  const ok = (v) => Number.isInteger(v) && v >= 0 && v <= 9999 && v !== answer;
  const pool = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, swapDigits(answer)];
  const out = ok(alt) ? [alt] : []; // the neighbouring operation / left-to-right result is always offered
  for (const v of shuffle([...new Set(pool.filter(ok))], rand)) if (out.length < 3 && !out.includes(v)) out.push(v);
  for (let k = 3; out.length < 3; k++) for (const v of [answer + k, answer - k]) if (out.length < 3 && ok(v) && !out.includes(v)) out.push(v);
  return out;
}

export function makeTrial(rand, tier, typed = false) {
  const p = pick(rand, FORMS[tier])(rand);
  if (p.sign) return { text: p.text, answer: p.answer, sign: true, steps: 1, tier, typed: false, options: p.options, a: p.a, b: p.b, c: p.c };
  const options = typed ? null : shuffle([p.answer, ...distractors(rand, p.answer, p.alt)], rand);
  return { text: p.text, answer: p.answer, steps: p.steps, tier, typed: !!typed, alt: p.alt, options };
}

export const baseDeadline = (spec) => Math.round((6.0 - 2.5 * spec.d) * 1000 * spec.ts);
export const deadlineOf = (tr, base) => Math.round(base * (tr.steps >= 3 ? 1.7 : tr.steps === 2 ? 1.35 : 1) + (tr.typed ? 2500 : 0));

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const b0 = baseSpec(ID, level, shift);
  const e = b0.eff;
  const spec = { ...b0, d: curve(e + OFFSET), t: trend(e + OFFSET), ts: timeScale(e + OFFSET) };
  const tier = tierFor(e);
  const prev = Math.max(1, tier - 1);
  // below level 1 (DESIGN-v5 §5.2): tier 1 only from 1, 16 questions from 2, within 10 from 3,
  // 3 buttons from 4, 12 questions from 5
  const bl = b0.below || 0;
  const n = bl >= 5 ? 12 : bl >= 2 ? 16 : spec.boss ? 25 : 20;
  const pTop = topShare(e, tier);
  const typedFrom = tier >= 9 ? Math.floor(n / 2) : tier >= 8 ? n - 5 : n;
  const trials = [];
  for (let i = 0; i < n; i++) {
    const tt = bl >= 3 ? 0 : bl >= 1 ? 1 : rand() < pTop ? tier : prev;
    let tr = makeTrial(rand, tt, i >= typedFrom);
    while (tr.sign && i >= typedFrom) tr = makeTrial(rand, tt, true); // a typed slot never asks for a sign
    if (bl >= 4 && tr.options) {
      // 3 buttons: the answer, the plausible neighbour (alt) when offered, and one more
      const wrong = tr.options.filter((v) => v !== tr.answer);
      const keep = new Set([tr.answer, ...(wrong.includes(tr.alt) ? [tr.alt] : []), ...wrong.filter((v) => v !== tr.alt)].slice(0, 3));
      tr.options = tr.options.filter((v) => keep.has(v));
    }
    trials.push(tr);
  }
  const base = baseDeadline(spec);
  for (const tr of trials) tr.deadlineMs = deadlineOf(tr, base);
  return { ...spec, feats: featsFor(tier), tier, pTop, deadlineMs: base, trials };
}

// Practice (DESIGN-v4 §4.4): three sums, no clock.
export function practice() {
  const rand = mulberry32(hashString('sum-practice'));
  const spec = build(1);
  const trials = [[3, 4], [5, 2], [6, 3]].map(([a, b]) => {
    const p = add(a, b);
    return { text: p.text, answer: p.answer, steps: 1, tier: 1, typed: false, options: shuffle([p.answer, ...distractors(rand, p.answer, p.alt)], rand), deadlineMs: spec.deadlineMs };
  });
  return { ...spec, level: 1, boss: false, practice: true, untimed: true, feats: [], trials };
}

// ---------------------------------------------------------------- independent checker
// Evaluates "17 + 8 = ?", "? × 7 = 56", "(8 + 4) × 6 = ?", "25% of 240 = ?", "13² = ?" with
// brackets and the usual precedence. For a "?" on the left it searches 0..9999.
export function evaluate(text) {
  const norm = String(text).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
    .replace(/(\d+)%\s*of\s*/g, '$1/100*').replace(/²/g, '^2');
  const [lhs, rhs] = norm.split('=').map((s) => s.trim());
  const calc = (expr) => {
    const tok = expr.match(/\d+|[-+*/^()]/g);
    if (!tok) return NaN;
    let i = 0;
    const atom = () => {
      const t = tok[i++];
      if (t === '(') { const v = sum(); i++; return v; }
      return +t;
    };
    const pow = () => { let v = atom(); while (tok[i] === '^') { i++; v **= atom(); } return v; };
    const prod = () => { let v = pow(); while (tok[i] === '*' || tok[i] === '/') { const op = tok[i++]; const w = pow(); v = op === '*' ? v * w : v / w; } return v; };
    const sum = () => { let v = prod(); while (tok[i] === '+' || tok[i] === '-') { const op = tok[i++]; const w = prod(); v = op === '+' ? v + w : v - w; } return v; };
    const v = sum();
    return i === tok.length && Number.isFinite(v) && Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : NaN;
  };
  if (rhs === '?') return calc(lhs);
  for (let x = 0; x <= 9999; x++) if (calc(lhs.replace('?', String(x))) === +rhs) return x;
  return NaN;
}

// ---------------------------------------------------------------- how-to scenes
const opts4 = (vals, ans, f, y = 92) => vals.map((v, i) => box(24 + i * 50, y, 44, 36, 'rgba(255,255,255,.14)', 10) + txt(46 + i * 50, y + 18, v, 16)).join('')
  + (f ? tap(46 + vals.indexOf(ans) * 50, y + 18) : '');
const card = (s) => box(50, 26, 140, 48, '#fffaf0', 12) + txt(120, 50, s, 22, '#2b2b2b', 800);
const sumArt = (expr, vals, ans) => (f) => svg(timer(f ? 0.55 : 0.85) + card(expr) + opts4(vals, ans, f));

function mount(stage, spec, api) {
  let typed = '';
  let qEl = null;
  const showTyped = () => { if (qEl) { qEl.textContent = typed || '?'; qEl.classList.toggle('sum-typing', !!typed); } };
  const handle = runTrials(stage, spec, api, {
    deadlineMs: spec.deadlineMs,
    deadlineFor: (tr) => tr.deadlineMs || spec.deadlineMs,
    renderStimulus(trial, el) {
      typed = '';
      const cls = trial.sign ? 'sum-q sum-sign' : 'sum-q';
      const html = trial.text.replace(/\?/, `<span class="${cls}">?</span>`);
      el.innerHTML = `<div class="sum-card" style="--len:${trial.text.length}"><span class="sum-expr">${html}</span></div>`;
      qEl = el.querySelector('.sum-q');
    },
    renderPad(trial, el, choose) {
      if (trial.typed) {
        renderNumpad(el, {
          onDigit: (dg) => { if (typed.length < 5) { typed = typed === '0' ? dg : typed + dg; showTyped(); } },
          onDelete: () => { typed = typed.slice(0, -1); showTyped(); },
          onOk: (btn) => { if (typed !== '') choose(+typed, btn); },
        });
        return;
      }
      el.classList.add('pad-grid');
      if (trial.sign) el.classList.add('sum-signs');
      const names = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };
      el.innerHTML = trial.options.map((v) => `<button class="ans" data-v="${v}"${trial.sign ? ` aria-label="${names[v]}"` : ''}>${v}</button>`).join('');
      el.onclick = (ev) => {
        const b = ev.target.closest('.ans');
        if (b) choose(trial.sign ? b.dataset.v : +b.dataset.v, b);
      };
    },
    answerEl: (trial, root) => (trial.typed ? root.querySelector('.np-ok') : root.querySelector(`[data-v="${CSS.escape(String(trial.answer))}"]`)),
    onMiss(trial, root) {
      if (trial.typed) {
        if (qEl) { qEl.textContent = String(trial.answer); qEl.classList.add('sum-shown'); }
        return;
      }
      const a = root.querySelector(`[data-v="${CSS.escape(String(trial.answer))}"]`);
      if (a) a.classList.add('is-answer');
    },
    prompt: (trial) => (trial.sign ? 'Which sign?' : trial.typed ? 'Type it' : 'Solve it'),
  });
  // tests: type a number on the pad
  handle.debug.type = (n) => { typed = String(n); showTyped(); };
  return handle;
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'sum', dayKey);

export default {
  id: ID,
  name: 'Math Rush',
  skill: 'speed',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Solve the problem: + − × and ÷.', art: sumArt('14 − 6 = ?', [7, 8, 9, 20], 8) },
      { text: 'Tap the answer, or type it, before the bar runs out.', art: sumArt('4 × 5 = ?', [9, 20, 25, 15], 20) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  mount,
  buildDaily,
};
