// Month calendar sheet (DESIGN-v5 §3.4). monthGrid is pure; open() fills #calendar.
// Marks, shape first: tick in a filled circle = goal done; flower = all five daily puzzles solved;
// drop = covered by a rain check; ring = today; a plain number = no play.
import * as P from './progress.js';
import { ICONS } from './icons.js';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SPAN = 12; // the current month and the 11 before it
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOW2 = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']; // narrow sheets and large text
const p2 = (x) => String(x).padStart(2, '0');
const keyOf = (y, m, d) => `${y}-${p2(m + 1)}-${p2(d)}`;
const ym = (k) => ({ year: +k.slice(0, 4), month: +k.slice(5, 7) - 1 });
const idx = (o) => o.year * 12 + o.month;
const fromIdx = (i) => ({ year: Math.floor(i / 12), month: ((i % 12) + 12) % 12 });

// A flower day: the five daily puzzles all solved (v3.daily.log, one character per slot).
export const flowerDay = (data, k) => /^[1-3]{5}$/.test(String((((data.v3 || {}).daily || {}).log || {})[k] || ''));

// The earliest month the sheet can show: the month of v3.firstDay (or of the oldest marked day, for
// saves older than v3), but at most SPAN - 1 months before the current one.
export function limits(data, D = P.today()) {
  const cur = idx(ym(D));
  const keys = Object.keys(((data.streak || {}).days) || {});
  const fd = (data.v3 || {}).firstDay;
  if (fd) keys.push(fd);
  const first = keys.length ? keys.reduce((a, b) => (b < a ? b : a)) : D;
  return { min: fromIdx(Math.max(cur - (SPAN - 1), Math.min(cur, idx(ym(first))))), max: fromIdx(cur) };
}

// month: 0 = January. → { year, month, title, cells, prev, next }; cells: Monday first, null pads.
export function monthGrid(year, month, data, D = P.today()) {
  const days = ((data.streak || {}).days) || {};
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const len = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= len; d++) {
    const k = keyOf(year, month, d);
    const v = days[k];
    const flower = flowerDay(data, k);
    const mark = flower ? 'flower' : v === 1 ? 'goal' : v === 2 ? 'rain' : null;
    const today = k === D;
    const wd = WEEKDAYS[(lead + d - 1) % 7];
    const what = mark === 'flower' ? 'goal done, all five solved' : mark === 'goal' ? 'goal done'
      : mark === 'rain' ? 'covered by a rain check' : k > D ? '' : today ? 'not played yet' : 'not played';
    const label = `${wd} ${d} ${MONTHS[month]}${today ? ', today' : ''}${what ? `: ${what}` : ''}`;
    cells.push({ key: k, n: d, mark, today, future: k > D, label });
  }
  while (cells.length % 7) cells.push(null);
  const lim = limits(data, D);
  const here = idx({ year, month });
  return {
    year, month, title: `${MONTHS[month]} ${year}`, cells,
    prev: here > idx(lim.min) ? fromIdx(here - 1) : null,
    next: here < idx(lim.max) ? fromIdx(here + 1) : null,
  };
}

export function streakLine(data, D = P.today()) {
  const s = P.shownStreak(data, D), best = (data.streak || {}).best || 0;
  return s > 0 ? `${s} day${s === 1 ? '' : 's'} in a row · best ${Math.max(best, s)}` : `No streak yet · best ${best}`;
}
export const rainLine = (data) => `Rain checks: ${Math.min(P.RAIN.cap, (data.streak || {}).freezes || 0)} of ${P.RAIN.cap}. One covers a day you miss. You earn one every ${P.RAIN.every} days.`;

const markIcon = (m) => (m === 'flower' ? ICONS.bloom : m === 'goal' ? ICONS.check : m === 'rain' ? ICONS.drop : '');
export function gridHTML(g) {
  const head = DOW.map((d, i) => `<span><i class="d3">${d}</i><i class="d2">${DOW2[i]}</i></span>`).join('');
  const cells = g.cells.map((c) => (c
    ? `<span class="cal-cell${c.mark ? ` m-${c.mark}` : ''}${c.today ? ' today' : ''}${c.future ? ' future' : ''}" data-day="${c.key}" role="img" aria-label="${c.label}"><b>${c.n}</b>${c.mark ? `<span class="cal-mark">${markIcon(c.mark)}</span>` : ''}</span>`
    : '<span class="cal-cell pad" aria-hidden="true"></span>')).join('');
  return `<div class="cal-head" aria-hidden="true">${head}</div><div class="cal-grid" id="cal-grid">${cells}</div>`;
}

// ---------------------------------------------------------------- the sheet
const $ = (s) => document.querySelector(s);
let env = null, shown = null, lastFocus = null;
export const isOpen = () => { const el = $('#calendar'); return !!el && !el.classList.contains('hidden'); };
function paint() {
  const data = env.data;
  const g = monthGrid(shown.year, shown.month, data);
  $('#cal-title').textContent = g.title;
  const pv = $('#cal-prev'), nx = $('#cal-next');
  const pm = g.prev || fromIdx(idx(shown) - 1), nm = g.next || fromIdx(idx(shown) + 1);
  const mn = (m) => `<span class="m-full">${MONTHS[m]}</span><span class="m-short" aria-hidden="true">${MONTHS[m].slice(0, 3)}</span>`;
  pv.querySelector('.cal-mname').innerHTML = mn(pm.month);
  nx.querySelector('.cal-mname').innerHTML = mn(nm.month);
  pv.disabled = !g.prev; nx.disabled = !g.next;
  pv.setAttribute('aria-label', `Previous month, ${MONTHS[pm.month]}`);
  nx.setAttribute('aria-label', `Next month, ${MONTHS[nm.month]}`);
  $('#cal-body').innerHTML = gridHTML(g);
  $('#cal-streak').textContent = streakLine(data);
  $('#cal-rain-t').textContent = rainLine(data);
}
export function open() {
  const el = $('#calendar');
  if (!el || !env) return;
  shown = ym(P.today());
  lastFocus = document.activeElement;
  paint();
  el.classList.remove('hidden');
  el.querySelector('.sheet').scrollTop = 0;
  setTimeout(() => { const c = $('#cal-close'); if (c) c.focus({ preventScroll: true }); }, 0);
}
export function close() {
  const el = $('#calendar');
  if (!el) return;
  el.classList.add('hidden');
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
export function init(e) {
  env = e;
  const el = $('#calendar');
  if (!el) return;
  for (const [sel, ic] of [['#cal-prev .cal-ic', 'back'], ['#cal-next .cal-ic', 'chevronR'], ['#cal-rain .ic-wrap', 'drop'],
    ['.cal-legend .lg-goal', 'check'], ['.cal-legend .lg-flower', 'bloom'], ['.cal-legend .lg-rain', 'drop']]) {
    const t = el.querySelector(sel);
    if (t) t.innerHTML = ICONS[ic];
  }
  $('#cal-prev').onclick = () => { const g = monthGrid(shown.year, shown.month, env.data); if (g.prev) { shown = g.prev; paint(); } };
  $('#cal-next').onclick = () => { const g = monthGrid(shown.year, shown.month, env.data); if (g.next) { shown = g.next; paint(); } };
  $('#cal-close').onclick = close;
  el.addEventListener('click', (ev) => { if (ev.target === el) close(); });
}
