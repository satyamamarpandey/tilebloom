// Number Chain (DESIGN-v5 §6.4): memory. A start number, then step cards one at a time (+ 4, × 2,
// − 3). Keep the running total in your head and give the result. Later a round may ask "What was
// step 2?", and from e 120 two chains (◆ left, ● right) run at once. build() and run() are pure;
// mount() reads time only from api.clock.
import { dailyOf } from '../daily.js';
import { pressable } from './press.js';
import { baseSpec, clamp, starsFor } from '../progress.js';
import { svg, box, txt, tap as tapRing, goalArt, C } from './art.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { renderNumpad } from './numpad.js';

const ID = 'chain';
export const MAX = 200;
export const MARKS = ['◆', '●'];
const MARK_WORDS = ['diamond', 'circle'];
const READY_MS = 700, GAP_MS = 250, GOOD_MS = 450, REPLAY_MS = 900;

// ---------------------------------------------------------------- steps
// a step: { op: '+' | '−' | '×' | '÷', n, word?: 'double' | 'half', chain?: 0 | 1 }
export function apply(t, s) {
  switch (s.op) {
    case '+': return t + s.n;
    case '−': return t - s.n;
    case '×': return t * s.n;
    case '÷': return t % s.n === 0 ? t / s.n : NaN;
  }
  return NaN;
}
const okTotal = (v) => Number.isInteger(v) && v >= 0 && v <= MAX;
// the running totals of one chain, or null when a total is not whole or leaves 0–200
export function run(start, steps) {
  const out = [];
  let t = start;
  for (const s of steps) { t = apply(t, s); if (!okTotal(t)) return null; out.push(t); }
  return out;
}
// the totals of every chain in a round, by chain: [[…], […]]
export function runRound(round) {
  const starts = Array.isArray(round.start) ? round.start : [round.start];
  return starts.map((st, c) => run(st, round.steps.filter((s) => (s.chain || 0) === c)));
}
export const label = (s) => (s.word ? s.word : `${s.op} ${s.n}`);
const SAY = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };
export const say = (s) => (s.word ? s.word : `${SAY[s.op]} ${s.n}`);

// the step families a level may use (§6.4 table); below 1: ± 1–5 only
export function opsFor(e, below = 0) {
  if (below >= 1) return [{ op: '+', ns: [1, 2, 3, 4, 5] }, { op: '−', ns: [1, 2, 3, 4, 5] }];
  const r = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
  const fam = [{ op: '+', ns: r(1, 9) }, { op: '−', ns: r(1, 9) }];
  if (e >= 10) fam.push({ op: '×', ns: [2, 3] });
  if (e >= 25) fam.push({ op: '÷', ns: [2, 3] });
  if (e >= 50) fam.push({ op: '+', ns: r(10, 25) }, { op: '−', ns: r(10, 25) }, { op: '×', ns: [4, 5] });
  if (e >= 90) fam.push({ op: '÷', ns: [4, 5] }, { op: '×', ns: [2], word: 'double' }, { op: '÷', ns: [2], word: 'half' });
  return fam;
}
// the weight of a level's step mix, for the difficulty measure: 0.8 for ± 1–5, 1 for ± 1–9, then + 0.5
// for each family band (× from 10, ÷ from 25, two digits from 50, the rest from 90)
export const opsWeight = (e, below = 0) => (below >= 1 ? 0.8 : 1 + 0.5 * [10, 25, 50, 90].filter((x) => e >= x).length);

const pick = (rand, a) => a[Math.floor(rand() * a.length)];
// one step from total t: a family that has a valid step, then one of its numbers
const INVERSE = { '+': '−', '−': '+', '×': '÷', '÷': '×' };
function nextStep(rand, t, fams, prev = null) {
  // never a step that undoes the one before (× 3 then ÷ 3), and no × or ÷ on 0
  const undo = (f, n) => prev && INVERSE[prev.op] === f.op && prev.n === n;
  const ok = fams.map((f) => ({ ...f, ns: f.ns.filter((n) => okTotal(apply(t, { op: f.op, n })) && !undo(f, n) && !((f.op === '×' || f.op === '÷') && t === 0)) })).filter((f) => f.ns.length);
  if (!ok.length) return null;
  const f = pick(rand, ok);
  const s = { op: f.op, n: pick(rand, f.ns) };
  if (f.word) s.word = f.word;
  return s;
}

// four buttons: the answer and three near misses (one step off, ± 1, ± 2, ± 10), all in 0–200
function optionsFor(rand, answer, totals, start) {
  const prev = totals.length > 1 ? totals[totals.length - 2] : start;
  const cand = shuffle([prev, answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, answer + 3], rand);
  const wrong = [];
  for (const v of cand) if (okTotal(v) && v !== answer && !wrong.includes(v)) wrong.push(v);
  for (let v = 0; wrong.length < 3; v++) if (v !== answer && !wrong.includes(v)) wrong.push(v);
  return shuffle([answer, ...wrong.slice(0, 3)], rand);
}
// "What was step k?": the true step's label and three others (other steps first)
function lookFor(rand, steps, fams) {
  const k = Math.floor(rand() * steps.length);
  const truth = label(steps[k]);
  const pool = shuffle(steps.map(label).filter((l) => l !== truth), rand);
  for (let g = 0; g < 50; g++) { const f = pick(rand, fams); pool.push(f.word || `${f.op} ${pick(rand, f.ns)}`); }
  const opts = [truth];
  for (const l of pool) if (!opts.includes(l) && opts.length < 4) opts.push(l);
  const options = shuffle(opts, rand);
  return { step: k + 1, options, answer: options.indexOf(truth) };
}

function makeRound(rand, { k, fams, startHi, chains, typed, lookShare }) {
  for (let guard = 0; guard < 200; guard++) {
    const starts = Array.from({ length: chains }, () => 1 + Math.floor(rand() * startHi));
    const tot = starts.slice();
    const steps = [];
    let ok = true;
    // two chains: the k steps alternate ◆, ●, ◆, …
    const last = [null, null];
    for (let i = 0; i < k && ok; i++) {
      const c = i % chains;
      const s = nextStep(rand, tot[c], fams, last[c]);
      last[c] = s;
      if (!s) { ok = false; break; }
      if (chains > 1) s.chain = c;
      tot[c] = apply(tot[c], s);
      steps.push(s);
    }
    if (!ok) continue;
    const ask = chains > 1 ? Math.floor(rand() * chains) : 0;
    const round = { start: chains > 1 ? starts : starts[0], steps, chains, ask };
    const all = runRound(round);
    if (all.some((t) => !t)) continue;
    round.totals = chains > 1 ? all : all[0];
    round.answer = all[ask][all[ask].length - 1];
    const mine = all[ask];
    round.options = typed ? null : optionsFor(rand, round.answer, mine, starts[ask]);
    round.look = chains === 1 && lookShare > 0 && rand() < lookShare ? lookFor(rand, steps, fams) : null;
    return round;
  }
  throw new Error('chain: no round');
}

const memo = new Map();
export function build(level, shift = 0, seed = null) {
  const key = `${level}|${shift}|${seed}`;
  if (memo.has(key)) return memo.get(key);
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const e = spec.eff, d = spec.d, bl = spec.below || 0;
  // the knob k of §6.4 is spec.nSteps (spec.k is the shell's clock scale)
  const k = bl >= 2 ? 2 : clamp(Math.round(2.6 + 4.6 * d), 3, 7);
  const stepMs = +((2000 - 1100 * d) * (1 + 0.15 * bl)).toFixed(1); // 5.1: to 0.1 ms, so the late curve still shows
  const typed = e >= 20;
  // answer clock (5.1: a second shorter than 5.0's)
  const recallMs = Math.round(((3 + 0.5 * k) * spec.ts + (typed ? 2 : 0)) * 1000);
  const n = bl >= 3 ? 5 : spec.boss ? 8 : 6;
  const fams = opsFor(e, bl);
  const lookShare = e >= 60 ? +(0.2 + 0.3 * d).toFixed(4) : 0;
  const two = e >= 120 && level % 3 === 0;
  const startHi = bl >= 1 ? 9 : Math.round(12 + 28 * d);
  const rounds = [];
  for (let i = 0; i < n; i++) rounds.push(makeRound(rand, { k, fams, startHi, chains: two ? 2 : 1, typed, lookShare }));
  const out = {
    ...spec,
    feats: [e >= 10 && 'times', e >= 25 && 'divide', e >= 60 && 'look', two && 'two'].filter(Boolean),
    nSteps: k, stepMs, recallMs, typed, opsWeight: opsWeight(e, bl), lookShare, two,
    keepFirst: bl >= 5,
    rounds,
  };
  memo.set(key, out);
  return out;
}
export const FEATS = {
  times: 'Times cards join in: × 2 and × 3.',
  divide: 'Divide cards join in. They always come out even.',
  look: 'Look back: some rounds also ask what one step was.',
  two: 'Two chains: ◆ on the left, ● on the right. Keep both.',
};

function practice() {
  const s = build(1);
  const rounds = [
    { start: 3, steps: [{ op: '+', n: 2 }, { op: '+', n: 4 }], chains: 1, ask: 0 },
    { start: 8, steps: [{ op: '−', n: 3 }, { op: '+', n: 1 }], chains: 1, ask: 0 },
  ].map((r) => { const t = run(r.start, r.steps); return { ...r, totals: t, answer: t[t.length - 1], options: [-1, 0, 1, 2].map((x) => t[t.length - 1] + x), look: null }; });
  return { ...s, level: 1, boss: false, practice: true, untimed: true, feats: [], nSteps: 2, rounds };
}

// Today's 5 puzzles (DESIGN-v5 §3.1)
export const buildDaily = (dayKey) => dailyOf(build, ID, dayKey);

// how-to scenes: a start card, then a step card; the running total in a thought bubble
const cardArt = (big, small, f) => box(70, 24, 100, 64, C.tile, 12, C.tileEdge, 1.5) + txt(120, 56, big, 30, C.tileInk, 650)
  + (small ? txt(120, 112, small, 15, C.muted, 600) : '') + (f ? tapRing(196, 56) : '');
const chainArt = (step) => (f) => svg(step === 1
  ? cardArt(f ? '+ 4' : '7', f ? 'step 1' : 'start', false)
  : cardArt(f ? '× 2' : '+ 4', f ? '7 + 4 = 11, × 2 = 22' : '7 + 4 = 11', false));

export default {
  id: ID,
  name: 'Number Chain',
  skill: 'memory',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Start with a number. Steps appear one at a time.', art: chainArt(1) },
      { text: 'Keep the running total in your head.', art: chainArt(2) },
      { text: '3 stars: no mistakes.', art: goalArt('Every total right') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  buildDaily,
  mount,
};

// ---------------------------------------------------------------- play
function mount(stage, spec, api) {
  const rounds = spec.rounds, total = rounds.length;
  const root = document.createElement('div');
  root.className = spec.typed ? 'chain-root chain-typed' : 'chain-root';
  root.innerHTML = `<div class="chain-show">
      <div class="chain-lanes"><div class="chain-lane" data-c="0"><div class="chain-card"></div><div class="chain-sub"></div></div>
      <div class="chain-lane" data-c="1" hidden><div class="chain-card"></div><div class="chain-sub"></div></div></div>
      <div class="chain-keep" hidden></div>
      <div class="chain-dots" aria-hidden="true"></div>
      <p class="chain-say" aria-live="polite"></p>
    </div>
    <div class="chain-pad"></div>`;
  stage.appendChild(root);
  const lanes = [...root.querySelectorAll('.chain-lane')];
  const cards = lanes.map((l) => l.querySelector('.chain-card'));
  const subs = lanes.map((l) => l.querySelector('.chain-sub'));
  const dotsEl = root.querySelector('.chain-dots');
  const sayEl = root.querySelector('.chain-say');
  const keepEl = root.querySelector('.chain-keep');
  const pad = root.querySelector('.chain-pad');
  const unpress = pressable(root);

  let phase = 'wait'; // wait | ready | show | gap | answer | look | replay | feedback | done
  let index = 0, lives = spec.lives || 3, score = 0, perfect = 0, mistakes = 0, step = -1, typed = '';
  const lives0 = spec.lives || 3;
  let phaseStart = 0, phaseLen = 0, destroyed = false, missed = false;
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  const untimed = () => !!spec.untimed || (coach && index === 0);
  const enter = (p, len) => { phase = p; phaseStart = api.clock.now(); phaseLen = len; root.dataset.phase = p; };
  const R = () => rounds[index];
  const two = () => R().chains > 1;

  // in two-chain rounds each lane keeps its mark (◆ left, ● right) under the card
  const mark = (c) => `${MARKS[c]}\uFE0E`;
  function setCard(c, text, sub = '') {
    if (two() && (sub === '' || sub === MARKS[c])) sub = mark(c);
    cards[c].classList.remove('chain-q');
    cards[c].textContent = text;
    cards[c].classList.toggle('chain-on', !!text);
    subs[c].textContent = sub;
  }
  function clearCards() { for (const c of [0, 1]) setCard(c, ''); }
  function dots(n, at) { dotsEl.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < at ? 'on' : ''}${i === at - 1 && at < n ? ' now' : ''}"></i>`).join(''); }

  function startRound() {
    const r = R();
    missed = false; typed = '';
    lanes[1].hidden = !two();
    root.classList.toggle('chain-two', two());
    pad.innerHTML = ''; pad.className = 'chain-pad'; pad.onclick = null;
    keepEl.hidden = true;
    clearCards();
    dots(r.steps.length, 0);
    api.setProgress(index + 1, total);
    api.setPrompt('Watch');
    api.setTimer(1, spec.recallMs / 1000);
    step = -1;
    enter('ready', READY_MS);
  }
  function showStart() {
    const r = R();
    const starts = two() ? r.start : [r.start];
    starts.forEach((s, c) => setCard(c, String(s), two() ? `${mark(c)} start` : 'start'));
    sayEl.textContent = two() ? starts.map((s, c) => `${MARK_WORDS[c]} starts at ${s}`).join(', ') : `Start at ${starts[0]}`;
    enter('show', spec.stepMs);
  }
  function showStep() {
    const r = R(), s = r.steps[step], c = s.chain || 0;
    clearCards();
    setCard(c, label(s), two() ? '' : `step ${step + 1}`);
    sayEl.textContent = two() ? `${MARK_WORDS[c]}: ${say(s)}` : say(s);
    dots(r.steps.length, step + 1);
    if (spec.keepFirst && step === 0) { keepEl.hidden = false; keepEl.textContent = `After step 1: ${r.totals[0]}`; }
    enter('show', spec.stepMs);
  }

  function askTotal() {
    const r = R();
    clearCards();
    dots(r.steps.length, r.steps.length);
    api.setPrompt(two() ? `The ${MARKS[r.ask]} total?` : 'The total?');
    sayEl.textContent = two() ? `What is the ${MARK_WORDS[r.ask]} total?` : 'What is the total?';
    setCard(two() ? r.ask : 0, '?', two() ? `${mark(r.ask)} total` : 'total');
    cards[two() ? r.ask : 0].classList.add('chain-q');
    if (spec.typed) {
      typed = '';
      renderNumpad(pad, {
        onDigit: (dg) => { if (typed.length < 3) { typed = typed === '0' ? dg : typed + dg; showTyped(); } },
        onDelete: () => { typed = typed.slice(0, -1); showTyped(); },
        onOk: (btn) => { if (typed !== '') answer(+typed, btn); },
      });
    } else {
      pad.classList.add('pad-grid', 'chain-opts');
      pad.innerHTML = r.options.map((v) => `<button type="button" class="ans" data-v="${v}">${v}</button>`).join('');
      pad.onclick = (ev) => { const b = ev.target.closest('.ans'); if (b) answer(+b.dataset.v, b); };
    }
    enter('answer', spec.recallMs);
  }
  function showTyped() { const c = cards[two() ? R().ask : 0]; c.textContent = typed || '?'; }

  function askLook() {
    const r = R();
    api.setPrompt(`What was step ${r.look.step}?`);
    sayEl.textContent = `What was step ${r.look.step}?`;
    clearCards();
    setCard(0, '?', `step ${r.look.step}`);
    cards[0].classList.add('chain-q');
    pad.innerHTML = ''; pad.className = 'chain-pad pad-grid chain-opts';
    pad.onclick = null;
    pad.innerHTML = r.look.options.map((l, i) => `<button type="button" class="ans" data-v="${i}">${l}</button>`).join('');
    pad.onclick = (ev) => { const b = ev.target.closest('.ans'); if (b) answer(+b.dataset.v, b); };
    enter('look', spec.recallMs);
  }

  function answer(v, el) {
    if ((phase !== 'answer' && phase !== 'look') || destroyed) return;
    const r = R();
    const right = phase === 'answer' ? v === r.answer : v === r.look.answer;
    if (!right) return mistake(el);
    if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
    if (el) el.classList.add('is-good');
    api.feedback('good', 0, el || null);
    if (phase === 'answer') {
      const c = cards[two() ? r.ask : 0];
      c.textContent = String(r.answer);
      c.classList.remove('chain-q');
      score += Math.round(10 * r.steps.length * (1 + spec.d));
      api.setScore(score);
      if (r.look) return enter('toLook', GOOD_MS);
    } else { score += 20; api.setScore(score); }
    if (!missed) perfect++;
    root.classList.add('chain-good');
    enter('feedback', GOOD_MS);
  }

  function mistake(el) {
    if (!spec.practice) lives--;
    mistakes++;
    missed = true;
    api.setLives(lives);
    api.feedback('bad', 0, el || null);
    if (el) el.classList.add('is-bad');
    const a = phase === 'look' ? pad.querySelector(`[data-v="${R().look.answer}"]`) : pad.querySelector(`.ans[data-v="${R().answer}"]`);
    if (a) a.classList.add('is-answer');
    // replay the chain with the total under each step
    step = -1;
    enter('replayWait', 600);
  }
  function replayStep() {
    const r = R();
    clearCards();
    pad.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    if (step < 0) {
      const starts = two() ? r.start : [r.start];
      starts.forEach((s, c) => setCard(c, String(s), 'start'));
    } else {
      const s = r.steps[step], c = s.chain || 0;
      const before = r.steps.slice(0, step + 1).filter((x) => (x.chain || 0) === c).length;
      const tot = two() ? r.totals[c][before - 1] : r.totals[step];
      setCard(c, label(s), `= ${tot}`);
      if (two()) { const o = 1 - c; const prevO = r.steps.slice(0, step + 1).filter((x) => (x.chain || 0) === o).length; setCard(o, '', `${mark(o)} = ${prevO ? r.totals[o][prevO - 1] : r.start[o]}`); setCard(c, label(s), `${mark(c)} = ${tot}`); }
      dots(r.steps.length, step + 1);
    }
    for (const sc of subs) sc.classList.add('chain-tot');
    enter('replay', REPLAY_MS);
  }

  if (api.hint && !spec.practice) api.hint({ label: 'Show again', icon: 'eye', onUse() { if (phase !== 'answer' || destroyed) return false; startRound(); return true; } });

  function finish() {
    phase = 'done';
    root.dataset.phase = 'done';
    api.setTimer(0, 0);
    const passed = lives > 0;
    const q = 0.5 * Math.max(0, 3 - (lives0 - lives)) / 3 + 0.5 * perfect / total;
    const left = total - index;
    api.finish({
      passed, q, score, mistakes, progress: passed ? 1 : index / total, count: { done: passed ? total : index, of: total, unit: 'rounds' },
      near: passed ? null : `${left} ${left === 1 ? 'round' : 'rounds'} to go`,
      stats: [['Perfect rounds', `${perfect}/${total}`], ['Steps per chain', String(spec.nSteps)]],
      tip: starsFor(passed, q) < 3 ? (passed ? '3 stars needs every total right, no mistakes.' : 'Say the new total to yourself after each card.') : null,
    });
  }
  function nextRound() {
    root.classList.remove('chain-good');
    for (const sc of subs) sc.classList.remove('chain-tot');
    cards.forEach((c) => c.classList.remove('chain-q'));
    if (lives <= 0) return finish();
    index++;
    if (index >= total) { index = total; return finish(); }
    startRound();
  }

  api.setLives(lives);
  api.setScore(0);
  api.setProgress(1, total);
  api.setPrompt('Watch');
  api.setTimer(1, spec.recallMs / 1000);
  if (coach && api.coachHint) api.coachHint('Add up in your head as the cards appear');

  api.onFrame(() => {
    if (destroyed || phase === 'done') return;
    const now = api.clock.now();
    if (phase === 'wait') return startRound();
    const el = now - phaseStart;
    if (phase === 'answer' || phase === 'look') {
      if (untimed()) { api.setTimer(1, phaseLen / 1000); return; }
      const left = phaseLen - el;
      api.setTimer(Math.max(0, left / phaseLen), Math.max(0, left / 1000));
      if (left <= 0) mistake(null);
      return;
    }
    if (el < phaseLen) return;
    const r = R();
    switch (phase) {
      case 'ready': return showStart();
      case 'show':
        clearCards();
        return enter('gap', GAP_MS);
      case 'gap':
        step++;
        return step < r.steps.length ? showStep() : askTotal();
      case 'toLook': return askLook();
      case 'replayWait':
        api.setPrompt('The chain was…');
        if (lives <= 0) return enter('feedback', 200);
        return replayStep();
      case 'replay':
        step++;
        if (step < r.steps.length) return replayStep();
        return enter('feedback', 300);
      case 'feedback':
        return nextRound();
    }
  });

  return {
    root,
    destroy() { destroyed = true; unpress(); root.remove(); },
    // Help during the show: that round starts again on resume, no heart lost (DESIGN-v4 §4.1)
    replay() { if (phase === 'ready' || phase === 'show' || phase === 'gap') startRound(); },
    debug: {
      phase: () => phase,
      round: () => index,
      step: () => step,
      answer: () => (phase === 'look' ? R().look.answer : R().answer),
      // the element that answers right now: the right button, or OK after typing the total
      answerEl: () => {
        if (phase === 'look') return pad.querySelector(`[data-v="${R().look.answer}"]`);
        if (phase !== 'answer') return null;
        if (spec.typed) { typed = String(R().answer); showTyped(); return pad.querySelector('.np-ok'); }
        return pad.querySelector(`.ans[data-v="${R().answer}"]`);
      },
      type: (n) => { typed = String(n); showTyped(); },
      cardEl: (c = 0) => cards[c],
      lives: () => lives,
    },
  };
}
