// Tiny SVG helpers for the how-to illustrations (DESIGN-v4 §4.2). Every scene is a 240×140 viewBox;
// text is never smaller than 10 px. Pure string builders, no DOM (centreArt aside). 6.0 (DESIGN-v6 §7.1): colours are the
// board tokens, never literals, so one picture serves light, dark and high contrast. The card it sits
// in (.intro-art, .ht-art) draws the ground and the edge.
export const W = 240, H = 140;
// the board colours by name, for fills and strokes in a scene
export const C = {
  ink: 'var(--ink)', muted: 'var(--muted)', cell: 'var(--b-cell)', edge: 'var(--b-edge)', grid: 'var(--b-grid)',
  lit: 'var(--b-lit)', litInk: 'var(--b-lit-ink)', soft: 'var(--accent-soft)', tile: 'var(--tile)', tileInk: 'var(--tile-ink)', tileEdge: 'var(--tile-edge)',
  right: 'var(--b-right)', wrong: 'var(--b-wrong)', hint: 'var(--b-hint)', entry: 'var(--b-entry)', given: 'var(--b-given)', star: 'var(--reward-deep)',
};
const GROUND = 'color:var(--ink)';
export const svg = (inner) => `<svg viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" font-family="Inter, system-ui, sans-serif" style="${GROUND}">${inner}</svg>`;
// Puts what is drawn in the middle of its card: one shift for every picture in the box, so two frames stay
// in step. Measured, because the scenes start with a clock bar, a row of stars or neither.
export function centreArt(host) {
  const pics = [...host.querySelectorAll('svg[viewBox="0 0 240 140"]')];
  let top = Infinity, end = -Infinity;
  for (const p of pics) { const b = p.getBBox(); if (b.height) { top = Math.min(top, b.y); end = Math.max(end, b.y + b.height); } }
  if (end <= top) return;
  const y = (top + end - H) / 2;
  for (const p of pics) p.setAttribute('viewBox', `0 ${y.toFixed(1)} ${W} ${H}`);
}
export const tap = (x, y) => `<circle class="ht-tap" cx="${x}" cy="${y}" r="16" style="stroke:var(--ink)"/>`;
export const txt = (x, y, s, size = 16, fill = 'currentColor', weight = 600, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-size="${Math.max(10, size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central">${s}</text>`;
export const disc = (x, y, r, fill, stroke = 'none', sw = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
export const box = (x, y, w, h, fill, rx = 8, stroke = 'none', sw = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
// an empty cell, a lit cell with its centre mark, and a tile that carries a symbol (§7.1)
export const cellBox = (x, y, w, h = w, rx = 6) => box(x, y, w, h, C.cell, rx, C.edge, 1.25);
export const litBox = (x, y, w, h = w, rx = 6) => box(x, y, w, h, C.lit, rx) + box(x + w * 0.35, y + h * 0.35, w * 0.3, h * 0.3, C.litInk, 1.5);
export const tileBox = (x, y, w, h = w, rx = 8) => box(x, y, w, h, C.tile, rx, C.tileEdge, 1.25);
export const line = (x1, y1, x2, y2, stroke = 'currentColor', sw = 3, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
export const check = (x, y, c = C.right) => `<path d="M${x - 8} ${y} l6 6 l11 -12" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
export const cross = (x, y, c = C.wrong) => `<path d="M${x - 7} ${y - 7} l14 14 M${x + 7} ${y - 7} l-14 14" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
// on: solid brass; off: an outline, not a fainter star
export const star = (x, y, r = 10, fill = C.star, on = true) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    d += `${i ? 'L' : 'M'}${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`;
  }
  return `<path d="${d}Z" fill="${on ? fill : 'none'}"${on ? '' : ` stroke="${C.edge}" stroke-width="1.5" stroke-linejoin="round"`}/>`;
};
export const stars = (n, x = 120, y = 70, gap = 30, r = 13) => [0, 1, 2].map((i) => star(x + (i - 1) * gap, y, r, C.star, i < n)).join('');
// timer bar at the top of a scene, frac 0..1
export const timer = (frac, y = 12) => box(20, y, 200, 8, C.cell, 4, C.edge, 1.25) + box(20, y, Math.max(8, 200 * frac), 8, frac < 0.3 ? C.wrong : C.lit, 4);
export const hearts = (n, x = 200, y = 128) => [0, 1, 2].map((i) =>
  `<path transform="translate(${x + i * 14 - 14} ${y})" d="M0 -3 a3 3 0 0 1 6 0 a3 3 0 0 1 6 0 q0 4 -6 8 q-6 -4 -6 -8z" fill="${i < n ? C.ink : 'none'}" stroke="${i < n ? C.ink : C.edge}"/>`).join('');
// generic 3-star goal scene with a short caption under the stars
export const goalArt = (caption, sub = '') => (f) => svg(stars(f ? 3 : 2, 120, 56) + txt(120, 96, caption, 15) + (sub ? txt(120, 118, sub, 12, C.muted, 500) : ''));
// A game's button bar (Undo, Start again, Hint) stays on one row: when its words do not fit,
// the buttons' text steps down to at most 80% of its size (not under 16 px); after that the bar wraps.
export function fitBar(bar) {
  const btns = [...bar.children].filter((b) => b.offsetParent !== null);
  btns.forEach((b) => { b.style.fontSize = ''; });
  if (btns.length < 2) return;
  const oneRow = () => { const t = btns.map((b) => b.offsetTop); return Math.max(...t) - Math.min(...t) < 4; };
  const base = parseFloat(getComputedStyle(btns[0]).fontSize) || 20;
  for (let fs = base - 1; !oneRow() && fs >= Math.max(16, base * 0.8); fs--) btns.forEach((b) => { b.style.fontSize = fs + 'px'; });
}
