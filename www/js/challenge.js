// Challenge a friend (DESIGN-v5 §6.9): build and read challenge links. Pure module.
//   https://<site>/c/?g=sum&l=12&s=2340&m=r   (m: r = sent with Play without a clock on, t = Timed;
//   5.1: the round plays on the clock either way, unless the receiver has Play without a clock on)
import { ALL_GAME_IDS, gameMeta } from './progress.js';
import { LISTING_URL } from './share.js';

// The host of site/c/index.html (the same host as the privacy page), set by the owner when the page
// is published, e.g. 'https://example.github.io/thinkbloom'. While it is empty a challenge links to
// the store listing instead (it still works as a referral; there is just no app link).
export const SITE = '';
export const MAX_LEVEL = 9999;
export const MAX_SCORE = 1e7;

const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const int = (v) => (/^\d{1,8}$/.test(String(v)) ? Number(v) : NaN);

export function url({ game, level, score, mode }, site = SITE) {
  if (!site) return null;
  const q = `g=${encodeURIComponent(game)}&l=${Math.round(level)}&s=${Math.round(score)}&m=${mode === 't' ? 't' : 'r'}`;
  return `${site.replace(/\/+$/, '')}/c/?${q}`;
}

// "I scored 2,340 in Math Rush level 12. Can you beat it? <link>"
export function text(c, site = SITE) {
  const name = (gameMeta(c.game) || {}).name || 'Brain Games';
  return `I scored ${fmtN(c.score)} in ${name} level ${fmtN(c.level)}. Can you beat it? ${url(c, site) || LISTING_URL}`;
}

// A link, a query string or a URLSearchParams → { game, level, score, mode } or null when any part is
// missing or out of range (an unknown game, a level outside 1–9999, a score outside 0–10⁷, a mode
// other than r or t).
export function parse(input) {
  let q;
  try {
    if (input instanceof URLSearchParams) q = input;
    else {
      const s = String(input || '');
      const i = s.indexOf('?');
      q = new URLSearchParams(i >= 0 ? s.slice(i + 1).split('#')[0] : s.includes('=') ? s : '');
    }
  } catch { return null; }
  const game = q.get('g'), level = int(q.get('l')), score = int(q.get('s')), mode = q.get('m');
  if (!ALL_GAME_IDS.includes(game)) return null;
  if (!(level >= 1 && level <= MAX_LEVEL)) return null;
  if (!(score >= 0 && score <= MAX_SCORE)) return null;
  if (mode !== 'r' && mode !== 't') return null;
  return { game, level, score, mode };
}
