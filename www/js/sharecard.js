// Share cards (DESIGN-v6 §6.16): a 1080×1080 PNG on flat ink with the mark and the name top left, brass
// stars, the score, one line under it and "Free on Google Play". No QR code and no personal data.
// layout() is pure (unit-tested); draw() and make() need a document.
export const SIZE = 1080;
export const MIN_TEXT = 44;
const PAD = 80;
const WIDE = SIZE - 2 * PAD;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const starN = (n) => Math.max(0, Math.min(3, Math.round(+n || 0)));

// A safe over-estimate of a line's width in either face: the layout keeps every line inside
// the card; draw() measures for real and only ever shrinks (never below MIN_TEXT).
export function textWidth(text, size) {
  let w = 0;
  for (const ch of String(text)) w += /[A-Z0-9MW]/.test(ch) ? 0.7 : ch === ' ' ? 0.3 : 0.6;
  return w * size;
}
export function fit(text, max, width = WIDE) {
  let s = max;
  while (s > MIN_TEXT && textWidth(text, s) > width) s -= 2;
  return Math.max(MIN_TEXT, s);
}
const line = (text, y, h, max, { color = 'ink', weight = 600, face = 'sans', x = PAD, w = WIDE } = {}) =>
  ({ type: 'text', text, x, y, w, h, size: Math.min(fit(text, max, w), h), color, weight, face });
const starRow = (n, x, y, size, gap) => ({ type: 'stars', n: starN(n), x, y, w: 3 * size + 2 * gap, h: size, size, gap });
const rule = (y) => ({ type: 'rule', x: PAD, y, w: WIDE, h: 2 });

// kind 'daily':   { rows: [{ label, stars, state, won }] (five), day: 'YYYY-MM-DD', solved }
// kind 'session': { name, level, stars, score }
// kind 'stage':   { stage, streak }
// kind 'streak':  { streak }
// → { w, h, kind, boxes: [{ type: 'mark' | 'text' | 'stars' | 'cross' | 'dash' | 'rule', x, y, w, h, … }] }
export function layout(kind, info = {}) {
  const boxes = [
    { type: 'mark', x: PAD, y: 85, w: 112, h: 99 },
    line('HyperFocus', 84, 100, 76, { face: 'serif', x: 218, w: SIZE - PAD - 218 }),
  ];
  if (kind === 'daily') {
    const dt = new Date(`${info.day || '2026-01-01'}T12:00:00Z`);
    boxes.push(line(`Today's 5 puzzles · ${dt.getUTCDate()} ${MON[dt.getUTCMonth()]} · ${info.solved || 0} of 5`, 240, 64, 46, { color: 'muted', weight: 500 }));
    (info.rows || []).slice(0, 5).forEach((r, i) => {
      const y = 326 + i * 112, right = SIZE - PAD;
      boxes.push(rule(y), line(r.label, y + 16, 80, 56, { w: 640 }));
      if (r.state !== 'done' && !r.tries) boxes.push({ type: 'dash', x: right - 56, y: y + 28, w: 56, h: 56 });
      else if (r.won) boxes.push(starRow(r.stars, right - 188, y + 28, 56, 10));
      else boxes.push({ type: 'cross', x: right - 56, y: y + 28, w: 56, h: 56 });
    });
  } else {
    let big, small;
    if (kind === 'session') {
      boxes.push(starRow(info.stars, PAD, 318, 128, 28));
      big = fmtN(info.score); small = `${info.name || 'HyperFocus'} · level ${fmtN(info.level || 1)}`;
    } else if (kind === 'stage') { big = `Stage ${fmtN(info.stage || 1)} done`; small = info.streak >= 2 ? `${fmtN(info.streak)} days in a row` : 'Three games, every day'; }
    else { big = `${fmtN(info.streak || 1)} days in a row`; small = 'Today’s goal done'; }
    boxes.push(line(big, 492, 220, 216, { weight: 650 }));
    boxes.push(line(small, 756, 88, 64));
  }
  boxes.push(rule(886));
  boxes.push(line('Free on Google Play', 922, 72, 46, { color: 'muted', weight: 500 }));
  return { w: SIZE, h: SIZE, kind, boxes };
}

// The share palette (DESIGN-v6 §6.16) is fixed: ink ground, paper text, brass marks. It does not follow the
// player's colour or the light and dark themes.
export function themeColors() {
  return { bg: '#16202A', accent: '#E2B04A', ink: '#F5F2EA', muted: '#C5CAD0', line: '#3A4652' };
}

const FACES = {
  sans: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "Newsreader, Georgia, 'Times New Roman', serif",
};
// the mark (www/icons/icon.svg) without the tile: two pillars and the brass point, in a 344 × 304 box at 84, 104
const MARK = [['M108 104h84a24 24 0 0 1 24 24v58.72a80 80 0 0 0 0 138.56V384a24 24 0 0 1-24 24h-84a24 24 0 0 1-24-24V128a24 24 0 0 1 24-24z', 'ink'],
  ['M404 104h-84a24 24 0 0 0-24 24v58.72a80 80 0 0 1 0 138.56V384a24 24 0 0 0 24 24h84a24 24 0 0 0 24-24V128a24 24 0 0 0-24-24z', 'ink'],
  ['M256 204a52 52 0 0 1 0 104a52 52 0 0 1 0-104z', 'accent']];
function star(c, cx, cy, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.46 : r;
    c.lineTo(cx + k * Math.cos(a), cy + k * Math.sin(a));
  }
  c.closePath();
}

export function draw(canvas, L, { colors = themeColors() } = {}) {
  canvas.width = L.w; canvas.height = L.h;
  const c = canvas.getContext('2d');
  c.fillStyle = colors.bg;
  c.fillRect(0, 0, L.w, L.h);
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.lineCap = c.lineJoin = 'round';
  for (const b of L.boxes) {
    if (b.type === 'mark') {
      c.save(); c.translate(b.x, b.y); c.scale(b.h / 304, b.h / 304); c.translate(-84, -104);
      for (const [d, col] of MARK) { c.fillStyle = colors[col]; c.fill(new Path2D(d)); }
      c.restore();
    } else if (b.type === 'rule') {
      c.fillStyle = colors.line; c.fillRect(b.x, b.y, b.w, b.h);
    } else if (b.type === 'stars') {
      // earned: solid brass; not earned: an outline
      for (let i = 0; i < 3; i++) {
        const on = i < b.n, lw = Math.max(4, b.size / 24), join = b.size * 0.08;
        star(c, b.x + i * (b.size + b.gap) + b.size / 2, b.y + b.size * 0.53, b.size / 2 - (on ? join / 2 : lw / 2));
        c.lineWidth = on ? join : lw;
        c.strokeStyle = on ? colors.accent : colors.muted; c.stroke();
        if (on) { c.fillStyle = colors.accent; c.fill(); }
      }
    } else if (b.type === 'cross' || b.type === 'dash') {
      const m = b.w * 0.22;
      c.strokeStyle = colors.muted; c.lineWidth = 6;
      c.beginPath();
      if (b.type === 'dash') { c.moveTo(b.x + m, b.y + b.h / 2); c.lineTo(b.x + b.w - m, b.y + b.h / 2); }
      else { c.moveTo(b.x + m, b.y + m); c.lineTo(b.x + b.w - m, b.y + b.h - m); c.moveTo(b.x + b.w - m, b.y + m); c.lineTo(b.x + m, b.y + b.h - m); }
      c.stroke();
    } else {
      let s = b.size;
      const face = FACES[b.face] || FACES.sans, set = () => { c.font = `${b.weight} ${s}px ${face}`; };
      // large type is set tighter, as on the results page (§3)
      if ('letterSpacing' in c) c.letterSpacing = b.size > 100 ? `${(-0.035 * b.size).toFixed(1)}px` : b.face === 'serif' ? `${(-0.02 * b.size).toFixed(1)}px` : '0px';
      set();
      while (s > MIN_TEXT && c.measureText(b.text).width > b.w) { s -= 2; set(); }
      c.fillStyle = colors[b.color] || colors.ink;
      c.fillText(b.text, b.x, b.y + b.h / 2);
    }
  }
  return canvas;
}

// The canvas does not wait for web fonts: load both faces first, but never hold up a share for long.
async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const all = Promise.all(['600 64px Newsreader', '500 64px Inter', '600 64px Inter', '650 64px Inter'].map((f) => document.fonts.load(f, 'HyperFocus 0123456789')));
  await Promise.race([all.catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
}
// → Promise<Blob | null> (a PNG)
export async function make(kind, info) {
  try {
    await loadFonts();
    const canvas = draw(document.createElement('canvas'), layout(kind, info));
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  } catch { return null; }
}
