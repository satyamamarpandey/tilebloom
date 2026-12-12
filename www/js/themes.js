// Themes (DESIGN-v4 §2.2). Moved out of the retired Mahjong levels module. A theme unlocks at a player
// level (`plv`); `legacy` is the old Mahjong-level rule, read from the save (data.level) so nobody loses a
// theme they already own. New players only ever meet the player-level rule.
import { playerLevel } from './progress.js';

export const THEMES = [
  { id: 'jade', name: 'Jade', plv: 1, legacy: 1 },
  { id: 'night', name: 'Night', plv: 1, legacy: 1 },
  { id: 'lavender', name: 'Lavender', plv: 5, legacy: 15 },
  { id: 'sunset', name: 'Sunset', plv: 7, legacy: 35 },
  { id: 'ocean', name: 'Ocean', plv: 9, legacy: 60 },
  { id: 'sakura', name: 'Sakura', plv: 12, legacy: 90 },
  { id: 'ink', name: 'Ink & Paper', plv: 15, legacy: 130 },
  { id: 'gold', name: 'Imperial Gold', plv: 20, legacy: 200 },
];
export const themeById = (id) => THEMES.find((t) => t.id === id) || null;
export function themeOwned(data, t) {
  if (typeof t === 'string') t = themeById(t);
  if (!t) return false;
  return playerLevel((data && data.xp) || 0).level >= t.plv || ((data && data.level) || 1) >= t.legacy;
}
export const themeRule = (t) => `${t.name} unlocks at player level ${t.plv}.`;
