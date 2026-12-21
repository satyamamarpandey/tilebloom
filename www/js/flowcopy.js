// Results and stage words (DESIGN-v5 §2.6.6). Pure helpers: no DOM, so node tests can import them.

// The results title. r: { passed, level, boss, mode, guesses, progress, timeUp }; timed: the Timed mode.
export function resultTitle(r, { timed = true } = {}) {
  if (r.mode === 'daily') return r.passed ? `Solved in ${r.guesses}` : 'Not this time';
  if (r.passed) return `Level ${r.level} done!`; // 5.2: a 10th level is "done" like any other
  if (r.timeUp && timed) return 'Time ran out';
  if ((r.progress || 0) >= 0.75) return 'So close!';
  return 'Not this time';
}

// "4 of 5 rounds done" from the game's own count ({ done, of, unit }), or null.
export function progressWords(r) {
  const c = r && r.count;
  if (!c || !(c.of > 0)) return null;
  return `${c.done} of ${c.of} ${c.unit || 'rounds'} done`;
}

// #r-line: exactly one sentence, fixed per case (§2.6.6).
export function resultLine(r, s = {}) {
  if (r.passed) {
    if (r.hint) return 'Solved with a hint: 2 stars at most.';
    const stars = s.stars || 0;
    if (stars >= 3) return 'No mistakes. Lovely.';
    if (stars === 2) return 'One mistake. No mistakes earns 3 stars.';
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

// One banner at most, in this order: a new game, a trophy, a rank (§2.6.6). The others go to More.
// outcome: { games: [{ id, name }], badges: [{ id, name } | id], rankUp: number }
export function bannerFor(outcome = {}) {
  const games = outcome.games || [];
  if (games.length) return { kind: 'game', id: games[0].id, text: `New game: ${games[0].name}` };
  const badges = outcome.badges || [];
  if (badges.length) {
    const b = badges[0];
    const name = typeof b === 'string' ? b : b.name || b.id;
    return { kind: 'trophy', id: typeof b === 'string' ? b : b.id, text: `New trophy: ${name}` };
  }
  if (outcome.rankUp) return { kind: 'rank', text: `New rank! Rank ${outcome.rankUp}` };
  return null;
}
