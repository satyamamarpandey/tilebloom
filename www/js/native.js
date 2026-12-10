// The one place that talks to Capacitor plugins. DESIGN-v3 §8. Owner: WP1 (file, APP_VERSION);
// WP5 fills the function bodies. SKELETON: web-safe stubs that resolve to safe defaults.
export const APP_VERSION = '3.0.0';
export const APP_STORE_ID = ''; // iOS review link stays hidden until set (F19)
export const PACKAGE_ID = 'com.tilebloom.mahjong';

const cap = () => (typeof window !== 'undefined' ? window.Capacitor : undefined);
export const isNative = !!cap()?.isNativePlatform?.();
export const platform = isNative ? (cap()?.getPlatform?.() || 'web') : 'web'; // 'android' | 'ios' | 'web'

// Capacitor plugin by name, or null on the web / when missing.
export function plugin(name) {
  try { return isNative ? cap().registerPlugin(name) : null; } catch { return null; }
}
// InAppReview.requestReview(); web: no-op → false
export async function requestReview() { return false; }
// market:// → https listing (Android), https listing (web), App Store (iOS, when APP_STORE_ID is set)
export function openStoreListing() { return false; }
// Share.share → navigator.share → clipboard → 'shared' | 'copied' | 'failed'
export async function share({ title, text, url } = {}) { return 'failed'; }
// LocalNotifications.checkPermissions / requestPermissions → 'granted' | 'denied' | 'prompt' | 'unsupported'
export async function notifPermission(ask = false) { return 'unsupported'; }
export async function requestNotifPermission() { return notifPermission(true); }
// list: [{ id, at: Date, title, body }]
export async function scheduleNotifs(list) { return false; }
export async function cancelNotifs(ids) { return false; }
