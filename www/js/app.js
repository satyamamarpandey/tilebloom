// Thinkbloom app shell: screens, settings, navigation and start-up. DESIGN-v4 §3.
// The brain games run in shell.js; Home and Me are hub.js; the how-to sheet is howto.js.
import { sfx, buzz, setSound, setHaptics } from './audio.js';
import { load, save, reset } from './storage.js';
import { THEMES, themeOwned, themeRule } from './themes.js';
import * as progress from './progress.js';
import * as shell from './shell.js';
import * as hub from './hub.js';
import * as howto from './howto.js';
import { GAMES } from './games/index.js';
import { ICONS, fillIcons } from './icons.js';
import * as events from './events.js';
import * as campaigns from './campaigns.js';
import * as journey from './journey.js';
import * as meta from './meta.js';
import * as achievements from './achievements.js';
import * as quests from './quests.js';
import * as trophies from './trophies.js';
import * as onboard from './onboard.js';
import * as rate from './rate.js';
import * as remind from './remind.js';
import * as share from './share.js';
import * as backup from './backup.js';
import * as native from './native.js';
import * as settings2 from './settings2.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const data = load();

// ---------------------------------------------------------------- helpers
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// top-level screens that show the tab bar (DESIGN-v4 §3.1: Play and Me)
const TABBED = new Set(['home', 'stats']);
let current = 'home';
function show(id) {
  const from = current;
  const tabSwitch = TABBED.has(id) && TABBED.has(from);
  $$('.screen').forEach((s) => {
    const on = s.id === id;
    s.classList.toggle('hidden', !on);
    if (on && current !== id) { s.classList.remove('enter', 'tab-fade'); void s.offsetWidth; s.classList.add('enter'); s.classList.toggle('tab-fade', tabSwitch); }
  });
  current = id;
  // the visible screen, for CSS that depends on it (toast position); body.className stays theme-<id>
  document.documentElement.dataset.screen = id;
  $('#tabbar').classList.toggle('hidden', !TABBED.has(id));
  $$('#tabbar [data-tab]').forEach((b) => { if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (id === 'home') hub.render();
  if (id === 'stats') hub.renderStats();
  if (id === 'settings') { renderSettings(); settings2.render(); }
  if (id === 'trophies') trophies.render();
  $('#tabbar .tab-dot').hidden = !trophies.hasNew(data);
  events.emit('screen', { id, from });
}
function showGmap(gameId) { if (!journey.renderGmap(gameId)) hub.renderGmap(gameId); show('gmap'); }

function modal({ title, body = '', stars = null, actions }) {
  $('#m-title').textContent = title;
  $('#m-body').innerHTML = body;
  $('#m-stars').innerHTML = stars == null ? '' : [1, 2, 3].map((i) => `<span class="${i <= stars ? '' : 'off'}">${i <= stars ? ICONS.star : ICONS.starOutline}</span>`).join('');
  const box = $('#m-actions');
  box.innerHTML = '';
  actions.forEach(([label, fn, primary]) => {
    const b = document.createElement('button');
    b.className = 'btn' + (primary ? ' primary' : ' tonal');
    b.textContent = label;
    b.onclick = (e) => { if (ghostClick(e)) return; closeModal(); fn && fn(); };
    box.appendChild(b);
  });
  modalArmed = false;
  $('#modal').classList.remove('hidden');
  $('#modal .sheet').scrollTop = 0;
}
const closeModal = () => $('#modal').classList.add('hidden');
// A pointer click on the dialog only counts when its press also started on the dialog (a tap that
// opened it must not also press the button under the finger). Keyboard / programmatic clicks count.
let modalArmed = false;
$('#modal').addEventListener('pointerdown', () => { modalArmed = true; }, true);
const ghostClick = (e) => !!e && e.detail > 0 && !modalArmed;
const modalOpen = () => !$('#modal').classList.contains('hidden');

// Confetti (DESIGN-v3 §1.5): at most 60 pieces in the theme accent plus the five skill colours.
const CONFETTI_MAX = 60;
function confetti() {
  if (data.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = $('#confetti');
  const cs = getComputedStyle(document.body);
  const colors = ['--accent', '--sk-attention', '--sk-memory', '--sk-speed', '--sk-flex', '--sk-logic']
    .map((v) => cs.getPropertyValue(v).trim()).map((c, i) => c || ['#f2b544', '#6fd3ff', '#c4a5ff', '#ffc266', '#ff9cc7', '#5fe3ab'][i]);
  const room = CONFETTI_MAX - box.querySelectorAll(':scope > i:not(.spark)').length;
  for (let i = 0; i < room; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.8 + Math.random() * 1.8 + 's';
    p.style.animationDelay = Math.random() * 0.5 + 's';
    box.appendChild(p);
  }
  clearTimeout(confetti.t);
  confetti.t = setTimeout(() => box.querySelectorAll(':scope > i:not(.spark)').forEach((p) => p.remove()), 4500);
}

function applySettings() {
  const s = data.settings;
  document.body.className = `theme-${s.theme}${s.reduceMotion ? ' reduce-motion' : ''}`;
  // display settings live on <html> so body.className stays exactly theme-<id> (DESIGN-v3 §0)
  document.documentElement.dataset.text = s.textSize || 'm';
  document.documentElement.dataset.contrast = s.highContrast ? 'high' : 'normal';
  setSound(s.sound);
  setHaptics(s.haptics);
}

// ---------------------------------------------------------------- settings
// Theme select with short labels, the unlock rule as a hint line, and a swatch row.
const themeOk = (t) => themeOwned(data, t);
function renderSettings() {
  const sel = $('select[data-set=theme]');
  sel.innerHTML = THEMES.map((t) => `<option value="${t.id}" ${themeOk(t) ? '' : 'disabled'}>${t.name}${themeOk(t) ? '' : ' · locked'}</option>`).join('');
  const next = THEMES.find((t) => !themeOk(t));
  const hint = $('#theme-hint');
  hint.textContent = next ? `Next: ${themeRule(next)}` : '';
  hint.hidden = !next;
  const sw = $('#theme-swatches');
  sw.innerHTML = THEMES.map((t) => {
    const ok = themeOk(t), on = data.settings.theme === t.id;
    return `<button class="swatch${ok ? '' : ' locked'}" data-swatch="${t.id}" aria-pressed="${on}" aria-label="${t.name}${ok ? '' : ', locked'}"${ok ? '' : ' aria-disabled="true"'}>${ok ? '' : ICONS.lock}</button>`;
  }).join('');
  sw.hidden = false;
  $$('[data-set]').forEach((el) => {
    const k = el.dataset.set;
    if (el.type === 'checkbox') el.checked = k === 'adaptive' ? data.settings[k] !== false : !!data.settings[k];
    else el.value = data.settings[k];
  });
}
$$('[data-set]').forEach((el) => el.addEventListener('change', () => {
  const k = el.dataset.set;
  data.settings[k] = el.type === 'checkbox' ? el.checked : el.value;
  save();
  applySettings();
  if (k === 'theme') $$('#theme-swatches .swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.swatch === el.value)));
}));
$('#theme-swatches').addEventListener('click', (e) => {
  const b = e.target.closest('.swatch');
  if (!b) return;
  const t = THEMES.find((x) => x.id === b.dataset.swatch);
  if (!themeOk(t)) { toast(themeRule(t)); buzz('error'); return; }
  data.settings.theme = t.id;
  save();
  applySettings();
  sfx.tap(); buzz();
  renderSettings();
});
function migrateAll() {
  progress.backfill(data);
  meta.migrate(data);
  meta.migrateTrail(data);
  meta.migrateUnlocks(data);
  meta.migrateV4(data);
}
$('#btn-reset').onclick = () => modal({
  title: 'Reset all progress?', body: 'Levels, stars, XP and your streak will be erased.',
  actions: [['Erase everything', () => { const s = reset(); Object.assign(data, s); migrateAll(); save(); applySettings(); show('home'); toast('Progress reset'); }, true], ['Cancel']],
});

// ---------------------------------------------------------------- navigation
$('#btn-stats').onclick = () => show('stats');
$('#tab-home').onclick = () => show('home');
$('#btn-settings').onclick = () => show('settings');
$('#trophies-back').onclick = () => show('stats');
$$('.to-settings').forEach((b) => (b.onclick = () => show('settings')));
$('#app-version').textContent = native.APP_VERSION;
$$('[data-home]').forEach((b) => (b.onclick = () => show('home')));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !ghostClick(e) && $('#m-actions').children.length <= 2) closeModal(); });

// Android hardware back button (Capacitor App plugin), Escape on the web.
function goBack() {
  if (howto.isOpen()) return howto.close();
  if (onboard.opened()) return onboard.back();
  if (modalOpen()) return closeModal();
  if (shell.back()) return;
  if (current === 'trophies') return show('stats');
  if (current !== 'home') return show('home');
  try { AppPlugin?.exitApp(); } catch { /* web */ }
}
let AppPlugin = null;
try {
  const C = window.Capacitor;
  if (C?.isNativePlatform?.()) {
    AppPlugin = C.registerPlugin('App');
    AppPlugin.addListener('backButton', goBack);
  }
} catch { /* not native */ }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });

if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor?.isNativePlatform?.()) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------------------------------------------------------------- start-up
fillIcons(document);
migrateAll();
save();
shell.init({ data, save, show, confetti, toast, sfx, buzz, current: () => current, showGmap, applySettings });
howto.init({ data, save, buzz, sfx });
hub.init({ data, save, show, toast, openIntro: shell.openIntro, playGame: shell.playGame, startWorkout: shell.startWorkout, startPractice: shell.startPractice, openDaily: shell.openDaily });
// shared env for the feature modules (they talk to each other through events.js)
const v3env = {
  data, save, show, toast, modal, confetti, sfx, buzz, events, current: () => current,
  openIntro: shell.openIntro, startWorkout: shell.startWorkout, startPractice: shell.startPractice, applySettings,
};
journey.init(v3env);
trophies.init(v3env);
meta.init(v3env);
applySettings();
show('home');
onboard.init(v3env);
rate.init(v3env);
remind.init(v3env);
settings2.init(v3env);

// exposed for automated tests
window.__tilebloom = {
  data, progress, games: GAMES, shell, howto,
  startGame: (id, level) => shell.openIntro(id, level),
  startWorkout: () => shell.startWorkout(),
  pace: (id) => (data.v3.pace || {})[id] || null,
  show,
  events, campaigns, meta, achievements, quests, rate, remind, backup, native, onboard,
  journey, trophies, share, settings2,
};
// the mutable facade, so tests can stub requestReview / share / notifPermission (WP5)
window.__tilebloom.native = native.api;
