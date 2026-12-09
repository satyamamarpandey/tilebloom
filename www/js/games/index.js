// Registry of the focus games (DESIGN-v2 §7.1).
import spin from './spin.js';
import glow from './glow.js';
import sum from './sum.js';
import ink from './ink.js';
import odd from './odd.js';
import nextup from './nextup.js';
import { gameMeta } from '../progress.js';

export const GAMES = [spin, glow, sum, ink, odd, nextup].map((g) => ({ ...gameMeta(g.id), ...g, plv: gameMeta(g.id).plv }));
export const gameById = (id) => GAMES.find((g) => g.id === id);
