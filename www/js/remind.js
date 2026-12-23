// Opt-in daily reminder (local notifications), DESIGN-v5 §4. Off by default. The OS permission
// prompt only appears after "Remind me" or the Settings switch. One a day at most, five per
// plan (days 0, 1, 2, 4, 6), and it pauses itself when the player is away twice for 8 days or more.
// plan(), the time helpers and noteOpen() are pure; the rest runs in the browser.
import { api as native } from './native.js';
import { today as progressToday, daysBetween } from './progress.js';

export const NOTIF_IDS = [1001, 1002, 1003, 1004, 1005];
export const OLD_IDS = [1006, 1007]; // 4.0 planned seven
export const TEST_ID = 1009;
export const OFFSETS = [0, 1, 2, 4, 6];
export const MAX_OFFERS = 2; // the reminder question: the first goal day, then once more at streak day 3
export const CHANNEL = { id: 'daily', name: 'Daily reminder' };
export const PRESETS = [['Morning', 9, 0], ['Midday', 12, 30], ['Evening', 18, 30], ['Night', 20, 0]];
export const RANGE = { min: 7 * 60, max: 21 * 60, step: 30 };

// §4.5: position in the plan decides the text; the first rotates by dayNum over the eligible ones.
export const TEXTS = {
  A1: { title: "Today's 5 puzzles are ready", body: 'Five fresh puzzles, the same for everyone. No rush.' },
  A2: { title: "Today's Letter Lock is waiting", body: 'Six guesses to find the word. Take your time.' },
  A3: { title: 'Three games make a day', body: 'A few quiet minutes is all it takes.' },
  A4: { title: 'Day {n} of your streak', body: 'Play any three games today to keep it going.' },
  B1: { title: 'Your streak is safe', body: 'A spare day covered yesterday. Fancy a quick game today?' },
  B2: { title: 'Your puzzles are waiting', body: "Today's 5 puzzles are new. Start with the one you like best." },
  C: { title: 'A quiet moment for a puzzle?', body: 'Pick up where you left off. Your progress is saved.' },
  D: { title: 'Still here when you want us', body: 'No hurry. A new word is ready whenever you are.' },
  E: { title: 'Last reminder for now', body: 'We will stop nudging. Come back any time; your games will be here.' },
};
export function textFor(pos, ctx = {}) {
  const streak = ctx.streak || 0;
  let key;
  if (pos === 0) {
    const pool = ['A1', 'A2', 'A3', ...(streak >= 2 ? ['A4'] : [])];
    key = pool[(((ctx.dayNum || 0) % pool.length) + pool.length) % pool.length];
  } else if (pos === 1) key = streak >= 2 && (ctx.rainChecks || 0) >= 1 ? 'B1' : 'B2';
  else key = ['C', 'D', 'E'][pos - 2];
  const t = TEXTS[key];
  return { key, title: t.title.replace('{n}', String(streak + 1)), body: t.body };
}

// → [{ id, at: Date, title, body, key }]: five at hour:minute on days 0, 1, 2, 4 and 6 from the first
// eligible day (today if the time is still ahead and the goal is not done, else tomorrow).
// ctx = { goalDoneToday, streak, rainChecks, dayNum }
export function plan(now, { hour = 19, minute = 0 } = {}, ctx = {}) {
  const n = now instanceof Date ? now : new Date(now);
  const t = clampTime({ hour, minute });
  const first = new Date(n.getFullYear(), n.getMonth(), n.getDate(), t.hour, t.minute, 0, 0);
  if (ctx.goalDoneToday || first.getTime() <= n.getTime()) first.setDate(first.getDate() + 1);
  return OFFSETS.map((off, i) => {
    const at = new Date(first);
    at.setDate(first.getDate() + off);
    return { id: NOTIF_IDS[i], at, ...textFor(i, ctx) };
  });
}

// ---------------------------------------------------------------- time
export const pad2 = (x) => String(x).padStart(2, '0');
export const timeValue = (r) => `${pad2(r.hour)}:${pad2(r.minute)}`;
export function parseTime(v) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
  if (!m) return null;
  return { hour: Math.min(23, +m[1]), minute: Math.min(59, +m[2]) };
}
const fromMin = (m) => ({ hour: Math.floor(m / 60), minute: m % 60 });
const toMin = (t) => (t.hour || 0) * 60 + (t.minute || 0);
// 07:00–21:00: a reminder can never be set for the night
export const clampTime = (t) => fromMin(Math.max(RANGE.min, Math.min(RANGE.max, toMin(t))));
export const stepTime = (t, by) => clampTime(fromMin(toMin(t) + by));
// first offer: now, to the nearest half hour, within 08:00–20:30
export function defaultTime(now = new Date()) {
  const m = Math.round((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  return fromMin(Math.max(8 * 60, Math.min(20 * 60 + 30, m)));
}
// the phone's own 12- or 24-hour style
export function timeLabel(t, locale) {
  const d = new Date(2026, 0, 1, t.hour, t.minute);
  try { return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }); } catch { return timeValue(t); }
}

// On app start: away 8 days or more with reminders on → lapses + 1; at 2 the reminder pauses.
// → { paused } (true when this start switched it off)
export function noteOpen(r, day) {
  let paused = false;
  if (r.on && r.lastOpen && daysBetween(r.lastOpen, day) >= 8) {
    r.lapses = (r.lapses || 0) + 1;
    if (r.lapses >= 2) { r.on = false; r.paused = true; paused = true; }
  }
  r.lastOpen = day;
  return { paused };
}
// seven goal days in a row reset the lapses
export function noteGoal(r, streak) { if (streak >= 7) r.lapses = 0; }

// ---------------------------------------------------------------- runtime
let env = null;
const $ = (s) => document.querySelector(s);
export const DEFAULTS = () => ({ on: false, hour: 19, minute: 0, asked: 0, lapses: 0, lastOpen: null, paused: false, timeSet: false });
const R = () => {
  const v = env.data.v3;
  v.remind = { ...DEFAULTS(), ...(v.remind || {}) };
  return v.remind;
};
function ctxNow() {
  const d = env.data, t = progressToday();
  const s = d.streak || {};
  const alive = !!s.last && daysBetween(s.last, t) - 1 <= (s.freezes || 0);
  return {
    goalDoneToday: !!(s.days && s.days[t] === 1),
    streak: alive ? s.count || 0 : 0,
    rainChecks: s.freezes || 0,
    dayNum: Math.round(Date.parse(t + 'T00:00:00Z') / 86400000),
  };
}

// cancel every id (4.0's too) and schedule plan() when data.v3.remind.on. Resolves when done.
let syncing = Promise.resolve();
export function sync() {
  syncing = syncing.then(async () => {
    if (!env) return;
    try { await native.cancelNotifs([...NOTIF_IDS, ...OLD_IDS]); } catch { /* ignore */ }
    const r = R();
    if (!r.on) return;
    let perm = 'unsupported';
    try { perm = await native.notifPermission(false); } catch { /* ignore */ }
    if (perm !== 'granted') return;
    try { if (native.createChannel) await native.createChannel(CHANNEL); } catch { /* ignore */ }
    const list = plan(new Date(), r, ctxNow()).map((n) => ({ ...n, channelId: CHANNEL.id }));
    try { await native.scheduleNotifs(list); } catch { /* ignore */ }
  }).catch(() => {});
  return syncing;
}

// Turn the reminder on (asks the OS) or off. Resolves to the new state: { on, perm }.
export async function setOn(on, time) {
  const r = R();
  if (time) { Object.assign(r, clampTime(time)); r.timeSet = true; }
  r.paused = false;
  if (!on) {
    r.on = false;
    env.save();
    await sync();
    return { on: false, perm: null };
  }
  let perm = 'unsupported';
  try { perm = await native.requestNotifPermission(); } catch { /* ignore */ }
  r.on = perm === 'granted';
  if (r.on) r.lapses = 0;
  env.save();
  await sync();
  return { on: r.on, perm };
}
export function setTime(t) {
  const r = R();
  Object.assign(r, clampTime(t));
  r.timeSet = true;
  env.save();
  return sync();
}
// Settings: "Send a test now" → text A1 five seconds ahead (native only)
export async function sendTest() {
  const perm = await native.notifPermission(false).catch(() => 'unsupported');
  if (perm !== 'granted') return false;
  try { if (native.createChannel) await native.createChannel(CHANNEL); } catch { /* ignore */ }
  return native.scheduleNotifs([{ id: TEST_ID, at: new Date(Date.now() + 5000), ...TEXTS.A1, channelId: CHANNEL.id }]);
}
export const DENIED_LINE = 'Notifications are off for Brain Games. You can allow them in your phone’s settings.';
export const PAUSED_LINE = 'Reminders were paused while you were away.';

// ---------------------------------------------------------------- the time picker (§4.3)
// Four preset segments, then [ − 30 min ] time [ + 30 min ]. Used on the goal sheet and in Settings.
// fine: false = the four segments alone (the reminder question).
export function pickerHTML(pfx, t, { label = 'Reminder time', fine = true } = {}) {
  const cur = timeValue(t);
  const seg = PRESETS.map(([name, h, m]) => {
    const v = timeValue({ hour: h, minute: m });
    return `<button type="button" role="radio" data-t="${v}" aria-checked="${v === cur}">${name}</button>`;
  }).join('');
  return `<div class="rm-picker" id="${pfx}-picker">
    <div class="seg rm-seg" role="radiogroup" aria-label="${label}">${seg}</div>${fine ? `
    <div class="rm-fine"><button type="button" class="btn rm-step" data-step="-30" aria-label="30 minutes earlier">− 30 min</button>
    <b class="rm-time" id="${pfx}-time" data-v="${cur}" aria-live="polite">${timeLabel(t)}</b>
    <button type="button" class="btn rm-step" data-step="30" aria-label="30 minutes later">+ 30 min</button></div>` : ''}</div>`;
}
// wires a picker; onPick(t) gets each new time; returns a getter for the current time
export function wirePicker(box, t0, onPick) {
  let t = clampTime(t0);
  const paint = () => {
    const v = timeValue(t);
    box.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.t === v)));
    const tl = box.querySelector('.rm-time');
    if (!tl) return;
    tl.textContent = timeLabel(t);
    tl.dataset.v = v;
    box.querySelector('[data-step="-30"]').disabled = toMin(t) <= RANGE.min;
    box.querySelector('[data-step="30"]').disabled = toMin(t) >= RANGE.max;
  };
  box.onclick = (ev) => {
    const p = ev.target.closest('[data-t]'), s = ev.target.closest('[data-step]');
    if (p) t = parseTime(p.dataset.t);
    else if (s) t = stepTime(t, +s.dataset.step);
    else return;
    paint();
    if (onPick) onPick(t);
  };
  paint();
  return () => t;
}

// ---------------------------------------------------------------- the reminder question (§4.2; 5.2 §2.9)
// Its own sheet, after the goal sheet: at most twice in a save's life (the first goal day, then once
// more at streak day 3 after "Not now"). Four times of day (DESIGN-v6 §6.15), the one nearest to now
// chosen; the half-hour steps stay in Settings.
export function shouldOffer(r, streak, first) {
  if (r.on || (r.asked || 0) >= MAX_OFFERS) return false;
  if (first && !r.asked) return true;
  return (r.asked || 0) === 1 && streak >= 3;
}
export const nearestPreset = (t) => {
  const [, hour, minute] = PRESETS.reduce((a, b) => (Math.abs(toMin({ hour: b[1], minute: b[2] }) - toMin(t)) < Math.abs(toMin({ hour: a[1], minute: a[2] }) - toMin(t)) ? b : a));
  return { hour, minute };
};
export const offerText = (t, locale) => ({
  title: 'Want a reminder tomorrow?',
  body: `One reminder a day, at ${timeLabel(t, locale)}. You can change the time in Settings.`,
});
async function offer(first) {
  const d = env.data;
  if (!shouldOffer(R(), (d.streak && d.streak.count) || 0, first)) return;
  let perm = 'unsupported';
  try { perm = await native.notifPermission(false); } catch { /* ignore */ }
  if (perm !== 'prompt' && perm !== 'granted') return; // not offered on the web / when blocked
  const m = typeof document !== 'undefined' && document.getElementById('modal');
  if (!env.modal || (m && !m.classList.contains('hidden'))) return; // one sheet at a time
  const r = R();
  r.asked = (r.asked || 0) + 1;
  env.save();
  let t = r.timeSet ? { hour: r.hour, minute: r.minute } : nearestPreset(defaultTime(new Date()));
  const q = offerText(t);
  env.modal({
    title: q.title,
    body: `<span id="rq-line" aria-live="polite">${q.body}</span>${pickerHTML('rq', t, { fine: false })}`,
    actions: [
      ['Remind me', async () => {
        const res = await setOn(true, t);
        // the answer, on the same sheet (toasts stay off the results screens)
        env.modal(res.on
          ? { title: 'Reminder set', body: `One reminder a day, at ${timeLabel(t)}. You can change the time in Settings.`, actions: [['OK', null, true]] }
          : { title: 'Reminder not set', body: res.perm === 'unsupported' ? 'Reminders are not available on this device.' : DENIED_LINE, actions: [['OK', null, true]] });
      }, true],
      ['Not now', null, false],
    ],
  });
  wirePicker(document.getElementById('rq-picker'), t, (x) => { t = x; document.getElementById('rq-line').textContent = offerText(t).body; });
}

// tests and the layout audit: ask now, as after a first goal sheet
export const _askNow = (first = true) => offer(first);

// Called at start-up: notes the open (lapses), re-plans, and listens for the goal sheet.
export function init(e) {
  env = e;
  noteOpen(R(), progressToday());
  env.save();
  // the question waits until the goal sheet is closed (5.2: one sheet at a time)
  let first = false;
  e.events.on('goal-shown', (p) => { first = !!(p && p.first); });
  e.events.on('goal-closed', () => { offer(first).catch(() => {}); first = false; });
  e.events.on('workout', (p) => { noteGoal(R(), (p && p.streak) || 0); env.save(); sync(); }); // done for today: tomorrow onwards
  if (native.onNotifTap) native.onNotifTap(() => { if (env.show) env.show('home'); });
  sync();
}
export const _env = () => env;
