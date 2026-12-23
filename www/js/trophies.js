// Trophies screen (#trophy-grid), badge art and the Me tab's count. DESIGN-v3 §3.9. Owner: WP4.
// No DOM access at import time (medal() and hasNew() are pure string/data helpers).
import { ACHIEVEMENTS, ACTIVE, byId, progressOf, shown } from './achievements.js';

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

// ---------------------------------------------------------------- badge art (inline SVG)
// Glyphs on a 24×24 grid, stroked; one per group.
const GLYPH = {
  'First steps': '<path d="M12 21v-8"/><path d="M12 13c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5z"/><path d="M12 11c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5z"/>',
  Stars: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  Streak: '<path d="M12 21.5a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z"/>',
  'Daily goal': '<path d="M13 2.5L4.5 14H11l-1 7.5L18.5 10H12z"/>',
  Daily: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  Stages: '<path d="M6 21V3.5"/><path d="M6 4h11l-2.5 4 2.5 4H6"/>',
  Bosses: '<path d="M4 18.5h16"/><path d="M4.5 18.5L3.5 8l5 4 3.5-7 3.5 7 5-4-1 10.5"/>',
  Campaigns: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3.5 4"/><path d="M16 6h3a3 3 0 0 1-3.5 4"/><path d="M12 13v4"/><path d="M8 20.5h8"/>',
  Mahjong: '<rect x="3.5" y="4" width="8" height="12" rx="2"/><rect x="12.5" y="8" width="8" height="12" rx="2"/><circle cx="7.5" cy="10" r="1.3"/><circle cx="16.5" cy="14" r="1.3"/>',
  Zen: '<path d="M12 21c-4-2-7-5-7-9 3 0 5 1 7 3 2-2 4-3 7-3 0 4-3 7-7 9z"/><path d="M12 15c-1.2-3.8-1.2-7.4 0-11 1.2 3.6 1.2 7.2 0 11z"/>',
  Level: '<path d="M6 13.5l6-6 6 6"/><path d="M6 19l6-6 6 6"/>',
  Words: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 15.5l3.5-8 3.5 8M9.8 12.8h4.4"/>',
  Focus: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  Quests: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.2l2.8 2.8 5.2-6"/>',
};
// ribbon colours per group (skill tokens with fallbacks)
const RIBBON = {
  'First steps': 'var(--sk-logic, #5fe3ab)', Stars: 'var(--star, #ffd76a)', Streak: 'var(--sk-speed, #ffc266)',
  'Daily goal': 'var(--sk-attention, #6fd3ff)', Daily: 'var(--sk-words, #ffd36f)', Stages: 'var(--sk-logic, #5fe3ab)', Bosses: 'var(--sk-flex, #ff9cc7)',
  Campaigns: 'var(--sk-memory, #c4a5ff)', Mahjong: 'var(--sk-attention, #6fd3ff)', Zen: 'var(--sk-logic, #5fe3ab)',
  Level: 'var(--sk-memory, #c4a5ff)', Words: 'var(--sk-words, #9fd86b)', Focus: 'var(--sk-attention, #6fd3ff)', Quests: 'var(--sk-flex, #ff9cc7)',
};
const TIER = {
  1: { name: 'Bronze', hi: '#f2c194', lo: '#9a5a2c', rim: '#6b3c1a', ink: '#4a2810' },
  2: { name: 'Silver', hi: '#f4f7fa', lo: '#9aa6b2', rim: '#5d6873', ink: '#2f3740' },
  3: { name: 'Gold', hi: '#fff1b0', lo: '#d39a22', rim: '#8a5f0c', ink: '#5a3c04' },
};
export const tierName = (t) => (TIER[t] || TIER[1]).name;
let uid = 0;
// Medal: ribbon, tier-tinted disc, group glyph, and 1–3 notches (tier without relying on colour).
export function medal(a, earned = true, size = 56) {
  if (typeof a === 'string') a = byId(a);
  if (!a) return '';
  const t = TIER[a.tier] || TIER[1];
  const id = `tbm${++uid}`;
  const notches = Array.from({ length: a.tier }, (_, i) => {
    const x = 32 + (i - (a.tier - 1) / 2) * 7;
    return `<path d="M${x - 2.6} 59.5l2.6-3.2 2.6 3.2z" />`;
  }).join('');
  const glyph = `<g transform="translate(20 32)" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[a.group] || GLYPH.Quests}</g>`;
  if (!earned) {
    return `<svg class="medal locked" viewBox="0 0 64 72" width="${size}" height="${Math.round(size * 72 / 64)}" aria-hidden="true">`
      + '<path d="M20 2h10l5 20H25z" fill="rgba(255,255,255,.10)"/><path d="M34 2h10l-5 20H29z" fill="rgba(255,255,255,.16)"/>'
      + '<circle cx="32" cy="44" r="22" fill="rgba(0,0,0,.22)" stroke="rgba(255,255,255,.38)" stroke-width="2" stroke-dasharray="4 3"/>'
      + `<g stroke="rgba(255,255,255,.55)" color="rgba(255,255,255,.55)">${glyph}</g>`
      + `<g fill="rgba(255,255,255,.45)">${notches}</g></svg>`;
  }
  return `<svg class="medal earned tier-${a.tier}" viewBox="0 0 64 72" width="${size}" height="${Math.round(size * 72 / 64)}" aria-hidden="true">`
    + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.hi}"/><stop offset="1" stop-color="${t.lo}"/></linearGradient></defs>`
    + `<path d="M20 2h10l5 20H25z" fill="${RIBBON[a.group]}"/><path d="M34 2h10l-5 20H29z" fill="${RIBBON[a.group]}" opacity=".78"/>`
    + `<circle cx="32" cy="44" r="22" fill="url(#${id})" stroke="${t.rim}" stroke-width="2"/>`
    + `<circle cx="32" cy="44" r="17.5" fill="none" stroke="${t.rim}" stroke-opacity=".35" stroke-width="1.2"/>`
    + '<path d="M17 36a17 17 0 0 1 12-9" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>'
    + `<g stroke="${t.ink}" color="${t.ink}">${glyph}</g>`
    + `<g fill="${t.ink}">${notches}</g></svg>`;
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

function tileHtml(data, a, i) {
  const ach = v3(data).ach || {}, seen = v3(data).achSeen || {};
  const day = ach[a.id];
  const p = progressOf(data, a.id);
  const earned = !!day;
  const isNew = earned && !seen[a.id];
  const sub = earned
    ? `<span class="t-date">${esc(fmtDay(day))}</span>`
    : `<span class="t-bar" aria-hidden="true"><i style="width:${Math.round((100 * p.value) / (p.target || 1))}%"></i></span><span class="t-prog">${fmtN(p.value)} / ${fmtN(p.target)}</span>`;
  const label = `${a.name}, ${tierName(a.tier)}. ${earned ? `Earned ${fmtDay(day)}` : `${fmtN(p.value)} of ${fmtN(p.target)}`}`;
  return `<button class="trophy ${earned ? 'earned' : 'locked'} tier-${a.tier}${isNew ? ' is-new' : ''}" data-ach="${a.id}" style="--i:${Math.min(i, 8)}" aria-label="${esc(label)}">`
    + `<span class="t-medal">${medal(a, earned)}</span>`
    + `<span class="t-name">${esc(a.name)}</span>${sub}${isNew ? '<span class="t-new" aria-hidden="true"></span>' : ''}</button>`;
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
  grid.innerHTML = `<div class="t-summary card2"><div class="t-sum-bar" aria-hidden="true"><i style="width:${Math.round((100 * n) / total)}%"></i></div>`
    + `<div class="small">${n === 0 ? 'Trophies come from playing: clear levels, keep a streak, solve the word of the day. None are secret.' : `${n} of ${total} trophies earned. Tap one to see how it is earned.`}</div></div>`
    + active.map((a, i) => tileHtml(data, a, i)).join('')
    + (classic.length ? `<div class="sec-title t-classic">Classic</div>${classic.map((a, i) => tileHtml(data, a, i)).join('')}` : '');
  // seen once viewed (the tile keeps its dot for this visit; the tab's count clears)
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
  const status = day
    ? `<span class="t-sheet-status">Earned ${esc(fmtDay(day))}</span>`
    : `<span class="t-sheet-status"><span class="t-bar"><i style="width:${Math.round((100 * p.value) / (p.target || 1))}%"></i></span>${fmtN(p.value)} / ${fmtN(p.target)}</span>`;
  env.modal({
    title: a.name,
    body: `<span class="t-sheet">${medal(a, !!day, 88)}<span class="t-sheet-desc">${esc(a.desc)}</span>${status}</span>`, // 5.2: no tier line
    actions: [['Close', null, true]],
  });
}
export const _env = () => env;
