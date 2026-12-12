// Share texts. DESIGN-v3 §8.3. Owner: WP5. Pure module (no window/document at top level).
// No reward for sharing, no counter, no badge: sharing stays a free choice.
export const LISTING_URL = 'https://play.google.com/store/apps/details?id=com.thinkbloom.braingames';

const GAME_NAMES = {
  spin: 'Spin Hunt', glow: 'Glow Grid', sum: 'Sum Sprint', ink: 'Ink Clash', odd: 'Odd Bloom',
  nextup: 'Next Up', mahjong: 'Mahjong', zen: 'Zen Hunt',
};
const fmtN = (n) => Math.round(+n || 0).toLocaleString('en-US');
const gameName = (info) => info.name || GAME_NAMES[info.game] || 'Tilebloom';
const starLine = (s) => { const n = Math.max(0, Math.min(3, Math.round(+s || 0))); return '★'.repeat(n) + '☆'.repeat(3 - n); };

// kind: 'session' | 'workout' | 'campaign' | 'app' → text ending with LISTING_URL
//   session:  { game | name, level, stars, score }
//   workout:  { streak }
//   campaign: { game | name, levels = 200 }
export function resultText(kind, info = {}) {
  let line;
  if (kind === 'session') {
    line = `Tilebloom · ${gameName(info)} Level ${info.level || 1} · ${starLine(info.stars)} · ${fmtN(info.score)} points`;
  } else if (kind === 'workout') {
    const n = Math.max(1, Math.round(+info.streak || 1));
    line = `Tilebloom · Mind Trail stage done · ${n}-day streak`;
  } else if (kind === 'campaign') {
    line = `Tilebloom · ${gameName(info)} campaign complete · ${fmtN(info.levels || 200)} levels`;
  } else {
    line = 'Tilebloom: calm daily focus games and Mahjong. Offline, no ads.';
  }
  return `${line}\n${LISTING_URL}`;
}
