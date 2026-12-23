// First launch (DESIGN-v6 §6.1): a welcome page with one button, then the Spin Hunt warm-up (a practice
// round) as the first win; Settings → "Replay the welcome" replays the warm-up. Also the What's new sheet.
import { APP_VERSION } from './native.js';

let env = null;
let tour = false, isOpen = false;
const $ = (s) => document.querySelector(s);

// → true only for a fresh save
export function shouldShow(data) {
  if (!data) return false;
  const v3 = data.v3 || {};
  if (v3.onboarded || data.tutorialDone) return false;
  if ((+data.xp || 0) !== 0 || (+data.level || 1) !== 1) return false;
  return !Object.entries(data.games || {}).some(([id, g]) => id !== 'mahjong' && g && g.plays > 0);
}

// opts.tour: from Settings (Play replays the warm-up; nothing is recorded)
export function open(opts = {}) {
  tour = !!opts.tour;
  $('#onboard').classList.remove('hidden');
  isOpen = true;
  $('#ob-start').focus({ preventScroll: true, focusVisible: false });
}
export function close() {
  $('#onboard').classList.add('hidden');
  isOpen = false;
}
export const opened = () => isOpen;

function finish() {
  env.data.v3.onboarded = true;
  env.save();
}
// Android back or Escape: straight to Home, no warm-up (Play then starts stage 1)
function skip() {
  const wasTour = tour;
  close();
  if (wasTour) return;
  const v3 = env.data.v3;
  v3.warm = true;
  v3.coached = true;
  finish();
  if (env.show) env.show('home');
}
// Returns true when handled.
export function back() {
  if (!isOpen) return false;
  skip();
  return true;
}

function bind() {
  $('#ob-start').onclick = () => {
    const wasTour = tour;
    close();
    if (!wasTour) finish();
    if (env.startPractice) env.startPractice('spin', { warm: !wasTour }); // a replay is a plain practice round: no XP
  };
  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); skip(); }
  }, true);
}

// ---------------------------------------------------------------- what's new (§8.6)
export const WHATS_NEW = {
  '6.0.0': [
    'The app is now called HyperFocus.',
    'A new look, in light and dark.',
    'Your colours are in Settings, under Colour.',
    'See your week on Me.',
  ],
  '5.2.0': [
    'Glow Grid: no more extra lights after the pattern, and clearer marks for right, missed and wrong.',
    'Simpler screens: fewer buttons on Today, pause, results and Settings.',
    "New words: spare days, Brain score, Today's 5 puzzles.",
  ],
  '5.1.0': [
    'Every game now has a clock. Turn it off in Settings if you need to.',
  ],
  '5.0.0': [
    'Easier to read: bigger text, bigger buttons, three text sizes',
    'Relaxed mode: play with no clock',
    'Today: five new puzzles every day and a calendar',
    'Five new games: Mini Sudoku, One Path, Missing Piece, Number Chain, Number Forge',
    'Hints, and a gentler game when a level will not give',
  ],
  '4.0.0': [
    'New name: Brain Games',
    'Letter Lock: the word game now has a full keyboard and a word of the day',
    'Math Rush has + − × ÷, and Spin Hunt and Glow Grid are tougher',
    'Levels adapt to you, and every game has an ⓘ how-to',
    'Mahjong and Zen Hunt have been retired. Your XP, streak, themes and trophies are safe.',
  ],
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
// A player coming from before 5.1 also sees 5.1's line, and from before 5.0 (and the Settings row,
// seen = null) 5.0's lines too, not the Relaxed one: 5.1 is timed. Five lines at most.
const before = (a, b) => { const x = String(a).split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== y[i]) return (x[i] || 0) < y[i]; return false; };
export const whatsNewLines = (seen = APP_VERSION, version = APP_VERSION) => {
  const lines = [...(WHATS_NEW[version] || [])];
  for (const v of ['5.1.0', '5.0.0']) {
    if (v !== version && before(v, version) && (!seen || before(seen, v))) lines.push(...WHATS_NEW[v].filter((l) => !/Relaxed/.test(l)));
  }
  return lines.slice(0, 5);
};
// The body of the sheet: the lines and, from 6.0, the light and dark choice (§11.1).
export const whatsNewBody = (seen, version = APP_VERSION) => `<ul class="wn-list">${whatsNewLines(seen, version).map((l) => `<li>${l}</li>`).join('')}</ul>`
  + (before(version, '6.0.0') ? '' : `<div class="seg seg-look" role="radiogroup" aria-label="Appearance">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]
    .map(([v, name]) => `<button type="button" role="radio" data-v="${v}">${name}</button>`).join('')}</div>`);
const isFreshSave = (data) => !((data.v3.sessions || 0) > 0 || (+data.xp || 0) > 0);

// After an update, a sheet (#modal) lists the new things once, with one button OK (§2.6.1).
function renderWhatsNew() {
  const v3 = env.data.v3;
  if (v3.seenVersion !== APP_VERSION && isFreshSave(env.data)) { v3.seenVersion = APP_VERSION; env.save(); } // e.g. after a reset
  if (!env.modal || opened()) return;
  if (env.current && env.current() !== 'home') return;
  if (!$('#modal').classList.contains('hidden')) return;
  if (v3.seenVersion === APP_VERSION) return;
  const seen = v3.seenVersion;
  v3.seenVersion = APP_VERSION;
  env.save();
  env.modal({
    title: `What’s new in ${APP_VERSION}`,
    body: whatsNewBody(seen),
    actions: [['OK', null, true]],
  });
  env.syncAppearance();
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
