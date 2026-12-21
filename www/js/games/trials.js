// Shared trial runner (DESIGN-v2 §4.0) for Ink Clash, Sum Sprint, Odd Bloom and Next Up.
// A level is a fixed list of trials (spec.trials, each with an `answer`). One trial is shown at a
// time with its own deadline; 3 lives; wrong answer or timeout costs a life.
//
// opts:
//   deadlineMs                       per-trial deadline (already scaled by timeScale)
//   deadlineFor(trial)               optional: this trial's own deadline (default deadlineMs)
//   renderStimulus(trial, el, info)  fill the stimulus area (info: { index, total, choose })
//   renderPad(trial, el, choose)     fill the pad; call choose(value) on input. Answer elements must
//                                    carry data-v="<value>". Default: 4 .ans buttons from trial.options.
//   answerEl(trial, root)            optional: the element holding the correct answer
//   onTrialStart(trial, root)        optional hook (e.g. rule-change animation)
//   noPad                            true when the stimulus itself is the input (Odd Bloom)
//   prompt(trial)                    optional HUD prompt html
//   accept(trial, value)             optional: is this answer right? (default: value === trial.answer)
//   softMiss(trial, value, el)       optional: return true when a wrong value is only a soft miss
//                                    (the game shows why; no life is lost and the deadline runs on)
//   onMiss(trial, root)              optional: show the answer after a mistake (default: mark answerEl)
//   missMs                           optional: how long the mistake feedback stays (default 700 ms)
//   coachText                        optional coach bubble text (default COACH_TEXT[spec.id])
//
// finish() also reports `near` on a fail ("1 more answer"), used by the results near-miss line.

import { pressable } from './press.js';

export function defaultPad(trial, el, choose) {
  el.classList.add('pad-grid');
  el.innerHTML = trial.options.map((v) => `<button class="ans" data-v="${v}">${v}</button>`).join('');
  el.onclick = (e) => {
    const b = e.target.closest('.ans');
    if (b) choose(isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v, b);
  };
}

// 3 stars needs no mistakes and a mean answer under this fraction of the deadline (DESIGN-v2 §4).
export const FAST_FRAC = 0.73;
export const GOAL_TIMED = `3 stars: no mistakes and ${Math.round(100 - FAST_FRAC * 100)}% of the time left.`;
// the last how-to step: Relaxed text, and the Timed one (DESIGN-v5 §2.8)
export const GOAL = '3 stars: no mistakes.';
// Practice spec helper (DESIGN-v4 §4.4): a few trials, untimed.
export const practiceOf = (spec, n = 3) => ({ ...spec, level: 1, boss: false, practice: true, untimed: true, trials: spec.trials.slice(0, n), feats: [] });

// Coach mode (DESIGN-v3 §7.3): at level 1 of the guided first workout the first trial has no
// deadline and a bubble explains what to do. Untimed answers count as instant for q.
export const COACH_TEXT = {
  sum: 'Tap the answer',
  ink: 'Tap the colour of the ink',
  odd: 'Tap the one that looks different',
  nextup: 'Which number comes next?',
  drift: 'Tap the letters in order to make a word',
  twin: 'Which one is the same shape, just turned?',
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const nearTrials = (left) => `${plural(left, 'more answer', 'more answers')} needed`;

// Guard time (DESIGN-v5 §2.7): taps in the first 350 ms of a question are ignored, so a late second
// tap never answers the next one. In Timed the question's clock starts when the guard ends.
export const GUARD_MS = 350;
export function runTrials(stage, spec, api, opts) {
  const trials = spec.trials;
  const total = trials.length;
  const D0 = opts.deadlineMs;
  const deadlineOf = (tr) => (opts.deadlineFor ? opts.deadlineFor(tr) : D0);
  let D = D0;
  const fracs = []; // answer time / that trial's deadline
  const root = document.createElement('div');
  root.className = `trials g-${spec.id}${opts.noPad ? ' no-pad' : ''}`;
  root.innerHTML = `<div class="stim-wrap"><div class="stim"></div></div>${opts.noPad ? '' : '<div class="pad"></div>'}`;
  stage.appendChild(root);
  const unpress = pressable(root);
  const guardMs = opts.guardMs != null ? opts.guardMs : GUARD_MS;
  let guardUntil = 0;
  const stimEl = root.querySelector('.stim');
  const padEl = root.querySelector('.pad');

  let index = 0, lives = spec.lives || 3, combo = 0, score = 0, correct = 0;
  const lives0 = spec.lives || 3; // 3, plus the safety ladder's extra hearts (DESIGN-v5 §5.3)
  const rts = [];
  let phase = 'wait'; // wait | answer | feedback | done
  let trialStart = 0, feedbackUntil = 0;
  let destroyed = false;
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  // practice rounds (DESIGN-v4 §4.4) have no clock and cost no lives
  const untimed = () => !!spec.untimed || (coach && index === 0);

  const accept = opts.accept || ((tr, value) => String(value) === String(tr.answer));
  const answerEl = () => (opts.answerEl ? opts.answerEl(trials[index], root)
    : root.querySelector(`[data-v="${CSS.escape(String(trials[index].answer))}"]`));

  // Hint (DESIGN-v5 §5.5): opts.hint = { label?, use(trial, root) → false when nothing was done }; one per
  // level, on the question in front of the player
  const hint = opts.hint && api.hint && !spec.practice ? api.hint({
    label: opts.hint.label || 'Hint',
    onUse: () => (phase === 'answer' ? opts.hint.use(trials[index], root) : false),
  }) : null;

  function show() {
    const tr = trials[index];
    stimEl.innerHTML = '';
    opts.renderStimulus(tr, stimEl, { index, total, choose });
    if (padEl) {
      padEl.innerHTML = '';
      padEl.className = 'pad';
      (opts.renderPad || defaultPad)(tr, padEl, choose);
    }
    api.setProgress(index + 1, total);
    if (opts.prompt) api.setPrompt(opts.prompt(tr));
    if (opts.onTrialStart) opts.onTrialStart(tr, root);
    D = deadlineOf(tr);
    guardUntil = api.clock.now() + guardMs;
    trialStart = guardUntil;
    phase = 'answer';
    root.classList.remove('fb-good', 'fb-bad');
  }

  const guarded = () => api.clock.now() < guardUntil;
  const dbgPhase = () => (phase === 'answer' && guarded() ? 'guard' : phase);
  function choose(value, el) {
    if (phase !== 'answer' || guarded()) return;
    const tr = trials[index];
    const rt = untimed() ? 0 : api.clock.now() - trialStart;
    if (accept(tr, value)) {
      if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
      rts.push(rt);
      fracs.push(rt / D);
      correct++;
      score += Math.round((10 + 10 * (1 - rt / D)) * (1 + 0.1 * Math.min(combo, 10)) * (1 + spec.d));
      combo++;
      api.setScore(score);
      const a = el || answerEl();
      api.feedback('good', combo, a);
      if (a) a.classList.add('is-good');
      root.classList.add('fb-good');
      phase = 'feedback';
      feedbackUntil = api.clock.now() + 350;
    } else if (opts.softMiss && opts.softMiss(tr, value, el)) {
      api.feedback('soft');
    } else miss(el);
  }

  function miss(el) {
    if (!spec.practice) lives--;
    combo = 0;
    api.setLives(lives);
    api.feedback('bad', 0, el || null);
    if (el) el.classList.add('is-bad');
    if (opts.onMiss) opts.onMiss(trials[index], root);
    else {
      const a = answerEl();
      if (a) a.classList.add('is-answer');
    }
    root.classList.add('fb-bad');
    phase = 'feedback';
    feedbackUntil = api.clock.now() + (opts.missMs || 700);
  }

  function finish() {
    phase = 'done';
    const passed = lives > 0;
    const meanRT = rts.length ? rts.reduce((a, b) => a + b, 0) / rts.length : D;
    const meanFrac = fracs.length ? fracs.reduce((a, b) => a + b, 0) / fracs.length : 1;
    const meanD = meanFrac > 0 && rts.length ? meanRT / meanFrac : D;
    const speedPart = Math.max(0, Math.min(1, (1 - meanFrac) / 0.45));
    const q = 0.5 * Math.max(0, 3 - (lives0 - lives)) / 3 + 0.5 * speedPart;
    let tip = null;
    if (passed && q < 0.8) {
      tip = lives < lives0 ? '3 stars needs a clean run.'
        : `3 stars needs answers about ${Math.max(0.1, (meanRT - FAST_FRAC * meanD * 0.999) / 1000).toFixed(1)} s faster.`;
    }
    api.finish({
      passed, q, score, progress: passed ? 1 : index / total, count: { done: passed ? total : index, of: total, unit: 'answers' },
      stats: [['Correct', `${correct}/${total}`], ['Average answer', `${(meanRT / 1000).toFixed(1)} s`]],
      tip,
      near: passed ? null : nearTrials(total - index),
    });
  }

  api.setLives(lives);
  api.setScore(0);
  api.setTimer(1, deadlineOf(trials[0]) / 1000);
  if (coach && api.coachHint) api.coachHint(opts.coachText || COACH_TEXT[spec.id] || 'Tap the answer');
  api.onFrame(() => {
    if (destroyed || phase === 'done') return;
    const now = api.clock.now();
    if (phase === 'wait') { show(); return; }
    if (phase === 'answer') {
      if (untimed()) { api.setTimer(1, D / 1000); return; }
      const left = D - Math.max(0, now - trialStart);
      api.setTimer(Math.max(0, left / D), Math.max(0, left / 1000));
      if (left <= 0) miss(null);
    } else if (phase === 'feedback' && now >= feedbackUntil) {
      if (lives <= 0) return finish();
      index++;
      if (index >= total) return finish();
      show();
    }
  });

  return {
    root,
    destroy() { destroyed = true; unpress(); root.remove(); },
    debug: {
      trial: () => ({ index, answer: trials[index] && trials[index].answer, phase: dbgPhase() }),
      answerEl: () => (dbgPhase() === 'answer' ? answerEl() : null),
      // 'guard' while new taps are still ignored (tests wait for 'answer')
      phase: dbgPhase,
      guardMs,
      expire: () => { if (phase === 'answer') trialStart = -1e12; }, // tests: this trial's deadline has passed
    },
  };
}
