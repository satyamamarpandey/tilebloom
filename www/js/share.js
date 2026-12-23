// Share texts. DESIGN-v3 §8.3. Owner: WP5. Pure module (no window/document at top level).
// No reward for sharing, no counter, no badge: sharing stays a free choice.
export const LISTING_URL = 'https://play.google.com/store/apps/details?id=com.thinkbloom.braingames';

const GAME_NAMES = {
  spin: 'Spin Hunt', glow: 'Glow Grid', sum: 'Math Rush', ink: 'Ink Clash', odd: 'Odd Bloom', nextup: 'Next Up',
  vine: 'Letter Lock', drift: 'Letter Drift', stones: 'Stepping Stones', twin: 'Twin Turn', sudoku: 'Mini Sudoku', path: 'One Path', piece: 'Missing Piece', chain: 'Number Chain', forge: 'Number Forge',
};
export const gameNameOf = (id) => GAME_NAMES[id] || 'HyperFocus';
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const gameName = (info) => info.name || GAME_NAMES[info.game] || 'HyperFocus';
const starLine = (s) => { const n = Math.max(0, Math.min(3, Math.round(+s || 0))); return '★'.repeat(n) + '☆'.repeat(3 - n); };

// kind: 'session' | 'workout' | 'campaign' | 'trophy' | 'app' → text ending with LISTING_URL
//   session:  { game | name, level, stars, score }
//   workout:  { streak }
//   campaign: { game | name, levels = 200 }
//   trophy:   { name }
export function resultText(kind, info = {}) {
  let line;
  if (kind === 'session') {
    line = `HyperFocus · ${gameName(info)} level ${info.level || 1} · ${starLine(info.stars)} · ${fmtN(info.score)} points`;
  } else if (kind === 'workout') {
    const n = Math.max(1, Math.round(+info.streak || 1));
    line = info.stage ? `HyperFocus · Stage ${fmtN(info.stage)} done · ${n}-day streak` : `HyperFocus · Stage done · ${n}-day streak`;
  } else if (kind === 'campaign') {
    line = `HyperFocus · ${gameName(info)} campaign complete · ${fmtN(info.levels || 200)} levels`;
  } else if (kind === 'trophy') {
    line = `HyperFocus · New trophy: ${info.name}`;
  } else {
    line = 'HyperFocus: quick puzzles for words, math, memory and logic. Offline, no ads.';
  }
  return `${line}\n${LISTING_URL}`;
}
