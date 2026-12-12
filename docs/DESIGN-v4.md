# Thinkbloom 4.0 (was Tilebloom): brain games only

Status: design spec, not implemented. Builds on DESIGN-v3.2.md, DESIGN-v3.3.md and GAME-API.md.
Target version 4.0.0. Start only after the 3.3.0 work on `main` is finished and green.

User request (verbatim, typos kept): "Give a better name like Brain Game and make thr UI more simple
and add complex games and instructions as well. If user fails continuously then give instruction, add
i icon for instructions, the make thing is getting more downloads, so focus on how we can get more
download and also, wordle game is still not there add that and add more brain games, only focus on
brain games and remove other stuff, the spin hunt start with level 15 and keep on adding difficulties,
change name of sum sprint and add subtract, multiplication, division etc, make glow grid difficult,
Make the UI overall simple and make it more addictive, if someone is failing again and again then
start slow so make it learn from the user"

What 4.0 does, in one list:

1. New name and store identity: **Brain Games: Thinkbloom** (§1).
2. Removes Mahjong Solitaire, Zen Hunt, the Mahjong daily board, the board picker, daily quests and
   the Journey tab (§2). Old saves keep XP, streak, stars, levels, themes and earned trophies.
3. One Home screen: one big Play button, the daily word, a grid of games. Two tabs: Play and Me (§3).
4. An "i" button and a short illustrated how-to for every game; it opens by itself on the first play
   and after 2 fails in a row (§4).
5. Adaptive pace: each game learns from results and makes the next level easier or harder while the
   level number keeps rising. Replaces "second wind" (§5).
6. Games (§6): the word game becomes a real keyboard word-guess game (**Letter Lock**); Spin Hunt
   starts where level 15 is today and gets new twists; Sum Sprint becomes **Math Rush** with + − × ÷;
   Glow Grid is much harder; four new deeper games (**Mini Sudoku, One Path, Missing Piece, Number
   Chain**). 14 games, 2,800 levels.
7. A growth plan: store listing, share cards, challenge links, rating moments, onboarding to a first
   win in under 30 seconds (§7).

Hard constraints kept: `data.schema` stays 2; new state lives under `data.v3`; `data.v3.rev` stays 1;
the storage key stays `tilebloom.v1`; `body.className` is written only by `applySettings()` and stays
`theme-<id>` (plus ` reduce-motion`); no IQ, medical or "makes you sharper" wording
(tests/copy.test.js); every design is our own; no dark patterns (§3.6).

Numbers in the Spin Hunt, Glow Grid and Math Rush tables were computed from the formulas given here
against the real `curve()`/`trend()`/`timeScale()` in `www/js/progress.js` at commit 502febb. Numbers
for the new games are design targets: the implementer measures them and the difficulty test (§8.3) is
the gate.

---

## 1. Identity

### 1.1 Name

| | Text | Length |
|---|---|---|
| Brand (launcher label, in-app header) | **Thinkbloom** | 10 |
| Play Store title | **Brain Games: Thinkbloom** | 23 of 30 |
| Short description | **Brain games for words, math, memory & logic. 2,800 levels. Offline, no ads.** | 75 of 80 |
| iOS name / subtitle (if shipped) | Thinkbloom / Brain games: word, math, logic | 30 |

Why: "brain games" is the search phrase people type, so it goes first in the title, exactly as
written. "Thinkbloom" keeps the "-bloom" the app already has (package id, rank names, look), says
"thinking", and is one invented word that can be found by name.

Conflict check (web search, 12 Dec 2026, not a trademark search):

- "Thinkbloom": no app, product or company found.
- "BrainBloom" / "Bloom-Brain": several existing brain-training apps (APPLYFT / Findmy LLC; Sophon
  Tech; Coding Minds). So **do not** use "Brainbloom" or "Bloom Brain" anywhere, and do not put
  "bloom" next to "brain" as one word in copy.
- "Mindbloom": existing companies (a telehealth brand and a research tool). Do not use.
- "Nimblit: Brain Games" exists; avoid "Nimbl-" names.

Risk: "-bloom" is a busy suffix in this category. Alternates if the user or a proper clearance says
no, in order: **Brain Games: Witbloom** (search found nothing), **Brain Games: Thinkgrove**,
**Brain Games: Quillo**. Before release the user must search Google Play, the App Store and a
trademark database (USPTO TESS, EUIPO, the Indian IP register) for the final pick.

### 1.2 Application id: keep `com.tilebloom.mahjong`

Recommendation: keep it.

| Keep | Change (e.g. `com.thinkbloom.games`) |
|---|---|
| Same Play listing: installs, ratings, reviews, testers and the 14-day closed test (personal accounts) carry over | New listing from zero; a personal developer account must repeat the 12-testers / 14-days closed test |
| Existing players update in place; saves survive | Existing players never get the update; saves are stranded |
| Package id is visible only in the listing URL and in share links | A cleaner URL; no evidence it changes search ranking |
| No Android / iOS project surgery | Rename in `capacitor.config.json`, Gradle namespace, Java package, iOS bundle id, signing, `share.js`, asset links |

The only case for changing: the app has never been published to production **and** the closed test has
not started. Then it costs one day and the user may prefer the clean id. This is the user's call; the
spec assumes "keep". Internal names that also stay: storage key `tilebloom.v1`, backup prefix `TB1.`,
`window.__tilebloom` (tests use it), the upload keystore name.

### 1.3 Icon

Concept "thinking bloom": on the existing deep green (`#0f3d2e`) rounded square, six rounded petals
arranged as the two halves of a brain seen from above (three petals left, three right, a thin gap
down the middle). Each petal is one skill colour (`--sk-attention`, `--sk-memory`, `--sk-speed`,
`--sk-flex`, `--sk-logic`, `--sk-words`). One small white spark dot sits in the gap. No text, no
letters, no clip-art brain, no light bulb. It must read as "brain" at 48 px and as "flower" at 512 px.

- Files: `www/icons/icon.svg` (source), `icon-192/512/1024.png`, Android adaptive icon (foreground =
  petals at 66% safe zone, background = flat green), monochrome layer for themed icons, iOS AppIcon
  set, `fastlane/.../images/icon.png`. Regenerate launcher sets the same way they were made for 3.x.
- Variant B for a store listing experiment (§7.1): the same petals as a single five-petal flower with
  the spark in the centre (reads less "brain", more "calm").

### 1.4 Naming inside the app

| Old | New | Notes |
|---|---|---|
| Tilebloom | Thinkbloom | header, onboarding, share texts, settings rows ("Rate Thinkbloom", "Share Thinkbloom"), caption "Reflects your play in Thinkbloom only.", disclaimer "Thinkbloom is for practice and fun. It is not a medical product.", `too-old` message, `manifest.webmanifest`, `capacitor.config.json` `appName`, `android/.../strings.xml` (`app_name`, `title_activity_main`), iOS `CFBundleDisplayName`, privacy.html, licenses.html, README, PLAY_STORE.md |
| Mind Trail | (no mode name) | With one Play button the mode needs no brand. Player-facing text says only **Stage N**. "Finish Mind Trail stage 5 to unlock" becomes "Finish stage 5 to unlock". Code names (`trail`, `planStage`) stay |
| Stage (the 10-level groups inside a game: Seed, Sprout …) | **Zone** | Removes the two meanings of "stage" (v3.2 §3.7, v3.3 risk 9). "Zone 4 of 20: Leaf". `STAGE`, `STAGE_NAMES`, `stageInfo` keep their code names; only strings change (journey.js maps, meta.js stage toast, shell.js `stageHTML`, trophies text "Finish N zones") |
| Sum Sprint | **Math Rush** | id stays `sum` (§6.3) |
| Word Vine | **Letter Lock** | id stays `vine` (§6.1) |
| Focus Score, skill names, ranks (Seedling … Grove) | unchanged | |
| Journey tab | removed | per-game level maps stay (§3.3) |
| Progress + Trophies tabs | **Me** | §3.4 |

In-app game names (Letter Lock, Math Rush, Mini Sudoku, One Path, Missing Piece, Number Chain) are
descriptive and were not cleared. Alternates: Letter Lock → "Hidden Word", "Word Dial"; Math Rush →
"Number Crunch", "Quick Calc"; One Path → "Single Line"; Missing Piece → "Pattern Gap"; Number
Chain → "Running Total".

---

## 2. Removal and save migration

### 2.1 What goes

| Area | Removed |
|---|---|
| Modes | Mahjong Solitaire (levels, daily board, free boards, tutorial, hints, undo, shuffle, zoom), Zen Hunt, board picker, Mahjong level map |
| Meta | Daily quests (three rows, toasts, bonus), quest and Mahjong and Zen trophies (kept if already earned, §2.4), "Fastest Mahjong board" record, Journey tab and its total card |
| Screens in `index.html` | `#game`, `#hunt`, `#boards`, `#levels`, `#journey`, `#mahjong-card`, `#more-card` (`#btn-daily`, `#btn-boards`, `#btn-hunt`, `#zen-meta`), `#btn-levels`, `#btn-trail-games`, `#quests`, `#tab-journey`, `#tab-trophies`; settings rows "Dim blocked tiles" (`freeHighlight`) and "Corner numbers on tiles" (`cornerIndex`); the about line "Every deal is generated to be solvable…" |
| JS files deleted | `www/js/engine.js`, `layouts.js`, `faces.js`, `hunt.js`, `levels.js` (after `THEMES` moves, §2.3), `quests.js` is reduced to its week helpers (`weekKey`, `weekDays`, `weekProgress`, `weekDots`, `TUNING.weekTarget/weekXp`) |
| JS trimmed | `app.js`: everything from `const G = {` to the end of the hunt code (`startMahjong` … `panHint`), `renderBoardList`, `renderLevels`, `playMahjongLevel`, `confirmLeaveSaved`, the Mahjong parts of `refreshHome`, `goBack` cases; about 550 of 867 lines. `progress.js`: `mahjong` and `zen` branches of `record()`, `META.mahjong`, the `levels.js` import (see §2.3 for `backfill`), `planWorkout`/`tickWorkout` (deprecated since 3.2). `campaigns.js`: `mahjong`, `zen`, `CHAPTER`, `JOURNEY_CHAPTERS`, `ROMAN`, chapter fields of `stageInfo`. `journey.js`: Journey list, `renderMahjongMap`, `drawMahjong`; keep `renderGmap` and the focus map. `meta.js`: quest payout (`payQuests`), quest view, Mahjong/Zen records, their icons. `achievements.js`/`trophies.js`: groups Mahjong, Zen, Quests retired (§2.4). `hub.js`: Mahjong card, More list, `#mj-meta`, Zen meta. `onboard.js`: carousel (§4.5), old `WHATS_NEW` entries that mention removed modes. `share.js`: `mahjong`, `zen` names. `rate.js`: the `mahjong3` moment. `icons.js`: `zen`, `shuffle`, `bulb`, `undo`, `zoomIn`, `pan`, `sun` if unused afterwards |
| CSS | Mahjong and hunt rules in `www/css/style.css` (tiles, `#board*`, `.toolbar`, `.tool`, `#hunt-*`, `.pan-hint`, `.logo-tile`), `.mj-*` and `.more-*` in `v3/hub.css`, Journey list rules in `v3/journey.css` (map rules stay). Theme blocks (`:root`, `body.theme-<id>`) stay untouched |
| Tests deleted | `tests/engine.test.js`, `tests/levels.test.js`, `tests/quests.test.js` (keep only the week-helper cases, moved to `progress.test.js` or a small `week.test.js`), `tests/e2e/game.e2e.mjs` (all 10 tests are Mahjong / Zen; its two generic cases move, §8.2) |
| Tools | `tools/time-estimate.mjs`: Mahjong and Zen entries. `tools/store-assets.mjs`: Mahjong and Zen scenes |
| Store assets | All 8 phone and 8 tablet screenshots, feature graphic, icon: regenerated (§7.1). Old description paragraphs "MAHJONG SOLITAIRE", "ZEN HUNT", "SMALL GOALS EVERY DAY" (quests) |
| Dependencies | none removed or added in §2. (`@capacitor/filesystem` is added in §7.3 for image sharing.) |

What survives of "other stuff": XP and player level, ranks, the day streak with rain checks, the
weekly strip (5 days a week, shown in Me and on the stage-complete screen; its XP stays), trophies
(one grid), themes, Focus Score and six skills, backup codes, reminders, share, in-app review.

### 2.2 Themes survive; body class unchanged

Themes are cheap, already built, and are an unlock reward. They stay, all eight.

- `THEMES` moves from `levels.js` to a new `www/js/themes.js`:
  `export const THEMES = [{ id: 'jade', name: 'Jade', plv: 1, legacy: 1 }, …]` where `legacy` is the
  old Mahjong-level rule (15, 35, 60, 90, 130, 200).
- Unlock rule: `playerLevel(xp).level >= plv` **or** `(data.level || 1) >= legacy`. The second half
  reads the old Mahjong level from the save so nobody loses a theme they own. New players only ever
  see the first rule. Hint text: "Lavender unlocks at player level 5."
- `applySettings()` is unchanged: `document.body.className = \`theme-${theme}${reduceMotion ? ' reduce-motion' : ''}\``.
- Tests that pin it and must stay green: `tests/e2e/wp1.e2e.mjs` (lines 163–198: `theme-jade`,
  locked swatch stays jade, `theme-night` after a tap), `tests/e2e/v3.e2e.mjs` (71, 86: `theme-jade`,
  `theme-jade reduce-motion`), `tests/e2e/trail.e2e.mjs` (251), `tests/e2e/wp2.e2e.mjs` (48),
  `tests/css-scope.test.js` (`isGlobalClass`), `tests/contrast.test.js` (`body.theme-<id>` blocks vs
  `theme-colors.json`). `game.e2e.mjs:157` (`theme-lavender` after a restore) is deleted with that
  file: re-add the same assertion to the settings test in `wp1.e2e.mjs`. `wp1.e2e.mjs:190` changes to
  `/Lavender unlocks at player level 5/`.

### 2.3 Save migration

Principle: old keys are left in the save and ignored; nothing the player earned is deleted; the app
must load any 1.x, 2.x, 3.x save without an exception.

Legacy keys kept in the file, no longer written: `level`, `stars`, `best`, `daily`, `hunt`, `stats`,
`workout`, `settings.freeHighlight`, `settings.cornerIndex`, `games.mahjong`, `v3.today`,
`v3.counters.questsDone`. `storage.js` `DEFAULTS` drops them for fresh saves except `level: 1` and
`stars: {}` (read by `backfill` and the theme rule) and `games.mahjong` is no longer created
(`GAME_IDS` lists the 14 games; an existing `games.mahjong` object is left alone).

New keys (all under `data.v3`, defaults in both `storage.js` `DEFAULTS.v3` and `meta.js` `V3_DEFAULTS`):

```js
gen: 3,                 // 4 after migrateV4; plain marker, not a schema
pace: {},               // §5: game id -> { shift, fr, wr, last }
help: { seen: {}, auto: {} },   // §4: how-to seen per game; fail count at the last auto-open
feats: {},              // §5.4: game id -> [feature keys already announced]
word: { day: null, guesses: [], done: false, won: false, n: 0, best: 0 },  // §6.1 daily word
warm: false,            // §4.5: warm-up round finished or skipped
```

`meta.migrateV4(data, day)`: called from `app.js` after `migrateUnlocks`. Runs when `v3.gen !== 4`.
Idempotent. Steps:

| # | Step | Why |
|---|---|---|
| 1 | `data.saved = null` | the in-progress Mahjong board cannot be opened any more |
| 2 | `v3.pace[id] = freshPace()` for all 14 games. For a game with an entry in `v3.fails` with `n ≥ 2`: `shift = -4, fr = n`. Then `delete v3.fails` | second wind merges into pace (§5) |
| 3 | Cushion for the three games that got harder at the same level number, only when `games[id].plays > 0`: `spin.shift -= 6`, `glow.shift -= 6`, `sum.shift -= 3` (clamped by §5.2) | a veteran's Spin Hunt level 30 would otherwise jump from "old 30" to "old 44 plus twists" overnight; pace then climbs back with good results |
| 4 | `v3.help.seen[id] = true` for every game with `plays > 0`, **except `vine`** | veterans are not shown how-tos for games they know; the word game's controls changed |
| 5 | `v3.feats[id]` = every feature key active at `build(games[id].level - 1)` for games with `plays > 0` | no burst of "New:" lines for things the player has met |
| 6 | `P.grantUnlocks(data)` with the new stage table (§6.9) | veterans get the new games their finished stages have earned; nobody loses a game (existing rule) |
| 7 | `v3.warm = true` and `v3.coached = true` when the save is not fresh | no warm-up for existing players |
| 8 | Retired trophies: nothing to do; earned ids stay in `v3.ach` (§2.4) | |
| 9 | `v3.gen = 4` | |

Not touched: `xp`, `streak`, `focusLog`, `games[*]` (levels, stars, bests, tops, plays), `v3.trail`
(a half-played stage keeps its slots; no game id was removed), `v3.owned`, `settings.theme`,
`v3.counters.workouts/threeStar/vineIn2`, `v3.records`, `v3.rate`, `v3.remind`, `v3.seenVersion`
(so the What's-new card for 4.0.0 shows to updated players).

Other compatibility points:

- **Focus Score never drops on update.** `skills()` keeps reading `rating(data.games.mahjong)` as a
  frozen entry in Logic's best-K when that object exists. Implement as
  `const LEGACY = { mahjong: 'logic' }` in progress.js; `ALL_GAME_IDS` no longer contains `mahjong`.
  Add a test with a 3.3 fixture: `focus(before) === focus(after migrateV4)`.
- **`backfill()`** (1.x save → XP) still runs for very old saves. It needs Mahjong's difficulty
  number; inline it in progress.js so `levels.js` can be deleted:
  `const legacyMahjongD = (n) => Math.min(1, 0.82 * (1 - Math.exp(-(n - 1) / 130)) + (n % 10 === 0 ? 0.05 : 0));`
  The e2e test "a v1 save migrates: level kept, schema 2, XP credited" stays.
- **Backup codes**: `backup.js` unchanged (`FORMAT` 1, `SCHEMA` 2, `V3_REV` 1). A 3.x code restored
  into 4.0 goes through `migrateTrail`, `migrateUnlocks`, `migrateV4`. A 4.0 code restored into 3.x is
  not a store scenario.
- **Records**: `records.fastestMahjong` and Zen best are no longer shown; the data stays.
- `tests/meta.test.js` gets a "kitchen sink" fixture per era (1.x raw, 2.x, 3.1 with a workout done
  today, 3.2 mid-stage, 3.3 with `fails`) and asserts for each: no throw; `xp`, `streak`, every
  `games[id].level/stars` deep-equal before and after; `focus` not lower; `owned` is a superset;
  `gen === 4`; running it twice changes nothing.

### 2.4 Trophies after the cut

- Active groups: First steps, Stars, Streak, Daily goal, Stages (text now "zones"), Bosses,
  Campaigns, Level, Focus, plus a new group **Words** (§6.1).
- Retired groups: Mahjong (`mj-20`, `mj-100`, `mj-400`, `mj-2000`), Zen (`zen-10`, `zen-100`), Quests
  (the two quest trophies). `achievements.js` marks them `retired: true`. `grant()` never awards a
  retired trophy. The Trophies grid shows a retired trophy **only if it is already in `v3.ach`**, in
  a last group titled "Classic". Unearned retired trophies are not shown and not counted.
- The count line reads "earned / active + earned-retired". The store text must state the number of
  **active** trophies; the implementer counts them after §6 (at commit 502febb there are 40; minus
  8 retired, plus 4 Words trophies of §6.1 and `all-14` = 37; verify and pin in
  `achievements.test.js` and the description).
- `all-six` and `all-ten` stay as they are; add `all-14` "Full House" (play all fourteen games).

---

## 3. UI: simple and hard to put down

### 3.1 Structure

Two tabs instead of four: **Play** (`#home`) and **Me** (`#stats`). Everything else is reached from
those two or happens in the game flow.

| Screen | Id | Reached from | Status |
|---|---|---|---|
| Play | `#home` | tab | rebuilt (§3.2) |
| Me | `#stats` | tab (`#btn-stats`, label "Me", icon `chart` → a person/medal icon) | Progress + Trophies merged (§3.4) |
| Trophies | `#trophies` | Me → "All trophies" | kept as a sub-screen with a back button; no tab |
| Level map | `#gmap` | game intro → map icon | kept |
| Settings | `#settings` | gear on Play and Me | two rows removed (§2.1), one added (§5.6) |
| Intro, Play, Results, Stage complete | `#intro`, `#play`, `#results`, `#wdone` | flow | simplified (§3.5) |
| How-to sheet | `#howto` | "i" buttons, auto | new (§4) |

`TABBED` in app.js becomes `new Set(['home', 'stats'])`. The tab bar keeps its markup and the
`#tab-home` / `#btn-stats` ids; labels "Play" and "Me". On wide screens it stays a rail.

### 3.2 Play screen (Home)

```
┌──────────────────────────────────────┐
│ Thinkbloom                 (🔥 3) (⚙) │  #hub-head, 48 px
├──────────────────────────────────────┤
│  Stage 4                 (◷)─(±)─(▦) │  #wk-stage  +  #wk-slot-0..2
│  ▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░  1 of 3    │  #wk-bar (new)  +  #wk-count
│ ┌──────────────────────────────────┐ │
│ │  ▶  Continue                     │ │  #btn-workout, 64 px, primary
│ │     Next: Math Rush              │ │  second line inside the button
│ └──────────────────────────────────┘ │
│  Finish this stage to unlock One Path│  #wk-reward (icon + text)
│  Play today to keep your 3-day streak│  #wk-line
├──────────────────────────────────────┤
│ ☀ Daily word          New today   ›  │  #btn-word, 56 px row
├──────────────────────────────────────┤
│ GAMES                                │  micro label
│ ┌───────────────┐ ┌───────────────┐  │  #game-grid, 2 columns
│ │ ◷ Spin Hunt   │ │ ▦ Glow Grid   │  │  .gcard[data-game], 72 px high
│ │ Level 12 ▓▓░░ │ │ Level 9  ▓░░░ │  │
│ └───────────────┘ └───────────────┘  │
│ ┌───────────────┐ ┌───────────────┐  │
│ │ ⌨ Letter Lock │ │ 🔒 One Path   │  │  locked card: lock + "Stage 5"
│ │ Level 7  ▓░░░ │ │ Stage 5       │  │
│ └───────────────┘ └───────────────┘  │
│  …                                   │
└──────────────────────────────────────┘
        Play                 Me
```

Rules:

- **One filled button on the whole screen**: `#btn-workout`. Everything else is a row or a card.
- No card titles, no subtitles, no "Mind Trail" heading. `#wk-meta` and `#btn-trail-games` are
  removed. Ids `#workout-card`, `#btn-workout`, `#wk-stage`, `#wk-slot-N`, `#wk-reward`, `#wk-line`
  are kept so wiring and most tests survive.
- `#wk-bar`: a 6 px progress bar, value = games done in the stage / 3 (0, 33, 67, 100%). Beside it
  `#wk-count`: "1 of 3".
- `#btn-workout`: 64 px high, play icon, two lines (line 1 17 px bold, line 2 13 px regular, same
  colour at 85% opacity). `aria-label` = both lines joined.
- `#wk-reward`: as in 3.3 ("Finish this stage to unlock <game>" / "2 stages to <game>"); hidden when
  all 14 are owned.
- `#btn-word` (Daily word row): states in §6.1. Hidden until Letter Lock has been played once (it is
  in stage 1, so from the second visit to Home).
- `#game-grid`: all 14 games in `GAME_META` order, owned first. A card shows icon (skill colour),
  name, "Level N" and a thin bar = levels cleared / 200 (after 200: "Endless · N"). Tap → the game's
  next level (the intro is skipped per §3.5 unless there is something to show). Locked card: lock
  icon, name, "Stage N"; tap → toast "Finish stage N to unlock <game>" and the Play button pulses
  once (one 300 ms scale, not under reduced motion). No card for removed modes.
- What's-new card `#whatsnew` stays above the hero (hidden most of the time).

Copy per state (N = stage number, d = games done, s = shown streak):

| State | `#wk-stage` | Button line 1 | Button line 2 | `#wk-line` |
|---|---|---|---|---|
| A. New player, warm-up not done | Stage 1 | **Play** | 20-second warm-up first | 3 quick games per stage |
| B. Stage not started (d = 0) | Stage N | **Play** | Stage N · 3 games | daily line |
| C. Mid-stage (d = 1, 2) | Stage N | **Continue** | Next: <game name> | daily line |
| D. Stage just finished (d = 3) | Stage N ✓ | **Play** | Stage N+1 · 3 games | daily line |

Daily line (unchanged logic from 3.2, shorter text):

| Condition | Text |
|---|---|
| Daily goal reached today | Done for today ✓ · s-day streak. Keep going if you like. |
| Not reached, streak alive | Play a stage today to keep your s-day streak |
| Not reached, streak was lost | Welcome back. A stage today starts a new streak |
| Not reached, s = 0 | Finish a stage to start a streak |

The player is never told to wait and nothing counts down.

Fit check (text size M): header 56 + hero (16 + stage row 44 + 8 + bar 14 + 12 + button 64 + 8 +
reward 20 + 4 + line 18 + 16 = 224) + 12 + word row 56 + 12 + label 20 + grid. At 320×568 minus the
60 px tab bar: 56 + 12 + 224 + 12 + 56 = 360 px, so the hero, the daily word and the first row of
game cards (72 px) are visible without scrolling. At 320 px a card is (320 − 32 − 8) / 2 = 140 px
wide: "Stepping Stones" at 14 px bold (about 108 px) fits beside a 24 px icon only on two lines, so
the name wraps under the icon row: card layout is icon left, name + meta stacked right, name may
take two lines (card grows to 84 px). Landscape phones: hero left column, word row + grid right.

### 3.3 Level maps

`#gmap` stays as it is (path map per game, zones of 10, boss nodes). Opened from the map icon on the
intro screen (`#intro-levels`, exists) and from a long-press on a game card (optional; not needed for
4.0). "Stage 4 of 20: Leaf" reads "Zone 4 of 20: Leaf".

### 3.4 Me screen

Order inside `#stats .list` (one scroll, no tabs inside):

1. **Head card**: level ring, "Level 7 · Sprout", XP bar "140 / 260 XP", next unlock line
   (`#hub-next`: next theme or rank). Focus Score number with the caption "Reflects your play in
   Thinkbloom only."
2. **Streak card** (`#st-streak`): calendar, "Current s · Best b · Rain checks r", "This week: x of 5 days".
3. **Skills**: six bars (existing).
4. **Trophies strip** (`#me-trophies`, new): "Trophies 12 / 37", the four most recent medals, row
   button "All trophies ›" → `show('trophies')`. The unseen-trophy dot moves from the old tab to the
   Me tab (`#btn-stats .tab-dot`).
5. **Records**: best scores per game, most stars in a day, best Focus Score, daily words solved.
6. **Totals**: "412 of 2,800 levels · 31 of 280 zones".

New-player empty state (exists): "Your progress will grow here." + button **Play** (`#st-start`).

### 3.5 Flow: fewer screens between games

- **Instant next.** From Results, the primary button goes straight to the next game's 1-second Ready
  overlay, skipping `#intro`, unless one of these is true: the game's how-to has not been seen (§4);
  there is a "New:" feature line to show (§5.4); the pace chip changed since the last play of this
  game (§5.5); the level is a boss; the player came from the level map. Add
  `shell.needsIntro(id, level) → boolean` (pure given `data`) and unit-test it.
- **Intro screen** (when shown) is one card: icon, name, "Level N", at most two short lines (news,
  pace chip), **Start**. The rules list `#intro-rules` moves into the how-to sheet; the intro keeps
  the goal line (`#intro-goal`) and best score. Top bar: back, title, `#intro-help` ("i"),
  `#intro-levels` (map).
- **Results**, primary button by case:

  | Case | Primary | Secondary |
  |---|---|---|
  | In a stage, games left | **Next: <game name>** | Home |
  | In a stage, last game | (goes to stage complete automatically after the results sequence; button **Continue**) | |
  | Free play, pass | **Next level** | Play again · Home |
  | Fail, in a stage | **Try again** | Next: <game> (ghost) · Home |
  | Fail, free play | **Try again** | Home |

  A failed stage game still counts as done (3.2 rule), so a struggling player is never stuck.
- **Stage complete** (`#wdone`): flame + streak, "Stage N complete", three slot results, "7 of 9
  stars", reward tile when a game unlocks, XP line. Primary **Play stage N+1** (or
  "Play stage N+1: <new game>" when one was just unlocked). Secondary Home, share icon.
  Removed from this screen: quest lines. Kept: week strip on the first stage of a day, reminder offer.
- **Pause** sheet gains a row **How to play** (same as the "i" button).

### 3.6 Loops that bring people back, and the lines we do not cross

| Loop | What the player sees | Where it lives |
|---|---|---|
| One more game | Results → "Next: Glow Grid" → playing again within about 1.5 s | §3.5 instant next |
| One more stage | Stage complete → "Play stage 5" in one tap; the stage bar on Home is never empty for long | `advanceStage` (exists) |
| Next unlock | A fixed, visible promise: "Finish this stage to unlock Mini Sudoku". 11 unlocks over 17 stages (§6.9), then themes and ranks | `#wk-reward`, reward tile, `#r-unlock` |
| Day streak | Flame in the header; first stage of the day extends it; rain checks protect a missed day (earned every 7 days, max 2) | exists |
| Daily word | One word a day, the same for everyone, with a spoiler-free share line | §6.1 |
| Near miss | "So close: 1 round to go. One more go?" when a fail was at ≥ 75% | exists (3.3) |
| Getting better | Level numbers always rise; pace keeps the game winnable (§5); stars and "New best" on results; Focus Score and skill bars in Me | §5, exists |
| Something new | "New:" feature lines inside the first 10 levels of every game and at set levels later | §5.4 |
| Collection | Trophies with a dot on the Me tab when one is new | exists |

Not allowed, now or later without a new decision by the user:

- No fake timers or countdowns ("offer ends in…"), no energy or lives that refill over time, no
  waiting, nothing sold, no loot boxes, no random rewards.
- No guilt or loss copy ("You will lose everything", crying mascots). Streak text states facts only.
- Notifications only after an explicit opt-in, at most one a day, never between 21:00 and 08:00
  local, and they stop after 7 days without play (the existing 7-notification schedule already does
  this).
- No reward for sharing, rating or inviting. No pre-prompt before the rating sheet (existing test).
- No "play more" nag. After the 5th stage in one sitting the stage-complete screen adds one calm
  line: "Five stages in a row. Good place for a break." The Play button stays.
- Difficulty changes are disclosed (pace chip, §5.5) and can be turned off (§5.6).

---

## 4. Instructions

### 4.1 The "i" button

| Place | Element | Behaviour |
|---|---|---|
| Intro top bar | `#intro-help`, icon `info`, 44×44, `aria-label="How to play"` | opens the how-to sheet for this game |
| Play HUD, right of the score | `#p-help`, same icon and label | pauses the game clock (`shell.pause()`), opens the sheet; closing it shows the 1-second Ready overlay, then play resumes. In memory games (Glow Grid, Stepping Stones, Number Chain) opening help during a "watch" phase restarts that round's show on resume, with no life lost |
| Pause sheet | row "How to play" | same |
| Results, after a fail | text link `#r-help` "How to play" under the tip line | same |
| Daily word | same HUD button | same |

Every game screen therefore has an "i" within reach. The HUD row at 320 px: pause 44 + title + combo
+ score + help 44 fits (title truncates with an ellipsis).

### 4.2 The how-to sheet

`#howto`: a bottom sheet (dialog, `aria-modal="true"`, focus trapped, Escape / Android back closes).

```
┌──────────────────────────────────┐
│ Spin Hunt                    ✕   │
│ ┌──────────────────────────────┐ │
│ │        illustration          │ │  240×140 viewBox SVG, scales to width
│ └──────────────────────────────┘ │
│ 1  Tap 1, 2, 3 … in order.       │  step text, ≤ 60 characters
│            ● ○ ○                 │  pager dots (swipe or tap arrows)
│ [          Got it              ] │  primary; reads "Next" until the last step
└──────────────────────────────────┘
```

- At most **3 steps** per game. Each step: one sentence (≤ 60 characters, no jargon) and one
  illustration. The third step is always the star goal or the main twist.
- Illustration: an SVG scene built by the game module from its own drawing helpers (same glyphs,
  same colours as the game, so it never goes out of date). Animation is two keyframes cross-fading on
  a 1.8 s loop plus a shared "tap ring" (`.ht-tap`, a pulsing 28 px ring at the spot to tap). Under
  reduced motion: the second keyframe only, ring static.
- Features the player has unlocked in this game (§5.4) are listed under the steps as small lines
  ("Hollow tokens are decoys."), so the sheet is also the reference for twists.

Module contract (addition to GAME-API.md):

```js
help: {
  steps: [
    { text: 'Tap 1, 2, 3 … in order.', art: (frame /* 0 | 1 */) => '<svg viewBox="0 0 240 140">…</svg>' },
    { text: 'The board keeps turning. A wrong tap costs 2 seconds.', art },
    { text: '3 stars: finish with a third of the time left.', art },
  ],
},
feats: { counter: 'The middle ring spins the other way.', … },   // key → line (§5.4)
```

`art` is pure (returns a string, no DOM), so a unit test can call every step of every game and check
it parses and has no `<text>` smaller than 10 px. `rules` and `goal` on the module are removed in
favour of `help.steps` (the intro's goal line = text of the last step).

New file `www/js/howto.js`: `open(gameId, { auto = false, onClose })`, `close()`, `isOpen()`.
New CSS `www/css/v3/howto.css`.

### 4.3 When it opens by itself

| Trigger | Rule |
|---|---|
| First play of a game | `!v3.help.seen[id]` → the sheet opens over the intro before Start is enabled. "Got it" sets `seen[id] = true` |
| Repeated fails | After a result, when the game's `pace.fr` (fails in a row on this game, any level, §5) reaches **2**, the sheet opens before the next try of that game, with the heading line "Let's look at this one again". It opens again at `fr = 5` and `fr = 8`, not in between. `v3.help.auto[id]` stores the `fr` it last opened at; a pass resets `fr` and clears the entry |
| A new twist the player fails on | If the level's first-seen feature (§5.4) was shown and the player failed that level, the next intro repeats the "New:" line (no sheet) |

N = 2 because at that point pace has already eased the level once (§5.2): the second fail means the
problem is more likely the rules than the speed. The sheet and the easing arrive together: explain,
then slow down.

The auto-opened sheet has a second button on its last step when `fr ≥ 2`: **Show me** → a 10-second
practice round of that game (§4.4). Skippable with "Got it".

### 4.4 Practice rounds

Each game exports `practice() → spec`: a fixed, tiny, untimed spec (Spin Hunt: 5 numbers, slow, no
twists; Letter Lock: a 4-letter word with two letters locked; Math Rush: three sums; Mini Sudoku: a
4×4 with two cells empty; and so on). The shell mounts it with `api.coach = true`, no lives lost, no
XP, no record, no pace update; it ends in a small "Got it!" panel with **Play level N**. The existing
coach bubble (`#coach`) points at the first thing to tap.

### 4.5 First launch: a win in under 30 seconds

The three-card carousel is removed. First launch (fresh save):

| t | Screen |
|---|---|
| 0 s | One welcome sheet over Home: icon, "Thinkbloom", "Quick brain games for words, math, memory and logic.", button **Play** (and a small "Skip" → Home, sets `warm = true`) |
| 3 s | Spin Hunt practice round (§4.4) with one coach bubble: "Tap 1, then 2, then 3". 5 numbers, slow ring, the clock does not exist |
| ~15–20 s | "Warm-up done!" panel: confetti (not under reduced motion), "+10 XP", button **Start stage 1**. This is the first win. `v3.warm = true`, `v3.coached` handling as today |
| then | Stage 1: Spin Hunt level 1 (how-to already counted as seen), Glow Grid (its how-to opens: 3 short steps), Letter Lock (how-to opens) |

No sign-up, no permissions, no settings before the first win. The reminder offer stays where it is
(after the first daily stage). Settings → "Replay the welcome tour" (`#btn-tour`) replays the warm-up.

---

## 5. Adaptive pace ("learn from the user")

### 5.1 Idea

Every game keeps one small number per player: `shift`, measured in levels. The game is built for
the **effective level** `eff = level + shift` while everything the player sees (level number, map,
stars, unlocks) uses `level`. Fail repeatedly and `shift` goes down: the same level number is served
slower and simpler. Win cleanly and `shift` goes up. A pass always moves `level` up by one, so the
count never stops rising, and the effective level never drops after a pass.

It replaces second wind (3.3): no separate "eased try", no 2-star cap.

### 5.2 State and rules (pure, in progress.js)

```js
data.v3.pace[id] = { shift: 0, fr: 0, wr: 0, last: null }
// shift: levels added to the level number; fr: fails in a row; wr: 3-star passes in a row;
// last: day key of the last recorded play of this game

export const PACE = { min: -30, max: 20, failSteps: [2, 4, 6], belowOne: 7, easePerLevel: 0.06, rustDays: 14, rust: 3 };
export const freshPace = () => ({ shift: 0, fr: 0, wr: 0, last: null });
export function shiftBounds(level)            // → [lo, hi]
export function effLevel(level, shift)        // → Math.max(1, level + shift)
export function clockScale(level, shift)      // → 1 + 0.06 * max(0, 1 − (level + shift)), i.e. 1 … 1.48
export function nextPace(pace, result, level, day)   // → new pace object (does not mutate)
export function rested(pace, level, day)      // → pace after the "rusty" rule; called before build
```

`nextPace(pace, { passed, stars, q, progress }, level, day)`: `level` is the level just played.

| Result | fr | wr | shift |
|---|---|---|---|
| Fail | fr + 1 | 0 | − step, where step = `failSteps[min(fr_new, 3) − 1]` (2, then 4, then 6 for every further fail); **halved, rounded up** when `progress ≥ 0.75` (a near miss needs only a nudge) |
| Pass, 1 star | 0 | 0 | unchanged |
| Pass, 2 stars | 0 | unchanged | + 1 if shift < 0 (drift back towards normal), else unchanged |
| Pass, 3 stars | 0 | wr + 1 | + 1; + 2 instead when `wr_new ≥ 2`; + 3 when `wr_new ≥ 2` and `q ≥ 0.95` (won with lots of time left) |

After the table: `shift` is clamped to `shiftBounds(nextLevel)`, where `nextLevel = level + 1` after
a pass and `level` after a fail:

- `lo = max(PACE.min, −PACE.belowOne − nextLevel)`: the effective position `nextLevel + shift` can go
  at most 7 below level 1. Below level 1 the game cannot get simpler, so every step below 1 adds 6%
  to every clock instead (`clockScale`, up to × 1.48).
- `hi = min(PACE.max, 3 + floor(nextLevel / 3))`: a new player can be pushed at most 3 levels ahead;
  the full + 20 needs level 51.

`rested(pace, level, day)`: if `pace.last` is ≥ 14 days before `day`, `shift −= 3` (clamped), once
(the caller then sets `last = day`). Coming back after a break starts a little slower.

Worked examples (level 6 of a game, shift 0):

| Sequence | level, shift → eff (clock) |
|---|---|
| fail, fail, fail | 6, −2 → 4 · 6, −6 → 1 (× 1.06) · 6, −12 → 1 (× 1.42) |
| …then pass ★★ | 7, −11 → 1 (× 1.30) |
| …then pass ★★★, ★★★ | 8, −10 → 1 (× 1.18) · 9, −8 → 1 |
| From shift 0: ★★★, ★★★, ★★★ | 7, +1 → 8 · 8, +3 → 11 · 9, +5 → 14 |
| near-miss fail at level 40, shift +4 | 40, +3 → 43 |

Guaranteed properties (unit-tested over random result sequences with a seeded RNG):

1. Deterministic: same inputs → same output; no clock, no random numbers.
2. After a pass, `effLevel(level + 1, shift') ≥ effLevel(level, shift)` and `clockScale` does not rise.
3. After a fail, `level + shift` is strictly lower unless already at `lo`.
4. `shift` always within `shiftBounds`.
5. Two fails in a row from shift 0 lower the effective level by 6; three by 12.
6. 1-star passes forever leave `shift` unchanged: the game follows the plain curve.

### 5.3 How games use it

`baseSpec(id, level, shift = 0)` (progress.js) becomes:

```js
{ id, level, shift, eff, d: curve(eff), t: trend(eff), ts: timeScale(eff),
  boss: level % 10 === 0, tag: levelTag(level), k: clockScale(level, shift) }
```

Every game: `build(level, shift = 0)`.

- **Difficulty knobs** (sizes, counts, clocks, tiers, features) read `spec.eff`, `spec.d`, `spec.t`,
  never `level`. Games that call `curve(level)` / `trend(level)` / `topShare(level)` directly today
  (glow, sum, nextup, drift, twin, vine) switch to the spec values.
- **Content** (which numbers, which word, which shapes) stays seeded by the real level:
  `mulberry32(hashString(id + '-' + level))`. So an eased level 12 is not a copy of level 8, and the
  word games never repeat an answer the player has already solved (§6.1 answer table).
- **Boss** is decided by the real level, so every 10th level is still a boss at any shift.
- The shell applies `spec.k` with the existing `easeSpec(spec, k)` when `k > 1` (it already scales
  `deadlineMs`, `limit`, `timeMs`, `perLetterMs`, `recallMs`). New games name their clock fields from
  that list. The per-game `ease()` export and `EASED_Q` are removed.
- `build(level)` with no shift is exactly today's contract, so `tests/difficulty.test.js` keeps
  testing the plain curve. New test: for fixed levels (5, 40, 120) and shifts −10 … +10, each game's
  difficulty measure is non-decreasing in `shift`.

Shell (`shell.js`), replacing `failsOf` / `easedFor` / `noteOutcome`:

```js
function buildSpec(g, level) {
  const cur = level === env.data.games[g.id].level;              // the player's frontier level
  const on = env.data.settings.adaptive !== false && cur && state.mode !== 'daily';
  let p = P.paceOf(env.data, g.id);
  if (on) { p = env.data.v3.pace[g.id] = P.rested(p, level, P.today()); }
  const spec = g.build(level, on ? p.shift : 0);
  return spec.k > 1 ? P.easeSpec(spec, spec.k) : spec;
}
// after a result on the frontier level with adaptive on:
env.data.v3.pace[id] = { ...P.nextPace(p, { passed, stars, q, progress }, level, day), last: day };
```

- **Replays** of an already-passed level (from the map) are always built with shift 0 and never
  change pace. Stars for old levels are earned at the plain difficulty.
- `record()` receives `d: spec.d` (the effective difficulty), so XP and the Focus Score rating reflect
  what was actually played. An eased level pays a little less XP; a stepped-up level a little more.
- No star cap on eased levels. A 3-star pass raises `shift`, so easing cannot be farmed for long.
- The daily word, practice rounds and the warm-up ignore pace.

### 5.4 "New:" lines with a moving effective level

Today `spec.news` fires on the exact level where a feature starts. With pace the effective level can
jump over that level, so news moves to the shell:

- Each spec carries `feats: ['counter', 'colors', …]`: the keys of the features active in it.
- The shell shows, on the intro, the lines of the features not yet in `data.v3.feats[id]` (at most
  two; the rest wait for the next level), from the module's `feats` map, and adds them to
  `v3.feats[id]` when the level starts. `spec.news` is removed.
- A feature that later switches off because the level was eased simply is not in `feats`; when it
  returns it is not announced again.

### 5.5 Telling the player

Shown on the intro (and as the first line of the Ready overlay when the intro is skipped):

| Condition (compared with this game's last play) | Chip (`#intro-ease`, id kept) |
|---|---|
| `shift` fell and `shift < 0` | clock icon · **Taking it slower** · "A bit more room on this level. Your level number stays." |
| `shift` rose and `shift > 0` | bolt icon · **Stepping it up** · "You're on a roll, so this one is a notch harder." |
| otherwise | hidden |

Results after a fail that triggered easing add nothing more; the chip on the next intro is enough.
No numbers are shown ("effective level 9") anywhere in the UI.

### 5.6 Setting and test hooks

- Settings → Play: **Adapt difficulty to me** (`data-set="adaptive"`, default on). Off: every level
  is built with shift 0 and pace is not updated (the stored values are kept).
- `www/dev/play.html?game=spin&level=30&shift=-6` passes the shift to `build`.
- `window.__tilebloom.pace(id)` returns the stored object (e2e).

---

## 6. Games

Shared rules for all games: `build(level, shift)` pure and deterministic; spec starts from
`baseSpec`; `feats` list; timing only through `api.clock`; minimum tap target 44×44 CSS px at 320 px
width unless stated; colour is never the only cue; reduced motion keeps the game and drops the
flourish; `help.steps` (§4) and `practice()` (§4.4). "e" below means the effective level. Boss = every
10th level number.

### 6.1 Letter Lock (`vine`, replaces Word Vine): skill Words

**Decision: it replaces Word Vine.** Two hidden-word games side by side would be the same idea twice.
The id stays `vine` so existing levels, stars and the three word trophies carry over; the tray is
replaced by a full keyboard, which is what the user means by "the real one". Letter Drift (anagrams)
stays as the second word game. Reused from 3.3: `mark()`, the answer and valid lists, the per-level
answer table idea, the solver test. Rewritten: input, layout, look, level plan, daily mode.

**Pitch.** A hidden word. Type a guess, see which letters are locked in, which are in the word but
elsewhere, and which are out. Crack it before the guesses run out.

**Rules**

- One hidden word per level, length `len` (5 at first; 4 to 7 later).
- A guess must be a real word of that length from the guess list (rejected guess: the row shakes,
  "Not in the word list", no guess used).
- After each guess every letter is marked: **Locked** (right letter, right place), **Close** (in the
  word, other place), **Out** (not in the word). Repeated letters are marked the standard way
  (locked first, then close left to right, limited by how often the letter is in the answer).
- The keyboard keys take the best state seen so far for that letter.
- Hints `H`: on the first levels the first letter is shown locked in the first row before any guess.
- Win: guess the word within `G` guesses. Lose: guesses used up, or the clock at 0 on levels that
  have one. The answer is always shown at the end ("The word was PLANT").
- From e ≥ 100, **Keep your locks**: a guess must reuse every locked letter in its place (a rejected
  guess says "Keep the locked letters", no guess used).

**Controls (320 px)**

```
 Guess 2 of 6                         (clock bar from level 25)
 (S)(T)(O)(N)(E)    past guesses: dials 40 px, 4 px gaps
 (P)(L)(·)(·)(·)    active row: next empty dial has a ring
 ( )( )( )( )( )    empty rows
 Q W E R T Y U I O P       keys 26×48 px at 320, 30×52 at 360
  A S D F G H J K L        6 px row gap, 4 px key gap
 [Enter] Z X C V B N M [⌫]  Enter and Delete 40 px wide
```

- A full on-screen QWERTY made of `<button>`s. There is no text input, so the system keyboard never
  opens. Tap a letter: fills the next empty dial. Delete: clears the last. Enter: submits (disabled
  until the row is full). Tapping a filled dial in the active row clears from there.
- Key size: 26 px wide at 320 px is below the 44 px rule and is the accepted exception for this one
  game (ten keys must share the width, as on every phone keyboard). Mitigations, all required: keys
  are 48 px high; each key's hit area extends over the gaps so there is no dead zone between keys;
  the pressed key shows an enlarged preview above the finger (not under reduced motion: a highlight
  only); Delete is always available and a wrong letter costs nothing before Enter.
- Height at 320×568 with 6 rows: HUD 96 + rows 6 × 40 + 5 × 4 = 260 + keyboard 3 × 48 + 2 × 6 = 156
  + gaps 24 = 536 ≤ 568. With 7 letters the dials are (320 − 24 − 6 × 4) / 7 = 38 px. When the stage
  is shorter (landscape phones) only the last three past guesses stay visible and the rest scroll.
- Hardware keyboard on the web: letters, Backspace, Enter.

**Original look (not the daily word game's)**

- Dials are **circles** on a thin horizontal rail, not squares in a grid. Our palette, not
  green / yellow / grey.
- State is shown by shape and mark first, colour second:

  | State | Shape and mark | Colour token | Key on the keyboard |
  |---|---|---|---|
  | Locked | solid filled circle, dark letter, a small padlock notch at the bottom | `--sk-words` | filled, same colour |
  | Close | circle with a thick dashed ring, no fill, two small arrows (↔) under the letter | `--sk-attention` | dashed outline |
  | Out | small flat disc at 45% opacity, letter struck through | text colour, dimmed | dimmed, struck through, still tappable |
  | Empty / typing | thin ring; the active one has an accent ring | `--line` / `--accent` | plain |

- Letter contrast ≥ 4.5:1 on every state in all eight themes and in high contrast (add to
  `tests/contrast.test.js`).
- Reveal: dials turn like a combination lock, 120 ms apart; reduced motion: marks appear at once.
- `aria-label` per dial and key: "P, locked", "L, in the word, other place", "O, not in the word". A
  polite live region reads each result ("Guess 2: 1 locked, 2 close").
- Never use the other game's name, grid, colours or emoji-square share format anywhere in the app or
  listing (`tests/copy.test.js` already bans the name).

**Difficulty**

Length and guesses come from a cycle indexed by the real level, selected by the band of `e`:

| e | Lengths (cycle by `level % cycle.length`) | Guesses G | Hint H | Answer pool | Repeated letters | Clock | Keep your locks |
|---|---|---|---|---|---|---|---|
| 1–3 | 5 | 6 | 1 (first letter) | tier A | no | none | no |
| 4–24 | 5 | 6 | 0 | tier A | no | none | no |
| 25–49 | 5, 6 | 6 | 0 | tier A | from e 40 | 240 s → 200 s | no |
| 50–99 | 5, 6, 4, 6 | 5 | 0 | A + B | yes | 200 s → 150 s | no |
| 100–149 | 6, 5, 7, 4 | 5 | 0 | A + B | yes | 150 s → 120 s | yes |
| 150+ | 6, 7, 6, 5, 7, 4 | 4 | 0 | A + B | yes | 120 s → 90 s | yes |

Boss levels: no hint, clock × 0.8 (a 180 s clock on bosses before level 25). The clock is linear in
`d` inside a band and scaled by `ts`.

| Level (shift 0) | Length | Guesses | Hint | Clock | Extras |
|---|---|---|---|---|---|
| 1 | 5 | 6 | first letter | none | |
| 10 (boss) | 5 | 6 | none | 180 s | |
| 25 | 6 | 6 | none | 240 s | six letters |
| 50 (boss) | 4 | 5 | none | 160 s | fewer guesses, tier B words, repeats |
| 100 (boss) | 6 | 5 | none | 120 s | keep your locks; 7 letters two levels on |
| 200 (boss) | 6 | 4 | none | 72 s | four guesses |

**Answers.** `answerFor(level, len)`: for each length a seeded shuffle of that length's answer pool;
the level takes the entry at its own index, skipping words that break the band's rules (tier,
repeats). Because the index is the real level, a word never repeats for a player however the length
changes with pace. **Solver gate** (build-time memo and unit test): a simple solver (keep the
candidates consistent with the feedback, guess the first; candidates = answer list of that length)
must solve the level within `G` guesses under its rules; otherwise the next word in the shuffle is
taken. This removes trap words ("_ATCH" families) at 4 and 5 guesses.

**Word data** (extends v3.3 §3; regenerate with `tools/build-words.mjs`):

- Add **length 7** to both lists (v3.3 measured + 81 KB raw for the valid list; expect about
  + 40 KB in the bundle).
- **Guess list** for Letter Lock = the valid list plus SCOWL size 70 for lengths 4–7, so that fewer
  real words are rejected (the v3.3 valid list has 5,096 five-letter words; players of this genre
  expect about twice that). Same hard block list. Letter Drift keeps the smaller valid list. Budget:
  word data ≤ 260 KB raw in total; if size 70 breaks it, drop it for length 7 first.
- Answers: unchanged rules (common words, American spelling, three-layer block list, one human
  read-through). The new 7-letter answers need the same read-through.
- Load the lists with a dynamic `import()` when a word game first opens (§7.6).

**Stars.** `spare = G − used`, `need = G ≥ 5 ? 2 : 1`, `guessPart = clamp(spare / need, 0, 1)`.

| Solved with | G = 6 or 5 | G = 4 |
|---|---|---|
| `spare ≥ need` | 3 stars | 3 stars (in 3 or fewer) |
| `spare = 1` and `need = 2` | 2 stars | (not possible) |
| the last guess | 1 star | 1 star |

As `q`: without a clock `q = 0.45 + 0.55 · guessPart` (0.45, 0.725, 1.0). With a clock
`q = 0.85 · (0.45 + 0.55 · guessPart) + 0.15 · clamp((left / time) / 0.3, 0, 1)`: the clock can cost
the third star but never decides between 1 and 2. Goal line: "3 stars: solve it with 2 guesses to
spare" ("with a guess to spare" when G = 4). Fail: `progress = most letters locked in any guess /
len`, `near = "4 of 5 letters locked"`.

**Daily word** (`mode: 'daily'`)

- One word a day, the same for every player: `vine.buildDaily(dayKey)` → 5 letters, 6 guesses, no
  hint, no clock, tier A, no repeated letters; answer = seeded pick with
  `hashString('daily-word-' + dayKey)`, skipping any word used in the previous 365 days (computed, not
  stored). No pace, no level change.
- Home row `#btn-word`: "Daily word · New today" → "Daily word · Guess 3 of 6" (resumes; guesses are
  saved in `v3.word.guesses` after each Enter) → "Daily word · Solved in 4 ✓" or "Daily word · Not
  this time". After it is finished the row opens the finished board (read-only) with the share button.
- Reward: + 30 XP for a solve, + 5 for a miss; `v3.word.n` (solved count) and `v3.word.best` (fewest
  guesses). It does **not** affect the day streak (that stays "finish a stage") and is never required.
- Share line (text): `Thinkbloom daily word · 12 Dec · 4/6` then one line per guess made of
  `●` (locked) `◐` (close) `○` (out), then the link. Our own marks, not coloured squares.
- Trophies, new group **Words**: `dw-1` "First Word" (solve a daily word), `dw-7`, `dw-30` (solve 7 /
  30), `dw-2` "Two and Through" (solve one in 2 guesses). Existing `vine-10`, `vine-2` keep ids;
  their text says "Letter Lock".

**Spec fields**: `{ ...base, feats, len, hints, guesses, repeats, strict, timeMs | null, answer }`.
Exports: `build`, `buildDaily`, `mark`, `answerFor`, `solve(answer, G, rules) → guessesUsed | 0`,
`shareRows(guesses, answer)`. Debug surface for tests: `answer()`, `keyEl(letter)`, `rows()`.

### 6.2 Spin Hunt (`spin`): skill Attention

**Level 1 now plays like today's level 15.** All curve-driven knobs use `b = e + 14`
(`d = curve(b)`, `t = trend(b)`), and new knobs keyed on `e` keep adding difficulty to level 200.

| Knob | Rule |
|---|---|
| Numbers `N` | `min(28, round(6 + 19·d) + floor(e / 50))`; boss + 2 (cap 28) |
| Decoys (hollow tokens) `G` | `(t ≥ 0.45 ? round((t − 0.45)·20) : 0) + floor(e / 40)`, capped at `37 − N` (the board has 37 slots) |
| Turn speed | `omega = 18 + 30·d + 12·clamp((e − 50) / 150, 0, 1)` degrees per second |
| Time limit | `(3 + N·(2.8 − 1.1·d)) · ts · (1 − 0.15·clamp((e − 60) / 140, 0, 1))` |
| On from level 1 | counter-rotating middle ring, colour noise, tumbling numbers (today's thresholds 0.25, 0.30, 0.35 are all below `t` at `b = 15`) |
| Existing twists, earlier | decoys `t ≥ 0.45` → e 7; direction changes (sway) `t ≥ 0.50` → e 12; every ring its own speed `t ≥ 0.60` → e 24; board flip `t ≥ 0.75` → e 51 |
| New: **Count down** (`down`) | e ≥ 30, on levels with `level % 5 === 3`: find N, N − 1, … 1. Prompt and HUD say "Count down from 17" |
| New: **Times table** (`step`) | e ≥ 80, on levels with `level % 5 === 1`: tokens show multiples of m (m = 2, 3 or 5, seeded): "Find 3, 6, 9 … in order" |
| New: **Swap** (`swap`) | e ≥ 110: every 6 s two unfound tokens trade places over 400 ms (taps on those two are ignored while they move). Reduced motion: cross-fade |
| New: **Blink** (`blink`) | e ≥ 150: every 4 s a third of the unfound tokens fade to 25% for 1.2 s (still tappable) |

Computed (shift 0):

| Level | Numbers | Decoys | One turn every | Time limit | Per number | Twists active |
|---|---|---|---|---|---|---|
| today's 15 (reference) | 13 | 0 | 12.2 s | 33.9 s | 2.61 s | counter, colours, tumble |
| **1** | 13 | 0 | 12.2 s | 33.9 s | 2.61 s | counter, colours, tumble |
| 10 (boss) | 17 | 1 | 11.0 s | 41.3 s | 2.43 s | + decoys |
| 25 | 18 | 3 | 9.7 s | 40.9 s | 2.27 s | + direction changes, ring speeds |
| 50 (boss) | 24 | 7 | 8.7 s | 49.6 s | 2.07 s | + count down (levels ending 3, 8) |
| 100 (boss) | 27 | 10 | 7.3 s | 49.3 s | 1.83 s | + flip, times table |
| 200 (boss) | 28 | 9 | 6.0 s | 42.6 s | 1.52 s | + swap, blink |

`feats` keys: `counter, colors, tumble, ghosts, sway, speeds, flip, down, step, swap, blink`. Stars,
score, slip penalty (2 s), near-miss line: unchanged. Difficulty measure (existing) must stay
monotone; `step`/`down` levels count as + 10% in the measure so the every-5th-level pattern does not
break "never drops" (`every: 5` window).

`practice()`: 5 numbers, omega 12, no twists, no clock. Also used as the warm-up (§4.5).

### 6.3 Math Rush (`sum`, was Sum Sprint): skill Speed

Same trial game (one problem at a time, 4 answer buttons, 3 lives, per-problem deadline), with all
four operations arriving early and deeper problem types later. `d = curve(e + 7)`. 20 problems, 25
on a boss. All answers are whole numbers ≥ 0; division is always exact.

| Tier | From e | Problem types (the level mixes the current tier with the one below, share `pTop` 0.60 → 0.85 as today) | "New:" line |
|---|---|---|---|
| 1 | 1 | a + b and a − b within 20 | |
| 2 | 4 | **×**: tables of 2, 3, 4, 5, 10 | Multiplication joins in. |
| 3 | 8 | **÷**: by 2, 3, 4, 5, 10; two-digit ± without carrying | Division joins in. |
| 4 | 15 | × and ÷ up to 9 × 9; two-digit ± with carrying | The full times table. |
| 5 | 25 | missing number: `? × 7 = 56`, `45 − ? = 12`, `? ÷ 4 = 6`; × up to 12 | Find the missing number. |
| 6 | 40 | two steps: `a × b + c`, `a × b − c`, `a + b − c`; **which sign?** `6 ? 7 = 42` with answer buttons + − × ÷ | Two steps in one. |
| 7 | 60 | order of operations `a + b × c`; brackets `(a + b) × c`; two-digit × one-digit | Mind the order. |
| 8 | 80 | **typed answers**: the last 5 problems use a number pad instead of choices; ÷ with three-digit numbers; squares up to 15 | Type the answer. |
| 9 | 120 | three steps `a × b − c ÷ d` (exact); percent of (10, 20, 25, 50% of round numbers); half of the problems typed | Percent and three steps. |

Deadline per problem: `base = (6.0 − 2.5·d) · ts` seconds; × 1.35 for two-step, × 1.7 for
three-step and order-of-operations, + 2.5 s for typed answers (through the runner's existing
`deadlineFor(trial)`).

| Level | Tier | Operations | Example | Base deadline |
|---|---|---|---|---|
| 1 | 1 | + − | 14 − 6 = ? | 5.29 s |
| 4 | 2 | + − × | 4 × 5 = ? | 5.18 s |
| 10 (boss) | 3 | + − × ÷ | 40 ÷ 5 = ? | 4.97 s |
| 25 | 5 | all, missing number | ? × 7 = 56 | 4.56 s |
| 50 (boss) | 6 | all, two-step, which sign | 6 × 7 − 5 = ? (5.58 s) | 4.14 s |
| 100 (boss) | 8 | all, order, typed | (8 + 4) × 6 = ? typed (8.9 s) | 3.75 s |
| 200 (boss) | 9 | all, three-step, percent, typed | 25% of 240 = ? | 3.47 s |

- Number pad (typed answers): digits 0–9 in a 3×4 grid with Delete and OK, keys ≥ 64×48 px at
  320 px; the typed number shows in the `?` slot; OK submits; a wrong answer shows the right one for
  700 ms.
- Distractors: as today (± 1, ± 2, ± 10, digit swap, neighbouring operation), plus for
  order-of-operations the left-to-right result (e.g. 2 + 3 × 4 → 20) is always among the choices.
- `evaluate(text)` (the independent checker used by the unit test) gains brackets, `%` and operator
  precedence; the test checks every trial of levels 1..200 at shifts −5, 0, + 5.
- Stars and goal: the trial runner's (`GOAL`). `feats`: `mul, div, table, missing, twostep, sign,
  order, typed, percent`.
- Rename: `name: 'Math Rush'` in `GAME_META`, `sum.js`, `campaigns.js` `NAMES`, `share.js`,
  `COACH_TEXT.sum` ("Tap the answer"), trophies text, store text. The id, CSS prefix and save key
  stay `sum`.

### 6.4 Glow Grid (`glow`): skill Memory

Much harder from the first level: a 4×4 board with 5–6 lit tiles and a short flash at level 1 (today
that is level 15, with a longer flash), then decoys, turns, a second kind of light and a split flash.
`d = curve(e + 14)`.

| Knob | Rule (today in brackets) |
|---|---|
| Grid | 4×4 while e < 8; 5×5 while e < 30; 6×6 after (3×3 until level 4; 6×6 from 38) |
| Lit tiles per round | mean `2.2 + 9.5·d + e / 100`; rounds run from mean − 1 to mean + 1, rising; cap `floor(0.45·g²)` = 7 / 11 / 16 |
| Rounds | 5, boss 7 (same) |
| Flash time | `350 + n·(170 − 80·d)` ms for n tiles (`500 + n·(220 − 100·d)`) |
| Recall time | `(1.5 + 0.9·n) · ts` s (`(2 + 1.2·n) · ts`) |
| Decoy flickers (hollow outlines) | 1 from e 5, 2 from e 25, 3 from e 80 (2 from level 65) |
| Turn before recall | quarter turn from e 15 (level 32); **mirror** (left-right flip, with a ⇋ badge) as an alternative from e 60; **turn and mirror** in the same round from e 130 |
| New: **Two lights** (`kinds`) | e ≥ 40: `2 + floor(3·d)` extra tiles light up at the same time as hollow rings with a dot. Only the filled ones count. A tap on a ring tile is a slip |
| New: **Split flash** (`split`) | e ≥ 100: the pattern is shown in two halves, one after the other (each for 60% of the flash time). Tap all of them, any order |

Computed (shift 0; n = the middle round):

| Level | Grid | Lit per round | Flash for n | ms per tile | Recall | Twists |
|---|---|---|---|---|---|---|
| today's 1 (reference) | 3×3 | 3–4 | 1.32 s (n 4) | 329 | 6.8 s | none |
| **1** | 4×4 | 5–7 | 1.19 s (n 6) | 198 | 6.9 s | none |
| 10 (boss) | 5×5 | 6–8 | 1.26 s (n 7) | 180 | 7.8 s | 1 decoy |
| 25 | 5×5 | 7–9 | 1.31 s (n 8) | 163 | 8.7 s | 2 decoys, turn |
| 50 (boss) | 6×6 | 9–11 | 1.43 s (n 10) | 143 | 10.5 s | + two lights (4 rings) |
| 100 (boss) | 6×6 | 11–13 | 1.51 s (n 12) | 126 | 12.3 s | + mirror, split flash, 3 decoys |
| 200 (boss) | 6×6 | 13–15 | 1.61 s (n 14) | 115 | 13.9 s | + turn and mirror |

- Filled versus ring tiles differ by shape (solid versus outlined with a centre dot), not hue.
- Stars unchanged ("3 stars: a flawless run, no slips"). Near-miss line unchanged.
- `feats`: `grid5, grid6, decoy, turn, mirror, kinds, split, both`.
- Target pass rate for a first-time player at level 1: about 70%. If testers land below 55%, move
  the mean's constant from 2.2 to 1.8 (one tile fewer); pace covers the rest.

### 6.5 Mini Sudoku (`sudoku`, new): skill Logic

**Pitch.** Fill the grid so every row, column and box has each number once.

**Rules**

- 4×4 grid (boxes of 2×2, numbers 1–4), later 6×6 (six boxes, each 3 cells wide and 2 cells high,
  numbers 1–6). Some cells are given.
- Tap an empty cell, then a number. A right number stays. A wrong number shakes, is not placed and
  costs one of 3 lives ("live check": no dead ends, no guessing whether the grid is still valid).
- The level ends when the grid is full (pass), lives are gone or the clock runs out (fail). Early
  levels have two small puzzles, bosses three.
- From e ≥ 80 some levels add **Diagonals**: both long diagonals must also hold each number once
  (drawn as two faint lines; the prompt says so).

**Controls**

- Grid cells ≥ 46 px at 320 px (6×6: (320 − 24 − 5 × 3) / 6 = 46). Selected cell has an accent ring;
  its row, column and box are tinted. Number pad below: 4 or 6 keys ≥ 44×52 px plus **Notes** toggle
  (6×6 only: small pencil marks, free) and **Erase** (notes only).
- A number that is complete (placed in every row) is dimmed on the pad. Tapping a number with no
  cell selected highlights that number in the grid.
- Hint button (bulb, top right of the stage): fills the selected cell, or the easiest cell when none
  is selected. One hint per puzzle; a level solved with a hint earns at most 2 stars.

**Generation (in `build`)**: start from a base solved grid; apply seeded symmetries (digit
permutation, row and column swaps inside bands and stacks, band and stack swaps, transpose for 4×4);
remove cells in a seeded order while (a) the solution stays unique (backtracking counter stops at 2)
and (b) the puzzle is solvable with the level's allowed techniques. Diagonal levels start from a
seeded backtracking fill that satisfies the diagonals.

| e | Grid | Puzzles | Givens | Techniques needed | Clock (all puzzles) |
|---|---|---|---|---|---|
| 1–7 | 4×4 | 2 | 8 → 7 | single candidate | 120 s |
| 8–24 | 4×4 | 2 | 6 → 5 | + hidden single | 110 → 90 s |
| 25–49 | 6×6 | 1 | 18 → 15 | singles | 240 → 210 s |
| 50–99 | 6×6 | 1 | 14 → 12 | singles, at least 4 hidden | 210 → 180 s |
| 100–149 | 6×6 | 1 | 11 → 10 | + pairs; diagonals on levels ending 5 | 180 → 160 s |
| 150+ | 6×6 | 1 | 10 → 9 | pairs; diagonals on odd levels | 160 → 140 s |

| Level | Grid | Puzzles | Givens | Clock | Notes |
|---|---|---|---|---|---|
| 1 | 4×4 | 2 | 8 | 120 s | half the grid is given |
| 10 (boss) | 4×4 | 3 | 6 | 135 s | |
| 25 | 6×6 | 1 | 18 | 240 s | first 6×6, notes appear |
| 50 (boss) | 6×6 | 1 | 14 | 190 s | |
| 100 (boss) | 6×6 | 1 | 11 | 160 s | pairs needed |
| 200 (boss) | 6×6 | 1 | 9 | 125 s | diagonals on neighbours |

**Stars**: `q = 0.5·(lives left / 3 → 1, 0.5, 0) + 0.5·clamp((left / time) / 0.3, 0, 1)`; hint used →
`q ≤ 0.79`. Goal line: "3 stars: no mistakes and time to spare". Fail: `progress = cells filled /
cells to fill`, `near = "3 cells to go"`. Measure for the difficulty test:
`m = empties · (g / 4)² · techniqueWeight / clockSeconds`, `every: 3`.

**Accessibility**: givens are bold, entries regular weight and accent colour (weight carries the
difference). Cells are buttons labelled "row 2, column 3, empty" / "…, 4, given". Reduced motion: no
shake, a red outline for 300 ms instead.

**Spec**: `{ ...base, feats, g, box: [w, h], puzzles: [{ givens: [..], solution: [..], diag }], timeMs }`.
Exports: `build`, `solveCount(grid, g, diag, limit)`, `techniques(grid)`. Debug: `solution(i)`,
`cellEl(r, c)`, `padEl(n)`.

### 6.6 One Path (`path`, new): skill Logic

**Pitch.** Draw one line from 1 to the last number, through every square, hitting the numbers in order.

**Rules**

- A square grid with K numbered dots. Start on 1 and drag through neighbouring squares (up, down,
  left, right). The line must pass the dots in order, end on the last one, and cover **every**
  square exactly once.
- Any line that does this is accepted (the puzzle does not need a unique answer).
- Walls (thick edges between two squares) cannot be crossed. No lives: the only limit is the clock.
- Early levels have two small boards per level.

**Controls**

- Drag from the 1 dot or from the line's head. Dragging back over the last square undoes it. Tapping
  any square already on the line cuts the line back to it. **Reset** button (free) and **Hint**
  button (shows the next 3 squares of a stored solution, starting from the longest prefix of the
  player's line that matches it; one per board; hint → at most 2 stars).
- Squares ≥ 42 px at 320 px for the largest grid (7×7: (320 − 24) / 7). Input is drag, so the 44 px
  tap rule applies to the buttons, not the squares. The line is 40% of a square wide with round
  joins; covered squares are tinted; the count "18 / 25" is in the HUD.
- Keyboard (web) and switch access: arrow keys extend the line, Backspace undoes.

**Generation**: a seeded random Hamiltonian path on the g×g grid (backbite moves, `20·g²`
iterations); dot 1 = first square, dot K = last, the others at evenly spaced positions along the
path with a seeded jitter of ± 1; walls are placed only on edges the stored path does not cross.

| e | Grid | Boards | Dots K | Walls | Clock (all boards) |
|---|---|---|---|---|---|
| 1–7 | 4×4 | 2 | 5 | 0 | 60 s |
| 8–24 | 5×5 | 2 → 1 from e 15 | 6 → 5 | 0 | 90 → 60 s |
| 25–49 | 5×5 | 1 | 4 | 3–5 | 60 → 50 s |
| 50–99 | 6×6 | 1 | 6 → 5 | 4–6 | 90 → 75 s |
| 100–149 | 7×7 | 1 | 7 → 6 | 6–8 | 120 → 100 s |
| 150+ | 7×7 | 1 | 5 → 4 | 6–8 | 100 → 85 s |

| Level | Grid | Boards | Dots | Walls | Clock |
|---|---|---|---|---|---|
| 1 | 4×4 | 2 | 5 | 0 | 60 s |
| 10 (boss) | 5×5 | 2 | 6 | 0 | 80 s |
| 25 | 5×5 | 1 | 4 | 4 | 60 s |
| 50 (boss) | 6×6 | 1 | 6 | 5 | 80 s |
| 100 (boss) | 7×7 | 1 | 7 | 7 | 105 s |
| 200 (boss) | 7×7 | 1 | 4 | 8 | 75 s |

Fewer dots is harder (less guidance); walls on the solution's off-edges prune wrong turns but make
the board look and feel tighter. The implementer must confirm with testers that each step in the
table is harder, and may trade walls for dots.

**Stars**: `q = clamp((left / time) / 0.4, 0, 1)`; hint used → `q ≤ 0.79`; goal "3 stars: finish
with 40% of the time left". Fail: `progress = squares covered on a valid prefix / squares`,
`near = "4 squares to go"`. Measure: `m = g² · (g² / K) / clockSeconds`, `every: 3`.

**Accessibility**: dots show numbers (not colours); the line has one colour with a lighter head.
Reduced motion: no line-draw animation. Live region: "Reached 3", "All squares covered".

**Spec**: `{ ...base, feats, g, boards: [{ dots: [[r, c], …], walls: [[r, c, 'r' | 'd'], …], sol: [cellIndex, …] }], timeMs }`.
Exports: `build`, `valid(board, line) → { ok, covered, nextDot }`. Debug: `sol(i)`, `cellEl(i)`.

### 6.7 Missing Piece (`piece`, new): skill Logic

**Pitch.** Eight tiles follow a hidden rule. Pick the ninth.

**Rules**

- A 3×3 matrix of picture tiles with one empty place (bottom right at first, anywhere later). Below
  it, 4 or 6 option tiles. Exactly one fits the rules of the rows (and, later, columns).
- Trial game on the shared runner: 8 matrices per level (10 on a boss), 3 lives, a deadline each.
- A tile is drawn from five attributes: **shape** (circle, triangle, square, pentagon, star, cross),
  **count** (1–4 copies), **fill** (empty, striped, solid), **turn** (0°, 45°, 90°, 135°), **size**
  (small, medium, large). Fill uses stripes, not a second colour.
- Rule kinds per attribute: *same* along the row; *step* (+ 1 each tile); *one of each* (each row has
  the three values in some order); *sum* (count 1 + count 2 = count 3, or minus); *overlay* (tiles
  are 3×3 dot patterns; the third is the first two laid over each other, with dots that appear in
  both removed).

| Tier | From e | Rules per matrix | Options | Wrong options | Empty place | Deadline |
|---|---|---|---|---|---|---|
| 1 | 1 | 1 attribute (same or step); others fixed | 4 | differ in the rule attribute | bottom right | 20 s |
| 2 | 8 | 2 attributes | 6 | each breaks one rule | bottom right | 20 → 18 s |
| 3 | 20 | 2–3, with "one of each" | 6 | each breaks exactly one rule | bottom right | 18 → 16 s |
| 4 | 40 | 3 attributes incl. turn | 6 | each differs from the answer in exactly one attribute | last row, any | 16 → 14 s |
| 5 | 70 | + count sums; rules may run down columns | 6 | as tier 4 | anywhere | 15 → 13 s |
| 6 | 110 | + overlay patterns with one more attribute | 6 | as tier 4, plus the plain union for overlays | anywhere | 14 → 12 s |

Tiers mix with the one below (`pTop` 0.60 → 0.85, as in Math Rush). Deadline
`= tierBase · (1.15 − 0.3·d) · ts`.

| Level | Tier | Rules | Options | Deadline | Matrices |
|---|---|---|---|---|---|
| 1 | 1 | 1 | 4 | 20.0 s | 8 |
| 10 (boss) | 2 | 2 | 6 | 19.0 s | 10 |
| 25 | 3 | 2–3 | 6 | 17.0 s | 8 |
| 50 (boss) | 4 | 3 | 6 | 14.5 s | 10 |
| 100 (boss) | 5 | 3–4, sums, columns | 6 | 13.0 s | 10 |
| 200 (boss) | 6 | overlay + 1 | 6 | 11.5 s | 10 |

**Build guarantees** (unit-tested with an independent checker): enumerating every possible tile for
the empty place, exactly one satisfies all rules of the matrix; that tile is among the options
exactly once; no two options are identical; from tier 3 every wrong option breaks at least one rule.

**Controls**: matrix tiles 88 px at 320 px (3 × 88 + 2 × 6 = 276); options in a 3×2 grid, each
≥ 92×64 px (`data-v="0..5"`). A tap on an option answers at once.

**Stars**: runner `q`, `GOAL`. Fail: runner's near line ("2 more answers needed"). After a slip the
right option is ringed and the rule is named for 1.2 s ("Count goes up by one"): the game teaches.
Measure: `m = (tier + pTop) · 1000 / deadlineMs · options / 4`, `every: 2`.

**Accessibility**: one hue; differences are shape, count, stripes, angle, size. Options are labelled
"option 1 … 6"; each tile has a text description ("2 striped triangles, medium") used for
`aria-label`, so the game works with a screen reader. Copy rule: never call it a "test"; no score
that looks like a quotient.

**Spec trial**: `{ cells: [tile × 9, one null], hole, options: [tile × 4 | 6], answer, rules: [{ attr, kind, axis }] }`,
tile = `{ shape, count, fill, turn, size }` or `{ dots: [0|1 × 9], … }`. Exports: `build`,
`fits(trial, tile)`, `tileSvg(tile)`, `describe(tile)`.

### 6.8 Number Chain (`chain`, new): skill Memory

**Pitch.** Start with a number. Steps flash by: + 4, × 2, − 3. Keep the running total in your head.

**Rules**

- A round shows a start number, then `k` step cards one at a time (each for `stepMs`, with a 200 ms
  gap), then asks for the result. Nothing stays on screen.
- 6 rounds per level (8 on a boss), 3 lives. A wrong answer or a timeout costs a life; the chain is
  then replayed quickly with the running total shown under each step.
- Every running total stays a whole number from 0 to 200; division is exact.
- From e ≥ 60, **Look back**: after some rounds one extra question asks "What was step 2?" (four
  choices). It costs a life when wrong.
- From e ≥ 120, **Two chains**: cards alternate between a ◆ chain and a ● chain, each with its own
  start number; after the last card the game says which one to answer.

**Controls**: early levels answer with 4 choice buttons (≥ 136×56 px). From e ≥ 20 the answer is
typed on the number pad from Math Rush (shared component `games/numpad.js`). The "i" button during
the show phase restarts the round (§4.1).

| Knob | Rule |
|---|---|
| Steps `k` | `clamp(round(2.6 + 4.6·d), 3, 7)` |
| Step time | `stepMs = 2000 − 1100·d` |
| Operations | ± 1–9 from e 1; × 2, × 3 from e 10; ÷ 2, ÷ 3 from e 25; ± two-digit and × 4, × 5 from e 50; ÷ 4, ÷ 5 and "double" / "half" word cards from e 90 |
| Answer | choices while e < 20, typed after |
| Answer time | `(4 + 0.5·k) · ts` s; + 2 s when typed |
| Look back | e ≥ 60, share of rounds `0.2 + 0.3·d` |
| Two chains | e ≥ 120, on levels with `level % 3 === 0`; each chain has `ceil(k / 2)` steps |

| Level | Steps | Step time | Operations | Answer | Extras |
|---|---|---|---|---|---|
| 1 | 3 | 1.82 s | ± | 4 choices | |
| 10 (boss) | 4 | 1.65 s | ± , × 2, × 3 | 4 choices | 8 rounds |
| 25 | 5 | 1.44 s | + ÷ 2, ÷ 3 | typed | |
| 50 (boss) | 6 | 1.22 s | + two-digit, × 4, × 5 | typed | |
| 100 (boss) | 7 | 1.02 s | all | typed | look back |
| 200 (boss) | 7 | 0.91 s | all | typed | look back, two chains on every third level |

**Stars**: as Glow Grid ("3 stars: a flawless run, no slips"; one slip = 2 stars). Fail:
`progress = rounds finished / rounds`, `near = "1 round to go"`. Measure:
`m = k · opsWeight · 1000 / stepMs · (typed ? 1.3 : 1)`, `every: 2`.

**Accessibility**: step cards are large text (≥ 40 px), high contrast, with the operation sign
spelled out for screen readers ("times 2") through a live region. Reduced motion: cards swap without
a slide. ◆ / ● chains differ by symbol and position (left / right), not colour.

**Spec**: `{ ...base, feats, rounds: [{ start, steps: [{ op, v }], answer, options | null, look: { index, options } | null, chains: 1 | 2 }], stepMs, recallMs }`.
Exports: `build`, `run(start, steps) → totals[]`.

Backlog, not in 4.0 (one line each, so the next request has a starting point): **Slide Sort**
(3×3 → 5×5 sliding number puzzle, move budget), **Colour Echo** (colour + tone sequence),
**Maze Memory** (see the maze for 3 s, then walk it blind).

### 6.9 Roster, unlock order, first session

14 games, `GAME_META` in this order (order = which new game comes first, as in 3.3):

| # | Id | Name | Skill | Unlocks after stage | 3.3 value | Long game |
|---|---|---|---|---|---|---|
| 1 | `spin` | Spin Hunt | Attention | start | start | |
| 2 | `glow` | Glow Grid | Memory | start | start | |
| 3 | `vine` | Letter Lock | Words | start | start | yes |
| 4 | `sum` | Math Rush | Speed | 1 | 1 | |
| 5 | `sudoku` | Mini Sudoku | Logic | 2 | new | yes |
| 6 | `drift` | Letter Drift | Words | 3 | 3 | |
| 7 | `ink` | Ink Clash | Flexibility | 4 | 2 | |
| 8 | `path` | One Path | Logic | 5 | new | yes |
| 9 | `stones` | Stepping Stones | Memory | 7 | 5 | |
| 10 | `piece` | Missing Piece | Logic | 9 | new | |
| 11 | `odd` | Odd Bloom | Attention | 11 | 7 | |
| 12 | `chain` | Number Chain | Memory | 13 | new | |
| 13 | `twin` | Twin Turn | Logic | 15 | 9 | |
| 14 | `nextup` | Next Up | Logic | 17 | 12 | |

- A reward after stages 1, 2, 3, 4, 5, then every second stage to 17: eleven "new game" moments. The
  deeper new games are spread through it (stages 2, 5, 9, 13) so each sitting of the first week has
  one.
- Existing players: `owned` never shrinks (3.3 rule). `grantUnlocks` in `migrateV4` adds what their
  finished stages earn under the new table. Someone at stage 20 gets all four new games; the planner
  still introduces them one per stage (3.3 rule: one unplayed game per stage, in slot 1).
- `plv` (the 3.2 rule) stays only for `ownedFor()`.
- Planner additions (`planStage`): (1) **at most one long game per stage** (`long: true` on `vine`,
  `sudoku`, `path`), so a stage stays around 4–6 minutes; (2) stage 1 stays fixed: Spin Hunt, Glow
  Grid, Letter Lock.
- Skills: `SKILL_K` unchanged (attention 2, memory 1, speed 1, flex 1, logic 2, words 1), so adding
  games can only raise a skill. Logic's candidates are twin, nextup, sudoku, path, piece and the
  frozen legacy Mahjong rating (§2.3).
- Totals: 14 × 200 = **2,800 levels in 280 zones**, then endless. `campaigns.js`: `CAMPAIGNS`,
  `CAMPAIGN_IDS`, `FOCUS_IDS`, `NAMES`, `AVG_SECONDS` (re-measure all 14 with
  `tools/time-estimate.mjs`).

**First session** (new player, about 6 minutes):

| Step | Game (level) | What the player meets |
|---|---|---|
| Warm-up | Spin Hunt practice | 5 numbers, untimed. First win at about 20 s (§4.5) |
| Stage 1, game 1 | Spin Hunt 1 | 13 numbers, three rings, 34 s. The first tap is untimed (coach) |
| Stage 1, game 2 | Glow Grid 1 | how-to (3 steps), 4×4, 5–7 tiles. Expect a slip or two: this is the "a bit hard" moment; a fail still moves on, and pace eases level 1 for next time |
| Stage 1, game 3 | Letter Lock 1 | how-to, 5 letters, first letter given, 6 guesses, no clock |
| Stage complete | | Day-1 flame, **Math Rush unlocked**, "Play stage 2: Math Rush" |
| Stage 2 | Math Rush 1 + two starters at level 2 | + and −; multiplication arrives at level 4. Reward: **Mini Sudoku** |

---

## 7. Getting more downloads

Growth for a free offline app with no ad budget comes from four places: being found in Play search
(listing text), being chosen from the results (icon, screenshots, rating), being kept (retention is a
ranking input and the source of ratings), and being passed on (shares). The work below is ordered by
expected effect.

### 7.1 Store listing (ASO)

**Texts** (`fastlane/metadata/android/en-US/`):

- `title.txt`: `Brain Games: Thinkbloom`
- `short_description.txt`: `Brain games for words, math, memory & logic. 2,800 levels. Offline, no ads.`
- `full_description.txt` (keywords in the first three lines and in the headings; each important
  phrase 2–4 times in natural sentences, no lists of keywords, no competitor names, no claims):

```
Thinkbloom is a collection of 14 brain games: word puzzles, mental math, memory games and logic
puzzles in short levels you can play anywhere. 2,800 levels, then endless play. Offline, free and
with no ads.

★ ONE TAP TO PLAY
Press Play and get three quick brain games. Finish the stage, unlock a new game, keep your streak.

★ WORD GAMES
• Letter Lock: guess the hidden word. Every guess shows which letters are locked in, close or out.
  Unlimited words, plus one daily word that is the same for everyone.
• Letter Drift: untangle floating letters into a word.

★ MATH GAMES
• Math Rush: add, subtract, multiply and divide against the clock, then missing numbers, brackets
  and percentages.
• Number Chain: follow the steps and keep the running total in your head.
• Next Up: find the rule behind a number sequence.

★ LOGIC PUZZLES
• Mini Sudoku: quick 4×4 and 6×6 sudoku.
• One Path: draw one line through every square.
• Missing Piece: find the tile that completes the pattern.
• Twin Turn: spot the same shape, turned.

★ MEMORY AND ATTENTION GAMES
• Glow Grid, Stepping Stones: remember what lit up.
• Spin Hunt, Odd Bloom: find it fast while everything moves.
• Ink Clash: follow the rule when your eyes say otherwise.

★ IT ADAPTS TO YOU
Stuck? The next try gives you more room and a short how-to. On a roll? It steps up. Your level
number only ever goes up.

★ YOURS, OFFLINE
No ads, no account, no tracking, nothing to buy. Works without internet. Colour-blind-friendly,
bigger text, high contrast and reduced motion settings. 8 themes and N trophies to earn.

Thinkbloom is for practice and fun. It is not a medical product.
```

  (N = the active trophy count of §2.4.) Keyword coverage: brain games, word games / word puzzle,
  math games / mental math, memory games, logic puzzles, sudoku, daily word, offline, no ads, puzzle
  games for adults (add one sentence "Made for adults and teens who like a short daily puzzle." if the
  target audience form says 13+).
- `changelogs/default.txt` (≤ 500): "New name: Thinkbloom, now all about brain games. New: Letter
  Lock (guess the hidden word, with a full keyboard and a daily word), Mini Sudoku, One Path, Missing
  Piece and Number Chain. Math Rush now has + − × ÷. Spin Hunt and Glow Grid are tougher. Every game
  has an ⓘ how-to, and levels now adapt: slower when you are stuck, harder when you fly. Mahjong and
  Zen Hunt have been retired; your XP, streak, themes and trophies are kept."
- Category: **Games → Puzzle** (keep; Word and Educational are alternatives to test later, one change
  at a time). Tags: choose up to five from the Console's list; first choices "Puzzle", "Brain games"
  or "Logic" if offered, "Word", "Number" / "Math", "Offline".

**Graphics**

- Feature graphic (1024×500): the icon petals large on the left; right side, on the deep green:
  line 1 "Brain Games" (the largest text), line 2 "Words · Math · Memory · Logic", small line "Offline
  · No ads". No device frame, no screenshots inside it.
- Phone screenshots, 8, portrait 1080×1920, each = a caption band (two lines, ≤ 30 characters each)
  over a real screen rendered by `tools/store-assets.mjs`:

  | # | Screen | Caption |
  |---|---|---|
  | 1 | Home with the Play button and game grid | 14 brain games. One tap to play. |
  | 2 | Letter Lock mid-game, two guesses marked | Guess the hidden word |
  | 3 | Math Rush with a × problem | Mental math: + − × ÷ |
  | 4 | Mini Sudoku 6×6 half filled | Quick sudoku |
  | 5 | One Path with the line half drawn | One line. Every square. |
  | 6 | Glow Grid mid-flash | Train your memory |
  | 7 | Missing Piece matrix | Find the pattern |
  | 8 | Stage complete with flame and unlock tile | Daily streaks. No ads. Offline. |

  Tablet set: the same eight at 1920×1200 landscape. "Train your memory" is a description of the
  activity, not a claim about results; keep it or use "Memory games" if in doubt.
- Promo video (optional, 20–30 s, landscape): six 3-second clips of real play (screens 2–7), end card
  with the icon and name. The script can be captured by `tools/store-assets.mjs` with Playwright
  video; the user uploads it to YouTube and pastes the link.

**Experiments and upkeep (user, in Play Console, after launch)**: store listing experiment 1: icon A
vs B (§1.3); experiment 2: screenshot 1 = Home vs Letter Lock first; experiment 3: short description
with "sudoku" in it. One at a time, two weeks each. Reply to every review in the first months
(reviews with replies get revised upward). Watch "Android vitals" (crash rate and ANR rate above the
bad-behaviour thresholds reduce visibility).

### 7.2 Rating prompt

Ratings and their count drive both ranking and conversion. Keep the policy rules of `rate.js` (native
sheet only, no pre-prompt, never from a button, no incentive). Changes:

| | 3.x | 4.0 |
|---|---|---|
| Eligibility | 8 sessions, 3 play days, 2 days since install | **6 sessions, 2 play days, 1 day since install** (earlier, still after a return visit) |
| Moments | 3-star free-play result, stage complete, 3-star Mahjong win | **stage complete that extended the streak to ≥ 2 days**; **3-star result on a boss level**; **daily word solved in ≤ 4 guesses**; a **game unlock** reward tile (delay 2.5 s) |
| Never | within 2 min of a fail | same, plus: never in the first session, never while a how-to auto-opened in this session (the player was struggling) |
| Cooldown | 60 days, max 3 a year | same |

`DELAY` gains `word: 2500, unlock: 2500`; `mahjong3` is removed. `tests/rate.test.js` and the three
rate e2e tests are updated to the new numbers and moments.

### 7.3 Sharing

- **Text shares** (exist; new copy in `share.js`, all end with the listing link):
  - session: `Thinkbloom · Math Rush level 12 · ★★★ · 2,340 points`
  - stage: `Thinkbloom · Stage 9 done · 5-day streak`
  - daily word: three or more lines, §6.1
  - app: `Thinkbloom: 14 quick brain games for words, math, memory and logic. Offline, no ads.`
- **Image share cards** (new). A 1080×1080 PNG drawn on a `<canvas>` by a new `www/js/sharecard.js`
  (pure layout function + a draw function): deep green background, icon, big line (score or streak or
  the daily-word mark rows), game name and level, "Brain Games: Thinkbloom" and "Free on Google
  Play". No QR code, no personal data. Sharing an image from a WebView needs a file: add
  `@capacitor/filesystem` (official plugin), write the PNG to the cache directory and pass its URI in
  `Share.share({ files: [uri], text })`; on the web fall back to `navigator.share` with a `File` when
  `navigator.canShare({ files })` is true, else text only. Card kinds: `session`, `stage`, `word`,
  `streak` (at milestones 7, 30, 100).
- **Challenge a friend** (new). On a results screen with a pass: button "Challenge a friend" →
  shares `I scored 2,340 in Math Rush level 12. Beat it: https://<site>/c/?g=sum&l=12&s=2340`.
  - `<site>/c/` is a static page (GitHub Pages, the same host as the public privacy policy): it reads
    the query, shows "Can you beat 2,340 in Math Rush level 12?", a Play Store button whose link
    carries `&referrer=utm_source%3Dchallenge%26utm_medium%3Dshare%26utm_campaign%3D<game>`, and a
    small "Already installed? Open the app" link. No tracking script. The page file lives in this repo
    (`site/c/index.html`) and the user publishes it.
  - Android App Links: an intent filter for `https://<site>/c/` in `AndroidManifest.xml` plus
    `site/.well-known/assetlinks.json` (package `com.tilebloom.mahjong` and the SHA-256 of the Play
    app-signing certificate, which the user copies from Play Console → App integrity). With that in
    place the link opens the app directly; `App.addListener('appUrlOpen')` (the `@capacitor/app`
    plugin is already installed) parses `g`, `l`, `s`, validates them (known game id, level 1..9999,
    score 0..10⁷), and opens that game's level as free play with a banner "Beat 2,340". If the level
    is above the player's own, it is still playable once as a challenge (no level change, stars not
    stored above the frontier). Without App Links the page still works as a referral.
  - The level is built with shift 0, so both players get the same level.
  - Installs from these links appear in Play Console → Acquisition under the UTM source. No SDK.
- No counter, badge or XP for sharing (existing rule).

### 7.4 Notifications

Opt-in only (existing flow after the first daily stage). Changes: the text rotates over five
variants seeded by the day (deterministic, testable), e.g. "Stage 12 is ready. Three quick games.",
"Today's daily word is waiting.", "Your 5-day streak is waiting for today's stage." (only when the
streak is ≥ 2). Still one a day, at the chosen time, the existing 7-day schedule that stops by
itself, never sent when today's stage is already done.

### 7.5 Onboarding and retention

Covered by §4.5 (first win in under 30 s), §3.5 (instant next), §5 (a struggling player gets a
slower game instead of a wall), §6.9 (a new game after each of the first five stages). Targets to
check with testers and, later, Play Console retention: first-session stage-1 completion ≥ 80%; day-1
return ≥ 35%; a new player sees an unlock within 4 minutes.

### 7.6 App size and speed

- Budget: `www/` ≤ 2.6 MB uncompressed; AAB download ≤ 9 MB; cold start to an interactive Home
  ≤ 2.0 s on a 4-year-old mid-range phone (measure in the device test).
- Removing Mahjong (engine, layouts, faces, levels, hunt, their CSS) frees space first.
- **Lazy loading**: game modules and the word lists are loaded with dynamic `import()` when first
  needed instead of at start (`games/index.js` keeps only metadata; `loadGame(id)` returns the
  module; `tests` import the modules directly). The service worker `FILES` list still precaches all
  of them, so offline works.
- `www/sw.js`: bump `CACHE` (`tilebloom-v11`); remove deleted files; add new ones.
- Keep animations compositor-only (transform, opacity). The how-to SVGs are strings, not images.

### 7.7 Languages

- **Listing first** (no code): translate title subtitle, short and full description and screenshot
  captions for the largest Play markets where English-only games still do well: en-GB, en-IN,
  Hindi, Spanish (es-419, es-ES), Portuguese (pt-BR), Indonesian, German, French, Russian, Turkish.
  State "Word games are in English" in those descriptions.
- **App strings later (4.1)**: strings are spread through the modules today. Step 1 is an extraction
  to `www/js/strings/en.js` with a `t(key, vars)` helper; step 2 adds languages. Twelve of the 14
  games have no language content; Letter Lock and Letter Drift stay English and show a small
  "English words" tag in other languages (or are hidden from the planner there: decide in 4.1).

### 7.8 Who does what

| We build / prepare in the repo | The user does |
|---|---|
| New title, short and full description, changelog files; copy tests | Paste / sync them in Play Console (or run the release workflow that uploads metadata); change the listing name |
| Icon source and all sizes; feature graphic; 8 phone + 8 tablet screenshots; optional video capture | Upload the graphics; upload the video to YouTube |
| `site/c/index.html`, `site/.well-known/assetlinks.json` template, manifest intent filter, deep-link handler | Publish the `site/` folder on the public site; paste the app-signing SHA-256 into `assetlinks.json`; verify the link in Play Console → Deep links |
| Rating moments, share cards, challenge links, reminder texts | Name and trademark check of "Thinkbloom"; decide: keep or change the application id (§1.2) |
| Lazy loading, size budget, device speed test | Run closed testing with real testers (required for new personal accounts), read the pre-launch report and vitals |
| Listing translations as text files under `fastlane/metadata/android/<locale>/` (machine draft, marked for review) | Have a native speaker check each; enable the locales |
| | **Pricing and ads**: stay free. Recommendation: no ads in 4.0. "No ads" is in the title area of the listing, in the Data safety answers ("no data collected") and in the privacy policy; an ad SDK would change all three, add size and hurt retention. If income is wanted later, the options that fit are a one-time "supporter" purchase (extra themes) or opt-in rewarded hints; both need a new spec, new Data safety answers and a policy update |
| | Store listing experiments (§7.1), replies to reviews, any paid promotion or cross-posting (Reddit r/androidgaming and puzzle communities, Product Hunt, a short post per new game) |

---

## 8. Implementation plan

Version **4.0.0** (`package.json`, `www/js/native.js` `APP_VERSION`, `#app-version`, Android
`versionName`, iOS marketing version). Each work package ends with `npm test` and the e2e suites it
touches green. Order matters: later packages build on earlier ones.

### 8.1 Work packages

| WP | Scope | Add | Change | Delete |
|---|---|---|---|---|
| **1. Cut and rename** (§1, §2) | Remove Mahjong, Zen Hunt, quests, Journey tab; rename to Thinkbloom; `migrateV4` steps 1, 6–9; themes module; legacy Focus rating; "Zone" wording | `www/js/themes.js` | `app.js`, `index.html`, `progress.js`, `storage.js`, `meta.js`, `campaigns.js`, `journey.js`, `hub.js`, `achievements.js`, `trophies.js`, `quests.js`, `onboard.js`, `share.js`, `rate.js`, `remind.js`, `settings2.js`, `native.js`, `icons.js`, `sw.js`, `manifest.webmanifest`, `capacitor.config.json`, `android/.../strings.xml`, iOS `Info.plist`, `privacy.html`, `licenses.html`, CSS (`style.css`, `v3/hub.css`, `v3/journey.css`), `tools/time-estimate.mjs`, `tools/store-assets.mjs`, README, PLAY_STORE.md | `engine.js`, `layouts.js`, `faces.js`, `hunt.js`, `levels.js`; `tests/engine.test.js`, `tests/levels.test.js`, `tests/e2e/game.e2e.mjs` |
| **2. Pace** (§5) | `baseSpec(id, level, shift)`, pace functions, `feats`, shell integration, setting, chip; remove second wind | | `progress.js`, all 10 game modules (`build(level, shift)`, `feats`, drop `ease`/`news`), `games/trials.js`, `shell.js`, `index.html` (setting row), `www/dev/play.html`, `docs/GAME-API.md`, `migrateV4` steps 2, 5 | `EASED_Q`, per-game `ease` |
| **3. How-to** (§4) | Sheet, "i" buttons, auto-open rules, practice rounds, warm-up, welcome sheet | `www/js/howto.js`, `www/css/v3/howto.css` | every game module (`help`, `practice`), `shell.js` (pause on help, practice mount, `needsIntro`), `onboard.js` (welcome sheet + warm-up, carousel removed), `index.html` (`#howto`, `#intro-help`, `#p-help`, `#r-help`), `icons.js` (`info` exists), `migrateV4` steps 4, 7 | carousel markup and CSS |
| **4. Home and Me** (§3) | New Home, game grid, two tabs, Me screen, instant next, results buttons, stage-complete copy | | `index.html`, `hub.js`, `shell.js`, `app.js` (`TABBED`, `show`), `trophies.js` (strip + sub-screen), `v3/hub.css`, `v3/shell.css`, `v3/meta.css` | `v3/journey.css` list rules, `.more-*` |
| **5. Three reworked games** (§6.2–6.4) | Spin Hunt, Math Rush, Glow Grid; shared number pad; `migrateV4` step 3 | `www/js/games/numpad.js`, `www/css/games/numpad.css` | `games/spin.js`, `sum.js`, `glow.js`, their CSS, `campaigns.js` names, `share.js` | |
| **6. Letter Lock** (§6.1) | Keyboard game on id `vine`, word data (length 7, guess list), daily word, Home row, word trophies | `www/js/words/guess.js` (or an extended `valid.js`) | `games/vine.js`, `css/games/vine.css`, `tools/build-words.mjs`, `www/js/words/*`, `progress.js` (`record` mode `daily`), `shell.js` (`openDaily`), `hub.js`, `achievements.js`, `licenses.html` if sources change | tray code |
| **7. Four new games** (§6.5–6.8) and the roster (§6.9) | `sudoku`, `path`, `piece`, `chain`; unlock table; planner "one long game"; icons; totals 2,800 / 280 | `games/sudoku.js`, `path.js`, `piece.js`, `chain.js` + CSS each | `games/index.js` (lazy loading, §7.6), `progress.js` (`GAME_META`, `planStage`), `storage.js` (`GAME_IDS`), `campaigns.js`, `icons.js`, `tokens.css` if needed, `tools/time-estimate.mjs`, `achievements.js` (`all-14`) | |
| **8. Growth** (§7) | Listing texts and graphics, rate moments, share cards, challenge link, reminder texts, size budget | `www/js/sharecard.js`, `site/c/index.html`, `site/.well-known/assetlinks.json`, `fastlane/metadata/android/<locale>/` drafts | `rate.js`, `share.js`, `remind.js`, `shell.js` (buttons), `app.js` (`appUrlOpen`), `AndroidManifest.xml`, `package.json` (`@capacitor/filesystem`), `tools/store-assets.mjs`, `fastlane/metadata/android/en-US/*`, icons | old screenshots |
| **9. Release** | Version 4.0.0, `WHATS_NEW['4.0.0']`, `sw.js` cache, docs, full test run on devices | | `package.json`, `native.js`, `onboard.js`, `sw.js`, README, PLAY_STORE.md, `docs/GAME-API.md` | |

`WHATS_NEW['4.0.0']` (existing players): "New name: Thinkbloom" · "Letter Lock: the word game now has
a full keyboard and a daily word" · "Four new games: Mini Sudoku, One Path, Missing Piece, Number
Chain" · "Levels adapt to you, and every game has an ⓘ how-to" · "Mahjong and Zen Hunt have been
retired. Your XP, streak, themes and trophies are safe."

If the scope must be cut to ship sooner, cut in this order: challenge links (§7.3), image share
cards, Number Chain, Missing Piece. Do not cut WP 1–6.

### 8.2 Unit tests (`tests/`)

| File | Action |
|---|---|
| `engine.test.js`, `levels.test.js` | delete |
| `quests.test.js` | delete quest cases; keep week-helper cases |
| `progress.test.js` | `baseSpec` with shift (`eff`, `k`, boss by real level); `shiftBounds`, `effLevel`, `clockScale`; `nextPace` table cases (every row of §5.2, near-miss halving, clamps, the worked examples); property tests 1–6 of §5.2 over 500 seeded sequences; `rested`; `skills`/`focus` equal before and after `migrateV4` for a 3.3 fixture with Mahjong ratings; `GAME_META` 14 entries and stage table 0,0,0,1,2,3,4,5,7,9,11,13,15,17; `grantUnlocks` at each of those; `planStage`: stage 1 fixed, one unplayed game per stage, at most one long game, deterministic; `record` with `mode: 'daily'`; remove `planWorkout`/`tickWorkout` cases |
| `meta.test.js` | `migrateV4`: the five era fixtures of §2.3; each step of the table; idempotent; `fails` → pace; veterans' `help.seen` and `feats`; cushion only for played games |
| `difficulty.test.js` | 14 games; plain `build(level)` never drops (windows per §6); new: measure non-decreasing in `shift` at levels 5, 40, 120; Spin Hunt `build(1)` equals the pinned level-15 numbers (N 13, limit 33.886, omega 29.567) |
| `game-spin.test.js` | table of §6.2 (levels 1, 10, 25, 50, 100, 200); `N + G ≤ 37`; count-down and times-table targets are consistent (`order` array); swap pairs are unfound tokens; `positions()` still matches for the new motion |
| `game-sum.test.js` | tiers by level; every trial 1..200 at shifts −5, 0, 5 checked by `evaluate` (brackets, precedence, percent); answers whole and ≥ 0; division exact; "which sign" trials have exactly one sign that works; typed trials have no options; order-of-operations distractor present |
| `game-glow.test.js` | table of §6.4; lit count ≤ cap; decoys and ring tiles never overlap the pattern; split halves partition the pattern; `rotateIndex` and the new `mirrorIndex` are inverses of themselves as expected |
| `game-vine.test.js` | rewritten: bands of §6.1; answer in the answer list and guess list; no repeat of an answer across levels 1..200 at any shift in −10..10 (same index rule); solver gate passes for every level; `mark()` cases incl. repeats; strict rule check; `buildDaily` deterministic per day, differs across 365 consecutive days; `shareRows` |
| `words.test.js` | length 7 present; guess list ⊇ valid list ⊇ answers; size budget ≤ 260 KB; block lists; snapshot hash updated |
| new `game-sudoku.test.js` | every puzzle 1..200: givens consistent with the solution; exactly one solution (`solveCount === 1`), with diagonals when set; solvable with the level's techniques; givens count per table |
| new `game-path.test.js` | stored solution is a Hamiltonian path; dots lie on it in order, first and last at the ends; walls never on solution edges; `valid()` accepts the solution and rejects a path that skips a square, crosses a wall or meets dots out of order |
| new `game-piece.test.js` | exactly one fitting tile over the whole attribute space; it is in the options once; wrong options break ≥ 1 rule from tier 3; `describe()` distinct for distinct tiles |
| new `game-chain.test.js` | totals whole and within 0..200 at every step; division exact; answer = last total; look-back options contain the true step once; two-chain rounds have two starts |
| new `howto.test.js` | every game: 1–3 steps, text ≤ 60 characters, `art(0)` and `art(1)` parse as SVG with a 240×140 viewBox; every `feats` key used by any `build(1..200)` has a line; `practice()` returns a spec with no clock |
| new `sharecard.test.js`, `share.test.js` | layout function returns boxes inside 1080×1080; texts per kind; challenge URL builder and parser round-trip and reject bad input |
| `rate.test.js`, `remind.test.js` | new thresholds and moments; five reminder texts, deterministic by day |
| `achievements.test.js` | retired trophies never granted, still listed when earned; new Words group; `all-14`; active count pinned |
| `campaigns.test.js`, `time-estimate.test.js` | 14 ids, 2,800 / 280, no Mahjong / Zen |
| `copy.test.js` | "2,800 levels" in README, PLAY_STORE.md, short and full description; title ≤ 30 and equals "Brain Games: Thinkbloom"; caption "Reflects your play in Thinkbloom only."; disclaimer with the new name; the pre-prompt regex gains `enjoying thinkbloom`; forbidden list gains `/\bbrain ?bloom/i`, `/\bmind ?bloom/i`, `/\b(iq|intelligence) test/i`; keep the ban on the other word game's name; no "Mahjong" or "Zen Hunt" left in `www/` or the listing (allowed in `WHATS_NEW`, README history and docs) |
| `contrast.test.js`, `css-scope.test.js` | Letter Lock states (locked, close, out) and keyboard keys in all eight themes and high contrast; new CSS files scoped by game id; `howto.css` scoped to `#howto` |
| `backup.test.js` | round trip keeps `v3.pace`, `help`, `feats`, `word`; a 3.3 code decodes and migrates |

### 8.3 End-to-end tests (`tests/e2e/`, Playwright; "tap at the drawn position" = read the
element's painted box, `elementFromPoint` at its centre must be that element, then `mouse.click` there)

| File | Action |
|---|---|
| `game.e2e.mjs` | delete. Move "settings persist and reset clears progress" and the generic part of "back navigation" into `wp1.e2e.mjs` |
| `harness.mjs` | helpers: `finishGame(id)` through each game's `debug` surface for all 14; `forceFail(id)`; `setPace(id, shift)`; fresh-save and veteran fixtures (3.3 with Mahjong data) |
| `visual-taps.e2e.mjs` | delete the Zen Hunt test. Per game at levels 1 and 120 on a Pixel 7 profile and at 320×568: **Letter Lock**: type the answer by tapping keys at their drawn centres (each tap must land on its key; key height ≥ 48, width ≥ 26; no key overlaps its neighbours' hit area), Enter accepts, dials painted with the state mark, a non-word is rejected without using a guess, the system keyboard never opens (no focused input element); **Spin Hunt**: taps on rotating tokens land at levels 1, 60 (flip) and 120 (swap: tap a token right after a swap ends), count-down level accepts N first; **Glow Grid**: read the lit set from the DOM, tap it back after a turn and a mirror at their new drawn positions; ring tiles rejected; **Math Rush**: typed answer through the number pad at its drawn keys; **Mini Sudoku**: tap cell then pad key, wrong key costs a life, cell ≥ 44 px; **One Path**: drag along `debug.sol()` through drawn square centres with real pointer moves, undo by dragging back, wall blocks; **Missing Piece**: tap the drawn centre of the answer option, options ≥ 44 px; **Number Chain**: wait for the show, type the answer |
| `games.e2e.mjs` | rewrite "hub renders": Play button and the first row of game cards inside the first viewport at 320×568 and 360×800; game grid shows 14 cards, locked ones show "Stage N" and toast on tap; target-size loop over all 14 games (keyboard exception for Letter Lock keys only); unlock test with the new table (finish stage 1 → Math Rush; stage 2 → Mini Sudoku); "stats shows…" → Me screen sections; Letter Lock fits at 320×568 for lengths 4, 5, 6, 7 with 6 rows; keep the v1-save migration test |
| `trail.e2e.mjs` | new copy ("Play", "Continue", "Next: <game>", "Play stage 2"); delete "Home rows open… Daily board, Zen Hunt"; replace the second-wind test with **pace**: two forced fails → the next intro shows "Taking it slower", the mounted spec has a lower `eff` and the same level number, the how-to sheet opens by itself with "Let's look at this one again"; three 3-star passes → "Stepping it up"; with the setting off nothing changes; veteran test: a 3.3 save with Mahjong progress opens without errors, keeps XP / streak / owned games / theme, sees the 4.0 What's-new card, has no Mahjong UI, earned Mahjong trophies listed under "Classic" |
| new `howto.e2e.mjs` | "i" on intro and in play opens the sheet; the clock is frozen while it is open and play resumes after Ready; first play auto-opens, second does not; swipe between steps; reduced motion shows static art; Escape / back closes; pause sheet row works; Glow Grid restarts the round after help during the show |
| new `onboard.e2e.mjs` (replaces the three onboarding tests in `wp5.e2e.mjs`) | fresh install: welcome sheet → warm-up → "Warm-up done!" reached by tapping five drawn tokens; assert the test's own taps need no more than 12 actions and that no screen before the first win requires scrolling; Skip lands on Home with a clickable Play; never shown to existing players |
| new `word.e2e.mjs` | Daily word row states (new → guess 2 of 6 after a reload → solved); same answer for two fresh profiles on the same day; XP paid once; share text has the mark rows and the link; streak untouched |
| `wp1.e2e.mjs` | tab bar: two tabs, visible on Home and Me only; theme tests unchanged except the hint text; delete the Mahjong win-sheet, Zen zoom and Mahjong zoom tests; "chrome uses SVG icons, no emoji" now runs on Home, Me, intro, play, results, how-to |
| `wp2.e2e.mjs` | fresh-hub test → new Home; primary buttons fit in landscape and small phones incl. the 64 px Play button; instant next: from results the next game's Ready overlay appears without `#intro` when nothing is new, and `#intro` appears when a how-to is unseen |
| `wp3.e2e.mjs` | delete Journey-tab and Mahjong-map tests; keep the focus-map tests with "Zone" wording; map opens from the intro's map icon |
| `wp4.e2e.mjs` | delete quest tests; trophies: strip on Me, "All trophies" sub-screen, active count, dot on the Me tab |
| `wp5.e2e.mjs` | rate: new moments (boss 3-star, streak ≥ 2 stage, daily word ≤ 4, unlock tile) and the "not while struggling" rule; share: new texts, challenge link built and (web) copied; settings rows "Rate Thinkbloom", "Share Thinkbloom"; reminders: one of five texts; what's-new 4.0.0 |
| `v3.e2e.mjs` | XL text: Home, intro, results, how-to and Letter Lock have no clipped text at 320×568; reduced-motion and confetti tests unchanged |
| new `challenge.e2e.mjs` | opening the app with `?g=sum&l=12&s=2340` (web stand-in for `appUrlOpen`) shows the challenge banner and plays level 12 at shift 0; bad parameters are ignored |
| `tests/device/android.mjs` | remove Mahjong steps; add: Letter Lock level on the device (soft keyboard never opens), a One Path drag, cold-start time under the §7.6 budget, an App Link intent opens the challenge |

### 8.4 Risks

1. **Scope.** This is the largest release so far: a removal, a rename, a new difficulty system, a
   help system, a new Home, three reworked games, one rewritten game and four new ones. The cut list
   in §8.1 exists for that reason. WP 1–4 alone are a shippable "4.0 beta" for internal testing.
2. **Removing Mahjong upsets players who came for it.** The package id and old listing say
   "mahjong". Mitigation: the What's-new card says so plainly and keeps everything they earned; the
   changelog says it first. If the app already has a real Mahjong audience, the user may prefer to
   publish 4.0 under a new id and leave the old app as it is: that is the one strong reason to change
   the id (§1.2).
3. **Name.** "Thinkbloom" was only web-searched. A clearance search is the user's job before the
   listing changes.
4. **Harder starts.** Spin Hunt and Glow Grid now open at about today's level 15. Pace and the how-to
   are the safety net, but the first session must be tested with at least five new players; tune the
   offsets (`+ 14`) and Glow Grid's constant before release, not after.
5. **Pace feels unfair or invisible.** Mitigations: disclosure chip, setting to turn it off, replays
   at plain difficulty, no star cap. Watch for players who notice that failing makes it easier; the
   3-star rule pulls them back up.
6. **Keyboard key size** in Letter Lock is under the 44 px rule at 320 px. Accepted exception with
   the mitigations in §6.1; verify with the tap-at-drawn-position test and on a small real phone.
7. **Word rejection.** A small guess list rejects real words and feels broken. The size-70 guess list
   is the fix; if the size budget blocks it, keep it for 5 letters at least.
8. **Generators.** Mini Sudoku (uniqueness and technique grading), One Path (Hamiltonian paths) and
   Missing Piece (single fitting tile) each need a solver in `build`. They must stay fast: budget
   20 ms per `build` on a phone; memoise per level; unit tests run all 200 levels.
9. **Look-alike risk.** Letter Lock must not copy the famous daily word game's name, grid, colours
   or share squares; Missing Piece must not look like a published test; One Path and Mini Sudoku are
   old public genres but our names, art and levels must be our own. No third-party puzzle content.
10. **Claims.** "Brain games", "brain training games" and "train your memory" describe the activity.
    Never write that the app improves memory, focus, grades, health or age-related anything; no IQ
    wording; keep the disclaimer. `copy.test.js` enforces the list.
11. **App Links** need the user's site and the Play signing certificate. Until both exist the
    challenge link works only as a web page with a store button. Ship it that way if needed.
12. **Test churn.** About a third of the e2e suite references Mahjong, the four tabs, quests or
    "Mind Trail" copy. Budget the rewrite inside WP 1 and WP 4, not at the end.
13. **Two "daily" ideas** (the day streak from stages, the daily word) could confuse. The Home line
    talks only about the streak; the word row is self-contained and never mentions the streak.
14. **The 3.3 work in progress.** This spec assumes 3.3.0 as merged at 502febb plus the engineer's
    open test changes. If 3.3 changes `trials.js`, `shell.js` or the unlock rules again, re-read §5.3
    and §6.9 against the final code before starting.
