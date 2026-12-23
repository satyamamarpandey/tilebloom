// Per-game level map (#gmap), DESIGN-v6 §6.4: one list, a row for every ten levels; the row opens to a
// grid of level buttons. Renders only into #gmap-list (+ #gmap-title / #gmap-campaign).
import * as C from './campaigns.js';
import { ICONS } from './icons.js';

let env = null; // { data, save, show, openIntro, events, ... }

const $ = (s) => document.querySelector(s);

export function init(e) { env = e; }
export const _env = () => env;

let gmapFrom = 'intro';
// Where the open #gmap was opened from (always the intro since 4.0).
export const mapOrigin = () => gmapFrom;

function levelButton(n, cur, stars) {
  const cls = n < cur ? 'done' : n === cur ? 'current' : 'locked';
  const boss = n % 10 === 0;
  const s = stars[n] || 0;
  const mark = cls === 'done' ? `<span class="lvl-stars">${[1, 2, 3].map((k) => (k <= s ? ICONS.star : ICONS.starOutline)).join('')}</span>`
    : cls === 'current' ? '<span class="lvl-word">Next</span>' : `<span class="lvl-lock">${ICONS.lock}</span>`;
  const label = `Level ${n}${boss ? ', boss' : ''}${cls === 'done' ? `, ${s} star${s === 1 ? '' : 's'}` : cls === 'current' ? ', play next' : ', locked'}`;
  return `<button class="lvl ${cls}${boss ? ' boss' : ''}" data-glevel="${n}" aria-label="${label}"${cls === 'locked' ? ' disabled' : ''}>`
    + `<b>${n}</b>${mark}${boss ? '<span class="lvl-word">Boss</span>' : ''}</button>`;
}

// one block of ten: a row, and its grid unless the block is still locked
function block(id, k, cur, stars) {
  const first = k * C.STAGE + 1, last = first + C.STAGE - 1;
  const locked = cur < first, open = cur >= first && cur <= last;
  const ss = C.stageStars(env.data, id, k);
  const text = `<span class="row-text"><span>Levels ${first} to ${last}</span><span class="row-sub">${locked ? 'Locked' : `${ss.earned} of ${ss.max} stars`}</span></span>`;
  const end = `<span class="row-end is-chev">${locked ? ICONS.lock : ICONS.chevronD}</span>`;
  if (locked) return `<section class="stage st-locked" data-gstage="${k}"><div class="row stage-head">${text}${end}</div></section>`;
  let grid = '';
  for (let n = first; n <= last; n++) grid += levelButton(n, cur, stars);
  return `<section class="stage" data-gstage="${k}"><h2><button class="row stage-head" aria-expanded="${open}" aria-controls="gm-${k}">${text}${end}</button></h2>`
    + `<div class="lvls" id="gm-${k}"${open ? '' : ' hidden'}>${grid}</div></section>`;
}

// Puts the current level in the vertical centre of the list (instant; no ancestor scrolling).
function scrollToCurrent(list) {
  requestAnimationFrame(() => {
    const c = list.querySelector('.lvl.current');
    if (!c || !list.clientHeight) return;
    const lr = list.getBoundingClientRect(), nr = c.getBoundingClientRect();
    list.scrollTop += nr.top + nr.height / 2 - (lr.top + lr.height / 2);
  });
}

// Renders a game's map into #gmap-list. Returns true when it rendered.
export function renderGmap(id) {
  if (!env || !C.FOCUS_IDS.includes(id) || !$('#gmap-list')) return false;
  gmapFrom = 'intro';
  const data = env.data;
  const total = C.CAMPAIGNS[id], stages = total / C.STAGE;
  const cur = C.currentLevel(data, id), stars = C.starsOf(data, id);
  const curStage = C.stageOf(cur);
  const done = C.campaignProgress(data, id).complete;

  $('#gmap-title').textContent = C.NAMES[id];
  const strip = $('#gmap-campaign');
  strip.textContent = C.levelLabel(id, cur);
  strip.hidden = false;

  let html = '<div class="card2 group no-gap">';
  for (let k = 0; k < stages; k++) html += block(id, k, cur, stars);
  html += `<div id="gmap-finish" class="row finish${done ? ' done' : ''}"><span class="row-ic">${ICONS.flag}</span>`
    + `<span class="row-text"><span>Level ${total} · Campaign complete</span></span></div></div>`;
  if (cur > total) {
    // past the end, ten more at a time: the last four blocks and the next one
    html += '<div class="sec-head"><h2 class="t-h2">Endless</h2><span class="small">New levels keep coming, 10 at a time.</span></div><div class="card2 group no-gap">';
    const from = Math.max(stages, curStage - 3);
    if (from > stages) html += `<div class="row far-line"><span class="row-text"><span>Levels ${total + 1} to ${from * C.STAGE}</span><span class="row-sub">Complete</span></span></div>`;
    for (let k = from; k <= curStage + 1; k++) html += block(id, k, cur, stars);
    html += '</div>';
  }

  const list = $('#gmap-list');
  list.classList.add('jmap');
  list.innerHTML = html;
  list.onclick = (e) => {
    const lv = e.target.closest('[data-glevel]');
    if (lv) { if (!lv.disabled) env.openIntro(id, +lv.dataset.glevel); return; }
    const head = e.target.closest('.stage-head[aria-expanded]');
    if (!head) return;
    const open = head.getAttribute('aria-expanded') !== 'true';
    head.setAttribute('aria-expanded', String(open));
    document.getElementById(head.getAttribute('aria-controls')).hidden = !open;
  };
  scrollToCurrent(list);
  return true;
}
