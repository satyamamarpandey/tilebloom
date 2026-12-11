# Tilebloom v2 design spec

Status: ready to implement. Every decision below is final unless marked *tunable* (a constant
that lives in a `TUNING` object so it can be adjusted after playtesting without code changes).

Terms used throughout: **game** = one of the mini-games; **level** = a numbered, seeded stage of a
game; **session** = one play of one level (20 to 90 seconds); **workout** = today's set of 3 sessions.

---

## 1. Positioning and core loop

**Positioning line (store, hub subtitle):** "Tilebloom: daily focus training. Short games for
attention, memory and quick thinking. Calm, offline, ad-free."

**Copy rules.** Allowed: "train focus", "sharpen attention", "practice", "your best". Forbidden
anywhere in UI or store text: IQ, intelligence, smarter, brain age, cure, treat, improve memory
loss, any medical or percentile claim. The Focus Score caption is always: "Reflects your play in
Tilebloom only."

### 1.1 The daily loop

1. **Open the app → hub.** The first card is "Today's Focus Workout": 3 games, about 4 minutes.
2. **Play the 3 sessions.** Each is intro (one tap) → play → results. Results always lead with a
   single primary button to the next thing.
3. **Workout complete screen.** Streak goes up, bonus XP, Focus Score change, tomorrow's teaser.
4. **Free play.** Any unlocked game from the hub grid, or Mahjong, at the player's own level.

A workout slot is ticked when its session *ends*, pass or fail. Completion counts, not perfection.

### 1.2 Workout composition (deterministic per day, frozen per player)

- Eligible games: `spin, glow, sum, ink, odd, nextup` that are unlocked. Never Mahjong or Zen Hunt.
- Built the first time the hub is shown on a calendar day (local time, `todayKey()`), then stored
  in `data.workout` so later unlocks do not change it.
- Slot 1: the eligible game whose skill has the lowest skill score (ties: skill order Attention,
  Memory, Speed, Flexibility, Logic; then game order above).
- Slots 2 and 3: `shuffle(remaining eligible, mulberry32(hashString('workout-' + day)))`, taking the
  first games whose skill differs from the slots already chosen; if fewer than 3 skills are
  available, fill with the next games in the shuffled order.
- Each slot plays that game's current level (`data.games[id].level`) at the moment the slot starts.

### 1.3 Retention mechanics (no notifications, nothing punitive)

| Mechanic | Rule | Where shown |
|---|---|---|
| Streak | +1 on the day a workout is completed. See 2.6 for exact transitions. | Hub header chip, workout card, workout-complete screen, stats calendar |
| Rain check | Earn 1 every 7th streak day, hold max 2. Auto-spent per missed day to keep the streak. | Workout card ("1 rain check saved"), calendar (snowflake marker) |
| Streak milestones | Days 3, 7, 14, 30, 60, 100: bonus XP = 10 × days, confetti. | Workout-complete screen |
| Focus Score | 0 to 1000, per skill and overall, never decreases (2.5). | Hub strip, results, stats |
| Personal bests | Best score per level; "New best" badge. | Results, intro |
| Near-miss tip | When stars < 3, one line saying exactly what 3 stars needed. | Results |
| "New at this level" | One line when a level introduces a new twist. | Intro |
| Next unlock | Always exactly one "next unlock" line. | Hub (under level ring), results |
| Welcome back | If the streak broke: "Welcome back. A new streak starts today." No guilt copy. | Workout card |
| Tomorrow teaser | After the workout: "New workout in 5 h 12 min" (time to local midnight). | Workout card, workout-complete screen |

---

## 2. Progression system (shared)

### 2.1 Difficulty curve

Implemented once in `www/js/progress.js` and used by all six new games. Mahjong has its own
`difficulty(n)` in `levels.js` (see 2.1.1).

**3.1.0: every level is harder than the one before.** The original curve added a sawtooth
(`SAW = [0, .02, .04, .06, −.04, .03, .05, .07, −.02, .10]`) with "breather" levels; one level in
three ended up easier than its predecessor, and the curve went flat past level 100. It is now:

```js
export const trend = (n) => 0.05 + 0.85 * (1 - Math.exp(-(n - 1) / 45));   // 0.05 → 0.90, monotone
export const ramp  = (n) => 0.10 * Math.min(1, (n - 1) / 199);              // +0.10 over levels 1..200
export const curve = (n) => Math.max(0, Math.min(1, trend(n) + ramp(n)));  // strictly increasing
export const late  = (n) => Math.min(1, Math.max(0, n - 150) / 850);        // 0 until 150, 1 at 1000
export const timeScale = (n) => 1 - 0.2 * late(n);
export const levelTag = (n) => n % 10 === 0 ? 'Boss' : '';
```

- `d = curve(n)` (strictly increasing) drives **magnitudes**: counts, speeds, time limits.
- `t = trend(n)` (monotone) drives **features**: a twist that has appeared never disappears.
- `timeScale(n)` multiplies every time budget in every game, so levels keep tightening after the
  curve flattens (up to 20% less time by level 1000). Levels are endless.
- Reference values: `t(1)=.05, t(10)=.20, t(20)=.34, t(30)=.45, t(50)=.61, t(100)=.81, t(200)=.89`;
  `d(1)=.05, d(10)=.21, d(25)=.41, d(50)=.64, d(100)=.86, d(150)=.94, d(200)=.99`.
- Boss levels (every 10th): longer (more rounds / trials / targets, see each game), red "Boss" badge
  on intro and map, XP × 1.5 on a pass. A boss is a spike: harder than the level before it; the
  level after it is compared with the level before the boss. No breathers.
- `tests/difficulty.test.js` checks, per game, a difficulty measure read from `build(n)` (work to
  do per unit of time) that never drops and rises at least every 2–3 levels over 1..200.

### 2.1.1 Mahjong curve (3.1.0)

`levels.js`: `trend(n) = 0.82·(1 − e^(−(n−1)/130))` (0 at level 1, .26 at 50, .44 at 100, .64 at 200,
.80 at 500), `difficulty(n) = trend(n) + (boss ? 0.05 : 0)`. Planned board size
`levelTiles(n) = even(32 + 118·d)`: level 1 is the 32-tile Sprout, level 50 ~64 tiles, level 100
~84, level 200 ~108. A named board is used when one is 0..6 tiles over the plan, otherwise (and
every third level from 6) a generated board trimmed to exactly the planned size. Designs
`round(10 + 26·d)`, wanted random-play win rate `0.95 − 1.05·d`. This replaced the sawtooth
(`0.22 + …` plus `SAW`), whose level 1 was already a 68-tile board; the 2,000 levels are no longer
byte-identical to 3.0.

Every game's `build(level)` uses `rand = mulberry32(hashString(id + '-' + level))` and nothing
else random, and returns a JSON-serialisable spec containing the full content of the level (all
trials, positions, answers). Level N is therefore always identical.

### 2.2 Stars

Every session ends with `{ passed, q, score, progress }` where `q` in [0,1] is a game-defined
quality (formulas in sections 3 and 4) and `progress` in [0,1] is how far a failed run got.

| Stars | Rule |
|---|---|
| 0 | not passed |
| 1 | passed |
| 2 | passed and `q ≥ 0.5` |
| 3 | passed and `q ≥ 0.8` |

Mahjong and Zen Hunt keep their existing star rules; for score purposes their `q` is
`{1: 0.4, 2: 0.7, 3: 1.0}[stars]`.

### 2.3 Level unlocks inside a game

Level `n + 1` unlocks when level `n` is passed (1 star is enough, bosses included). Any unlocked
level can be replayed from the level map. There are no star gates.

### 2.4 XP and player level

| Event | XP |
|---|---|
| New game, pass | `20 + 10·stars + round(40·d)`; × 1.5 if boss; + 15 if first clear of that level |
| New game, fail | `5 + round(15·progress)` |
| Replay of a level already held at 3 stars | the above × 0.25 (rounded) |
| Mahjong level win | `30 + 10·stars + round(40·difficulty(n))`; first-clear and boss rules as above |
| Mahjong free board or daily win | 30 |
| Zen Hunt win | `15 + 5·stars` |
| Workout completed | `50 + 5·min(streak, 10)` |
| Streak milestone | `10 × days` |

Player level `L` needs `xpForLevel(L) = 20·(L−1)·(L+3)` total XP (100, 240, 420, 640, ... 2340 at
L10, 8740 at L20). The level-up step is `100 + 40·(L−1)`. A perfect first workout yields about 255
XP, so a new player reaches level 3 on day one.

Rank title under the level ring: Seedling (1–4), Sprout (5–9), Bud (10–14), Bloom (15–24),
Garden (25–39), Grove (40+).

### 2.5 Focus Score

- Session performance: pass `perf = round(1000 · d · (0.5 + 0.5·q))`; fail
  `perf = round(1000 · d · 0.4 · progress)`. For Mahjong `d = difficulty(n)` from `levels.js`.
- Game rating = mean of the 3 highest `perf` values, one per distinct level, missing entries = 0.
  Stored as `games[id].top` (max 3 `{n, p}` entries, sorted by `p` descending).
- Skill score = mean of the ratings of that skill's games, unplayed or locked games = 0.

| Skill | Key | Games | Colour token | Icon |
|---|---|---|---|---|
| Attention | `attention` | Spin Hunt, Odd Bloom | `--sk-attention` | eye |
| Memory | `memory` | Glow Grid | `--sk-memory` | grid |
| Speed | `speed` | Sum Sprint | `--sk-speed` | bolt |
| Flexibility | `flex` | Ink Clash | `--sk-flex` | swap arrows |
| Logic | `logic` | Mahjong, Next Up | `--sk-logic` | nodes |

- Focus Score = round(mean of the 5 skill scores), 0 to 1000. It can only rise. Zen Hunt, free
  boards and the daily board give XP only.
- `data.focusLog[day]` records the overall score at the end of each day played (kept 90 days).

### 2.6 Streak transitions

On workout completion for day `D` (`streak = data.streak`):

```
if streak.last === D: nothing
gap = daysBetween(streak.last, D)          // Infinity when last is null; ≤ 0 (clock moved back) is treated as 1
if gap === 1:                     count += 1
else if gap - 1 <= freezes:       freezes -= gap - 1; mark each missed day as 2; count += 1
else:                             count = 1
last = D; days[D] = 1; best = max(best, count)
if count % 7 === 0: freezes = min(2, freezes + 1)
```

Displayed streak = `count` when `daysBetween(last, today) − 1 ≤ freezes` (or last is today), else 0.

### 2.7 Unlock ladder (there is always a next goal)

| Player level | Unlock |
|---|---|
| 1 | Mahjong, Zen Hunt, Spin Hunt, Glow Grid, Sum Sprint, themes Jade and Night |
| 2 | Ink Clash |
| 3 | Odd Bloom |
| 4 | Next Up |
| 5 / 7 / 9 / 12 / 15 / 20 | Themes Lavender / Sunset / Ocean / Sakura / Ink & Paper / Imperial Gold |
| every 5 | New rank title |

Themes also keep their existing Mahjong-level unlock: a theme is available when
`data.level >= theme.unlock || playerLevel >= theme.plv`. Add `plv` to `THEMES` in `levels.js`
(`jade 1, night 1, lavender 5, sunset 7, ocean 9, sakura 12, ink 15, gold 20`). The settings
option label for a locked theme reads `Lavender (Mahjong 15 or level 5)`.

`nextUnlock(playerLevel)` returns the first row above the player's level; after level 20 it
returns the next rank title, then "Level N+1".

---

## 3. Spin Hunt (Number Hunt v2, the flagship)

**id** `spin` · **skill** Attention · **rules shown on intro:**
1. "Tap the numbers in order: 1, 2, 3 ..."
2. "The board spins. Beat the clock."
3. (from the level ghosts first appear) "Hollow tokens are decoys. Only solid ones count."

### 3.1 Board geometry

- SVG, `viewBox="-100 -100 200 200"`, rendered as a square of side
  `S = min(stageWidth, stageHeight, 560px)`. The stage has 6 px padding, so on a 320 px phone
  `S = 308 px` and 1 unit = 1.54 px. The layout must guarantee `S ≥ 300 px` (in phone landscape the
  HUD moves to a side column, see 5.5).
- Background disc radius 96. Tokens sit on **37 fixed slots**: 1 centre slot, ring 1 at radius 27
  with 6 slots, ring 2 at radius 54 with 12 slots, ring 3 at radius 81 with 18 slots. Slots are
  evenly spaced; each ring has a seeded phase offset.
- Minimum centre distance between any two slots is 27 units (41.6 px at 320 px), and it stays
  ≥ 27 while rings counter-rotate because adjacent rings are 27 units apart radially. This is the
  no-overlap guarantee; there is no jitter.
- Token visual: circle radius 11.5, number font-size 12 units, weight 800, `text-anchor="middle"`,
  `dominant-baseline="central"`. Hit radius 13.5 units (≥ 40 px diameter).
- Placement: `slots = shuffle([0..36], rand).slice(0, tokenCount)`; real numbers 1..N and ghosts
  are assigned to those slots in shuffled order.

### 3.2 Parameters by level

`d = curve(n)`, `t = trend(n)`. Magnitudes:

| Parameter | Formula | d = .05 (L1) | d = .30 | d = .60 | d = 1 |
|---|---|---|---|---|---|
| Targets `N` | `round(6 + 19·d)` | 7 | 12 | 17 | 25 |
| Base speed `ω` (deg/s) | `18 + 30·d` (3.1.0; was `8 + 37·d`) | 19.5 (18 s a turn) | 27 | 36 | 48 (7.5 s a turn) |
| Time limit (s) | `(3 + N·(2.8 − 1.1·d)) · timeScale(n)` | 22 | 33 | 39 | 46 |
| Ghost decoys | `t < 0.45 ? 0 : round((t − 0.45)·20)` | 0 | 0 | 3 (L50) | 9 (t = .90) |

`N + ghosts ≤ 34 ≤ 37` always. Direction sign of `ω` is `+` (clockwise) on odd levels, `−` on even.

Features (switched on by `t`, permanent once on; "first level" is where the intro shows the
"New at this level" line):

| `t ≥` | First level | Feature | Intro line |
|---|---|---|---|
| 0.05 | 1 | Rigid spin: all rings share `ω`. Digits stay upright. | — |
| 0.25 | 14 | Ring 2 counter-rotates (`−ω`). | "The middle ring spins the other way." |
| 0.30 | 17 | Token fills use 4 colours at random. Colour means nothing. | "Colours are just noise. Ignore them." |
| 0.35 | 21 | Tumbling digits: digits rotate with their ring, each token with a seeded base angle. Every number gets an underline bar so 6/9, 16/91, 68/89 stay readable. | "Numbers tumble now. The underline marks the bottom." |
| 0.45 | 30 | Ghost decoys: hollow, dashed-outline copies of real numbers (numbers chosen by `rand` from 1..N). | "Hollow tokens are decoys." |
| 0.50 | 35 | Sway: rotation reverses every 6 s. | "The board changes direction." |
| 0.60 | 48 | Three speeds: ring 1 `+1.3ω`, ring 2 `−ω`, ring 3 `+0.7ω`. | "Every ring has its own speed." |
| 0.75 | 80 | Mirror flip every 9 s (board mirrors left-right in 400 ms; digits stay readable). | "The board flips. Stay sharp." |

"First level" is computed, not hard-coded: `firstLevelWith(th) = min n : trend(n) ≥ th`.
The centre token never moves.

### 3.3 Motion model (closed form, pausable, testable)

`T` = game-clock seconds since "Go" (stops while paused or hidden). Ring `k` angle:

```
g(T)   = sway ? 6·(1 − |((T/6) mod 2) − 1|) : T          // triangle wave: forward 6 s, back 6 s
θk(T)  = phaseK + signK · mulK · ω · g(T)
flip   = floor(T / 9) mod 2          // only when the flip feature is on
```

- The motion uses its own clock (game-clock seconds since "Go", paused with the game). In coach
  mode the countdown waits for the first correct tap but the board already turns.
- **Reduced motion** (setting or `prefers-reduced-motion`): the rings still turn continuously (the
  turning *is* the game; 3.0's "slow snap" left the board frozen most of the time and read as
  broken). Reduced motion only turns the flip into a 300 ms cross-fade and drops the pop, shake
  and coach-pulse animations.
- Token position in board units: `(rk·cos(θk + aSlot), rk·sin(θk + aSlot))`, with `x → −x` when
  `flip = 1`.

### 3.4 Rendering and hit-testing

- DOM: `<svg id="spin-svg">` → `<g class="board">` (flip transform) → one `<g class="ring">` per
  ring (transform `rotate(θk)`) → per token `<g class="tok" data-i transform="translate(x y)">` →
  `<g class="glyph">` containing `<circle>`, `<text>` and the underline `<rect>` (10 × 1.4 units
  at y = +7.5).
- A single `requestAnimationFrame` loop writes `transform` **attributes** (not CSS transforms, to
  avoid SVG `transform-origin` differences on Safari 15): 3 ring rotations per frame, plus
  `rotate(−θk)` on each glyph while digits are upright, or the fixed base angle when tumbling.
  During a flip the board gets `scale(fx 1)` with `fx` animated 1 → −1 and each glyph gets
  `scale(−1 1)` from the midpoint on, so digits are never mirrored at rest.
- **Hit-testing is mathematical, not DOM-based.** One `pointerdown` listener on the SVG converts
  the pointer to board units from `getBoundingClientRect()`
  (`u = (clientX − left)/width·200 − 100`), computes every live token's current position from the
  motion model, and picks the nearest centre within 13.5 units. No hit → ignored (no penalty).
  Taps during the 400 ms flip animation are ignored. `touch-action: none` on the SVG.
- Found tokens drop to 25% opacity and no longer take hits. Solid token: filled `--paper` with
  dark text. Ghost: transparent fill, 1.6-unit dashed stroke, text in `--ink`. The difference is
  shape, never colour.

### 3.5 Rules

- HUD prompt: "Find **k**" (`#p-target`). Timer bar counts down from the time limit.
- Correct tap: token dims, rising pitch `sfx.good(combo)`, light haptic, +score.
- **Time bonus:** every 5th consecutive correct tap adds +1.0 s (never above the starting limit),
  with a "+1s" floater on the timer.
- **Wrong tap** (wrong number or ghost): −2.0 s, combo resets, token shakes 300 ms, red flash on
  the timer bar, `sfx.bad`, error haptic. Already-found tokens are inert.
- No lives and no hints. Time is the only resource.
- **Pass:** all N found before time reaches 0. **Fail:** time reaches 0; `progress = found / N`.
  Results title "Time's up", primary button "Try again" (same level, same layout).
- `q = 0.7·clamp(timeLeft / limit / 0.35, 0, 1) + 0.3·N/(N + wrongTaps)`. So 3 stars ≈ no slips
  with ≥ 25% of the time left.
- `score = max(0, round((60·found + 25·secondsLeft·passed − 30·wrongTaps) · (1 + d)))`.
- Tip on results when stars < 3: "3 stars needs about X s left with no slips. You had Y s."
- Boss levels: N + 2 targets (capped at 25), same per-item time.
- Start: board is hidden behind a 1 s "Ready" overlay; the clock starts when it lifts. Pausing
  hides the board behind the pause sheet.

### 3.6 Classic mode

The existing untimed hexagon mode, renamed **Zen Hunt** in the UI. (3.1.0: the board holds
`huntTarget(n) = min(240, round(30 + 150·(1 − e^(−(n−1)/25)) + 0.1·(n−1)))` numbers: 30 at level 1,
76 at 10, 125 at 25, 164 at 50, 187 at 100, then +1 per 10 levels, whatever the shape; before, the
count depended on the shape and stopped growing at level 9. A zoomed board shows a pan hint.) Same
`#hunt` screen, same ids, same `hunt.js`, same `data.hunt`. It is opened by `#btn-hunt` in the
hub's "Unwind" row. Only change: on a win it also grants XP (2.4) and the modal body gains a
"+N XP" line.

---

## 4. The other games

Four of the five use one shared **trial runner** (`games/trials.js`), which is why this set has
the best fun-to-code ratio: each of those games is a generator plus a small renderer.

### 4.0 Shared trial runner (Ink Clash, Sum Sprint, Odd Bloom, Next Up)

- A level is a fixed list of trials, fully generated in `build()`. One trial is on screen at a time.
- Each trial has a deadline `D` (per game below, already multiplied by `timeScale`). The HUD timer
  bar shows the current trial's remaining time.
- **3 lives.** A wrong answer or a timeout costs one life, shows the correct answer for 700 ms,
  resets the combo. A correct answer shows a 350 ms confirmation. The deadline clock is stopped
  during feedback.
- **Pass:** finish all trials with at least 1 life. **Fail:** lives reach 0;
  `progress = trialsCompleted / total`. Title "Out of lives".
- Trial score: `round((10 + 10·(1 − rt/D)) · (1 + 0.1·min(combo, 10)) · (1 + d))`.
- `q = 0.5·livesLeft/3 + 0.5·clamp((1 − meanRT/D) / 0.45, 0, 1)` (meanRT over correct trials).
  3 stars = no mistakes and a mean answer time under 73% of the deadline.
- Tip when stars < 3: either "3 stars needs a clean run" or "3 stars needs answers about X s faster."
- Screen layout: stimulus in the upper part of the stage (`.stim`), answer pad at the bottom
  (`.pad`) inside thumb reach. Phone landscape: stimulus left, pad right.
- Answer buttons are `<button class="ans" data-v="...">`, min height 56 px.

### 4.1 Glow Grid

**id** `glow` · **skill** Memory · bespoke (not the trial runner).

- **Rules:** "Some tiles light up. Remember them." / "When they go dark, tap every tile that was
  lit." / "Three slips and the level ends."
- **Layout:** a square `g × g` grid of rounded tiles (`.cell[data-i]`) centred in the stage, 6 px
  gaps, side `min(stage, 480px)`. On 320 px the 6 × 6 grid gives 46 px tiles.
- **Input:** tap tiles in any order.
- **Rounds:** 5 per level (7 on boss). Round cell counts are `[k−1, k, k, k, k+1]` (boss:
  `[k−1, k, k, k, k, k+1, k+1]`), minimum 2.

| Parameter | Formula |
|---|---|
| Grid `g` | `t < 0.20 → 3`, `t < 0.40 → 4`, `t < 0.65 → 5`, else 6 (first levels 1, 10, 25, 57) |
| Cells per round | `roundCounts(d, g, rounds)` (3.1.0): level total `S = round(rounds·(2.6 + 8·d))` spread over the rounds, shape `[k−1, k…k, k+1]` with `k = clamp(floor(S/rounds), 3, maxCells(g))`, the rest added to later rounds; `maxCells = 4` on 3 × 3 (else `floor(0.4·g²)`), at most `maxCells + 1` per round. The old cap held levels 1–9 at the same 15 cells. |
| Show time (ms) | `500 + cells·(220 − 100·d)` |
| Recall time (s) | `(2 + 1.2·cells) · timeScale(n)` shown on the HUD timer bar |
| Turn (`t ≥ 0.55`, level 41) | After the tiles go dark the grid rotates 90° (seeded direction, 500 ms) before recall. Reduced motion: instant swap plus a curved-arrow badge for 600 ms. |
| Flicker (`t ≥ 0.75`, level 80) | After the pattern hides, 2 other tiles show a hollow outline for 250 ms. They are not part of the pattern. |

- **Feedback:** correct tile fills with `--good` and a check mark; wrong tile shows `--bad` and a
  cross, costs a life. A recall timeout costs a life and ends the round (missed tiles revealed for
  700 ms). A round ends when all its cells are found.
- **Pass:** all rounds finished with ≥ 1 life. **Fail:** 0 lives; `progress = roundsDone / rounds`.
- `q = 0.5·livesLeft/3 + 0.5·perfectRounds/rounds`. 3 stars = flawless.
- Score: `round(10·(1 + d))` per correct tile, +20 per perfect round.
- Session length: 40 to 70 s.

### 4.2 Ink Clash

**id** `ink` · **skill** Flexibility · trial runner.

- **Rules:** "A colour word appears in coloured ink." / "Follow the rule card: tap the INK colour,
  or tap what the WORD says." / "The rule can change. Three slips and the level ends."
- **Layout:** rule card on top (`#ink-rule`: droplet icon + "INK", or "Aa" icon + "WORD"); stimulus
  card (`.stim`, dark `#161a24`, word at 44 px weight 900); pad of colour buttons, each a filled
  swatch with its name in white text with a dark outline. The stimulus card has rounded corners
  under the INK rule and a dashed square border under the WORD rule (non-colour rule cue). A rule
  change plays a 200 ms card flip and `sfx.switch`.
- **Palette (colourblind-safe, Okabe–Ito):** BLUE `#56B4E9`, ORANGE `#E69F00`, PINK `#CC79A7`,
  WHITE `#FFFFFF`, GREEN `#009E73`, introduced in that order.

| Parameter | Formula |
|---|---|
| Colours | `t < 0.30 → 3`, `t < 0.60 → 4`, else 5 |
| Trials | 20 (boss 25) |
| Deadline `D` (ms) | `(3000 − 1300·d) · timeScale(n)` (3.1.0; `1700·d` hit a 1.3 s wall by level 200) |
| Incongruent share | each trial is incongruent with probability `0.5 + 0.4·d` |
| Rule | `t < 0.30`: always INK. Otherwise trial 1 is INK and each later trial switches rule with probability `0.15 + 0.35·d` (first level 17) |
| Button order | fixed per level; reshuffled every trial when `t ≥ 0.70` (first level 67) |

- Trial spec: `{ word, ink, rule, buttons[], answer }`, `answer = rule === 'ink' ? ink : word`.
- Session length: 30 to 50 s.

### 4.3 Sum Sprint

**id** `sum` · **skill** Speed · trial runner.

- **Rules:** "Solve the sum." / "Tap the right answer before the bar runs out." / "Three slips and
  the level ends."
- **Layout:** expression in a paper card (`.stim`, 40 px tabular digits, e.g. `17 + 8 = ?`); pad is
  a 2 × 2 grid of 4 answer buttons.

| Tier | `t` range | First level | Problem forms |
|---|---|---|---|
| 1 | < 0.15 | 1 | `a + b`, a, b in 1..9 |
| 2 | < 0.30 | 7 | `a + b`, `a − b`, operands 2..20, result ≥ 0 |
| 3 | < 0.45 | 17 | two-digit ± one- or two-digit, result 0..99; `a × b` with a in 2..5, b in 2..9 |
| 4 | < 0.60 | 30 | `a × b` with a, b in 2..9; two-digit ± two-digit |
| 5 | < 0.75 | 48 | `a + b − c` (a, b in 10..60, c in 2..30, result ≥ 0); `a × b` up to 12 × 12; exact `a ÷ b` (dividend ≤ 144) |
| 6 | ≥ 0.75 | 80 | `a × b ± c` (a, b in 2..12, c in 1..20); `ab × c` (12..39 × 3..9); missing operand `? × b = c`, `a − ? = c` |

- Each trial is from the current tier with probability `topShare(n)`, else from the previous tier; the form is chosen uniformly. `topShare` (3.1.0, was a flat 70%) climbs from 0.6 to 0.85 across each tier and, past the last tier (level 80), from 0.6 to 1.0 by level 200.
- Trials 20 (boss 25). Deadline `D = (6.0 − 2.5·d) s · timeScale(n)`.
- Answers are integers 0..999. Distractors: 3 distinct values, never equal to the answer and never
  negative, drawn by `rand` from `{ans ± 1, ans ± 2, ans ± 10, digits of ans swapped, the result of
  the same operands under the neighbouring operator}`. Options are shuffled.
- Trial spec: `{ text, answer, options[4] }`. Session length: 45 to 75 s.

### 4.4 Odd Bloom

**id** `odd` · **skill** Attention · trial runner (the "answer" is a tapped glyph).

- **Rules:** "All the blooms match, except one." / "Tap the odd one out." / "Three slips and the
  level ends."
- **Layout:** `rows × cols` grid of identical inline-SVG glyphs (`.glyph[data-i]`, each cell
  ≥ 44 px) filling the stage; no separate pad.
- **Glyph families** (original, generated from parameters, drawn in `--paper` on the panel):
  `petal(n, dot)` a flower of n petals with an optional centre dot; `leaf(angle, mirrored)` an
  asymmetric leaf with a side notch; `gap(angle)` a ring with one opening.

| `t` range | First level | Grid | Difference between the odd glyph and the rest (chosen by `rand`) |
|---|---|---|---|
| < 0.20 | 1 | 3 × 3 | petal count n vs n + 2 |
| < 0.40 | 10 | 4 × 4 | petal n vs n + 1; gap rotated 90° |
| < 0.65 | 25 | 5 × 5 | leaf mirrored; gap rotated 45°; centre dot missing |
| ≥ 0.65 | 57 | 6 × 6 | leaf rotated 20°; gap rotated 30°; petal n vs n + 1 with n ≥ 7 |

- From `t ≥ 0.50` (level 35) every glyph gets a seeded size of 90 to 110% and one of 3 tints as
  noise. The odd glyph never differs by colour alone, and the noise is applied to all glyphs
  independently of which is odd.
- From `t ≥ 0.80` (level 98) the whole grid turns slowly (6°/s; off under reduced motion). Hit
  testing uses normal DOM targets here; the buttons rotate with the grid.
- Trials 12 (boss 15). Deadline `D = (7.0 − 3.5·d) s · timeScale(n)`.
- Trial spec: `{ rows, cols, base, odd, oddIndex, noise[] }`. Session length: 30 to 60 s.

### 4.5 Next Up

**id** `nextup` · **skill** Logic · trial runner.

- **Rules:** "The numbers follow a rule." / "Tap the number that fills the gap." / "Three slips and
  the level ends."
- **Layout:** the sequence as a row of paper chips with one `?` chip highlighted (`.stim`, wraps to
  two rows under 360 px); pad is a 2 × 2 grid of 4 answer buttons.

| Tier | `t` range | First level | Rule families |
|---|---|---|---|
| 1 | < 0.15 | 1 | `+k` (k 1..5) |
| 2 | < 0.30 | 7 | `+k` (k 2..12), `−k` (k 1..9) |
| 3 | < 0.45 | 17 | `×2`; alternating `+a, +b`; growing steps `+s, +s+1, +s+2 ...` |
| 4 | < 0.60 | 30 | `×3`; squares; alternating `+a, −b` (a > b) |
| 5 | < 0.75 | 48 | each term = sum of the previous two; `×2 + c` or `×2 − c` (c 1..3); two interleaved `+k` sequences |
| 6 | ≥ 0.75 | 80 | steps that grow by a constant 2..4; interleaved `+k` and `×2`; "missing middle": the gap is the 3rd or 4th term of a tier 2–5 sequence |

- Terms shown: 4 for one-parameter rules, 5 for two-parameter rules, 6 for interleaved. All
  values 0..999. Each trial: current tier with probability `topShare(n)` (as Sum Sprint), else the previous tier.
- **Uniqueness guard:** the module exports `fits(shownTerms, gapIndex)` which tries every family
  of every tier against the shown terms and returns the set of possible gap values. The generator
  re-rolls (with the same `rand`) until that set has exactly one value.
- Distractors: 3 distinct non-negative values from `{ans ± 1, ans ± 2, ans ± lastStep, last term +
  first step, last term × 2}`. Options are shuffled.
- Trials 10 (boss 12). Deadline `D = (14 − 6·d) s · timeScale(n)`.
- Trial spec: `{ terms[], gapIndex, answer, options[4], family }`. Session length: 50 to 90 s.

---

## 5. UI overhaul

### 5.1 Information architecture

```
home (hub)
 ├─ workout card ──► intro ► play ► results ─(×3)─► wdone ─► home
 ├─ game card ─────► intro ► play ► results ─► next level's intro
 │                     └─► gmap (per-game level map) ─► intro
 ├─ Mahjong card ──► game (existing)   ├─► levels (existing)  ├─► boards  └─► daily
 ├─ Unwind row ────► hunt (Zen Hunt, existing)
 ├─ header icons ──► stats, settings
```

Screens (all `<section class="screen">`): existing `home, game, hunt, boards, levels, stats,
settings` plus new `intro, play, results, wdone, gmap`. There is no tab bar and no blocking
onboarding: `#home` is visible on first launch.

Back button / Escape: `play` → opens the pause sheet (back again = resume); `intro`, `results`,
`wdone`, `gmap` → `home` (`gmap` → `intro` when it was opened from there). Existing rules for
`game`, `hunt`, modal and other screens are unchanged.

### 5.2 Visual language

**Tokens** (added to `:root`; all themes keep working because they only override the existing
`--bg1, --bg2, --accent, --accent-ink, --side, --side2, --tile`):

```css
--surface: var(--panel);  --surface-2: rgba(255,255,255,.16);  --stroke: rgba(255,255,255,.14);
--paper: var(--tile);     --paper-ink: #2b2b2b;
--good: #3ddc97;  --bad: #ff6b6b;  --warn: #ffd166;
--sk-attention: #45c4ff; --sk-memory: #b388ff; --sk-speed: #ffb347; --sk-flex: #ff7eb6; --sk-logic: #3ddc97;
--r-sm: 10px; --r-md: 16px; --r-lg: 24px;
--sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px;
--shadow-1: 0 4px 0 rgba(0,0,0,.25);  --shadow-2: 0 12px 30px rgba(0,0,0,.3);
```

**Typography** (system font stack as today, `font-variant-numeric: tabular-nums` on all numbers):

| Role | Size / weight | Used for |
|---|---|---|
| display | 40 / 800 | Focus Score, results score |
| h1 | 26 / 800 | screen titles, game name on intro |
| h2 | 20 / 800 | card titles |
| body | 16 / 600 | rules, list text |
| small | 13 / 600, `--muted` | meta lines |
| micro | 11 / 800, uppercase, +0.5 px tracking | skill tags, badges |

**Cards:** `.card2` = `--surface` fill, `--r-lg` radius, 1 px inset `--stroke`, 16 px padding.
`.card2.hero` (workout) adds a 4 px left bar in `--accent`. Game tiles are `.gcard`: `--r-md`,
a 4 px top bar in the skill colour, plus the skill icon (colour is never the only cue).
Buttons: existing `.btn` and `.btn.primary`; new `.btn.tonal` = `--surface-2` fill. Exactly one
`.primary` per screen.

**Iconography:** inline SVG only, 24 × 24, 2 px round strokes, `currentColor`, defined as strings
in `www/js/icons.js` (`ICONS.spin, glow, sum, ink, odd, nextup, mahjong, zen, eye, grid, bolt,
swap, nodes, flame, snow, heart, pause, lock, star, check`). Existing emoji in the Mahjong and
Zen Hunt toolbars stay.

**Motion** (all ≤ 250 ms except celebrations; all disabled by the existing reduced-motion rule):

| Event | Motion |
|---|---|
| Screen change | incoming screen gets `.enter`: opacity 0 → 1 and translateY 12 px → 0 in 180 ms |
| Correct | target scales 1 → 1.12 → 1 in 120 ms, `--good` ring |
| Wrong | 300 ms horizontal shake (existing `shake`), `--bad` flash |
| Timer bar | `--accent` → `--warn` under 30% → `--bad` with a 1 Hz pulse under 15% |
| Life lost | heart shrinks and fades in 250 ms |
| Results | stars pop one by one 250 ms apart; XP bar fills in 600 ms; score counts up in 500 ms |
| Confetti | only on 3 stars, boss pass, new best, level-up or unlock (existing `confetti()`) |

**Sound** (new entries in `audio.js`, same tiny synth): `good(combo)` (alias of `match`), `bad`
(alias of `wrong`), `tick` (once per second in the last 5 s of a Spin Hunt), `switch` (Ink Clash
rule change), `star(i)` (i-th star, ascending), `levelUp`, `fail` (two soft descending sine
notes), `go` (start of play). **Haptics:** light on correct, `error` on wrong, `medium` per star,
`success` on pass and level-up.

### 5.3 Hub (`#home`)

One scrolling column, max width 560 px (two columns of cards in phone landscape, 3-column game
grid ≥ 600 px, 4 ≥ 900 px). The header scrolls with the page (not sticky). Top to bottom:

1. **Header** `#hub-head`: level ring `#hub-level` (number inside an SVG arc showing XP progress
   to the next level, rank title and `#hub-next` "Next: Ink Clash at level 2" beside it); on the
   right the streak chip `#hub-streak` (flame icon + count), `#btn-stats`, `#btn-settings` (44 px
   icon buttons).
2. **Workout card** `#workout-card` (`.card2.hero`): title "Today's Focus Workout", meta "3 games ·
   about 4 min"; three slot pills `#wk-slot-0..2` (game icon, name, and an empty ring or a check
   with stars); primary `#btn-workout`. States:
   - not started: button "Start workout"; first-ever day adds the line "New here? Start with these
     three short games."
   - in progress: "Continue · 2 of 3"
   - done: button replaced by "Done for today ✓", "Streak: N days", "New workout in H h M min" and
     the rain-check count. The card loses `.hero`.
3. **Focus strip** `#hub-focus` (tap → stats): Focus Score in display size, five mini bars with
   skill icons, caption "Reflects your play in Tilebloom only."
4. **Mahjong card** `#mahjong-card`: mini tile art (reuse the two logo tiles at 60%), "Mahjong
   Solitaire", meta "Bamboo Grove · 12 of 2,000". Buttons: `#btn-continue` (hidden unless a save
   exists, text "Continue <title>"), `#btn-play` with text `Play <span id="home-level">Level N</span>`,
   then a chip row `#btn-levels` "Levels", `#btn-boards` "Boards", `#btn-daily` "Daily ☀" (✓ when
   done). All existing visibility logic in `refreshHome()` stays. `#btn-play`/`#btn-continue` are
   `.btn.tonal` while the workout is not done and `.primary` once it is.
5. **Games grid** `#game-grid`: `.gcard#card-<id>` for `spin, glow, sum, ink, odd, nextup`. Each
   shows icon, name, skill tag, "Level N", and a thin bar = stars earned / (3 × levels cleared).
   Locked cards show the lock icon and "Player level 3", are `aria-disabled`, and a tap toasts
   "Unlocks at player level 3". Tap on an unlocked card → `intro` at the game's current level.
6. **Unwind row** `#unwind`: `#btn-hunt` "Zen Hunt · Level N" (classic untimed hunt).

The Mahjong card must sit fully inside the first viewport at 320 × 658 (the release device test
taps "Play Level 1" without scrolling): header ≤ 64 px, workout card ≤ 190 px, focus strip ≤ 84 px.

### 5.4 Game intro (`#intro`)

Top bar: back `#intro-back`, title = game name, `#intro-levels` (map icon → `gmap`). Body card:
large game icon in its skill colour, skill tag, `#intro-level` "Level 7" with a Boss badge,
`#intro-rules` (the game's 2–3 rule lines as an icon list), `#intro-new` (the "New at this level"
line, hidden when none), `#intro-best` ("Best 1,240 · ★★☆" or "Not played yet"), `#intro-goal`
("3 stars: no slips, 25% of the time left"). In a workout, a strip `#intro-wk` "Workout · 2 of 3".
Primary `#intro-start` "Start".

### 5.5 In-game HUD (`#play`)

```
[‖ p-pause]   Spin Hunt · Level 7 (p-title)        1,240 (p-score)
[==== p-timer / p-timer-fill ===================]
♥♥♥ (p-lives)      Find 8 (p-prompt, p-target)       4/20 (p-progress)
┌──────────────── p-stage (the game mounts here) ─────────────────┐
```

- `#p-lives` is hidden for Spin Hunt; `#p-progress` shows found/N, trial i/total or round i/total.
- `#p-timer` has `role="progressbar"`; seconds left are also written to `aria-valuenow`.
- `#p-ready` overlay: game name and "Ready" for 1 s before play; the game clock starts after it.
- Pause sheet `#pause` (also shown automatically on `visibilitychange` hidden): covers the stage
  completely; buttons `#pause-resume` (primary), `#pause-restart`, `#pause-quit`. Quit during a
  workout leaves the slot unticked.
- Phone landscape (`orientation: landscape` and `max-height: 560px`): `#play` becomes a two-column
  grid; the HUD is a 168 px left column (pause, title, score, vertical stack of timer, lives,
  prompt, progress) and the stage fills the rest at full height. No top bar.

### 5.6 Results (`#results`)

Centered card, top to bottom: `#r-title` ("Level 7 complete", "Boss cleared!", "Time's up", "Out
of lives"), `#r-stars` (three star spans, `.off` for unearned, same markup as `#m-stars`),
`#r-score` (display size) with `#r-best` badge "New best" when beaten, two stat rows `#r-stats`
(game-provided, e.g. "Time left 6.1 s", "Slips 1"), `#r-xp` ("+62 XP" and the level bar; "Level
up! 3" replaces the label on a level-up), `#r-focus` ("Focus Score 212 ▲ 9", hidden when
unchanged), `#r-unlock` (new unlock banner, or the next-unlock line), `#r-tip` (near-miss tip).

Buttons: `#r-next` is the only primary.

| Situation | `#r-next` | Secondary |
|---|---|---|
| Free play, passed | "Next level" → intro of level n+1 | `#r-retry` "Play again", `#r-home` "Home" |
| Free play, failed | "Try again" → restarts the same level immediately | `#r-home` |
| Workout, slots remain | "Next: Glow Grid (2 of 3)" → that game's intro | `#r-retry`, `#r-home` |
| Workout, last slot | "Finish workout" → `wdone` | `#r-retry` |

### 5.7 Workout complete (`#wdone`)

Flame icon with the streak count animating from the old to the new value (`#wd-streak`), the
three slot results with stars, `#wd-xp` bonus XP, `#wd-focus` Focus Score with today's change,
milestone banner `#wd-milestone` if hit, "New workout in H h M min", primary `#wd-home` "Done".

### 5.8 Per-game level map (`#gmap`)

Top bar with back and the game name; `#gmap-list` uses the existing `.item.chapter` and `.lvl-grid`
styles. Stages of 10 levels: "Stage 3 · Levels 21–30 · ★ 14/30". 5-column grid of
`button.lvl[data-glevel="n"]` with the same `done / current / locked / boss` classes and star text
as the Mahjong map. Shows every stage up to the current one plus one locked stage; the current
stage is open by default. Tap → `intro` for that level.

### 5.9 Stats (`#stats`)

`#stats-v2` is inserted above the existing `#stats-list` (which stays unchanged):

1. Focus Score (display size), caption, and player level with XP bar.
2. **Skill bars** `#skill-bars`: five rows, each skill icon + name + horizontal bar (0–1000, skill
   colour) + number: `.skill-row[data-skill]`.
3. **Streak calendar** `#streak-cal`: the last 5 weeks as a 7 × 5 grid of 28 px dots
   (`.day[data-day]`): filled with a check = workout done, snowflake = rain check, ring = today,
   dim = nothing. Below: "Current N · Best M · Rain checks K".
4. **Games list** `#stats-games`: one row per game: icon, name, "Level N · ★ total · best score".

### 5.10 Settings

Add one checkbox: "Reduce motion" (`data-set="reduceMotion"`). Its default is the value of
`matchMedia('(prefers-reduced-motion: reduce)')` at first run. `<title>` becomes "Tilebloom: Focus
Games & Mahjong"; the about text gains "Tilebloom is for practice and fun. It is not a medical
product."

---

## 6. Data model

Storage key stays `tilebloom.v1` (the e2e harness seeds it). A `schema` field versions the shape.
All existing fields keep their place and meaning (`level, stars, best, daily, hunt, stats,
settings, saved, tutorialDone`). Added:

```jsonc
{
  "schema": 2,
  "xp": 0,
  "games": {                         // one entry per game id: spin, glow, sum, ink, odd, nextup, mahjong
    "spin": {
      "level": 1,                    // next level to clear (mahjong mirrors data.level, never authoritative)
      "stars": { "1": 3 },           // level → best stars (mahjong: not stored here, lives in data.stars)
      "best":  { "1": 1240 },        // level → best score
      "plays": 0,
      "top":   [ { "n": 1, "p": 48 } ]   // up to 3 best perf entries, see 2.5
    }
  },
  "streak":  { "count": 0, "best": 0, "last": null, "freezes": 0, "days": { "2026-12-09": 1 } },
  "workout": { "day": "2026-12-09", "slots": [ { "game": "spin", "level": 1, "done": false, "stars": 0, "score": 0 } ], "bonusPaid": false },
  "focusLog": { "2026-12-09": 212 },
  "seen":    { "spin": true },       // games whose intro has been shown at least once
  "settings": { "reduceMotion": false }   // added to the existing settings object
}
```

- `streak.days` values: 1 = workout done, 2 = covered by a rain check. Pruned to 120 days;
  `focusLog` to 90 days.
- Skill scores, the Focus Score and the player level are **derived** on demand
  (`progress.skills(data)`, `progress.focus(data)`, `progress.playerLevel(data.xp)`), never stored.

### 6.1 Migration (`storage.js`, runs in `load()` when `data.schema !== 2`)

1. Apply defaults as today, with one change: defaults merge two levels deep for `games` (each
   missing game id gets a fresh `{level:1, stars:{}, best:{}, plays:0, top:[]}`).
2. `xp = 25·(level − 1) + 5·Σ stars + 10·(hunt.level − 1)` (credit for existing play).
3. `games.mahjong.top` = for the 3 highest levels present in `data.stars`:
   `{ n, p: round(1000 · difficulty(n) · (0.5 + 0.5·q)) }` with `q` from 2.2. To keep `storage.js`
   free of game imports, `storage.js` only sets `schema = 2` and a flag `needsBackfill = true`;
   `progress.backfill(data)` (called once from `app.js` at start-up) does steps 2 and 3 and clears
   the flag.
4. `streak`, `workout`, `focusLog`, `seen` start empty. `stats.streak`/`stats.lastDaily` remain the
   Mahjong daily-board streak and are untouched.
5. `settings.reduceMotion` is set from the media query.
6. `reset()` is unchanged (it removes the key; `load()` then creates a schema-2 save).

A save that is `{ "tutorialDone": true }` (the test harness seed) must load as a valid fresh
schema-2 save.

---

## 7. Implementation plan

### 7.1 Files

| File | Status | Content |
|---|---|---|
| `www/js/progress.js` | new, pure (no DOM) | `trend, curve, late, timeScale, levelTag, firstLevelWith`; `starsFor(passed, q)`; XP math (`xpForLevel, playerLevel, sessionXp`); `perf`, ratings, `skills(data)`, `focus(data)`; streak (`completeWorkoutDay`, `shownStreak`); `planWorkout(data, day)`; `unlocks`, `nextUnlock`; `record(data, result)`; `backfill(data)`; `setToday(fn)` test hook |
| `www/js/games/index.js` | new | `GAMES` array and `gameById(id)`; skill table |
| `www/js/games/spin.js` `glow.js` `ink.js` `sum.js` `odd.js` `nextup.js` | new | one game each (interface below) |
| `www/js/games/trials.js` | new | shared trial runner used by ink, sum, odd, nextup |
| `www/js/shell.js` | new | intro → play → results → wdone flow, HUD, pause, game clock |
| `www/js/hub.js` | new | hub rendering, `gmap`, stats v2 section |
| `www/js/icons.js` | new | inline SVG strings |
| `www/css/games.css` | new | hub, intro, play, results, wdone, gmap, per-game styles |
| `www/js/app.js` | changed | see 7.3 |
| `www/js/storage.js` | changed | defaults, deep merge for `games`, schema flag |
| `www/js/levels.js` | changed | `plv` on `THEMES` only |
| `www/js/audio.js` | changed | new sfx entries |
| `www/index.html`, `www/css/style.css` | changed | new sections, hub markup, tokens |
| `www/sw.js` | changed | `CACHE = 'tilebloom-v4'`, add every new file to `FILES` |
| `README.md`, `PLAY_STORE.md` | changed | describe v2 using the copy rules in section 1 |

### 7.2 Game module interface

```js
export default {
  id: 'spin', name: 'Spin Hunt', skill: 'attention', icon: ICONS.spin,
  rules: ['...', '...', '...'],                 // 2–3 intro lines
  goal: '3 stars: no slips, 25% of the time left',
  build(level) { /* pure, deterministic, no DOM */ return spec; },
  mount(stage, spec, api) { /* build DOM in stage, start on api.onStart */ return handle; },
};
```

- `spec` always contains `{ id, level, d, t, boss, tag, news, ... }` plus the full level content.
  `news` is the "New at this level" string or `null`. The pure parts (`build`, and `fits` in
  `nextup.js`) must import nothing that touches `window` or `document` at module top level, so
  `node --test` can import the files.
- `api` (provided by the shell): `clock.now()` (ms of game time; advances in the shell's rAF loop
  only while playing, not paused and not hidden; frame delta clamped to 100 ms), `onFrame(fn)`,
  `setTimer(fraction, secondsLeft)`, `setLives(n)`, `setProgress(done, total)`, `setPrompt(html)`,
  `addScore(n)`, `floater(text)`, `feedback('good' | 'bad')` (sound + haptic), `reducedMotion`,
  `finish({ passed, q, score, progress, stats: [[label, value], ...], tip })`.
- `handle`: `{ destroy(), debug }`. Pause/resume needs no hook because games read time only from
  `api.clock`. `debug` is the per-game test surface (7.5).
- `trials.js` exports `runTrials(stage, spec, api, { renderStimulus(trial, el), renderPad(trial,
  el), deadlineMs })` and returns the same handle shape, with
  `debug = { trial() → { index, answer }, answerEl() → the correct element }`.

### 7.3 Changes to `app.js` and `index.html`

- `show(id)` handles the new screen ids, adds `.enter` to the incoming screen, and calls
  `hub.render()` for `home` (after the existing `refreshHome()`), `hub.renderGmap()` for `gmap`,
  `hub.renderStats()` before `renderStats()` for `stats`.
- `refreshHome()` keeps its current logic; `#home` markup is replaced by the hub (5.3).
- `winMahjong()`: after computing `stars`, call `progress.record(data, { game: 'mahjong', mode:
  G.mode, level: G.level, passed: true, stars })` and append `<div class="meta-line">+N XP</div>`
  (and the level-up/unlock `reward` lines) to the modal body. Everything else in the modal is
  unchanged, including "Chapter · k/20", "New theme unlocked: X", "Next: Level N" and "Home".
- `winHunt()`: same `record` call with `game: 'zen'`; body gains "+N XP". Title and buttons stay.
- `renderSettings()`: theme availability uses the rule in 2.7.
- `goBack()`: add the rules in 5.1.
- `applySettings()`: also toggles `body.reduce-motion`; `shell` reads
  `data.settings.reduceMotion` for `api.reducedMotion`.
- Start-up: `progress.backfill(data)` if flagged, then `show('home')`.
- Test surface: `window.__tilebloom = { G, H, data, startMahjong, startHunt, progress, games:
  GAMES, shell, startGame(id, level), startWorkout() }`. `shell.state` is
  `{ phase: 'idle' | 'intro' | 'ready' | 'play' | 'paused' | 'results', gameId, level, spec, result, handle }`.
  `startGame` opens the intro; `shell.begin()` skips to play with no "Ready" delay (tests only).
- `index.html`: replace the contents of `#home`; add the five new sections; add
  `<link rel="stylesheet" href="css/games.css">`; update `<title>` and the meta description.

**Ids.** No existing id is renamed or removed. Kept and still functional: `home, btn-continue,
btn-play, home-level, btn-daily, btn-hunt, btn-levels, btn-boards, btn-stats, btn-settings`, every
id in `#game`, `#hunt`, `#boards`, `#levels`, `#stats` (`stats-list`), `#settings`, `#modal`
(`m-stars, m-title, m-body, m-actions`), `confetti`, `toast`, `too-old`. Removed classes (not
referenced by tests): `.home-inner, .logo, .tagline, .row2`. `#btn-hunt` now reads "Zen Hunt" and
moves to the Unwind row; `#btn-daily, #btn-levels, #btn-boards` move into the Mahjong card;
`#btn-stats, #btn-settings` become header icon buttons with `aria-label`s.

### 7.4 Build order

1. `progress.js` with unit tests (curve, stars, XP, streak, workout plan, ratings).
2. `storage.js` migration + `levels.js` `plv` + unit tests for migration.
3. `icons.js`, tokens in `style.css`, `games.css` skeleton, new sections in `index.html`.
4. `shell.js` (intro, HUD, clock, pause, results) driven by a stub game.
5. `spin.js` (build + unit tests, then mount: motion model, hit-testing, reduced motion).
6. `trials.js`, then `sum.js`, `ink.js`, `odd.js`, `nextup.js` (build + unit tests first each time).
7. `glow.js`.
8. `hub.js`: hub, unlock states, workout card; wire `startWorkout`, `wdone`.
9. `gmap`, stats v2, settings toggle, theme rule.
10. Mahjong/Zen XP hooks, `goBack`, sfx/haptics, `sw.js`, README and store copy.
11. E2E suite on all five device profiles in both Chromium and WebKit; run the existing suites
    unchanged (`npm test`, `npm run test:e2e`) and fix regressions before adding new assertions.

### 7.5 Test plan

**Unit (`node --test`, new files `tests/progress.test.js`, `tests/games.test.js`,
`tests/storage.test.js`):**

- Curve: `avg(curve, 1..20) < avg(41..60) < avg(121..140) < avg(401..420)`; `curve` and `trend`
  strictly increasing; all values in [0, 1]; `timeScale(1000) === 0.8`.
- Determinism, for every game and `n` in `[1, 2, 5, 10, 17, 50, 100, 250, 1000]`:
  `deepEqual(build(n), build(n))` and the spec survives `JSON.parse(JSON.stringify(spec))`.
- Monotone on average, per game, comparing level windows 1–20, 41–60, 121–140: Spin `N` and `ω`
  up, seconds per target down; Glow cells up; Ink deadline down; Sum deadline down and tier up;
  Odd grid cells up; Next Up tier up.
- Spin validity: slots unique and < 37; real tokens are exactly 1..N once each; ghost numbers are
  in 1..N; `N + ghosts ≤ 37`; pairwise centre distance ≥ 27 at `T = 0, 3.7, 12.1` for every
  feature combination (exported pure `positions(spec, T)`); limit > 0.
- Glow: every round's cells are unique, in range and at most `maxCells(g) + 1`.
- Ink: `answer` is in `buttons`; answer follows the rule; the rule never changes when `t < 0.30`.
- Sum: an independent evaluator of `text` equals `answer`; exactly one option equals the answer;
  4 distinct options, all ≥ 0.
- Odd: exactly one index differs; the odd glyph's parameters differ from the base in shape, not
  only in tint.
- Next Up: `fits(terms, gapIndex)` returns exactly `{answer}`; options distinct with one correct.
- Progress: `starsFor` thresholds; `xpForLevel`/`playerLevel` round-trip; XP rules (boss, first
  clear, 3-star replay); rating uses the top 3 distinct levels and never decreases; streak table
  (same day, next day, gap covered by rain checks, gap not covered, 7th day earns a rain check,
  cap 2, clock moved back) with `setToday`; `planWorkout` is deterministic per day, returns 3
  games, distinct skills when ≥ 3 skills are unlocked, slot 1 is the weakest skill.
- Storage: a v1 save fixture migrates with `level`, `stars`, `hunt`, `settings` intact, `xp`
  backfilled by the formula, `games.mahjong.top` filled; `{tutorialDone: true}` loads cleanly.

**E2E (`tests/e2e/games.e2e.mjs`, same harness; existing `game.e2e.mjs` must pass unmodified):**

| Test | Drive | Assert |
|---|---|---|
| Hub renders | open | `#workout-card`, `#hub-focus`, `#mahjong-card`, `#card-spin` visible; `#card-nextup[aria-disabled]`; `#btn-play` in viewport without scrolling on 320 × 658 |
| Spin Hunt pass | `#card-spin` → `#intro-start`; loop: `handle.debug.next()` → `handle.debug.pos(i)` (client x, y) → touchscreen tap | one deliberate wrong tap removes 2 s (`debug.timeLeft()`); after N taps `#results` visible, `#r-stars span:not(.off)` ≥ 1, `#r-next` text "Next level"; `data.games.spin.level === 2`; `data.xp > 0` |
| Spin Hunt hit-test while rotating | `startGame('spin', 60)`, `shell.begin()`; tap targets at their live positions without freezing | each tap registers as correct (found count rises) |
| Spin Hunt fail | `debug.setTimeLeft(0.2)` | `#r-title` "Time's up", `#r-next` "Try again", level unchanged |
| Reduced motion | set `reduceMotion`, start spin | `debug.angles()` changes between every two samples 250 ms apart (the rings never rest) |
| Sum / Ink / Next Up pass | per trial click `handle.debug.answerEl()` | results visible, level 2 unlocked |
| Trial fail path | click a wrong `.ans` three times | `#p-lives` reaches 0, `#r-title` "Out of lives" |
| Odd Bloom pass | tap `.glyph[data-i]` at `debug.trial().answer` | results visible |
| Glow Grid pass | wait `debug.phase() === 'recall'`, tap `.cell[data-i]` for each of `debug.pattern()` | results visible, 3 stars |
| Workout + streak | `#btn-workout`, pass 3 sessions via debug hooks | `#wdone` visible, `#wd-streak` "1", `data.streak.count === 1`, hub card shows "Done for today"; with `progress.setToday` advanced one day a new workout appears and the streak becomes 2 |
| Unlock | set `data.xp = 100`, show home | `#card-ink` not disabled; results after the crossing session show `#r-unlock` |
| Level map | `#intro-levels` | `.lvl[data-glevel="1"]` done with stars, `.lvl.current`, next stage locked |
| Pause/back | Escape during play | `#pause` visible; `clock.now()` does not advance; Escape again resumes |
| Stats | `#btn-stats` | 5 `.skill-row`, 35 `.day`, `#stats-list` still present |
| Migration | seed a v1 save with `level: 12`, reload | `#home-level` "Level 12", `data.schema === 2`, `data.xp > 0` |
| Fits on every device (all 5 profiles) | start each game | stage and pad inside the viewport, no page scroll; Spin: `debug.unitPx() * 27 ≥ 40`; every `.ans`, `.cell`, `.glyph` is ≥ 40 px in both dimensions |

Per-game `debug` surface: spin `{ next(), pos(i), timeLeft(), setTimeLeft(s), angles(), unitPx() }`;
glow `{ phase(), pattern() }`; trial games `{ trial(), answerEl() }`.

Every e2e test ends with the existing `noErrors(page)` check.
