// Ink Clash (DESIGN-v2 §4.2): a colour word in coloured ink; follow the rule card (INK or WORD).
// Trial runner game. build() is pure and deterministic; mount() is DOM-only.
import { baseSpec, firstLevelWith, easeSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL } from './trials.js';

// Okabe–Ito, colourblind-safe, introduced in this order.
export const COLOURS = [
  { name: 'BLUE', hex: '#56B4E9' },
  { name: 'ORANGE', hex: '#E69F00' },
  { name: 'PINK', hex: '#CC79A7' },
  { name: 'WHITE', hex: '#FFFFFF' },
  { name: 'GREEN', hex: '#009E73' },
];
const HEX = Object.fromEntries(COLOURS.map((c) => [c.name, c.hex]));

export const T_SWITCH = 0.30; // rule switching + 4th colour
export const T_FIVE = 0.60;   // 5th colour
export const T_SHUFFLE = 0.70; // buttons reshuffle every trial

export const colourCount = (t) => (t < T_SWITCH ? 3 : t < T_FIVE ? 4 : 5);
// 3.1.0: softer slope (was 3000 − 1700·d, which hit a 1.3 s wall by level 200 with five colours,
// rule switches and shuffled buttons all on). Level 1 2.9 s, level 100 1.9 s, level 200 1.7 s.
export const deadlineFor = (spec) => (3000 - 1300 * spec.d) * spec.ts;

function newsFor(level) {
  if (level === firstLevelWith(T_SWITCH)) return 'The rule card can now switch to WORD, and ink can be WHITE.';
  if (level === firstLevelWith(T_FIVE)) return 'A fifth colour joins: GREEN.';
  if (level === firstLevelWith(T_SHUFFLE)) return 'The colour buttons now reshuffle every trial.';
  return null;
}

export function build(level) {
  const spec = baseSpec('ink', level);
  const { d, t } = spec;
  const rand = mulberry32(hashString('ink-' + level));
  const names = COLOURS.slice(0, colourCount(t)).map((c) => c.name);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const fixed = shuffle(names.slice(), rand);
  const count = spec.boss ? 25 : 20;
  const pIncon = 0.5 + 0.4 * d;
  const pSwitch = 0.15 + 0.35 * d;
  const trials = [];
  let rule = 'ink';
  for (let i = 0; i < count; i++) {
    if (t >= T_SWITCH && i > 0 && rand() < pSwitch) rule = rule === 'ink' ? 'word' : 'ink';
    const ink = pick(names);
    const word = rand() < pIncon ? pick(names.filter((n) => n !== ink)) : ink;
    const buttons = t >= T_SHUFFLE ? shuffle(names.slice(), rand) : fixed.slice();
    trials.push({ word, ink, rule, buttons, answer: rule === 'ink' ? ink : word });
  }
  return { ...spec, news: newsFor(level), colours: names.length, deadlineMs: deadlineFor(spec), trials };
}

const RULE_HTML = {
  ink: `${ICONS.drop}<span>INK</span>`,
  word: `${ICONS.text}<span>WORD</span>`,
};

function mount(stage, spec, api) {
  let lastRule = null;
  const flip = (el) => {
    if (!el || api.reducedMotion) return;
    el.classList.remove('ink-flip');
    void el.offsetWidth; // restart the animation
    el.classList.add('ink-flip');
  };
  const ruleEl = document.createElement('div');
  ruleEl.id = 'ink-rule';
  ruleEl.className = 'ink-rule';
  ruleEl.setAttribute('role', 'status');
  const setRule = (rule) => {
    ruleEl.dataset.rule = rule;
    ruleEl.innerHTML = RULE_HTML[rule];
    ruleEl.setAttribute('aria-label', rule === 'ink' ? 'Rule: tap the ink colour' : 'Rule: tap what the word says');
  };
  setRule(spec.trials[0].rule);

  const handle = runTrials(stage, spec, api, {
    deadlineMs: spec.deadlineMs,
    prompt: (tr) => (tr.rule === 'ink' ? 'Tap the <b>INK</b> colour' : 'Tap what the <b>WORD</b> says'),
    renderStimulus(tr, el) {
      el.classList.add('ink-card');
      el.classList.toggle('ink-card-ink', tr.rule === 'ink');
      el.classList.toggle('ink-card-word', tr.rule === 'word');
      el.innerHTML = `<span class="ink-word" style="color:${HEX[tr.ink]}">${tr.word}</span>`;
    },
    renderPad(tr, el, choose) {
      el.classList.add('pad-grid', 'ink-pad', `ink-pad-${tr.buttons.length}`);
      el.innerHTML = tr.buttons.map((n) =>
        `<button class="ans ink-sw" data-v="${n}" style="--sw:${HEX[n]}" aria-label="${n.toLowerCase()}"><span>${n}</span></button>`).join('');
      el.onclick = (e) => {
        const b = e.target.closest('.ans');
        if (b) choose(b.dataset.v, b);
      };
    },
    onTrialStart(tr, root) {
      if (lastRule !== null && tr.rule !== lastRule) {
        setRule(tr.rule);
        api.sound('switch');
        flip(root.querySelector('.stim'));
        flip(ruleEl);
      } else if (lastRule === null) setRule(tr.rule);
      lastRule = tr.rule;
    },
  });
  handle.root.querySelector('.stim-wrap').prepend(ruleEl);
  return { destroy: handle.destroy, debug: handle.debug };
}

export default {
  id: 'ink',
  name: 'Ink Clash',
  skill: 'flex',
  icon: ICONS.ink,
  rules: [
    'A colour word appears in coloured ink.',
    'Follow the rule card: tap the INK colour, or tap what the WORD says.',
    'The rule can change. Three slips and the level ends.',
  ],
  goal: GOAL,
  ease: (spec) => easeSpec(spec),
  build,
  mount,
};
