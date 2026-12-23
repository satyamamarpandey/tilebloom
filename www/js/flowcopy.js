// Results and stage words (DESIGN-v5 §2.6.6). Pure helpers: no DOM, so node tests can import them.

// The results title. r: { passed, mode, guesses, timeUp }; timed: played on the clock; livesOut: no life left.
export function resultTitle(r, { timed = true, livesOut = false } = {}) {
  if (r.passed) return r.mode !== 'daily' ? 'Level complete' : r.guesses ? `Solved in ${r.guesses}` : 'Puzzle complete';
  if (r.timeUp && timed) return 'Out of time';
  if (livesOut) return 'Out of lives';
  return 'Not this time';
}

// "4 of 5 rounds done" from the game's own count ({ done, of, unit }), or null.
export function progressWords(r) {
  const c = r && r.count;
  if (!c || !(c.of > 0)) return null;
  return `${c.done} of ${c.of} ${c.unit || 'rounds'} done`;
}

// #r-line: a short fixed line per case. s: { stars, misses (mistakes made, when the game counts them), eased }.
export function resultLine(r, s = {}) {
  if (r.passed) {
    if (r.hint) return 'Solved with a hint: 2 stars at most.';
    const stars = s.stars || 0, n = s.misses;
    if (n === 0) return 'No mistakes.';
    if (n > 1) return stars >= 3 ? `${n} mistakes.` : `${n} mistakes. Fewer mistakes earn more stars.`;
    if (stars >= 3) return n === 1 ? 'One mistake.' : 'No mistakes.';
    if (stars === 2 || n === 1) return 'One mistake. No mistakes earns 3 stars.';
    return 'You made it. Fewer mistakes earn more stars.';
  }
  if (s.eased) return 'The next try will be a little gentler.';
  const c = r.count;
  if (c && c.of > c.done) {
    const left = c.of - c.done;
    const unit = c.unit || 'rounds';
    const one = unit.endsWith('s') ? unit.slice(0, -1) : unit;
    return `${left === 1 ? `One more ${one}` : `${left} more ${unit}`} to go. Try once more?`;
  }
  return 'Try once more?';
}

// One new thing at most: a new game, else a trophy. A new rank shows on the rank row (DESIGN-v6 §6.9).
// outcome: { games: [{ id, name }], badges: [{ id, name } | id] } → { kind, id, name, sub } or null
export function bannerFor(outcome = {}) {
  const games = outcome.games || [];
  if (games.length) return { kind: 'game', id: games[0].id, name: games[0].name, sub: 'New game' };
  const b = (outcome.badges || [])[0];
  if (!b) return null;
  return typeof b === 'string' ? { kind: 'trophy', id: b, name: b, sub: 'New trophy' } : { kind: 'trophy', id: b.id, name: b.name || b.id, sub: 'New trophy' };
}

// The line under a phase title in play (DESIGN-v6 §6.6). null: this game has none; '': an empty line, so the
// board stays where it is when the title changes.
const HINTS = {
  glow: { Watch: 'Remember the lit tiles' },
  stones: { Watch: 'Remember the order', 'Watch: walk it back': 'Remember the order' },
  chain: { Watch: 'Keep the running total' },
};
export const phaseHint = (game, title) => (HINTS[game] ? HINTS[game][title] || '' : null);

// "Round 1 of 7": what a game counts
const COUNTS = { spin: 'Found', path: 'Board', forge: 'Board', sudoku: 'Board' };
export const countWord = (game) => COUNTS[game] || 'Round';
