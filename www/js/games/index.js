// Registry of the focus games (DESIGN-v2 §7.1), in GAME_META order. 5.0 (DESIGN-v5 §6.6): the
// entries hold metadata only (id, name, skill, icon, stage); a game's code, and the word lists the
// word games import, load on first use with loadGame(id), which merges the module into its entry.
import { GAME_META, gameMeta } from '../progress.js';
import { ICONS } from '../icons.js';

const LOADERS = {
  spin: () => import('./spin.js'),
  glow: () => import('./glow.js'),
  vine: () => import('./vine.js'),
  sum: () => import('./sum.js'),
  sudoku: () => import('./sudoku.js'),
  drift: () => import('./drift.js'),
  ink: () => import('./ink.js'),
  path: () => import('./path.js'),
  forge: () => import('./forge.js'),
  stones: () => import('./stones.js'),
  piece: () => import('./piece.js'),
  odd: () => import('./odd.js'),
  chain: () => import('./chain.js'),
  twin: () => import('./twin.js'),
  nextup: () => import('./nextup.js'),
};
export const GAMES = GAME_META.map((m) => ({ ...gameMeta(m.id), icon: ICONS[m.id] || '', stage: m.stage }));
export const gameById = (id) => GAMES.find((g) => g.id === id);

const pending = {};
export const isLoaded = (id) => { const g = gameById(id); return !!(g && typeof g.mount === 'function'); };
export function loadGame(id) {
  const g = gameById(id);
  if (!g || !LOADERS[id]) return Promise.resolve(null);
  if (isLoaded(id)) return Promise.resolve(g);
  if (!pending[id]) {
    pending[id] = LOADERS[id]().then((mod) => { Object.assign(g, mod.default, { stage: g.stage }); return g; })
      .catch((e) => { delete pending[id]; throw e; });
  }
  return pending[id];
}
export const loadAll = () => Promise.all(GAMES.map((g) => loadGame(g.id)));
// Runs fn now when the game is loaded (the usual case after start-up), else once it has loaded.
export function withGame(id, fn) {
  if (isLoaded(id) || !gameById(id)) return fn();
  loadGame(id).then(fn, (e) => console.error(e));
  return undefined;
}
