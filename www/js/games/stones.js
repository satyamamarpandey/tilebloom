// Stepping Stones (DESIGN-v3.3 §2.3): memory. Stones light up one by one; tap them back in the same
// order. Later: some rounds are walked back in reverse, ripples flicker on other stones during the
// show, and the stones drift to new places before recall. build() is pure; mount() reads time only
// from api.clock.
import { dailyOf } from '../daily.js';
import { pressable } from './press.js';
import { baseSpec, clamp, starsFor } from '../progress.js';
import { svg, box, txt, tap as tapRing, goalArt, C } from './art.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';

const ID = 'stones';
export const REVERSE_T = 0.45, RIPPLE_T = 0.60, DRIFT_T = 0.75;
export const COLS = 4, ROWS = 5;        // the pond grid (portrait; landscape shows it transposed)
export const JITTER = 0.07;             // of a cell, each way: neighbours stay >= 64 px apart at 320 px
export const GAP_MS = 250;
const READY_MS = 600, DRIFT_MS = 600, FADE_MS = 300, GOOD_MS = 450, REPLAY_ON = 260, REPLAY_OFF = 90, MAX_K = 8;
const BACK = '↩';

export const stonesFor = (t) => (t < 0.25 ? 6 : t < 0.35 ? 7 : t < 0.50 ? 8 : t < 0.70 ? 9 : 10);
export const stepFor = (d) => +(720 - 320 * d).toFixed(3);

// Path lengths for R rounds: total = round(R·(3 + 4.2·d)) spread evenly and rising; one step moves
// from the first round to the last when the first is above 3 and the last below 8; none above 8.
export function pathLengths(d, R) {
  const total = Math.min(MAX_K * R, Math.round(R * (3 + 4.2 * d)));
  const base = Math.floor(total / R), rem = total - base * R;
  const out = Array.from({ length: R }, (_, i) => base + (i >= R - rem ? 1 : 0));
  if (out[0] > 3 && out[R - 1] < MAX_K) { out[0]--; out[R - 1]++; }
  return out;
}

// feature keys (DESIGN-v4 §5.4)
export const FEATS = {
  reverse: `Walk it back: when you see ${BACK}, tap the path in reverse.`,
  ripples: 'Ripples: a dashed ring is not part of the path.',
  drift: 'Drifting stones: the pond shifts before you answer.',
};
export const featsFor = (t) => [t >= REVERSE_T && 'reverse', t >= RIPPLE_T && 'ripples', t >= DRIFT_T && 'drift'].filter(Boolean);

export function build(level, shift = 0, seed = null) {
  const rand = mulberry32(hashString(seed ?? ID + '-' + level));
  const spec = baseSpec(ID, level, shift);
  const { d, t, ts } = spec;
  // below level 1 (DESIGN-v5 §5.2): 5 stones from 2, 4 from 5; paths of 2 from 4; slower steps
  const bl = spec.below || 0;
  const N = bl >= 5 ? 4 : bl >= 2 ? 5 : stonesFor(t);
  const R = spec.boss ? 7 : 5;
  const reverse = t >= REVERSE_T, ripples = t >= RIPPLE_T, drifting = t >= DRIFT_T;
  // Drifting levels place the stones in a 3 × 4 window so the whole pond can shift one cell.
  const wc = drifting ? COLS - 1 : COLS, wr = drifting ? ROWS - 1 : ROWS;
  const cells = shuffle(Array.from({ length: wc * wr }, (_, i) => i), rand).slice(0, N).sort((a, b) => a - b);
  const j = () => +((rand() * 2 - 1) * JITTER).toFixed(3) + 0; // + 0 turns -0 into 0 (JSON)
  const stones = cells.map((i) => ({ c: i % wc, r: Math.floor(i / wc), jx: j(), jy: j() }));
  const lens = bl >= 4 ? Array(R).fill(2) : pathLengths(d, R);
  const share = 0.2 + 0.4 * d;
  let offset = drifting ? [Math.floor(rand() * 2), Math.floor(rand() * 2)] : [0, 0];
  const rounds = lens.map((k) => {
    const path = shuffle(Array.from({ length: N }, (_, i) => i), rand).slice(0, k);
    const round = {
      path,
      reverse: reverse && rand() < share,
      ripples: [],
      offset: offset.slice(),
      drift: null,
      recallMs: Math.round((2 + 1.0 * k) * ts * 1000),
    };
    if (ripples) {
      const others = shuffle(Array.from({ length: N }, (_, i) => i).filter((i) => !path.includes(i)), rand);
      const count = Math.min(others.length, rand() < 0.5 ? 1 : 2);
      const steps = shuffle(Array.from({ length: k }, (_, i) => i), rand).slice(0, count).sort((a, b) => a - b);
      round.ripples = steps.map((step, i) => ({ step, stone: others[i] }));
    }
    if (drifting) {
      const moves = [[0, 1], [1, 0], [1, 1]].map(([dx, dy]) => [offset[0] ? -dx : dx, offset[1] ? -dy : dy]);
      const [dx, dy] = moves[Math.floor(rand() * moves.length)];
      offset = [offset[0] + dx, offset[1] + dy];
      round.drift = offset.slice();
    }
    return round;
  });
  return {
    ...spec,
    feats: featsFor(t),
    N, stones, rounds,
    stepMs: bl ? +(stepFor(d) * (1 + 0.15 * bl)).toFixed(3) : stepFor(d),
    reverse, ripples, drifting,
  };
}

// The order the player must tap.
export const expected = (round) => (round.reverse ? round.path.slice().reverse() : round.path.slice());

// Position of a stone (fractions of the board, portrait) for a pond offset.
export function placeOf(stone, offset = [0, 0]) {
  return { x: (stone.c + offset[0] + 0.5 + stone.jx) / COLS, y: (stone.r + offset[1] + 0.5 + stone.jy) / ROWS };
}

// how-to scenes: a 4 × 2 pond, a path of three stones
const POND = [[40, 50], [93, 46], [147, 52], [200, 48], [40, 102], [93, 98], [147, 104], [200, 100]];
const PATH = [4, 1, 6];
const pondArt = (lit, nums, ring) => svg(POND.map(([x, y], i) => (lit === i ? box(x - 20, y - 19, 40, 38, C.lit, 12) + txt(x, y, PATH.indexOf(i) + 1, 16, C.litInk)
  : box(x - 20, y - 19, 40, 38, C.tile, 12, nums[i] ? C.right : C.tileEdge, nums[i] ? 2 : 1.25) + (nums[i] ? txt(x, y, nums[i], 16, C.tileInk) : ''))).join('') + (ring != null ? tapRing(POND[ring][0], POND[ring][1]) : ''));
function practice() {
  const spec = build(1);
  return { ...spec, level: 1, boss: false, practice: true, untimed: true, feats: [],
    rounds: spec.rounds.slice(0, 2).map((r) => ({ ...r, path: r.path.slice(0, 3), reverse: false, ripples: [], drift: null })) };
}

// Today's 5 puzzles (DESIGN-v5 §3.1): the day's puzzle, the same for everyone
export const buildDaily = (dayKey) => dailyOf(build, 'stones', dayKey);

export default {
  id: ID,
  name: 'Stepping Stones',
  skill: 'memory',
  icon: ICONS[ID],
  help: {
    steps: [
      { text: 'Stones light up one by one. Watch the path.', art: (f) => pondArt(PATH[f ? 1 : 0], {}, null) },
      { text: 'Then tap the same stones in the same order.', art: (f) => pondArt(null, f ? { 4: 1, 1: 2 } : { 4: 1 }, PATH[f ? 2 : 1]) },
      { text: '3 stars: a flawless run, no mistakes.', art: goalArt('Every round right') },
    ],
  },
  feats: FEATS,
  practice,
  build,
  mount,
  buildDaily,
};

function mount(stage, spec, api) {
  const { rounds, stones, N } = spec;
  const total = rounds.length;
  const rm = !!api.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = document.createElement('div');
  root.className = 'stones-root';
  root.innerHTML = `<div class="stones-pond"><div class="stones-badge" hidden aria-hidden="true">${BACK}</div></div>`;
  stage.appendChild(root);
  const pond = root.querySelector('.stones-pond');
  const badge = root.querySelector('.stones-badge');
  const els = stones.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'stone';
    b.dataset.i = i;
    b.setAttribute('aria-label', `stone ${i + 1}`);
    b.innerHTML = `<span class="stone-n"></span><span class="stone-ok" aria-hidden="true">${ICONS.check}</span>`;
    pond.appendChild(b);
    return b;
  });

  let phase = 'wait'; // wait | ready | show | drift | recall | replay | feedback | done
  let index = 0, lives = spec.lives || 3, score = 0, perfect = 0, mistakes = 0;
  const lives0 = spec.lives || 3; // 3, plus the safety ladder's extra hearts (DESIGN-v5 §5.3)
  let phaseStart = 0, phaseLen = 0;
  let step = 0, lit = false;      // show / replay progress
  let want = [], pos = 0;         // recall
  let offset = rounds[0].offset;
  let landscape = false, destroyed = false;
  const coach = !!api.coach && (spec.level === 1 || !!spec.practice);
  let coachTip = coach;
  const stepScore = Math.round(10 * (1 + spec.d));

  function layout() {
    const r = stage.getBoundingClientRect();
    landscape = r.width > r.height * 1.05;
    const cols = landscape ? ROWS : COLS, rows = landscape ? COLS : ROWS;
    const cell = Math.max(0, Math.min((r.width - 8) / cols, (r.height - 8) / rows, 110));
    pond.style.width = cell * cols + 'px';
    pond.style.height = cell * rows + 'px';
    pond.style.setProperty('--sd', Math.round(clamp(cell * 0.74, 52, 84)) + 'px');
    place();
  }
  function place() {
    stones.forEach((s, i) => {
      const p = placeOf(s, offset);
      els[i].style.left = (landscape ? p.y : p.x) * 100 + '%';
      els[i].style.top = (landscape ? p.x : p.y) * 100 + '%';
    });
  }
  layout();
  window.addEventListener('resize', layout);

  const setScore = (n) => api.setScore(n);
  function clear() { for (const b of els) { b.className = 'stone'; b.firstChild.textContent = ''; } }
  // a shown step: an accent fill and its place in the order (DESIGN-v6 §7.2)
  function light(i, n, ...more) { els[i].classList.add('st-lit', ...more); els[i].firstChild.textContent = String(n + 1); }
  function enter(p, len) { phase = p; phaseStart = api.clock.now(); phaseLen = len; root.dataset.phase = p; }

  function startRound() {
    const r = rounds[index];
    clear();
    if (offset[0] !== r.offset[0] || offset[1] !== r.offset[1]) { offset = r.offset; place(); }
    api.setProgress(index + 1, total);
    api.setPrompt(r.reverse ? `Watch: walk it back ${BACK}` : 'Watch');
    badge.hidden = !r.reverse;
    api.setTimer(1, r.recallMs / 1000);
    step = 0; lit = false;
    enter('ready', READY_MS);
  }

  function showStep(on) {
    const r = rounds[index];
    lit = on;
    clear();
    if (!on) return enter('show', GAP_MS);
    light(r.path[step], step);
    for (const rp of r.ripples) if (rp.step === step) els[rp.stone].classList.add('st-ripple');
    enter('show', spec.stepMs);
  }

  function afterShow() {
    clear();
    const r = rounds[index];
    if (r.drift) {
      offset = r.drift;
      if (rm) { pond.classList.add('st-fade'); return enter('drift', FADE_MS); }
      pond.classList.add('st-glide');
      place();
      return enter('drift', DRIFT_MS);
    }
    startRecall();
  }

  function startRecall() {
    pond.classList.remove('st-glide', 'st-fade');
    const r = rounds[index];
    want = expected(r);
    pos = 0;
    api.setPrompt(r.reverse ? `Your turn, in reverse ${BACK}` : 'Your turn');
    enter('recall', r.recallMs);
  }

  function mistake(el) {
    if (!spec.practice) lives--;
    mistakes++;
    api.setLives(lives);
    api.feedback('bad', 0, el || null);
    if (el) el.classList.add('st-bad');
    // replay the right path quickly
    step = 0; lit = false;
    enter('replayWait', 500);
  }

  function tap(i) {
    if (phase !== 'recall' || destroyed) return;
    const el = els[i];
    if (i === want[pos]) {
      if (coachTip) { coachTip = false; if (api.coachDone) api.coachDone(); }
      pos++;
      el.classList.remove('st-tap'); void el.offsetWidth;
      el.classList.add('st-tap');
      el.firstChild.textContent = String(pos);
      score += stepScore;
      setScore(score);
      api.feedback('good', pos, el);
      if (pos === want.length) {
        perfect++;
        score += 20;
        setScore(score);
        root.classList.add('st-perfect');
        enter('feedback', GOOD_MS);
      }
    } else mistake(el);
  }
  pressable(pond);
  // Show again (DESIGN-v5 §5.5): once per level during recall, the round starts over; no heart lost
  if (api.hint && !spec.practice) api.hint({ label: 'Show again', icon: 'eye', onUse() { if (phase !== 'recall' || destroyed) return false; startRound(); return true; } });
  pond.addEventListener('click', (e) => { const b = e.target.closest('.stone'); if (b) tap(+b.dataset.i); });

  function finish() {
    phase = 'done';
    root.dataset.phase = 'done';
    api.setTimer(0, 0);
    const passed = lives > 0;
    const q = 0.5 * Math.max(0, 3 - (lives0 - lives)) / 3 + 0.5 * perfect / total;
    const stars = starsFor(passed, q);
    let tip = null;
    if (stars < 3) {
      tip = passed ? '3 stars needs a flawless run: every round right, no mistakes.'
        : 'Say the path to yourself as a shape: up, across, down.';
    }
    const left = total - index;
    api.finish({
      passed, q, score, progress: passed ? 1 : index / total, count: { done: passed ? total : index, of: total, unit: 'rounds' },
      near: passed ? null : `${left} ${left === 1 ? 'round' : 'rounds'} to go`,
      stats: [['Perfect rounds', `${perfect}/${total}`], ['Longest path', String(Math.max(...rounds.map((r) => r.path.length)))]],
      tip,
    });
  }

  function nextRound() {
    root.classList.remove('st-perfect');
    if (lives <= 0) return finish();
    index++;
    if (index >= total) { index = total; return finish(); }
    startRound();
  }

  api.setLives(lives);
  setScore(0);
  api.setProgress(1, total);
  api.setPrompt('Watch');
  api.setTimer(1, rounds[0].recallMs / 1000);
  if (coach && api.coachHint) api.coachHint('Watch the stones, then tap them in the same order');

  api.onFrame(() => {
    if (destroyed || phase === 'done') return;
    const now = api.clock.now();
    if (phase === 'wait') return startRound();
    const el = now - phaseStart;
    if (phase === 'recall') {
      if ((coach && index === 0) || spec.untimed) { api.setTimer(1, phaseLen / 1000); return; }
      const left = phaseLen - el;
      api.setTimer(Math.max(0, left / phaseLen), Math.max(0, left / 1000));
      if (left <= 0) mistake(null);
      return;
    }
    if (el < phaseLen) return;
    const r = rounds[index];
    switch (phase) {
      case 'ready': return showStep(true);
      case 'show':
        if (lit) return showStep(false);
        step++;
        return step < r.path.length ? showStep(true) : afterShow();
      case 'drift':
        if (rm && pond.classList.contains('st-fade')) {
          place();
          pond.classList.remove('st-fade');
          return enter('drift', FADE_MS / 2);
        }
        return startRecall();
      case 'replayWait':
        clear();
        api.setPrompt('The path was…');
        if (lives <= 0) { step = want.length; return enter('feedback', 200); }
        step = 0;
        light(want[0], 0, 'st-replay');
        lit = true;
        return enter('replay', REPLAY_ON);
      case 'replay':
        if (lit) { clear(); lit = false; return enter('replay', REPLAY_OFF); }
        step++;
        if (step >= want.length) return enter('feedback', 300);
        light(want[step], step, 'st-replay');
        lit = true;
        return enter('replay', REPLAY_ON);
      case 'feedback':
        clear();
        return nextRound();
    }
  });

  return {
    root,
    destroy() { destroyed = true; window.removeEventListener('resize', layout); root.remove(); },
    // "i" during the show: that round's show starts again on resume, no life lost (DESIGN-v4 §4.1)
    replay() { if (phase === 'ready' || phase === 'show') startRound(); },
    debug: {
      phase: () => phase,
      want: () => (phase === 'recall' ? want.slice(pos) : []),
      stoneEl: (i) => els[i],
      round: () => index,
      lives: () => lives,
    },
  };
}
