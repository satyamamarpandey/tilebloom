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
  $('#set-remind-time').hidden = !r.on; // 5.2: the time shows only while the reminder is on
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
  p.scrollIntoView({ block: 'start' });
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
  const p = panel(`<div class="bk-head"><h2 class="sheet-title">Back up progress</h2><button class="bar-btn bk-close">${ICONS.close || ""}<span>Close</span></button></div>
    <p class="small bk-sum">${esc(backup.summary(env.data))}</p>
    <p class="small">Save this code somewhere safe, like a note or an email to yourself. Paste it into “Restore from backup” on any device to get this progress back.</p>
    <textarea id="backup-code" readonly rows="4" aria-label="Backup code"></textarea>
    <div class="bk-row">
      <button class="btn" id="backup-copy">Copy</button>
      <button class="btn" id="backup-share">Share or save</button>
      ${native.isNative || (typeof navigator !== 'undefined' && navigator.share) ? '' : '<a class="btn" id="backup-download" download="thinkbloom-backup.txt">Download .txt</a>'}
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
  const p = panel(`<div class="bk-head"><h2 class="sheet-title">Restore from backup</h2><button class="bar-btn bk-close">${ICONS.close || ""}<span>Close</span></button></div>
    <p class="small">Paste a backup code that starts with TB1.</p>
    <textarea id="import-code" rows="4" aria-label="Backup code" placeholder="TB1.…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
    <div class="bk-row"><button class="btn" id="import-check">Check code</button></div>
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
        <div class="bk-side"><b>Backup</b><span class="small">${esc(backup.summary(res.data))}</span></div>
        <div class="bk-side"><b>This device</b><span class="small">${esc(backup.summary(env.data))}</span></div>
      </div>
      <button class="btn primary" id="import-replace">Replace my progress</button>`;
    $('#import-replace').onclick = () => {
      out.querySelector('#import-replace').remove();
      const c = document.createElement('div');
      c.className = 'bk-confirm';
      c.innerHTML = `<p class="small">This replaces everything on this device with the backup. It can’t be undone.</p>
        <div class="bk-row"><button class="btn danger" id="import-confirm">Yes, replace</button><button class="btn ghost" id="import-cancel">Cancel</button></div>`;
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
    body: onboard.whatsNewBody(null),
    actions: [['Close', null, true]],
  });
  env.syncAppearance();
}

// ---------------------------------------------------------------- share buttons (results, workout done)
// Share on a finished level (DESIGN-v6 §6.9): the result, or a challenge a friend can play
function shareSheet(result, challengeFriend) {
  env.modal({ title: 'Share', body: '', actions: [['Share my result', result, true], ['Challenge a friend', challengeFriend], ['Close', null, false]] });
  $('#m-actions').children[1].id = 'r-challenge';
}
const FOCUS = new Set(['spin', 'glow', 'sum', 'ink', 'odd', 'nextup']);
let lastSession = null;
function wireShareButtons() {
  const ev = env.events;
  ev.on('session', (s) => { lastSession = s || null; });
  ev.on('results-shown', (p) => {
    const b = $('#r-share');
    if (!b) return;
    const s = lastSession;
    b.hidden = !(p && p.passed && s);
    if (b.hidden) return;
    const campaign = FOCUS.has(s.game) && s.level === 200 && s.firstClear;
    const text = campaign ? resultText('campaign', { game: s.game, levels: 200 })
      : resultText('session', { game: s.game, level: s.level, stars: s.stars, score: s.score });
    const card = sharecard.make('session', { name: gameNameOf(s.game), level: s.level, stars: s.stars, score: s.score });
    const result = () => doShare(text, card);
    // a level can also be sent as a challenge (§6.9 of v5): the level, the score and the play style
    b.onclick = !(s.mode === 'level' || s.mode === 'challenge') ? result : () => shareSheet(result,
      () => doShare(challenge.text({ game: s.game, level: s.level, score: s.score, mode: s.relaxed ? 'r' : 't' })));
  });
  ev.on('share-trophy', ({ name }) => { doShare(resultText('trophy', { name })); });
  // 5.2: the stage-done screen has no Share (DESIGN-v5.2 §2.8)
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
    $('#set-remind-time').hidden = !res.on;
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
