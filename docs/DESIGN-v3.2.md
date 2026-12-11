# Tilebloom 3.2 — simple Home and "Mind Trail"

Status: design spec, not implemented. Builds on DESIGN-v3.md. Target version 3.2.0.

User request (with a screenshot of Home after the daily workout): "The UI looks too clumsy. I want UI
to be very simple and easily understandable and people should be able to go to the next stage once
done for brain games and give it a proper name."

Three problems to fix:

1. Home shows too much: level ring, rank, XP, streak, three game nodes with names and stars, weekday
   dots, weekly goal, a countdown, a theme unlock bar, three Mahjong chips, quests, Focus Score, a
   6-card game grid, Zen Hunt.
2. The brain games dead-end. After three games the card says "Done for today · New workout in 6 h"
   and its button disappears. (Single games can still be played from the grid far down the page or
   from Journey, but nothing on the card says so.)
3. "Today's Focus Workout" is a description, not a name.

Hard constraints kept: `data.schema` stays 2; new state lives under `data.v3`; `data.v3.rev` stays 1;
`body.className` is still written only by `applySettings()` and is not touched by this work; no new
dependencies; no IQ or medical wording (tests/copy.test.js).

---

## 1. Name

**Pick: Mind Trail**
Subtitle (one line, on the card): **Short brain games. Three per stage.**

Alternates: **Focus Path**, **Bloom Trail**.

Why Mind Trail: two short common words, says "thinking games" and "a path you move along", fits the
existing path icon and the Journey tab, makes no claim about results. A quick web search found no app
with any of the three names, but that is not a trademark check: search Google Play and the App Store
for the final pick before release.

Words used everywhere in the UI from now on:

| Term | Meaning |
|---|---|
| Mind Trail | the mode (replaces "Focus Workout" / "workout" in all player-facing text) |
| Stage | one set of 3 games in Mind Trail. Numbered 1, 2, 3 … with no upper limit |
| Game 1 of 3 | position inside a stage |
| Daily goal | finish 1 stage today (drives the streak) |

"Focus Score", "focus games" in store text, and skill names stay as they are.

The six games already group their own 200 levels into "stages" of 10 (Seed, Sprout …). To avoid two
meanings of "Stage" on one screen, see §3.7.

---

## 2. Home screen

### 2.1 What stays, what moves

| Element today | Decision |
|---|---|
| Level ring, rank ("Seedling"), "26 / 220 XP" | Leaves Home. Already shown at the top of the Progress tab and on every results screen. |
| Streak chip (flame + number) | Stays in the header. Tap opens Progress. |
| Settings gear | Stays. |
| Workout card: 3 nodes with names and stars | Becomes the Mind Trail card: 3 small icons only, no names, no stars. |
| Weekday dots, "Weekly goal 1 / 5" | Leave Home. Shown in Progress ("Daily streak" card) and on the stage-complete screen when the daily goal was just reached. |
| "Done for today · Streak · New workout in 6 h 23 min" | Removed. Replaced by one short daily-goal line. No countdown anywhere. |
| "Next: Lavender theme at level 5" bar (`#hub-next`) | Moves to Progress, under the level bar. Still shown on results. |
| Mahjong card | Stays, with one big button. `Levels` becomes a small map icon in the card's corner. `Boards` and `Daily` move to the "More" list below. |
| Today's quests (`#quests`) | Moves to the Progress tab. Quest toasts still appear after a game. |
| Focus Score strip (`#hub-focus`) | Removed from Home. Progress already shows it. |
| "Focus games" grid (6 cards) | Removed from Home. The Journey tab already lists all six with maps; the map icon on the Mind Trail card goes there. |
| "Unwind" / Zen Hunt | Becomes a row in the "More" list. |
| What's-new card (`#whatsnew`) | Stays (hidden most of the time). |
| Bottom nav | Unchanged: Home, Journey, Trophies, Progress. |

Result: Home has a header and three blocks. Each card has exactly one filled button.

### 2.2 Layout, top to bottom (phone portrait)

```
┌──────────────────────────────────────┐
│ Tilebloom                  (🔥 1) (⚙) │  header, 48 px
├──────────────────────────────────────┤
│ Mind Trail                       (🗺) │  card 1  #workout-card
│ Short brain games. Three per stage.  │
│                                      │
│  Stage 2          (◷)──(±)──(▦)      │  stage number + 3 icons
│                                      │
│ ┌──────────────────────────────────┐ │
│ │          Start Stage 2           │ │  #btn-workout, primary, 52 px
│ └──────────────────────────────────┘ │
│ Daily goal done ✓ · 1-day streak     │  #wk-line, one line
├──────────────────────────────────────┤
│ [tiles] Mahjong Solitaire        (🗺) │  card 2  #mahjong-card
│         Bamboo Grove · 2 of 2,000    │
│ ┌──────────────────────────────────┐ │
│ │         Continue Level 2         │ │  #btn-continue / #btn-play
│ └──────────────────────────────────┘ │
├──────────────────────────────────────┤
│ MORE                                 │  micro label
│ ☀  Daily board                    ›  │  #btn-daily   (✓ when done today)
│ ▦  Pick a board                   ›  │  #btn-boards
│ ❀  Zen Hunt · Level 1             ›  │  #btn-hunt
└──────────────────────────────────────┘
  Home      Journey     Trophies   Progress
```

Element by element:

**Header `#hub-head`**
- Left: text "Tilebloom" (class `h2`, weight 800). Not a button.
- Right: `#hub-streak` chip (flame icon + `#hub-streak-n`), then `#btn-settings`. Both ≥ 44×44.
- Remove `#hub-level`, `#hub-rank`, `#hub-xp` from the markup and from `hub.render()`.

**Card 1 — Mind Trail (`#workout-card`, ids kept so wiring and most tests survive)**
- Row 1: title "Mind Trail" (`h2`). Top-right: icon button `#btn-trail-games` (map icon, 44×44,
  `aria-label="All Mind Trail games"`) → `show('journey')`.
- Row 2: `#wk-meta` (class `small`) — subtitle, see state table.
- Row 3: left `#wk-stage` (new, class `h1`): "Stage N". Right: `.wk-slots` with `#wk-slot-0..2`:
  40 px circles with the game icon in its skill colour; done = small check badge; the next one to play
  = accent ring. No names, no stars. The connecting line `.wk-path` stays. Each slot gets
  `aria-label="<Game name>, done|next|to play"`. The slots are not tappable.
- Row 4: `#btn-workout`, class `btn primary`, full width, min-height 52 px. Always visible (never
  hidden again).
- Row 5: `#wk-line` (class `small`), one line, may be empty.
- Removed from the card: `.wk-week-row` (`#wk-week`, `#wk-goal`), `#hub-next`.

**Card 2 — Mahjong (`#mahjong-card`)**
- Head: tile art, "Mahjong Solitaire", `#mj-meta` ("Bamboo Grove · 2 of 2,000"). Top-right:
  `#btn-levels` as a 44×44 icon button (map icon, `aria-label="Mahjong level map"`).
- `#mj-bar` removed (the "2 of 2,000" text is enough).
- One button row, existing logic in `refreshHome()`: `#btn-continue` "Continue <saved title>" and/or
  `#btn-play` "Play Level N". Change: whichever is shown first is always `primary` (today it is
  `tonal` until the workout is complete; delete that toggle in `hub.render()`). When both show
  (a saved Daily/free board plus the next level), `#btn-continue` is primary and `#btn-play` is
  `ghost`, stacked.
- The `.chips` row is removed from this card.

**Block 3 — More (`#more-card`, new, class `card2 more-list`)**
- Label above: "More" (class `micro sec-title`).
- Three rows, each a full-width `<button class="more-row">`, min-height 52 px: 24 px icon, label,
  chevron. Existing ids move here unchanged so `app.js` handlers keep working:
  - `#btn-daily` — "Daily board"; when today's daily is done the chevron is replaced by a check and
    the label reads "Daily board · done". (`refreshHome()` currently rewrites this button's innerHTML;
    update it to the row markup.)
  - `#btn-boards` — "Pick a board".
  - `#btn-hunt` — "Zen Hunt · Level N" (`#zen-meta` keeps the level; "Endless · Level N" after 100).
- The old `#unwind`, `.sec-unwind`, `.sec-games`, `#game-grid`, `#hub-focus` nodes are deleted.

### 2.3 Mind Trail card: copy per state

N = current stage number (`trail.stage`), d = games done in it (0–3), s = shown streak.

| State | `#wk-meta` | `#wk-stage` | Icons | `#btn-workout` | `#wk-line` |
|---|---|---|---|---|---|
| A. Brand new player (no play at all) | Short brain games. Three per stage. | Stage 1 | none done, first ringed | **Start Stage 1** | About 4 minutes |
| B. Stage not started (d = 0), returning | Short brain games. Three per stage. | Stage N | none done, first ringed | **Start Stage N** | daily line |
| C. Mid-stage (d = 1 or 2) | Next: <next game name> | Stage N | d checked, next ringed | **Continue Stage N** | daily line |
| D. Stage just finished (d = 3) | Stage N complete | Stage N+1 | all three of stage N checked | **Start Stage N+1** | daily line |

Daily line (`#wk-line`), independent of the row above:

| Condition | Text |
|---|---|
| Daily goal reached today (`streak.days[today] === 1`) | Daily goal done ✓ · s-day streak |
| Not reached, streak alive (s > 0) | Finish a stage today to keep your s-day streak |
| Not reached, streak was lost (`P.streakBroken`) | Welcome back. Finish a stage to start a new streak |
| Not reached, s = 0 | Finish a stage today to start a streak |

So the screenshot's situation ("daily already done") is state D + first daily line: the card reads
"Mind Trail · Stage 1 complete · Stage 2 · [Start Stage 2] · Daily goal done ✓ · 1-day streak".
The player is never told to wait.

Rain checks ("N rain checks saved") are no longer mentioned on Home; Progress already shows them.

### 2.4 Mahjong card states

| State | Meta | Button(s) |
|---|---|---|
| New player | Bamboo Grove · 1 of 2,000 | **Play Level 1** |
| Saved board for the current level | Bamboo Grove · 2 of 2,000 | **Continue Level 2** |
| Saved Daily/free board | as above | **Continue <title>** + ghost "Play Level N" |
| After level 2,000 | Endless · Level N | **Play Level N** |

### 2.5 Progress tab (receives what left Home)

Order inside `#stats .list`:

1. (new players only) empty-state card: "Your progress will grow here. Start with Mind Trail." +
   button **Start Stage 1** (`#st-start`, calls `env.startWorkout()`).
2. Head card (exists): Focus Score + caption, "Level 4 · Seedling", XP bar, "26 / 220 XP". Add one
   line under the XP text: the next-unlock text (`P.nextUnlock(level).text`, e.g. "Next: Lavender
   theme at level 5"), id `#hub-next` kept on this element.
3. `#quests` card (moved here in index.html, directly after `#stats-v2`). Title stays "Today's quests".
4. "Daily streak" card (renamed from "Workout streak"): calendar, legend "Stage done / Rain check /
   Today", line "Current s · Best b · Rain checks r", plus new line "This week: x of 5 days".
5. Skills, Records, Totals, Games — unchanged.

### 2.6 Fit check

Heights at text size M, portrait, including the 12 px gaps between blocks:

| Block | Height |
|---|---|
| Top padding + header | 8 + 48 |
| Mind Trail card: 16 pad, title row 44, subtitle 18, gap 10, stage/icons row 44, gap 12, button 52, gap 8, line 18, 16 pad | 238 |
| Mahjong card: 16 pad, head 48, gap 12, button 52, 16 pad | 144 |
| More: label 20 + 3 rows × 52 + 8 | 184 |
| Tab bar (`--tabbar-h`) | 60 |

- **320×568**: header + Mind Trail + Mahjong = 56 + 12 + 238 + 12 + 144 = 462 px, tab bar 60 →
  522 ≤ 568. Both primary buttons are on screen without scrolling; "More" scrolls into view. At 320 px
  width the card is 288 px wide and its inner width is 256 px: "Continue Stage 12" and "Continue Level
  2,000" fit on one line at 17 px bold. The stage row is tighter: "Stage 12" at `h1` (28 px, about
  115 px wide) plus three 40 px icons with 16 px gaps (152 px) is 267 px, which does not fit. So below
  360 px wide (existing `@media (max-width: 359px)` block) set `#wk-stage` to 24 px and the icons to
  36 px with 12 px gaps (132 px): "Stage 123" is then about 112 + 132 = 244 px and fits. Four-digit
  stage numbers wrap the icons to a second row (`flex-wrap: wrap`), which is acceptable.
- **360×800**: 462 + 12 + 184 = 658 px + 60 tab bar = 718 ≤ 800. The whole Home fits with no scroll.
- Text size XL (`--fs` up to its max): the title row and stage row may wrap; allow `#wk-stage` and the
  icons to wrap onto two rows (`flex-wrap: wrap`). Buttons keep one line: the labels are ≤ 20
  characters by design.
- Phone landscape (`max-height: 560px`): two columns, Mind Trail left, Mahjong + More right. Replace
  the grid areas with `"head head" "new new" "wk mj" "wk more"`.
- Tablet / wide: `structureHub()` columns become A = [Mind Trail], B = [Mahjong, More].
- The existing e2e assertion "Mahjong play button bottom ≤ 658 px on the small Galaxy" still holds
  (button bottom ≈ 450 px).

---

## 3. Mind Trail progression

### 3.1 What a stage is

- A stage is **3 slots**. Each slot is one game, played at that game's current level
  (`data.games[id].level`, read when the slot is opened — same as `startSlot()` today).
- Stages are numbered from 1 and never run out. Mind Trail has no end: after a game's level 200 its
  endless levels are used, exactly as today.
- Per-game progress is unchanged. Passing a level in Mind Trail raises `data.games[id].level`, stars,
  XP and the campaign maps in Journey exactly as a level played from a map does. Mind Trail is a
  guided order through the six existing 200-level campaigns, not a second set of levels.
- A slot is marked done when its game ends, pass or fail (today's rule). A fail does not block the
  stage; the level simply stays the same for next time.
- A stage is not tied to a calendar day. A half-finished stage is still there tomorrow.

Rough scale: three unlocked games → a level of each per stage; all six unlocked → each game appears
every second stage, so the six campaigns (1,200 levels) take about 400 stages.

### 3.2 Which games a stage contains

`planStage(data)` (pure, in progress.js). Replaces the date-seeded pick in `planWorkout`:

1. `eligible` = `GAME_META` filtered by `isUnlocked` (player-level gates stay: Ink Clash 2, Odd Bloom
   3, Next Up 4).
2. `fresh` = eligible games that were not in the previous stage (`trail.prev`).
3. Order `fresh` by weakest skill first (same comparator as `planWorkout`), ties and the rest by a
   seeded shuffle, seed `hashString('trail-' + stage)`.
4. Take up to 3 from `fresh`, preferring distinct skills (same two-pass loop as `planWorkout`).
5. If fewer than 3, top up from the previous stage's games in seeded-shuffle order.

Effect: with 3 games unlocked every stage has the same three in a new order; with 6 unlocked, stages
alternate between two disjoint sets, so "Next stage" never repeats the game just played.

### 3.3 State (under `data.v3`)

```js
data.v3.trail = {
  stage: 1,        // 1-based number of the stage in progress, or just completed
  slots: null,     // null until planned, else [{ game, level, done, stars, score }] × 3
  prev: [],        // game ids of the previous stage (for §3.2)
  bonus: false,    // stage-complete bonus already paid for this stage
};
```

- Default in `storage.js` `DEFAULTS.v3` and `meta.js` `V3_DEFAULTS`: `trail: null` (null means "not
  migrated yet").
- "Stage complete" = `slots` exists and every slot is done. Home state D is derived from that; there
  is no separate flag.
- "Daily goal done today" = `data.streak.days[today] === 1` (existing data, no new field).
- `data.workout` is no longer read or written by the UI. It is left in the save untouched so a 3.1
  build (or a 3.1 backup restore path) still loads the file.

### 3.4 Migration (existing saves)

`meta.migrateTrail(data, day)`, called from `app.js` right after `meta.migrate(data)` and from
`ensureV3` consumers that run on raw fixtures. Runs only when `data.v3.trail` is null:

| Old save | New `trail` |
|---|---|
| No workout, or `workout.day` ≠ today | `{ stage: W + 1, slots: null, prev: [], bonus: false }` |
| Today's workout partly done | `{ stage: W + 1, slots: copy of workout.slots, prev: [], bonus: false }` |
| Today's workout complete | `{ stage: max(1, W), slots: copy of workout.slots, prev: [], bonus: true }` |

W = `data.v3.counters.workouts` (workouts ever finished). So the player in the screenshot (1 workout,
done today) opens 3.2 and sees "Stage 1 complete · Start Stage 2". Nobody loses a streak, XP, stars or
levels: none of those fields change.

Backups: `backup.js` is unchanged (`V3_REV` stays 1). A 3.1 backup restored into 3.2 has no `trail`
and is migrated by the table above. A 3.2 backup restored into 3.1 ignores `trail`.

### 3.5 Functions (progress.js, pure)

```js
ensureTrail(data)                 // → data.v3.trail, creating the default object if missing
planStage(data)                   // → trail; fills trail.slots per §3.2 when slots is null
stageDone(trail)                  // → number of done slots (alias of workoutDoneCount)
stageComplete(trail)              // → all slots done (alias of workoutComplete)
dailyDone(data, D = today())      // → data.streak.days[D] === 1
tickStage(data, i, summary, D)    // marks slot i done (stars/score = max); see below
advanceStage(data)                // only if stageComplete: prev = slot games, stage += 1,
                                  //   slots = null, bonus = false; then planStage(data)
```

`tickStage` returns `null` unless this tick completed the stage and `trail.bonus` was false. Then it
sets `bonus = true` and returns:

```js
{ stage, daily, streak, milestone, xp, levelUp, unlocked }
```

- If `!dailyDone(data, D)`: `daily = true`; call the existing `completeWorkoutDay(data, D)`;
  `xp = 50 + 5 * min(streak, 10) + 10 * milestone` (today's workout bonus, unchanged).
- Otherwise: `daily = false`; `streak` = current count; `milestone = 0`; `xp = 15` (flat stage bonus).
- XP is added with `addXp`; `logFocus` as today.

`planWorkout`, `tickWorkout`, `workoutDoneCount`, `workoutComplete` stay exported for one release
(tests/progress.test.js uses them) and are marked deprecated in a comment.

### 3.6 Flow, button by button

**Home `#btn-workout`** → `shell.startWorkout()` (name kept; `window.__tilebloom.startWorkout` too):
- stage complete → `advanceStage`, save, open slot 0 of the new stage;
- otherwise → `planStage`, save, open the first slot that is not done.
It never shows the stage-complete screen by itself and never does nothing.

**Intro screen** (in a Mind Trail run, `state.slot != null`):
- `#intro-wk`: "Mind Trail · Stage N · Game k of 3" with the three dots.
- `#intro-stage` (the game's own "Stage 1 · Seed · 3 of 10" line) is hidden in a Mind Trail run.
- Button stays "Start".

**Results screen** (`renderResults`), in a Mind Trail run:

| Situation | Primary `#r-next` | `#r-retry` | `#r-home` |
|---|---|---|---|
| Passed, more slots open | **Next: <game name>** → next open slot | Play again | Home |
| Passed, last slot | **Finish stage** → stage-complete screen | Play again | hidden |
| Failed, more slots open | **Try again** → same level, slot kept | Next: <game name> | Home |
| Failed, last slot | **Try again** → same level, slot kept | Finish stage | hidden |

Changes from today: (1) on a fail the primary is "Try again" instead of moving on; (2) "Play again" /
"Try again" inside a run keep `state.slot` (today they set it to null, which silently drops the player
out of the workout). `tickStage` is safe to call twice for a slot. Outside a run nothing changes
("Next level" / "Try again").

**Stage-complete screen** (`#wdone`, `showWorkoutDone(wsum)`; ids kept):

```
        (✓)  or  (🔥 3)            badge: flame + streak only when wsum.daily
      Stage 12 complete            h1
  ◷ Spin Hunt            ★★★
  ± Sum Sprint           ★★☆       #wd-slots (unchanged)
  ▦ Glow Grid            ★★★
  +55 XP daily bonus               #wd-xp  ("+15 XP stage bonus" when not daily)
  Daily goal done · 3-day streak   only when wsum.daily
  M T W T F S S   2 of 5 days      #wd-week + #wd-goal, only when wsum.daily
 ┌──────────────────────────────┐
 │          Next stage          │  #wd-continue (new), primary big
 └──────────────────────────────┘
             Home                  #wd-home, now class "btn ghost"
```

- **Next stage** (`#wd-continue`) → `advanceStage`, save, open slot 0 of stage N+1 (its intro). This
  is the answer to "go to the next stage once done".
- **Home** (`#wd-home`) → `show('home')`; Home is then in state D with "Start Stage N+1".
- `#wd-next` ("New workout in …") is removed along with `timeToMidnight()` usage. `#wd-focus` and the
  "While you're here" chips (`#wd-extra`) are removed. `#wd-milestone`, `#wd-rain`, `#wd-remind` and
  `#wd-share` keep their rules but only apply when `wsum.daily`.
- Android back on this screen = Home (unchanged).

**Events** (shell.js `finish()`):
- `session` as today; `inWorkout` stays true inside a run.
- `workout` is emitted only when `wsum.daily` — at most once per day, same payload. So
  `v3.counters.workouts`, the "finish today's…" quest, the weekly goal, reminders and the streak
  trophies keep their exact meaning ("days on which the daily goal was reached").
- New: `stage` `{ stage, daily }` on every completed stage (no listener required in 3.2).

### 3.7 The other "stage" (10 levels inside one game)

Keep the data and Journey/level-map wording ("Stage 4 of 20: Leaf") as is; store text and
tests/copy.test.js depend on "3,300 levels in 330 stages". To keep the two meanings apart:

- In a Mind Trail run the intro hides `#intro-stage` (above).
- The results "stage moment" (`#r-stage`, `stageHTML()`) drops the word and number: "Stage 1 · Seed
  complete" → "<Game name> · Seed complete". Applies in and out of a run.
- Home no longer shows per-game stage text at all (grid removed).

A full rename of the per-game groups (for example to "Chapter") is out of scope for 3.2.

### 3.8 Daily goal, streak, quests, reminders

- Daily goal = finish one Mind Trail stage. The first stage completed on a day pays the daily bonus
  and extends the streak; rain checks and milestones work as before.
- It never blocks: every later stage the same day pays the flat 15 XP stage bonus plus normal level XP.
- Weekly goal stays "5 days"; text "x of 5 workouts this week" → "x of 5 days this week".
- Quest 1 text: "Finish today's Focus Workout" → "Finish a Mind Trail stage" (id and metric unchanged).
- Reminder notification: title "Your next Mind Trail stage is ready", body "Three short games, about
  four minutes." (`remind.doneToday()` already falls back to `streak.days`; drop its `data.workout`
  branch.)

### 3.9 Copy changes outside Home

| File | Old | New |
|---|---|---|
| onboard.js card 2 | Four minutes a day / Each day brings a Focus Workout: three quick games. Finish it to grow your streak. | Mind Trail / Three quick brain games make a stage. Finish one a day to grow your streak, or keep going. |
| onboard.js `WHATS_NEW['3.2.0']` | — | "A simpler Home screen" · "Mind Trail: finish a stage, then go straight to the next" · "Quests and your level now live in Progress" |
| share.js | Tilebloom · Focus Workout done · N-day streak | Tilebloom · Mind Trail stage done · N-day streak |
| achievements.js | Finish a Focus Workout. / Finish N Focus Workouts. / N-day workout streak | Finish a Mind Trail stage. / Reach your daily goal on N days. / N-day streak |
| achievements.js, trophies.js group label | Workouts | Daily goal (rename the key in `GROUPS`, the `A(...)`/`series(...)` calls and both lookup maps in trophies.js together) |
| hub.js stats | Start with today's workout. / Start workout / Workout streak / Workout | Start with Mind Trail. / Start Stage 1 / Daily streak / Stage done |
| hub.js, meta.js aria labels | ", workout done" / "no workout" | ", daily goal done" / "no stage" |
| hub.js focus caption | Play a workout to set your Focus Score. | Play a stage to set your Focus Score. |
| README.md, PLAY_STORE.md, fastlane full_description.txt, new changelog | Focus Workout wording | Mind Trail wording (keep "3,300 levels in 330 stages" and the disclaimer) |

---

## 4. Implementation list

### 4.1 Files and functions

| File | Change |
|---|---|
| `www/index.html` | Header: remove `#hub-level`, `.hub-who`; add "Tilebloom" text. `#workout-card`: new title/subtitle, add `#btn-trail-games`, `#wk-stage`; remove `.wk-week-row`, `#hub-next`. `#mahjong-card`: remove `#mj-bar` and `.chips`; `#btn-levels` becomes an icon button in `.mj-head`. Add `#more-card` holding `#btn-daily`, `#btn-boards`, `#btn-hunt` (+ `#zen-meta`). Delete `#hub-focus`, `.sec-title` ×2, `#game-grid`, `#unwind`. Move `#quests` into `#stats .list` after `#stats-v2`. `#wdone`: add `#wd-continue`, restyle `#wd-home`, remove `#wd-next`, `#wd-focus`. Keep the sentence "Reflects your play in Tilebloom only." somewhere in index.html (copy.test.js reads it there) — put it as static caption text in `#stats`. |
| `www/js/progress.js` | Add `ensureTrail`, `planStage`, `stageDone`, `stageComplete`, `dailyDone`, `tickStage`, `advanceStage` (§3.5). Deprecate the workout functions. |
| `www/js/storage.js` | `DEFAULTS.v3.trail: null`. |
| `www/js/meta.js` | `V3_DEFAULTS.trail: null`; new `migrateTrail` (§3.4); `renderQuests` on `screen` id `stats` instead of `home`; copy in `weekDotsHtml`, `weekGoalText`. |
| `www/js/hub.js` | `render()`: rewrite header and card sections per §2.2–2.4, delete next-unlock, week strip, focus strip, game grid, Mahjong primary/tonal toggle. Delete `gameCard`, `ringSVG`, the `#game-grid` click handler, `#hub-focus`/`#hub-level` handlers. `structureHub()`: new column contents, no chip icon patching. `renderStats()`: next-unlock line, renamed streak card, week line, copy. Add `#btn-trail-games` handler. `weekStripHTML`/`weekGoal` stay (used by shell.js). |
| `www/js/shell.js` | `startWorkout`, `startSlot` use `data.v3.trail`; `finish()` calls `tickStage`, emits `workout` only when daily, emits `stage`; `openIntro` trail label and hidden `#intro-stage`; `renderResults` button table (§3.6) and retry keeping the slot; `stageHTML` copy (§3.7); `showWorkoutDone` layout and `#wd-continue`; remove `timeToMidnight` (and its env wiring in app.js / hub.init). |
| `www/js/app.js` | Call `meta.migrateTrail(data)`; `refreshHome()` writes the new `#btn-daily` row markup and the Mahjong button classes; drop `timeToMidnight` from `hub.init`. |
| `www/js/onboard.js` | `startCoached()` uses `planStage`; card 2 copy; `WHATS_NEW['3.2.0']`. |
| `www/js/remind.js`, `quests.js`, `share.js`, `achievements.js`, `trophies.js` | Copy only (§3.8, §3.9); `remind.doneToday` simplification. |
| `www/js/native.js`, `package.json`, `www/sw.js` | `APP_VERSION` / version `3.2.0`; bump `CACHE` to `tilebloom-v9`. |
| `www/css/v3/hub.css` | Header without ring; Mind Trail card rows (`#wk-stage`, 40 px `.wk-node`, no names/stars); Mahjong corner icon; `.more-list` / `.more-row`; delete `.gcard`, `.game-grid`, `.focus-strip`, `.unwind-btn`, `.hub-next`, week-row and `.mj-card .chips` rules; new `order` values and landscape grid areas; `#quests` rules for its new parent. |
| `www/css/v3/flow.css`, `meta.css` | `#wdone` button stack (`#wd-continue` above `#wd-home`); check `#quests` selectors are not scoped to `#home`. |
| `README.md`, `PLAY_STORE.md`, `fastlane/metadata/android/en-US/*` | Copy; add changelog for 3.2.0 (≤ 500 chars). |

### 4.2 Tests to update or add

Unit (`tests/`):

| File | Change |
|---|---|
| `progress.test.js` | Keep workout tests (functions remain). Add: `planStage` picks 3 unlocked games, no repeat of the previous stage when 6 are unlocked, deterministic per stage number; `tickStage` pays the daily bonus once per day and 15 XP after; double tick does not double pay; `advanceStage` only when complete; stage survives a day change. |
| `meta.test.js` | `migrateTrail` three cases (§3.4) + idempotence; `workout` counter rises once per day across several stages. |
| `quests.test.js`, `remind.test.js`, `share.test.js`, `achievements.test.js` | New strings ("Mind Trail", reminder title, share line, group name). |
| `backup.test.js` | Round-trip keeps `v3.trail`; a 3.1 payload without it still decodes. |
| `copy.test.js` | Should pass unchanged if the Focus Score caption stays in index.html; confirm no forbidden words in new copy. |
| `css-scope.test.js`, `contrast.test.js` | Re-run; adjust if they list removed selectors. |

E2E (`tests/e2e/`):

| File | Change |
|---|---|
| `games.e2e.mjs` | "hub renders": assert `#workout-card`, `#mahjong-card`, `#more-card`; drop `#hub-focus`, `#card-*`; locked-game toast test moves to Journey (`#jc-nextup` shows "Unlocks at player level 4"). "Spin Hunt: start from the hub" → start via Journey map or `__tilebloom.startGame`. "daily workout" → rewrite as "Mind Trail": Start Stage 1, 3 games, `#wdone`, streak 1, tap `#wd-continue` → intro shows "Stage 2 · Game 1 of 3"; finish stage 2 same day → streak still 1, `trail.stage` 2; `#wd-home` → `#btn-workout` visible with "Start Stage 3"; next day → streak 2. "unlocks follow player level": read `#hub-next` on the Progress tab and `#jc-ink` in Journey. |
| `wp2.e2e.mjs` | `#card-spin` text check → Journey card; `showWorkoutDone(...)` calls pass `{ stage, daily: true, … }`; primary-button fit checks use `#wd-continue`. |
| `wp4.e2e.mjs` | "fresh hub shows three quest rows and the week row" → open the Progress tab; quest-0 matches /Mind Trail/; week row assertions move to the Progress streak card. Quest assertions after a session: `show('stats')` instead of `show('home')`. |
| `wp5.e2e.mjs` | `#intro-wk` regex ("Game 1 of 3"); the block using `progress.planWorkout` + `startWorkout` → `planStage`; reminder title; `#wd-home` clicks still valid. |
| `harness.mjs` | `wdone.primary` → `#wd-continue`; `showWorkoutDone` argument. |
| `v3.e2e.mjs`, `wp1.e2e.mjs`, `visual-taps.e2e.mjs` | Screenshot/overflow states for `home`, `home-bottom`, `stats`, `wdone` change shape; re-check 320×568 and 360×800 no-overflow and tap-target assertions; coach-mode test must still enter through onboarding → slot 0. |
| `game.e2e.mjs`, `wp3.e2e.mjs`, `tests/device/android.mjs` | Use `#btn-play`, `#btn-continue`, `#btn-daily`, `#btn-levels`, `#btn-hunt`: ids are kept, but `#btn-daily`/`#btn-hunt` now sit lower on Home — add a scroll-into-view if a test taps by coordinates. |
| New `trail.e2e.mjs` | (1) Screenshot-user save (1 workout done today) loads as "Stage 1 complete / Start Stage 2" and can play on. (2) Home at 320×568: both primary buttons inside the viewport; at 360×800: no vertical scroll. (3) Fail in a run → primary "Try again", run continues afterwards. (4) Home has exactly one `.btn.primary` per card. |

### 4.3 Risks

1. **Two meanings of "Stage".** Mitigated in §3.7, but Journey still says "Stage 4 of 20: Leaf". If
   testers stumble, rename the per-game groups in a follow-up (touches store copy and copy.test.js).
2. **Game discoverability.** Removing the grid means single games are reached only through the map
   icon → Journey. Watch for "where did Spin Hunt go" feedback; fallback is a fourth "More" row,
   "All games".
3. **Quests off Home.** Fewer players will see them. Toasts and the results chips remain. If quest
   completion drops, add a one-line row "Today's quests 1 / 3 ›" to "More".
4. **XP pace.** Unlimited stages add 15 XP each on top of level XP that was already unlimited via
   single-game play. Player-level gates (themes, three games) will be reached sooner by keen players.
   Acceptable; tune the flat bonus if needed.
5. **Failing forward.** A stage counts as complete even with three failed games (today's rule for the
   workout and its streak). Making "Try again" the primary button reduces empty stages; requiring a
   pass would reintroduce a block, so it is deliberately not required.
6. **Repetition for new players.** With three games unlocked, every stage is the same three games at
   the next level until player level 2 (about one stage). Fine, but check the first ten minutes.
7. **Test churn.** Roughly ten e2e files reference removed or moved Home elements. Keeping the ids
   `#workout-card`, `#btn-workout`, `#wk-*`, `#wd-*`, `#btn-*` limits it; budget time for the
   screenshot baselines.
8. **Old saves mid-workout at upgrade.** Covered by the migration table; add the three fixtures to
   meta.test.js before touching shell.js.
9. **Service worker cache.** Home markup and CSS change together; bump `CACHE` so nobody gets new
   HTML with old CSS.
10. **Name clearance.** "Mind Trail" was only spot-checked by web search.
