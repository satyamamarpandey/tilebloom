// Tiny SVG helpers for the how-to illustrations (DESIGN-v4 §4.2). Every scene is a 240×140 viewBox;
// text is never smaller than 10 px. Pure string builders, no DOM.
export const W = 240, H = 140;
export const svg = (inner) => `<svg viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" font-family="system-ui, sans-serif">${inner}</svg>`;
export const tap = (x, y) => `<circle class="ht-tap" cx="${x}" cy="${y}" r="16"/>`;
export const txt = (x, y, s, size = 16, fill = '#fff', weight = 700, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-size="${Math.max(10, size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central">${s}</text>`;
export const disc = (x, y, r, fill, stroke = 'none', sw = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
export const box = (x, y, w, h, fill, rx = 8, stroke = 'none', sw = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
export const line = (x1, y1, x2, y2, stroke = '#fff', sw = 3, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
export const check = (x, y, c = '#3ddc97') => `<path d="M${x - 8} ${y} l6 6 l11 -12" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
export const cross = (x, y, c = '#ff6b6b') => `<path d="M${x - 7} ${y - 7} l14 14 M${x + 7} ${y - 7} l-14 14" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
export const star = (x, y, r = 10, fill = '#ffd76a') => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    d += `${i ? 'L' : 'M'}${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`;
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
};
export const stars = (n, x = 120, y = 70, gap = 30, r = 13) => [0, 1, 2].map((i) => star(x + (i - 1) * gap, y, r, i < n ? '#ffd76a' : 'rgba(255,255,255,.22)')).join('');
// timer bar at the top of a scene, frac 0..1
export const timer = (frac, y = 12) => box(20, y, 200, 8, 'rgba(255,255,255,.16)', 4) + box(20, y, Math.max(4, 200 * frac), 8, frac < 0.3 ? '#ffd166' : '#3ddc97', 4);
export const hearts = (n, x = 200, y = 128) => [0, 1, 2].map((i) =>
  `<path transform="translate(${x + i * 14 - 14} ${y})" d="M0 -3 a3 3 0 0 1 6 0 a3 3 0 0 1 6 0 q0 4 -6 8 q-6 -4 -6 -8z" fill="${i < n ? '#ff6b6b' : 'rgba(255,255,255,.22)'}"/>`).join('');
// generic 3-star goal scene with a short caption under the stars
export const goalArt = (caption, sub = '') => (f) => svg(stars(f ? 3 : 2, 120, 56) + txt(120, 96, caption, 15) + (sub ? txt(120, 118, sub, 12, 'rgba(255,255,255,.7)', 600) : ''));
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
