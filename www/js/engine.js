// Mahjong solitaire rules engine. No DOM here, so it can be unit tested in Node.
//
// Positions use half-tile units: a tile at (x, y, z) covers x..x+2, y..y+2 on
// layer z. A tile is free when nothing lies on it and at least one of its
// long sides (left or right) is open.

import { GROUPS, GROUP_IDS } from './faces.js';
import { shuffle } from './rng.js';

const overlapsY = (a, b) => Math.abs(a.y - b.y) < 2;
const overlapsXY = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

// Precompute, per tile, who sits on top / left / right of it. Free checks
// during play are then a few array lookups.
export function buildNeighbours(pos) {
  return pos.map((a) => {
    const above = [], left = [], right = [];
    pos.forEach((b, j) => {
      if (b === a) return;
      if (b.z === a.z + 1 && overlapsXY(a, b)) above.push(j);
      else if (b.z === a.z && overlapsY(a, b)) {
        if (b.x === a.x - 2) left.push(j);
        else if (b.x === a.x + 2) right.push(j);
      }
    });
    return { above, left, right };
  });
}

export function isFreeIn(nb, present, i) {
  const n = nb[i];
  if (n.above.some((j) => present[j])) return false;
  return !n.left.some((j) => present[j]) || !n.right.some((j) => present[j]);
}

// Deal faces onto positions so the board is always solvable: we "play the
// game backwards", repeatedly taking two free tiles off a full board and
// giving them a matching pair. Replaying that order clears the board.
// `groups` holds one group id per pair.
export function dealSolvable(pos, groups, rand, attempts = 300) {
  const nb = buildNeighbours(pos);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const present = pos.map(() => true);
    let left = pos.length;
    const order = [];
    while (left > 0) {
      const free = [];
      for (let i = 0; i < pos.length; i++) if (present[i] && isFreeIn(nb, present, i)) free.push(i);
      if (free.length < 2) break;
      // Prefer taking from higher layers first: this keeps stacks from
      // ending up as unclearable towers and lowers the retry rate a lot.
      free.sort((a, b) => pos[b].z - pos[a].z || rand() - 0.5);
      const topZ = pos[free[0]].z;
      const pool = rand() < 0.75 ? free.filter((i) => pos[i].z >= topZ - 1) : free;
      const src = pool.length >= 2 ? pool : free;
      const a = src.splice(Math.floor(rand() * src.length), 1)[0];
      const b = src.splice(Math.floor(rand() * src.length), 1)[0];
      present[a] = present[b] = false;
      left -= 2;
      order.push([a, b]);
    }
    if (left === 0) {
      const g = shuffle(groups.slice(), rand);
      const faces = new Array(pos.length);
      order.forEach(([a, b], k) => {
        const opts = shuffle(GROUPS[g[k]].slice(), rand);
        faces[a] = opts[0];
        faces[b] = opts[1 % opts.length];
      });
      return { faces, solvable: true, order };
    }
  }
  // Positions themselves can't be cleared (e.g. two tiles stacked). Deal
  // randomly; the game will tell the player there are no moves.
  const flat = [];
  for (const g of groups) { const o = GROUPS[g]; flat.push(o[0], o[1 % o.length]); }
  return { faces: shuffle(flat, rand), solvable: false };
}

export function pickGroups(pairCount, distinct, rand) {
  const chosen = shuffle(GROUP_IDS.slice(), rand).slice(0, Math.max(2, Math.min(distinct, GROUP_IDS.length)));
  const out = [];
  for (let i = 0; i < pairCount; i++) out.push(chosen[i % chosen.length]);
  return out;
}

export class Game {
  constructor(layout, faces) {
    this.layout = layout;
    this.pos = layout.tiles;
    this.faces = faces.slice();
    this.nb = buildNeighbours(this.pos);
    this.present = this.pos.map(() => true);
    this.history = []; // {type:'match', a, b} | {type:'shuffle', faces}
    this.remaining = this.pos.length;
  }

  static fromState(layout, s) {
    const g = new Game(layout, s.faces);
    g.present = s.present.slice();
    g.history = s.history.map((h) => ({ ...h }));
    g.remaining = g.present.filter(Boolean).length;
    return g;
  }

  toState() {
    return { faces: this.faces, present: this.present, history: this.history };
  }

  group(i) {
    const f = this.faces[i];
    return f[0] === 'f' ? 'F' : f[0] === 's' ? 'S' : f;
  }

  isFree(i) { return this.present[i] && isFreeIn(this.nb, this.present, i); }
  canMatch(a, b) { return a !== b && this.present[a] && this.present[b] && this.group(a) === this.group(b); }

  freeTiles() {
    const out = [];
    for (let i = 0; i < this.pos.length; i++) if (this.isFree(i)) out.push(i);
    return out;
  }

  matches() {
    const byGroup = new Map();
    for (const i of this.freeTiles()) {
      const g = this.group(i);
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g).push(i);
    }
    const pairs = [];
    for (const list of byGroup.values())
      for (let p = 0; p < list.length; p++)
        for (let q = p + 1; q < list.length; q++) pairs.push([list[p], list[q]]);
    return pairs;
  }

  match(a, b) {
    if (!this.isFree(a) || !this.isFree(b) || !this.canMatch(a, b)) return false;
    this.present[a] = this.present[b] = false;
    this.remaining -= 2;
    this.history.push({ type: 'match', a, b });
    return true;
  }

  undo() {
    const h = this.history.pop();
    if (!h) return null;
    if (h.type === 'match') {
      this.present[h.a] = this.present[h.b] = true;
      this.remaining += 2;
    } else if (h.type === 'shuffle') {
      this.faces = h.faces;
    }
    return h;
  }

  // Re-deal the remaining tiles so that the rest of the board is solvable.
  reshuffle(rand) {
    const idx = [];
    for (let i = 0; i < this.pos.length; i++) if (this.present[i]) idx.push(i);
    const counts = {};
    for (const i of idx) counts[this.group(i)] = (counts[this.group(i)] || 0) + 1;
    const groups = [];
    for (const [g, c] of Object.entries(counts)) for (let k = 0; k < c / 2; k++) groups.push(g);
    const sub = idx.map((i) => this.pos[i]);
    const { faces, solvable } = dealSolvable(sub, groups, rand, 400);
    this.history.push({ type: 'shuffle', faces: this.faces.slice() });
    const next = this.faces.slice();
    idx.forEach((i, k) => { next[i] = faces[k]; });
    this.faces = next;
    return solvable;
  }

  belowOf(i) {
    if (!this._below) {
      this._below = this.pos.map(() => []);
      this.nb.forEach((n, j) => n.above.forEach((k) => this._below[k].push(j)));
    }
    return this._below[i];
  }

  isWon() { return this.remaining === 0; }
  isStuck() { return this.remaining > 0 && this.matches().length === 0; }

  // Depth-first search for a winning line, with a node budget so it stays
  // fast on a phone. Returns the first move of a winning line, or null when
  // the budget runs out (caller then falls back to any legal move).
  solveFirstMove(budget = 4000, timeLimitMs = 300) {
    const seen = new Set();
    let nodes = 0;
    const present = this.present.slice();
    const nb = this.nb;
    const group = (i) => this.group(i);
    const key = () => present.map((p) => (p ? 1 : 0)).join('');
    const dfs = (left) => {
      if (left === 0) return [];
      if (++nodes > budget) return null;
      const k = key();
      if (seen.has(k)) return null;
      seen.add(k);
      const free = [];
      for (let i = 0; i < present.length; i++) if (present[i] && isFreeIn(nb, present, i)) free.push(i);
      const byG = new Map();
      for (const i of free) { const g = group(i); if (!byG.has(g)) byG.set(g, []); byG.get(g).push(i); }
      const total = new Map();
      for (let i = 0; i < present.length; i++) if (present[i]) total.set(group(i), (total.get(group(i)) || 0) + 1);
      let moves = [];
      let safe = null;
      for (const [g, list] of byG) {
        // Every remaining copy of this group is free: removing a pair can
        // never hurt (removals only ever free tiles), so no branching needed.
        if (list.length >= 2 && list.length === total.get(g)) { safe = [list[0], list[1]]; break; }
        for (let p = 0; p < list.length; p++)
          for (let q = p + 1; q < list.length; q++) moves.push([list[p], list[q]]);
      }
      if (safe) moves = [safe];
      else {
        // Prefer moves that free the most tiles, then higher layers.
        const score = ([a, b]) => {
          present[a] = present[b] = false;
          let freed = 0;
          for (const j of [...nb[a].left, ...nb[a].right, ...nb[b].left, ...nb[b].right, ...this.belowOf(a), ...this.belowOf(b)])
            if (present[j] && isFreeIn(nb, present, j)) freed++;
          present[a] = present[b] = true;
          return freed * 10 + this.pos[a].z + this.pos[b].z;
        };
        moves = moves.map((m) => [m[0], m[1], score(m)]).sort((m, n) => n[2] - m[2]);
      }
      for (const [a, b] of moves) {
        present[a] = present[b] = false;
        const r = dfs(left - 2);
        present[a] = present[b] = true;
        if (r) return [[a, b], ...r];
        if (nodes > budget) return null;
      }
      return null;
    };
    const line = dfs(this.remaining);
    if (line && line.length) return line[0];
    return this.playoutFirstMove(timeLimitMs);
  }

  // Randomised greedy playouts: cheap, and very good at finding a winning
  // line on big boards where exhaustive search gets lost.
  playoutFirstMove(timeLimitMs = 300) {
    const nb = this.nb, pos = this.pos;
    const end = Date.now() + timeLimitMs;
    const rand = Math.random;
    while (Date.now() < end) {
      const present = this.present.slice();
      let left = this.remaining, first = null;
      while (left > 0) {
        const byG = new Map(), total = new Map();
        for (let i = 0; i < present.length; i++) {
          if (!present[i]) continue;
          const g = this.group(i);
          total.set(g, (total.get(g) || 0) + 1);
          if (isFreeIn(nb, present, i)) { if (!byG.has(g)) byG.set(g, []); byG.get(g).push(i); }
        }
        let move = null;
        const options = [];
        for (const [g, list] of byG) {
          if (list.length < 2) continue;
          if (list.length === total.get(g)) { move = [list[0], list[1]]; break; }
          for (let p = 0; p < list.length; p++)
            for (let q = p + 1; q < list.length; q++) options.push([list[p], list[q]]);
        }
        if (!move) {
          if (!options.length) break;
          // bias towards higher tiles, with plenty of randomness
          options.sort((m, n) => pos[n[0]].z + pos[n[1]].z - pos[m[0]].z - pos[m[1]].z + (rand() - 0.5) * 3);
          move = options[Math.floor(Math.pow(rand(), 2) * options.length)];
        }
        present[move[0]] = present[move[1]] = false;
        left -= 2;
        if (!first) first = move;
      }
      if (left === 0) return first;
    }
    return null;
  }

  hint() {
    return this.solveFirstMove() || this.matches()[0] || null;
  }
}

// How forgiving is a deal? Play it many times picking uniformly random legal
// matches and return the share of games won. Easy deals forgive careless
// play (high rate); hard deals are full of traps (low rate).
export function rateDeal(pos, faces, rand, runs = 12) {
  const nb = buildNeighbours(pos);
  const group = (f) => (f[0] === 'f' ? 'F' : f[0] === 's' ? 'S' : f);
  const groups = faces.map(group);
  let wins = 0;
  for (let r = 0; r < runs; r++) {
    const present = pos.map(() => true);
    let left = pos.length;
    while (left > 0) {
      const byG = new Map();
      for (let i = 0; i < pos.length; i++) {
        if (present[i] && isFreeIn(nb, present, i)) {
          const g = groups[i];
          if (!byG.has(g)) byG.set(g, []);
          byG.get(g).push(i);
        }
      }
      const moves = [];
      for (const l of byG.values()) for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) moves.push([l[p], l[q]]);
      if (!moves.length) break;
      const [a, b] = moves[Math.floor(rand() * moves.length)];
      present[a] = present[b] = false;
      left -= 2;
    }
    if (left === 0) wins++;
  }
  return wins / runs;
}
