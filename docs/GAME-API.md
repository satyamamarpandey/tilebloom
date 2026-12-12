# Focus game module API (implementation contract)

Complements docs/DESIGN-v2.md §7.2. Each game lives in `www/js/games/<id>.js`:

```js
import { baseSpec, clamp, curve, trend, timeScale, firstLevelWith } from '../progress.js';
import { mulberry32, hashString, shuffle } from '../rng.js';
import { ICONS } from '../icons.js';
export default {
  id, name, skill, icon: ICONS[id],
  rules: [...],          // 2–3 intro lines (spec §3/§4), may be a function (spec) => [...]
  goal: '3 stars: …',     // one line
  build(level) -> spec,  // pure + deterministic: rand = mulberry32(hashString(id + '-' + level)); JSON-serialisable
  ease(spec) -> spec,    // 3.3 second wind: a copy with every clock × 1.25 (usually `(s) => easeSpec(s)`)
  mount(stage, spec, api) -> { destroy(), debug },
};
```
Also export any pure helpers the unit tests need (e.g. `positions` in spin, `fits` in nextup) as named exports.
No `window`/`document` access at module top level (node --test imports these files).

`spec` must start from `baseSpec(id, level)` = `{ id, level, d, t, boss, tag, ts }` and add `news` (string|null: the
"New at this level" line, set only on the first level where a feature switches on, computed with `firstLevelWith`).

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
`near` on a fail.

## Second wind (3.3)
After two fails in a row on the same level (`data.v3.fails[id] = { level, n }`) the shell mounts `ease(build(level))`
instead of `build(level)`, shows "Extra time on this try" on the intro and caps `q` at 0.79 (2 stars). A pass
clears the entry. `build()` itself never changes.

## Dev harness
`www/dev/play.html?game=<id>&level=<n>` mounts a game with a stub api (serve `www/` with any static server,
e.g. `npx http-server www -p 8080` or `python3 -m http.server -d www`). It shows HUD values as text and the
finish() result. Debug surface: `window.handle.debug`.
