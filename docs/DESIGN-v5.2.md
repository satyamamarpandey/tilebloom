# Brain Games 5.2: Glow Grid fix, simpler screens, final test

Version 5.2.0. Builds on `DESIGN-v5.md` (including its Implementation notes and "5.1 changes").
Everything there still holds unless this document changes it: three tabs (Today, Games, Me), a clock
in every game, big text and targets, colour never the only cue, very difficult but doable.

The request: "do a final testing and make the UI more simple for users and, also in the tile glow
game, one tile glows at the end which is not the initial glowing tiles, fix it."

Order of work: Glow Grid first (§1), then the simplifications (§2), then the bug list (§3).
Work packages are in §5.

How this was reviewed: `www/` was served and driven with Playwright (Chromium) at 360×800 and
412×915, device scale 1. About 125 screens per size were captured; most 360 captures and a sample of the 412 ones were looked at (the layout audit ran on all of them). Screenshots are in
`/tmp/claude-0/s/957216162682/scratchpad/v52-review/360/` and
`/tmp/claude-0/s/957216162682/scratchpad/v52-review/412/` (names below refer to files there).
No console error or page error on any screen. `npm test`: 392 of 392 pass on 5.1.0.

---

## 1. Glow Grid

### 1.1 What the player sees, and why

Two separate faults. Both are in `www/js/games/glow.js`.

**Fault A: the decoy.** Screenshots `30-glow-1-show.png` and `30-glow-2-decoy.png`.

- 5.1 moved every level up by 8 (`HEAD = 8`), so level 1 plays effective level 9.
- `decoysFor(e)` gives one decoy from effective level 5 (`E.decoy1 = 5`). So level 1 has a decoy.
  Before 5.1 it first appeared at level 5, after an intro line.
- After the pattern goes dark, `afterShow()` lights the decoy for 250 ms (`FLICKER_MS`) as a hollow
  amber outline (`.glow-flick`). On level 1 of today's build that is tile 6, which is not one of the
  six lit tiles (3, 4, 11, 13, 17, 21).
- Nothing tells the player. The level 1 intro says only "New: Bigger grid: 5 × 5." and the how-to
  never mentions decoys.
- The decoy outline looks the same as the "you missed this one" outline (`.glow-missed`:
  amber inset outline, screenshot `30-glow-4-timeout-missed.png`). So the one mark means both "this
  was in the pattern" and "this was not in the pattern".

The player's reading, "a tile lights up at the end that was not in the pattern", is exactly what the
code does. It is a design fault, not a rendering fault.

**Fault B: the recall clock is wrong (found while testing).** `build()` returns
`{ ...spec, feats, g, k, ... }` where `k` is the middle round's lit count (7 at level 1, 14 at
level 200). That overwrites `spec.k`, the shell's clock scale from `baseSpec()` (1 at level 1 and
above). The shell then stretches every Glow clock:

| Case | `shell.buildSpec` | Level 1 recall clock, round 1 |
|---|---|---|
| Intended (5.1 table) | factor 1 | 6.9 s |
| Normal play, "Adapt difficulty" on | `clockFactor(p, 7)` clamps to 1.6 | 11.04 s (HUD shows "12 s") |
| "Adapt difficulty" off, or replaying an earlier level | `cf = spec.k = 7` | 48.3 s (HUD shows "49 s") |
| Challenge links | `easeSpec(cs, cs.k)` | 48.3 s |

Measured in the running app (`shell.state.spec.rounds[0].recallMs`): 11040, 48300, 48300. All other
14 games return `k = 1` at level 1 and are correct. Today's five is correct (`buildDaily` is not
eased). `tests/clock-budget.test.js` did not catch it because it tests `build()` alone.

### 1.2 Decision

1. **Decoys are removed from Glow Grid at every level.** No tile lights up between the end of the
   show and the start of recall, ever. A memory game for children and seniors must not show a light
   it then asks them to ignore without warning, and the mark cannot be told apart from a real one in
   250 ms.
2. **Amber means "in the pattern" and nothing else.** Amber appears on the board only during the
   show phase. Feedback uses its own three marks (§1.4).
3. **The clock bug is fixed**, which shortens the real recall clock.
4. **The difficulty the decoys carried moves to three plain levers**: a shorter flash, more lit
   tiles, and the 6×6 grid arriving earlier (§1.5).

Ring tiles ("Two lights", from effective level 40) stay. They are shown during the show, they are
announced on the intro when they first appear, and they have their own shape (outline with a centre
dot). They are not a surprise after the pattern.

### 1.3 Code changes in `glow.js`

Remove:

- `E.decoy1`, `E.decoy2`, `E.decoy3`, `decoysFor`, `FLICKER_MS`, `FEATS.decoy`.
- `flicker` from every round object, `decoys` from the spec, `'decoy'` from `feats`.
- The `flicker` phase: `afterShow()` calls the turn step directly (rename `afterFlicker` to
  `afterDark`). Drop `'flicker'` from the frame switch and from `replay()`.
- `.glow-flick` and the `[data-phase="flicker"]` selector in `www/css/games/glow.css`.
- `rest.length - nDecoy` becomes `rest.length` when picking rings.

Rename the lit-count field: `k` becomes `lit` in `build()` and in `practice()`. `spec.k` is then the
shell's clock scale again, untouched.

A save that already lists `'decoy'` in `data.v3.feats.glow` needs no migration: `featLines` and
`newsKeys` skip keys the game no longer defines.

### 1.4 End-of-round feedback: the review

The `feedback` phase becomes `review`. Every round ends with it, pass or miss.

**Marks.** Each state differs by fill, border, glyph and spoken label. None is amber.

| State | Class | Fill | Border | Glyph (44% of the tile, max 32 px) | `aria-label` |
|---|---|---|---|---|---|
| Right: lit and tapped | `glow-good` | `--good` green | 2 px green | tick ✓ (`ICONS.check`) | "Tile 7, right" |
| Missed: lit, not tapped | `glow-missed` | none | 3 px **dashed** `--ink` (white), no glow, no blink | **!** (bold, `--ink`) | "Tile 12, missed" |
| Wrong: tapped, not lit | `glow-bad` | `--bad` red | none | cross ✕ | "Tile 2, wrong" |
| Everything else | (base) | unchanged | unchanged | none | "Tile 9" |

`glow-missed` loses `box-shadow: ... 0 0 16px var(--accent)`, `color: var(--accent)` and the
`glow-blink` animation. With "Patterns on colours" on, nothing more is needed: the three glyphs
already differ.

**Prompt.** The prompt row (`api.setPrompt`) says what happened, in words, using the same glyphs so
it doubles as the legend. Parts with a zero count are left out.

| Case | Prompt |
|---|---|
| All tapped, no wrong tap | `All 6 right!` |
| Any missed or wrong | `✓ 4 right · ! 2 missed · ✕ 1 wrong` |
| The clock ran out | `Time is up · ✓ 2 right · ! 4 missed` |

The same sentence, with the glyphs spelled out ("4 right, 2 missed, 1 wrong"), goes to the shell's
`say()` live region. The prompt goes back to `Watch` when the next round starts. It must never read
"Tap the lit tiles" while the review is on screen (it does today, screenshot
`30-glow-4-timeout-missed.png`).

**Timing.**

- Clean round: `REVIEW_OK_MS = 700` (was 350), with the existing green halo on the grid.
- Any missed or wrong: `REVIEW_MS = 2000` (was 700). A tap on the board after the first 500 ms ends
  it early. Taps during the review never count as answers.
- The clock row is cleared (`api.setTimer(0, 0)`) for the whole review. Review time is never on the
  clock.
- On the last heart the review still runs its full 2000 ms before the results card.
- Reduce motion: same durations, no pop, no shake.

**Wrong taps during recall** keep today's immediate red ✕ tile. A missed tile is only revealed in
the review, never during recall.

### 1.5 Keeping it hard without decoys

```js
export const E = { grid5: 8, grid6: 25, lit1: 25, lit2: 80, turn: 15, mirror: 60, kinds: 40, split: 100, both: 130 };
export const extraLit  = (e) => (e >= E.lit2 ? 2 : e >= E.lit1 ? 1 : 0);
export const meanLit   = (d, e) => 2.2 + 9.5 * d + e / 100 + extraLit(e);
export const flashCut  = (e) => (e >= 80 ? 0.80 : e >= 25 ? 0.86 : e >= 9 ? 0.92 : 1);
export const showMsFor = (n, d, e = 0) => +((350 + n * (170 - 80 * d)) * flashCut(e)).toFixed(1);
export const recallMsFor = (n, ts) => Math.round((2 + n) * ts * 1000);   // was (1.5 + 0.9 n)
```

- `build()` passes `e` to `showMsFor` for the normal case only. The below-level-1 branch
  (`bl > 0`) keeps calling `showMsFor(full[i], d)` with no `e`, so every build below effective
  level 9 is unchanged and the floor (`build(1, -7)`: 3×3, three tiles, four rounds) stays as in 5.0.
- `gridFor` is unchanged in shape; only `E.grid6` moves from 30 to 25.
- `roundCounts` already clamps to `capFor(g)` (11 on 5×5, 16 on 6×6), so `extraLit` cannot overfill.

What changes for the player:

| Level | 5.1 as shipped | 5.2 |
|---|---|---|
| 1 | 5×5, 6 to 8 lit, flash 1.14 s for 6, one decoy, recall 11.0 s on screen | 5×5, 6 to 8 lit, flash **1.05 s**, no decoy, recall **8.0 s** |
| 10 | 5×5, 7 to 9 lit, turn, one decoy, recall 12.5 s | 5×5, 7 to 9 lit, turn, flash 8% shorter, recall 9.0 s |
| 17 | 5×5, 7 to 9 lit, two decoys | **6×6, 8 to 10 lit**, flash 14% shorter |
| 72 | 6×6, 10 to 12 lit, three decoys | 6×6, **12 to 14 lit**, flash 20% shorter |
| 200 | 6×6, 13 to 15 lit | 6×6, 15 to 16 lit (the cap) |

The real recall clock drops by 27% at level 1 (11.0 s to 8.0 s) because of the bug fix, so 5.2 is
harder than what players have now even with the decoy gone. 8.0 s for six tiles is 1.33 s a tile;
at the tightest pace factor (0.85) it is 1.13 s, above the 0.8 s floor of the clock-budget test.
Each miss still adds 10% to the next try's clock and lowers the shift, as in 5.1.

### 1.6 How-to and words

- Step 2 text stays: "When they go dark, tap every tile that was lit."
- Step 3 becomes: "3 stars: every round right, no mistakes."
- Results tip (pass, under 3 stars): "For 3 stars, get every round right with no mistakes."
- Results stat label "Slips" becomes "Mistakes" (all games, §2.1).
- `FEATS.kinds` stays: "Two lights: only the filled tiles count. Rings with a dot do not."

---

## 2. Simplicity audit and cuts

Rule for every screen: one primary (amber) button, at most two secondary buttons, everything else
behind **More**. One sheet on screen at a time.

### 2.1 Words

Six progress words are on screen today: level, stage, rank, zone, streak, points. Plus coined
terms. A first-time senior or child cannot hold these. 5.2 keeps level, stage, rank and "days in a
row"; the rest go or are reworded. Apply everywhere (UI, `aria-label`s, share text, What's new,
`tests/copy.test.js`).

| Today | 5.2 |
|---|---|
| rain check / Rain checks | spare day / Spare days |
| Focus Score | Brain score |
| Zone 4 · Leaf (and all zone names) | removed; "Levels 31–40" |
| Rank 13 · Bud (plant names) | Rank 13 |
| Slips / "No slips. Lovely." | Mistakes / "No mistakes. Lovely." |
| "One slip. A clean run gets 3." | "One mistake. No mistakes earns 3 stars." |
| "You made it. Fewer slips earn more stars." | "You made it. Fewer mistakes earn more stars." |
| Today's five | Today's 5 puzzles |
| "4 left" | "1 of 5 done" |
| Daily Word / Daily Grid / Daily Path / Daily Forge / Daily Mix · Spin Hunt | the game's own name: Letter Lock / Mini Sudoku / One Path / Number Forge / Spin Hunt |
| "New today" (row sub-line) | no sub-line |
| "One more try" + "2nd try" | "1 try left" + "Try again" |
| "2 of 3 stars · 2nd try" | "2 of 3 stars" |
| Adapt difficulty to me / "Slower when you are stuck, harder when you fly" | Adjust to me / "Easier after misses, harder after wins" |
| No timer / "Accessibility: turns off the clock in every game, for anyone who needs more time" | Play without a clock / "For anyone who needs more time" |
| "Adds stripes and dots so colours are never the only clue" | "Adds stripes and dots to colours" |
| Details (results) | More |
| Boss beaten! | Level 40 done! (same as any level; the crown stays on the level map) |
| "Twists so far" (how-to last page) | Good to know |
| Skip (welcome) | Skip the practice |
| Start again (inside Number Forge and One Path) | Clear |
| Start again (pause sheet) | Restart level |
| "Player level 13 · 198 levels · 23-day streak" (backup) | "Rank 13 · 198 levels · 23 days in a row" |
| "Bronze · First steps" (trophy sheet) | removed |
| "about 3.5 h left" (level map) | removed |
| "+17 points · Rank 13" (results) | removed from results; points and rank live on Me only |
| "+100 points" (goal sheet), "+120 points stage bonus" (stage done) | removed |

"Home" on result cards stays as it is.

### 2.2 Welcome (`01-welcome.png`)

Problems: "Skip" does not say what is skipped. The Today screen behind the sheet shows a "0 days"
chip.

- Buttons: **Play** (primary), **Skip the practice** (plain).
- Text unchanged: "Quick brain games for words, math, memory and logic."

### 2.3 Today (`02-today-new.png`, `03-today-five.png`, `03b-today-five-bottom.png`)

Problems: five ideas on one screen (streak chip, goal ring, a two-line sentence about day 24 and
rain checks, Today's five, a stage row). "Daily Grid", "Daily Forge", "Daily Mix" are names used
nowhere else. "New today" four times. "2nd try" beside "One more try". A stage row that repeats the
Games tab. "Share today" shows after one puzzle. A new player sees "0 days" and both "Play stage 1"
and a "Stage 1 · Play" row.

5.2 layout:

```
Today                         [🔥 23 days]    chip hidden while the streak is 0
Monday 21 December
(◔) 1 of 3 games played today                 goal row; done: ✓ Today's goal done
[        ▶  Play Letter Lock        ]         #btn-today, the one primary button
Today's 5 puzzles               1 of 5 done
  Letter Lock                        Play ›
  Mini Sudoku     2 of 3 stars            ✓
  One Path        1 try left    Try again ›
  Number Forge                       Play ›
  Spin Hunt                          Play ›
[ Share today ]                               only when all five are done
```

- **Removed:** the stage row (`#stage-row`) in every state. Stages live on the Games tab.
- **Removed:** the sentence under the button (`#wk-line`) except in two states: new player
  ("3 short games to start") and a broken streak ("Welcome back!"). No mention of spare days here.
- Goal row text: `0 of 3 games played today`, then `1 of 3 …`, `2 of 3 …`, then
  `Today's goal done`.
- `#btn-today` label, first match wins:

| State | Label |
|---|---|
| New player, warm-up not done | Play |
| Stage 1 not finished | Play / Continue |
| A daily puzzle unfinished | Play + the game's name of the first unfinished row, e.g. "Play Letter Lock" |
| All five done, goal not met | Play a game |
| All five done, goal met | Keep playing |

- `daily.slotTitle(slot, game)` returns the game's name for every slot. The daily result sheet and
  the share text use the same names.
- Row sub-lines: none for an untouched puzzle; "Guess 3 of 6" (Letter Lock in progress);
  "1 try left"; "2 of 3 stars"; "Missed".
- `#btn-share-today` is shown only when all five rows are done.
- Streak chip: hidden at 0. `aria-label`: "23 days in a row. Open the calendar".
- Daily rows sit 12 px apart (8 today).

### 2.4 Games (`04-games.png`, `04b-games-bottom.png`, `04c-games-new.png`, `47-locked-toast.png`)

Problems: a new player scrolls past eleven locked rows. "2 stages to Mini Sudoku" and "Finish this
stage to open Math Rush" are two wordings of one idea.

- Stage card: title "Stage 13", the three games (the next one marked "Next"), the bar with
  "1 of 3", the button **Play** or **Continue** (no stage number, no game name in the button).
- Reward line, one wording: "New game after this stage: Math Rush" or
  "New game in 2 stages: Mini Sudoku". Hidden when nothing is left to open.
- All games: owned games, then the next **two** locked games ("Opens after stage 3"), then one
  plain line: "+ 9 more games to unlock". The other locked rows are not rendered.
- A tap on a locked row keeps the toast ("Finish stage 2 to open Mini Sudoku").

### 2.5 Level map (`11-gmap.png`)

Problems: a four-line header ("Spin Hunt levels / 33 of 200 · / Zone 4 of 20 · / about 3.5 h
left"), zone cards with names, "Current" and "Locked" chips, star totals.

- Header: Back, then "Spin Hunt" and one line "Level 34 of 200".
- Section header between groups of ten: "Levels 31–40 · 8 of 30 stars". No zone number, no name,
  no chip, no expand arrow (sections are always open; locked sections show their numbers with a
  lock).
- The floating "Leaf" and "Stem" labels on the path are removed.
- Level buttons at 360 px wide sit at least 8 px apart (6 and 0 today).
- Reached from results → More → All levels only (§2.8).

### 2.6 Me and its sub-screens (`05-me.png`, `05b-me-new.png`, `06-skills.png`, `07-records.png`, `08-trophies.png`, `08b-trophy-sheet.png`)

Problems: five rows where four do; "Bud"; a theme-lock line in the head card; two screens of
numbers (skills, records) with eight record tiles, some odd ("Levels done 151 of 3,000",
"Most stars in a day 0").

- Head card: "Rank 13", the bar, "60 of 580 points to rank 14". Nothing else. New player:
  "Rank 1", "Play your first game to start.", **Play**.
- Rows: **Calendar** ("23 days in a row · best 23"), **Trophies** ("13 of 41"),
  **My scores** ("Brain score 545"), **Settings** ("Text size, sound, theme").
- **My scores** (`#skills`, title "My scores") merges skills and records on one scrolling screen:
  1. "Brain score" and the number, the six bars.
  2. Three tiles: "Best run · 23 days", "Days played · 22", "Levels done · 151".
  3. "Best score per game" list.
  4. Caption: "Based on your play in Brain Games only."
- `#records-screen` and the `#me-records` row are removed. Dropped tiles: Best Focus Score, Most
  stars in a day, Daily words solved, "of 3,000".
- Trophy sheet: name, medal, how it is earned, "Earned 21 Dec 2026", **Close**. No tier line.

### 2.7 Calendar (`09-calendar.png`)

Problems: a four-item legend and a three-line rain-check paragraph.

- Legend, three items: "✓ Played", "★ All 5 puzzles", "💧 Spare day". "Today" is not in the legend
  (the ring is enough).
- Under the grid: "23 days in a row · best 23".
- Then one line: "Spare days: 1 of 3. A spare day covers a day you miss."
  ("You earn one every 5 days" moves to the first time one is earned, on the goal sheet:
  "You earned a spare day.")

### 2.8 Play flow

**First play of a game** (`20-*-intro.png`, `21-*-howto.png`, `22-*-ready.png`,
`48-stage-intro.png`). Today: how-to sheet over an intro card, then Start, then Ready. Three stops.

- First play: the how-to opens straight away. Its last page has **Play** (primary) and
  **Try a practice round** (secondary). Play goes to the Ready overlay. No intro card.
- The how-to's first page has no **Back** button; **Next** is full width. **Close** stays.
- The intro card (`#intro`) is shown only when (a) a twist is new to a player who has played this
  game before, (b) the pace line applies, or (c) the level was opened from the level map. The
  `level % 10 === 0` reason is dropped.
- **"New:" on level 1 is a bug** (§3, B3). On the first start of a game with no plays, the shell
  records `spec.feats` as seen without announcing them.

**HUD** (`23-*-play.png`).

| Game | Problem | 5.2 |
|---|---|---|
| Letter Drift | no prompt | prompt "Make a word" |
| Next Up | no prompt | prompt "What comes next?" |
| Letter Lock | "Guess 1 of 6" and "0 of 6" | hide `#p-progress` |
| One Path | "Board 1 of 2" beside "1 of 25" (squares) | prompt "Draw one line from 1 to 6"; `#p-progress` counts boards: "1 of 2" |
| Number Forge | "Board 1 of 3" beside "1 of 3" | prompt "Make the number" (or "Use every tile"); `#p-progress` stays "1 of 3" |
| Number Forge, One Path | "Start again" also means restart level on the pause sheet | button reads **Clear** |

**Pause sheet** (`13-pause.png`, `50-pause-forge.png`). Six buttons today. 5.2, in this order,
12 px apart:

1. **Resume** (primary)
2. **Restart level**
3. **How to play**
4. **Quit** (plain; asks "Leave this game?" with **Keep playing** (primary) and **Leave**)

Removed: **All levels** (results → More has it) and **Give up** (every game has a clock since 5.1;
with "Play without a clock" on, Quit does the job).

**Results, pass** (`14-results-pass.png`, `43-pass-details.png`). Five actions today.

```
        Level 1 done!
          ★ ★ ★
       3 of 3 stars
   No mistakes. Lovely.
 [ New trophy: Three for Three ]     one banner at most
 [          Next level         ]     primary
 [          Play again         ]     secondary, full width
              Home
            More ⌄
```

- **Share** leaves the card and moves into More.
- More, in order: Score (and "New best"), the game's two stats, the tip, **Share**,
  **Challenge a friend**, **All levels**.
- Removed from More: the points and rank bar, the theme-lock line, the badge chip (the banner
  already says it), the Brain score change.

**Results, fail** (`24-*-fail.png`, `42-fail-details.png`). Good as it is: title, bar with words,
one sentence, **Try again**, **How to play**, Home. Only "Details" becomes "More", with the same
trimmed content.

**Stage done** (`15-wdone.png`): title, the three games with stars, **Play stage 2** (primary),
Home. Removed: the points bonus box and the Share button.

### 2.9 Goal sheet and reminder prompt (`16-goal-sheet.png`, `41-remind-offer-b.png`)

Problems: the goal sheet opens with confetti on top of a "Time ran out" card. The reminder offer
sits inside the same sheet: nine controls (four presets, − 30 min, + 30 min, Yes, Not now,
Continue).

- Goal sheet: flame and number, "Today's goal done", "24 days in a row", **Continue**. One extra
  line when it applies: "You earned a spare day." No points line. Confetti only when the result
  under it is a pass.
- The reminder question is its own sheet (`#modal`), shown after **Continue**, at most twice in a
  save's life (unchanged rule):
  - Title: "Want a reminder tomorrow?"
  - Body: "One reminder a day, at 6:30 PM. You can change the time in Settings."
    (the time is `defaultTime()` as today)
  - Buttons: **Yes, remind me** (primary), **No thanks**.
  - No time picker here. The picker stays in Settings.
- **One sheet at a time.** After a result, at most one of these opens, in this order of priority:
  goal sheet (then its reminder question), rating prompt, What's new. The others wait for the next
  visit to Today.
- What's new for 5.2 has three lines (§5, WP9).

### 2.10 Settings (`40-settings-0.png` to `40-settings-3.png`, `10b-backup.png`, `10c-reset.png`)

Problems: 2,465 px tall at 360 wide (more than three screens), 25 rows, six groups. Sub-lines are
squeezed into a 110 px column: "No timer" takes six lines.

First level, one card, in this order:

| Row | Control |
|---|---|
| Sound | switch |
| Vibration | switch |
| Text size | Normal / Large / Extra large |
| High contrast | switch |
| Play without a clock · "For anyone who needs more time" | switch |
| Daily reminder · "One a day at most" | switch; the time picker shows under it only when on |
| Theme | the swatches and the "Next: …" hint |
| **More settings** | opens `#settings-more` |

`#settings-more` (title "More settings", Back returns to Settings):

- Adjust to me · "Easier after misses, harder after wins"
- Patterns on colours · "Adds stripes and dots to colours"
- Reduce motion
- Word keyboard: A to Z / QWERTY
- Back up, Restore, Reset all progress
- Share Brain Games, Rate Brain Games, What's new, Replay the welcome, Privacy, Word list credits,
  Version

Layout: a row's sub-line sits on its own line under the label and spans the full row width (label
and switch on the first line). Backup sheet buttons: **Copy** and **Share or save**; "Download .txt"
is shown only where the share sheet is not available (the web).

---

## 3. Bugs seen

| # | Where | Bug | Fix |
|---|---|---|---|
| B1 | Glow Grid | `build()` overwrites `spec.k`; recall clock ×1.6, or ×7 to ×14 with Adapt off, on replays and in challenges | §1.3: rename to `lit` |
| B2 | Glow Grid | Unannounced decoy on level 1, same mark as a missed tile | §1.2 to §1.4 |
| B3 | Intro, level 1 of Glow Grid, Number Forge, Odd Bloom, One Path, Missing Piece, Spin Hunt, Math Rush, Twin Turn | "New: …" on the very first level ("New: Multiplication joins in.") | §2.8: record level-1 feats silently on a first play |
| B4 | Glow Grid | Prompt still says "Tap the lit tiles" while the missed tiles are shown | §1.4 |
| B5 | Settings → Back up | "Close" overflows its 56 px button; the ✕ sits outside it (360 and 412) | `.bk-close` gets `width: auto; padding: 0 16px` like `#ht-close` |
| B6 | Settings → Theme, 360 wide | Names break inside a word: "Lavend/er", "Imperia/l Gold" | 4 columns stay; names at 16 px with `overflow-wrap: normal; hyphens: none`, "Imperial Gold" on two lines at the space; if a word still does not fit, 3 columns under 380 px |
| B7 | Settings | Sub-lines wrap in a 110 px column (six lines for "No timer") | §2.10 layout |
| B8 | Settings → Back up | "Player level 13" (old word) | "Rank 13 · 198 levels · 23 days in a row" |
| B9 | Today | "Share today" shows after one puzzle | all five done |
| B10 | Letter Drift, Next Up | Empty prompt row | §2.8 |
| B11 | Letter Lock, One Path, Number Forge | Two counters that disagree or repeat | §2.8 |
| B12 | Goal sheet | Confetti over a failed result | §2.9 |
| B13 | Several | Targets closer than the 12 px of §2.4: daily rows 8, pause buttons 10, reset sheet buttons 10, trophies 10, backup buttons 8 and 0 (Back up / Restore rows excepted, they are one list) | 12 px |
| B14 | How-to | "Back" on the first page | hidden on page 1 |
| B15 | Today behind the welcome sheet | "0 days" chip | hidden at 0 |
| B16 | My scores | "Levels done 151 of 3,000" | "Levels done · 151" |

Not bugs, checked and fine: no console or page errors on any of the 251 captures; no horizontal
overflow; no text under 16 px; every primary button inside the viewport at both sizes; Extra large
text on Today and in Glow Grid (`49-xl-today.png`, `49-xl-today-glow.png`).

Not covered here: the Reminders rows in Settings and the system notification prompt only exist in
the native shells. They need the device run in §4.

---

## 4. Final test plan

### 4.1 Automated (must be green before the tag)

- `npm test` (unit) and `npm run test:e2e` on Chromium, plus WebKit for the e2e suite.
- New tests are listed per work package in §5.
- The layout audit (`auditPage`, `fontAudit`, `targetAudit`) runs over every state in
  `harness.STATES` at the ten viewports, at Normal and Extra large text. Add the new states:
  `settings-more`, `scores`, `remind-sheet`, `glow-review`.
- `tests/clock-budget.test.js` and `tools/time-estimate.mjs` re-run after §1.5; update
  `AVG_SECONDS.glow`.
- Service worker: bump the cache name with the version; `tests/sw.test.js` lists every shipped file
  (no file is added or removed by 5.2 unless `settings-more` gets its own module).

### 4.2 Manual, on a real Android phone and an iPhone

Play it as three people: a child of eight, an adult, a person of seventy-five with Large text.

1. Fresh install. Welcome → Play → practice → Today. Count the taps to the first real game: four or
   fewer.
2. Glow Grid level 1, five times. Nothing lights after the pattern goes dark. Miss a tile on
   purpose, tap a wrong one on purpose, let the clock run out once. Each review reads correctly
   without the legend being explained.
3. Glow Grid: the HUD clock reads 8 s on level 1, with Adjust to me on and off, and when replaying
   level 1 from the level map.
4. Glow Grid at levels 10 (turn), 32 (rings), 52 (mirror), 92 (split flash): the review marks land
   on the right tiles after the turn or mirror.
5. Every game once at level 1: a prompt is on screen, one counter, the clock runs, a fail shows
   "Try again".
6. Today's 5 puzzles: finish all five, Share today appears, the calendar shows the star.
7. Reach the day's goal on a pass and on a fail: one sheet at a time, no confetti on the fail.
8. Reminder: say Yes, allow notifications, check the time in Settings, receive it the next day.
   Say "No thanks" on another save: asked once more at day 3, never again.
9. Settings: every switch works and survives a restart. Text size Extra large: Today, Games, a game,
   results, Settings fit with no clipped word.
10. High contrast and Patterns on colours on: Glow Grid review marks, Ink Clash, Odd Bloom.
11. TalkBack and VoiceOver: Today, one Glow Grid round (the review is read out), results.
12. Update from 5.1.0 with a real save: progress kept, What's new shows once, no "New:" storm.
13. Back button (Android) on every sheet and screen; rotate the phone during a game; background the
    app during the show phase of Glow Grid (the round starts over on return, no heart lost).
14. Airplane mode: everything works.

---

## 5. Work packages

Glow first, then simplifications, then bugs. Each package is one commit series with its tests.

### WP1. Glow Grid: no decoys, right clock, same difficulty

Scope: §1.3 and §1.5.

Acceptance:
- No round at any level, shift or daily seed has a `flicker` field; `build()` returns no `decoys`
  and no `'decoy'` feat; `FEATS` has no `decoy`.
- `build(l, s).k === clockScale(l, s)` for Glow Grid.
- In the running app, level 1 round 1 has `recallMs === 8000` with Adjust to me on, with it off,
  when replaying level 1 from a save on level 5, and from a challenge link.
- `build(1, -7)` is byte-for-byte what 5.1 builds except `recallMs` and the removed fields.

Tests:
- `tests/game-glow.test.js`: update the table rows (level 1: `[5, 6, 8, 'grid5']`; level 17 is
  6×6); replace the decoy overlap test with "cells and rings never overlap"; new test "no round has
  a flicker field, levels 1 to 200, shifts −7, 0, +5, 14 dailies".
- New `tests/spec-k.test.js`: for all 15 games, levels 1 to 200, shifts −7, 0, +5:
  `build(l, s).k === clockScale(l, s)`. This guards every game against B1.
- `tests/clock-budget.test.js`, `tests/difficulty.test.js`, `tests/floor.test.js`: re-run; update
  only pinned `recallMs` and show values.
- `tests/e2e/games.e2e.mjs`: (1) Glow Grid levels 1, 10, 17, 32, 52: from the end of `show` until
  `recall` starts, sampled every frame, no tile has any class but `cell glow-cell`; (2) the four
  clock cases above; (3) `wp2.e2e.mjs` seed drops `'decoy'`.

### WP2. Glow Grid: the review

Scope: §1.4 and §1.6.

Acceptance:
- After any round, each tile is in exactly one of four states and the three marked states match:
  right = lit ∩ tapped, missed = lit − tapped, wrong = tapped − lit.
- No tile is amber outside the `show` phase (computed `background-color` and `box-shadow` contain
  no `--accent`).
- Prompt and live-region texts are exactly those of §1.4. The prompt never reads "Tap the lit
  tiles" during `review`.
- The clock row is empty during `review`; a tap during `review` changes no heart and no score.
- Marks are correct after a turn, a mirror and both (levels 10, 52, 122).
- With High contrast on, each mark keeps 3:1 against the tile and the board.

Tests:
- `tests/e2e/games.e2e.mjs`: drive a round with two right, one wrong, the rest left to the clock;
  assert classes, glyphs, `aria-label`s, prompt text, review length (2000 ms ± 100 on the game
  clock), early exit by tap after 500 ms; a clean round shows "All 6 right!" for 700 ms.
- `tests/a11y-colour.test.js`: the three marks differ by glyph and border style, not only colour.
- `tests/howto.test.js` and `tests/copy.test.js`: new step 3 and tip text.
- Add state `glow-review` to the layout audit.

### WP3. Words

Scope: §2.1 (every row of the table), in UI text, `aria-label`s, share text, toasts, trophies.

Acceptance: none of these strings appears anywhere under `www/` (case-insensitive): "rain check",
"Focus Score", "Zone ", "slip", "Today's five", "Daily Grid", "Daily Forge", "Daily Mix",
"Daily Word", "Daily Path", "2nd try", "Adapt difficulty", "No timer", "Boss beaten",
"Twists so far", "Player level", "h left", " · Bud" and the other rank names.

Tests: `tests/copy.test.js` gets a banned-words list with the strings above, run over `www/**/*.js`
and `www/index.html`. `tests/daily.test.js`, `tests/share.test.js`, `tests/calendar.test.js`:
updated strings.

### WP4. Today and Games

Scope: §2.2, §2.3, §2.4.

Acceptance:
- Today has exactly one `.btn.primary`, no `#stage-row`, no `#wk-line` text outside the two named
  states, the streak chip hidden at 0, daily rows 12 px apart, Share today only with five done.
- At 360×800 a returning player sees the goal row, the button and all five rows with no scrolling.
- Games shows at most two locked rows and the "+ N more games to unlock" line; the stage button
  reads Play or Continue.

Tests: `tests/e2e/daily.e2e.mjs` and `wp3.e2e.mjs`: the label table of §2.3, row sub-lines, the
no-scroll check at 360×800, locked-row count for a new save (two rows, "+ 9 more games to unlock").

### WP5. Me, My scores, calendar, level map

Scope: §2.5, §2.6, §2.7.

Acceptance: Me has four rows; `#records-screen` is gone and its Back route with it; My scores holds
the six bars, three tiles and the per-game list; the calendar legend has three items; the level map
header has two lines and no zone text; All levels is reached only from results → More.

Tests: `wp3.e2e.mjs`, `trail.e2e.mjs`, `tests/calendar.test.js`; remove `records` from
`harness.STATES`, add `scores`.

### WP6. Play flow

Scope: §2.8.

Acceptance:
- First play of any game: how-to → **Play** → Ready → play. `#intro` is never shown on a first play.
- No "New:" line on level 1 of any game for a save with no plays in that game (B3).
- The intro is shown for a new twist on a later level, and not on levels 10, 20, … for that reason
  alone.
- How-to page 1 has no Back button.
- Pause sheet has exactly four buttons; Quit asks first.
- Results pass has one primary, one secondary, Home and More; More holds Share, Challenge a friend
  and All levels.
- Letter Drift and Next Up show a prompt; Letter Lock shows one counter; One Path and Number Forge
  show a boards counter and a **Clear** button.

Tests: `flow5.e2e.mjs`, `howto.e2e.mjs`, `wp4.e2e.mjs`, `onboard.e2e.mjs`: tap counts from a game
row to play (first play: row, Next, Next, Play = 4; later: row = 1), button sets on pause and
results, prompt not empty for all 15 games at level 1, no `#intro-new` content at level 1 for all 15
games.

### WP7. Goal sheet, reminder sheet, one sheet at a time

Scope: §2.9.

Acceptance: the goal sheet has one button; the reminder question is a separate sheet with two
buttons and no picker; no confetti when the result under the goal sheet is a fail; never two of
goal sheet, reminder sheet, rating prompt, What's new visible together or back to back in one visit.

Tests: `tests/remind.test.js` (offer rule unchanged, new copy), `flow5.e2e.mjs` (stub
`native.notifPermission` to `'prompt'`: Continue → reminder sheet → Yes sets `remind.on`),
`tests/rate.test.js` (the rating prompt waits when a goal sheet opened in the same visit). Add
state `remind-sheet` to the layout audit.

### WP8. Settings

Scope: §2.10.

Acceptance: the first level is at most 1,300 px tall at 360 wide with Normal text; `#settings-more`
holds every row listed; every existing `data-set` and `data-pref` control keeps its id and
behaviour; a sub-line never wraps past two lines at 360 wide with Normal text.

Tests: `wp2.e2e.mjs` (rows per screen, heights, each switch persists across a reload), layout audit
states `settings`, `settings-bottom`, `settings-more`.

### WP9. Bug fixes

Scope: §3, the rows not already closed by WP1 to WP8: B5, B6, B8, B13, B15, B16.

Acceptance: as written in the Fix column. `targetAudit` reports no pair closer than 12 px on Today,
the pause sheet, the reset sheet, the backup sheet and Trophies (list rows of one card excepted).

Tests: the layout audit over `backup-sheet`, `modal-reset`, `pause`, `home-five`, `trophies`, and
`settings` at 360 wide (no text node with a break inside a word in `.theme-swatches`).

### WP10. Release 5.2.0

- `package.json`, `APP_VERSION` in `www/js/native.js`, Android `versionName` and `versionCode`,
  iOS `MARKETING_VERSION`, the service worker cache name: 5.2.0.
- `WHATS_NEW['5.2.0']`, three lines:
  - "Glow Grid: no more extra lights after the pattern, and clearer marks for right, missed and
    wrong."
  - "Simpler screens: fewer buttons on Today, pause, results and Settings."
  - "New words: spare days, Brain score, Today's 5 puzzles."
- Store listing "What's new" text: the same three lines.
- Run §4.1 and §4.2. Add a "5.2 changes" section to `DESIGN-v5.md`'s Implementation notes with any
  deviation.

---

## 6. Open points

- Glow Grid's real clock gets shorter (11.0 s to 8.0 s at level 1). If the first week's play shows
  more than half of level 1 tries failing on the clock, raise the constant in `recallMsFor` from
  2 to 3 before touching anything else.
- "Stage" stays as a word on the Games tab. If testers still stumble on it, the fallback is to
  rename it "Set" in one pass through WP3's table.
- The level map is now two taps deeper (results → More → All levels). If replaying old levels turns
  out to be common, add an **All levels** row at the bottom of the Games tab rather than putting it
  back on the pause sheet.

---

## Implementation notes

Where this document left a choice open, the simplest option for a senior or a child was taken.

**Glow Grid (WP1, WP2)**

- No decoys anywhere: `E.decoy*`, `decoysFor`, `FLICKER_MS`, `FEATS.decoy`, the `flicker` phase and
  `.glow-flick` are gone. The lit count is `spec.lit`; `spec.k` is the shell's clock scale for every
  game (`tests/spec-k.test.js`). Level 1 round 1 now has an 8.0 s recall clock with Adjust to me on
  or off, on a replay and from a challenge link (checked in the running app).
- A tap after 500 ms ends a review early, except on the last heart: that review always runs its full
  2000 ms before the results card.
- When the clock runs out, the prompt also names wrong taps if there were any
  ("Time is up · ✓ 2 right · ! 4 missed · ✕ 1 wrong"). The prompt is drawn as parts that break
  between each other, never inside one ("! 4 missed" stays on one line); its text is unchanged.
- The shell's tap mark (the round ✓ or ✕ badge on a tapped tile, 600 ms) can still show during the
  first moments of a review; it is the same mark the tile carries.
- The game API gained `say()` (the shell's polite live region) for the review sentence.
- `AVG_SECONDS.glow` is 111 (was 98): `tools/time-estimate.mjs` now counts 1.05 s a round for the
  review.

**Words (WP3)**

- "Daily word" became "word of the day" in the few places it was a concept (trophies, reminders);
  the play title of a daily puzzle is the game's name and "Today" ("Letter Lock · Today"), and the
  Ready overlay says "Today's puzzle".
- Share text for Today's 5 puzzles: "Brain Games · Today's 5 puzzles · 14 Dec", the count, then one
  game per line ("Mini Sudoku ★★★"). The share card's footer is "Today's 5 puzzles · 14 Dec · 4 of 5"
  and its rows carry the game names.
- The three rank trophies are named "Rank 10", "Rank 25" and "Rank 40" (they were Bud, Garden and
  Grove). Groups of ten have no names: `campaigns.groupName(k)` gives "Levels 31–40" and replaces
  `STAGE_NAMES`; `formatLeft` (the time-left line) is gone.
- Calendar legend marks: a tick, a star and a drop (the star replaces the flower on the grid too).

**Today and Games (WP4)**

- The goal row stays hidden for a brand-new player before the warm-up (state A), as in 5.1.
- A new save owns 3 of 15 games, so Games shows two locked rows and "+ 10 more games to unlock"
  (the spec's "+ 9" assumed 14 games). The count is computed.
- The stage card's button is "Play" when the stage is done as well (it starts the next stage).

**Me, My scores, level map (WP5)**

- "Days played" counts days with the goal done (spare-day days excluded). The three records are one
  row each (icon, words, number), which reads better at 360 wide than three narrow tiles.
- On the level map every group is open and its header is one line; the gate plaques between groups
  are removed entirely; a locked group shows a lock before its header; a tenth level is no wider than
  the others (its crown marks it), so buttons stay 8 px apart. Its "Boss" word under the number
  stays.

**Play flow (WP6)**

- Close on a first play's how-to returns the player to where they were (Today or Games) and counts
  the how-to as seen; the next tap plays. The first play of a daily puzzle or a challenge keeps its
  5.1 behaviour (the sheet, then the round) and its last page also says Play.
- A game never played records its level's twists as seen without a "New:" line, both on the intro
  and when the round mounts. "Next level" on results follows the same intro rule as a Games row.
- One Path's counter always counts boards, so a one-board level shows "1 of 1".
- More stays at the end of the card's scrolling part, just above the action row (Next level, Play
  again, Home), so its list scrolls with the card instead of opening under a fixed bar. More is
  always there, because Share now lives in it (the word of the day included).
- More also drops the group-of-ten / campaign-complete box.
- The stage-done screen keeps its one "New game: …" banner (no button), as the results card does.
- Quit on a level asks "Leave this game?"; a daily puzzle still asks "Leave this puzzle?".
- Give up is gone from pause; One Path and Number Forge keep their `giveUp()` handle, unused.

**Sheets (WP7)**

- The goal sheet's milestone banner and its Share (at 7, 30 and 100 days) are removed: the
  "N days in a row" line says it, and the sheet has one button.
- After "Yes, remind me" the same sheet answers: "Reminder set" ("One reminder a day, at 6:30 PM. You
  can change the time in Settings.") or "Reminder not set" with the reason, and OK (toasts stay off the
  results screens). The question opens only when no other sheet is open; if Continue moves on to the stage screen, the
  question sits over that screen.
- "Visit": a rating moment that comes with or after a goal sheet waits until the player next
  arrives on Today; it is then asked after the usual delay, and a tap still cancels it
  (`rate.route()`).

**Settings (WP8, WP9)**

- Theme has its own header line in the card. On phones under 420 px the invisible twin of Back is
  dropped on More settings so the title stays on one line.
- Download .txt shows only where there is neither the native app nor a share sheet.
- B13: rows of one settings card are one list in the target audit (Back up / Restore).
- The `.setting` sub-line rule uses a full-width third line, indented under the label.

**Tests**

- New: `tests/spec-k.test.js`; Glow Grid's no-flicker sweep (levels 1–200, three shifts, 14 days);
  e2e checks for no light after the pattern (levels 1, 10, 17, 32, 52), the four recall-clock cases,
  the review (marks, glyphs, labels, prompt, live region, 2000 ms and 700 ms, early exit, last heart)
  and marks after a turn and a mirror (levels 10, 52, 122); banned words; Today's label table and
  no-scroll check; first play in four taps; prompts and counters at level 1 of all 15 games; the
  pause sheet; the reminder sheet; the rating gate; Settings heights and switches; B6 and B13.
- Audit states added: `glow-review`, `scores`, `scores-bottom`, `remind-sheet`, `settings-more`,
  `settings-more-bottom`; `records` removed. Test hooks: Glow Grid's `debug.lit/found/wrong/reviews/
  holdReview`, `remind._askNow()`, the harness's `levelsFromResults()` and `openMoreSettings()`.
- The Android device suite reads static screens only: the welcome sheet's "Skip the practice", Today's
  "Play" and "Continue", the how-to's Next … Play on a first play, and the pause question.
