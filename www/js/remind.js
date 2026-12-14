// Opt-in daily reminder (local notifications). DESIGN-v3 §8.2. Owner: WP5.
// Off by default. The OS permission prompt only appears after the player taps "Remind me" (or
// turns on the switch in Settings). One notification a day at most, no streak-loss wording.
// plan() is pure; the rest runs in the browser.
import { api as native } from './native.js';
import { today as progressToday } from './progress.js';

export const NOTIF_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007];
export const COPY = { title: 'Your next stage is ready', body: 'Three short games, about four minutes.' };
export const MAX_OFFERS = 2; // #wd-remind (on the goal sheet) is shown at most twice ever

// → 7 fire times (Date) at hour:minute on consecutive days, skipping today when the daily goal is
// done or the time has passed. A player who stops opening the app stops getting reminders.
export function plan(now, { hour = 19, minute = 0 } = {}, workoutDoneToday = false) {
  const n = now instanceof Date ? now : new Date(now);
  const first = new Date(n.getFullYear(), n.getMonth(), n.getDate(), hour, minute, 0, 0);
  if (workoutDoneToday || first.getTime() <= n.getTime()) first.setDate(first.getDate() + 1);
  const out = [];
  for (let i = 0; i < NOTIF_IDS.length; i++) {
    const d = new Date(first);
    d.setDate(first.getDate() + i);
    out.push(d);
  }
  return out;
}
export const pad2 = (x) => String(x).padStart(2, '0');
export const timeValue = (r) => `${pad2(r.hour)}:${pad2(r.minute)}`;
export function parseTime(v) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
  if (!m) return null;
  const hour = Math.min(23, +m[1]), minute = Math.min(59, +m[2]);
  return { hour, minute };
}

// ---------------------------------------------------------------- runtime
let env = null;
const $ = (s) => document.querySelector(s);
const R = () => env.data.v3.remind;
function doneToday() {
  const d = env.data, t = progressToday();
  return !!(d.streak && d.streak.days && d.streak.days[t] === 1);
}

// cancel NOTIF_IDS and schedule plan() when data.v3.remind.on. Resolves when done.
let syncing = Promise.resolve();
export function sync() {
  syncing = syncing.then(async () => {
    if (!env) return;
    try { await native.cancelNotifs(NOTIF_IDS); } catch { /* ignore */ }
    const r = R();
    if (!r.on) return;
    let perm = 'unsupported';
    try { perm = await native.notifPermission(false); } catch { /* ignore */ }
    if (perm !== 'granted') return;
    const list = plan(new Date(), r, doneToday()).map((at, i) => ({ id: NOTIF_IDS[i], at, title: COPY.title, body: COPY.body }));
    try { await native.scheduleNotifs(list); } catch { /* ignore */ }
  }).catch(() => {});
  return syncing;
}

// Turn the reminder on (asks the OS) or off. Resolves to the new state: { on, perm }.
export async function setOn(on, time) {
  const r = R();
  if (time) Object.assign(r, time);
  if (!on) {
    r.on = false;
    env.save();
    await sync();
    return { on: false, perm: null };
  }
  let perm = 'unsupported';
  try { perm = await native.requestNotifPermission(); } catch { /* ignore */ }
  r.on = perm === 'granted';
  env.save();
  await sync();
  return { on: r.on, perm };
}
export const DENIED_LINE = 'Notifications are off for Thinkbloom. You can allow them in your phone’s settings, then try again.';

// ---------------------------------------------------------------- #wd-remind offer
function shouldOffer(first) {
  const r = R(), d = env.data;
  if (r.on || (r.asked || 0) >= MAX_OFFERS) return false;
  if (first && !r.asked) return true;
  // once more after the 3rd streak day, if the first offer was dismissed
  return (r.asked || 0) === 1 && (d.streak && d.streak.count) >= 3;
}
async function offer(first) {
  const box = $('#wd-remind');
  if (!box) return;
  box.hidden = true;
  box.innerHTML = '';
  if (!shouldOffer(first)) return;
  let perm = 'unsupported';
  try { perm = await native.notifPermission(false); } catch { /* ignore */ }
  if (perm !== 'prompt' && perm !== 'granted') return; // hidden on the web / when blocked
  const sheet = $('#goal');
  if (!sheet || sheet.classList.contains('hidden')) return; // the goal sheet was closed meanwhile
  const r = R();
  r.asked = (r.asked || 0) + 1;
  env.save();
  box.innerHTML = `<div class="rm-q">Want a nudge tomorrow?</div>
    <div class="rm-row">
      <label class="rm-time chip"><span class="sr-only">Reminder time</span><input type="time" id="wd-remind-time" value="${timeValue(r)}" /></label>
      <button class="btn tonal" id="wd-remind-yes">Remind me</button>
      <button class="btn ghost" id="wd-remind-no">No thanks</button>
    </div>
    <div class="small rm-note" id="wd-remind-note" hidden></div>`;
  box.hidden = false;
  $('#wd-remind-no').onclick = () => { box.hidden = true; box.innerHTML = ''; };
  $('#wd-remind-yes').onclick = async () => {
    const t = parseTime($('#wd-remind-time').value) || { hour: r.hour, minute: r.minute };
    const res = await setOn(true, t);
    const note = $('#wd-remind-note');
    if (!note) return;
    if (res.on) {
      box.querySelector('.rm-row').remove();
      box.querySelector('.rm-q').textContent = `Reminder set for ${timeValue(t)}. You can change it in Settings.`;
      note.hidden = true;
    } else {
      note.textContent = res.perm === 'unsupported' ? 'Reminders are not available on this device.' : DENIED_LINE;
      note.hidden = false;
    }
  };
}

// Called at start-up; subscribes to wdone-shown for the #wd-remind offer.
export function init(e) {
  env = e;
  // offered on the goal sheet (DESIGN-v5 §3.2), the moment today's goal is reached
  e.events.on('goal-shown', (p) => { offer(!!(p && p.first)).catch(() => {}); });
  e.events.on('workout', () => { sync(); }); // done for today: tomorrow's reminder only
  sync();
}
export const _env = () => env;
