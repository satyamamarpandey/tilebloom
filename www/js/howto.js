// How-to sheet (DESIGN-v4 §4.2, DESIGN-v5 §2.6.8): up to three illustrated steps per game, then a page
// "Good to know" with the features the player has already met in that game. Opened by the "i" buttons and, by the
// shell, on a first play and after repeated fails (§4.3).
import { gameById, isLoaded, withGame } from './games/index.js';

let env = null;
const S = { id: null, step: 0, steps: [], feats: [], onClose: null, onShow: null, prevFocus: null, open: false, auto: false, playLabel: null };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const reduced = () => {
  try {
    return !!(env && env.data.settings.reduceMotion) || document.body.classList.contains('reduce-motion')
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch { return false; }
};

// Feature lines the player has unlocked in this game (§4.2, last bullet).
export function featLines(id, data = env && env.data) {
  const g = gameById(id);
  if (!g || !g.feats || !data) return [];
  const seen = ((data.v3 || {}).feats || {})[id] || [];
  return seen.filter((k) => g.feats[k]).map((k) => g.feats[k]);
}

// Pages (DESIGN-v5 §2.6.8): the steps, plus a last page "Good to know" when the player has met any.
export const pageCount = (steps, feats) => (steps ? steps.length : 0) + (feats && feats.length ? 1 : 0);

function draw() {
  const n = pageCount(S.steps, S.feats);
  const twists = S.step >= S.steps.length;
  const fl = $('#ht-feats');
  const art = $('#ht-art');
  art.hidden = twists;
  fl.hidden = !twists;
  $('#ht-dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === S.step ? 'on' : ''}"></i>`).join('');
  // 5.2: no Back on the first page; Next is full width there
  $('#ht-prev').disabled = S.step === 0;
  $('#ht-prev').hidden = S.step === 0;
  const last = S.step >= n - 1;
  // a first play ends on Play (DESIGN-v5.2 §2.8); otherwise Got it
  $('#ht-next').textContent = last ? S.playLabel || 'Got it' : 'Next';
  $('#ht-show').hidden = !(last && (S.onShow || canPractice()));
  if (twists) {
    $('#ht-step').innerHTML = '<b class="ht-twists">Good to know</b>';
    fl.innerHTML = S.feats.map((t) => `<li>${esc(t)}</li>`).join('');
    return;
  }
  const st = S.steps[S.step];
  if (!st) return;
  if (reduced()) art.innerHTML = `<div class="ht-frame on">${st.art(1)}</div>`;
  else art.innerHTML = `<div class="ht-frame f0">${st.art(0)}</div><div class="ht-frame f1">${st.art(1)}</div>`;
  art.classList.toggle('still', reduced());
  const timed = !!(env && env.data && env.data.v3.prefs && env.data.v3.prefs.clock === 'on');
  const text = timed && st.textTimed ? st.textTimed : st.text;
  $('#ht-step').innerHTML = `<b class="ht-n">${S.step + 1}</b><span>${esc(text)}</span>`;
}
// "Try a practice round" is on the last page always, except while a level is under way
const canPractice = () => !!(env && env.startPractice && !(env.busy && env.busy()));

function go(i) {
  S.step = Math.max(0, Math.min(pageCount(S.steps, S.feats) - 1, i));
  draw();
}

// opts: { auto, again, onClose(gotIt), onShow, playLabel } (playLabel: the last page's button, e.g. 'Play')
export function open(id, opts = {}) {
  // the game's code (its steps and pictures) loads on first use (DESIGN-v5 §6.6)
  if (gameById(id) && !isLoaded(id)) { withGame(id, () => open(id, opts)); return true; }
  const g = gameById(id);
  if (!g || !g.help || !g.help.steps || !g.help.steps.length) { if (opts.onClose) opts.onClose(false); return false; }
  S.id = id;
  S.step = 0;
  S.steps = g.help.steps;
  S.onClose = opts.onClose || null;
  S.onShow = opts.onShow || null;
  S.auto = !!opts.auto;
  S.playLabel = opts.playLabel || null;
  S.open = true;
  S.prevFocus = document.activeElement;
  $('#ht-title').textContent = g.name;
  $('#ht-again').hidden = !opts.again;
  S.feats = featLines(id);
  const box = $('#howto');
  box.dataset.game = id;
  box.classList.remove('hidden');
  draw();
  setTimeout(() => { if (S.open) $('#ht-next').focus(); }, 0);
  return true;
}

export function close(gotIt = false) {
  if (!S.open) return;
  S.open = false;
  const id = S.id;
  // an automatic first-play sheet counts as seen however it is closed (it opens by itself once)
  if ((gotIt || S.auto) && env && id) {
    const v3 = env.data.v3;
    v3.help = v3.help || { seen: {}, auto: {} };
    v3.help.seen = v3.help.seen || {};
    v3.help.seen[id] = true;
    env.save();
  }
  $('#howto').classList.add('hidden');
  const cb = S.onClose;
  S.onClose = null; S.onShow = null;
  try { if (S.prevFocus && S.prevFocus.focus) S.prevFocus.focus(); } catch { /* gone */ }
  if (cb) cb(gotIt);
}

export const isOpen = () => S.open;
export const current = () => (S.open ? { id: S.id, step: S.step, steps: S.steps.length } : null);
export function back() { if (!S.open) return false; close(false); return true; }

export function init(e) {
  env = e;
  $('#ht-close').onclick = () => close(false);
  $('#ht-prev').onclick = () => go(S.step - 1);
  $('#ht-next').onclick = () => {
    if (S.step < pageCount(S.steps, S.feats) - 1) go(S.step + 1);
    else close(true);
  };
  $('#ht-show').onclick = () => {
    const fn = S.onShow;
    S.onShow = null;
    // "Show me" also counts as having read the steps
    const cb = S.onClose;
    S.onClose = null;
    const id = S.id;
    close(true);
    if (fn) fn();
    else if (canPractice()) env.startPractice(id);
    else if (cb) cb(true);
  };
  const box = $('#howto');
  box.addEventListener('click', (ev) => { if (ev.target === box) close(false); });
  box.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(false); return; } // app.js would go back too
    if (ev.key === 'ArrowRight') { go(S.step + 1); return; }
    if (ev.key === 'ArrowLeft') { go(S.step - 1); return; }
    if (ev.key === 'Tab') { // focus trap
      const f = [...box.querySelectorAll('button:not([disabled]):not([hidden])')].filter((b) => b.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });
  // swipe between steps
  let x0 = null;
  const art = $('#ht-art');
  art.addEventListener('pointerdown', (ev) => { x0 = ev.clientX; });
  art.addEventListener('pointerup', (ev) => {
    if (x0 == null) return;
    const dx = ev.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) go(S.step + (dx < 0 ? 1 : -1));
  });
}
