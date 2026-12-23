// Trophies screen (#trophy-grid), the trophy tile and the Me tab's count. DESIGN-v6 §6.12.
// No DOM access at import time (medal() and hasNew() are pure string/data helpers).
import { byId, progressOf, shown } from './achievements.js';
import { ICONS } from './icons.js';

let env = null;
export function init(e) {
  env = e;
  if (typeof document === 'undefined') return;
  const grid = document.getElementById('trophy-grid');
  if (grid) grid.addEventListener('click', (ev) => {
    const t = ev.target.closest('.trophy[data-ach]');
    if (t) openSheet(t.dataset.ach);
  });
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => Math.round(n).toLocaleString('en-US');
export function fmtDay(day) {
  if (!day || typeof day !== 'string') return '';
  const [y, m, d] = day.split('-').map(Number);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] || '';
  return `${d} ${mon} ${y}`;
}

// ---------------------------------------------------------------- the tile (one icon per group)
const svg = (body) => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const GLYPH = {
  'First steps': svg('<path d="M12 20.5V12"/><path d="M12 13.5c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5z"/><path d="M12 11c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5z"/>'),
  Stars: ICONS.starOutline, Streak: ICONS.flame, 'Daily goal': ICONS.done, Daily: ICONS.calendar, Stages: ICONS.flag,
  Bosses: svg('<path d="M4.5 18.5 3.5 8l5 4L12 5l3.5 7 5-4-1 10.5z"/>'),
  Campaigns: ICONS.trophy, Mahjong: ICONS.twin, Zen: ICONS.sparkle, Level: ICONS.up, Words: ICONS.textSize, Focus: ICONS.target, Quests: ICONS.done,
};
// Brass when earned, --well when not (css/v3/meta.css .medal); size in px.
export function medal(a, earned = true, size = 48) {
  if (typeof a === 'string') a = byId(a);
  if (!a) return '';
  return `<span class="medal ${earned ? 'earned' : 'locked'}" style="--m:${size}px" aria-hidden="true">${GLYPH[a.group] || ICONS.trophy}</span>`;
}

// ---------------------------------------------------------------- screen
const v3 = (data) => (data && data.v3) || {};
// → true when an earned badge has not been seen yet (Trophies tab dot)
export function newCount(data) {
  const { ach = {}, achSeen = {} } = v3(data);
  return Object.keys(ach).filter((id) => ach[id] && !achSeen[id] && byId(id) && !byId(id).retired).length;
}
export const hasNew = (data) => newCount(data) > 0;
export function earnedCount(data) {
  const ach = v3(data).ach || {};
  return shown(data).filter((a) => ach[a.id]).length;
}
// active trophies plus the retired ones already earned (DESIGN-v4 §2.4)
export const totalCount = (data) => shown(data).length;

const progress = (p) => `${fmtN(p.value)} / ${fmtN(p.target)}`;
function tileHtml(data, a, i) {
  const ach = v3(data).ach || {}, seen = v3(data).achSeen || {};
  const day = ach[a.id];
  const p = progressOf(data, a.id);
  const isNew = !!day && !seen[a.id];
  const sub = day ? `<span class="t-date">${esc(fmtDay(day))}</span>`
    : `<span class="t-rule">${esc(a.desc)}</span>${p.target > 1 ? `<span class="t-prog">${progress(p)}</span>` : ''}`;
  const label = `${a.name}. ${day ? `${isNew ? 'New. ' : ''}Earned ${fmtDay(day)}` : `Not earned yet. ${a.desc} ${fmtN(p.value)} of ${fmtN(p.target)}`}`;
  return `<button class="trophy ${day ? 'earned' : 'locked'}${isNew ? ' is-new' : ''}" data-ach="${a.id}" style="--i:${Math.min(i, 8)}" aria-label="${esc(label)}">`
    + `<span class="t-top">${medal(a, !!day)}${isNew ? '<span class="badge">New</span>' : ''}</span>`
    + `<span class="t-name">${esc(a.name)}</span>${sub}</button>`;
}

// Renders #trophy-grid and #trophy-count. Called by app.show('trophies'). Marks earned badges seen.
export function render() {
  if (!env || typeof document === 'undefined') return;
  const data = env.data;
  const grid = document.getElementById('trophy-grid');
  if (!grid) return;
  const n = earnedCount(data);
  const total = totalCount(data);
  const count = document.getElementById('trophy-count');
  if (count) count.textContent = `${n} of ${total}`;
  const list = shown(data);
  const active = list.filter((a) => !a.retired), classic = list.filter((a) => a.retired);
  grid.innerHTML = (n ? '' : '<p class="t-none small">Trophies come from playing: clear levels, keep a streak, solve the word of the day.</p>')
    + active.map((a, i) => tileHtml(data, a, i)).join('')
    + (classic.length ? `<h2 class="sec-title t-classic">Classic</h2>${classic.map((a, i) => tileHtml(data, a, i)).join('')}` : '');
  // seen once viewed (the tile keeps its badge for this visit; the tab's count clears)
  const d3 = data.v3 = data.v3 || {};
  d3.achSeen = d3.achSeen || {};
  let changed = false;
  for (const id of Object.keys(d3.ach || {})) if (!d3.achSeen[id]) { d3.achSeen[id] = true; changed = true; }
  if (changed && env.save) env.save();
  updateDot();
}

// the number on the Me tab (DESIGN-v6 §2.6: a count, never a coloured dot)
export function updateDot() {
  if (!env || typeof document === 'undefined') return;
  const box = document.querySelector('#tabbar .tab-count');
  if (!box) return;
  const n = newCount(env.data);
  box.hidden = !n;
  box.innerHTML = n ? `<span aria-hidden="true">${n > 9 ? '9+' : n}</span><span class="vh">, ${n} new ${n === 1 ? 'trophy' : 'trophies'}</span>` : '';
}

export function openSheet(id) {
  const a = byId(id);
  if (!a || !env || !env.modal) return;
  const data = env.data;
  const day = (v3(data).ach || {})[id];
  const p = progressOf(data, id);
  env.modal({
    title: a.name, art: medal(a, !!day, 72),
    body: `<span class="t-sheet-desc">${esc(a.desc)}</span><span class="t-sheet-status">${day ? `Earned ${esc(fmtDay(day))}` : p.target > 1 ? progress(p) : 'Not earned yet'}</span>`,
    actions: [...(day ? [['Share', () => env.events.emit('share-trophy', { name: a.name })]] : []), ['Close', null, false]],
  });
}
export const _env = () => env;
