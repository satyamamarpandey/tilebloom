# Focus game module API (implementation contract)

Complements docs/DESIGN-v2.md §7.2. Each game lives in `www/js/games/<id>.js`:

```js
import { baseSpec, clamp, curve, trend, timeScale, firstLevelWith } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
export default {
  id, name, skill, icon: ICONS[id],
  help: { steps: [{ text, art(frame) }] },  // 1–3 how-to steps (DESIGN-v4 §4): text ≤ 60 chars, art(0|1) → 240×140 SVG
  feats: { key: 'line', … },               // every feature key build() can report → one "New:" line (§5.4)
  build(level, shift = 0, seed = null) -> spec,  // pure + deterministic: rand = mulberry32(hashString(seed ?? id + '-' + level)); JSON-serialisable
  buildDaily(dayKey) -> spec,              // Today's five (DESIGN-v5 §3.1): dailyOf(build, id, dayKey) from daily.js → { daily: true, untimed: true, day, seed }
  practice() -> spec,                      // an untimed round for the how-to and the warm-up: { practice: true, untimed: true, feats: [] }
  mount(stage, spec, api) -> { destroy(), debug, replay? },  // replay(): restart a memory game's show after help
};
```
Also export any pure helpers the unit tests need (e.g. `positions` in spin, `fits` in nextup) as named exports.
No `window`/`document` access at module top level (node --test imports these files).

`spec` must start from `baseSpec(id, level, shift)` = `{ id, level, shift, eff, below, d, t, ts, boss, tag, k }` and add
`feats` (the feature keys active at this level). Content is seeded by the real `level`; every difficulty knob reads
`eff`, `d`, `t`, `ts` (the effective level = level + shift, DESIGN-v4 §5.3). `boss` and `tag` follow the real level.
With no shift, `build(level)` is the plain curve the difficulty test checks; its measure must also be
non-decreasing in `shift`.

## api (given by the shell)
| member | meaning |
|---|---|
| `clock.now()` | game time in ms; 0 until play starts; frozen while paused/hidden. Use ONLY this for timing (no Date.now/setTimeout for game logic). |
| `onFrame(fn)` | fn(nowMs) is called every animation frame while playing (not while paused). |
| `onStart(fn)` | fn() when play begins (after the 1 s Ready overlay). |
| `setTimer(fraction, secondsLeft)` | HUD timer bar (1 = full). |
| `setLives(n)` / `setProgress(done, total)` / `setPrompt(html)` / `setScore(n)` | HUD. |
| `floater(text, kind)` | small floating "+1s" etc. near the timer; kind 'good'/'bad'. |
| `feedback('good' \| 'bad' \| 'soft', combo)` | sound + haptic for a correct/wrong action; `'soft'` is a miss that costs nothing (no combo reset, no flash). |
| `sound(name, arg)` | extra sfx: 'tick', 'switch', 'go'. |
| `reducedMotion` | boolean. |
| `hint({ label, icon, onUse })` | (5.0) registers the one bar button under the board, "Hint" or "Show again". `onUse()` returns false when it did nothing. The shell disables the button after each use; the game calls `.enable(true)` on the returned object to offer it again. A hinted pass earns at most 2 stars (DESIGN-v5 §5.5). `host`: an element of the game's own to hold the button (Letter Lock's bar, Mini Sudoku's bar beside Notes). |
| `hintUsed()` | how many hints this level used. |
| `finish({ passed, q, score, progress, stats: [[label, value]…], tip, near })` | end of session; call once. `near` (fail only): what was missing, e.g. "1 round to go"; shown as the "So close" line when progress ≥ 0.75. |

The game owns everything inside `stage` (a positioned, sized element; read its size with getBoundingClientRect
and listen to `resize` if needed). Use classes prefixed with the game id for CSS; put game CSS in
`www/css/games/<id>.css` (the shell links all of them).

## Trial games
Use `runTrials(stage, spec, api, opts)` from `./trials.js` (read its header comment). Spec must have `trials[]`
each with `answer`. Answer elements carry `data-v`. Default pad = 4 `.ans` buttons from `trial.options`.
Since 3.3: `opts.accept(trial, value)` decides what counts as right (Letter Drift accepts any valid anagram),
`opts.softMiss(trial, value, el)` returns true for a wrong value that costs no life, `opts.deadlineFor(trial)`
gives a trial its own deadline and `opts.onMiss(trial, root)` shows the answer after a slip. The runner reports
`near` on a fail. Since 5.0: `opts.missMs` sets how long the slip stays on screen (default 700 ms; Missing Piece
uses 2000 to name the broken rule).

## Puzzle games (5.0)
Mini Sudoku (`sudoku.js`, generator and solvers in `sudoku-gen.js`) has no trials: `spec.puzzles[]` holds
`{ givens, solution, diag }` (flat arrays, 0 = empty) and `spec.timeMs` is one clock for the level. `build` is
memoised. Its debug object has `solution(i)`, `cellEl(r, c)`, `padEl(n)`, `notesEl()`, `empties()`,
`grid()`, `given()`, `puzzle()`, `lives()` and `setTimeLeft(s)`.
One Path (`path.js`): `spec.boards[]` holds `{ g, dots, walls, sol }`; `valid(board, line)` checks a line and
`step(board, line, cell)` extends or trims it. Debug: `sol(i)`, `solution()`, `cellEl(i)`, `line()`, `board()`,
`msg()`, `undoEl()`, `againEl()`, `setTimeLeft(s)`.
Missing Piece (`piece.js`) is a trial game: each trial is `{ cells, hole, options, answer, rules, tier }` with
`cells[hole] = null`; `fits(trial, tile)`, `tileSvg(tile)`, `describe(tile)` and `slipWords(trial, i)` are pure.
Number Chain (`chain.js`) has its own loop: `spec.rounds[]` holds `{ start, steps, totals, answer, options, look,
chains, ask }`; `run(start, steps)` gives the running totals. Its handle offers `replay()` (Help during the show) and
debug `phase()`, `round()`, `step()`, `answer()`, `answerEl()`, `type(n)`, `cardEl(c)` and `lives()`.
Number Forge (`forge.js`): `spec.boards[]` holds `{ tiles, target, sol: [[i, op, j], …], useAll }`; `join(tiles, i,
op, j)` returns the new tiles (j becomes the result, i leaves) or null; `reachable` and `solve` search. Debug:
`sol(i)`, `solution()`, `tiles()`, `target()`, `tileEl(i)`, `opEl(op)`, `board()`, `msg()`, `setTimeLeft(s)`.

## Registry and lazy loading (5.0)
`games/index.js` lists the fifteen games in `GAME_META` order with metadata only (`id`, `name`, `skill`, `icon`,
`stage`). `loadGame(id)` imports the module (and, through it, the word lists) on first use and merges it into
the same entry; `isLoaded(id)`, `loadAll()` and `withGame(id, fn)` go with it. The shell loads before it builds or
mounts; `app.js` loads every game right after first paint and sets `window.__tilebloom.ready` (the e2e harness waits
for it). The service worker still precaches every module (`tests/sw.test.js`).

## Modes (5.0)
`state.mode` is `level` (campaign and free play), `daily` (Today's five, `buildDaily`), `practice` (`practice()`)
or `challenge` (a friend's link, DESIGN-v5 §6.9: `build(level, 0)`, three hearts, the sender's play style; the
result pays points only and moves no level).

## Adaptive pace (4.0)
The shell keeps `data.v3.pace[id] = { shift, fr, wr, last }` (progress.js `nextPace`, `rested`) and builds
`build(level, shift)`. Below effective level 1 (`spec.k > 1`) it scales every clock with `easeSpec(spec, k)`;
games never do that themselves. Second wind and per-game `ease` were removed in 4.0.

## Below level 1 and the safety ladder (5.0)
`spec.below` (0..7) is how far the position is under effective level 1; each game simplifies its content by it
(DESIGN-v5 §5.2, unit-tested in `tests/floor.test.js`). The shell adds `spec.bonus` (0, 1 or 2 extra hearts after
3 or 4+ misses in a row) and `spec.lives = 3 + bonus`; games with hearts start with `spec.lives` and compute their
quality from slips, so the extra hearts never raise the stars.

## Dev harness
`www/dev/play.html?game=<id>&level=<n>[&shift=<s>][&below=<b>]` mounts a game with a stub api (serve `www/` with any static server,
e.g. `npx http-server www -p 8080` or `python3 -m http.server -d www`). It shows HUD values as text and the
finish() result. Debug surface: `window.handle.debug`.
