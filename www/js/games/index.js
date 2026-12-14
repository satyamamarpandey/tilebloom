// Registry of the focus games (DESIGN-v2 §7.1; ten since 3.3, in GAME_META order).
import spin from './spin.js';
import glow from './glow.js';
import vine from './vine.js';
import sum from './sum.js';
import ink from './ink.js';
import drift from './drift.js';
import stones from './stones.js';
import odd from './odd.js';
import twin from './twin.js';
import nextup from './nextup.js';
import sudoku from './sudoku.js';
import path from './path.js';
import piece from './piece.js';
import chain from './chain.js';
import forge from './forge.js';
import { GAME_META, gameMeta } from '../progress.js';

const MODULES = { spin, glow, vine, sum, ink, drift, stones, odd, twin, nextup, sudoku, path, piece, chain, forge };
export const GAMES = GAME_META.map((m) => ({ ...gameMeta(m.id), ...MODULES[m.id], stage: m.stage }));
export const gameById = (id) => GAMES.find((g) => g.id === id);
