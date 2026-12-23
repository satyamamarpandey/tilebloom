// Ink Clash (DESIGN-v2 §4.2): a colour word in coloured ink; follow the rule card (INK or WORD).
// Trial runner game. build() is pure and deterministic; mount() is DOM-only.
import { dailyOf } from '../daily.js';
import { baseSpec } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
import { runTrials, GOAL, GOAL_TIMED, practiceOf } from './trials.js';
import { svg, txt, box, tap, timer, goalArt } from './art.js';

// DESIGN-v6 §7.2: five inks that stay apart under the three common colour-vision types, each at least
// 3:1 on the word card (--tile) in light and in dark, introduced in this order. Grey takes the place of
// the old white, which cannot be seen on a white card. Each has a fixed fill pattern, drawn in the word
// and on its button when "Patterns on colours" is on (html[data-patterns="on"]).
export const COLOURS = [
  { name: 'BLUE', hex: '#217bf8', pat: 'solid' },
  { name: 'ORANGE', hex: '#d96800', pat: 'stripes' },
  { name: 'PINK', hex: '#f04fb4', pat: 'dots' },
  { name: 'GREY', hex: '#76787c', pat: 'outline' },
  { name: 'GREEN', hex: '#13a050', pat: 'hatch' },
];
const HEX = Object.fromEntries(COLOURS.map((c) => [c.name, c.hex]));
export const PATTERNS = Object.fromEntries(COLOURS.map((c) => [c.name, c.pat]));

export const T_SWITCH = 0.30; // rule switching + 4th colour
export const T_FIVE = 0.60;   // 5th colour
export const T_SHUFFLE = 0.70; // buttons reshuffle every trial

export const colourCount = (t) => (t < T_SWITCH ? 3 : t < T_FIVE ? 4 : 5);
// 3.1.0: softer slope (was 3000 − 1700·d, which hit a 1.3 s wall by level 200 with five colours,
// rule switches and shuffled buttons all on). Level 1 2.9 s, level 100 1.9 s, level 200 1.7 s.
export const deadlineFor = (spec) => (3000 - 1300 * spec.d) * spec.ts;

// feature keys (DESIGN-v4 §5.4)
export const FEATS = {
  switch: 'The rule card can switch to WORD, and ink can be GREY.',
  five: 'A fifth colour joins: GREEN.',
  shuffle: 'The colour buttons reshuffle every trial.',
};
export const featsFor = (t) => [t >= T_SWITCH && 'switch', t >= T_FIVE && 'five', t >= T_SHUFFLE && 'shuffle'].filter(Boolean);

export function build(level, shift = 0, seed = null) {
  const spec = baseSpec('ink', level, shift);
  const { d, t } = spec;
  const rand = mulberry32(hashString(seed ?? 'ink-' + level));
  const names = COLOURS.slice(0, colourCount(t)).map((c) => c.name);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const fixed = shuffle(names.slice(), rand);
  // below level 1 (DESIGN-v5 §5.2): half the cards match from 2, three in four from 5; 14 cards from 3
  const bl = spec.below || 0;
  const count = bl >= 3 ? 14 : spec.boss ? 25 : 20;
  const pIncon = bl >= 5 ? 0.25 : bl >= 2 ? 0.5 : 0.5 + 0.4 * d;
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
  return { ...spec, feats: featsFor(t), colours: names.length, match: +(1 - pIncon).toFixed(3), deadlineMs: deadlineFor(spec), trials };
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
      el.innerHTML = `<span class="ink-word" data-w="${tr.word}" data-pat="${PATTERNS[tr.ink]}" style="--c:${HEX[tr.ink]};color:${HEX[tr.ink]}">${tr.word}</span>`;
    },
    renderPad(tr, el, choose) {
      el.classList.add('pad-grid', 'ink-pad', `ink-pad-${tr.buttons.length}`);
      el.innerHTML = tr.buttons.map((n) =>
        `<button class="ans ink-sw" data-v="${n}" data-pat="${PATTERNS[n]}" style="--sw:${HEX[n]}" aria-label="${n.toLowerCase()}"><i class="ink-pat" data-pat="${PATTERNS[n]}" aria-hidden="true"></i><span>${n}</span></button>`).join('');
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

// how-to scenes: the word card and three colour buttons
const artCard = (y, h) => box(60, y, 120, h, 'var(--tile)', 10, 'var(--tile-edge)', 1.5);
const artButtons = () => COLOURS.slice(0, 3).map((c, i) => box(30 + i * 64, 90, 52, 36, c.hex, 10)).join('');

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'ink', dayKey);

export default {
  id: 'ink',
  name: 'Ink Clash',
  skill: 'flex',
  icon: ICONS.ink,
  help: {
    steps: [
      { text: 'Tap the colour of the ink, not the word.', art: (f) => svg(timer(0.8) + artCard(30, 44) + txt(120, 52, 'BLUE', 24, HEX.ORANGE, 700)
        + artButtons() + (f ? tap(120, 108) : '')) },
      { text: 'When the card says WORD, tap what it says.', art: (f) => svg(box(84, 10, 72, 24, 'var(--well)', 12, 'var(--b-edge)', 1.5) + txt(120, 22, f ? 'WORD' : 'INK', 13, 'var(--ink)')
        + artCard(42, 38) + txt(120, 61, 'PINK', 24, HEX.BLUE, 700) + artButtons() + tap(f ? 184 : 56, 108)) },
      { text: GOAL, textTimed: GOAL_TIMED, art: goalArt('No mistakes, answer fast') },
    ],
  },
  feats: FEATS,
  practice: () => practiceOf(build(1)),
  build,
  mount,
  buildDaily,
};
