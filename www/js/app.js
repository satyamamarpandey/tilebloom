// Thinkbloom app shell: screens, settings, navigation and start-up. DESIGN-v4 §3.
// The brain games run in shell.js; Home and Me are hub.js; the how-to sheet is howto.js.
import { sfx, buzz, setSound, setHaptics } from './audio.js';
import { load, save, reset } from './storage.js';
import { THEMES, themeOwned, themeRule } from './themes.js';
import * as progress from './progress.js';
import * as shell from './shell.js';
import * as hub from './hub.js';
import * as howto from './howto.js';
import { GAMES, loadAll } from './games/index.js';
import { ICONS, fillIcons } from './icons.js';
import * as events from './events.js';
import * as campaigns from './campaigns.js';
import * as journey from './journey.js';
import * as meta from './meta.js';
import * as achievements from './achievements.js';
import * as calendar from './calendar.js';
import * as trophies from './trophies.js';
import * as onboard from './onboard.js';
import * as rate from './rate.js';
import * as remind from './remind.js';
import * as share from './share.js';
import * as backup from './backup.js';
import * as native from './native.js';
import * as settings2 from './settings2.js';
import * as challenge from './challenge.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const data = load();

// ---------------------------------------------------------------- helpers
// Toasts (DESIGN-v5 §2.4): one at a time, under the header, 5 s, never on a results or stage screen.
let toastTimer;
const NO_TOAST = new Set(['results', 'wdone']);
function toast(msg) {
  const t = $('#toast');
  if (NO_TOAST.has(current)) return;
  t.textContent = msg;
  t.setAttribute('role', 'status');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

// top-level screens that show the tab bar (DESIGN-v5 §2.6: Today, Games, Me)
const TABBED = new Set(['home', 'games', 'stats']);
// Me's sub-screens: Back returns to Me
const ME_SUB = new Set(['trophies', 'skills']);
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
  if (id === 'results' || id === 'wdone') $('#toasts').replaceChildren(); // the card shows a banner instead (§2.6.6)
  $('#tabbar').classList.toggle('hidden', !TABBED.has(id));
  $$('#tabbar [data-tab]').forEach((b) => { if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (id === 'home') hub.render();
  if (id === 'games') hub.renderGames();
  if (id === 'stats') hub.renderStats();
  if (id === 'skills') hub.renderScores();
  if (id === 'settings' || id === 'settings-more') { renderSettings(); settings2.render(); }
  if (id === 'trophies') trophies.render();
  trophies.updateDot();
  events.emit('screen', { id, from });
}
function showGmap(gameId) { if (!journey.renderGmap(gameId)) hub.renderGmap(gameId); show('gmap'); }

// art: markup above the title (a trophy's tile). An action is [label, fn, look]: true = the filled button,
// false = a text button, 'danger' = the red edge, nothing = a plain button.
function modal({ title, body = '', stars = null, art = '', actions }) {
  $('#m-title').textContent = title;
  $('#m-body').innerHTML = body;
  $('#m-stars').innerHTML = stars == null ? art : [1, 2, 3].map((i) => `<span class="${i <= stars ? '' : 'off'}">${i <= stars ? ICONS.star : ICONS.starOutline}</span>`).join('');
  const box = $('#m-actions');
  box.innerHTML = '';
  actions.forEach(([label, fn, primary]) => {
    const b = document.createElement('button');
    b.className = 'btn' + (primary === 'danger' ? ' danger' : primary ? ' primary' : primary === false ? ' ghost' : '');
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

// Appearance (DESIGN-v6 §11.1): 'auto' follows the device, also while the app is open. The inline script in
// index.html makes the same choice before the first paint.
const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const appearance = () => { const a = data.v3.prefs && data.v3.prefs.appearance; return a === 'light' || a === 'dark' ? a : 'auto'; };
const resolvedTheme = () => { const a = appearance(); return a === 'auto' ? (darkQuery && darkQuery.matches ? 'dark' : 'light') : a; };
function applyAppearance() {
  const root = document.documentElement, theme = resolvedTheme();
  root.dataset.appearance = appearance();
  root.dataset.theme = theme;
  // the system bars take the page colour (--bg) and icons that read on it
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  native.setBarStyle(theme);
  syncAppearance();
}
// the Auto / Light / Dark control: in Settings and on the What's new sheet
function syncAppearance() {
  $$('.seg-look [data-v]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === appearance())));
}
function setAppearance(v) {
  data.v3.prefs.appearance = v === 'light' || v === 'dark' ? v : 'auto';
  save();
  applyAppearance();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.seg-look [data-v]');
  if (!b) return;
  setAppearance(b.dataset.v);
  sfx.tap(); buzz();
});
if (darkQuery) darkQuery.addEventListener('change', () => { if (appearance() === 'auto') applyAppearance(); });

function applySettings() {
  const s = data.settings;
  document.body.className = `theme-${s.theme}${s.reduceMotion ? ' reduce-motion' : ''}`;
  // display settings live on <html> so body.className stays exactly theme-<id> (DESIGN-v3 §0)
  document.documentElement.dataset.text = s.textSize || 'm';
  document.documentElement.dataset.contrast = s.highContrast ? 'high' : 'normal';
  applyAppearance();
  // patterns on colours (§2.3.3): the player's choice, always on in high contrast
  document.documentElement.dataset.patterns = s.highContrast || (data.v3.prefs && data.v3.prefs.patterns) ? 'on' : 'off';
  document.documentElement.dataset.clock = data.v3.prefs && data.v3.prefs.clock === 'on' ? 'on' : 'off';
  setSound(s.sound);
  setHaptics(s.haptics);
}

// ---------------------------------------------------------------- settings
// Colour (DESIGN-v6 §10): nine named discs; the line under the heading names the next one to open.
const themeOk = (t) => themeOwned(data, t);
// Settings (DESIGN-v5 §2.6.7): segments and named swatches drive the hidden selects, which stay
// in the DOM and in sync (tests and applySettings read them).
const rankOf = (t) => t.plv;
function syncSegs() {
  $$('.seg[data-seg]').forEach((seg) => {
    const v = String(data.settings[seg.dataset.seg]);
    seg.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === v)));
  });
}
function renderSettings() {
  const sel = $('select[data-set=theme]');
  sel.innerHTML = THEMES.map((t) => `<option value="${t.id}" ${themeOk(t) ? '' : 'disabled'}>${t.name}${themeOk(t) ? '' : ' · locked'}</option>`).join('');
  const next = THEMES.find((t) => !themeOk(t));
  const hint = $('#theme-hint');
  hint.textContent = next ? `${next.name} opens at rank ${rankOf(next)}` : '';
  hint.hidden = !next;
  const sw = $('#theme-swatches');
  sw.innerHTML = THEMES.map((t) => {
    const ok = themeOk(t), on = data.settings.theme === t.id;
    const r = rankOf(t);
    return `<button class="swatch${ok ? '' : ' locked'}" role="radio" data-swatch="${t.id}" aria-checked="${on}" aria-pressed="${on}" aria-label="${t.name}${ok ? '' : `, opens at rank ${r}`}"${ok ? '' : ' aria-disabled="true"'}>`
      + `<span class="sw-dot" data-swatch="${t.id}">${ok ? (on ? ICONS.check : '') : ICONS.lock}</span><span class="sw-name">${t.name}</span></button>`;
  }).join('');
  sw.hidden = false;
  $$('[data-set]').forEach((el) => {
    const k = el.dataset.set;
    if (el.type === 'checkbox') el.checked = k === 'adaptive' ? data.settings[k] !== false : !!data.settings[k];
    else el.value = data.settings[k];
  });
  syncPrefs();
  syncSegs();
  syncAppearance();
}
function syncPrefs() {
  shell.syncStyleSegs();
  shell.syncKeySegs();
  const pat = $('[data-pref="patterns"]');
  pat.checked = !!data.settings.highContrast || !!data.v3.prefs.patterns;
  pat.disabled = !!data.settings.highContrast; // high contrast always shows the patterns
}
$('#set-keys .seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  data.v3.prefs.keys = b.dataset.v;
  save();
  shell.syncKeySegs();
  sfx.tap(); buzz();
});
// Play without a clock (5.1): an accessibility switch, off by default; on = prefs.clock 'off'
$('[data-pref="notimer"]').addEventListener('change', (e) => {
  shell.setClock(e.target.checked ? 'off' : 'on');
});
$('[data-pref="patterns"]').addEventListener('change', (e) => {
  data.v3.prefs.patterns = e.target.checked;
  save();
  applySettings();
});
$$('.seg[data-seg]').forEach((seg) => seg.addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  const sel = $(`select[data-set="${seg.dataset.seg}"]`);
  sel.value = b.dataset.v;
  sel.dispatchEvent(new Event('change'));
  sfx.tap(); buzz();
}));
$$('[data-set]').forEach((el) => el.addEventListener('change', () => {
  const k = el.dataset.set;
  data.settings[k] = el.type === 'checkbox' ? el.checked : el.value;
  save();
  applySettings();
  if (k === 'theme') renderSettings();
  syncPrefs();
  syncSegs();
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
  meta.migrateV5(data);
  meta.migrateV51(data);
  meta.migrateLook(data);
}
// asks twice (§2.6.7): a destructive action is never one tap
function eraseAll() { const s = reset(); Object.assign(data, s); migrateAll(); save(); applySettings(); show('home'); toast('Progress reset'); }
$('#btn-reset').onclick = () => modal({
  title: 'Reset all progress?', body: 'Levels, stars, points and your streak will be erased.',
  actions: [['Keep my progress', null, true], ['Reset', () => setTimeout(() => modal({
    title: 'Are you sure?', body: 'This cannot be undone.',
    actions: [['Keep my progress', null, true], ['Erase everything', eraseAll, 'danger']],
  }), 0)]],
});

// ---------------------------------------------------------------- navigation
$('#btn-stats').onclick = () => show('stats');
$('#tab-home').onclick = () => show('home');
$('#tab-games').onclick = () => show('games');
$('#trophies-back').onclick = () => show('stats');
$$('.to-stats').forEach((b) => (b.onclick = () => show('stats')));
$$('.to-settings').forEach((b) => (b.onclick = () => show('settings')));
$('#btn-settings-more').onclick = () => show('settings-more');
$('#settings-more-back').onclick = () => show('settings');
$('#app-version').textContent = native.APP_VERSION;
$$('[data-home]').forEach((b) => (b.onclick = () => show('home')));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !ghostClick(e) && $('#m-actions').children.length <= 2) closeModal(); });

// Android hardware back button (Capacitor App plugin), Escape on the web.
function goBack() {
  if (howto.isOpen()) return howto.close();
  if (onboard.opened()) return onboard.back();
  if (calendar.isOpen()) return calendar.close();
  if (modalOpen() && shell.leavePending()) { closeModal(); return shell.leaveByBack(); }
  if (modalOpen()) return closeModal();
  if (shell.back()) return;
  if (current === 'settings-more') return show('settings'); // 5.2
  if (ME_SUB.has(current) || current === 'settings') return show('stats');
  if (current !== 'home') return show('home');
  try { AppPlugin?.exitApp(); } catch { /* web */ }
}
let AppPlugin = null;
// bad or missing parameters change nothing: Today opens as usual
function openChallenge(c) {
  if (howto.isOpen()) howto.close();
  if (modalOpen()) closeModal();
  shell.startChallenge(c);
}
try {
  const C = window.Capacitor;
  if (C?.isNativePlatform?.()) {
    AppPlugin = C.registerPlugin('App');
    AppPlugin.addListener('backButton', goBack);
    // a challenge link (Android App Links, DESIGN-v5 §6.9)
    AppPlugin.addListener('appUrlOpen', (e) => { const c = challenge.parse(e && e.url); if (c) openChallenge(c); });
  }
} catch { /* not native */ }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });

if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor?.isNativePlatform?.()) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------------------------------------------------------------- start-up
fillIcons(document);
// Game code loads lazily (DESIGN-v5 §6.6). Only migrateV4 reads it (the features a veteran has met),
// so a pre-4.0 save with plays waits for every game first; everyone else gets them after first paint.
const oldSave = ((data.v3 && data.v3.gen) || 0) < 4 && Object.values(data.games || {}).some((g) => g && g.plays > 0);
if (oldSave) { try { await loadAll(); } catch (e) { console.error(e); } }
migrateAll();
save();
shell.init({ data, save, show, toast, modal, sfx, buzz, current: () => current, showGmap, applySettings });
howto.init({ data, save, buzz, sfx, startPractice: shell.startPractice, busy: () => ['play', 'paused', 'ready'].includes(shell.state.phase) });
hub.init({ data, save, show, toast, modal, openIntro: shell.openIntro, playGame: shell.playGame, startWorkout: shell.startWorkout, startPractice: shell.startPractice, openDaily: shell.openDaily, openDailySlot: shell.openDailySlot, shareToday: shell.shareToday });
// shared env for the feature modules (they talk to each other through events.js)
const v3env = {
  data, save, show, toast, modal, sfx, buzz, events, current: () => current,
  openIntro: shell.openIntro, startWorkout: shell.startWorkout, startPractice: shell.startPractice, applySettings,
  setClock: shell.setClock, setAppearance, syncAppearance,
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
  challenge,
  startWorkout: () => shell.startWorkout(),
  pace: (id) => (data.v3.pace || {})[id] || null,
  show, setAppearance,
  events, campaigns, meta, achievements, calendar, rate, remind, backup, native, onboard,
  journey, trophies, share, settings2,
};
// the mutable facade, so tests can stub requestReview / share / notifPermission (WP5)
window.__tilebloom.native = native.api;
// the web: a challenge link that reached the app itself (?g=sum&l=12&s=2340&m=r); the query is
// dropped from the address so a reload does not start it again
{
  const c = location.search ? challenge.parse(location.search) : null;
  if (location.search && /[?&]g=/.test(location.search)) { try { history.replaceState(null, '', location.pathname + location.hash); } catch { /* file: */ } }
  if (c) setTimeout(() => openChallenge(c), 0);
}
// every game's code, fetched in the background once the first screen is up; `ready` for tests
window.__tilebloom.ready = false;
setTimeout(() => loadAll().then(() => { window.__tilebloom.ready = true; }, (e) => console.error(e)), 0);
