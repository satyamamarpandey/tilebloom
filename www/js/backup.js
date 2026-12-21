// Backup and restore by code. DESIGN-v3 §8.4. Owner: WP5. Pure module (no window/document).
// No account and no server: the code is the whole save (minus the in-progress Mahjong board).
import { hashString } from './rng.js';
import { playerLevel } from './progress.js';

export const PREFIX = 'TB1.';
export const FORMAT = 1;      // the "1" in TB1
export const SCHEMA = 2;      // data.schema this build reads
export const V3_REV = 1;      // data.v3.rev this build reads

// ---- base64url over UTF-8 (TextEncoder / btoa exist in browsers and Node ≥ 16)
function toB64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
const check = (payload) => hashString(payload).toString(36);

// → 'TB1.' + base64url(JSON of data without `saved`) + '.' + checksum
export function encode(data) {
  const { saved, ...rest } = data || {};
  const payload = toB64url(JSON.stringify(rest));
  return `${PREFIX}${payload}.${check(payload)}`;
}

// → { ok: true, data } | { ok: false, reason: 'format' | 'checksum' | 'version' }
export function decode(text) {
  const s = String(text == null ? '' : text).replace(/\s+/g, '');
  const m = /^TB(\d+)\.([A-Za-z0-9_-]+)\.([0-9a-z]+)$/.exec(s);
  if (!m) return { ok: false, reason: 'format' };
  if (+m[1] > FORMAT) return { ok: false, reason: 'version' };
  if (+m[1] < 1) return { ok: false, reason: 'format' };
  const [, , payload, sum] = m;
  if (check(payload) !== sum) return { ok: false, reason: 'checksum' };
  let data;
  try { data = JSON.parse(fromB64url(payload)); } catch { return { ok: false, reason: 'format' }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, reason: 'format' };
  if ((+data.schema || 0) > SCHEMA) return { ok: false, reason: 'version' };
  if (data.v3 && (+data.v3.rev || 0) > V3_REV) return { ok: false, reason: 'version' };
  delete data.saved;
  return { ok: true, data };
}

export const REASONS = {
  format: 'This doesn’t look like a Brain Games backup code. Check that you pasted all of it.',
  checksum: 'This code is damaged: part of it is missing or changed. Copy it again from where you saved it.',
  version: 'This backup comes from a newer version of Brain Games. Update the app, then try again.',
};

// levels cleared across Mahjong, the six focus games and Zen Hunt
export function levelsCleared(data) {
  const d = data || {};
  let n = Math.max(0, (+d.level || 1) - 1) + Math.max(0, (+(d.hunt && d.hunt.level) || 1) - 1);
  for (const [id, g] of Object.entries(d.games || {})) if (id !== 'mahjong' && g) n += Math.max(0, (+g.level || 1) - 1);
  return n;
}
const fmtN = (n) => Math.round(n).toLocaleString('en-US');

// → "Rank 13 · 1,284 levels · 23 days in a row" (shown before restoring)
export function summary(data) {
  const d = data || {};
  const lv = playerLevel(+d.xp || 0).level;
  const levels = levelsCleared(d);
  const streak = (d.streak && +d.streak.count) || 0;
  return `Rank ${lv} · ${fmtN(levels)} level${levels === 1 ? '' : 's'} · ${streak} day${streak === 1 ? '' : 's'} in a row`;
}
