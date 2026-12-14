// Share cards (DESIGN-v5 §6.8): a 1080×1080 PNG with the theme's deep background, the app icon, one
// big line, one small line, "Brain Games: Thinkbloom" and "Free on Google Play". No QR code and no
// personal data. layout() is pure (unit-tested); draw() and make() need a document.
export const SIZE = 1080;
export const MIN_TEXT = 44;
const PAD = 80;
const WIDE = SIZE - 2 * PAD;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const stars = (n) => { const k = Math.max(0, Math.min(3, Math.round(+n || 0))); return '★'.repeat(k) + '☆'.repeat(3 - k); };

// A safe over-estimate of a line's width in a bold sans-serif face: the layout keeps every line inside
// the card; draw() measures for real and only ever shrinks (never below MIN_TEXT).
export function textWidth(text, size) {
  let w = 0;
  for (const ch of String(text)) w += /[★☆✕–]/.test(ch) ? 1.05 : /[A-Z0-9MW]/.test(ch) ? 0.7 : ch === ' ' ? 0.3 : 0.6;
  return w * size;
}
export function fit(text, max, width = WIDE) {
  let s = max;
  while (s > MIN_TEXT && textWidth(text, s) > width) s -= 2;
  return Math.max(MIN_TEXT, s);
}
const line = (text, y, h, max, color = 'ink', weight = 800) => ({ type: 'text', text, x: PAD, y, w: WIDE, h, size: Math.min(fit(text, max), h), color, weight });

// kind 'daily':   { rows: [{ label, stars, state, won }] (five), day: 'YYYY-MM-DD', solved }
// kind 'session': { name, level, stars, score }
// kind 'stage':   { stage, streak }
// kind 'streak':  { streak }
// → { w, h, kind, boxes: [{ type: 'icon' | 'text', x, y, w, h, text?, size?, color?, weight? }] }
export function layout(kind, info = {}) {
  const boxes = [{ type: 'icon', x: (SIZE - 160) / 2, y: 64, w: 160, h: 160 }];
  if (kind === 'daily') {
    const rows = (info.rows || []).slice(0, 5);
    rows.forEach((r, i) => {
      const mark = r.state !== 'done' && !r.tries ? '–' : r.won ? stars(r.stars) : '✕';
      boxes.push(line(`${r.label} ${mark}`, 256 + i * 92, 84, 64, r.won ? 'accent' : 'ink'));
    });
    const dt = new Date(`${info.day || '2026-01-01'}T12:00:00Z`);
    boxes.push(line(`Thinkbloom Daily · ${dt.getUTCDate()} ${MON[dt.getUTCMonth()]} · ${info.solved || 0} of 5`, 728, 68, 48, 'muted', 700));
  } else {
    let big, small;
    if (kind === 'session') { big = `${stars(info.stars)} ${fmtN(info.score)}`; small = `${info.name || 'Thinkbloom'} · level ${fmtN(info.level || 1)}`; }
    else if (kind === 'stage') { big = `Stage ${fmtN(info.stage || 1)} done`; small = info.streak >= 2 ? `${fmtN(info.streak)} days in a row` : 'Three games, every day'; }
    else { big = `${fmtN(info.streak || 1)} days in a row`; small = 'Today’s goal done'; }
    boxes.push(line(big, 340, 190, 150, 'accent', 900));
    boxes.push(line(small, 580, 84, 64, 'ink', 700));
  }
  boxes.push(line('Brain Games: Thinkbloom', 852, 76, 60, 'ink', 800));
  boxes.push(line('Free on Google Play', 944, 64, 48, 'muted', 700));
  return { w: SIZE, h: SIZE, kind, boxes };
}

// The theme's colours, read from the body (CSS custom properties).
export function themeColors(el = typeof document !== 'undefined' ? document.body : null) {
  const cs = el && typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
  const v = (k, d) => ((cs && cs.getPropertyValue(k)) || '').trim() || d;
  return { bg1: v('--bg1', '#0f3d2e'), bg2: v('--bg2', '#1d6b4c'), accent: v('--accent', '#f2b544'), ink: '#ffffff', muted: 'rgba(255,255,255,.82)' };
}

export function draw(canvas, L, { colors = themeColors(), icon = null, font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' } = {}) {
  canvas.width = L.w; canvas.height = L.h;
  const c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, L.w * 0.4, L.h);
  g.addColorStop(0, colors.bg1); g.addColorStop(1, colors.bg2);
  c.fillStyle = g;
  c.fillRect(0, 0, L.w, L.h);
  // a soft light in the top corner, as on the app's screens
  const r = c.createRadialGradient(L.w * 0.8, L.h * 0.1, 10, L.w * 0.8, L.h * 0.1, L.w * 0.7);
  r.addColorStop(0, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = r;
  c.fillRect(0, 0, L.w, L.h);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const b of L.boxes) {
    if (b.type === 'icon') {
      if (icon) { try { c.drawImage(icon, b.x, b.y, b.w, b.h); } catch { /* no icon */ } }
      continue;
    }
    let s = b.size;
    c.font = `${b.weight} ${s}px ${font}`;
    while (s > MIN_TEXT && c.measureText(b.text).width > b.w) { s -= 2; c.font = `${b.weight} ${s}px ${font}`; }
    c.fillStyle = colors[b.color] || colors.ink;
    c.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2);
  }
  return canvas;
}

function loadIcon(src = 'icons/icon.svg') {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(null), 1500);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
  });
}
// → Promise<Blob | null> (a PNG)
export async function make(kind, info) {
  try {
    const canvas = document.createElement('canvas');
    draw(canvas, layout(kind, info), { icon: await loadIcon() });
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  } catch { return null; }
}
