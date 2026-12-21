// Handlers for the v3 settings rows (reminders, backup, rate, share, what's new, tour) and the
// share buttons on results / Mind Trail stage complete. DESIGN-v3 §3.10, §8.1–8.4, §8.6. Owner: WP5.
// (Theme, text size, high contrast and the existing switches are generic [data-set] rows
// handled by app.js.)
import { api as native } from './native.js';
import * as remind from './remind.js';
import * as backup from './backup.js';
import * as onboard from './onboard.js';
import { resultText, LISTING_URL, gameNameOf } from './share.js';
import * as sharecard from './sharecard.js';
import * as challenge from './challenge.js';
import { ICONS } from './icons.js';

let env = null;
const STORAGE_KEY = 'tilebloom.v1'; // storage.js KEY
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHARE_SVG = '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';
const shareIcon = () => ICONS.share || SHARE_SVG;

// card: an optional Promise<Blob> (a share card made when the button appeared, so the tap shares at once)
async function doShare(text, card = null) {
  const blob = card ? await card : null;
  const r = blob ? await native.shareFile({ blob, title: 'Brain Games', text }) : await native.share({ title: 'Brain Games', text });
  if (r === 'copied') env.toast('Copied');
  else if (r === 'failed') env.toast('Could not share on this device');
  return r;
}

// ---------------------------------------------------------------- reminders
function remindNote(text) {
  let n = $('#remind-note');
  if (!n) {
    n = document.createElement('div');
    n.id = 'remind-note';
    n.className = 'small set-note';
    $('#set-remind').appendChild(n);
  }
  n.textContent = text || '';
  n.hidden = !text;
}
async function renderRemind() {
  const r = env.data.v3.remind;
  $('#remind-on').checked = !!r.on;
  const box = $('#remind-picker-box');
  box.innerHTML = remind.pickerHTML('remind', remind.clampTime(r));
  remind.wirePicker(box.querySelector('.rm-picker'), r, (t) => remind.setTime(t));
  let perm = 'unsupported';
  try { perm = await native.notifPermission(false); } catch { /* ignore */ }
  $('#set-remind').hidden = perm === 'unsupported';
  $('#set-remind-test').hidden = !native.isNative;
  if (r.on && perm === 'denied') remindNote(remind.DENIED_LINE);
  else if (!r.on && r.paused) remindNote(remind.PAUSED_LINE);
  else remindNote('');
}

// ---------------------------------------------------------------- backup / restore (§8.4)
function panel(html) {
  const p = $('#backup-panel');
  p.innerHTML = html;
  p.hidden = false;
  p.querySelector('.bk-close').onclick = closePanel;
  return p;
}
function closePanel() {
  const p = $('#backup-panel');
  p.hidden = true;
  // keep both textareas in the DOM (ids are part of the contract)
  p.innerHTML = '<textarea id="backup-code" readonly></textarea><textarea id="import-code"></textarea>';
}
function openExport() {
  const code = backup.encode(env.data);
  const p = panel(`<div class="bk-head"><b class="h2">Back up progress</b><button class="bar-btn bk-close">${ICONS.close || ""}<span>Close</span></button></div>
    <p class="small bk-sum">${esc(backup.summary(env.data))}</p>
    <p class="small">Save this code somewhere safe, like a note or an email to yourself. Paste it into “Restore from backup” on any device to get this progress back.</p>
    <textarea id="backup-code" readonly rows="4" aria-label="Backup code"></textarea>
    <div class="bk-row">
      <button class="btn tonal" id="backup-copy">Copy</button>
      <button class="btn tonal" id="backup-share">Share / save</button>
      ${native.isNative ? '' : '<a class="btn tonal" id="backup-download" download="thinkbloom-backup.txt">Download .txt</a>'}
    </div>
    <textarea id="import-code" hidden></textarea>`);
  const ta = p.querySelector('#backup-code');
  ta.value = code;
  ta.onfocus = () => ta.select();
  $('#backup-copy').onclick = async () => { env.toast((await native.copyText(code)) ? 'Copied' : 'Select the code and copy it'); };
  $('#backup-share').onclick = async () => {
    const r = await native.share({ title: 'Brain Games backup', text: code });
    if (r === 'copied') env.toast('Copied');
  };
  const dl = $('#backup-download');
  if (dl) {
    try { dl.href = URL.createObjectURL(new Blob([code + '\n'], { type: 'text/plain' })); } catch { dl.remove(); }
  }
}
function openImport() {
  const p = panel(`<div class="bk-head"><b class="h2">Restore from backup</b><button class="bar-btn bk-close">${ICONS.close || ""}<span>Close</span></button></div>
    <p class="small">Paste a backup code that starts with TB1.</p>
    <textarea id="import-code" rows="4" aria-label="Backup code" placeholder="TB1.…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
    <div class="bk-row"><button class="btn tonal" id="import-check">Check code</button></div>
    <div id="import-result" class="bk-result" aria-live="polite"></div>
    <textarea id="backup-code" readonly hidden></textarea>`);
  const out = p.querySelector('#import-result');
  $('#import-code').oninput = () => { out.innerHTML = ''; };
  $('#import-check').onclick = () => {
    const res = backup.decode($('#import-code').value);
    if (!res.ok) {
      out.innerHTML = `<p class="bk-bad" data-reason="${res.reason}">${esc(backup.REASONS[res.reason])}</p>`;
      return;
    }
    out.innerHTML = `<div class="bk-compare">
        <div class="well"><span class="sec-title">Backup</span><span class="small">${esc(backup.summary(res.data))}</span></div>
        <div class="well"><span class="sec-title">This device</span><span class="small">${esc(backup.summary(env.data))}</span></div>
      </div>
      <button class="btn primary" id="import-replace">Replace my progress</button>`;
    $('#import-replace').onclick = () => {
      out.querySelector('#import-replace').remove();
      const c = document.createElement('div');
      c.className = 'bk-confirm';
      c.innerHTML = `<p class="small">This replaces everything on this device with the backup. It can’t be undone.</p>
        <div class="bk-row"><button class="btn primary" id="import-confirm">Yes, replace</button><button class="btn ghost" id="import-cancel">Cancel</button></div>`;
      out.appendChild(c);
      $('#import-cancel').onclick = () => { out.innerHTML = ''; };
      $('#import-confirm').onclick = () => restore(res.data);
    };
  };
}
function restore(d) {
  // written straight to storage, then a reload runs the normal load() defaults and migrations
  d.v3 = { ...(d.v3 || {}), onboarded: true };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); } catch { env.toast('Could not restore: storage is full or disabled'); return; }
  location.reload();
}

// ---------------------------------------------------------------- what's new
function showWhatsNew() {
  env.modal({
    title: 'What’s new',
    body: `<ul class="wn-list">${onboard.whatsNewLines(null).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`,
    actions: [['Close', null, true]],
  });
}

// ---------------------------------------------------------------- share buttons (results, workout done)
const FOCUS = new Set(['spin', 'glow', 'sum', 'ink', 'odd', 'nextup']);
let lastSession = null;
function wireShareButtons() {
  const ev = env.events;
  ev.on('session', (s) => { lastSession = s || null; });
  ev.on('results-shown', (p) => {
    const ch0 = $('#r-challenge');
    if (ch0) ch0.hidden = true; // a pass only
    const b = $('#r-share');
    if (!b) return;
    const s = lastSession;
    b.hidden = !(p && p.passed && s);
    if (b.hidden) return;
    if (!b.querySelector('svg')) b.innerHTML = shareIcon();
    const campaign = FOCUS.has(s.game) && s.level === 200 && s.firstClear;
    const text = campaign ? resultText('campaign', { game: s.game, levels: 200 })
      : resultText('session', { game: s.game, level: s.level, stars: s.stars, score: s.score });
    // Details → Challenge a friend (§6.9): the level, the score and the play style
    const ch = $('#r-challenge');
    if (ch) {
      ch.hidden = !(s.mode === 'level' || s.mode === 'challenge');
      ch.onclick = () => doShare(challenge.text({ game: s.game, level: s.level, score: s.score, mode: s.relaxed ? 'r' : 't' }));
    }
    const card = sharecard.make('session', { name: gameNameOf(s.game), level: s.level, stars: s.stars, score: s.score });
    b.onclick = () => doShare(text, card);
  });
  ev.on('wdone-shown', (p) => {
    const b = $('#wd-share');
    if (!b) return;
    if (!b.querySelector('svg')) b.innerHTML = shareIcon();
    // 5.0 (§6.8): every stage screen offers its card; the streak line only once today's goal is done
    b.hidden = false;
    const streak = p && p.daily === false ? 0 : env.data.streak.count;
    const stage = (p && p.stage) || 1;
    const card = sharecard.make('stage', { stage, streak });
    b.onclick = () => doShare(resultText('workout', { streak: Math.max(1, streak), stage }), card);
  });
  // the goal sheet on 7, 30 and 100 days in a row
  ev.on('goal-shown', (p) => {
    const b = $('#gs-share');
    if (!b) return;
    const n = (p && p.streak) || 0;
    b.hidden = ![7, 30, 100].includes(n);
    if (b.hidden) return;
    const card = sharecard.make('streak', { streak: n });
    b.onclick = () => doShare(resultText('workout', { streak: n }), card);
  });
  // word of the day (DESIGN-v4 §6.1): the mark rows, then the link
  // Share today (§6.8) sends the five-puzzle card with it
  ev.on('share-daily', (p) => { if (p && p.text) doShare(`${p.text}\n${LISTING_URL}`, p.card ? sharecard.make(p.card.kind, p.card.info) : null); });
}

// ---------------------------------------------------------------- init / render
export function init(e) {
  env = e;
  $('#remind-on').addEventListener('change', async (ev) => {
    const el = ev.target;
    remindNote('');
    const res = await remind.setOn(el.checked);
    el.checked = res.on;
    if (!res.on && res.perm && res.perm !== 'granted') remindNote(res.perm === 'unsupported' ? 'Reminders are not available on this device.' : remind.DENIED_LINE);
  });
  $('#remind-test').onclick = async () => { const ok = await remind.sendTest(); env.toast(ok ? 'A test reminder comes in 5 seconds' : 'Allow notifications first'); };
  $('#btn-export').onclick = openExport;
  $('#btn-import').onclick = openImport;
  // never requestReview() from a button: this only opens the store listing
  $('#btn-rate').onclick = () => native.openStoreListing();
  $('#btn-rate').hidden = native.platform === 'ios' && !native.storeListingUrl('ios');
  $('#btn-share-app').onclick = () => doShare(resultText('app'));
  $('#btn-whatsnew').onclick = showWhatsNew;
  $('#btn-tour').onclick = () => onboard.open({ tour: true });
  wireShareButtons();
}
// Called by app.show('settings') after the generic rows are filled.
export function render() {
  if (!env) return;
  closePanel();
  renderRemind().catch(() => {});
}
export const _env = () => env;
