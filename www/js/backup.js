// Backup and restore by code. DESIGN-v3 §8.4. Owner: WP5. Pure module. SKELETON STUB.
// → 'TB1.' + base64url(JSON of data without `saved`) + '.' + checksum
export function encode(data) { return ''; }
// → { ok: true, data } | { ok: false, reason: 'format' | 'checksum' | 'version' }
export function decode(text) { return { ok: false, reason: 'format' }; }
// → "Player level 13 · 1,284 levels · 23-day streak"
export function summary(data) { return ''; }
