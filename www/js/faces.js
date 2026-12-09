// Tile faces, drawn as SVG so they stay sharp at any size and need no image
// assets. Every face is an original drawing in the traditional mahjong suits.

const BLUE = '#1f5fae', GREEN = '#17804a', RED = '#c62f2b', INK = '#1d2a5c';
const CJK = "'Noto Serif CJK SC','Songti SC','STSong','SimSun','Noto Sans CJK SC','PingFang SC','Hiragino Sans GB',serif";
const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

// --- face catalogue -------------------------------------------------------
// `group` decides what matches: identical faces match, and any flower matches
// any flower, any season any season (the traditional rule).
export const FACES = [];
for (let n = 1; n <= 9; n++) FACES.push({ id: `d${n}`, group: `d${n}`, suit: 'dots', n, label: `${n} of Circles` });
for (let n = 1; n <= 9; n++) FACES.push({ id: `b${n}`, group: `b${n}`, suit: 'bamboo', n, label: `${n} of Bamboo` });
for (let n = 1; n <= 9; n++) FACES.push({ id: `c${n}`, group: `c${n}`, suit: 'chars', n, label: `${n} of Characters` });
[['E', '東', 'East'], ['S', '南', 'South'], ['W', '西', 'West'], ['N', '北', 'North']].forEach(([k, ch, name]) =>
  FACES.push({ id: `w${k}`, group: `w${k}`, suit: 'wind', ch, idx: k, label: `${name} Wind` }));
FACES.push({ id: 'dr', group: 'dr', suit: 'dragon', ch: '中', color: RED, label: 'Red Dragon' });
FACES.push({ id: 'dg', group: 'dg', suit: 'dragon', ch: '發', color: GREEN, label: 'Green Dragon' });
FACES.push({ id: 'dw', group: 'dw', suit: 'dragon', ch: '', color: BLUE, label: 'White Dragon' });
['梅', '蘭', '菊', '竹'].forEach((ch, i) => FACES.push({ id: `f${i + 1}`, group: 'F', suit: 'flower', ch, i, label: 'Flower' }));
['春', '夏', '秋', '冬'].forEach((ch, i) => FACES.push({ id: `s${i + 1}`, group: 'S', suit: 'season', ch, i, label: 'Season' }));

export const FACE_BY_ID = Object.fromEntries(FACES.map((f) => [f.id, f]));

// Each "group" with the faces that represent it. Flowers and seasons each
// contribute 4 different faces to a single group.
export const GROUPS = (() => {
  const g = {};
  for (const f of FACES) (g[f.group] = g[f.group] || []).push(f.id);
  return g;
})();
export const GROUP_IDS = Object.keys(GROUPS);

// --- drawing helpers --------------------------------------------------------
const circle = (x, y, r, color) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>` +
  `<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="#fff" stroke-width="${r * 0.18}"/>` +
  `<circle cx="${x}" cy="${y}" r="${r * 0.22}" fill="#fff"/>`;

const DOT_POS = {
  1: [[30, 40]],
  2: [[30, 21], [30, 59]],
  3: [[15, 17], [30, 40], [45, 63]],
  4: [[17, 21], [43, 21], [17, 59], [43, 59]],
  5: [[16, 18], [44, 18], [30, 40], [16, 62], [44, 62]],
  6: [[19, 16], [41, 16], [19, 40], [41, 40], [19, 64], [41, 64]],
  7: [[14, 12], [30, 21], [46, 30], [19, 50], [41, 50], [19, 68], [41, 68]],
  8: [[19, 12], [41, 12], [19, 31], [41, 31], [19, 49], [41, 49], [19, 68], [41, 68]],
  9: [[15, 16], [30, 16], [45, 16], [15, 40], [30, 40], [45, 40], [15, 64], [30, 64], [45, 64]],
};
const DOT_R = { 1: 17, 2: 12, 3: 10, 4: 10, 5: 9, 6: 9, 7: 7.5, 8: 7.5, 9: 7 };
const DOT_COLORS = {
  1: () => RED, 2: (i) => [GREEN, BLUE][i], 3: (i) => [BLUE, RED, GREEN][i],
  4: (i) => [BLUE, GREEN, GREEN, BLUE][i], 5: (i) => (i === 2 ? RED : [BLUE, GREEN, GREEN, BLUE][i > 2 ? i - 1 : i]),
  6: (i) => (i < 2 ? GREEN : RED), 7: (i) => (i < 3 ? GREEN : RED), 8: () => BLUE,
  9: (i) => [BLUE, RED, GREEN][Math.floor(i / 3)],
};

function dots(n) {
  return DOT_POS[n].map(([x, y], i) => circle(x, y, DOT_R[n], DOT_COLORS[n](i))).join('');
}

const stick = (x, y, h, color) => {
  const w = 7, top = y - h / 2;
  return `<rect x="${x - w / 2}" y="${top}" width="${w}" height="${h}" rx="3.2" fill="${color}"/>` +
    `<line x1="${x - w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y}" stroke="#fff" stroke-width="1.4"/>` +
    `<line x1="${x}" y1="${top + 2}" x2="${x}" y2="${top + h - 2}" stroke="#fff" stroke-opacity=".45" stroke-width="1.1"/>`;
};
const BAMBOO = {
  2: [[30, 22, 0], [30, 58, 0]],
  3: [[30, 22, 0], [18, 58, 0], [42, 58, 0]],
  4: [[19, 22, 0], [41, 22, 0], [19, 58, 0], [41, 58, 0]],
  5: [[16, 22, 0], [44, 22, 0], [30, 40, 1], [16, 58, 0], [44, 58, 0]],
  6: [[15, 22, 0], [30, 22, 0], [45, 22, 0], [15, 58, 0], [30, 58, 0], [45, 58, 0]],
  7: [[30, 15, 1], [15, 40, 0], [30, 40, 0], [45, 40, 0], [15, 65, 0], [30, 65, 0], [45, 65, 0]],
  8: [[12, 22, 0], [24, 22, 0], [36, 22, 0], [48, 22, 0], [12, 58, 0], [24, 58, 0], [36, 58, 0], [48, 58, 0]],
  9: [[15, 15, 0], [30, 15, 1], [45, 15, 0], [15, 40, 0], [30, 40, 1], [45, 40, 0], [15, 65, 0], [30, 65, 1], [45, 65, 0]],
};
function bamboo(n) {
  if (n === 1) {
    // a single sprouting stalk with leaves
    return `<path d="M30 70 L30 18" stroke="${GREEN}" stroke-width="7" stroke-linecap="round"/>` +
      `<g stroke="#fff" stroke-width="1.4"><line x1="26.5" y1="34" x2="33.5" y2="34"/><line x1="26.5" y1="52" x2="33.5" y2="52"/></g>` +
      `<path d="M30 30 C40 22 50 22 54 16 C46 30 38 30 30 30Z" fill="${GREEN}"/>` +
      `<path d="M30 46 C20 38 10 38 6 32 C14 46 22 46 30 46Z" fill="${GREEN}"/>` +
      `<circle cx="30" cy="14" r="6" fill="${RED}"/><circle cx="30" cy="14" r="2.4" fill="#fff"/>`;
  }
  const h = n >= 7 && n !== 8 ? 19 : 26;
  return BAMBOO[n].map(([x, y, red]) => stick(x, y, h, red ? RED : GREEN)).join('');
}

const text = (x, y, s, size, color, weight = 700) =>
  `<text x="${x}" y="${y}" font-family="${CJK}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="middle" dominant-baseline="central">${s}</text>`;

function blossom(i) {
  const color = ['#e0457b', '#8b4fc6', '#e2a417', '#2e9e63'][i];
  const petals = [5, 6, 8, 12][i];
  let s = '';
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * Math.PI * 2;
    s += `<ellipse cx="${30 + Math.cos(a) * 10}" cy="${34 + Math.sin(a) * 10}" rx="${petals > 8 ? 4 : 6.5}" ry="${petals > 8 ? 7 : 8}" fill="${color}" opacity=".9" transform="rotate(${(a * 180) / Math.PI + 90} ${30 + Math.cos(a) * 10} ${34 + Math.sin(a) * 10})"/>`;
  }
  return `<path d="M30 46 Q28 60 22 70" stroke="${GREEN}" stroke-width="2.5" fill="none"/>` + s +
    `<circle cx="30" cy="34" r="5" fill="#f6d25a"/>` + text(48, 66, '花', 12, color);
}

function season(i) {
  const C = ['#2e9e63', '#e07b17', '#c4421b', '#2c79c9'][i];
  const icons = [
    // spring sprout
    `<path d="M30 62 L30 38" stroke="${C}" stroke-width="3"/><path d="M30 42 C18 40 14 30 14 24 C24 26 30 32 30 42Z" fill="${C}"/><path d="M30 38 C40 34 46 26 46 18 C36 20 30 28 30 38Z" fill="${C}"/>`,
    // summer sun
    `<circle cx="30" cy="36" r="10" fill="${C}"/>` + Array.from({ length: 8 }, (_, k) => {
      const a = (k / 8) * Math.PI * 2;
      return `<line x1="${30 + Math.cos(a) * 14}" y1="${36 + Math.sin(a) * 14}" x2="${30 + Math.cos(a) * 20}" y2="${36 + Math.sin(a) * 20}" stroke="${C}" stroke-width="3" stroke-linecap="round"/>`;
    }).join(''),
    // autumn leaf
    `<path d="M30 16 L35 28 L46 24 L41 36 L50 42 L38 46 L40 58 L30 52 L20 58 L22 46 L10 42 L19 36 L14 24 L25 28Z" fill="${C}"/><path d="M30 64 L30 30" stroke="#7a2a10" stroke-width="2"/>`,
    // winter snowflake
    Array.from({ length: 3 }, (_, k) => `<g transform="rotate(${k * 60} 30 38)" stroke="${C}" stroke-width="3" stroke-linecap="round"><line x1="30" y1="18" x2="30" y2="58"/><polyline points="24,22 30,28 36,22" fill="none"/><polyline points="24,54 30,48 36,54" fill="none"/></g>`).join(''),
  ][i];
  return icons + text(48, 66, '季', 12, C);
}

const CORNER = (s, color = INK) =>
  `<text x="5" y="11" font-family="system-ui,-apple-system,Roboto,sans-serif" font-size="11" font-weight="800" fill="${color}" opacity=".75">${s}</text>`;

const cache = new Map();
export function faceSVG(id, withIndex = true) {
  const key = id + (withIndex ? '+' : '');
  if (cache.has(key)) return cache.get(key);
  const f = FACE_BY_ID[id];
  let body = '', corner = '';
  switch (f.suit) {
    case 'dots': body = dots(f.n); break;
    case 'bamboo': body = bamboo(f.n); break;
    case 'chars': body = text(30, 26, NUMS[f.n - 1], 26, INK) + text(30, 59, '萬', 30, RED); corner = CORNER(f.n, RED); break;
    case 'wind': body = text(30, 42, f.ch, 40, INK); corner = CORNER(f.idx); break;
    case 'dragon':
      body = f.ch ? text(30, 41, f.ch, 42, f.color)
        : `<rect x="11" y="14" width="38" height="52" rx="4" fill="none" stroke="${BLUE}" stroke-width="4"/><rect x="18" y="21" width="24" height="38" rx="2" fill="none" stroke="${BLUE}" stroke-width="2"/>`;
      break;
    case 'flower': body = blossom(f.i); corner = CORNER('✿', '#c0396b'); break;
    case 'season': body = season(f.i); corner = CORNER('❋', '#b5651d'); break;
  }
  const svg = `<svg viewBox="0 0 60 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}${withIndex ? corner : ''}</svg>`;
  cache.set(key, svg);
  return svg;
}
