# HyperFocus 6.0: a new look

Version 6.0.0. This document replaces the visual parts of DESIGN-v3 to v5.2. Game rules, difficulty,
scoring, the daily five, streaks, reminders and backup do not change.

The owner's request: "Redesign the entire UI and don't keep it gimmicky or childish but very standard
with really good colors and features and upgraded logo as well and the game should look really premium".

Mocks, logo files and the contrast script are in
`/tmp/claude-0/s/957216162682/scratchpad/v6-design/final/` (`mock.html`, `render.cjs`, `contrast.mjs`,
`logo.svg`, `logo-mono.svg`, PNG renders). WP1 copies the logo, fonts and `contrast.mjs` into the repo;
the scratchpad is not a durable place.

Contents: 1 Decision · 2 Colour · 3 Type · 4 Space, shape, motion · 5 Components · 6 Screens ·
7 Game boards · 8 Icons · 9 Logo and splash · 10 The eight themes · 11 New features · 12 State and
flags · 13 Work packages · 14 Tests · 15 Open points

---

## 1. Decision

Three directions were mocked and judged by three reviewers: Paper (light-first, warm paper, ink, one
cobalt accent, serif titles), Graphite (dark-first, brass accent) and System (platform-standard,
skill-tinted tiles). Two reviewers chose Paper; the third chose System for build cost and for its
icon colours.

**6.0 builds Paper, with parts of the other two.**

| Taken from | What |
|---|---|
| Paper | Warm paper page, white cards, ink text, one accent, ink-only icons on neutral tiles, skill written as a word, serif screen titles, flat logo, one grouped list per card |
| Graphite | Results layout (score as the hero, stats strip, trophy row, rank row, fixed action dock), dark surfaces and hairline-only elevation, paper-coloured primary button in dark, goal ring and main button in one card, brass as the reward colour only, locked rows with a lock and words, "1 new" written out |
| System | Board cells (unlit 1.5 px edge at 3:1, lit = fill plus a centre mark), the same edge on every empty track, numbered stage steps, tick on the selected chip and segment, "Overall score", "No mistakes." |

Not taken: six skill tints, a level bar on every game row, "Level N of 200", the seven-day tick strip
on Today, "vs average" (it goes negative), skill bars on Me, brass or ochre as a light-mode accent,
gradients anywhere, glow on lit cells, a tinted tab capsule, dark as the default.

What each reviewer flagged in Paper, and the fix:

| Flagged | Fix in 6.0 |
|---|---|
| Dark primary button was a pastel periwinkle slab | `--primary` is its own token: the accent in light, paper (`#F3F0E9`) with ink text in dark |
| Results had no hero | Ink panel with stars, a 48 px score, "New best", and a two-stat strip (§6.9) |
| Stars had a dark outline | Solid brass stars, shown on the ink panel only |
| Empty goal segments and empty cells nearly invisible | Every empty track, ring and cell has a 1.5 px `--line-strong` edge (at least 3:1) |
| Dead bands on the play screen | Status, clock and board sit in one card; the card is centred and the phase title takes the band above it |
| Rust hearts off-palette | Hearts are ink, always with the count ("3 lives") |
| Streak pill looked like a card | It is a flat outlined button and it opens the calendar |
| 24 px serif section headings thin for low vision | The serif is used for one title per screen only; section and card headings are Inter 650 at 20 px |
| Week chart bars chunky; today marked by an underline only | 18 px square-ish bars; today's column has a `--well` band and a bold label |
| Three-up stats crowd at 320 px with large text | Two stats that wrap to one per row |
| Icon periwinkle did not match the app accent; weak at 48 px | Lower bowl is flat brass, the reward colour used in the app |
| Second font costs weight and changes metrics | Serif limited to titles; title size is capped by viewport width; fit tests at 320 px and Extra large in WP2 |
| Light default breaks boards written for white ink on dark glass | Boards move to board tokens in WP5 to WP7 before the default changes; tests gate it (§13, §14) |
| "Continue where you left off" needs per-game state capture | Cut |
| Play said "Play" without naming the game | "Play Letter Lock" on Today and on the stage card |
| Red "new" dot on the tab | A count badge in ink ("1"), and "1 new" on the Trophies row |

Rules that hold everywhere in 6.0:

1. One accent per screen. One filled (primary) button per screen.
2. Brass is the reward colour: stars, the streak flame, "New best", trophies. Nothing else.
3. No gradients, glass, blur, glow, bounce or confetti colours outside this palette.
4. Colour is never the only signal (list in §2.6).
5. Text is at least 16 px (body 18), tap targets at least 48 px (controls 56), both scaled by the
   text-size setting as today.
6. No IQ, medical or ability claims. Scores describe play in this app only.

---

## 2. Colour

### 2.1 Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F5F2EA` | `#0E1116` | page |
| `--surface` | `#FFFFFF` | `#171B22` | cards, lists, tab bar, sheets, secondary buttons |
| `--well` | `#EFEBE1` | `#20262F` | icon tiles, empty cells, empty tracks, segmented control ground |
| `--ink` | `#16202A` | `#F3F0E9` | text and icons |
| `--muted` | `#4B5661` | `#B9C0C8` | secondary text, 16 px minimum |
| `--line` | `#DDD6C7` | `#2C333D` | hairlines and card edges (decorative) |
| `--line-strong` | `#827C6E` | `#73808E` | edges that define a control, a cell or an empty track |
| `--accent` | `#2B45C4` | `#A8B6FF` | links, progress, active tab, lit cells, selected state |
| `--accent-ink` | `#FFFFFF` | `#0D1540` | text and marks on the accent |
| `--accent-soft` | `#EAECF9` | `#2E3445` | "Next" badge ground |
| `--primary` | `var(--accent)` | `#F3F0E9` | the one filled button |
| `--primary-ink` | `var(--accent-ink)` | `#16202A` | its label |
| `--good` | `#1B6A45` | `#6FD3A0` | "Done", correct (always with a tick and a word) |
| `--bad` | `#A63A22` | `#FF9C8A` | wrong, errors (always with a cross or a word) |
| `--reward` | `#E2B04A` | `#E9BE62` | brass fill: stars, flame, on the ink panel |
| `--reward-ink` | `#7A5200` | `#E9BE62` | brass as text or icon on a card ("1 new", trophy icon) |
| `--reward-deep` | `#A87200` | `#E9BE62` | small stars on a card (level map) |
| `--reward-soft` | `#F6EEDB` | `#39352C` | trophy tile ground |
| `--panel` | `#16202A` | `#20262F` | the results score panel |
| `--panel-ink` | `#F5F2EA` | `#F3F0E9` | text on it |
| `--panel-muted` | `#C5CAD0` | `#B9C0C8` | secondary text on it |
| `--panel-line` | `#3A4652` | `#3A434F` | dividers on it |
| `--shadow` | `0 1px 2px rgba(22,32,42,.05), 0 8px 24px -16px rgba(22,32,42,.22)` | `none` | the only elevation |
| `--scrim` | `rgba(22,32,42,.45)` | `rgba(0,0,0,.6)` | behind sheets |

Light is the designed-first theme. Dark is the same layout with its own surface steps; elevation in
dark is the hairline alone.

### 2.2 Contrast (WCAG 2.x, from `contrast.mjs`)

| Pair | Light | Dark | Target |
|---|---|---|---|
| ink on surface (body on cards) | 16.48 | 15.17 | AAA 7 |
| ink on bg / well | 14.73 / 13.85 | 16.62 / 13.37 | AAA |
| muted on surface | 7.49 | 9.40 | AAA |
| muted on bg / well | 6.70 / 6.29 | 10.30 / 8.29 | AA (AAA in dark) |
| accent on surface (links, "Play") | 7.63 | 8.88 | AAA |
| accent on bg / well | 6.82 / 6.41 | 9.73 / 7.83 | AA |
| accent-ink on accent | 7.63 | 9.01 | AAA |
| primary-ink on primary | 7.63 | 14.48 | AAA |
| good on surface | 6.57 | 9.46 | AA |
| bad on surface / bg | 6.46 / 5.78 | 8.53 / 9.34 | AA |
| line-strong on bg / surface / well | 3.71 / 4.15 / 3.49 | 4.69 / 4.28 / 3.77 | 3 (non-text) |
| lit cell (accent) against empty cell (well) | 6.41 | 7.83 | 3 |
| reward on panel (stars, "New best") | 8.27 | 8.70 | AA text |
| reward-ink on surface / bg | 6.92 / 6.19 | 9.87 / 10.81 | AA |
| reward-deep on surface / bg (small stars) | 4.14 / 3.70 | 9.87 / 10.81 | 3 |
| panel-ink / panel-muted on panel | 14.73 / 9.99 | 13.37 / 8.29 | AAA |

Muted text on the page background in light is 6.70, which is AA. Body text that must be AAA sits on
cards; the only muted text on the bare page is the date, section counts and captions.

### 2.3 High contrast (`html[data-contrast="high"]`, on either theme)

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FFFFFF` | `#000000` |
| `--surface` | `#FFFFFF` | `#0B0D11` |
| `--well` | `#FFFFFF` | `#0B0D11` |
| `--muted` | `#16202A` (= ink) | `#F3F0E9` (= ink) |
| `--line` | `#827C6E` | `#73808E` |
| `--line-strong` | `#16202A` | `#F3F0E9` |
| `--accent` | `#1B2E99` (11.1 on white) | `#C6CFFF` |
| `--accent-soft` | `#FFFFFF` | `#0B0D11` |
| `--reward-ink`, `--reward-deep` | `#5C3D00` | unchanged |
| `--panel` | unchanged | `#0B0D11` |
| `--panel-muted` | `#F5F2EA` | `#F3F0E9` |
| `--shadow` | `none` | `none` |

Also: cards and the panel get a 2 px edge, icon tiles get a 1.5 px `--line-strong` edge, secondary
buttons 2 px, focus ring 3 px `--ink` with a 2 px offset. Patterns on colours stay forced on, as today.
The chosen colour (§10) is replaced by the high-contrast accent while the switch is on.

### 2.4 Old token names

Games and older CSS use the v3 names. WP1 keeps them as aliases so nothing breaks before each file is
converted, then WP9 deletes the ones no file uses.

| Old | Becomes |
|---|---|
| `--glass-1`, `--panel` (old meaning), `--surface` | `var(--surface)` |
| `--glass-2` | `var(--well)` |
| `--glass-3`, `--surface-2` | `var(--well)` |
| `--stroke` | `var(--line)` |
| `--stroke-strong` | `var(--line-strong)` |
| `--faint` | `var(--muted)` |
| `--sheet` | `var(--surface)` |
| `--tabbar-bg` | `var(--surface)` |
| `--accent-line` | `var(--line-strong)` |
| `--star` / `--star-off` | `var(--reward)` / `var(--line-strong)` (off stars are outlines) |
| `--warn` | `var(--reward-ink)` |
| `--paper`, `--tile` | `var(--tile)`, defined once in §7.1 (no longer per theme) |
| `--paper-ink` | `var(--tile-ink)` |
| `--sk-*` (six skill colours) | removed from chrome; kept only as data colours inside Ink Clash (§7) |
| `--bg1`, `--bg2`, `--side`, `--side2`, `--tile2` | removed |
| `--e-1`, `--e-2`, `--e-3`, `--e-press`, `--spring` | `--e-1` = `0 0 0 1px var(--line)`, `--e-2` = `var(--shadow)`, `--e-3` = sheet shadow, `--e-press` and `--spring` removed |

The name `--panel` is reused for the results panel. WP1 must rename the old `--panel` uses
(`css/style.css` `.lvl`, anything in `css/games/`) to `--surface` in the same commit.

### 2.5 Player colours

The accent can be one of nine colours (§10). Each defines `--accent`, `--accent-ink`, `--accent-soft`
for both themes; nothing else changes. All pass the same targets as cobalt:

| Id | Name | Light accent (on white) | Dark accent (on surface) | Soft light / dark |
|---|---|---|---|---|
| `cobalt` | Cobalt (default) | `#2B45C4` 7.63 | `#A8B6FF` 8.88 | `#EAECF9` / `#2E3445` |
| `jade` | Jade | `#0E5C44` 7.98 | `#7FD6B0` 9.99 | `#E7EFEC` / `#283939` |
| `night` | Night | `#2F3E5C` 10.69 | `#A9BCDD` 8.98 | `#EAECEF` / `#2E3540` |
| `lavender` | Lavender | `#5B3BA8` 7.97 | `#C9B5FF` 9.49 | `#EFEBF6` / `#333445` |
| `sunset` | Sunset | `#8F3210` 7.98 | `#FFB08F` 9.75 | `#F4EBE7` / `#3C3333` |
| `ocean` | Ocean | `#0B5A6E` 7.77 | `#7FD0E6` 9.92 | `#E7EFF1` / `#283841` |
| `sakura` | Sakura | `#99285A` 7.48 | `#FFAACB` 9.75 | `#F5EAEF` / `#3C323D` |
| `ink` | Ink | `#16202A` 16.48 | `#F3F0E9` 15.17 | `#E8E9EA` / `#3A3D42` |
| `gold` | Gold | `#6F4E00` 7.59 | `#E9BE62` 9.87 | `#F1EDE6` / `#39352C` |

In light, `--accent-ink` is `#FFFFFF` for all nine. In dark it is `#0D1540` for cobalt and `#10151C`
for the other eight (at least 9.4:1). `--good` and `--bad` do not change with the colour; they always
carry a tick, a cross or a word, so Jade and Sunset do not clash with them.

### 2.6 Never colour alone

| State | Colour | And |
|---|---|---|
| Active tab | accent icon | 3 px bar above it, bold ink label |
| Done | good | tick in a circle and the word "Done" |
| Lit or selected cell | accent fill | centre mark; unlit cells have an edge and no mark |
| Right / wrong in review | good / bad | tick / cross glyph, and the word in the caption |
| Selected chip, segment, colour | fill or border | tick |
| Switch | accent track | thumb position and "On" / "Off" |
| Lives | ink hearts | "3 lives" |
| Empty day in the week chart | hollow bar | "0" |
| Today in the week chart | band | bold label |
| Locked game | muted | lock icon and "Unlocks at stage N" |
| New trophy | brass text | the words "1 new"; the tab shows a number |
| Link | accent or ink | underline ("Home", "Not now") or a chevron after a verb ("Play ›") |

---

## 3. Type

Two OFL families, bundled in `www/fonts/` as variable WOFF2, Latin subset, with their licence texts:
`Inter-latin-wght.woff2` (48 KB) and `Newsreader-latin-opsz.woff2` (132 KB). `font-display: swap`;
the fallbacks are `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` and
`Georgia, 'Times New Roman', serif`. Both files go into the service-worker file list and
`licenses.html`.

- **Newsreader 600** for one title per screen: the screen name (Today, Games, Me), the result title,
  the phase title in play (Watch), sheet titles, the splash word and the wordmark. Nowhere else.
- **Inter** for everything read or tapped. `font-feature-settings: 'cv11', 'ss03'`; numbers tabular.

| Role | Token | Size × `--fs` | Line | Face, weight, tracking |
|---|---|---|---|---|
| Score | `--t-display` | 48 | 1.05 | Inter 650, -0.035em, tabular |
| Screen title | `--t-title` | 36, capped at 11.5vw | 1.1 | Newsreader 600, -0.02em, `opsz` 60 |
| Phase and sub-screen title | | 32 / 24 | 1.1 | Newsreader 600, `opsz` 36 |
| Section and card heading | `--t-h2` | 20 | 1.25 | Inter 650, -0.015em |
| Big number (KPI, clock) | | 30 / 22 | 1.1 | Inter 650 / 600, tabular |
| Primary button | `--t-btn` | 19 | 1.2 | Inter 600 |
| Body, row title, button | `--t-body` | 18 | 1.45 | Inter 500 (body), 600 (row title, button) |
| Secondary, tab label, chip, badge | `--t-small` | 16 | 1.4 | Inter 500 / 600 |

Nothing is under 16 px. `--ts` (1 / 1.15 / 1.3), `--dev`, `--fs` and `--ui` are unchanged, so
`tests/tokens.test.js` keeps passing once `--t-title` and `--t-h2` change value. Weights drop from
800 to 500 to 650: this is the largest single reason the UI stops looking like a toy. Sentence case,
no capitals for emphasis, no exclamation marks in system copy.

Games keep sizing their own digits and letters from the cell (`cqi`, `--cell`, `--tile`, `--key`,
`--dial`), now in Inter 600. Inter is a little wider than Roboto; WP5 to WP7 re-check every fit rule
at 320 px with Extra large text.

---

## 4. Space, shape, motion

- Space: 4, 8, 12, 16, 24, 32, 48 (unchanged). Gutter 20 px (14 under 360 px wide, 24 and 32 on
  tablets as today).
- Radius: 10 small, 14 controls (`--r-md` changes from 16 to 14), 20 cards (`--r-lg` from 24 to 20),
  12 icon tiles and board cells, pill for chips and badges only.
- Elevation: one level. Card = `--surface`, 1 px `--line`, `--shadow` (none in dark). Sheets add
  `0 20px 50px -20px rgba(0,0,0,.35)`. No blur. `.card2.blur` is removed.
- Tap targets: primary button 60 × `--ui`, other buttons and top-bar buttons 56 × `--ui`, chips,
  segments, colour cells and text buttons at least 48, list rows 68 × `--ui` (62 on Me), tab bar 76 × `--ui`.
- Layout: content column max 560 px; from 840 px wide Today and Me use two columns; in landscape the
  tab bar is the existing 72 px left rail and the play status sits beside the board (existing rules in
  `css/v3/shell.css` stay).
- 320 px: rows wrap rather than clip; the header wraps the streak button under the date; a pair of
  buttons wraps to one per row under 300 px of content; verified in `today-320-xl-light.png`,
  `results-320-xl-light.png`, `play-320-light.png`.
- Motion: 120 / 200 / 320 ms, `--ease` as now. Pressed state is a 2 % scale and a `--well` ground; no
  drop-press shadow, no spring, no bob on the current level. Stars fade in and rise 8 px, one after
  another. Confetti is removed (`#confetti` stays in the DOM, empty, so tests that query it still find it).
  `reduce-motion` and `prefers-reduced-motion` behave as today.

---

## 5. Components

Class names below are the existing ones where a component already exists. New components must not use
bare names that a game uses (`.ring`, `.cell`, `.tile`, `.row` inside `#p-stage`, ...):
`tests/css-scope.test.js` fails on that. The mock uses short names for brevity; the mapping is given here.

| Component | Class | Spec |
|---|---|---|
| Card | `.card2` | surface, 1 px line, radius 20, shadow, padding 20 (16 under 360) |
| Grouped list | `.card2.group` (new) containing `.row` | one card; rows divided by 1 px `--line`; rows lose their own border and radius inside a group |
| Row | `.row` | 68 high, 44 px icon tile (`--well`, radius 12, ink icon 24), title 18/600, optional sub-line 16 muted, trailing: verb + chevron in accent, or tick + "Done" in good, or a muted chevron. The whole row is the button |
| Primary button | `.btn.primary` | `--primary` fill, 60 high, radius 14, label 19/600, optional leading icon. One per screen |
| Secondary button | `.btn` | surface, 1.5 px `--line-strong`, 56 high |
| Text button | `.btn.ghost` | underlined ink label, 48 high |
| Danger | `.btn.danger` | 1.5 px `--bad` edge, ink label, with a word that says what is deleted |
| Bar button | `.bar-btn` | icon + word, 56 high, surface, 1.5 px `--line-strong` (Pause, Help, Back) |
| Chip | `.chip` | 48 high (was 44), pill, 1.5 px `--line-strong`; pressed = ink fill, page-colour label, tick |
| Segmented control | `.seg` | `--well` ground with a 1.5 px `--line-strong` edge, 4 px inset; selected segment = surface with a 1.5 px ink edge and a tick; segments 48 high and wrap as today |
| Switch | `.switch` | track 56 × 32 inside the 64 × 48 box; off = surface, 1.5 px `--line-strong`, grey thumb at the left; on = accent track, `--accent-ink` thumb at the right; "On" / "Off" text beside it as today |
| Progress ring | `.pring` | 1.5 px `--line-strong` track, 6 px accent arc with round caps, count inside ("1/3") |
| Meter | `.bar` | 10 px, `--well` ground with a 1.5 px `--line-strong` edge, accent fill, always next to its number |
| Badge | `.badge` | pill, `--accent-soft`, 1 px accent edge, accent text 16/600 ("Next"). `.badge.boss` / `.hard` lose their red and orange: same pill with the word |
| "New best" | `.badge-new` | on the panel: 1.5 px brass edge, brass arrow icon and words |
| Count badge | `.tab-count` (new) | 20 px ink disc with the number, on the Me tab |
| Sheet | `.sheet` | surface, radius 20 top (bottom sheet on phones, centred card 560 max on tablets), serif title 24, body 18, one primary and one text button; `--scrim` behind |
| Toast | `.toast` | ink ground, page-colour text, radius 14, 16/600; never over the results dock |
| Tab bar | `#tabbar` | surface, 1 px top line, three tabs, icon 24 + label 16; active per §2.6 |
| Top bar (sub-screens) | `.topbar` | Back bar button left, serif 24 title centred, 64 min height |
| Streak button | `#hub-streak` (`.bar-btn.hub-streak`) | flat, 1.5 px `--line-strong`, flame (brass fill, `--reward-ink` outline) + "23 days"; opens the calendar; `aria-label="23 days in a row. Open calendar"` |
| Focus | all | 3 px `--accent` ring, 2 px offset (`:focus-visible`) |
| Disabled | all | 55 % opacity plus `aria-disabled`; never the only way a state is shown |

---

## 6. Screens

Renders: `today-*.png`, `games-*.png`, `games-full-*.png`, `play-*.png`, `results-*.png`, `me-*.png`,
`settings-*.png`, each in `light` and `dark`, plus `*-hc.png` and the 320 px checks.

### 6.1 Welcome and onboarding (`onboard.js`, `#modal`)

Page background, the mark at 72 px, "HyperFocus" in the serif at 36, one line ("Short puzzles for
every day."), a "Play" primary button and nothing else on the first page. The guided first game keeps
its coach marks: a surface bubble with a 1.5 px ink edge and an ink arrow, 18 px text. "What's new"
after the update is a sheet with four lines: "The app is now called HyperFocus.", "A new look, in light and dark.", "Your colours are in
Settings, under Colour.", "See your week on Me." plus the Light / Dark / Auto choice inline (§11.1).

### 6.2 Today (`#home`, `hub.js` `render`)

Top to bottom: header (serif "Today", date in muted, streak button); one card holding the goal ring,
"1 of 3 games played", a muted line ("2 more to reach today's goal", or "Today's goal done" with a
tick) and the primary button "Play Letter Lock"; section heading "Today's 5 puzzles" with "1 of 5 done";
one grouped list of five rows. Row end states: "Play ›", "Try again ›" (accent), "Done" with a tick
(good), and for a puzzle lost with no tries left a muted cross and "Missed". For a new player the list
is replaced by one line, as in 5.2. Nothing else is on the screen. At 360 × 800 all five rows are
visible; at 320 × 640 with Extra large text the button is above the fold.

### 6.3 Games (`#games`, `renderGames`)

Header "Games". Stage card: "Stage 1" and "0 of 3 done"; three numbered steps joined by a line (next
step = accent disc and a "Next" badge; done step = disc with a tick and "Done"); primary "Play Letter
Lock" (or "Continue with Ink Clash"); a muted line with a lock, "Stage 3 unlocks Mini Sudoku". Then
"All games" with "12 of 15 unlocked", the skill chips (§11.3), and one grouped list: icon tile, name,
"Memory · Level 27", chevron. Locked games stay in the list with a lock in the tile, a muted name and
"Logic · Unlocks at stage 3"; tapping one shows the existing toast. The "+ N more games to unlock"
line goes away because all 15 are listed.

### 6.4 Level map (`#gmap`, `renderGmap`)

Top bar with Back and the game name. Each block of ten levels is a row in a grouped list ("Levels 1 to
10", "12 of 30 stars", chevron down or a lock). The open block shows a 5-column grid of 56 px level
buttons: done = surface, 1.5 px `--line-strong`, number, and three small stars under it
(`--reward-deep` filled, outlines for the rest); current = accent fill, `--accent-ink` number, the
word "Next" under it; locked = `--well`, muted number, lock; every tenth level carries the word "Boss"
in muted 16 px instead of a red edge. No bobbing.

### 6.5 Intro and how-to (`#intro`, `howto.js`, `css/v3/howto.css`)

Intro: Back, game name in the serif, skill word and level in muted, the how-to picture on a card, one
line of instruction, primary "Play", text button "How to play". How-to pages: one picture card per
step (the SVG art is recoloured through `art.js`, §7.1), a step counter "2 of 4" in words, "Next"
primary that becomes "Play" on the last page (the device test reads this label), "Back" as a text button.

### 6.6 Play chrome (`#play`, `shell.js`, `css/games.css`)

Top bar: "Pause" and "Help" bar buttons, 56 high with an edge, the game name (18/600) and "Level 27"
(16 muted) between them. Phase title in the serif (32) with a one-line instruction (`#p-prompt`).
Then one card that holds the status row (ink hearts + "3 lives" left, "Round 1 of 7" right), the
clock (clock icon, 10 px meter, seconds in 22 px tabular; hidden when "Play without a clock" is on)
and `#p-stage`. The card is centred in the free height. A game's own secondary action ("Show again",
"Hint", "Clear") is a secondary button under the card. `#p-ready` is the page colour at 96 % with
"Ready" in the serif and "Tap to start". Low time: the meter turns `--bad` and the seconds get a
clock-alert icon, as now, without pulsing faster than 1 Hz.

### 6.7 Pause (`#pause`) and stage-game done (`#pdone`)

A sheet over `--scrim`: "Paused" in the serif, "Resume" primary, "Restart" and "How to play"
secondary side by side, "Leave game" as a text button. `#pdone` uses the same sheet.

### 6.8 Review (Glow Grid and similar, 5.2 §1.4)

Review cells follow §7.1: right = good edge 2 px + tick; missed = accent fill + centre mark + dashed
ink edge; wrong tap = `--bad` edge 2 px + cross. The caption says the counts in words.

### 6.9 Results (`#results`), stage done (`#wdone`), fail

Results is a page with a fixed dock, no "More" disclosure.

- Top: "Glow Grid · Level 1" (16/600 muted), "Level complete" in the serif (`#r-title`).
- Panel (`--panel`): three stars (solid brass; unearned = outline in `--panel-muted`),
  "3 of 3 stars · No mistakes." (`#r-stars-n`, `#r-line`), "Score", the score at 48 (`#r-score`),
  "New best" (`#r-best`), then a strip of two stats with a divider ("37.0 s Time left", "0 Mistakes";
  `#r-stats`), which wraps to one per row when narrow.
- A grouped list under it: the new trophy as a row (brass tile, name, "New trophy", chevron; opens the
  trophy sheet; `#r-banner`), the rank row ("Rank 13", "60 of 580 points", meter), and when present
  the tip (`#r-tip`) as a muted row.
- Dock (surface, 1 px top line, safe-area padding): primary = the next sensible step (§11.4); then
  "Play again" (with the redo icon) and "Share" side by side; then "Home" underlined.
  "Challenge a friend" and "All levels" move into the Share sheet and the game's row in Games; if the
  owner wants them kept on this page they go in the list as rows, never in the dock.
- Fail: title "Out of time" or "Out of lives", the panel shows outline stars, the score and the same
  strip; primary "Try again"; secondary "How to play" and "Skip this one" (when offered), "Try a
  practice round" as a row; "Home". No red anywhere on the page.
- Stage done (`#wdone`): serif "Stage 1 complete", a grouped list of the three games with stars,
  the reward as a brass-tiled row ("New game: Mini Sudoku"), primary "Next stage", "Home".

Copy changes: "Level 1 done!" → "Level complete" with the level in the line above; "No mistakes.
Lovely." → "No mistakes."; "Brain score" → "Overall score".

### 6.10 Me (`#stats`)

Header "Me" and the streak button. Rank card: "Rank 13", "Overall score 545", meter, "60 of 580 points
to rank 14". "This week" card (§11.2). One grouped list: Calendar ("23 days in a row · best 23"),
Trophies ("13 of 41", "1 new" in brass text when there is one), My scores ("Bests for every game"),
Settings ("Text size, sound, appearance"). Fits 360 × 800 without scrolling.

### 6.11 My scores (`#skills`)

Top bar. A card with "Overall score" and the number at 48. The six skills as rows: skill icon in a
neutral tile, name, a single-hue accent meter and the number. No skill colours. Caption kept: "Based on
your play in HyperFocus only." Records: three KPI cells on `--well` ("Best run", "Days played",
"Levels done"), then "Best score per game" as a grouped list with neutral tiles.

### 6.12 Trophies (`#trophies`, `trophies.js`)

Grid of cards, two columns (three from 600 px). Earned: brass tile with the trophy's icon in
`--reward-ink`, name 18/600, date 16 muted. Not earned: `--well` tile, muted icon, name, and the rule
in muted. New: the word "New" as a badge. The trophy sheet: 72 px brass tile, serif name, what it was
for, "Share" secondary, "Close".

### 6.13 Calendar (`#calendar`, `calendar.js`, `css/v3/calendar.css`)

Sheet with the month in the serif and Back / Next month bar buttons. Seven columns, cells at least
44 px wide and 48 high. Played day = accent disc with the day number in `--accent-ink`; all five
puzzles solved = the same disc with a small brass star above the number; spare day used = hollow disc
with a 1.5 px accent edge and a drop icon; missed = plain number in muted; today = 2 px ink ring
around whatever it is. A legend under the grid names each mark in words. Summary line: "23 days in a
row · best 23 · 2 spare days".

### 6.14 Settings (`#settings`, `#settings-more`, `settings2.js`, `app.js`)

One grouped card per screen. Order: Appearance (Auto / Light / Dark segmented, §11.1); Colour (§10);
Text size (Normal / Large / Extra large); Sound; Vibration; High contrast; Play without a clock (with
its hint line); Patterns on colours; Reminder and Reminder time; then "More" (backup, reset, about,
licences, privacy). Backup and reset sheets keep their 5.2 layout and words with the new sheet,
buttons and a `--well` text area with a 1.5 px `--line-strong` edge. Reset stays behind a danger
button and its existing confirmation step.

### 6.15 Sheets: goal, reminder, rate, generic modal (`#goal`, `remind.js`, `rate.js`, `#modal`)

All use the sheet component and one at a time (5.2 WP7). Goal done: ring filled with a tick, serif
"Today's goal done", streak line with the flame, the spare-day row with a drop icon when earned,
primary "Keep playing", text "Done". Reminder: serif question, time segments, "Remind me" primary,
"Not now" text. Rate: as now.

### 6.16 Share card (`sharecard.js`) and store art (`tools/store-assets.mjs`)

1080 × 1080: ink ground `#16202A`, the mark top left, game and level in paper, stars in brass, the
score in Inter 650, "HyperFocus" in Newsreader (loaded with `document.fonts.load` before drawing).
`themeColors()` returns the fixed share palette; the player's colour is not used on the card.

### 6.17 `#too-old`, offline, errors

Page colours, serif title, body text, one secondary button. No illustration.

---

## 7. Game boards

### 7.1 Board tokens (in `tokens.css`, both themes)

Boards were written for white ink on dark glass: about 176 colour literals in `css/games/` and
`js/games/`. They move to these tokens so one definition serves light, dark and high contrast.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--cell` (colour) → `--b-cell` | `var(--well)` | `var(--well)` | empty cell |
| `--b-edge` | `var(--line-strong)` | same | 1.5 px cell edge |
| `--b-grid` | `var(--line)` | same | thin grid lines; box lines use `--ink` at 2 px |
| `--b-lit` | `var(--accent)` | same | lit, selected, path, active |
| `--b-lit-ink` | `var(--accent-ink)` | same | mark or digit on a lit cell |
| `--b-given` | `var(--ink)` | same | fixed digits and letters |
| `--b-entry` | `var(--accent)` | same | the player's own digits and letters |
| `--tile` | `#FFFFFF` | `#262D37` | a card or token that carries a symbol |
| `--tile-ink` | `#16202A` | `#F3F0E9` | symbol on a tile |
| `--tile-edge` | `var(--line-strong)` | same | 1.5 px |
| `--b-right` / `--b-wrong` | `var(--good)` / `var(--bad)` | same | 2 px edge plus tick / cross |
| `--b-hint` | `var(--reward-ink)` | `var(--reward)` | hint ring, dashed 2 px |

`--b-cell` is named so it does not collide with the `--cell` size variable some games already use.

Common rules: cell radius 12 (8 when a cell is under 40 px, as in 6 × 6 Sudoku); unlit = `--b-cell`
with a `--b-edge` edge; lit = `--b-lit` and a centre mark 30 % of the cell; no glow, no inner shadow,
no gradient; press = 2 % scale. Minimum cell 48 px for cells that are tapped. On a 320 px phone the
board card's padding drops to 8 and the gap to 6, which gives 50 px cells on a 5 × 5 board
(`play-320-light.png`); boards with more columns already go edge to edge with a 4 px gap and keep
their existing minimums (Spin Hunt tokens keep their drawn size, v5 WP7). Where an existing board has
cells that are selected with a number pad rather than tapped (Sudoku 6 × 6), the 48 px rule applies to
the pad keys.

How-to pictures (`art.js`) take the same tokens through `currentColor` and CSS variables instead of
the literals `#fff`, `#ffd76a`, `#3ddc97`, `#ff6b6b`.

### 7.2 The fifteen games

| Game (id) | Board in 6.0 | Literals to replace (files) |
|---|---|---|
| Spin Hunt (`spin`) | Rings are 1.5 px `--b-edge` circles on the card; tokens are `--tile` discs with `--tile-ink` symbols and a `--tile-edge`; the target is shown as the same disc in the prompt; a found token gets a good edge and a tick. Drop the cream `#ffe9c7` discs and the drop shadow | `spin.css`, `spin.js` (5) |
| Glow Grid (`glow`) | Exactly the mock: `--b-cell` cells, lit = accent + centre mark; review per §6.8. Remove the violet `#c4a5ff` and white glows | `glow.css` (22), `glow.js` (5) |
| Letter Lock (`vine`) | Dials are `--tile` columns with a 1.5 px edge, the active letter in `--tile-ink` at the dial size, neighbours in muted; guess rows use Wordle-free wording and marks: right place = good edge + tick corner, in the word = `--reward-ink` edge + dot corner, not in the word = `--well` + muted letter; keys follow the same three marks. The lime and sky literals go | `vine.css` (33), `vine.js` (14) |
| Math Rush (`sum`) | The expression on one `--tile` card, digits in `--tile-ink`; answers as four secondary buttons 64 high; right / wrong per §7.1 | `sum.css`, `sum.js` (3) |
| Number pad (`numpad`) | Keys are secondary buttons, 56 high; the selected key = accent fill; a used-up digit is muted with a tick | `numpad.css` (10) |
| Mini Sudoku (`sudoku`) | Surface board, 1 px `--b-grid` lines, 2 px `--ink` box lines; givens `--b-given` 600; entries `--b-entry`; selected cell = accent 2 px edge and `--accent-soft` ground; same row, column and box = `--well`; conflict = `--bad` edge + small cross in the corner. The mint `#5fe3ab` goes | `sudoku.css` (26), `sudoku.js` (6) |
| Letter Drift (`drift`) | Letter tiles = `--tile` with an edge; the lane is `--well`; the chosen letters row is a line of `--b-cell` slots; a found word flashes a good edge with a tick | `drift.css` (25), `drift.js` (5) |
| Ink Clash (`ink`) | The one game whose content is colour. The five inks stay as data colours but are re-picked so each reaches 3:1 against both `--tile` values, and each keeps its pattern and its written name; the word card is a `--tile`. `tests/a11y-colour.test.js` is re-run on the new set | `ink.css` (19), `ink.js` `COLOURS` (16) |
| One Path (`path`) | `--b-cell` cells; the path is an 8 px accent line with round joins and an accent dot on each visited cell; start and end are ink discs labelled "A" and "B"; blocked cells are `--line-strong` hatching | `path.css` (13), `path.js` (5) |
| Number Forge (`forge`) | Number tiles = `--tile`; the target on the panel style in miniature (ink ground, paper digits); operators as 56 px secondary buttons; a used tile = `--well`, muted, ticked | `forge.css` (21), `forge.js` (10) |
| Stepping Stones (`stones`) | Stones are `--tile` rounded rectangles (radius 16) with an edge; the shown step = accent fill + its order number in `--b-lit-ink`; pressed in order = good edge + tick | `stones.css` (22), `stones.js` (3) |
| Missing Piece (`piece`) | The pattern grid is a surface card with `--b-grid` lines; shapes are drawn in `--tile-ink` only, with fills as ink at 100 / 45 / 0 % plus the existing patterns, not hues; the gap is a dashed `--b-edge` cell with "?"; options are tiles in a row, 64 px min | `piece.css` (19), `piece.js` (7) |
| Odd Bloom (`odd`) | Items are `--tile` cells with one-ink shapes; exactly one differs by shape, as now; the pink and violet literals go; right = good edge + tick, wrong = bad edge + cross | `odd.css` (15), `odd.js` (2) |
| Number Chain (`chain`) | Number discs = `--tile` with an edge, 56 px min; the next link = accent 2 px edge; linked = accent fill, `--b-lit-ink` digit, and a 4 px accent connector | `chain.css` (26), `chain.js` (3) |
| Twin Turn (`twin`) | Card back = `--well` with an edge and a small mark of the logo's three pieces in `--line-strong`; face = `--tile` with an ink symbol; matched = good edge + tick, then 55 % opacity. The navy `#3d4a7a` back goes | `twin.css` (13), `twin.js` (4) |
| Next Up (`nextup`) | The sequence is a row of `--tile` cards; the gap is a dashed cell with "?"; options are tiles, 64 px min | `nextup.css` (8), `nextup.js` (6) |
| Trials shell (`trials`) | Round dots: done = accent dot, current = ring, to do = `--b-edge` ring; feedback flash = edge + glyph, not a green or red wash | `trials.css` (12) |

Names stay as they are in 6.0 ("Odd Bloom", "Glow Grid"); renaming games is out of scope.

---

## 8. Icons

One family for the 15 games and all UI glyphs, replacing `www/js/icons.js` content while keeping every
key that code reads (`ICONS.check`, `chevronR`, `chevronD`, `close`, `lock`, `share`, `map`, `info`,
`flame`, `calendar`, `flag`, `drop`, `sparkle`, `clock`, the 15 game ids, the six skill icons).

- 24 px grid, 1.75 px stroke (2.2 when shown at 16 to 18 px), round caps and joins, no fills except at
  most one small solid element per icon (`.f`).
- Always `currentColor`: ink on a `--well` tile for games, muted or accent in chrome.
- The 15 game icons and 30 UI icons are the `P` map in `mock.html`; `games-full-*.png` shows all 15 in
  both themes. Game icons: spin (arrow circle with a centre dot), glow (four squares, one solid), vine
  (lock with an A), sum (plus, equals, times, minus), sudoku (grid), drift (A with speed lines), ink
  (drop), path (two nodes and a route), forge (two tiles and a plus), stones (three rising ovals),
  piece (frame with a dashed corner), odd (three circles and a solid diamond), chain (two links), twin
  (two cards), nextup (rising bars with an arrow).
- New UI keys: `tick`, `up`, `redo`, `back`, `appearance`, `palette`, `sound`, `vib`, `contrast`, `text`.

Android notification icon: `logo-mono.svg` at 24 dp, white on transparent.

---

## 9. Logo and splash

Files: `final/logo.svg` (app icon), `final/logo-mono.svg` (`currentColor`), `logo.png` (512),
`logo-48.png`, `logo-sheet.png` (sizes 192 to 24, round mask, three wallpapers, mono, lockups).

> Changed after WP9: the owner renamed the app **HyperFocus** (full name and store title "HyperFocus: Brain
> Games") and replaced the first 6.0 mark, a capital B of three playing pieces, with the H below.

**Names.** "HyperFocus" is the launcher label, the web short name and the name in every screen, share
text and card. "HyperFocus: Brain Games" is the store title, the page title, the web app's full name and
the heading of the privacy and licence pages. The application id, storage keys and internal identifiers
keep their old names.

**The mark.** A capital H whose two pillars give way around one focal point. The point is the brass
piece: the thing being focused on. No brain drawing, no petals, no gradient.

| Part | Value |
|---|---|
| Ground | ink `#16202A`, radius 116 of 512, with a 6-unit inner keyline `#2F3B48` so the tile keeps its edge on black wallpapers |
| Pillars | paper `#F5F2EA` |
| Focal point | brass `#E2B04A` (8.3:1 on the ground) |
| Geometry (512 box) | left `M108 104h84a24 24 0 0 1 24 24v58.72a80 80 0 0 0 0 138.56V384a24 24 0 0 1-24 24h-84a24 24 0 0 1-24-24V128a24 24 0 0 1 24-24z`; right: its mirror image; point: circle at 256, 256, r 52 |

It holds at 24 px and under a round mask (`logo-sheet.png`). The monochrome version is the same three
solid shapes; the gap around the point keeps them apart without colour.

**Wordmark.** "HyperFocus" in Newsreader 600, tracking -1 at 54 px, ink on light and paper on dark,
with a smaller "Brain Games" in Inter 500, muted, under it. Shipped as outlines, not live text
(`WORD` and `SUB` in `tools/brand.mjs`).

**`tools/make-icons.mjs`** changes:

- Replace `petals()` with `pieces({ mono })` returning the three shapes (mono: all `#fff`), and the
  constants `GREEN`, `GREEN2`, `LEFT`, `RIGHT`, `LOBES` with `INK = '#16202A'`, `PAPER = '#F5F2EA'`,
  `BRASS = '#E2B04A'`, `KEYLINE = '#2F3B48'`. Remove the radial gradient `BG`.
- `iconSvg({ shape })`: flat ink ground for `rounded`, `square` (iOS, store) and `circle`; the keyline
  only on `rounded`.
- `layerSvg(mono)`: `viewBox="-174 -174 860 860"`; the mark fits inside the 66 dp safe circle (the
  farthest corner is 220 units from the centre; the safe radius in that view box is 263). The round
  legacy icon draws the mark at 0.8. Android adaptive background
  colour becomes `#16202A` in `android/app/src/main/res/values/ic_launcher_background.xml`.
- `splashSvg(w, h)`: flat page colour `#F5F2EA`, the rounded icon at 240 u, "HyperFocus" under it
  and a smaller "Brain Games" under that, as outlined paths (stored once in the
  tool; do not rely on a font being installed where the tool runs). The `opaque` page background in the screenshot step becomes the
  page colour. A dark splash (`drawable-night*/splash.png`, `#0E1116`, paper word) is added for
  Android; iOS gets the dark variants of `Splash.imageset`.
- Outputs are unchanged in name and size: `www/icons/icon.svg`, `icon-192/512/1024.png`, the fastlane
  icon, the iOS app icon, the five `mipmap-*` sets (launcher, round, foreground, monochrome), every
  `splash.png`.

Other places that hold the old green `#0f3d2e`: `www/index.html` (`theme-color`), `www/manifest.webmanifest`
(`theme_color`, `background_color`), `capacitor.config.json` (`backgroundColor`), `tools/store-assets.mjs`.
They become `#F5F2EA`, and `app.js` updates `meta[name=theme-color]` and the Capacitor status-bar style
whenever the resolved theme changes (`#0E1116` and light icons in dark).

**Originality.** The mark was drawn for this app and does not copy any mark the designers know of.
An H with a dot is an easy idea to reach; nobody has run a similarity or
trademark search on the mark or the name. That search is a release task (§15), not something this document can settle.

---

## 10. The eight themes

Today a player chooses one of eight full-screen colour themes; six of them are unlocked by rank
(Lavender 5, Sunset 7, Ocean 9, Sakura 12, Ink & Paper 15, Imperial Gold 20). A full-screen gradient
theme cannot exist inside 6.0, but a player who earned Imperial Gold must not lose it.

**Decision: every theme becomes a colour.** The page, cards and text are the 6.0 light or dark
surfaces for everyone; the theme a player selects sets the accent (§2.5).

- `THEMES` in `themes.js` keeps the eight ids, their `plv` and `legacy` rules and `themeOwned()`
  unchanged, and gains `{ id: 'cobalt', name: 'Cobalt', plv: 1, legacy: 1 }` as the first entry.
  Display names: "Ink & Paper" → "Ink", "Imperial Gold" → "Gold"; the rest keep their names.
- Rank rewards in `progress.js` stay at the same ranks; the label changes from "Lavender theme" to
  "Lavender colour". `themeRule()` stays "Lavender opens at rank 5."
- `body.className` stays `theme-<id>` (plus `reduce-motion`). `css/style.css` replaces the eight
  gradient blocks with nine accent blocks: `html[data-theme="light"] body.theme-jade { --accent: ... }`
  and the dark twin. `[data-swatch="<id>"]` keeps working for the picker.
- New installs start on `cobalt` (`DEFAULTS.settings.theme`).
- Existing saves, once (§12): a save still on `jade`, the old default that most players never
  changed, moves to `cobalt`; any other selected theme is kept as that colour. Jade stays owned and one
  tap away. The "What's new" sheet says where colours live.
- Settings shows "Colour": a 3-column grid of 72 px cells, a 28 px disc and the name under it; the
  selected one has an ink edge and a tick in the disc; a locked one has a lock in the disc, a muted
  name, and tapping it shows the rule as a toast, as now (`settings-*.png`). The hint line under the
  heading names the next one to open ("Sakura opens at rank 12").
- High contrast overrides the colour while it is on (§2.3); the choice is kept.

What a player loses: the coloured background. What they keep: every unlock, the rank at which each
opens, and a visible difference when they pick one (`today-dark-jade.png`).

---

## 11. New features

Four, all offline, no account.

### 11.1 Appearance: Auto, Light, Dark

A segmented control at the top of Settings and inside the 6.0 "What's new" sheet. Auto follows
`prefers-color-scheme` and reacts to changes while the app is open. Default: Auto. Stored in
`data.v3.prefs.appearance` (`'auto' | 'light' | 'dark'`); the resolved value is written to
`<html data-theme="light|dark">`, and `<html data-appearance>` holds the setting. An inline script in
`index.html` sets `data-theme` from `localStorage` before first paint so the app never flashes the
wrong theme. High contrast stays a separate switch that works on either.

### 11.2 This week (on Me)

"14 games · 5 of 7 days", seven bars for the last seven days with the count above each bar and the
weekday letter under it, today marked by a band and a bold letter, days with no play shown hollow with
"0". One line under it: "Most played: Memory · Least: Words" (skills by number of games played, never
by score). Shown from the second day of play; before that the card says "Play today to start your
week." Needs a small per-day log (§12).

### 11.3 Skill filter on Games

Chips above All games: All, Memory, Logic, Words, Attention, Speed, Flexibility, from the `skill` field
in `GAME_META`. One chip is pressed at a time; the pressed chip has a tick; the row scrolls sideways
with the next chip visibly cut off as the cue. The choice is not saved. With a filter on, locked games
of that skill stay in the list. `aria-pressed` on each chip; the list is `aria-live="polite"` with
"3 games".

### 11.4 Results as a page with the next step

Stats are always visible and the dock holds the actions (§6.9). The primary button is the next
sensible step:

| Came from | Primary |
|---|---|
| A level, passed | "Next level" |
| One of today's five, another is open | "Next puzzle: One Path" |
| Today's five, all done | "Back to Today" |
| A stage game, stage not finished | "Continue with Ink Clash" |
| Failed | "Try again" |

`#r-next` keeps its id; only its label and target change.

Considered and left out: search, favourites, leaderboards, avatars, "vs average", skill bars on Me,
resume of an unfinished game.

---

## 12. State and flags

`data.schema` stays 2. New state lives under `data.v3`, merged by the existing two-level merge in
`storage.js`:

```js
v3: {
  look: 6,                         // marker: the one-time 6.0 migration has run (absent or < 6 = run it)
  prefs: { appearance: 'auto' },   // 'auto' | 'light' | 'dark' (joins clockAsked, patterns, ...)
  days: {},                        // 'YYYY-MM-DD' -> { n: games finished, sk: { memory: 2, logic: 1 } }, pruned to 14 days
}
```

- `meta.migrateLook(data)`: if `v3.look !== 6`: when `settings.theme === 'jade'` set it to `'cobalt'`;
  set `v3.look = 6`. Runs once; a backup made on 5.2 and restored on 6.0 runs it on load. A fresh save
  starts with `look: 6` and `theme: 'cobalt'`.
- `settings.theme` keeps its key and meaning (the selected colour id). `settings.highContrast`,
  `textSize`, `sound`, `haptics` are unchanged.
- `v3.days` is written where `v3.goal.n` is incremented today (one finished game = one count, any
  mode). `v3.week` (unused since 5.0) is left alone.
- `<body>`: `className` is exactly `theme-<id>` or `theme-<id> reduce-motion`, as now.
- `<html>` data attributes: existing `data-text`, `data-contrast`, `data-patterns`, `data-clock`,
  `data-screen`; new `data-theme="light|dark"` (resolved) and `data-appearance="auto|light|dark"`.
  Nothing new goes on `<body>`.
- CSS selects on `html[data-theme="dark"]`, never on `prefers-color-scheme` directly, so the setting
  and the tests control it.
- `css/v3/theme-colors.json` is rewritten: `{ light: {...}, dark: {...}, highContrast: { light, dark },
  accents: { cobalt: [light, dark, softLight, softDark, inkDark], ... }, board: {...} }`; it stays the
  single source the contrast test reads and checks against the CSS.

---

## 13. Work packages

In order. Each lists the files it owns; a later package does not edit an earlier one's files except
where stated. The app must run and the unit tests pass after every package; e2e may be red between
WP2 and WP4 only for the selectors listed in §14.

**WP1. Tokens, fonts, themes as colours.**
Files: `www/css/v3/tokens.css`, `www/css/style.css` (theme blocks, `.lvl`, `.badge`, `.toast`, `.modal`),
`www/css/v3/theme-colors.json`, `www/fonts/*` (new), `www/licenses.html`, `www/sw.js` (file list,
cache name `tilebloom-v24`), `www/index.html` (font preload, inline theme script, `theme-color`),
`www/js/themes.js`, `www/js/storage.js` (defaults), `www/js/meta.js` (`migrateLook`),
`www/js/app.js` (`applySettings`: `data-theme`, `data-appearance`, status bar, `matchMedia` listener;
confetti removed), `www/js/native.js` (status-bar style), `tools/contrast.mjs` (new, from the scratchpad).
Delivers §2, §3, §4, the alias table, both themes and high contrast. After this package the whole app
is in the new palette through aliases, boards included, in dark and light.
Tests: rewrite `tests/contrast.test.js` (every pair in §2.2 and §2.5 for light, dark, high contrast;
JSON matches CSS); update `tests/tokens.test.js` (type token values; a check that both WOFF2 files and
licences exist and are in `sw.js`); `tests/sw.test.js` (file list); `tests/progress.test.js` (reward
label "colour"); `tests/backup.test.js` (a 5.2 backup on `jade` restores as `cobalt`, one on `gold`
stays `gold`); `tests/meta.test.js` (`migrateLook` runs once); `tests/css-scope.test.js` unchanged
but must pass; `tests/e2e/trail.e2e.mjs:276` expects `theme-jade` → `theme-cobalt`;
`tests/e2e/allages.e2e.mjs` (`/^theme-[a-z]+$/` still holds).

**WP2. Components and the three tabs.**
Files: `www/css/v3/shell.css`, `www/css/v3/hub.css`, `www/js/hub.js` (Today, Games, Me, My scores
markup), `www/js/icons.js`, `www/index.html` (`#home`, `#games`, `#stats`, `#skills`, `#tabbar`).
Delivers §5, §6.2, §6.3, §6.10, §6.11, §8, §11.2 (needs `v3.days`: `www/js/progress.js` goal counter),
§11.3.
Tests: `tests/copy.test.js` ("Brain score" → "Overall score"; icon keys); `tests/e2e/flow5.e2e.mjs`
and `tests/e2e/games.e2e.mjs` ("Brain score", "Opens after stage" → "Unlocks at stage", `.gcard` if
the class changes: keep `.gcard` and `data-game` on rows to avoid that); `tests/e2e/trail.e2e.mjs`
("Opens after"); `tests/e2e/wp4.e2e.mjs`, `daily.e2e.mjs` (`.daily-row`, `data-slot` kept);
`tests/e2e/allages.e2e.mjs` and `visual-taps.e2e.mjs` (tap sizes, fit at 320 with Extra large; the contrast
sampler in `visual-taps` keeps working on solid backgrounds and is run in both themes).
New unit test `tests/week.test.js` for the `v3.days` log and the most / least played line.
Device test (`tests/device/android.mjs`): `#bt-label` must still read "Play" for a new player and
"Continue" during a stage (lines 246, 296, 305); so the stage button's visible label is built as
`<span id="bt-label">Play</span>` + a second span with the game name (" Letter Lock"), and
"Continue" + " with Ink Clash". The step text "Games lists the owned games and the next two" (line 253)
changes to "Games lists all 15 games, locked ones marked".

**WP3. Play chrome, pause, results, stage done.**
Files: `www/css/games.css`, `www/css/v3/flow.css`, `www/js/shell.js`, `www/js/flowcopy.js`,
`www/index.html` (`#intro`, `#play`, `#results`, `#wdone`).
Delivers §6.5 to §6.9, §11.4. Keep every id the tests use: `#r-title`, `#r-stars`, `#r-stars-n`,
`#r-line`, `#r-banner`, `#r-next`, `#r-retry`, `#r-help`, `#r-skip`, `#r-practice`, `#r-home`,
`#r-score`, `#r-best`, `#r-stats`, `#r-tip`, `#r-share`, `#p-timer`, `#p-lives`, `#p-prompt`, `#p-stage`.
`#r-more` and `#r-details` go: the details are always shown.
Tests: `tests/flowcopy.test.js` ("done!" → "Level complete", "Lovely" removed, "New trophy" kept as
the row's sub-line); e2e that click "More" first (`harness.mjs`, `wp2`, `wp3`, `wp4`, `wp5`, `word`,
`flow5`) drop that step in `harness.mjs` once; "Level N done!" assertions in `trail`, `flow5`, `wp2`,
`games`, `onboard` e2e; `challenge.e2e.mjs` and `flow5` ("Challenge a friend" moves into the Share
sheet); `tests/copy.test.js` ("More").
Device test: line 373 to 374 finds the lowest node labelled "Play" and one labelled "Try a practice
round" on a failed result: both labels stay; "Try a practice round" must remain a visible button text.

**WP4. Sheets and sub-screens.**
Files: `www/css/v3/meta.css`, `www/css/v3/extras.css`, `www/css/v3/howto.css`, `www/css/v3/calendar.css`,
`www/css/v3/journey.css`, `www/js/settings2.js`, `www/js/app.js` (settings render: the `select[data-set=theme]`
and `#theme-swatches` become the Colour grid; keep `#theme-swatches`, `role="radiogroup"` and
`data-swatch`), `www/js/onboard.js`, `www/js/howto.js`, `www/js/calendar.js`, `www/js/trophies.js`,
`www/js/remind.js`, `www/js/rate.js`, `www/js/journey.js`, `www/index.html` (those sections).
Delivers §6.1, §6.4, §6.12 to §6.15, §6.17, §10 (picker), §11.1 (control).
Tests: `tests/e2e/wp1.e2e.mjs`, `wp2.e2e.mjs` (swatches, `aria-label="Themes"` → "Colour"),
`onboard.e2e.mjs`, `howto.e2e.mjs`, `tests/howto.test.js`, `tests/calendar.test.js`,
`tests/remind.test.js`; new e2e `appearance.e2e.mjs` (Auto follows an emulated colour scheme; the
choice survives reload; no flash: `data-theme` is set before `DOMContentLoaded`).
Device test: `#ht-next` must read "Play" on the last how-to page (lines 269 to 270): unchanged.

**WP5. Boards A: grids.** Glow Grid, Mini Sudoku, One Path, Stepping Stones, Number Chain, number pad,
trials shell. Files: `www/css/games/{glow,sudoku,path,stones,chain,numpad,trials}.css`,
`www/js/games/{glow,sudoku,path,stones,chain,trials,art}.js`.

**WP6. Boards B: words and numbers.** Letter Lock, Letter Drift, Math Rush, Number Forge, Next Up.
Files: `www/css/games/{vine,drift,sum,forge,nextup}.css`, `www/js/games/{vine,drift,sum,forge,nextup}.js`.

**WP7. Boards C: shapes and colour.** Spin Hunt, Ink Clash, Odd Bloom, Missing Piece, Twin Turn.
Files: `www/css/games/{spin,ink,odd,piece,twin}.css`, `www/js/games/{spin,ink,odd,piece,twin}.js`.

For WP5 to WP7: §7. No rule or difficulty change; `tests/game-*.test.js`, `difficulty.test.js`,
`floor.test.js`, `clock-budget.test.js` must pass untouched. New unit test `tests/board-colours.test.js`:
no colour literal (`#hex`, `rgb(`, `rgba(`) is left in `www/css/games/` or `www/js/games/` outside an
allow-list (`ink.js` `COLOURS`, pattern definitions). `tests/a11y-colour.test.js` is re-run against the
new Ink Clash set on both `--tile` values. `tests/e2e/games.e2e.mjs`, `input5.e2e.mjs`, `word.e2e.mjs`,
`relaxed.e2e.mjs`, `visual-taps.e2e.mjs` run in light and in dark (a `theme` parameter in `harness.mjs`)
at 320 × 568 and 360 × 800, checking cell size (≥ 48 where tapped) and computed contrast of digits and
marks against their cell. These three packages can be done in parallel after WP1.

**WP8. Logo, splash, share card, store art.**
Files: `tools/make-icons.mjs`, `www/icons/*`, `android/app/src/main/res/mipmap-*`, `drawable*/splash.png`,
`values/ic_launcher_background.xml`, `ios/App/App/Assets.xcassets/*`, `fastlane/metadata/android/en-US/images/*`,
`www/manifest.webmanifest`, `capacitor.config.json`, `tools/store-assets.mjs`, `www/js/sharecard.js`,
`PLAY_STORE.md`. Delivers §9, §6.16.
Tests: `tests/sharecard.test.js` (palette), `tests/share.test.js`; the tests that only mention
`icon.svg` as a file name (`copy`, `difficulty`, `floor`, `game-odd`) are unaffected.

**WP9. Clean-up, QA, release 6.0.0.**
Files: remove unused aliases from `tokens.css`; `package.json` version, `APP_VERSION`, "What's new"
lines in `onboard.js`; `README.md`, `docs/AUDIT-v3.md` addendum; `tests/device/android.mjs` and
`tests/device/ios.sh` step texts; screenshots for the store.
QA matrix: light, dark, each with high contrast; Normal and Extra large text; 320 × 568, 360 × 800,
412 × 915, 768 × 1024, 1280 × 800, portrait and landscape; all nine colours on Today, Play (Glow Grid)
and Settings; a 5.2 save on each of the eight themes; offline first launch (fonts load from the cache).

---

## 14. Tests at a glance

| Test | Change | Package |
|---|---|---|
| `tests/contrast.test.js` | rewritten for light, dark, high contrast, nine colours | WP1 |
| `tests/tokens.test.js` | type values; fonts bundled and cached | WP1 |
| `tests/sw.test.js` | file list, cache name | WP1 |
| `tests/progress.test.js`, `backup.test.js`, `meta.test.js` | colour label; `jade` → `cobalt` once; `look` marker | WP1 |
| `tests/css-scope.test.js` | no change; guards new component names | all |
| `tests/copy.test.js` | "Overall score", no "More", icon keys | WP2, WP3 |
| `tests/flowcopy.test.js` | "Level complete", "No mistakes." | WP3 |
| `tests/week.test.js` (new) | `v3.days`, most / least played | WP2 |
| `tests/board-colours.test.js` (new) | no literals in game files | WP5 to WP7 |
| `tests/a11y-colour.test.js` | new Ink Clash inks on both tile colours | WP7 |
| `tests/sharecard.test.js` | fixed palette | WP8 |
| e2e `harness.mjs` | theme parameter; no "More" tap | WP3, WP5 |
| e2e `trail`, `flow5`, `games`, `wp2`, `onboard` | "done!", "Opens after", "Brain score", `theme-jade` | WP1 to WP3 |
| e2e `wp1`, `wp2` | swatches are the Colour grid | WP4 |
| e2e `challenge`, `flow5` | "Challenge a friend" in the Share sheet | WP3 |
| e2e `visual-taps`, `allages` | sizes, fit and sampled contrast in both themes | WP2, WP5 to WP7 |
| e2e `appearance` (new) | Auto, persistence, no flash | WP4 |
| `tests/device/android.mjs` | `#bt-label` stays "Play" / "Continue" (246, 296, 305); `#ht-next` "Play" (270); "Play" and "Try a practice round" on a failed result (373 to 374); step text on line 253 | WP2, WP3, WP9 |
| `tests/device/ios.sh` | screenshots only; re-baseline | WP9 |

---

## 15. Open points

1. **Logo and name search.** No similarity or trademark search has been run on the mark or on the name HyperFocus (§9). Do one before the
   store listing changes.
2. **Serif metrics.** Newsreader is used for one title per screen and capped by viewport width; if any
   title still wraps badly at 320 px with Extra large text after WP2, that title drops to 32.
3. **"Challenge a friend" and "All levels"** leave the results page (§6.9). If the owner wants them
   visible there, they become rows in the list, not dock buttons.
4. **Renaming "Brain score".** 6.0 uses "Overall score". If the owner prefers the old words, only
   `hub.js` and the tests in §14 change back.
5. **Game names** such as "Odd Bloom" and "Glow Grid" come from the earlier flower theme. They are
   kept; renaming is a separate decision because players know them.
6. **Light boards.** The default is Auto, so many players will see light boards on day one. WP5 to
   WP7 and `tests/board-colours.test.js` gate the release: 6.0.0 is not tagged while any game file
   still holds a literal outside the allow-list.
