// Per-game level map (#gmap): the path renderer. DESIGN-v3 §3.3. 4.0 (DESIGN-v4 §3.3): the Journey tab
// and the Mahjong map are gone; the 10-level groups are called zones. Renders only into #gmap-list
// (+ #gmap-title / #gmap-campaign).
import * as C from './campaigns.js';
import * as P from './progress.js';
import { ICONS } from './icons.js';

let env = null; // { data, save, show, openIntro, events, ... }

const $ = (s) => document.querySelector(s);
const fmt = (n) => Number(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (f) => `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`;

// Icons that icons.js (WP1) may not have yet: use its version when present.
const svg = (body) => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const LOCAL = {
  crown: svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor" fill-opacity=".25"/><path d="M5 19h14"/>'),
  flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5" fill="currentColor" fill-opacity=".25"/>'),
  infinity: svg('<path d="M12 12c-2-3-4-4.5-6-4.5a4.5 4.5 0 0 0 0 9c2 0 4-1.5 6-4.5zm0 0c2 3 4 4.5 6 4.5a4.5 4.5 0 0 0 0-9c-2 0-4 1.5-6 4.5z"/>'),
  path: svg('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>'),
  chevronD: svg('<path d="M6 9l6 6 6-6"/>'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" fill="currentColor" fill-opacity=".25"/>'),
};
const icon = (name) => ICONS[name] || LOCAL[name] || '';


export function init(e) { env = e; }
export const _env = () => env;

// ------------------------------------------------------------------ small pieces
const bar = (frac, cls = 'j-bar') => `<span class="${cls}"><i style="width:${pct(frac)}"></i></span>`;

let gmapFrom = 'intro';
// Where the open #gmap was opened from (always the intro since 4.0).
export const mapOrigin = () => gmapFrom;

// ------------------------------------------------------------------ shared path pieces (§3.3)
// Serpentine placement for 5 and 10 columns: rows alternate direction through the whole campaign, so
// the path continues from one stage (or chapter) into the next. CSS picks the variables per size class.
function place(n, first) {
  let s = '';
  for (const cols of [5, 10]) {
    const p = n - 1, g = Math.floor(p / cols), row = g - Math.floor((first - 1) / cols) + 1;
    const col = g % 2 ? cols - (p % cols) : (p % cols) + 1;
    s += `--r${cols}:${row};--c${cols}:${col};`;
  }
  return s;
}

function node(n, cur, stars, first) {
  const cls = n < cur ? 'done' : n === cur ? 'current' : 'locked';
  const boss = n % 10 === 0;
  const s = stars[n] || 0;
  let small, tag = '';
  if (cls === 'done') small = '★'.repeat(s) + '☆'.repeat(Math.max(0, 3 - s));
  else if (boss) small = 'Boss';
  else if (cls === 'locked') small = `<span class="lvl-lock">${icon('lock')}</span>`;
  else small = '';
  if (cls === 'current') tag = '<i class="lvl-tag">Play</i>';
  const label = `Level ${n}${boss ? ', boss' : ''}${cls === 'done' ? `, ${s} star${s === 1 ? '' : 's'}` : cls === 'current' ? ', play next' : ', locked'}`;
  return `<button class="lvl ${cls}${boss ? ' boss' : ''}" data-glevel="${n}" style="${place(n, first)}" aria-label="${label}"${cls === 'locked' ? ' disabled' : ''}>`
    + `${boss ? `<i class="lvl-crown">${icon('crown')}</i>` : ''}<b>${n}</b><small>${small}</small>${tag}</button>`;
}

function nodes(first, count, cur, stars, extra = '') {
  let h = '';
  for (let n = first; n < first + count; n++) h += node(n, cur, stars, first);
  const doneTo = Math.min(Math.max(cur - first, -1), count - 1); // index of the current node (or the last done one)
  return `<div class="lvls" style="--rows5:${Math.ceil(count / 5)};--rows10:${Math.ceil(count / 10)}" data-done="${doneTo}"${extra}>`
    + `<svg class="path-line" aria-hidden="true"></svg>${h}</div>`;
}

function chip(state) {
  const m = {
    perfect: [icon('crown'), 'Perfect'], complete: [icon('check'), 'Complete'],
    current: [icon('sparkle'), 'Current'], locked: [icon('lock'), 'Locked'],
  }[state];
  return m ? `<span class="sh-chip ${state}">${m[0]}<span>${m[1]}</span></span>` : '';
}

function header({ key, badge, name, meta, state, open, canToggle }) {
  const b = state === 'locked' ? icon('lock') : state === 'perfect' ? icon('crown') : state === 'complete' ? icon('check') : badge;
  return `<button class="stage-head" data-toggle="${key}" aria-expanded="${open}"${canToggle ? '' : ' aria-disabled="true"'}>`
    + `<span class="sh-badge">${b}</span><span class="sh-text"><span class="sh-name">${name}</span><span class="sh-meta">${meta}</span></span>`
    + `${chip(state)}${canToggle ? `<span class="sh-chev">${icon('chevronD')}</span>` : ''}</button>`;
}

// A ResizeObserver redraws each section's connector whenever its layout changes (first show, rotation).
const observers = {};
function observe(key, list) {
  if (observers[key]) observers[key].disconnect();
  const els = list.querySelectorAll('.lvls');
  if (typeof ResizeObserver === 'undefined') { requestAnimationFrame(() => els.forEach(drawPath)); return; }
  observers[key] = new ResizeObserver((entries) => entries.forEach((e) => drawPath(e.target)));
  els.forEach((el) => observers[key].observe(el));
}

const f1 = (v) => v.toFixed(1);
function drawPath(el) {
  const svgEl = el.querySelector('.path-line');
  const box = el.getBoundingClientRect();
  if (!svgEl || !box.width) return;
  const pts = [...el.querySelectorAll('.lvl')].map((b) => {
    const r = b.getBoundingClientRect();
    return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, r.width];
  });
  if (!pts.length) return;
  const W = box.width, H = box.height;
  const seg = (a, b) => {
    if (Math.abs(a[1] - b[1]) < 4) return ` L${f1(b[0])} ${f1(b[1])}`;
    const side = a[0] > W / 2 ? 1 : -1, k = Math.max(a[2], b[2]) * 0.62;
    return ` C${f1(a[0] + side * k)} ${f1(a[1])} ${f1(b[0] + side * k)} ${f1(b[1])} ${f1(b[0])} ${f1(b[1])}`;
  };
  const build = (to) => {
    let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
    for (let i = 0; i < to; i++) d += seg(pts[i], pts[i + 1]);
    return d;
  };
  const first = pts[0], last = pts[pts.length - 1];
  const stubTop = el.dataset.stubTop != null ? `M${f1(first[0])} -16 L${f1(first[0])} ${f1(first[1])} ` : '';
  const stubBottom = el.dataset.stubBottom != null ? ` M${f1(last[0])} ${f1(last[1])} L${f1(last[0])} ${f1(H + 16)}` : '';
  const doneTo = +el.dataset.done;
  const rest = stubTop + build(pts.length - 1) + stubBottom;
  const done = doneTo >= 0 ? stubTop + build(doneTo) + (el.dataset.allDone != null ? stubBottom : '') : '';
  svgEl.setAttribute('viewBox', `0 0 ${f1(W)} ${f1(H)}`);
  svgEl.setAttribute('width', f1(W));
  svgEl.setAttribute('height', f1(H));
  svgEl.innerHTML = `<path class="pl-rest" d="${rest}"/>${done ? `<path class="pl-done" d="${done}"/>` : ''}`;
}

// Puts the current node in the vertical centre of the list (instant; no ancestor scrolling).
function scrollToCurrent(list) {
  requestAnimationFrame(() => {
    const c = list.querySelector('.lvl.current');
    if (!c || !list.clientHeight) return;
    const lr = list.getBoundingClientRect(), nr = c.getBoundingClientRect();
    list.scrollTop += nr.top + nr.height / 2 - (lr.top + lr.height / 2);
  });
}

function finish(domId, total, done, sub) {
  return `<div id="${domId}" class="finish${done ? ' done' : ''}"><span class="finish-ic">${icon('flag')}</span>`
    + `<span class="finish-text"><b>Level ${fmt(total)} · Campaign complete</b>${sub ? `<span>${esc(sub)}</span>` : ''}</span></div>`;
}
const endlessHead = () => `<div class="endless-head"><span class="endless-ic">${icon('infinity')}</span><span class="endless-text"><b>Endless</b><span>New levels keep coming, 10 at a time.</span></span></div>`;
const farRow = (name, meta, extra = '') => `<section class="stage far"${extra}><span class="far-ic">${icon('lock')}</span><span class="far-name">${name}</span><span class="far-meta">${meta}</span></section>`;

// ------------------------------------------------------------------ focus game map (#gmap)
const gmapOpen = {}; // id -> Map(stage -> open) for stages the player toggled since opening the map

// Renders the path map for a focus game into #gmap-list. Returns true when it rendered.
export function renderGmap(id) {
  if (!env || !C.FOCUS_IDS.includes(id) || !$('#gmap-list')) return false;
  gmapFrom = 'intro';
  drawGmap(id, true);
  return true;
}

function drawGmap(id, scroll) {
  const data = env.data;
  const total = C.CAMPAIGNS[id], stages = total / C.STAGE;
  const cur = C.currentLevel(data, id), stars = C.starsOf(data, id);
  const curStage = C.stageOf(cur);
  const p = C.campaignProgress(data, id);
  if (scroll || !gmapOpen[id]) gmapOpen[id] = new Map();
  const toggled = gmapOpen[id];

  $('#gmap-title').textContent = `${C.NAMES[id]} levels`;
  const strip = $('#gmap-campaign');
  if (strip) {
    const s = C.stageInfo(id, cur);
    const text = p.complete ? `${total} of ${total} · Endless · Level ${fmt(cur)}`
      : `${p.cleared} of ${total} · Zone ${s.stage + 1} of ${stages} · ${C.formatLeft(C.secondsLeft(data, id))}`;
    strip.innerHTML = `<span class="gc-strip-text">${esc(text)}</span>${bar(p.frac, 'gc-strip-bar')}`;
    strip.hidden = false;
  }

  const section = (k, endless) => {
    const first = k * C.STAGE + 1, last = first + C.STAGE - 1;
    const ss = C.stageStars(data, id, k);
    const state = ss.complete || cur > last ? (ss.perfect ? 'perfect' : 'complete') : cur >= first ? 'current' : 'locked';
    const canToggle = state !== 'locked';
    const open = !canToggle || (toggled.has(k) ? toggled.get(k) : k >= curStage - 1);
    const name = endless ? `Zone ${k + 1} · Endless` : `Zone ${k + 1} · ${esc(C.STAGE_NAMES[k])}`;
    let h = `<section class="stage st-${state}${open ? ' open' : ''}${endless ? ' endless' : ''}" data-gstage="${k}">`
      + header({ key: k, badge: k + 1, name, meta: `Levels ${first}–${last} · ★ ${ss.earned} / ${ss.max}`, state, open, canToggle });
    if (open) h += nodes(first, C.STAGE, cur, stars, ` data-stub-top data-stub-bottom${cur > last ? ' data-all-done' : ''}`);
    return h + '</section>';
  };
  const gate = (k, endless) => {
    const locked = k * C.STAGE + 1 > cur;
    return `<div class="gate${locked ? ' locked' : ''}" aria-hidden="true"><span class="gate-plaque">${icon(locked ? 'lock' : 'sparkle')}<span>${endless ? `Zone ${k + 1}` : esc(C.STAGE_NAMES[k])}</span></span></div>`;
  };

  let html = '';
  const fullTo = Math.min(curStage + 1, stages - 1);
  for (let k = 0; k <= fullTo; k++) html += (k ? gate(k) : '') + section(k);
  if (fullTo < stages - 1) {
    html += '<div class="far-list">';
    for (let k = fullTo + 1; k < stages; k++) html += farRow(`Zone ${k + 1} · ${esc(C.STAGE_NAMES[k])}`, `Levels ${k * 10 + 1}–${k * 10 + 10}`, ` data-gstage="${k}"`);
    html += '</div>';
  }
  html += finish('gmap-finish', total, p.complete, p.complete ? 'You finished the campaign.' : C.formatLeft(C.secondsLeft(data, id)));
  if (cur > total) {
    html += endlessHead();
    const from = Math.max(stages, curStage - 3);
    if (from > stages) html += `<div class="far-line">Levels ${total + 1}–${from * 10} cleared</div>`;
    for (let k = from; k <= curStage + 1; k++) html += (k > from ? gate(k, true) : '') + section(k, true);
  }

  const list = $('#gmap-list');
  list.classList.add('jmap');
  list.innerHTML = html;
  list.onclick = (e) => {
    const lv = e.target.closest('[data-glevel]');
    if (lv) { if (!lv.disabled) env.openIntro(id, +lv.dataset.glevel); return; }
    const h = e.target.closest('.stage-head');
    if (h && h.getAttribute('aria-disabled') !== 'true') {
      toggled.set(+h.dataset.toggle, h.getAttribute('aria-expanded') !== 'true');
      drawGmap(id, false);
    }
  };
  observe('gmap', list);
  if (scroll) scrollToCurrent(list);
}
