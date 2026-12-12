// First-run onboarding overlay (#onboard), the welcome tour and the what's-new card.
// DESIGN-v3 §7.1, §7.2, §8.6. Owner: WP5.
import { ICONS } from './icons.js';
import { GAME_META, STARTERS, gameMeta, planStage } from './progress.js';
import { APP_VERSION } from './native.js';

let env = null;
let idx = 0, tour = false, isOpen = false;
const $ = (s) => document.querySelector(s);
const icon = (k) => ICONS[k] || '';

// → true only for a fresh save (§7.1)
export function shouldShow(data) {
  if (!data) return false;
  const v3 = data.v3 || {};
  if (v3.onboarded || data.tutorialDone) return false;
  if ((+data.xp || 0) !== 0 || (+data.level || 1) !== 1) return false;
  return !Object.entries(data.games || {}).some(([id, g]) => id !== 'mahjong' && g && g.plays > 0);
}

// ---------------------------------------------------------------- cards
const ring = () => {
  // 3.3: the three starters, spread round the ring (two places apart on the six-place ring)
  return `<div class="ob-ring" aria-hidden="true">
    <div class="ob-logo"><div class="logo-tile t1"></div><div class="logo-tile t2"></div></div>
    ${STARTERS.map((id, i) => `<span class="ob-gi" style="--i:${2 * i};color:var(--sk-${gameMeta(id).skill}, #fff)">${icon(id)}</span>`).join('')}
  </div>`;
};
const path = () => `<div class="ob-path" aria-hidden="true">
    <i class="ob-line"><b></b></i>
    ${[0, 1, 2].map((i) => `<span class="ob-node n${i}">${icon(STARTERS[i])}<em>${icon('check')}</em></span>`).join('')}
    <span class="ob-flame">${icon('flame')}</span>
  </div>`;
const journey = () => `<div class="ob-journey" aria-hidden="true">
    <div class="ob-jbar">${GAME_META.map((g) => g.skill).map((k) => `<i style="background:var(--sk-${k}, #fff)"></i>`).join('')}</div>
    <div class="ob-jnum">4,100</div>
    <span class="ob-lock">${icon('lock')}</span>
  </div>`;

export const CARDS = [
  { title: 'Welcome to Tilebloom', body: 'Short games for attention, memory, words and quick thinking. Plus 2,000 boards of Mahjong Solitaire.', art: ring },
  { title: 'Mind Trail', body: 'Three quick brain games make a stage. Each early stage unlocks a new game.', art: path },
  { title: 'Yours, offline', body: '4,100 levels. No ads, no account, nothing to buy. Your progress stays on this device.', art: journey },
];

function render() {
  $('#ob-cards').innerHTML = CARDS.map((c, i) => `<section class="ob-card" data-card="${i}" ${i === idx ? '' : 'hidden'} aria-roledescription="slide" aria-label="${i + 1} of ${CARDS.length}">
      <div class="ob-art">${c.art()}</div>
      <h2 class="ob-title">${c.title}</h2>
      <p class="ob-body">${c.body}</p>
    </section>`).join('');
  $('#ob-dots').innerHTML = CARDS.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('');
  $('#ob-dots').setAttribute('aria-label', `Card ${idx + 1} of ${CARDS.length}`);
}
function go(n) {
  idx = Math.max(0, Math.min(CARDS.length - 1, n));
  document.querySelectorAll('#ob-cards .ob-card').forEach((el) => { el.hidden = +el.dataset.card !== idx; });
  document.querySelectorAll('#ob-dots i').forEach((el, i) => el.classList.toggle('on', i === idx));
  $('#ob-dots').setAttribute('aria-label', `Card ${idx + 1} of ${CARDS.length}`);
  const last = idx === CARDS.length - 1;
  $('#ob-next').hidden = last;
  $('#ob-start').hidden = !last;
  (last ? $('#ob-start') : $('#ob-next')).focus({ preventScroll: true, focusVisible: false });
}

// Opens the overlay. opts.tour: from Settings → "Replay the welcome tour" (#ob-start reads "Done").
export function open(opts = {}) {
  tour = !!opts.tour;
  idx = 0;
  render();
  $('#ob-start').textContent = tour ? 'Done' : 'Play my first game';
  $('#onboard').classList.remove('hidden');
  isOpen = true;
  go(0);
}
export function close() {
  $('#onboard').classList.add('hidden');
  isOpen = false;
}
export const opened = () => isOpen;

function finish(coached) {
  const v3 = env.data.v3;
  v3.onboarded = true;
  if (coached) v3.coached = true;
  env.save();
}
function skip() {
  const wasTour = tour;
  close();
  if (!wasTour) finish(true);
}
// #ob-start: the Mind Trail stage at its first open slot, in coach mode (§7.3)
function startCoached() {
  const data = env.data;
  const t = planStage(data);
  env.save();
  const i = t.slots.findIndex((s) => !s.done);
  if (i < 0) return;
  const slot = t.slots[i];
  slot.level = data.games[slot.game].level;
  env.openIntro(slot.game, slot.level, { slot: i, coach: true });
}
// Android back / Escape while the overlay is open: same as Skip. Returns true when handled.
export function back() {
  if (!isOpen) return false;
  skip();
  return true;
}

function bind() {
  $('#ob-next').onclick = () => go(idx + 1);
  $('#ob-skip').onclick = skip;
  $('#ob-start').onclick = () => {
    const wasTour = tour;
    close();
    if (wasTour) return;
    finish(false);
    startCoached();
  };
  // swipe left / right between cards
  const box = $('#ob-cards');
  let sx = null, sy = 0;
  box.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  box.addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) go(idx + (dx < 0 ? 1 : -1));
  });
  box.addEventListener('pointercancel', () => { sx = null; });
  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); skip(); }
    else if (e.key === 'ArrowRight') go(idx + 1);
    else if (e.key === 'ArrowLeft') go(idx - 1);
  }, true);
}

// ---------------------------------------------------------------- what's new (§8.6)
export const WHATS_NEW = {
  '3.3.0': [
    'Four new games: Word Vine, Letter Drift, Stepping Stones, Twin Turn',
    'Levels start a little harder and move faster',
    'New games now unlock as you finish stages',
  ],
  '3.2.0': [
    'A simpler Home screen',
    'Mind Trail: finish a stage, then go straight to the next',
    'Quests and your level now live in Progress',
  ],
  '3.1.0': [
    'Spin Hunt fixed: the board turns and every tap counts',
    'Every level is now a little harder than the one before',
    'Mahjong starts on a small board and grows level by level',
    'Zen Hunt boards keep growing, and show when you can drag them',
  ],
  '3.0.0': [
    'A new look, built for every screen size',
    'Campaigns: 200 levels per focus game, with stage maps',
    'Daily quests, trophies and a weekly goal',
    'Backup, reminders and bigger text in Settings',
  ],
};
export const whatsNewLines = () => (WHATS_NEW[APP_VERSION] || []).slice(0, 4);
const isFreshSave = (data) => !((data.v3.sessions || 0) > 0 || (+data.xp || 0) > 0);

function renderWhatsNew() {
  const box = $('#whatsnew');
  if (!box) return;
  const v3 = env.data.v3;
  if (v3.seenVersion !== APP_VERSION && isFreshSave(env.data)) { v3.seenVersion = APP_VERSION; env.save(); } // e.g. after a reset
  if (v3.seenVersion === APP_VERSION) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = `<div class="wn-head"><span class="wn-ic">${icon('sparkle') || icon('star')}</span><div class="h2">What’s new in ${APP_VERSION}</div></div>
    <ul class="wn-list">${whatsNewLines().map((l) => `<li>${l}</li>`).join('')}</ul>
    <button class="btn tonal" id="whatsnew-ok">Got it</button>`;
  box.hidden = false;
  $('#whatsnew-ok').onclick = () => {
    v3.seenVersion = APP_VERSION;
    env.save();
    box.hidden = true;
    box.innerHTML = '';
  };
}

// Called at start-up after the hub is shown; shows #onboard when shouldShow(data).
export function init(e) {
  env = e;
  const data = e.data;
  bind();
  const show = shouldShow(data);
  let dirty = false;
  if (!show && !data.v3.onboarded) { data.v3.onboarded = true; dirty = true; } // any other save: silently
  if (data.v3.seenVersion !== APP_VERSION && (show || isFreshSave(data))) { data.v3.seenVersion = APP_VERSION; dirty = true; }
  if (dirty) e.save();
  renderWhatsNew();
  // the card is part of the hub flow: re-check it whenever the hub shows (a reset, a restore)
  if (e.events) e.events.on('screen', ({ id }) => { if (id === 'home') renderWhatsNew(); });
  if (show) open();
}
export const _env = () => env;
