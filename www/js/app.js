import { LAYOUTS, layoutById } from './layouts.js';
import { Game, dealSolvable, pickGroups } from './engine.js';
import { faceSVG, FACE_BY_ID } from './faces.js';
import { mulberry32, hashString, todayKey } from './rng.js';
import { sfx, buzz, setSound, setHaptics } from './audio.js';
import { load, save, reset } from './storage.js';
import { buildHunt, hexPath } from './hunt.js';
import { buildLevel, levelInfo, LEVELS_PER_CHAPTER, TOTAL_LEVELS, chapterName, THEMES, nextReward } from './levels.js';
import * as progress from './progress.js';
import * as shell from './shell.js';
import * as hub from './hub.js';
import { GAMES } from './games/index.js';
import { ICONS, fillIcons } from './icons.js';
// v3 modules (DESIGN-v3 §11.0). Most are skeleton stubs filled in by WP3–WP5.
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
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// top-level screens that show the tab bar (DESIGN-v3 §2.3)
const TABBED = new Set(['home', 'journey', 'trophies', 'stats']);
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
  if (id === 'home') { refreshHome(); hub.render(); }
  if (id === 'boards') renderBoardList();
  if (id === 'levels') { if (from === 'journey') levelsFrom = 'journey'; else if (from !== 'game') levelsFrom = 'home'; renderLevels(); }
  if (id === 'stats') { hub.renderStats(); renderStats(); }
  if (id === 'settings') { renderSettings(); settings2.render(); }
  if (id === 'journey') journey.renderJourney();
  if (id === 'trophies') trophies.render();
  $('#tabbar .tab-dot').hidden = !trophies.hasNew(data);
  events.emit('screen', { id, from });
}
function showGmap(gameId) { if (!journey.renderGmap(gameId)) hub.renderGmap(gameId); show('gmap'); }
// XP line (and level-up / unlock lines) appended to the Mahjong and Zen Hunt win dialogs
function xpLines(sum) {
  let h = `<div class="meta-line">+${sum.xp} XP${sum.levelUp ? ` · <b>Level up! ${sum.levelUp}</b>` : ''}</div>`;
  if (sum.unlocked && sum.unlocked.length) h += `<div class="reward">${ICONS.sparkle}<span>Unlocked: <b>${sum.unlocked.map((u) => u.label).join(', ')}</b></span></div>`;
  return h;
}
let current = 'home';

function modal({ title, body = '', stars = null, actions }) {
  $('#m-title').textContent = title;
  $('#m-body').innerHTML = body;
  // star SVGs inside the same span / span.off markup the tests read (DESIGN-v3 §3.11)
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
// A pointer click on the dialog only counts when its press also started on the dialog. A tap that
// opened the dialog (the last match or number) must not also press the button that appears under
// the finger or the backdrop. Keyboard / programmatic clicks (detail 0) always count.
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
  // v3 display settings live on <html> so body.className stays exactly theme-<id> (DESIGN-v3 §0)
  document.documentElement.dataset.text = s.textSize || 'm';
  document.documentElement.dataset.contrast = s.highContrast ? 'high' : 'normal';
  setSound(s.sound);
  setHaptics(s.haptics);
}

// ---------------------------------------------------------------- mahjong
const G = {
  game: null, mode: 'level', level: 1, title: '', key: '',
  sel: -1, elapsed: 0, timer: null, hints: 0, shuffles: 0, score: 0,
  lastMatchAt: 0, combo: 0, els: [], rand: Math.random,
};

function startMahjong(mode, opts = {}) {
  let layout, distinct, seed, title, faces = null, spec = null;
  if (mode === 'level') {
    spec = buildLevel(opts.level);
    ({ layout, faces } = spec);
    seed = hashString('play-' + opts.level);
    title = `Level ${opts.level}`;
  } else if (mode === 'daily') {
    const day = todayKey();
    seed = hashString('daily-' + day);
    layout = LAYOUTS[seed % LAYOUTS.length];
    distinct = 24;
    title = 'Daily · ' + day.slice(5);
  } else {
    layout = layoutById(opts.layoutId);
    distinct = 36;
    seed = (Math.random() * 2 ** 32) >>> 0;
    title = layout.name;
  }
  const rand = mulberry32(seed);
  if (!faces) ({ faces } = dealSolvable(layout.tiles, pickGroups(layout.tiles.length / 2, distinct, rand), rand));
  Object.assign(G, {
    game: new Game(layout, faces), mode, level: opts.level || 0, title, spec,
    sel: -1, elapsed: 0, hints: 0, shuffles: 0, score: 0, combo: 0, lastMatchAt: 0, rand,
  });
  data.stats.played++;
  beginMahjong();
  if (spec) levelIntro(spec);
}

// Short intro card before special levels: builds anticipation, and the
// first-ever level teaches the rules.
function levelIntro(spec) {
  if (spec.n === 1 && !data.tutorialDone) {
    data.tutorialDone = true; save();
    return modal({
      title: 'How to play',
      body: 'Tap two <b>matching free tiles</b> to clear them.<br>A tile is free when nothing is on top of it and its <b>left or right side</b> is open. Dimmed tiles are blocked.<br><br>Clear the whole board to win. Every board can be cleared!',
      actions: [['Let’s go', null, true]],
    });
  }
  if (spec.boss) {
    modal({
      title: `Boss level ${spec.n}`,
      body: `A tricky deal with ${spec.layout.tiles.length} tiles and plenty of traps. Plan ahead: free the tiles that block the most others first.`,
      actions: [['I’m ready', null, true]],
    });
  }
}

function resumeMahjong() {
  const s = data.saved;
  const layout = s.tiles ? { id: s.layoutId, name: 'Mystery', tiles: s.tiles, generated: true } : layoutById(s.layoutId);
  Object.assign(G, {
    game: Game.fromState(layout, s.state), mode: s.mode, level: s.level, title: s.title,
    sel: -1, elapsed: s.elapsed, hints: s.hints, shuffles: s.shuffles, score: s.score || 0,
    combo: 0, lastMatchAt: 0, rand: mulberry32((Date.now() >>> 0) ^ 0x9e3779b9),
    spec: s.mode === 'level' ? levelInfo(s.level) : null,
  });
  beginMahjong(!!s.zoomed);
}

// zoomed: the remembered zoom state of a resumed board (DESIGN-v3 §2.5)
function beginMahjong(zoomed = false) {
  G.zoomed = zoomed;
  show('game');
  const tag = G.mode === 'level' && G.spec ? (G.spec.tag || '') : '';
  $('#g-title').innerHTML = G.title + (tag ? ` <span class="badge ${tag.toLowerCase()}">${tag}</span>` : '');
  renderBoard();
  persist();
  startTimer();
  updateHud();
  if (G.game.isStuck()) setTimeout(stuckDialog, 400);
}

function persist() {
  if (!G.game || G.game.isWon()) { data.saved = null; save(); return; }
  data.saved = {
    mode: G.mode, level: G.level, title: G.title, layoutId: G.game.layout.id,
    tiles: G.game.layout.generated ? G.game.layout.tiles : undefined,
    state: G.game.toState(), elapsed: G.elapsed, hints: G.hints, shuffles: G.shuffles, score: G.score,
    zoomed: !!G.zoomed,
  };
  save();
}

function startTimer() {
  clearInterval(G.timer);
  G.timer = setInterval(() => {
    if (current !== 'game' || document.hidden || modalOpen()) return;
    G.elapsed++;
    $('#g-time').textContent = fmt(G.elapsed);
    if (G.elapsed % 5 === 0) persist();
  }, 1000);
}

function updateHud() {
  const g = G.game;
  $('#g-time').textContent = fmt(G.elapsed);
  $('#g-left').textContent = g.remaining;
  $('#g-moves').textContent = g.matches().length;
  $('#g-progress').style.width = `${(100 * (g.pos.length - g.remaining)) / g.pos.length}%`;
  $('#g-undo').disabled = g.history.length === 0;
}

// Board geometry: positions are in half-tile units; higher layers are drawn
// shifted up-left so the stack looks three dimensional.
function renderBoard() {
  const g = G.game, board = $('#board');
  board.innerHTML = '';
  const W = 60, H = 80, D = 6;
  const minX = Math.min(...g.pos.map((p) => p.x)), minY = Math.min(...g.pos.map((p) => p.y));
  const maxX = Math.max(...g.pos.map((p) => p.x)), maxY = Math.max(...g.pos.map((p) => p.y));
  const maxZ = Math.max(...g.pos.map((p) => p.z));
  const bw = ((maxX - minX) / 2 + 1) * W + maxZ * D + D * 2;
  const bh = ((maxY - minY) / 2 + 1) * H + maxZ * D + D * 2.5;
  board.style.width = bw + 'px';
  board.style.height = bh + 'px';
  board.style.setProperty('--w', W + 'px');
  board.style.setProperty('--d', D * 0.75 + 'px');
  G.bw = bw; G.bh = bh;
  G.els = g.pos.map((p, i) => {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.i = i;
    el.style.width = W - 2 + 'px';
    el.style.height = H - 2 + 'px';
    el.style.left = ((p.x - minX) / 2) * W + (maxZ - p.z) * D + 'px';
    el.style.top = ((p.y - minY) / 2) * H + (maxZ - p.z) * D + 'px';
    el.style.zIndex = p.z * 10000 + p.y * 40 + p.x;
    board.appendChild(el);
    return el;
  });
  paintFaces();
  refreshTiles();
  fitBoard();
}

function paintFaces() {
  const g = G.game;
  G.els.forEach((el, i) => {
    el.innerHTML = faceSVG(g.faces[i], data.settings.cornerIndex);
    el.setAttribute('aria-label', FACE_BY_ID[g.faces[i]].label);
  });
}

function refreshTiles() {
  const g = G.game, dim = data.settings.freeHighlight;
  G.els.forEach((el, i) => {
    const present = g.present[i];
    el.classList.toggle('gone', !present);
    el.classList.toggle('blocked', present && dim && !g.isFree(i));
    el.classList.toggle('sel', i === G.sel);
  });
}

// Fit the board to the space between the bars. Boards too wide for the
// screen can be zoomed so tiles stay comfortably tappable; the zoomed board
// scrolls with a finger.
const COMFY_TILE = 38; // px
function fitBoard() {
  if (!G.game || current !== 'game') return;
  const wrap = $('#board-wrap'), r = wrap.getBoundingClientRect();
  const fit = Math.min((r.width - 12) / G.bw, (r.height - 12) / G.bh);
  const small = fit * 60 < COMFY_TILE;
  $('#g-zoom').hidden = !small;
  if (!small) G.zoomed = false;
  setZoomButton($('#g-zoom'), !!G.zoomed);
  const s = G.zoomed ? COMFY_TILE / 60 : fit;
  const sizer = $('#board-sizer');
  sizer.style.width = G.bw * s + 'px';
  sizer.style.height = G.bh * s + 'px';
  $('#board').style.transform = `scale(${s})`;
}
$('#g-zoom').onclick = () => {
  const wrap = $('#board-wrap');
  const cx = (wrap.scrollLeft + wrap.clientWidth / 2) / Math.max(1, wrap.scrollWidth);
  const cy = (wrap.scrollTop + wrap.clientHeight / 2) / Math.max(1, wrap.scrollHeight);
  G.zoomed = !G.zoomed;
  fitBoard();
  wrap.scrollLeft = cx * wrap.scrollWidth - wrap.clientWidth / 2;
  wrap.scrollTop = cy * wrap.scrollHeight - wrap.clientHeight / 2;
  persist();
};
// Zoom tool: pressed state plus the matching magnifier icon (label text stays "Zoom")
function setZoomButton(btn, on) {
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', String(on));
  const ico = btn.querySelector('.tool-ico');
  const want = on ? 'zoomOut' : 'zoomIn';
  if (ico && ico.dataset.icon !== want) { ico.dataset.icon = want; ico.innerHTML = ICONS[want]; }
}
window.addEventListener('resize', fitBoard);

function onTileTap(i) {
  const g = G.game;
  if (!g.present[i]) return;
  const el = G.els[i];
  if (!g.isFree(i)) {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    sfx.wrong(); buzz('error');
    return;
  }
  $$('.tile.hint').forEach((t) => t.classList.remove('hint'));
  if (G.sel === -1 || G.sel === i) {
    G.sel = G.sel === i ? -1 : i;
    sfx.tap(); buzz();
    refreshTiles();
    return;
  }
  if (g.canMatch(G.sel, i)) {
    g.match(G.sel, i);
    const now = Date.now();
    G.combo = now - G.lastMatchAt < 4000 ? G.combo + 1 : 0;
    G.lastMatchAt = now;
    G.score += 10 + G.combo * 5;
    data.stats.matches++;
    sfx.match(G.combo); buzz('medium');
    if (G.combo >= 2) {
      const c = $('#combo');
      c.textContent = `Combo ×${G.combo + 1}`;
      c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
    }
    G.sel = -1;
    refreshTiles();
    updateHud();
    persist();
    if (g.isWon()) setTimeout(winMahjong, 350);
    else if (g.isStuck()) setTimeout(stuckDialog, 450);
  } else {
    G.sel = i;
    sfx.tap(); buzz();
    refreshTiles();
  }
}

$('#board').addEventListener('click', (e) => {
  const el = e.target.closest('.tile');
  if (el) onTileTap(+el.dataset.i);
});

function doShuffle() {
  const ok = G.game.reshuffle(G.rand);
  G.shuffles++;
  G.sel = -1;
  sfx.shuffle(); buzz('medium');
  G.els.forEach((el) => { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); });
  paintFaces(); refreshTiles(); updateHud(); persist();
  if (!ok) toast('These tiles can’t all be cleared. Try Undo.');
  else if (G.game.isStuck()) setTimeout(stuckDialog, 450);
}

function stuckDialog() {
  if (current !== 'game' || G.game.isWon()) return;
  modal({
    title: 'No more matches',
    body: 'Shuffle the remaining tiles. Tilebloom re-deals them so the board can still be cleared.',
    actions: [['Shuffle', doShuffle, true], ['Undo last move', () => { G.game.undo(); afterUndo(); }], ['Restart', restartMahjong]],
  });
}

function afterUndo() { G.sel = -1; paintFaces(); refreshTiles(); updateHud(); persist(); }

function restartMahjong() {
  if (G.mode === 'level') startMahjong('level', { level: G.level });
  else if (G.mode === 'daily') startMahjong('daily');
  else startMahjong('free', { layoutId: G.game.layout.id });
}

function winMahjong() {
  clearInterval(G.timer);
  const g = G.game, n = g.pos.length;
  const assists = G.hints + G.shuffles;
  const par = G.mode === 'level' ? Math.round(n * (1.6 + levelInfo(G.level).d * 2.2)) : Math.round(n * 2.5);
  const stars = assists === 0 && G.elapsed <= par ? 3 : assists <= 2 && G.elapsed <= par * 1.8 ? 2 : 1;
  data.stats.won++;
  const id = g.layout.id;
  const newBest = !data.best[id] || G.elapsed < data.best[id];
  if (newBest) data.best[id] = G.elapsed;
  let body = `Time ${fmt(G.elapsed)} (3★ under ${fmt(par)}) · Score ${G.score}${newBest && !g.layout.generated ? '<br><b>New best on ' + g.layout.name + '!</b>' : ''}`;
  const actions = [];
  const prevStars = G.mode === 'level' ? data.stars[G.level] || 0 : 0;
  if (G.mode === 'level') {
    data.stars[G.level] = Math.max(data.stars[G.level] || 0, stars);
    const before = data.level;
    if (G.level >= data.level) data.level = G.level + 1;
    const info = levelInfo(G.level);
    const done = info.inChapter;
    body += `<div class="chap"><div>${info.chapterName} · ${done}/${LEVELS_PER_CHAPTER}</div><div class="bar"><i style="width:${(100 * done) / LEVELS_PER_CHAPTER}%"></i></div></div>`;
    const unlocked = THEMES.find((t) => t.unlock > before && t.unlock <= data.level);
    if (G.level % 10 === 0) body += `<div class="meta-line">${ICONS.flag}Stage ${done / 10} of ${info.chapterName} complete</div>`;
    if (G.level % 400 === 0 && G.level <= TOTAL_LEVELS) body += `<div class="reward">${ICONS.crown}<span>Journey ${['I', 'II', 'III', 'IV', 'V'][G.level / 400 - 1]} complete · ${G.level.toLocaleString('en-US')} of ${TOTAL_LEVELS.toLocaleString('en-US')} boards</span></div>`;
    if (unlocked) body += `<div class="reward">${ICONS.palette}<span>New theme unlocked: <b>${unlocked.name}</b></span></div>`;
    else {
      const nr = nextReward(data.level - 1);
      if (nr) body += `<div class="meta-line">Next reward: ${nr.name} theme at level ${nr.unlock}</div>`;
    }
    if (done === LEVELS_PER_CHAPTER) body += `<div class="reward">${ICONS.trophy}<span>Chapter complete! Next: ${chapterName(info.chapter + 1)}</span></div>`;
    actions.push([`Next: Level ${G.level + 1}`, () => startMahjong('level', { level: G.level + 1 }), true]);
  } else if (G.mode === 'daily') {
    const day = todayKey();
    if (!data.daily[day]) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      data.stats.streak = data.stats.lastDaily === todayKey(y) ? data.stats.streak + 1 : 1;
      data.stats.lastDaily = day;
    }
    data.daily[day] = Math.min(data.daily[day] || Infinity, G.elapsed);
    body += `<br>Daily streak: ${data.stats.streak} day${data.stats.streak === 1 ? '' : 's'}`;
  } else {
    actions.push(['Play this board again', restartMahjong, true]);
  }
  actions.push(['Home', () => show('home')]);
  data.saved = null;
  const sum = progress.record(data, { game: 'mahjong', mode: G.mode, level: G.level, passed: true, stars, prevStars });
  body += xpLines(sum);
  save();
  events.emit('session', {
    game: 'mahjong', mode: G.mode, level: G.level, passed: true, stars, score: G.score, firstClear: sum.firstClear,
    newBest, levelUp: sum.levelUp, unlocked: sum.unlocked, inWorkout: false, coach: false, summary: sum,
  });
  sfx.win(); buzz('success'); confetti();
  const cheers = ['Board cleared!', 'Brilliant!', 'Well played!', 'Superb!', 'Masterful!'];
  modal({ title: G.mode === 'level' && levelInfo(G.level).boss ? 'Boss defeated!' : cheers[(G.level || 0) % cheers.length], body, stars, actions });
  events.emit('mahjong-win-shown', { stars, mode: G.mode });
}

$('#g-hint').onclick = () => {
  const m = G.game.hint();
  if (!m) { stuckDialog(); return; }
  G.hints++;
  G.sel = -1; refreshTiles();
  m.forEach((i) => { const el = G.els[i]; el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint'); });
  sfx.hint(); persist();
};
$('#g-shuffle').onclick = doShuffle;
$('#g-undo').onclick = () => { if (G.game.undo()) { sfx.tap(); afterUndo(); } };
$('#g-restart').onclick = () => modal({ title: 'Restart this board?', actions: [['Restart', restartMahjong, true], ['Cancel']] });
$('#g-back').onclick = () => { persist(); clearInterval(G.timer); show('home'); };

// ---------------------------------------------------------------- number hunt
const H = { level: 1, puzzle: null, next: 1, elapsed: 0, timer: null, mistakes: 0, reveals: 0, cells: [] };

function startHunt(level) {
  Object.assign(H, { level, puzzle: buildHunt(level), next: 1, elapsed: 0, mistakes: 0, reveals: 0, zoomed: null });
  pannedThis = false;
  show('hunt');
  renderHunt();
  fitHunt(true);
  clearInterval(H.timer);
  H.timer = setInterval(() => {
    if (current !== 'hunt' || document.hidden || modalOpen()) return;
    H.elapsed++;
    $('#h-time').textContent = fmt(H.elapsed);
  }, 1000);
}

function renderHunt() {
  const { cells, R, total } = H.puzzle;
  const xs = cells.map((c) => c.cx), ys = cells.map((c) => c.cy);
  const pad = R * 1.2;
  const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
  const svg = $('#hunt-svg');
  svg.setAttribute('viewBox', vb.join(' '));
  const fs = total >= 100 ? 0.72 : 0.85;
  svg.innerHTML = cells.map((c, i) =>
    `<g class="hex" data-i="${i}"><polygon points="${hexPath(c.cx, c.cy, R * 0.98)}"/><text x="${c.cx}" y="${c.cy}" font-size="${fs}" text-anchor="middle" dominant-baseline="central">${c.n}</text></g>`).join('');
  H.cells = $$('#hunt-svg .hex');
  $('#h-level').textContent = H.level;
  $('#h-total').textContent = total;
  updateHunt();
}

function updateHunt() {
  const total = H.puzzle.total;
  $('#h-target').textContent = Math.min(H.next, total);
  $('#h-found').textContent = H.next - 1;
  $('#h-time').textContent = fmt(H.elapsed);
  $('#h-progress').style.width = `${(100 * (H.next - 1)) / total}%`;
}

// Hex taps are handled on click, not pointerdown: a drag that scrolls the zoomed board never
// produces a click (so it no longer counts as a mistake), and the win dialog opens after the tap
// has ended, so the same tap cannot also press the dialog's button or its backdrop.
$('#hunt-svg').addEventListener('click', (e) => {
  const g = e.target.closest('.hex');
  if (!g) return;
  const cell = H.puzzle.cells[+g.dataset.i];
  if (cell.n < H.next) return;
  if (cell.n === H.next) {
    const hue = Math.round(((H.next - 1) / H.puzzle.total) * 330);
    g.classList.add('done');
    g.classList.remove('reveal');
    g.querySelector('polygon').style.fill = `hsl(${hue} 75% 55%)`;
    H.next++;
    sfx.match(Math.min(6, Math.floor(H.next / 10))); buzz();
    updateHunt();
    if (H.next > H.puzzle.total) winHunt();
  } else {
    H.mistakes++;
    g.classList.add('wrong');
    setTimeout(() => g.classList.remove('wrong'), 350);
    sfx.wrong(); buzz('error');
  }
});

function winHunt() {
  clearInterval(H.timer);
  const per = H.elapsed / H.puzzle.total;
  const stars = per < 2.5 && H.reveals === 0 ? 3 : per < 4.5 ? 2 : 1;
  // Focus score: rewards speed and accuracy, roughly 70..160.
  const focus = Math.max(70, Math.round(165 - per * 12 - H.mistakes * 1.5 - H.reveals * 4));
  const prevBest = data.hunt.best[H.level];
  data.hunt.best[H.level] = Math.max(data.hunt.best[H.level] || 0, focus);
  const firstClear = H.level >= data.hunt.level;
  if (firstClear) data.hunt.level = H.level + 1;
  const sum = progress.record(data, { game: 'zen', stars });
  save();
  events.emit('session', {
    game: 'zen', mode: 'level', level: H.level, passed: true, stars, score: focus, firstClear,
    newBest: prevBest != null && focus > prevBest, levelUp: sum.levelUp, unlocked: sum.unlocked, inWorkout: false, coach: false, summary: sum,
  });
  sfx.win(); buzz('success'); confetti();
  modal({
    title: 'All found!', stars,
    body: `Time ${fmt(H.elapsed)} · Mistakes ${H.mistakes}<br>Calm score <b>${focus}</b>${xpLines(sum)}`,
    actions: [[`Next: Level ${H.level + 1}`, () => startHunt(H.level + 1), true], ['Home', () => show('home')]],
  });
}

$('#h-hint').onclick = () => {
  const i = H.puzzle.cells.findIndex((c) => c.n === H.next);
  if (i < 0) return;
  H.reveals++;
  const g = H.cells[i];
  g.classList.remove('reveal'); void g.getBBox(); g.classList.add('reveal');
  g.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  sfx.hint();
};
// Zen Hunt sizing (DESIGN-v3 §2.5, fixes T5): the board opens zoomed when a fitted cell would be
// under 30 px; zoomed cells are 38 px (or 1.6× the fit, whichever is bigger) and the wrap scrolls.
const HUNT_MIN_CELL = 30, HUNT_ZOOM_CELL = 38;
function fitHunt(recentre = false) {
  if (!H.puzzle || current !== 'hunt') return;
  const wrap = $('#hunt-wrap'), svg = $('#hunt-svg');
  const vb = svg.viewBox.baseVal;
  const W = wrap.clientWidth, Hh = wrap.clientHeight;
  if (!vb || !vb.width || !W || !Hh) return;
  const cellUnits = Math.sqrt(3) * H.puzzle.R * 0.98; // hexagon width in viewBox units
  const fit = Math.min(W / vb.width, Hh / vb.height);
  if (H.zoomed == null) H.zoomed = fit * cellUnits < HUNT_MIN_CELL;
  const cx = (wrap.scrollLeft + W / 2) / Math.max(1, wrap.scrollWidth);
  const cy = (wrap.scrollTop + Hh / 2) / Math.max(1, wrap.scrollHeight);
  if (H.zoomed) {
    const s = Math.max(HUNT_ZOOM_CELL / cellUnits, fit * 1.6);
    svg.style.width = Math.ceil(vb.width * s) + 'px';
    svg.style.height = Math.ceil(vb.height * s) + 'px';
  } else {
    svg.style.width = W + 'px';
    svg.style.height = Hh + 'px';
  }
  svg.classList.toggle('zoomed', !!H.zoomed);
  const scrolls = wrap.scrollWidth > W + 1 || wrap.scrollHeight > Hh + 1;
  wrap.classList.toggle('zoomed', !!H.zoomed && scrolls);
  setZoomButton($('#h-zoom'), !!H.zoomed);
  wrap.scrollLeft = (recentre ? 0.5 : cx) * wrap.scrollWidth - W / 2;
  wrap.scrollTop = (recentre ? 0.5 : cy) * wrap.scrollHeight - Hh / 2;
  if (!H.zoomed || !scrolls) panHint(false);
  else if (recentre) panHint(true);
}
// Pan hint (3.1.0): a zoomed board is bigger than the screen; say so until the player drags it.
// Shown when a zoomed board opens (until the player has dragged two boards) and on Zoom.
let panTimer = null, panArmedAt = 0, pannedBoards = 0, pannedThis = false;
function panHint(on, force = false) {
  const h = $('#hunt-pan'), wrap = $('#hunt-wrap');
  clearTimeout(panTimer);
  if (!on || (!force && pannedBoards >= 2)) { h.hidden = true; return; }
  const r = wrap.getBoundingClientRect(), sr = $('#hunt').getBoundingClientRect();
  h.style.left = `${r.left - sr.left + r.width / 2}px`;
  h.style.top = `${r.bottom - sr.top - 12}px`; h.style.transform = 'translate(-50%, -100%)';
  h.hidden = false;
  panArmedAt = performance.now();
  panTimer = setTimeout(() => { h.hidden = true; }, 6000);
}
// the programmatic centring scroll fires a scroll event too; only a later scroll is the player's
$('#hunt-wrap').addEventListener('scroll', () => {
  if (performance.now() - panArmedAt < 250) return;
  if (!pannedThis && $('#hunt-wrap').classList.contains('zoomed')) { pannedThis = true; pannedBoards++; }
  if (!$('#hunt-pan').hidden) panHint(false);
}, { passive: true });
$('#h-zoom').onclick = () => { H.zoomed = !H.zoomed; fitHunt(); if ($('#hunt-wrap').classList.contains('zoomed')) panHint(true, true); };
window.addEventListener('resize', () => fitHunt());
$('#h-back').onclick = () => { clearInterval(H.timer); panHint(false); show('home'); };
$('#h-restart').onclick = () => startHunt(H.level);

// ---------------------------------------------------------------- menus
function refreshHome() {
  $('#home-level').textContent = `Level ${data.level}`;
  // one filled button on the Mahjong card: Continue when there is a save, otherwise Play;
  // with a saved Daily/free board, Play Level N stays as a ghost button under it
  const c = $('#btn-continue'), play = $('#btn-play'), sv = data.saved;
  c.hidden = !sv;
  if (sv) c.textContent = `Continue ${sv.title}`;
  play.hidden = !!sv && sv.mode === 'level' && sv.level === data.level;
  play.classList.toggle('primary', !sv);
  play.classList.toggle('ghost', !!sv);
  c.classList.add('primary');
  const done = data.daily[todayKey()];
  const d = $('#btn-daily');
  d.classList.toggle('done', !!done);
  d.setAttribute('aria-label', done ? 'Daily board, done today' : 'Daily board');
  d.innerHTML = `<span class="ic-wrap mr-ic">${ICONS.sun}</span><span class="mr-label">Daily board${done ? '<span class="mr-meta">done</span>' : ''}</span><span class="ic-wrap mr-end">${done ? ICONS.check : ICONS.chevronR}</span>`;
}

function miniLayout(layout) {
  const t = layout.tiles;
  const maxX = Math.max(...t.map((p) => p.x)) + 2, maxY = Math.max(...t.map((p) => p.y)) + 2;
  const rects = t.slice().sort((a, b) => a.z - b.z)
    .map((p) => `<rect x="${p.x - p.z * 0.3}" y="${p.y - p.z * 0.3}" width="1.9" height="1.9" rx=".3" opacity="${0.55 + p.z * 0.1}"/>`).join('');
  return `<svg class="mini" viewBox="-1.5 -1.5 ${maxX + 2} ${maxY + 2}" preserveAspectRatio="xMidYMid meet">${rects}</svg>`;
}

function renderBoardList() {
  $('#board-list').innerHTML = LAYOUTS.map((l) =>
    `<button class="item" data-layout="${l.id}">${miniLayout(l)}<div class="grow"><div class="name">${l.name}</div><div class="meta">${l.tiles.length} tiles${data.best[l.id] ? ' · best ' + fmt(data.best[l.id]) : ''}</div></div><span class="chev">${ICONS.chevronR}</span></button>`).join('');
}
$('#board-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-layout]');
  if (b) confirmLeaveSaved(() => startMahjong('free', { layoutId: b.dataset.layout }));
});

// Level map: chapters of 20, stars per level, locked levels greyed out.
let openChapter = null;
let levelsByJourney = false; // true when journey.js drew #levels-list (it then handles its own taps)
const playMahjongLevel = (n) => confirmLeaveSaved(() => startMahjong('level', { level: n }));
function renderLevels() {
  levelsByJourney = !!journey.renderMahjongMap({ data, play: playMahjongLevel });
  if (levelsByJourney) return;
  const unlockedTo = data.level;
  const lastChapter = Math.floor((Math.min(unlockedTo, TOTAL_LEVELS) - 1) / LEVELS_PER_CHAPTER);
  if (openChapter === null) openChapter = lastChapter;
  const shown = Math.min(Math.max(lastChapter + 2, 5), TOTAL_LEVELS / LEVELS_PER_CHAPTER);
  let html = `<div class="meta-line">${TOTAL_LEVELS.toLocaleString()} levels · then endless</div>`;
  for (let c = 0; c < shown; c++) {
    const first = c * LEVELS_PER_CHAPTER + 1;
    const stars = Array.from({ length: LEVELS_PER_CHAPTER }, (_, k) => data.stars[first + k] || 0).reduce((a, b) => a + b, 0);
    const locked = first > unlockedTo;
    html += `<button class="item chapter${locked ? ' locked' : ''}" data-chapter="${c}"><div class="grow"><div class="name">${c + 1}. ${chapterName(c)}</div><div class="meta">Levels ${first}–${first + LEVELS_PER_CHAPTER - 1} · ★ ${stars}/${LEVELS_PER_CHAPTER * 3}</div></div><span class="chev">${locked ? ICONS.lock : openChapter === c ? ICONS.chevronD : ICONS.chevronR}</span></button>`;
    if (openChapter === c && !locked) {
      html += '<div class="lvl-grid">';
      for (let k = 0; k < LEVELS_PER_CHAPTER; k++) {
        const n = first + k, info = levelInfo(n), st = data.stars[n] || 0;
        const cls = n > unlockedTo ? 'locked' : n === unlockedTo ? 'current' : 'done';
        html += `<button class="lvl ${cls}${info.boss ? ' boss' : ''}" data-level="${n}" ${n > unlockedTo ? 'disabled' : ''}><b>${n}</b><small>${n < unlockedTo ? '★'.repeat(st) + '☆'.repeat(3 - st) : info.boss ? 'BOSS' : n === unlockedTo ? 'PLAY' : ''}</small></button>`;
      }
      html += '</div>';
    }
  }
  $('#levels-list').innerHTML = html;
}
$('#levels-list').addEventListener('click', (e) => {
  if (levelsByJourney) return;
  const lv = e.target.closest('[data-level]');
  if (lv) return confirmLeaveSaved(() => startMahjong('level', { level: +lv.dataset.level }));
  const ch = e.target.closest('[data-chapter]');
  if (ch && !ch.classList.contains('locked')) { openChapter = openChapter === +ch.dataset.chapter ? -1 : +ch.dataset.chapter; renderLevels(); }
});

function renderStats() {
  const s = data.stats;
  const stars = Object.values(data.stars).reduce((a, b) => a + b, 0);
  $('#stats-list').innerHTML = `<div class="stat-grid">
    <div class="stat"><b>${data.level - 1}</b><span>Levels cleared</span></div>
    <div class="stat"><b>${stars}</b><span>Stars earned</span></div>
    <div class="stat"><b>${s.won}</b><span>Boards won</span></div>
    <div class="stat"><b>${s.played ? Math.round((100 * s.won) / s.played) : 0}%</b><span>Win rate</span></div>
    <div class="stat"><b>${s.matches}</b><span>Pairs matched</span></div>
    <div class="stat"><b>${s.streak}</b><span>Daily streak</span></div>
    <div class="stat"><b>${data.hunt.level - 1}</b><span>Hunts solved</span></div>
    <div class="stat"><b>${Math.max(0, ...Object.values(data.hunt.best))}</b><span>Best Zen Hunt score</span></div>
  </div>` + LAYOUTS.filter((l) => data.best[l.id]).map((l) =>
    `<div class="item"><div class="grow"><div class="name">${l.name}</div><div class="meta">Best time</div></div><b>${fmt(data.best[l.id])}</b></div>`).join('');
}

// Theme select with short labels (B1), the unlock rule as a hint line, and a swatch row (§3.10).
const themeOk = (t) => data.level >= t.unlock || progress.playerLevel(data.xp).level >= t.plv;
const themeRule = (t) => `${t.name} unlocks at Mahjong level ${t.unlock} or player level ${t.plv}.`;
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
    if (el.type === 'checkbox') el.checked = !!data.settings[k];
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
$('#btn-reset').onclick = () => modal({
  title: 'Reset all progress?', body: 'Levels, stars, stats and best times will be erased.',
  actions: [['Erase everything', () => { const s = reset(); Object.assign(data, s); progress.backfill(data); meta.migrate(data); meta.migrateTrail(data); meta.migrateUnlocks(data); save(); applySettings(); show('home'); toast('Progress reset'); }, true], ['Cancel']],
});

function confirmLeaveSaved(go) {
  if (!data.saved) return go();
  modal({
    title: 'Start a new game?', body: `Your game on ${data.saved.title} will be lost.`,
    actions: [['Start new game', go, true], ['Continue saved game', resumeMahjong], ['Cancel']],
  });
}

$('#btn-continue').onclick = resumeMahjong;
$('#btn-play').onclick = () => {
  if (data.saved && data.saved.mode === 'level' && data.saved.level === data.level) return resumeMahjong();
  confirmLeaveSaved(() => startMahjong('level', { level: data.level }));
};
$('#btn-daily').onclick = () => {
  if (data.saved && data.saved.mode === 'daily' && data.saved.title.endsWith(todayKey().slice(5))) return resumeMahjong();
  confirmLeaveSaved(() => startMahjong('daily'));
};
$('#btn-hunt').onclick = () => startHunt(data.hunt.level);
$('#btn-boards').onclick = () => show('boards');
// #levels returns to the Journey tab when it was opened from there (WP3)
let levelsFrom = 'home';
$('#btn-levels').onclick = () => { levelsFrom = 'home'; show('levels'); };
$('#levels [data-home]').removeAttribute('data-home');
$('#levels .topbar .icon-btn').onclick = () => show(levelsFrom === 'journey' ? 'journey' : 'home');
$('#btn-stats').onclick = () => show('stats');
$('#tab-home').onclick = () => show('home');
$('#tab-journey').onclick = () => show('journey');
$('#tab-trophies').onclick = () => show('trophies');
$('#btn-settings').onclick = () => show('settings');
$$('.to-settings').forEach((b) => (b.onclick = () => show('settings')));
$('#app-version').textContent = native.APP_VERSION;
$$('[data-home]').forEach((b) => (b.onclick = () => show('home')));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !ghostClick(e) && $('#m-actions').children.length <= 2) closeModal(); });

// Keep the game saved if the app is backgrounded or closed.
document.addEventListener('visibilitychange', () => { if (document.hidden && current === 'game') persist(); });

// Android hardware back button (Capacitor App plugin), browser back elsewhere.
function goBack() {
  if (onboard.opened()) return onboard.back();
  if (modalOpen()) return closeModal();
  if (shell.back()) return;
  if (current === 'game') return $('#g-back').click();
  if (current === 'hunt') return $('#h-back').click();
  if (current === 'levels' && levelsFrom === 'journey') return show('journey');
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

fillIcons(document);
progress.backfill(data);
meta.migrate(data);
meta.migrateTrail(data);
meta.migrateUnlocks(data);
save();
shell.init({ data, save, show, confetti, toast, sfx, buzz, current: () => current, showGmap, applySettings, playMahjong: () => $('#btn-play').click() });
hub.init({ data, save, show, toast, openIntro: shell.openIntro, startWorkout: shell.startWorkout });
// shared env for the v3 feature modules (they talk to each other through events.js)
const v3env = {
  data, save, show, toast, modal, confetti, sfx, buzz, events, current: () => current,
  openIntro: shell.openIntro, startWorkout: shell.startWorkout, startHunt, startMahjong, playMahjongLevel, applySettings,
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
  G, H, data, startMahjong, startHunt, progress, games: GAMES, shell,
  startGame: (id, level) => shell.openIntro(id, level),
  startWorkout: () => shell.startWorkout(),
  show,
  events, campaigns, meta, achievements, quests, rate, remind, backup, native, onboard,
  journey, trophies, share, settings2,
};
// the mutable facade, so tests can stub requestReview / share / notifPermission (WP5)
window.__tilebloom.native = native.api;
