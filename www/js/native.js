// The one place that talks to Capacitor plugins. DESIGN-v3 §8. Owner: WP1 (file, APP_VERSION);
// WP5 fills the function bodies. Every call resolves to a safe default on the web and when a
// plugin is missing. No bundler: plugins are reached by their registered JS name
// ('InAppReview', 'LocalNotifications', 'Share'), as the app already does for 'App' / 'Haptics'.
export const APP_VERSION = '6.0.0';
export const APP_STORE_ID = ''; // iOS review link stays hidden until set (F19)
export const PACKAGE_ID = 'com.thinkbloom.braingames';
export const MARKET_URL = `market://details?id=${PACKAGE_ID}`;
export const LISTING_URL = `https://play.google.com/store/apps/details?id=${PACKAGE_ID}`;

const hasWin = typeof window !== 'undefined';
const cap = () => (hasWin ? window.Capacitor : undefined);
export const isNative = !!cap()?.isNativePlatform?.();
export const platform = isNative ? (cap()?.getPlatform?.() || 'web') : 'web'; // 'android' | 'ios' | 'web'

// Capacitor plugin by name, or null on the web / when missing. Cached per name.
const plugins = new Map();
export function plugin(name) {
  if (!isNative) return null;
  if (plugins.has(name)) return plugins.get(name);
  let p = null;
  try {
    const C = cap();
    // registerPlugin returns a proxy even when the native side lacks the plugin; check first
    if (!C.isPluginAvailable || C.isPluginAvailable(name)) p = C.registerPlugin(name);
  } catch { p = null; }
  plugins.set(name, p);
  return p;
}

// InAppReview.requestReview(); web: no-op → false. Never tells whether the sheet appeared.
export async function requestReview() {
  const p = plugin('InAppReview');
  if (!p) return false;
  try { await p.requestReview(); return true; } catch { return false; }
}

// Listing URL per platform: iOS only when APP_STORE_ID is set (F19), else the Play listing.
export function storeListingUrl(pf = platform) {
  if (pf === 'ios') return APP_STORE_ID ? `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review` : '';
  return LISTING_URL;
}
// market:// → https listing (Android), https listing (web), App Store (iOS, when APP_STORE_ID is set)
export function openStoreListing() {
  if (!hasWin) return false;
  try {
    if (platform === 'android') {
      window.location.href = MARKET_URL;
      // still visible after 800 ms → no Play Store app: open the web listing instead
      setTimeout(() => { if (!document.hidden) window.open(LISTING_URL, '_blank'); }, 800);
      return true;
    }
    const url = storeListingUrl();
    if (!url) return false;
    window.open(url, '_blank');
    return true;
  } catch { return false; }
}

// Status and navigation bar icons (SystemBars, part of Capacitor core): light icons on the dark theme,
// dark icons on the light one. The web has only meta[name=theme-color].
export async function setBarStyle(theme) {
  const p = plugin('SystemBars');
  if (!p || !p.setStyle) return false;
  try { await p.setStyle({ style: theme === 'dark' ? 'DARK' : 'LIGHT' }); return true; } catch { return false; }
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through to the textarea trick */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch { return false; }
}
const isCancel = (e) => /cancel|abort/i.test(String((e && `${e.name} ${e.message}`) || e));

// Share.share → navigator.share → clipboard → 'shared' | 'copied' | 'failed'
// A cancelled share sheet counts as 'shared': the player saw it and chose; no fallback needed.
export async function share({ title, text, url } = {}) {
  const p = plugin('Share');
  if (p) {
    try { await p.share({ title, text, url, dialogTitle: title }); return 'shared'; } catch (e) { if (isCancel(e)) return 'shared'; }
  }
  if (hasWin && navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared'; } catch (e) { if (isCancel(e)) return 'shared'; }
  }
  const all = [text, url && !String(text || '').includes(url) ? url : ''].filter(Boolean).join('\n');
  return (await copyText(all)) ? 'copied' : 'failed';
}

// A share card (DESIGN-v5 §6.8): the PNG and the text together. Native: the PNG goes to the cache
// directory (Filesystem) and Share.share gets its uri; the web: navigator.share with a File when
// navigator.canShare({ files }) says yes. Anything else shares the text alone (share() above).
const blobBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});
export async function shareFile({ blob, name = 'thinkbloom.png', title, text } = {}) {
  if (blob) {
    const p = plugin('Share'), fs = plugin('Filesystem');
    if (p && fs) {
      try {
        const w = await fs.writeFile({ path: name, data: await blobBase64(blob), directory: 'CACHE' });
        await p.share({ title, text, files: [w.uri], dialogTitle: title });
        return 'shared';
      } catch (e) { if (isCancel(e)) return 'shared'; }
    } else if (hasWin && navigator.share && navigator.canShare && typeof File === 'function') {
      try {
        const file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title, text }); return 'shared'; } catch (e) { if (isCancel(e)) return 'shared'; }
        }
      } catch { /* the text alone */ }
    }
  }
  return api.share({ title, text });
}

// LocalNotifications.checkPermissions / requestPermissions → 'granted' | 'denied' | 'prompt' | 'unsupported'
export async function notifPermission(ask = false) {
  const p = plugin('LocalNotifications');
  if (!p) return 'unsupported';
  try {
    const r = ask ? await p.requestPermissions() : await p.checkPermissions();
    const v = r && r.display;
    return v === 'granted' ? 'granted' : v === 'denied' ? 'denied' : 'prompt';
  } catch { return 'unsupported'; }
}
export async function requestNotifPermission() { return api.notifPermission(true); }

// list: [{ id, at: Date, title, body }]. Inexact one-off notifications (no exact-alarm permission).
export async function scheduleNotifs(list) {
  const p = plugin('LocalNotifications');
  if (!p || !list || !list.length) return false;
  try {
    await p.schedule({
      notifications: list.map((n) => ({
        id: n.id, title: n.title, body: n.body,
        schedule: { at: n.at instanceof Date ? n.at : new Date(n.at) },
        isExactNotification: false,
        autoCancel: true,
        smallIcon: 'ic_stat_petal',
        ...(n.channelId ? { channelId: n.channelId } : {}),
      })),
    });
    return true;
  } catch { return false; }
}
// Android 8+: the one channel the reminders use (DESIGN-v5 §4.4): default importance and sound.
export async function createChannel({ id, name }) {
  const p = plugin('LocalNotifications');
  if (!p || platform !== 'android' || !p.createChannel) return false;
  try { await p.createChannel({ id, name, importance: 3, visibility: 1 }); return true; } catch { return false; }
}
// a tap on a reminder: fn() (the app opens on Today)
export function onNotifTap(fn) {
  const p = plugin('LocalNotifications');
  if (!p || !p.addListener) return false;
  try { p.addListener('localNotificationActionPerformed', () => fn()); return true; } catch { return false; }
}
export async function cancelNotifs(ids) {
  const p = plugin('LocalNotifications');
  if (!p || !ids || !ids.length) return false;
  try { await p.cancel({ notifications: ids.map((id) => ({ id })) }); return true; } catch { return false; }
}

// Mutable facade. The feature modules call native.api.*, so tests can replace a function
// (`__tilebloom.native.requestReview = …`); an ES module namespace object cannot be assigned to.
export const api = {
  APP_VERSION, APP_STORE_ID, PACKAGE_ID, MARKET_URL, LISTING_URL, isNative, platform,
  plugin, requestReview, openStoreListing, storeListingUrl, share, shareFile, copyText,
  notifPermission, requestNotifPermission, scheduleNotifs, cancelNotifs, createChannel, onNotifTap, setBarStyle,
};
