// Today's 5 puzzles (DESIGN-v5 §3.1, §3.5): five daily puzzles, the same for every player on a date,
// built on the device from the date. Pure: no DOM, no game modules (they import this file).
export const SLOTS = ['word', 'grid', 'path', 'forge', 'mix'];
export const SHORT = { word: 'Word', grid: 'Grid', path: 'Path', forge: 'Forge', mix: 'Mix' };
// the real game of each slot, and the one it uses until that game ships
const REAL = { word: 'vine', grid: 'sudoku', path: 'path', forge: 'forge' };
const FALLBACK = { grid: 'twin', path: 'nextup', forge: 'sum' };
// Today's Mix puzzle by weekday, Monday first; Sunday's Missing Piece falls back to Spin Hunt
export const MIX = ['spin', 'glow', 'stones', 'odd', 'ink', 'drift', 'piece'];
const MIX_FALLBACK = 'spin';
// The week climbs like a crossword week: Monday is friendly, Sunday is a fight.
export const DAILY_LEVEL = [4, 8, 12, 18, 26, 36, 48];
export const NAMES = {
  spin: 'Spin Hunt', glow: 'Glow Grid', vine: 'Letter Lock', sum: 'Math Rush', ink: 'Ink Clash', drift: 'Letter Drift',
  stones: 'Stepping Stones', odd: 'Odd Bloom', twin: 'Twin Turn', nextup: 'Next Up',
  sudoku: 'Mini Sudoku', path: 'One Path', piece: 'Missing Piece', chain: 'Number Chain', forge: 'Number Forge',
};
// the games that exist in this build (the new games add themselves as they ship)
export const SHIPPED = new Set(['spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'sudoku', 'path', 'piece', 'chain', 'forge']);
const shipped = (id) => SHIPPED.has(id);
export const POINTS = { solved: 20, perStar: 10, miss: 5, full: 50, word: 30 };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const weekday = (dayKey) => (new Date(dayKey + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
export const dailyLevel = (dayKey) => DAILY_LEVEL[weekday(dayKey)];
export const dailySeed = (dayKey, id) => `daily-${dayKey}-${id}`;
// The spec of a daily puzzle from a game's build(level, shift, seed): no pace shift. 5.1: on the clock
// like any level (the shell sets untimed only when the Play without a clock switch is on).
export function dailyOf(build, id, dayKey) {
  return { ...build(dailyLevel(dayKey), 0, dailySeed(dayKey, id)), daily: true, day: dayKey, seed: dailySeed(dayKey, id) };
}

export function slotGame(slot, dayKey, have = shipped) {
  if (slot === 'mix') { const id = MIX[weekday(dayKey)]; return have(id) ? id : MIX_FALLBACK; }
  const id = REAL[slot];
  return have(id) ? id : FALLBACK[slot];
}
// 5.2 (DESIGN-v5.2 §2.3): every slot is called by its game's own name
export const slotTitle = (slot, game) => NAMES[game] || game;
export function setFor(dayKey, have = shipped) {
  return SLOTS.map((slot) => { const game = slotGame(slot, dayKey, have); return { slot, game, title: slotTitle(slot, game) }; });
}

// data.v3.daily for the day: slots reset when the date changes; the log keeps 400 days.
export function ensure(data, dayKey) {
  const v3 = (data.v3 = data.v3 || {});
  const d = (v3.daily = { day: null, slots: {}, log: {}, full: 0, ...(v3.daily || {}) });
  d.log = { ...(d.log || {}) };
  if (d.day !== dayKey) { d.day = dayKey; d.slots = {}; d.fullDay = null; }
  d.slots = { ...(d.slots || {}) };
  return d;
}
// Word of the day stars: 3 in 1–3 guesses, 2 in 4–5, 1 in 6.
export const wordStars = (n) => (n <= 3 ? 3 : n <= 5 ? 2 : 1);
const wordState = (data, dayKey) => {
  const w = ((data.v3 || {}).word) || {};
  return w.day === dayKey ? w : { guesses: [], done: false, won: false };
};

// → [{ slot, game, title, state: 'new' | 'play' | 'done', won, stars, tries, second, guesses }]
export function view(data, dayKey, have = shipped) {
  const d = ((data.v3 || {}).daily) || {};
  const slots = d.day === dayKey ? d.slots || {} : {};
  return setFor(dayKey, have).map((r) => {
    const s = slots[r.slot] || {};
    if (r.slot === 'word') {
      const w = wordState(data, dayKey);
      const n = (w.guesses || []).length;
      const state = w.done ? 'done' : n ? 'play' : 'new';
      return { ...r, state, won: !!w.won, stars: w.done && w.won ? wordStars(n) : 0, tries: w.done ? 1 : 0, second: false, guesses: n };
    }
    const state = s.done ? 'done' : s.tries ? 'play' : 'new';
    return { ...r, state, won: !!s.won, stars: s.stars || 0, tries: s.tries || 0, second: !!s.second };
  });
}
export const left = (rows) => rows.filter((r) => r.state !== 'done').length;
export const nextRow = (rows) => rows.find((r) => r.state !== 'done') || null;
// A miss earns a second try, except for Word of the day (its answer is shown after a miss).
export const secondTryOpen = (row) => !!row && row.slot !== 'word' && row.state === 'play' && row.tries === 1;

// Records a finished attempt → { points, bonus, stars, second, done, allDone, firstFull }.
// result: { passed, stars (0..3, before the cap), guesses (Word of the day) }
export function finish(data, dayKey, slot, result) {
  const d = ensure(data, dayKey);
  const s = { tries: 0, done: false, won: false, stars: 0, ...(d.slots[slot] || {}) };
  const passed = !!result.passed;
  let stars, points, second = false;
  if (slot === 'word') {
    s.tries = 1;
    stars = passed ? wordStars(result.guesses || 6) : 0;
    points = passed ? POINTS.word : POINTS.miss;
    s.done = true;
  } else {
    s.tries = Math.min(2, (s.tries || 0) + 1);
    second = s.tries === 2;
    stars = passed ? Math.max(1, Math.min(second ? 2 : 3, result.stars || 0)) : 0;
    points = passed ? POINTS.solved + POINTS.perStar * stars : POINTS.miss;
    s.done = passed || second;
  }
  s.won = passed;
  s.stars = stars;
  s.second = second && passed;
  d.slots[slot] = s;
  d.log[dayKey] = SLOTS.map((k) => { const x = d.slots[k]; return !x || !x.tries ? '-' : x.won ? String(x.stars) : '0'; }).join('');
  for (const k of Object.keys(d.log)) if ((Date.parse(dayKey) - Date.parse(k)) / 86400000 > 400) delete d.log[k];
  const allDone = SLOTS.every((k) => d.slots[k] && d.slots[k].done);
  const full = SLOTS.every((k) => d.slots[k] && d.slots[k].won);
  let firstFull = false, bonus = 0;
  if (full && d.fullDay !== dayKey) { d.fullDay = dayKey; d.full = (d.full || 0) + 1; firstFull = true; bonus = POINTS.full; }
  return { points, bonus, stars, second, done: s.done, allDone, firstFull };
}

// §3.5: text only, no letters and no numbers from any puzzle. The caller adds the store link.
// The share card's rows (DESIGN-v5 §6.8, sharecard.layout('daily')): one per puzzle.
export function cardInfo(data, dayKey, have = shipped) {
  const rows = view(data, dayKey, have);
  return {
    day: dayKey,
    solved: rows.filter((r) => r.state === 'done' && r.won).length,
    rows: rows.map((r) => ({ label: r.title, stars: r.won ? r.stars : 0, state: r.state, won: r.won, tries: r.tries })),
  };
}
export function shareText(data, dayKey, streak = 0, have = shipped) {
  const rows = view(data, dayKey, have);
  const dt = new Date(dayKey + 'T12:00:00Z');
  const solved = rows.filter((r) => r.state === 'done' && r.won).length;
  const stars = rows.reduce((a, r) => a + (r.won ? r.stars : 0), 0);
  const cell = (r) => {
    if (r.slot === 'word') return `${r.title} ${r.state === 'done' ? (r.won ? `${r.guesses}/6` : '✕') : '–'}`;
    if (!r.tries) return `${r.title} –`;
    if (!r.won) return `${r.title} ✕`;
    return `${r.title} ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}${r.second ? '↻' : ''}`;
  };
  // 5.2: the puzzles go by their games' names, one to a line (DESIGN-v5.2 §2.3)
  const lines = [`Brain Games · Today's 5 puzzles · ${dt.getUTCDate()} ${MON[dt.getUTCMonth()]}`, `${solved} of 5 solved · ${stars} star${stars === 1 ? '' : 's'}`, ...rows.map(cell)];
  if (streak >= 2) lines.push(`${streak} days in a row`);
  return lines.join('\n');
}
