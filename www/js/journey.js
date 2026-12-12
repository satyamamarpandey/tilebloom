// Journey screen and the shared path renderer for #gmap and #levels. DESIGN-v3 §3.2, §3.3.
// Owner: WP3. Renders only into #journey-list, #gmap-list (+ #gmap-title / #gmap-campaign) and #levels-list.
import * as C from './campaigns.js';
import * as P from './progress.js';
import { ICONS } from './icons.js';

let env = null; // { data, save, show, openIntro, startHunt, playMahjongLevel, events, ... }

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

const SKILL_COLOR = { mahjong: 'var(--accent)', zen: 'var(--good, #3ddc97)' };
const colorOf = (id) => SKILL_COLOR[id] || `var(--sk-${(P.gameMeta(id) || {}).skill || 'logic'})`;
const unlockedFor = (data, id) => id === 'zen' || id === 'mahjong' || P.isUnlocked(id, data);

export function init(e) { env = e; }
export const _env = () => env;

// ------------------------------------------------------------------ small pieces
function ring(frac, size = 44) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r, m = size / 2;
  return `<svg class="j-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">`
    + `<circle cx="${m}" cy="${m}" r="${r}" class="j-ring-bg"/>`
    + `<circle cx="${m}" cy="${m}" r="${r}" class="j-ring-fg" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - frac)).toFixed(2)}" transform="rotate(-90 ${m} ${m})"/></svg>`;
}
const bar = (frac, cls = 'j-bar') => `<span class="${cls}"><i style="width:${pct(frac)}"></i></span>`;
const starLine = (earned, max) => `<span class="j-stars">${icon('star')}<span>${fmt(earned)} / ${fmt(max)}</span></span>`;

// ------------------------------------------------------------------ Journey screen (§3.2)
export function renderJourney() {
  if (!env) return false;
  const list = document.getElementById('journey-list');
  if (!list) return false;
  const data = env.data;
  list.classList.add('jlist');
  const o = C.overall(data), t = C.totals();
  const hours = Math.round(C.totalSeconds() / 3600 / 10) * 10;
  const segs = C.CAMPAIGN_IDS.map((id) => {
    const p = C.campaignProgress(data, id);
    return `<span class="jt-seg" title="${esc(C.NAMES[id])} ${pct(p.frac)}" style="--c:${colorOf(id)}"><i style="width:${pct(p.frac)}"></i></span>`;
  }).join('');
  let total = list.querySelector('#journey-total');
  if (!total) { total = document.createElement('div'); total.id = 'journey-total'; total.className = 'card2'; }
  total.classList.add('jt');
  total.innerHTML = `<div class="jt-head"><span class="jt-icon">${icon('path')}</span>`
    + `<div class="jt-text"><div class="jt-title">Your journey</div>`
    + `<div class="jt-line"><b>${fmt(o.cleared)}</b> of ${fmt(t.levels)} levels · <b>${fmt(o.stagesDone)}</b> of ${fmt(t.stages)} stages</div></div>`
    + `<span class="jt-pct">${pct(o.frac)}</span></div>`
    + `<div class="jt-bar" role="img" aria-label="${fmt(o.cleared)} of ${fmt(t.levels)} levels cleared">${segs}</div>`
    + `<p class="jt-note">A full journey is about ${hours} hours of play. Take your time.</p>`
    + `<p class="jt-sub">${fmt(t.focusLevels)} focus levels in ${t.focusStages} stages · ${fmt(C.CAMPAIGNS.mahjong)} Mahjong boards in ${C.CAMPAIGNS.mahjong / C.CHAPTER} chapters · ${C.CAMPAIGNS.zen} Zen Hunts. Then endless play.</p>`;
  list.replaceChildren(total);
  list.insertAdjacentHTML('beforeend', C.CAMPAIGN_IDS.map((id) => campaignCard(data, id)).join(''));
  list.onclick = (e) => {
    const b = e.target.closest('[data-open]');
    if (b && !b.disabled) openCampaign(b.dataset.open);
    if (e.target.closest('[data-trail]') && env.startWorkout) env.startWorkout();
  };
  return true;
}

function campaignCard(data, id) {
  const name = C.NAMES[id];
  const style = `style="--skc:${colorOf(id)}"`;
  if (!unlockedFor(data, id)) {
    // 3.3: games unlock by finished Mind Trail stages
    const need = (P.gameMeta(id) || {}).stage || 1;
    const into = Math.max(0, Math.min(1, P.stagesDone(data) / Math.max(1, need)));
    return `<article class="jc card2 locked" id="jc-${id}" ${style}>
      <div class="jc-top"><span class="jc-icon">${icon('lock')}</span><div class="jc-head"><div class="jc-name">${esc(name)}</div>
      <div class="jc-sub">${fmt(C.CAMPAIGNS[id])} levels in ${C.CAMPAIGNS[id] / C.STAGE} stages</div></div></div>
      <div class="jc-line">Finish Mind Trail stage ${fmt(need)} to unlock</div>${bar(into)}
      <button class="btn tonal jc-open jc-trail" data-trail="${id}">${icon('path')}<span>Play Mind Trail</span></button>
    </article>`;
  }
  const p = C.campaignProgress(data, id), cur = C.currentLevel(data, id);
  const done = p.complete;
  const open = id === 'zen' ? `Play level ${fmt(cur)}` : 'Open map';
  const left = done ? '' : C.formatLeft(C.secondsLeft(data, id));
  return `<article class="jc card2${done ? ' complete' : ''}" id="jc-${id}" ${style}>
    <div class="jc-top"><span class="jc-icon">${icon(id)}</span>
      <div class="jc-head"><div class="jc-name">${esc(name)}</div><div class="jc-sub">${done ? 'Complete · playing endless' : esc(C.levelLabel(id, cur))}</div></div>
      <span class="jc-ring" aria-label="${pct(p.frac)} complete">${done ? `<span class="jc-crown">${icon('crown')}</span>` : `${ring(p.frac)}<span class="jc-pct">${pct(p.frac)}</span>`}</span>
    </div>
    <div class="jc-line">${done ? esc(C.levelLabel(id, cur)) : esc(C.stageLabel(id, cur))}</div>
    ${bar(p.frac)}
    <div class="jc-meta">${C.hasStars(id) ? starLine(p.stars, p.maxStars) : `<span>${fmt(p.cleared)} of ${fmt(p.total)} hunts</span>`}${left ? `<span class="jc-left">${left}</span>` : ''}</div>
    <button class="btn tonal jc-open" data-open="${id}">${icon(id === 'zen' ? 'zen' : 'map')}<span>${open}</span></button>
  </article>`;
}

let gmapFrom = 'intro';
// Where the open #gmap was opened from: 'journey' or 'intro' (for shell.back, see the WP3 notes).
export const mapOrigin = () => gmapFrom;

function openCampaign(id) {
  if (id === 'mahjong') return env.show('levels');
  if (id === 'zen') return env.startHunt(C.currentLevel(env.data, 'zen'));
  gmapFrom = 'journey';
  drawGmap(id, true);
  env.show('gmap');
}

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

function node(n, cur, stars, first, mahjong) {
  const cls = n < cur ? 'done' : n === cur ? 'current' : 'locked';
  const boss = n % 10 === 0;
  const s = stars[n] || 0;
  let small, tag = '';
  if (cls === 'done') small = '★'.repeat(s) + '☆'.repeat(Math.max(0, 3 - s));
  else if (boss) small = mahjong ? 'BOSS' : 'Boss';
  else if (cls === 'locked') small = `<span class="lvl-lock">${icon('lock')}</span>`;
  else small = mahjong ? 'PLAY' : '';
  if (cls === 'current' && (boss || !mahjong)) tag = `<i class="lvl-tag">${mahjong ? 'PLAY' : 'Play'}</i>`;
  const smallCls = cls === 'current' && mahjong && !boss ? ' class="as-tag"' : '';
  const label = `Level ${n}${boss ? ', boss' : ''}${cls === 'done' ? `, ${s} star${s === 1 ? '' : 's'}` : cls === 'current' ? ', play next' : ', locked'}`;
  return `<button class="lvl ${cls}${boss ? ' boss' : ''}" data-${mahjong ? 'level' : 'glevel'}="${n}" style="${place(n, first)}" aria-label="${label}"${cls === 'locked' ? ' disabled' : ''}>`
    + `${boss ? `<i class="lvl-crown">${icon('crown')}</i>` : ''}<b>${n}</b><small${smallCls}>${small}</small>${tag}</button>`;
}

function nodes(first, count, cur, stars, mahjong, extra = '') {
  let h = '';
  for (let n = first; n < first + count; n++) h += node(n, cur, stars, first, mahjong);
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
      : `${p.cleared} of ${total} · Stage ${s.stage + 1} of ${stages} · ${C.formatLeft(C.secondsLeft(data, id))}`;
    strip.innerHTML = `<span class="gc-strip-text">${esc(text)}</span>${bar(p.frac, 'gc-strip-bar')}`;
    strip.hidden = false;
  }

  const section = (k, endless) => {
    const first = k * C.STAGE + 1, last = first + C.STAGE - 1;
    const ss = C.stageStars(data, id, k);
    const state = ss.complete || cur > last ? (ss.perfect ? 'perfect' : 'complete') : cur >= first ? 'current' : 'locked';
    const canToggle = state !== 'locked';
    const open = !canToggle || (toggled.has(k) ? toggled.get(k) : k >= curStage - 1);
    const name = endless ? `Stage ${k + 1} · Endless` : `Stage ${k + 1} · ${esc(C.STAGE_NAMES[k])}`;
    let h = `<section class="stage st-${state}${open ? ' open' : ''}${endless ? ' endless' : ''}" data-gstage="${k}">`
      + header({ key: k, badge: k + 1, name, meta: `Levels ${first}–${last} · ★ ${ss.earned} / ${ss.max}`, state, open, canToggle });
    if (open) h += nodes(first, C.STAGE, cur, stars, false, ` data-stub-top data-stub-bottom${cur > last ? ' data-all-done' : ''}`);
    return h + '</section>';
  };
  const gate = (k, endless) => {
    const locked = k * C.STAGE + 1 > cur;
    return `<div class="gate${locked ? ' locked' : ''}" aria-hidden="true"><span class="gate-plaque">${icon(locked ? 'lock' : 'sparkle')}<span>${endless ? `Stage ${k + 1}` : esc(C.STAGE_NAMES[k])}</span></span></div>`;
  };

  let html = '';
  const fullTo = Math.min(curStage + 1, stages - 1);
  for (let k = 0; k <= fullTo; k++) html += (k ? gate(k) : '') + section(k);
  if (fullTo < stages - 1) {
    html += '<div class="far-list">';
    for (let k = fullTo + 1; k < stages; k++) html += farRow(`Stage ${k + 1} · ${esc(C.STAGE_NAMES[k])}`, `Levels ${k * 10 + 1}–${k * 10 + 10}`, ` data-gstage="${k}"`);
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

// ------------------------------------------------------------------ Mahjong map (#levels)
let mjEnv = null;
let openChapter = null;

// Renders the Mahjong path map into #levels-list. env: { data, play(level) }. Returns true when it rendered.
export function renderMahjongMap(mapEnv) {
  if (!mapEnv || !mapEnv.data || !$('#levels-list')) return false;
  mjEnv = mapEnv;
  openChapter = null;
  drawMahjong(true);
  return true;
}

function drawMahjong(scroll) {
  const data = mjEnv.data;
  const total = C.CAMPAIGNS.mahjong, CH = C.CHAPTER, JC = C.JOURNEY_CHAPTERS;
  const chapters = total / CH, journeys = chapters / JC;
  const cur = C.currentLevel(data, 'mahjong'), stars = C.starsOf(data, 'mahjong');
  const p = C.campaignProgress(data, 'mahjong');
  const lastChapter = Math.floor((Math.min(cur, total) - 1) / CH);
  const curChapter = Math.floor((cur - 1) / CH);
  if (openChapter === null) openChapter = curChapter;
  const shown = Math.min(Math.max(lastChapter + 2, 5), chapters);

  const info = C.stageInfo('mahjong', Math.min(cur, total));
  const stripText = p.complete ? `${fmt(total)} of ${fmt(total)} · Endless · Level ${fmt(cur)}`
    : `${fmt(p.cleared)} of ${fmt(total)} · Chapter ${info.chapter + 1} of ${chapters} · Journey ${C.ROMAN[info.journey - 1]} of ${C.ROMAN[journeys - 1]}`;
  let html = `<div class="jm-strip"><div class="jm-strip-text">${esc(stripText)}</div>${bar(p.frac, 'gc-strip-bar')}`
    + `<div class="jm-strip-sub">${p.complete ? 'Campaign complete · then endless' : `${fmt(total)} levels · then endless · ${esc(C.formatLeft(C.secondsLeft(data, 'mahjong')))}`}</div></div>`;

  const chapterSec = (c, endless) => {
    const first = c * CH + 1, last = first + CH - 1;
    let earned = 0, perfect = true;
    for (let n = first; n <= last; n++) { earned += stars[n] || 0; if ((stars[n] || 0) < 3) perfect = false; }
    const complete = (stars[last] || 0) > 0 || cur > last;
    const state = complete ? (perfect ? 'perfect' : 'complete') : cur >= first ? 'current' : 'locked';
    const open = openChapter === c && state !== 'locked';
    const name = endless ? `Endless · ${fmt(first)}–${fmt(last)}` : `${c + 1}. ${esc(C.stageInfo('mahjong', first).chapterName)}`;
    let h = `<section class="stage chapter st-${state}${open ? ' open' : ''}" data-chapter="${c}">`
      + header({ key: c, badge: endless ? icon('infinity') : c + 1, name, meta: `Levels ${fmt(first)}–${fmt(last)} · ★ ${earned} / ${CH * 3}`, state, open, canToggle: state !== 'locked' });
    if (open) h += nodes(first, CH, cur, stars, true);
    return h + '</section>';
  };
  const journeyHead = (j) => `<div class="journey-head"><span class="jh-badge">${C.ROMAN[j]}</span><span class="jh-text"><b>Journey ${C.ROMAN[j]}</b>`
    + `<span>Chapters ${j * JC + 1}–${(j + 1) * JC} · Levels ${fmt(j * JC * CH + 1)}–${fmt((j + 1) * JC * CH)}</span></span></div>`;

  for (let c = 0; c < shown; c++) {
    if (c % JC === 0) html += journeyHead(c / JC);
    html += chapterSec(c);
  }
  // the rest of the current Journey, then one plaque per remaining Journey
  const jShown = Math.floor((shown - 1) / JC);
  const restEnd = (jShown + 1) * JC;
  let far = '';
  if (shown < restEnd) far += farRow(`Chapters ${shown + 1}–${restEnd}`, `Levels ${fmt(shown * CH + 1)}–${fmt(restEnd * CH)}`);
  for (let j = jShown + 1; j < journeys; j++) {
    far += farRow(`Journey ${C.ROMAN[j]}`, `Chapters ${j * JC + 1}–${(j + 1) * JC} · ${fmt(JC * CH)} levels`, ' data-journey');
  }
  if (far) html += `<div class="far-list">${far}</div>`;
  html += finish('levels-finish', total, p.complete, p.complete ? 'You finished the campaign.' : '');
  if (cur > total) {
    html += endlessHead();
    for (let c = Math.max(chapters, curChapter - 1); c <= curChapter; c++) html += chapterSec(c, true);
  }

  const list = $('#levels-list');
  list.classList.add('jmap');
  list.innerHTML = html;
  list.onclick = (e) => {
    const lv = e.target.closest('[data-level]');
    if (lv) { if (!lv.disabled) mjEnv.play(+lv.dataset.level); return; }
    const h = e.target.closest('.stage-head');
    if (h && h.getAttribute('aria-disabled') !== 'true') {
      const c = +h.dataset.toggle;
      openChapter = openChapter === c ? -1 : c;
      drawMahjong(false);
    }
  };
  observe('levels', list);
  if (scroll) scrollToCurrent(list);
}
