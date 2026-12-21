# Thinkbloom 5.0: brain games for every age

Status: design spec, not implemented. Builds on DESIGN-v4.md and GAME-API.md. Target version **5.0.0**.
Reviewed build: 4.0.0 at commit 7f7a69a (`npm test`: 233 unit tests green).

User request (verbatim): "Now do an entire review, add more daily games, reminders etc and simplify UI
and then finish it and, UI is most important here so adults and senior citizens along with children
can play it and it should be very difficult buy doable"

Still in force from earlier requests: get more downloads and make it hard to put down; brain games
only; an "i" how-to for every game; when a player fails repeatedly, slow down and learn from them.

What 5.0 does, in one list:

1. **UI for all ages** (§2). Body text 18 px, nothing under 16 px, a three-step text size that scales
   text and controls, 56 px controls, labelled buttons, AAA contrast on cards, a real high-contrast
   mode, patterns as well as colours, tablets scaled up, three plain tabs: Today, Games, Me.
2. **Relaxed mode is the default** (§2.8): no clocks. Timed mode stays for players who want it.
3. **Today hub** (§3): five daily puzzles, the same for every player, a "3 games a day" goal, a streak
   with rain checks, a month calendar, a spoiler-free share text.
4. **Reminders** (§4): opt-in after the first daily goal, big time buttons, five gentle texts that
   taper off and stop.
5. **Very difficult but doable** (§5): the curves stay hard; pace now really simplifies a game below
   level 1, adds lives after repeated fails, and every puzzle game gets a hint.
6. **Finishes 4.0** (§6): Mini Sudoku, One Path, Missing Piece, Number Chain, plus one new daily-style
   game, **Number Forge**. 15 games, 3,000 levels. Unlock table, image share cards, challenge links,
   rating moments, store screenshots.
7. **21 work packages** (§7), UI first.

Hard constraints kept: `body.className` is written only by `applySettings()` and stays `theme-<id>`
(plus the existing ` reduce-motion` suffix); every new display flag goes on `<html>` as a `data-*`
attribute. `data.schema` stays 2, `data.v3.rev` stays 1, the storage key stays `tilebloom.v1`; all new
state lives under `data.v3`. Our own designs and names only: never the name, grid, colours or share
squares of the well-known daily word game, no third-party puzzle content. No IQ, medical or
"prevents dementia" wording (tests/copy.test.js). The rating prompt is the native sheet only, never
from a button, never with a pre-prompt. App id `com.thinkbloom.braingames`. Offline first: no
accounts, no server, no analytics SDK.

Evidence: screenshots of the reviewed build are in
`/tmp/claude-0/s/957216162682/scratchpad/v5-review/`. Prefix `s-` is 360×800, `m-` 412×915, `t-`
800×1280, `xs-` 320×568, all at device scale factor 1. File names used below are from that folder.

---

## 1. Review of 4.0.0

Method: every screen opened in Chromium through the e2e harness at the four sizes above, with a new
player save and a veteran save; a script measured every visible text node and every tappable element;
contrast was computed from `theme-colors.json`; each game's `build()` was printed at levels 1, 5, 10,
25, 50, 100 and 200. Not reviewed: real devices, TalkBack and VoiceOver, and
real notification delivery (the review ran in desktop Chromium only); WP21 covers them.

Measured facts used below:

- 89 `font-size` declarations in `www/css` are under 16 px (11 px: 14, 12 px: 13, 13 px: 27,
  14 px: 18, 15 px: 15, plus 9.5 px and 10 px once each).
- First-level clocks: Ink Clash 2.8 s per answer, Math Rush 5.3 s, Odd Bloom 6.4 s, Twin Turn 8.4 s,
  Spin Hunt 13 tumbling tokens in 33.9 s, Glow Grid 5 tiles shown for 1.05 s.
- Contrast today: white text straight on the page is 3.4:1 at the top of the Sakura theme and 4.1:1 on
  Sunset; `--muted` on the page falls to 2.9:1; `--faint` is 3.0–4.7:1 on cards; the Ink theme's
  primary button is white on `#d84a3a`, 4.2:1.

### P0: blocks "everyone can play", or is a bug

| # | Screen | What is wrong | Fix |
|---|---|---|---|
| R1 | All | Text is too small for older eyes. Home: game names 15 px, "Level 34" 12 px, "0 of 3" 13 px, section label 11 px. Me: weekday letters 11 px, legend 12 px, skills 14 px. HUD: sub-title 13 px, timer number 12–14 px. Results: stat labels 12 px (`s-02-home-vet`, `s-03-me-full`, `s-20-results-win`) | New type scale with an 18 px body and a 16 px floor (§2.2); sweep all 89 declarations (WP1) |
| R2 | All timed games | Every game runs against a clock from level 1 and there is no way to turn it off. 2.8 s per answer in Ink Clash is out of reach for many children and older players (`s-11-ink-L1-play`) | Relaxed mode, default for new players (§2.8, WP6) |
| R3 | Tablet | At 800×1280 the app is a phone layout in a corner: Home's stage card is 220 px wide, text is 13 px, Letter Lock keys are 34 px, half the screen is empty (`t-01-home-fresh`, `t-10-vine-3play`) | Device scale `--dev` and tablet layouts (§2.5, WP1, WP3) |
| R4 | Ink Clash | Colour is the only cue. A colour-blind player cannot play; high contrast changes nothing (`s-11-ink-L1-play`, `s-14-hc-ink`) | Each ink colour gets a fixed pattern; new palette (§2.3.3, WP5) |
| R5 | Top bars, HUD, Settings, Letter Lock | Targets under 48 px: every `.icon-btn` is 44×44; settings `select` and time input are 44 high; theme swatches 44; Letter Lock keys 32×52 at 360 wide and 28×48 at 320 | 56 px controls, 48 px minimum, big-key keyboard (§2.4, §2.7, WP2, WP7) |
| R6 | Top bars, HUD, Results | Icon-only buttons with no visible word: pause, "i", map, back, gear, share. Older players do not guess icons | Every button shows a word (§2.4, WP2) |
| R7 | Settings | Bug: the row reads "Adapt difficulty to meSlower when you are stuck, harder when you fly". `.s-sub` has no CSS rule, so the sub-line runs into the label (`s-04-settings`) | `.s-sub { display: block; }` with the small style (WP1) |
| R8 | Results | Bug: the "Badge earned" toast is drawn over the card, on top of the next-unlock line and touching the primary button (`s-20-results-win`) | Trophies and unlocks become a banner inside the card; toasts only at the top (§2.6.6, WP4) |
| R9 | All games | Pace cannot make level 1 simpler. Below level 1 it only adds 6% to clocks (max ×1.48). A player who cannot hold 5 Glow Grid tiles shown for 1.05 s stays stuck on level 1 | A "below one" ladder that really simplifies each game, and extra lives after repeated fails (§5.2, WP8) |
| R10 | Welcome sheet, launcher | The icon is still two Mahjong tiles (`s-00-welcome`). The app has no Mahjong | Draw the v4 §1.3 "thinking bloom" icon (WP20) |
| R11 | Light themes, Ink theme | Contrast failures listed above | New surface tokens, measured (§2.3.1, WP1) |
| R12 | High contrast | The switch only darkens cards. Page background, tab bar, game colours and borders are unchanged (`s-14-hc-home`) | Full high-contrast token set (§2.3.2, WP1) |

### P1: makes the app harder to use or to come back to

| # | Screen | What is wrong | Fix |
|---|---|---|---|
| R13 | Home | No "today". The daily word row is hidden until Letter Lock has been played, there is no daily set, and nothing on Home changes from day to day. The games grid is ten 72 px cards in two columns with 12 px level text; locked cards are dimmed to low contrast (`s-01-home-fresh`) | Today hub and a one-column Games list (§2.6, §3, WP3, WP10) |
| R14 | Results | Nine blocks on one card: title, ring or stars, score, two stat wells, XP bar with a level chip, next-unlock line with a bar, Focus Score, tip, how-to link, three buttons. Fail titles "Out of lives" and "You got 0% of the way through" read as a telling-off (`s-10-spin-4fail`, `s-12-ink-fail`) | One title, stars, one line, one button; the rest under "Details" (§2.6.6, WP4) |
| R15 | Intro | Skill tag 11 px, zone line with ten dots, two 13 px wells. Four progress nouns in the app: Stage, Zone, Level (game) and Level (player). The results card says "Level 1 complete" and "+16 XP · Level 13" together | Intro shows "Level 34 of 200" only; the player level is called **Rank** (§2.6.5, §2.9, WP4) |
| R16 | How-to sheet | For a veteran, step 1 is followed by up to seven 13 px feature lines that push the buttons down (`s-10-spin-2howto`) | Feature lines move to a last page "Twists so far" (§2.6.8, WP4) |
| R17 | Play HUD | The seconds are a 12 px number inside the bar; progress is "1/20" in muted 15 px; the score counter adds noise; long prompts wrap beside the buttons (`s-14-xl-vine`) | Three-row HUD (§2.6.4, WP4) |
| R18 | Letter Lock | 150 px of empty space above the board while keys are 28–32 px wide (`s-10-vine-3play`) | Board and keyboard fill the stage; A–Z big keys (§2.7.3, WP7) |
| R19 | Spin Hunt | The first game a new player meets has 13 rotated numbers on 40 px tokens with colour noise and a counter-rotating ring. Taps need to land on a 40 px moving disc | Nearest-token hit test with a 30 px radius; no clock in Relaxed; the below-one ladder removes tumble and noise (§2.7.1, §5.3) |
| R20 | Glow Grid, Stepping Stones, trial games | Right and wrong are shown by a green or red flash only | Add a tick or cross mark to every feedback flash (§2.3.3, WP5) |
| R21 | Me | The streak rule is strict and unexplained: a rain check only every 7 days, the word "Rain check" has no explanation, the calendar shows five weeks only | Streak v2 and a month calendar (§3.3, §3.4, WP9) |
| R22 | Reminders | One fixed text; seven notifications on seven days in a row; a native time input 52×44 px; the offer is a row of small chips | Reminders v2 (§4, WP11) |
| R23 | Settings | Theme and text size are native `<select>`s (tiny system pickers). "Small" text (×0.92) makes 11 px text 10 px | Segmented controls; three sizes, no Small (§2.6.7, WP2) |
| R24 | All games | No hints anywhere and no "show me again" in the memory games | Hints and "Show again" (§5.5, WP8) |
| R25 | Me | Long and dense: Focus Score with no explanation, six 14 px skill bars, a 12 px records grid, a ten-row score table (`s-03-me-full`) | Me becomes one head card and five big rows (§2.6.3, WP3) |
| R26 | Home at 320 px | The What's-new card sits above the stage card and pushes the games off the first screen; its last line talks about Mahjong (`xs-home`) | What's-new is a sheet shown once, not a card (WP3) |
| R27 | Stage unlocks | The v4 unlock table and the four new games were never built: the code still has ten games with the 3.3 stages (1, 2, 3, 5, 7, 9, 12) | §6 (WP12–WP17) |

### P2: polish

| # | Screen | What is wrong | Fix |
|---|---|---|---|
| R28 | Settings → backup | The download is still named `tilebloom-backup.txt` | `thinkbloom-backup.txt` (WP1) |
| R29 | Extra-large text | Game names wrap to two lines inside half-width cards ("Spin / Hunt"), intro wells are cramped (`s-14-xl-home`, `s-14-xl-intro`) | One-column lists; rule "wrap, never shrink or cut" (§2.2) |
| R30 | Me → trophies strip | Four medals with no names | Name under each medal (WP3) |
| R31 | All | Pinch zoom is off (`user-scalable=no`). Acceptable for a game only if the in-app text size goes far enough | Keep; Extra large is now ×1.3 and tablets add ×1.2–1.35 |
| R32 | Play | A screen reader hears nothing when a round changes or time is short | One polite live region for round changes and results (§2.10) |
| R33 | Stage complete | "Finish a stage tomorrow for day 2" ties the streak to a stage; with the Today hub that is no longer the rule | New copy (§3.2) |
| R34 | Share | The session share text is only a line and a link; no picture | Image cards (§6.8, WP18) |

What is already good and stays: adaptive pace and its disclosure chip, the how-to sheet with drawn
art, practice rounds, the 30-second first win, text scaling through `--fs`, the theme system, backup
codes, tap-only play in all ten games (no drag or long-press anywhere), reduced motion.

---

## 2. UI for all ages

### 2.1 Ten rules

Every screen and every game in 5.0 follows these. Reviewers reject a change that breaks one.

1. **Read without glasses.** Body text is 18 px. Nothing is under 16 px. Text wraps; it is never
   shrunk, cut with "…", or set in capitals.
2. **Hit without aiming.** Every control is at least 48×48 px, normal controls are 56 px high, and
   two controls are at least 12 px apart.
3. **One main button.** Each screen has exactly one filled (accent) button. Everything else is
   outlined or plain.
4. **Words on buttons.** Every button shows a word. An icon may sit beside the word, never alone.
5. **Tap only.** No drag, long-press, double-tap, swipe or pinch is ever required. Where a swipe
   exists (how-to pages) there are buttons too.
6. **No hurry by default.** No clock unless the player chose Timed. No dialog, toast or screen
   disappears before it can be read: toasts stay 5 s, nothing auto-advances except a game's own
   "watch" phase.
7. **Mistakes are cheap.** Typing can be corrected before it counts, puzzles have Undo, a wrong tap
   never ends a level on its own, and leaving a game asks first.
8. **Never colour alone.** Every state also has a shape, a mark or a word.
9. **Plain words.** Short sentences, everyday words, numbers as digits. No jargon ("zone", "XP" and
   "Focus Score" appear only on Me).
10. **Same place every time.** Pause is top left and Help top right in every game; the main button is
    the last big thing on every card.

### 2.2 Type and the text-size setting

Scale factors (set in `tokens.css`, replacing the current `--fs` block):

```css
:root {
  --ts: 1;                                   /* text-size setting */
  --dev: 1;                                  /* device scale, §2.5 */
  --fs: calc(var(--ts) * var(--dev));        /* every font-size: calc(Npx * var(--fs)) */
  --ui: calc((1 + (var(--ts) - 1) * .5) * var(--dev));   /* controls grow half as fast as text */
}
html[data-text="m"]  { --ts: 1; }      /* Normal */
html[data-text="l"]  { --ts: 1.15; }   /* Large */
html[data-text="xl"] { --ts: 1.3; }    /* Extra large */
```

- The setting has three options: **Normal**, **Large**, **Extra large**. Stored in the existing
  `data.settings.textSize` as `'m' | 'l' | 'xl'`. `storage.load()` maps a stored `'s'` to `'m'`.
- It scales everything: all text through `--fs`; buttons, rows, icons, tab bar, key caps and HUD
  through `--ui`. Game boards already fill the width; their inner text is sized from the cell.
- The welcome sheet shows the three sizes as three buttons labelled "A", "A", "A" in 18, 21 and
  23 px with the words Normal, Large, Extra large under them; Normal is selected. Tapping one applies
  it at once. This is the only setting shown before the first game.

Type scale at Normal on a phone (multiply by `--fs`):

| Token | Size / line | Weight | Used for |
|---|---|---|---|
| `--t-display` | 48 / 52 | 800 | stars count, big numbers, "Ready" |
| `--t-title` | 30 / 36 | 800 | screen titles, results title |
| `--t-h2` | 24 / 30 | 800 | card titles, game names, HUD prompt |
| `--t-btn` | 20 / 24 | 800 | every button label |
| `--t-body` | 18 / 26 | 600 | all running text, list rows, how-to steps |
| `--t-small` | 16 / 22 | 600 | second lines, hints, captions: the floor |

- `.t-micro` / `.micro` (11 px capitals) is deleted. Section labels use `--t-small` at weight 800 in
  `--ink`, sentence case.
- `.t-small` / `.small` becomes 16 px; `.t-label` 18 px; `.t-body` 18 px; `body { font-size: calc(18px * var(--fs)); }`.
- Text inside game art (token digits, tile letters, sudoku digits) is at least 20 px at 360 px width
  and at least 40% of its cell.
- Layout rule for every row: text may wrap to as many lines as it needs and the row grows. No
  `text-overflow: ellipsis`, no `white-space: nowrap` on anything but single numbers. At Extra large,
  side-by-side buttons stack when their labels would wrap.
- Check at the extremes: 320×568 at Extra large (body 23.4 px) and 800×1280 at Extra large
  (body 28 px): no clipped text, no overlap, the main button reachable (it may need a scroll only at
  320×568 Extra large).

### 2.3 Colour

#### 2.3.1 Surfaces and text (all eight themes)

Changes in `tokens.css` and `theme-colors.json` (the contrast test reads the JSON):

| Token | 4.0 | 5.0 | Why |
|---|---|---|---|
| body overlay (the film over the theme gradient) | `rgba(0,0,0,.16)` | `rgba(0,0,0,.36)` | white on the page ≥ 5.4:1 in every theme (was 3.4) |
| `--glass-1` (cards) | `rgba(6,14,11,.30)` | `rgba(6,14,11,.50)` | white on a card ≥ 11.3:1 (was 5.9) |
| `--glass-2` (wells) | `rgba(6,14,11,.44)` | `rgba(6,14,11,.62)` | |
| `--glass-3` (plain buttons) | `rgba(255,255,255,.12)` | `rgba(255,255,255,.16)` | |
| `--muted` | `rgba(255,255,255,.78)` | `rgba(255,255,255,.86)` | on a card ≥ 8.8:1 |
| `--faint` | `rgba(255,255,255,.56)` | removed; use `--muted` | was 3.0:1 |
| `--stroke` | `rgba(255,255,255,.14)` | `rgba(255,255,255,.24)` | |
| `--stroke-strong` | `rgba(255,255,255,.28)` | `rgba(255,255,255,.45)` | control borders ≥ 3.6:1 on a card |
| `--bad` | `#ff6b6b` | `#ff8f8f` | ≥ 5.1:1 on a card |
| Ink theme `--accent` / `--accent-ink` | `#d84a3a` / `#fff` (4.2:1) | `#ff8a7a` / `#2a0a06` (8.0:1) | |

Measured minimum over all themes and both gradient stops with the 5.0 values: page text 5.43:1,
card text 11.34:1, muted on a card 8.86:1, skill colours on a card 5.49:1, `--good` 6.42:1, stars
8.2:1, button label on its accent 7.9:1 (Jade) to 12.7:1.

Rules:

- Text on a card or sheet: `--ink` or `--muted`. Both pass AAA (7:1).
- Text straight on the page background: `--ink` only (5.4:1, AA). `--muted` on the page is exactly
  4.5:1 in Sakura, so it is not used there.
- Game boards sit on a stage panel with the card surface (`#p-stage` gets `background: var(--glass-1)`
  and `border-radius: var(--r-lg)`), so every game has the same known background. Cells, tiles and
  keys have a 2 px `--stroke-strong` border (3.6:1 against the panel).
- Locked or disabled things are never dimmed below these numbers: no `opacity` under .7 on text; a
  locked game row uses a lock icon and the words "Opens after stage 5", full-contrast text.

#### 2.3.2 High contrast

`html[data-contrast="high"]` (the existing switch; it still follows `prefers-contrast: more` until
the player chooses):

```css
html[data-contrast="high"] {
  --glass-1: rgba(0, 0, 0, .80); --glass-2: rgba(0, 0, 0, .90); --glass-3: rgba(255, 255, 255, .22);
  --muted: #fff; --stroke: rgba(255, 255, 255, .6); --stroke-strong: rgba(255, 255, 255, .85);
  --star-off: rgba(255, 255, 255, .5);
}
html[data-contrast="high"] body {
  --sheet: #000; --tabbar-bg: #000;
  background: linear-gradient(rgba(0, 0, 0, .72), rgba(0, 0, 0, .72)), radial-gradient(120% 80% at 50% 0%, var(--bg2), var(--bg1));
}
```

Plus: every card, button and cell gets a 2 px solid `--stroke-strong` border; the focus and selection
ring is 4 px white; glows and gradients inside games are replaced by flat fills; the pattern cues of
§2.3.3 are forced on. Measured minimum: page text 13.6:1, card text 18.6:1, borders 10.2:1.

#### 2.3.3 Never colour alone

New setting **Patterns on colours** (`data.v3.prefs.patterns`, default off; forced on in high
contrast; `html[data-patterns="on"]`). The table says what is always there and what the setting adds.

| Where | Always (5.0) | With "Patterns on colours" |
|---|---|---|
| Right / wrong feedback, every game | a tick or a cross drawn on the tapped thing for 600 ms, plus the existing sound and buzz | same |
| Ink Clash | new palette: Blue `#4db2ff`, Orange `#ffa000`, Pink `#ff7fc0`, White `#ffffff`, Green `#5fe3ab` on the `#141a26` card (7.5:1 or better); answer buttons keep the colour name as text | each ink colour has a fixed fill pattern in the big word and on its button: Blue solid, Orange horizontal stripes, Pink dots, White outline only, Green diagonal hatch. The task stays "ignore the word, name the ink" |
| Spin Hunt | token colours are decoration only (already true); hollow dashed = decoy (already a shape) | tokens are all one colour |
| Glow Grid | lit tile = filled accent with a 4 px white inner ring; "ring" tiles are hollow (already a shape) | lit tiles also show a dot in the centre |
| Letter Lock | locked = filled with a notch, close = dashed ring with arrows, out = small struck-through disc (already shapes) | same |
| Odd Bloom | the odd bloom differs in petal count or centre dot, never in colour (already true); tint noise stays under 8% lightness | tint noise off |
| Skills, game icons | each skill has its own icon beside its colour | same |
| Hearts, stars, streak | a number beside the icons: "3", "2 of 3 stars", "23 days" | same |
| Calendar | goal day = tick, full set = flower, rain check = drop, today = ring (§3.4) | same |
| Mini Sudoku, One Path, Number Forge, Missing Piece, Number Chain | digits, numbers, stripes and shapes only (§6) | same |

Unit test: `tests/a11y-colour.test.js` simulates protanopia, deuteranopia and tritanopia (Machado
2009 matrices, severity 1.0, in linear RGB) on the five Ink Clash colours and asserts the smallest
pairwise CIE76 ΔE: ≥ 50 with normal vision and ≥ 15 under each simulation (measured for this
palette: 55 normal; 22 protan, blue/pink; 20 deutan, pink/green; 15 tritan, orange/pink). Those weak
pairs are why the patterns exist; the test also asserts the pattern map has five distinct entries.

### 2.4 Controls

Sizes at Normal on a phone; each is `calc(Npx * var(--ui))`.

| Control | Size | Notes |
|---|---|---|
| Primary button `.btn.primary` | 64 high, full card width, radius 20, label `--t-btn` | one per screen (rule 3). Pressed: moves down 2 px |
| Secondary button `.btn` | 56 high, 2 px `--stroke-strong` border, transparent fill | at most two side by side; each ≥ 136 wide |
| Plain button `.btn.ghost` | 56 high, no border, underlined label | "Home", "Not now", "Skip" |
| Bar button (replaces `.icon-btn`) | 56 high, ≥ 56 wide, icon 24 + word, padding 0 14 | Back, Pause, Help, Settings, Close. The word is always visible |
| List row `.row` | ≥ 72 high, padding 12 16, icon 40, title `--t-body` 700, second line `--t-small`, chevron 24 | whole row is the target |
| Switch | track 64×36 inside a 72-high row; the row is the target | shows "On" / "Off" as text beside the track |
| Segmented control | each segment ≥ 56 high and ≥ 96 wide; selected = accent fill plus a tick | replaces every `<select>` |
| Answer button (games) | ≥ 64 high, ≥ 136 wide, digits 28 px | 12 px gaps |
| Tab | 72 high, icon 28 above a 16 px label | three tabs |
| Toast | `--t-body`, top of the screen under the header, 5 s, one at a time, never over a button | results and stage screens show no toasts at all |

- `--tap: calc(56px * var(--ui))`; `--tap-min: 48px`; `--gap-tap: 12px`.
- Focus ring for keyboard and switch access: `outline: 3px solid #fff; outline-offset: 3px` on every
  focusable element (`:focus-visible`).
- Pressed state on every control: a visible change within 100 ms (scale .97 or the 2 px drop).
- Destructive buttons ("Reset all progress", "Quit level") are secondary style with the `--bad` border
  and always ask once: "Quit this level? Your progress in it is lost." **Keep playing** (primary) /
  Quit (plain).

### 2.5 Layout: small phones to tablets

Breakpoints are set once in `tokens.css` and used by every screen:

| Class | Condition | `--dev` | `--gutter` | Page width | Columns |
|---|---|---|---|---|---|
| Small phone | width < 360 | 1 | 12 px | 100% | 1 |
| Phone | 360–599 | 1 | 16 px | 100% | 1 |
| Tablet | width ≥ 600 and height ≥ 600 | 1.2 | 24 px | max 720 px, centred | 2 for lists of games and Today's five |
| Large tablet | width ≥ 840 and height ≥ 700 | 1.35 | 32 px | max 960 px, centred | 2 |
| Landscape phone | landscape and height < 600 | 1 | 16 px | 100% | content left, main button column right |

- `--dev` is set by the media queries above on `:root`. Because `--fs` and `--ui` multiply by it, a
  tablet gets 21.6 px body text and 67 px controls with no other rule.
- The game stage (`#p-stage`) is a centred square-ish panel: width `min(100%, 640px × --dev)`, height
  = the space left under the HUD. Games must fill it (Letter Lock, R18): the board scales up until it
  meets the width or the height.
- Small phones: one column everywhere, gutters 12 px, gaps between targets stay 12 px. The main
  button of every screen is visible without scrolling at 320×568 at Normal.
- Safe areas: unchanged (`--safe-top`, `--safe-bottom`, `--safe-l`, `--safe-r`).
- The rail navigation of 4.0 on wide screens is removed: the tab bar stays at the bottom on every
  device, 72 px high, max width 720 px, centred.

### 2.6 Screens

Three tabs: **Today** (`#home`, tab `#tab-home`), **Games** (`#games`, new, tab `#tab-games`), **Me**
(`#stats`, tab `#btn-stats`). `TABBED = new Set(['home', 'games', 'stats'])`. Existing ids are kept
wherever the element survives so tests keep their selectors.

#### 2.6.1 Today (`#home`)

```
┌──────────────────────────────────────┐
│ Today                 [🔥 23 days]   │  title 30 px; streak button 56 high → calendar (§3.4)
│ Monday 14 December                   │  16 px
│                                      │
│ (◔) 1 of 3 games today               │  #goal-row: ring 40 px + 18 px text (§3.2)
│ ┌──────────────────────────────────┐ │
│ │  ▶  Play today's word            │ │  #btn-today: the one primary button, 64 high
│ └──────────────────────────────────┘ │
│                                      │
│ Today's five                  4 left │  24 px heading
│ ┌──────────────────────────────────┐ │
│ │ (A) Daily Word          Play  ›  │ │  #daily-list: five rows, 72 high, 8 apart
│ │ (▦) Daily Grid          Play  ›  │ │
│ │ (∿) Daily Path        2 of 3 ★ ✓ │ │
│ │ (⚒) Daily Forge         Play  ›  │ │
│ │ (◷) Daily Mix · Spin Hunt Play › │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ Stage 13 · 1 of 3 done  Continue›│ │  #stage-row: secondary row, 72 high → the stage
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
      Today         Games          Me
```

The primary button `#btn-today`, first matching rule wins:

| State | Label | Action |
|---|---|---|
| New player, warm-up not done | **Play** | warm-up, then stage 1 (v4 §4.5) |
| Stage 1 not finished | **Play stage 1** / **Continue stage 1** | stage 1 |
| A daily puzzle is unfinished | **Play today's word** (or grid, path, forge, mix: the first unfinished row) | that puzzle |
| All five done, goal not met | **Play a game** | the next stage game |
| All five done, goal met | **Keep playing** | the next stage game |

- Under the button, one line (`#wk-line`, id kept), §3.2.
- "Today's five" is hidden until stage 1 is finished (a new player sees only the goal row, the Play
  button and one line: "3 quick games to start").
- A finished row shows its result ("2 of 3 stars" and a tick, or "Missed") and opens the result sheet
  again (read-only, with Share).
- When all five are done the heading reads "Today's five · all done" and a secondary button
  **Share today** appears under the list.
- No What's-new card. After an update, a sheet (the existing `#modal`) lists the new things once, with
  one button **OK**.
- Tablet: goal row and Play button left, Today's five right; the stage row spans both.

#### 2.6.2 Games (`#games`)

```
┌──────────────────────────────────────┐
│ Games                                │
│ ┌──────────────────────────────────┐ │
│ │ Stage 13                         │ │  #workout-card (id kept)
│ │ ① Letter Lock ✓ ② Ink Clash ③ Next Up │  three 18 px lines or chips with names
│ │ ▓▓▓▓▓▓▓░░░░░░░░░░░  1 of 3       │ │  #wk-bar 10 px high, #wk-count
│ │ [ ▶ Continue: Ink Clash        ] │ │  #btn-workout, primary, 64 high
│ │ Finish this stage to open One Path│ │  #wk-reward
│ └──────────────────────────────────┘ │
│ All games                            │
│ ┌──────────────────────────────────┐ │
│ │ (◷) Spin Hunt                  › │ │  #game-grid: one column, rows 80 high
│ │     Level 34 of 200              │ │
│ ├──────────────────────────────────┤ │
│ │ (🔒) One Path                    │ │
│ │     Opens after stage 5          │ │
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

- Game rows: `.gcard[data-game]` (class kept), icon 48 px in the skill colour, name 24 px, second line
  18 px: "Level 34 of 200" (after 200: "Endless · level 212"). No progress bar. Owned games first, in
  roster order (§6.6).
- A row tap starts that game's next level. The level map is reached from the pause sheet and from the
  results Details ("All levels"), not from a hidden gesture.
- A locked row is not a dead end: tapping it shows a toast "Finish stage 5 to open One Path" and
  scrolls the stage card into view.
- Tablet: stage card full width, game rows in two columns.

#### 2.6.3 Me (`#stats`)

One head card and five rows, nothing else on the first level:

| Block | Content |
|---|---|
| Head card | "Rank 13 · Bud", a 12 px bar "60 of 580 points to rank 14", next reward line ("Ink & Paper theme at rank 15") |
| Row: **Calendar** | second line "23 days in a row · best 23" → calendar sheet (§3.4) |
| Row: **Trophies** | second line "12 of 40" and a dot when one is new → `#trophies` (each medal with its name under it) |
| Row: **My skills** | second line "Focus Score 545" → sub-screen `#skills`: the six bars at 18 px, the score, the caption "Reflects your play in Thinkbloom only." |
| Row: **Records** | → sub-screen `#records-screen`: best streak, days fully solved, best scores per game |
| Row: **Settings** | → `#settings` |

The gear on the Today header is removed (Settings is a row on Me; rule 10). Empty state for a new
player: head card "Rank 1 · Seedling" and the line "Play your first game to start growing."

#### 2.6.4 Play HUD (`#play`)

```
[ ‖ Pause ]                       [ ? Help ]      row 1: two bar buttons, 56 high
          Tap the odd one out                     row 2: #p-prompt, 24 px, centred, may wrap to 2 lines
♥ ♥ ♥ 3     ▓▓▓▓▓▓▓▓▓░░░ 12 s     4 of 12         row 3: hearts + number, clock bar + seconds, progress
```

- `#p-score` and `#p-combo` leave the HUD (the score is on the results card). `#p-title` is removed
  from the HUD; the game's name is on the Ready overlay and the pause sheet.
- Row 3: hearts are 24 px with the number beside them; the clock bar is 12 px high with the seconds as
  16 px text to its right (never inside the bar). In Relaxed the bar and seconds are hidden and the
  row shows hearts left, progress right. Progress reads "4 of 12", `--ink`, 16 px.
- Ready overlay: game name 24 px, "Level 34", the word **Ready** 48 px, and in Relaxed the line
  "No clock. Take your time." It stays 1.5 s (was 1 s) or until tapped.
- Pause sheet (buttons in this order, 12 px apart): **Resume** (primary), How to play, All levels,
  Play style: Relaxed / Timed (a two-segment control; a change restarts the level after a confirm),
  Start again, Quit (asks first).
- The app pauses by itself when it goes to the background (exists) and whenever a sheet opens.

#### 2.6.5 Intro (`#intro`)

Shown only when there is something to say (v4 `needsIntro`, unchanged). One card: icon 72 px, game
name 30 px, "Level 34 of 200" 24 px, at most two lines (a "New:" line, the pace chip as plain text),
**Start** (primary). Top bar: Back, Help. Removed: skill tag, zone line and dots, the Best and goal
wells (the star goal is the last how-to step and the first line of results Details).

#### 2.6.6 Results (`#results`) and stage complete (`#wdone`)

Pass:

```
          Level 34 done!              #r-title, 30 px ("Boss beaten!" on a boss)
            ★  ★  ☆                   #r-stars, 56 px, 16 px apart
          2 of 3 stars                16 px
   One slip. A clean run gets 3.      #r-line, 18 px: exactly one sentence
 ┌──────────────────────────────┐
 │ New game: One Path           │     #r-banner: only for an unlock, a trophy or a rank-up; one at a time
 └──────────────────────────────┘
 [        Next: Glow Grid        ]    #r-next, primary
 [ Play again ]      [  Share  ]      secondary pair (stack at Extra large)
             Home                     plain
          Details ⌄                   #r-more: closed by default
```

Fail:

```
           Not this time              "So close!" when progress ≥ 75%; "Time ran out" in Timed
   ▓▓▓▓▓▓▓▓▓▓▓▓░░░░  4 of 5 rounds    #r-progress as a bar with words, not a percentage ring
   One more round to go. Try once more?   #r-line
 [          Try again            ]    primary
 [ How to play ]   [ Skip this one ]  "Skip this one" only inside a stage (the game still counts as done)
             Home
```

- Details (a disclosure; opens in place): score, the game's stat pairs, "+16 points", the rank bar,
  the next-unlock line, Focus Score change, **All levels**, **Challenge a friend** (§6.9).
- `#r-line` texts are fixed per case: 3 stars "No slips. Lovely." / 2 stars "One slip. A clean run
  gets 3." / 1 star "You made it. Fewer slips earn more stars." / hint used "Solved with a hint: 2
  stars at most." / pace eased next time "The next try will be a little gentler." (shown on the fail
  that lowers `shift`).
- Banners replace the badge toast, the unlock tile and the level-up chip. Order when several happen:
  new game, trophy, rank. The others are listed in Details.
- Stage complete (`#wdone`): "Stage 13 done!", the three games as rows with their stars, one banner if
  a game opened, **Play stage 14** (primary), Home (plain), Share (secondary). The flame, week strip,
  XP line and reminder offer move to the goal sheet (§3.2), which appears once a day on its own.

#### 2.6.7 Settings (`#settings`)

Groups and rows, each row 72 px high:

| Group | Rows |
|---|---|
| Play | **Play style**: Relaxed / Timed (segments; second line "Relaxed has no clock") · Sound (switch) · Vibration (switch) · Adapt difficulty to me (switch; second line "Slower when you are stuck, harder when you fly") |
| Easy to see | **Text size**: Normal / Large / Extra large (segments drawn in their own size) · High contrast (switch) · Patterns on colours (switch; second line "Adds stripes and dots so colours are never the only clue") · Reduce motion (switch) · **Word keyboard**: A to Z / QWERTY (segments, §2.7.3) |
| Theme | eight swatches, 56 px, each with its name under it; a locked one shows a lock and "Rank 15" |
| Reminders | §4.3 |
| Your progress | Back up · Restore · Reset all progress (asks twice, as today) |
| About | Share Thinkbloom · Rate Thinkbloom (opens the store page, as today) · What's new · Replay the welcome · Privacy · Word list credits · Version 5.0.0 |

The `<select data-set="theme">` and `<select data-set="textSize">` elements stay in the DOM,
visually hidden, kept in sync (tests and `applySettings()` read them); the segments drive them.

#### 2.6.8 How-to sheet (`#howto`)

- Title 24 px, art full width, step text 18 px, at most 3 steps (unchanged contract).
- Buttons: **Next** / **Got it** (primary, 64 high) and **Back** (secondary) side by side; the page
  dots stay as decoration. Swipe still works; it is never needed.
- The feature lines move to a last page titled "Twists so far" (only when there are any), one line
  per twist at 18 px, scrollable.
- A second button **Try a practice round** (secondary) on the last step, always (4.0 showed "Show me"
  only after two fails).

### 2.7 Forgiving input

General rules, implemented once in the shell and `trials.js`:

- **Press, not click.** Game targets act on `pointerdown` and ignore movement, so a shaky press still
  counts. Buttons outside games act on `click`.
- **Guard time.** For 350 ms after a new question appears, taps on the answer area are ignored, so a
  late second tap never answers the next question (`runTrials` option `guardMs: 350`, default on). In
  Timed, a question's clock starts when the guard ends.
- **No accidental exits.** The Android back button and Quit ask first during a level. Back on a
  results screen goes Home without asking.
- **Hit areas.** A target's hit area extends to half the gap to its neighbour. No dead zones inside a
  board.

#### 2.7.1 Spin Hunt hit test

A tap selects the token whose centre is nearest to the touch point, if that distance is ≤ 30 px ×
`--ui` (or the token's own radius, whichever is larger). Tokens are drawn at least 44 px across at
360 px width. A tap that is nearer than 30 px to two tokens picks the nearer one; a tap on empty
board does nothing and costs nothing.

#### 2.7.2 Undo and correction

| Game | Correction |
|---|---|
| Letter Lock | Delete key; tapping a filled dial in the active row clears from there; nothing counts before Enter |
| Letter Drift | tap a placed letter to take it back; **Clear** button; the word is checked only when all places are filled |
| Math Rush, Number Chain (typed answers) | Delete key; checked on Enter |
| One Path | **Undo** (one square), tap a square on the line to cut back to it, **Start again** |
| Number Forge | **Undo** (one merge, unlimited), **Start again** |
| Mini Sudoku | a wrong number is not placed (it costs a life); notes can be erased |
| Glow Grid, Stepping Stones | no undo (a tap is an answer), but **Show again** once per level (§5.5) |
| Choice games (Ink Clash, Odd Bloom, Twin Turn, Next Up, Missing Piece) | a tap is an answer; the guard time prevents double answers |

#### 2.7.3 Letter Lock keyboards

Two layouts, chosen in Settings ("Word keyboard") and by a small **ABC / QWERTY** button on the
keyboard itself. Stored in `data.v3.prefs.keys` as `'az' | 'qwerty'`. Default: `'az'` on phones,
`'qwerty'` on tablets (width ≥ 600).

| Layout | Keys | Size at 360 px | Size at 320 px |
|---|---|---|---|
| **A to Z** (big keys) | 5 rows of 6: A–F, G–L, M–R, S–X, then Y, Z, Delete (2 wide), Enter (2 wide) | 54×52, gaps 4 | 47×48, gaps 4 (hit area 51×52) |
| QWERTY | 10 / 9 / 7 plus Enter and Delete | 31×56, gaps 4; hit areas touch | 27×52 |

- QWERTY keys are under 48 px wide: it is the player's own choice, and the pressed key shows a 56 px
  preview bubble above the finger (4.0 behaviour).
- The board fills what is left of the stage: dial size = min((stage width − gaps) / length,
  (free height − gaps) / rows), capped at 72 px. When six rows cannot be at least 36 px high (A to Z
  layout at 320×568), only the last three guesses and the active row are shown, with a line
  "2 earlier guesses" that opens them in a sheet.
- Key caps: letter 24 px (A to Z) or 20 px (QWERTY); Enter reads "Enter", Delete reads "Delete" on
  the A to Z layout.

### 2.8 Relaxed and Timed

Setting **Play style**, stored in `data.v3.prefs.clock` as `'off'` (Relaxed) or `'on'` (Timed);
`html[data-clock]` mirrors it.

- New players start in **Relaxed**. A save that already has plays keeps **Timed**, and the first time
  5.0 opens it gets a sheet: "New: Relaxed mode. Play with no clock?" **Try Relaxed** (primary) /
  Keep the clock (secondary). `prefs.clockAsked = true` afterwards.
- It can be changed in Settings and in the pause sheet. Daily puzzles are always Relaxed, for
  everyone, so results can be compared.
- Relaxed is not an easy mode: the content of a level is the same (same puzzle, same counts, same
  lives), pace adapts the same way, and the memory games still show their patterns at the level's
  speed. Only clocks are removed.

The shell builds every level with `spec.untimed = (prefs.clock === 'off') || mode === 'daily'`.
All ten games already honour `spec.untimed` (it is how practice rounds work); the table says what
ends a level in each mode.

| Game | Timed | Relaxed |
|---|---|---|
| Spin Hunt | level clock; a wrong tap costs 2 s | no clock; 5 hearts, a wrong tap costs one; out of hearts = fail |
| Glow Grid, Stepping Stones, Number Chain | 3 hearts; recall clock per round | 3 hearts; no recall clock |
| Letter Lock | guesses; a level clock from level 25 | guesses only, at every level |
| Math Rush, Ink Clash, Letter Drift, Odd Bloom, Twin Turn, Next Up, Missing Piece | 3 hearts; a clock per question | 3 hearts; no clock |
| Mini Sudoku | 3 hearts; level clock | 3 hearts; no clock |
| One Path, Number Forge | level clock | no clock and no hearts: the level ends when solved, or with **Give up** in the pause sheet (a fail) |

Stars in Relaxed come from slips only (one rule for every game, shown as the last how-to step
"3 stars: no slips"):

| Result | Stars | `q` |
|---|---|---|
| passed, no slips, no hint | 3 | 0.85 |
| passed, 1 slip, or a hint used | 2 | 0.65 |
| passed, 2 or more slips | 1 | 0.40 |

A slip is a lost heart. Special cases: Letter Lock keeps its guess rule (v4 §6.1, without the clock
term); Spin Hunt: 0 wrong taps = 3 stars, 1–2 = 2, 3–4 = 1; One Path: 3 stars with no hint and at
most one "Start again"; Number Forge: 3 stars with no hint and at most 2 undos. Timed keeps the 4.0
formulas (`q` up to 1.0), so the fastest pace steps (`q ≥ 0.95`) and the top of the Focus Score are
reached only on the clock. XP is the same in both modes.

After five 3-star passes in a row in Relaxed (any games), the results card shows one banner, once
ever: "You are flying. Want to try it on the clock?" with **Try Timed** (secondary). `prefs.timedTip = true`.

### 2.9 Words

| 4.0 | 5.0 |
|---|---|
| Level 13 (the player) · "Level up!" | **Rank 13** · "New rank!" |
| XP | **points** ("+16 points") |
| Zone 4 · Leaf · 4 of 10 | not shown outside the level map |
| Out of lives / Time's up | **Not this time** / **Time ran out** |
| You got 40% of the way through | **4 of 10 rounds done** (the game's own unit) |
| Lives | **hearts** |
| Daily goal reached | **Today's goal done** |
| Second wind, pace, effective level | never shown |

Reading level: every sentence in the UI is at most 12 words and uses words a nine-year-old knows.
`tests/copy.test.js` gains a check that no UI string in `www/js` and `index.html` has a sentence over
14 words, and a list of banned words: zone (outside `journey.js` map labels), XP, percent signs in
results strings, "fail", "failed", "lose", "lost your".

### 2.10 Screen readers and motion

- One polite live region `#sr-live`: the shell announces "Round 3 of 5", "Correct", "Not quite",
  "2 hearts left", the results title and stars. In Timed it announces "10 seconds left" once.
- Every game target has a label (4.0 has them for Letter Lock; add the same to the other games:
  "tile, row 2, column 3", "option 2: 84", "token 7").
- Reduce motion (exists): no spin-up effects, confetti, shake or slide; Spin Hunt keeps turning
  because it is the game, at the level's speed.
- Sound is never the only signal; every sound has a visible mark and a buzz.

---

## 3. Daily play: the Today hub

### 3.1 Today's five

Five puzzles a day, **the same for every player on the same date**, built on the device from the date
(no server). They are open to every player once stage 1 is finished, including games the player has
not unlocked yet (the first play opens that game's how-to as usual). A daily puzzle is always
Relaxed (no clock), is built with no pace shift, and never changes the player's level in that game.

| Slot | Name on the row | Game | Until that game ships (fallback) |
|---|---|---|---|
| `word` | Daily Word | Letter Lock, daily rules of v4 §6.1: 5 letters, 6 guesses, no hint | exists today |
| `grid` | Daily Grid | Mini Sudoku (§6.1) | Twin Turn |
| `path` | Daily Path | One Path (§6.2) | Next Up |
| `forge` | Daily Forge | Number Forge (§6.5) | Math Rush |
| `mix` | Daily Mix · <game name> | by weekday: Mon Spin Hunt, Tue Glow Grid, Wed Stepping Stones, Thu Odd Bloom, Fri Ink Clash, Sat Letter Drift, Sun Missing Piece | Sunday: Spin Hunt |

The fallback column exists so the hub can ship before the new games (WP10 comes before WP12–16). A
slot switches to its real game in the release that contains it; 5.0.0 ships with the real five.

Building a daily puzzle. Every game module gains an optional third argument and one function:

```js
build(level, shift = 0, seed = null)   // content RNG = mulberry32(hashString(seed ?? id + '-' + level))
buildDaily(dayKey)                     // = { ...build(DAILY_LEVEL[weekday(dayKey)], 0, 'daily-' + dayKey + '-' + id), daily: true, untimed: true }
```

`DAILY_LEVEL` (in `www/js/daily.js`, new, pure): Monday 4, Tuesday 8, Wednesday 12, Thursday 18,
Friday 26, Saturday 36, Sunday 48. The week climbs like a crossword week: Monday is friendly, Sunday
is a fight. Letter Lock keeps `vine.buildDaily` as it is.

`www/js/daily.js` exports (all pure, all take `data` and a day key):

```js
export const SLOTS = ['word', 'grid', 'path', 'forge', 'mix'];
export function slotGame(slot, dayKey, have)   // → game id, using the fallback when `have(id)` is false
export function setFor(dayKey, have)           // → [{ slot, game, title }] × 5
export function view(data, dayKey)             // → rows for Today: { slot, game, title, state: 'new' | 'play' | 'done', won, stars, tries }
export function finish(data, dayKey, slot, result)   // records a finished attempt, returns { points, allDone, firstFull }
export function shareText(data, dayKey)        // §3.5
```

Rules:

- **Attempts.** One attempt, plus one **second try** after a miss (not for Daily Word, whose answer is
  shown after a miss). A second-try win earns at most 2 stars and is marked "2nd try" on the row and
  in the share text.
- **Result.** 0–3 stars per puzzle by the Relaxed rule (§2.8). Daily Word: 3 stars in 1–3 guesses, 2
  in 4–5, 1 in 6.
- **Points.** 20 + 10 per star for a solved puzzle, 5 for a miss, + 50 once when all five are solved.
  Daily Word keeps its 30 / 5.
- **Leaving mid-puzzle.** Daily Word resumes (guesses are saved, as today). The others restart; a
  restart is free until the first heart is lost, after that leaving counts as the attempt.
- Each finished daily puzzle counts as one game towards the day's goal (§3.2).

State (under `data.v3`; `v3.word` stays as it is and is the store for the `word` slot):

```js
daily: {
  day: null,          // day key the `slots` object belongs to; reset when the date changes
  slots: {},          // slot → { tries: 0 | 1 | 2, done: bool, won: bool, stars: 0..3 }
  log: {},            // day key → 5 characters, one per slot: '-' not played, '0' missed, '1'..'3' stars; pruned after 400 days
  full: 0,            // number of days with all five solved (trophies, records)
},
```

Trophies, new group **Daily**: `day-1` "First Bloom" (solve all five in one day), `day-7` and `day-30`
(7 and 30 such days, any days), `week-7` "Full Week" (the goal met seven days in a row). The existing
`dw-*` word trophies stay.

### 3.2 The day's goal and the streak

One rule the player can say in a breath: **"Play 3 games a day."**

- A game is any finished round: a stage game, a game from the Games list, a daily puzzle; win or
  miss. Practice rounds and the warm-up do not count.
- `data.v3.goal = { day, n }`. `progress.tickGoal(data, D)` is called once per finished session,
  resets `n` when `day !== D`, adds 1, and when `n` reaches `GOAL = 3` calls `completeWorkoutDay`
  (the existing streak function). It returns `{ n, reached, streak }`. Stage completion no longer
  calls `completeWorkoutDay` itself. A stage is three games, so finishing a stage still makes the
  day, exactly as in 4.0.
- Today shows the goal as a ring and words: "0 of 3 games today", "2 of 3 games today", then a tick
  and "Today's goal done".

`#wk-line` under the Play button (facts only, no pressure):

| Condition | Text |
|---|---|
| Goal done today | Today's goal done. 23 days in a row. |
| Not done, streak alive | 2 more games today make day 24. |
| Not done, a rain check would cover today | 2 more games today make day 24. A rain check has you covered if not. |
| Not done, streak ended | Welcome back. 3 games today start a new run. |
| No streak yet | Play 3 games today to start a streak. |

The **goal sheet** opens once a day, over the results screen, the moment the third game ends: the
flame with the day count, "Today's goal done", one line ("Day 24. See you tomorrow?"), a banner when
a rain check was earned ("You earned a rain check"), the reminder offer when due (§4.2), and one
button **Continue** (primary). It replaces the flame, week strip and "tomorrow" lines of the 4.0
stage-complete screen. The weekly strip and its XP are removed (one goal, not two).

### 3.3 Rain checks (the streak freeze)

A rain check covers a missed day so the streak goes on. In the app it is always called a rain
check, drawn as a drop.

| | 4.0 | 5.0 |
|---|---|---|
| First one | at day 7 | **at day 2** (a gift, once: `v3.rcGift`) |
| Then | every 7th day | **every 5th day** of a streak |
| Most you can hold | 2 | **3** |
| Used | by itself when you come back | same; up to 3 missed days in a row |
| Shown | "Rain checks 1" on Me | in the calendar sheet with one sentence of explanation, and in the `#wk-line` text above |

`completeWorkoutDay` changes: `if (s.count % 5 === 0) s.freezes = Math.min(3, s.freezes + 1)`; the
day-2 gift; `s.days` is pruned after 400 days (was 120) so the calendar can show a year. A broken
streak is stated once ("Welcome back…"), the best streak is kept and shown, and nothing is taken
away. Milestones stay 3, 7, 14, 30, 60, 100 and each shows a banner on the goal sheet.

### 3.4 Month calendar

A sheet (`#calendar`, `role="dialog"`), opened from the streak button on Today and the Calendar row
on Me.

```
[ ‹ November ]     December 2026      [ January › ]     two bar buttons with the month names
 Mon  Tue  Wed  Thu  Fri  Sat  Sun                      16 px
  ·    1✓   2✓   3✿   4✓   5💧   6✓                     cells (width − gutters) / 7, about 44 px at 360
  7✓   8✓   9✿  10✓  11✓  12✓  13✓
 (14)  15   16   …
 23 days in a row · best 23
 💧 Rain checks: 2 of 3. One covers a day you miss. You earn one every 5 days.
 [ Close ]
```

- Marks (shape first, colour second): **tick in a filled circle** = goal done; **flower** = goal done
  and all five daily puzzles solved; **drop** = covered by a rain check; **ring** = today; plain
  number = no play. The day number is always visible, 16 px.
- A legend line under the grid names the four marks in words.
- Cells are not buttons. The next-month button is disabled in the current month; the previous-month
  button stops at the month of `v3.firstDay` (at most 12 months back).
- Data: `streak.days` (1 = goal, 2 = rain check) and `v3.daily.log` (a day is a flower day when its
  five characters are all `1`–`3`).
- Screen reader: each cell has a label, "Wednesday 3 December: goal done, all five solved".

### 3.5 Sharing the day

Button **Share today** on Today (after at least one daily puzzle is finished) and on the daily
result sheet. Text only, no letters and no numbers from any puzzle:

```
Thinkbloom Daily · 14 Dec
4 of 5 solved · 10 stars
Word 4/6 · Grid ★★★ · Path ★★☆ · Forge ★★★ · Mix ✕
24 days in a row
https://play.google.com/store/apps/details?id=com.thinkbloom.braingames
```

- Per slot: stars as `★`/`☆`, `✕` for a miss, `–` for not played, `↻` after the stars for a second
  try. Daily Word shows guesses used "4/6" (or `✕`).
- The streak line appears only when the streak is 2 or more.
- Daily Word's own share (the rows of `●` `◐` `○` marks, v4 §6.1) stays on the word's result sheet.
- No reward of any kind for sharing.

---

## 4. Reminders

### 4.1 What exists

`www/js/remind.js` with `@capacitor/local-notifications` 9: off by default; the OS prompt appears
only after the player taps "Remind me"; one text ("Your next stage is ready"); `plan()` schedules
seven inexact notifications on seven days in a row at the chosen time, skipping today when the goal
is done; everything is cancelled and re-planned whenever the app opens or the goal is met. The offer
sits on the stage-complete screen, at most twice. Settings has a switch and a native time input.
Android has `POST_NOTIFICATIONS` and no exact-alarm permission. Keep all of that structure.

### 4.2 When we ask

Never at first launch, never before a win.

| Moment | What the player sees |
|---|---|
| The first time ever the day's goal is done | on the goal sheet, a card: "Want a gentle reminder tomorrow?" · time buttons (§4.3) · **Yes, remind me** (secondary; the sheet's Continue stays the primary) · Not now (plain) |
| "Not now" was chosen: once more, on the goal sheet of streak day 3 | the same card |
| After that | never offered again; Settings → Reminders is always there |

The OS permission prompt is shown only after **Yes, remind me** (or the Settings switch). If the OS
says no: one line, "Notifications are off for Thinkbloom. You can allow them in your phone's
settings." If the platform has no notifications (the web build) the card and the Settings group are
hidden, as today.

### 4.3 Picking the time

No native time input. A row of four buttons (segments, 56 px high, two per line on phones) and a
fine-tune pair:

| Button | Time |
|---|---|
| Morning | 09:00 |
| Midday | 12:30 |
| Evening | 18:30 |
| Night | 20:00 |

Under them: **[ − 30 min ]  18:30  [ + 30 min ]** (two secondary buttons, the time in 24 px,
written in the phone's own 12- or 24-hour style). Range 07:00–21:00; the buttons stop at the ends,
so a reminder can never be set for the night. Default when first offered: the current time rounded
to the nearest half hour and clamped to 08:00–20:30 (people are usually free at the hour they just
played). Stored in the existing `v3.remind.hour` / `minute`.

Settings → Reminders: a switch "Daily reminder" (second line: "One a day at most. Stops by itself
if you are away."), the time picker above, and a plain button **Send a test now** (schedules text A1
five seconds ahead; native only).

### 4.4 How many, and when they stop

- At most **one a day**, at the chosen time, and only on a day whose goal is not done yet when the
  plan is made.
- A plan holds **five** notifications, on days 0, 1, 2, 4 and 6 counted from the first eligible day
  (today if the time has not passed and the goal is not done, else tomorrow). After the fifth
  nothing more is sent until the player opens the app again. Opening the app cancels and re-plans.
- So a player who stops opening the app gets five reminders over a week, then silence. That is the
  cap for any 7 days.
- **Stops when ignored.** On app start, if the last start was 8 or more days ago and reminders are
  on, `v3.remind.lapses += 1`. At `lapses === 2` the reminder switches itself off and Settings shows
  the line "Reminders were paused while you were away." with the switch off. Seven goal days in a row
  reset `lapses` to 0.
- Tapping a notification opens the app on Today. Nothing else: no action buttons, no badge count.
- Android: one channel, id `daily`, name "Daily reminder", default importance, default sound, the
  monochrome petal icon. `isExactNotification: false` (unchanged). Ids 1001–1005; `sync()` also
  cancels 1006 and 1007 from 4.0.

### 4.5 The texts

`remind.plan(now, remind, ctx)` returns `[{ id, at, title, body }]`; `ctx = { goalDoneToday, streak,
rainChecks, dayNum }`. Pure and unit-tested. Position in the plan decides the text:

| Position | Title | Body | Used when |
|---|---|---|---|
| 1 (A1) | Today's five are ready | Five fresh puzzles, the same for everyone. No rush. | first of the plan; A1–A4 rotate by `dayNum % n` over the eligible ones |
| 1 (A2) | A new daily word is waiting | Six guesses, no clock. Take your time. | |
| 1 (A3) | Three games make a day | A few quiet minutes is all it takes. | |
| 1 (A4) | Day {streak + 1} of your streak | Play any three games today to keep it going. | only when `streak ≥ 2` |
| 2 (B1) | Your streak is safe | A rain check covered yesterday. Fancy a quick game today? | when `streak ≥ 2` and `rainChecks ≥ 1` |
| 2 (B2) | Your puzzles are waiting | Today's five are new. Start with the one you like best. | otherwise |
| 3 (C) | A quiet moment for a puzzle? | Pick up where you left off. Your progress is saved. | |
| 4 (D) | Still here when you want us | No hurry. A new daily word is ready whenever you are. | |
| 5 (E) | Last reminder for now | We will stop nudging. Come back any time; your games will be here. | |

Tone rules, enforced by `tests/remind.test.js`: no exclamation marks; none of the words "lose",
"lost", "miss", "don't", "hurry up", "last chance", "streak will"; titles ≤ 40 characters, bodies
≤ 90; nothing about health, memory or age.

---

## 5. Difficulty: very difficult but doable

### 5.1 The idea

- **Very difficult**: every game has 200 levels whose plain curve ends far above what most people
  can do first time (tables in §5.6). Level numbers only go up. Strong players are pushed further:
  three-star runs raise the pace shift by up to 20 levels, Timed mode adds the clock, every tenth
  level is a boss, and after level 200 the game is endless.
- **Doable**: no one is ever stuck. One number per player per game (the pace shift, v4 §5) makes the
  same level number easier after a miss and harder after a clean win. 5.0 adds four things: real
  simplification below level 1 (§5.2), extra hearts after repeated misses (§5.3), a sensible start
  for each new game (§5.4), and hints (§5.5).
- **Per player, not per age.** There are no child or senior modes and the app never asks for an
  age. A nine-year-old and a ninety-year-old who miss the same levels get the same help; a sharp
  ninety-year-old gets the hard game.

### 5.2 Below level 1

Today, when `level + shift` falls under 1 the content stays at level 1 and only clocks stretch. New:
`baseSpec` adds `below = clamp(1 − (level + shift), 0, 7)` (0 = normal). Each game reads `spec.below`
and simplifies itself as in the "Below 1" rows of §5.6. `clockScale` stays for Timed. `shiftBounds`
is unchanged (the position can go 7 under level 1), so the easiest thing any game can ever build is
`build(1, −7)`: the **floor spec**.

The floor specs (unit-tested value by value in `tests/floor.test.js`):

| Game | Floor: what `build(1, −7)` gives |
|---|---|
| Spin Hunt | 6 numbers, upright (no tumble), one colour, all rings turning the same way at 13°/s |
| Glow Grid | 3×3 grid, 3 tiles lit for 2.5 s, 4 rounds |
| Letter Lock | a 4-letter everyday word, first and last letters given, 6 guesses |
| Math Rush | 12 questions, + and − within 10, 3 answer buttons |
| Ink Clash | 14 cards, 3 colours, three in four cards have matching word and ink |
| Letter Drift | 5 words of 3 letters, the first letter already placed |
| Stepping Stones | 4 stones, paths of 2, each step shown for 1.4 s |
| Odd Bloom | 8 boards of 3×3, the odd bloom has 3 more petals and is 15% bigger |
| Twin Turn | 8 questions, 3 options, the wrong ones are different shapes (no mirror images) |
| Next Up | 8 questions, counting by 1, 2, 5 or 10, 3 options |
| Mini Sudoku | one 4×4 with 11 of 16 cells given |
| One Path | one 3×3 board with 5 numbered squares |
| Missing Piece | 6 matrices, one rule ("same along the row"), 3 options |
| Number Chain | 5 rounds, 2 steps of + or − 1 to 5, each shown for 3.7 s, the total after step 1 stays on screen |
| Number Forge | 2 boards of 3 number tiles, one + or − makes the target |

### 5.3 The safety ladder

What happens on misses in a row on one game (`pace.fr`). Each rung adds to the ones before; a pass
clears the hearts and the head start, and `shift` climbs back through good results (v4 §5.2,
unchanged table).

| Misses in a row | Next try |
|---|---|
| 1 | `shift − 2` (halved after a near miss), results line "The next try will be a little gentler." |
| 2 | `shift − 4`; the how-to opens by itself ("Let's look at this one again"); the first hint is free and does not cap the stars |
| 3 | `shift − 6`; **one extra heart** (4, or 6 in Relaxed Spin Hunt); Letter Lock: one extra letter given |
| 4 and more | `shift − 6` each time down to the floor; **two extra hearts**; a secondary button on the results card: **Try a practice round** |

Extra hearts are applied by the shell: `spec.lives = 3 + bonus` (`bonus` = 0, 1 or 2 from `pace.fr`),
read by `trials.js`, Glow Grid, Stepping Stones, Number Chain, Mini Sudoku and Relaxed Spin Hunt.
Inside a stage a missed game still counts as done, so a stage, and the day's goal, can always be
finished.

Properties to unit-test (seeded random result sequences, as in 4.0): after 5 misses in a row from
any level ≤ 10 the next spec equals the floor spec plus two hearts; `below` never exceeds 7; a pass
never makes the next spec harder by more than the pace table allows.

### 5.4 A sensible start for each new game

A player's first level of a game they have never played starts at
`startShift = clamp(round(mean of shift over the games with plays ≥ 3), −6, +6)` instead of 0
(`progress.startShift(data)`, pure; 0 when fewer than two such games). Someone who needs every game
slower does not have to miss twice in each new game to get there; someone flying starts each new game
a little ahead.

### 5.5 Hints and "Show again"

One shared control: a secondary bar button **Hint** (bulb + word) under the board, provided by the
shell (`api.hint({ label, onUse })` registers it; `api.hintUsed()` reports it to results).

| Game | What the hint does | Limit |
|---|---|---|
| Letter Lock | locks one not-yet-found letter in its place | 1 per level |
| Letter Drift | places the next correct letter | 1 per word, 2 per level |
| Mini Sudoku | fills the selected cell, or the easiest cell | 1 per puzzle |
| One Path | shows the next 3 squares of a stored solution from the longest matching start of the line | 1 per board |
| Number Forge | highlights two tiles and the sign of the next step of the stored solution | 1 per board |
| Missing Piece | removes two wrong options | 1 per level |
| Next Up | shows the step between each pair of numbers ("+3, +3, +3") | 1 per level |
| Twin Turn | removes one wrong option | 1 per level |
| Glow Grid, Stepping Stones, Number Chain | button reads **Show again**: replays the round's pattern, no heart lost | 1 per level |
| Math Rush, Ink Clash, Odd Bloom, Spin Hunt | no hint (speed and attention games); the ladder of §5.3 helps instead | |

A level passed with a hint earns at most 2 stars (`q ≤ 0.65` in Relaxed, `≤ 0.79` in Timed), except
the free hint of rung 2. Hints are never sold, never run out across levels and never need a video.
The daily puzzles allow the same hints with the same star cap.

### 5.6 Every game: curve, floor, help

"Level" is the effective level (`level + shift`). Numbers for the ten existing games are what
`build()` returns today at commit 7f7a69a with shift 0; their formulas do not change in 5.0. Clocks
apply in Timed only. Bosses (every 10th level) have more rounds, as today.

**Spin Hunt** (attention): tap the numbers in order on a turning board.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Numbers | 13 | 17 | 18 | 24 | 27 | 28 |
| Decoys (hollow) | 0 | 1 | 3 | 7 | 10 | 9 |
| Turn speed, °/s | 29.6 | 32.9 | 37.0 | 41.4 | 49.4 | 59.9 |
| Twists | counter ring, colours, tumble | + decoys | + sway, ring speeds | | + flip | + swap, blink |
| Clock (Timed), s | 33.9 | 41.3 | 40.9 | 49.6 | 49.3 | 42.5 |

Below 1 (`b` = `spec.below`): numbers `max(6, 13 − b)`; tumble off from b 2; one colour from b 3; all
rings one way from b 4; speed × `(1 − 0.08 b)`. Doable because: nearest-token taps (§2.7.1), no
clock in Relaxed with 5 hearts, the next number is always shown in the prompt.

**Glow Grid** (memory): remember the lit tiles.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Grid | 4×4 | 5×5 | 5×5 | 6×6 | 6×6 | 6×6 |
| Tiles lit (round 1) | 5 | 6 | 7 | 9 | 11 | 13 |
| Shown for, s | 1.05 | 1.13 | 1.19 | 1.32 | 1.42 | 1.52 |
| Decoy flashes | 0 | 1 | 2 | 2 | 3 | 3 |
| Twists | | | grid turns | + ring tiles | + mirror, split show | + turn and mirror together |
| Rounds | 5 | 7 | 5 | 7 | 7 | 7 |
| Recall clock (Timed), s | 6.0 | 6.9 | 7.8 | 9.6 | 11.4 | 13.0 |

Below 1: tiles `max(3, 5 − ceil(b / 2))`; shown for `1.05 × (1 + 0.2 b)` s; 4 rounds from b 4; 3×3
grid from b 5. Doable because: Show again once per level, 3 hearts, patterns are always connected
enough to chunk (existing generator), no recall clock in Relaxed.

**Letter Lock** (words): find the hidden word. Curve exactly as v4 §6.1 (5 letters and 6 guesses at
level 1; 6 letters from 25; 5 guesses and rarer words from 50; "keep your locks" and 7 letters from
100; 4 guesses from 150). The level clocks of that table apply in Timed only. Below 1: first letter
given from b 1; first and last from b 3; everyday words only from b 5; 4 letters at b 7. Doable
because: the solver gate of v4 guarantees every answer can be found within its guesses by plain
elimination; a hint locks a letter; the answer is always shown at the end.

**Math Rush** (speed): mental arithmetic.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Top tier | 1: + − to 20 | 3: + × ÷ | 5: tables, missing number | 6: two steps, which sign | 8: order of operations, typed answers | 9: percent |
| Example | 20 − 5 | 11 + 12 | 21 − 12 | 4 × 8 + 5 | 180 ÷ 4 | 10% of 320 |
| Questions | 20 | 25 | 20 | 25 | 25 | 25 |
| Clock per question (Timed), s | 5.3 | 5.0 | 4.6 | 4.1 | 3.7 | 3.5 |

Below 1: tier 1 only from b 1; numbers within 10 from b 3; 3 buttons from b 4; 16 questions from b 2,
12 from b 5. Doable because: every answer is a whole number ≥ 0 and is among the buttons; wrong
buttons are plausible but never equal; 3 hearts.

**Ink Clash** (flexibility): name the ink, not the word.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Colours | 3 | 4 | 4 | 5 | 5 | 5 |
| Twists | | rule switches to WORD on some cards | | | buttons reshuffle | |
| Cards | 20 | 25 | 20 | 25 | 25 | 25 |
| Clock per card (Timed), s | 2.8 | 2.6 | 2.3 | 2.1 | 1.8 | 1.7 |

Below 1: half the cards match word and ink from b 2, three in four from b 5; 14 cards from b 3.
Doable because: patterns on colours (§2.3.3), the rule is printed above every card, 3 hearts.

**Letter Drift** (words): tap the letters to spell a word.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Word length | 3–4 | 5 | 5 | 6 | 6 | 6 |
| Word tier | 1 | 2 | 2 | 3 | 5 | 5 |
| Extra letter that does not belong | no | no | no | no | yes | yes |
| Words | 6 | 8 | 6 | 8 | 8 | 8 |
| Clock per letter (Timed), s | 3.4 | 2.8 | 2.9 | 2.3 | 2.1 | 2.0 |

Below 1: 3 letters only from b 1; 5 words from b 3; first letter placed from b 4. Doable because:
any real word from the letters is accepted (existing rule), letters can be taken back, a hint places
a letter.

**Stepping Stones** (memory): repeat the path.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Stones | 6 | 7 | 8 | 9 | 10 | 10 |
| Path length (round 1) | 3 | 3 | 4 | 5 | 5 | 7 |
| Step shown for, ms | 669 | 620 | 558 | 494 | 436 | 402 |
| Twists | | | some paths backwards | + false ripples | + stones drift | |
| Rounds | 5 | 7 | 5 | 7 | 7 | 7 |

Below 1: stones 5 from b 2, 4 from b 5; path 2 from b 4; step time × `(1 + 0.15 b)`. Doable because:
Show again, 3 hearts, stones are at least 56 px with 12 px between them.

**Odd Bloom** (attention): find the one that differs.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Grid | 3×3 | 4×4 | 5×5 | 6×6 | 6×6 | 6×6 |
| Difference | 2 petals | 1 petal | centre dot missing | 1 petal of 8–9 | 1 petal | 1 petal of 9–10 |
| Twists | | | | size and tint noise | + blooms rotated | |
| Boards | 12 | 15 | 12 | 15 | 15 | 15 |
| Clock per board (Timed), s | 6.4 | 5.9 | 5.2 | 4.5 | 3.9 | 3.5 |

Below 1: 3 more petals from b 2; the odd one 15% bigger from b 4; 10 boards from b 3, 8 from b 6.
Doable because: exactly one cell differs, by shape; cells are ≥ 48 px on a 320 px phone.

**Twin Turn** (logic): find the same shape, turned.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Shape tier | 1: 4 blocks | 2: 5 blocks | 3: 6 blocks | 4: odd angles | 6: 8 blocks, marked cells | 6 |
| Questions | 10 | 12 | 10 | 12 | 12 | 12 |
| Clock per question (Timed), s | 8.4 | 7.0 | 7.0 | 5.6 | 4.9 | 4.5 |

Below 1: 3 options from b 2; 8 questions from b 3; wrong options are other shapes, not mirror
images, from b 4. Doable because: exactly one option is a pure rotation (unit-tested), a hint removes
a wrong one.

**Next Up** (logic): continue the number pattern.

| | L1 | L10 | L25 | L50 | L100 | L200 |
|---|---|---|---|---|---|---|
| Rule tier | 2: + or − a fixed step | 3 | 4: growing steps | 5: two rules interleaved | 6: growing with a constant | 6: interleaved with × |
| Example | 4, 5, 6, ? | 9, 8, 7, ? | 3, 6, 10, ? | 11, 28, 16, 34, 21, ? | 3, 8, 16, 27, ? | 1, 24, 2, 32, 4, ? |
| Questions | 10 | 12 | 10 | 12 | 12 | 12 |
| Clock per question (Timed), s | 13.0 | 12.1 | 11.0 | 9.8 | 8.7 | 7.9 |

Below 1: tier 1 (count by 1, 2, 5, 10) from b 1; 3 options and 8 questions from b 3. Doable because:
one option fits the rule (existing `fits` test), a hint shows the steps.

The five new games (Mini Sudoku, One Path, Missing Piece, Number Chain, Number Forge) have their
curves, floors and guarantees in §6.

### 5.7 How we know it is right

- `tests/difficulty.test.js` (exists): each game's measure never falls along the plain curve, and is
  non-decreasing in `shift`. Extend to 15 games and to `below` (measure non-increasing in `below`).
- `tests/floor.test.js` (new): the table of §5.2.
- Playtest gate before release, on real people, not on numbers: five children aged 8–11, five adults,
  five people over 70, each alone with a phone for 15 minutes. Targets: everyone finishes stage 1
  without help; nobody misses the same level more than 4 times; at least 12 of 15 open the app the
  next day unprompted; every adult under 40 misses at least one level in the first three stages (if
  they do not, the plain curve is too soft: raise the level-1 offsets, not the floor).

---

## 6. Finishing 4.0: new games, roster, growth

Rules shared by the five new games (in addition to GAME-API.md): tap only; every target ≥ 48 px on a
320 px phone; digits, shapes and stripes, never colour alone; `build(level, shift, seed)` pure and
fast (≤ 20 ms on a phone, memoised per level); `buildDaily(dayKey)`; `help.steps` with at most three
sentences of at most 60 characters; `practice()`; a `hint` through `api.hint` (§5.5); honour
`spec.untimed`, `spec.lives` and `spec.below`. "e" is the effective level. Clocks apply in Timed only.

### 6.1 Mini Sudoku (`sudoku`): logic, long game

**Rules.** A 4×4 grid (boxes 2×2, numbers 1–4), later 6×6 (boxes 3 wide and 2 high, numbers 1–6).
Fill it so every row, column and box holds each number once. From e 100 some levels add
**Diagonals**: both long diagonals also hold each number once (drawn as two thin lines, and said in
the prompt).

**Play.** Tap an empty square, then a number. Or tap a number first: it stays chosen, and every
empty square tapped next gets it. A right number stays. A wrong number is not placed, the square
shows a cross for 600 ms and a heart is lost, so the grid can never get into a broken state. A number
that is complete is marked with a tick on its key. **Notes** (6×6 only) is a switch-style bar button:
while on, numbers go in small as free pencil marks. **Hint** fills one cell.

**Sizes.** Squares at 360 px: 6×6 → 52 px; at 320 px (gutter 8, gaps 2) → 49 px. Digits 28 px, given
digits weight 800, entered digits weight 600 with a dot under them. Number keys in one row, each
≥ 48×56. Selected square: 4 px ring; its row, column and box get a lighter fill.

**Generator.** Start from a solved base grid; apply seeded symmetries (digit swap, row and column
swaps inside bands, band swaps, transpose on 4×4); diagonal levels start from a seeded backtracking
fill. Remove cells in a seeded order while the solution stays unique.
**Guarantee** (unit-tested for all 200 levels and 400 daily seeds): `solveCount(givens) === 1`, and a
solver that uses only the level's allowed techniques finishes the grid, so no level ever needs a
guess.

| e | Grid | Puzzles | Givens | Techniques needed | Clock (Timed) |
|---|---|---|---|---|---|
| 1–7 | 4×4 | 2 | 8 → 7 | only one number fits the square | 150 s |
| 8–24 | 4×4 | 2 | 6 → 5 | + only one square fits the number | 140 → 120 s |
| 25–49 | 6×6 | 1 | 18 → 15 | both | 300 → 260 s |
| 50–99 | 6×6 | 1 | 14 → 12 | both, at least 4 of the second kind | 260 → 220 s |
| 100–149 | 6×6 | 1 | 11 → 10 | + pairs; diagonals on levels ending in 5 | 220 → 190 s |
| 150+ | 6×6 | 1 | 10 → 9 | pairs; diagonals on odd levels | 190 → 160 s |

Bosses: 3 puzzles on 4×4 levels; on 6×6 one puzzle with one given fewer. Below 1: givens 9 from b 1,
10 from b 3, 11 from b 5; one puzzle from b 2. Stars: §2.8; Timed: `q = 0.5 · hearts/3 + 0.5 ·
clamp((left / time) / 0.3, 0, 1)`. Miss: "3 squares to go". Measure for the difficulty test:
`empties · (g / 4)² · techniqueWeight`.

**How-to.** 1 "Fill every empty square with a number." 2 "Each row, column and box holds each number
once." 3 "3 stars: no slips." Practice: a 4×4 with two empty squares.

**Spec.** `{ ...base, feats, g, box: [w, h], puzzles: [{ givens, solution, diag }], timeMs }`. Exports
`build`, `buildDaily`, `solveCount`, `techniques`. Debug: `solution(i)`, `cellEl(r, c)`, `padEl(n)`.

### 6.2 One Path (`path`): logic, long game

**Rules.** A square grid with some numbered squares. Draw one line that starts on 1, passes the
numbers in order, ends on the last number and goes through **every** square exactly once. Thick
edges are walls. Any line that does this wins; the puzzle does not need a single answer.

**Play: taps only** (4.0 planned a drag; this replaces it).

- The line starts on 1. Tap a square in the same row or column as the line's head: the line runs
  straight to it, if every square on the way is free and no wall is crossed. Tapping the next square
  over moves one step.
- Tap any square already on the line: the line is cut back to it. **Undo** takes back the last run.
  **Start again** clears the board. Both are free.
- A tap that cannot be done (blocked, a wall, a number out of order) makes the square nod once and
  shows one line under the board: "A wall is in the way", "Next is 3", "That square is taken".
  Nothing is lost.
- Dragging a finger along squares also works (it is treated as a series of taps) but is never needed
  and never taught.
- The HUD shows "18 of 36 squares". Numbers are 24 px digits in circles; the line is 40% of a square
  wide with a lighter head; visited squares get a fill and a small dot (not colour alone).

**Sizes.** The largest grid is 6×6 on every device (so daily puzzles and challenges are the same
everywhere): squares 53 px at 360, 49 px at 320.

**Generator.** A seeded random Hamiltonian path on the grid (backbite moves, `20·g²` iterations);
numbers sit on the first and last squares and at evenly spread places along the path (seeded jitter
± 1); walls go only on edges the stored path does not cross. **Guarantee:** the stored path is a
solution by construction; the unit test checks it is Hamiltonian, meets the numbers in order, crosses
no wall, and that `valid(board, storedPath).ok` is true for all 200 levels and 400 daily seeds.

| e | Grid | Boards | Numbered squares | Walls | Clock (Timed) |
|---|---|---|---|---|---|
| 1–7 | 4×4 | 2 | 5 | 0 | 120 s |
| 8–24 | 5×5 | 2, then 1 from e 15 | 6 → 5 | 0 | 150 → 110 s |
| 25–49 | 5×5 | 1 | 4 | 3–5 | 110 → 90 s |
| 50–99 | 6×6 | 1 | 6 → 5 | 4–6 | 150 → 125 s |
| 100–149 | 6×6 | 1 | 4 | 6–8 | 130 → 110 s |
| 150+ | 6×6 | 1 | 3 | 8–10 | 110 → 95 s |

Fewer numbers means less guidance. The implementer confirms with testers that each band is harder
than the one before, and may trade walls for numbers. Below 1: numbered squares 6 from b 2, 8 from
b 4; one board from b 2; a 3×3 board with 5 numbers from b 6. Stars: §2.8; Timed:
`q = clamp((left / time) / 0.4, 0, 1)`. Miss (Timed, or Give up): "4 squares to go". Measure:
`g² · (g² / K) · (1 + walls / 10)`.

**How-to.** 1 "Tap squares to draw one line from 1 to the last number." 2 "Pass the numbers in order
and fill every square." 3 "3 stars: no hint and at most one fresh start." Practice: a 3×3 with 4
numbers.

**Spec.** `{ ...base, feats, g, boards: [{ dots, walls, sol }], timeMs }`. Exports `build`,
`buildDaily`, `valid(board, line) → { ok, covered, nextDot }`, `run(board, line, cell) → line | null`
(the tap rule, pure). Debug: `sol(i)`, `cellEl(i)`.

### 6.3 Missing Piece (`piece`): logic

**Rules.** A 3×3 grid of picture tiles with one place empty. The rows (later also the columns)
follow rules. Tap the option that belongs in the empty place. 8 grids per level (10 on a boss), 3
hearts. Built on the shared trial runner.

A tile has five properties: **shape** (circle, triangle, square, pentagon, star, cross), **count**
(1–4), **fill** (empty, striped, solid), **turn** (0°, 45°, 90°, 135°), **size** (small, medium,
large). One hue only. Rule kinds per property: *same* along the row; *step* (one more each tile);
*one of each*; *sum* (first + second = third); *overlay* (3×3 dot tiles: the third is the first two
laid together with shared dots removed).

| Tier | From e | Rules per grid | Options | Wrong options | Empty place | Clock per grid (Timed) |
|---|---|---|---|---|---|---|
| 1 | 1 | 1 property | 4 | differ in that property | bottom right | 30 s |
| 2 | 8 | 2 | 6 | each breaks one rule | bottom right | 30 → 27 s |
| 3 | 20 | 2–3, with "one of each" | 6 | each breaks exactly one rule | bottom right | 27 → 24 s |
| 4 | 40 | 3, including turn | 6 | each differs from the answer in one property | last row | 24 → 21 s |
| 5 | 70 | + count sums; rules may run down columns | 6 | as tier 4 | anywhere | 22 → 19 s |
| 6 | 110 | + overlay tiles with one more property | 6 | as tier 4, plus the plain overlay | anywhere | 20 → 17 s |

Tiers mix with the one below (`pTop` 0.60 → 0.85, as Math Rush). **Guarantee** (independent checker
in the unit test): over every possible tile, exactly one satisfies all rules of the grid; it is among
the options exactly once; no two options are equal; from tier 3 every wrong option breaks a rule.
Below 1: 3 options from b 2; 6 grids from b 3; only "same" rules from b 5.

After a slip the right option is ringed and the rule is named for 2 s ("The count goes up by one"):
the game teaches. Sizes: grid tiles 88 px at 320 px; options in a 3×2 grid, each ≥ 92×64 px. Each
tile has a spoken description ("2 striped triangles, medium"). Copy rule: never call it a test and
never show a score that looks like a quotient. Measure: `(tier + pTop) · options / 4`.

**How-to.** 1 "Eight tiles follow a rule. One is missing." 2 "Tap the tile that completes the
pattern." 3 "3 stars: no slips."

**Spec trial.** `{ cells, hole, options, answer, rules: [{ attr, kind, axis }] }`. Exports `build`,
`buildDaily`, `fits(trial, tile)`, `tileSvg(tile)`, `describe(tile)`.

### 6.4 Number Chain (`chain`): memory

**Rules.** A start number, then step cards one at a time (+ 4, × 2, − 3). Keep the running total in
your head and give the result. 6 rounds (8 on a boss), 3 hearts. Every running total is a whole
number from 0 to 200; division is always exact. After a slip the chain is replayed with the total
shown under each step. From e 60, **Look back**: some rounds add one question, "What was step 2?".
From e 120, **Two chains**: cards alternate between a ◆ chain on the left and a ● chain on the right;
at the end the game names one.

| Knob | Rule |
|---|---|
| Steps `k` | `clamp(round(2.6 + 4.6·d), 3, 7)`: 3 at level 1, 7 from about level 100 |
| Card shown for | `2000 − 1100·d` ms: 1.82 s at level 1, 0.91 s at level 200 (the same in Relaxed: it is the memory load, not a clock) |
| Operations | ± 1–9 from e 1; × 2, × 3 from e 10; ÷ 2, ÷ 3 from e 25; two-digit ±, × 4, × 5 from e 50; ÷ 4, ÷ 5, "double", "half" from e 90 |
| Answer | 4 big buttons while e < 20; typed on the shared number pad after |
| Answer clock (Timed) | `(4 + 0.5·k) · ts` s, + 2 s when typed |
| Look back | e ≥ 60, share of rounds `0.2 + 0.3·d` |
| Two chains | e ≥ 120, on levels divisible by 3 |

Below 1: operations ± 1–5 from b 1; 2 steps from b 2; 5 rounds from b 3; card time × `(1 + 0.15 b)`;
the total after step 1 stays on screen from b 5. **Guarantee:** `run(start, steps)` in the unit test
confirms every total is whole and in range and the answer is the last total; the four buttons contain
it exactly once. Hint slot: **Show again**. Step cards are 48 px text; the sign is spoken as a word
("times 2"). Measure: `k · opsWeight · 1000 / stepMs · (typed ? 1.3 : 1)`.

**How-to.** 1 "Start with a number. Steps appear one at a time." 2 "Keep the running total in your
head." 3 "3 stars: no slips."

**Spec.** `{ ...base, feats, rounds: [{ start, steps, answer, options | null, look, chains }], stepMs, recallMs }`.
Exports `build`, `buildDaily`, `run`.

### 6.5 Number Forge (`forge`, new in 5.0): logic, long game

A daily-style number puzzle of our own. The name was web-checked no further than the others; if a
clearance says no, alternates in order: "Sum Smith", "Target Garden".

**Rules.** A target number and 3–6 number tiles. Join two tiles with + − × or ÷ to make one new
tile. Keep joining until one tile shows the target. Not every tile has to be used (until e 150).
Results must be whole numbers from 1 to 999: no negative numbers, no fractions.

**Play.** Tap a tile (it gets a ring), tap a sign (ring), tap a second tile: the second tile becomes
the result and the first one leaves. Tapping the ringed tile again lets go of it. A join that is not
allowed makes the sign key nod and shows why in one line ("That does not divide evenly", "That would
go below 1"); nothing is lost. **Undo** takes back one join, as often as wanted. **Start again**
resets the board. **Hint** rings the two tiles and the sign of the next step of a stored solution
that fits the tiles still on the board (if the player has left every stored solution, the hint says
"Undo once, then try this").

**Sizes.** Target in a card on top, 48 px digits. Tiles in rows of 3, each ≥ 96×72 px with 28 px
digits. Four sign keys 64×64 px. Under them the bar buttons Undo, Start again, Hint.

**Generator.** Pick the tiles from the band's pool with the level's seed. Apply a seeded sequence of
`steps` allowed joins; the last result is the target. Reject and reseed when the target is already a
tile, is under the band's minimum, or can be reached in fewer than `steps − 1` joins (a depth-limited
search over all pairs and signs; at most 6 tiles and depth 4, well under 20 ms). **Guarantee:** the
stored sequence reaches the target by construction; the unit test replays it with the public
`join()` for all 200 levels and 400 daily seeds.

| e | Tiles | Joins needed | Signs | Target | Boards | Clock (Timed) |
|---|---|---|---|---|---|---|
| 1–7 | 4, from 1–10 | 2 | + − | 5–30 | 3 | 150 s |
| 8–24 | 4, from 1–10 | 2–3 | + − × | 10–60 | 3 | 150 → 130 s |
| 25–49 | 5: four from 1–10, one of 25 or 50 | 3 | + − × ÷ | 20–150 | 2 | 150 → 125 s |
| 50–99 | 5 | 3–4 | all | 50–300 | 2 | 140 → 115 s |
| 100–149 | 6: four small, two of 25, 50, 75, 100 | 4 | all | 100–600 | 1 | 130 → 110 s |
| 150+ | 6 | 4–5 | all | 200–999 | 1 | 115 → 95 s; on levels ending in 5 every tile must be used |

Below 1: 2 boards from b 2; one join from b 3; 3 tiles from b 5. Stars: §2.8 (no hint and at most 2
undos); Timed: `q = clamp((left / time) / 0.35, 0, 1)`, a hint caps it at 0.79. Miss (Timed, or Give
up): "1 join away" when the stored solution's next result is on the board, else "Not this time".
Measure: `tiles · steps · signs / 4`.

**How-to.** 1 "Tap a number, a sign, then another number." 2 "They join into one. Make the target
number." 3 "3 stars: no hint and at most 2 undos." Practice: tiles 2, 3, 5 and target 8.

**Spec.** `{ ...base, feats, boards: [{ tiles, target, sol: [[i, op, j], …], useAll }], timeMs }`.
Exports `build`, `buildDaily`, `join(tiles, i, op, j) → tiles | null`, `reachable(tiles, target, depth)`.
Debug: `sol(i)`, `tileEl(i)`, `opEl(op)`.

### 6.6 Roster and unlock order

15 games, `GAME_META` in this order. 15 × 200 = **3,000 levels**, then endless. The word "zone" stays
on the level map only.

| # | Id | Name | Skill | Opens after stage | In the code today | Long game |
|---|---|---|---|---|---|---|
| 1 | `spin` | Spin Hunt | Attention | start | start | |
| 2 | `glow` | Glow Grid | Memory | start | start | |
| 3 | `vine` | Letter Lock | Words | start | start | yes |
| 4 | `sum` | Math Rush | Speed | 1 | 1 | |
| 5 | `sudoku` | Mini Sudoku | Logic | 2 | new | yes |
| 6 | `drift` | Letter Drift | Words | 3 | 3 | |
| 7 | `ink` | Ink Clash | Flexibility | 4 | 2 | |
| 8 | `path` | One Path | Logic | 5 | new | yes |
| 9 | `forge` | Number Forge | Logic | 6 | new | yes |
| 10 | `stones` | Stepping Stones | Memory | 7 | 5 | |
| 11 | `piece` | Missing Piece | Logic | 9 | new | |
| 12 | `odd` | Odd Bloom | Attention | 11 | 7 | |
| 13 | `chain` | Number Chain | Memory | 13 | new | |
| 14 | `twin` | Twin Turn | Logic | 15 | 9 | |
| 15 | `nextup` | Next Up | Logic | 17 | 12 | |

- A new game after stages 1, 2, 3, 4, 5, 6 and 7, then every second stage to 17: twelve "new game"
  moments in the first weeks. Each is the banner on the stage screen and the primary button reads
  "Play stage 3: Mini Sudoku".
- Existing players never lose a game (`owned` only grows). `migrateV5` runs `grantUnlocks` with this
  table, so a player past stage 13 owns all fifteen at once; the planner still introduces one
  unplayed game per stage, first slot.
- Planner (`planStage`): stage 1 stays Spin Hunt, Glow Grid, Letter Lock; **at most one long game per
  stage**; otherwise as today (weakest skills first, no repeat of the previous stage's games).
- Skills: `SKILL_K` unchanged. Logic's candidates are twin, nextup, sudoku, path, piece, forge and the
  frozen legacy rating.
- `campaigns.js` (`CAMPAIGNS`, `CAMPAIGN_IDS`, `NAMES`, `AVG_SECONDS` re-measured with
  `tools/time-estimate.mjs`), `storage.js` `GAME_IDS`, `share.js` names, `sw.js` file list, trophy
  `all-15` "Full House" (play all fifteen). Game modules load with dynamic `import()` on first use
  (v4 §7.6); the service worker still precaches them.

### 6.7 Rating moments

`rate.js` keeps its policy rules: native sheet only, no pre-prompt, never from a button, no reward,
60-day cooldown, at most 3 a year, never within 2 minutes of a miss.

| | 4.0 code | 5.0 |
|---|---|---|
| Eligible after | 8 sessions, 3 play days, 2 days since install | **6 sessions, 2 play days, 1 day since install** |
| Moments | 3-star free-play result; stage complete | the **goal sheet** on a day that makes the streak ≥ 2 (after Continue is tapped, on the screen underneath, delay 2 s); a **3-star boss**; **all five daily puzzles solved**; a **new-game banner** (delay 2.5 s) |
| Never | within 2 min of a miss | same, plus: never in the first session; never in a session where the how-to opened by itself or the safety ladder reached rung 3 (the player was struggling) |

`DELAY = { goal: 2000, boss3: 2500, daily5: 2500, unlock: 2500 }`.

### 6.8 Share cards (images)

`www/js/sharecard.js`: a pure `layout(kind, info) → boxes` and a `draw(canvas, layout)`. A
1080×1080 PNG: the theme's deep background, the icon, one big line, one small line, "Brain Games:
Thinkbloom", "Free on Google Play". Text on the card is at least 44 px. No QR code, no personal data.

| Kind | Big line | Small line | Where |
|---|---|---|---|
| `daily` | five rows of stars, one per puzzle | "Thinkbloom Daily · 14 Dec · 4 of 5" | Share today |
| `session` | ★★★ and the score | "Math Rush · level 12" | results → Share |
| `stage` | "Stage 9 done" | "24 days in a row" | stage screen → Share |
| `streak` | "30 days in a row" | at 7, 30 and 100 days | goal sheet |

Add `@capacitor/filesystem`; write the PNG to the cache directory and call
`Share.share({ files: [uri], text })`. On the web use `navigator.share` with a `File` when
`navigator.canShare({ files })` is true, else the text alone. The text is always sent too, and always
ends with the listing link.

### 6.9 Challenge a friend

As v4 §7.3 with the current app id, and one addition for play style.

- Results → Details → **Challenge a friend** shares
  `I scored 2,340 in Math Rush level 12. Can you beat it? https://<site>/c/?g=sum&l=12&s=2340&m=r`
  (`m=r` Relaxed, `m=t` Timed: the receiver plays that one round in the sender's style so scores can
  be compared).
- `site/c/index.html` (in this repo, published by the owner on the same host as the privacy page):
  reads the query, shows "Can you beat 2,340 in Math Rush level 12?", a Play Store button whose link
  carries `&referrer=utm_source%3Dchallenge%26utm_medium%3Dshare%26utm_campaign%3D<game>`, and "Already
  installed? Open the app". No script that tracks anyone.
- Android App Links: an intent filter for `https://<site>/c/` and `site/.well-known/assetlinks.json`
  with package `com.thinkbloom.braingames` and the Play signing SHA-256 (the owner pastes it).
  `App.addListener('appUrlOpen')` parses and validates (`g` a known id, `l` 1–9999, `s` 0–10⁷, `m` r
  or t) and opens that level built with shift 0, with a banner "Beat 2,340". A level above the
  player's own can be played once as a challenge; it does not move their level.
- Without App Links the page still works as a referral. No reward for sending or accepting.

### 6.10 Store listing and screenshots

- Title unchanged: **Brain Games: Thinkbloom**. Short description (80 of 80):
  **Brain games for all ages: words, math, memory, logic. Big text, no ads, offline.**
- Full description: lead with the three things nobody else says plainly: big text and big buttons; no
  clock unless you want one; five new puzzles every day. Then the 15 games by skill, "3,000 levels",
  "levels adapt to you", offline, no ads, no account. Keep the disclaimer. Words allowed: "brain
  games", "for all ages", "easy to read", "no time pressure". Not allowed: anything about health,
  ageing, dementia, IQ or getting smarter (`copy.test.js`).
- `tools/store-assets.mjs` renders 8 phone (1080×1920) and 8 tablet screenshots from the real app
  with a caption band on top (caption 72 px on the 1080 canvas):

| # | Scene | Caption |
|---|---|---|
| 1 | Today with two of five done | Five new puzzles every day |
| 2 | Letter Lock, A to Z keys, mid-guess | Big keys. Clear letters. |
| 3 | Glow Grid in Relaxed, Ready overlay line visible | No clock. Take your time. |
| 4 | Mini Sudoku 6×6 half filled | Sudoku, paths, patterns and numbers |
| 5 | Games list | 15 brain games, 3,000 levels |
| 6 | Calendar sheet with a full month | A gentle daily habit |
| 7 | Settings → Easy to see, Extra large and High contrast on | Text size and high contrast built in |
| 8 | Results, 3 stars, "Next" button | Harder when you fly, gentler when you are stuck |

- Feature graphic and icon from v4 §1.3. The owner uploads the graphics and runs a store listing
  experiment on screenshot 1 against the 4.0 first screenshot.

### 6.11 State and migration

New keys, all under `data.v3` (defaults in `storage.js` `DEFAULTS.v3` and `meta.js` `V3_DEFAULTS`):

```js
gen: 5,                                  // after meta.migrateV5
prefs: { clock: 'off', clockAsked: false, timedTip: false, patterns: false, keys: null },  // keys null = by device (§2.7.3)
goal: { day: null, n: 0 },               // §3.2
daily: { day: null, slots: {}, log: {}, full: 0 },   // §3.1
rcGift: false,                           // §3.3
remind: { on, hour, minute, asked, lapses: 0, lastOpen: null },   // two new fields, §4.4
```

`data.settings.textSize` keeps its key (`'m' | 'l' | 'xl'`). `data.schema` stays 2, `v3.rev` stays 1,
backup format unchanged (`backup.test.js` round-trips the new keys).

`meta.migrateV5(data, day)`, called after `migrateV4`, runs when `v3.gen !== 5`, idempotent:

| # | Step |
|---|---|
| 1 | `settings.textSize`: `'s'` → `'m'` |
| 2 | `prefs.clock = 'on'` when any game has `plays > 0`, else `'off'`; `clockAsked = false` |
| 3 | `goal` and `daily` created; if today's 4.0 daily word is done, `daily.slots.word` is filled from `v3.word` |
| 4 | `goal.n = 3` when `streak.days[today] === 1` (the goal sheet is not shown again today) |
| 5 | `rcGift = true` when `streak.best ≥ 2` (no late gift for veterans); `streak.freezes` kept |
| 6 | `P.grantUnlocks(data)` with the table of §6.6 |
| 7 | `v3.week` left in place and ignored |
| 8 | `gen = 5` |

While 5.0 is being built the function grows package by package (WP5, WP6, WP9, WP17). Until WP17
lands it does not write `gen = 5` and runs on every load, so every step must check its own key
before writing.

Not touched: XP, streak count and days, levels, stars, pace, help, owned games, themes, trophies.
`WHATS_NEW['5.0.0']`: "Easier to read: bigger text, bigger buttons, three text sizes" · "Relaxed
mode: play with no clock" · "Today: five new puzzles every day and a calendar" · "Five new games:
Mini Sudoku, One Path, Missing Piece, Number Chain, Number Forge" · "Hints, and a gentler game when
a level will not give".

---

## 7. Work packages

Version **5.0.0** (`package.json`, `native.js` `APP_VERSION`, `#app-version`, Android `versionName`,
iOS marketing version). One engineer, one sitting each, in this order. Every package ends with
`npm test` green and the e2e files it names green (`npm run test:e2e`). E2E "sizes" means 320×568,
360×800, 412×915 and 800×1280 through `openAt`. Packages 1–8 are the UI-for-all-ages work and come
first; 1–11 alone are a shippable 5.0 beta.

### WP1. Type, colour and scale tokens

- **Do:** §2.2 scales (`--ts`, `--dev`, `--fs`, `--ui`), type tokens, the 16 px floor: rewrite all
  89 small `font-size` declarations; delete `.micro`; §2.3.1 surface tokens and `theme-colors.json`;
  §2.3.2 high-contrast set; §2.5 breakpoints and `--dev`; stage panel background; `'s'` → `'m'` in
  `storage.load()`; fixes R7 (`.s-sub`), R28 (file name).
- **Files:** `css/v3/tokens.css`, every CSS file under `www/css`, `theme-colors.json`, `storage.js`,
  `settings2.js`, `index.html` (the Small option removed).
- **Done when:** no visible text is under 16 px at Normal on any screen; body text is 18 px; at
  800×1280 body text is 21.6 px; the two bugs are gone; `body.className` is still exactly
  `theme-<id>`.
- **Unit:** `contrast.test.js` raised to the §2.3.1 minimums (page ink ≥ 4.5, card ink ≥ 7, muted on
  card ≥ 7, high-contrast ink ≥ 13) for all eight themes, Ink accent pair ≥ 7; new `tokens.test.js`:
  no `font-size` in `www/css` resolves under 16 px, none is a bare px value without `var(--fs)`
  (allow-list for SVG art), `--ts` values 1 / 1.15 / 1.3; `css-scope.test.js` unchanged.
- **E2E:** new `allages.e2e.mjs`: for Home, Me, Settings, intro, play (all ten games), results, how-to
  at every size and every text size, the smallest computed font size is ≥ 16 px × scale and no element
  has `scrollWidth > clientWidth`; existing theme tests in `wp1.e2e.mjs` and `v3.e2e.mjs` stay green.

### WP2. Controls: size, words, settings rows

- **Do:** §2.4 components; bar buttons with words replace every `.icon-btn` (Back, Pause, Help,
  Close, Share); switches with On / Off; segmented controls for text size and theme (hidden selects
  kept in sync); 56 px swatches with names; focus ring; destructive confirms; toast rules.
- **Files:** `tokens.css`, `v3/shell.css`, `index.html`, `settings2.js`, `app.js` (`applySettings`
  untouched in what it writes to `body`), `icons.js`.
- **Done when:** every interactive element is ≥ 48×48 and ≥ 12 px from its neighbour at every size
  (Letter Lock keys are handled in WP7 and exempt until then); no button without visible text.
- **Unit:** `copy.test.js`: every `<button>` in `index.html` has text content, not only an
  `aria-label`.
- **E2E:** `allages.e2e.mjs`: target-size audit of every screen (bounding boxes ≥ 48, gaps ≥ 12);
  text-size segments apply at once and persist after reload; `wp1.e2e.mjs` settings tests updated to
  the segments.

### WP3. Three tabs: Today, Games, Me

- **Do:** §2.6.1 (without the daily list: the Today screen shows the goal row placeholder hidden, the
  primary button driving the stage, the Daily Word row, and the stage row), §2.6.2, §2.6.3 with the
  sub-screens `#skills` and `#records-screen`, named medals; What's-new becomes a sheet; rail
  navigation removed; "Rank" and "points" wording (§2.9).
- **Files:** `index.html`, `hub.js`, `app.js` (`TABBED`, `show`, back handling), `trophies.js`,
  `v3/hub.css`, `v3/shell.css`, `v3/meta.css`, `onboard.js`, `sw.js`.
- **Done when:** exactly one accent button on each of the three tabs; the primary button is inside
  the first screen at 320×568; a locked game row explains itself; tablets show two columns.
- **Unit:** `hub` copy functions (`heroCopy` states → §2.6.1 table); `copy.test.js` banned words.
- **E2E:** rewrite the hub tests in `games.e2e.mjs`, `wp2.e2e.mjs`, `wp4.e2e.mjs`: three tabs, tab
  bar only on tabbed screens, Games list shows every game in one column on phones and two on the
  tablet, locked row toast, Me rows open their sub-screens and Back returns; `allages.e2e.mjs`: one
  `.btn.primary` visible per screen.

### WP4. Play flow: HUD, pause, intro, results, how-to

- **Do:** §2.6.4–2.6.6 and §2.6.8: three-row HUD, Ready overlay text, pause sheet order, simplified
  intro, results and stage screens with Details and banners, new titles and `#r-line` texts,
  "Skip this one", how-to buttons and "Twists so far" page, `#sr-live` announcements (§2.10).
- **Files:** `index.html`, `shell.js`, `howto.js`, `meta.js` (badge chips → banner), `games.css`,
  `v3/flow.css`, `v3/howto.css`.
- **Done when:** results show title, stars, one sentence and one accent button without scrolling at
  320×568; no toast appears on results; quitting a level asks first.
- **Unit:** `shell` pure helpers: `resultLine(result)` returns the fixed sentence per case;
  `bannerFor(outcome)` picks one banner in the stated order; `howto.test.js`: pages = steps (+ 1 when
  there are twists).
- **E2E:** update `trail.e2e.mjs`, `howto.e2e.mjs`, `wp5.e2e.mjs` for the new ids and copy; new
  cases: Details opens and holds the stats; a miss inside a stage offers "Skip this one" and moves on;
  Android back during play opens the confirm; the HUD never overlaps the stage at any size and text
  size.

### WP5. Never colour alone

- **Do:** §2.3.3: tick and cross marks on feedback in every game; Ink Clash palette and patterns;
  Glow Grid lit ring and dot; Spin Hunt single colour; the "Patterns on colours" setting and
  `html[data-patterns]`; forced on in high contrast; hearts, stars and streak always with numbers.
- **Files:** `games/trials.js`, `ink.js`, `glow.js`, `stones.js`, `spin.js`, `odd.js`, their CSS,
  `settings2.js`, `storage.js` (`v3.prefs`), `meta.js` (`migrateV5` skeleton: `prefs`).
- **Done when:** a greyscale screenshot of every game still shows which answer was right, which ink
  is which (patterns on), and which tiles are lit.
- **Unit:** new `a11y-colour.test.js` (§2.3.3); `game-ink.test.js`: five distinct patterns, button
  and word use the same pattern for the same colour; `contrast.test.js`: Ink Clash colours ≥ 7:1 on
  the card.
- **E2E:** `allages.e2e.mjs`: with patterns on, each Ink Clash answer button has a pattern element
  matching the word's; a wrong tap in each game shows a `.mark-cross`; the setting persists.

### WP6. Relaxed and Timed

- **Do:** §2.8: `prefs.clock`, shell sets `spec.untimed`, Relaxed hearts for Spin Hunt, Relaxed star
  rule and `q` values in the shell (`relaxedQ(result)`), HUD without the clock row, Ready line,
  pause-sheet and Settings segments, the one-time sheet for existing players, the "Try Timed" banner,
  how-to step 3 text per mode (`help.steps[2].textTimed`).
- **Files:** `shell.js`, `progress.js` (`relaxedQ`), `games/spin.js`, `games/trials.js`, `glow.js`,
  `stones.js`, `vine.js`, `settings2.js`, `index.html`, `meta.js` (`migrateV5` step 2), `howto.js`.
- **Done when:** a new save plays every game with no clock anywhere; switching to Timed restores the
  4.0 behaviour exactly (the 4.0 e2e timing tests pass with `clock: 'on'` in the seed).
- **Unit:** `progress.test.js`: `relaxedQ` table and the special cases; `nextPace` never takes the
  `q ≥ 0.95` branch from a Relaxed result; `meta.test.js`: step 2 for fresh and veteran saves.
- **E2E:** new `relaxed.e2e.mjs`: fresh save: `#p-timer` hidden in all ten games and a level left
  untouched for 20 s is still running; Spin Hunt ends after 5 wrong taps; veteran save sees the sheet
  once; harness `FRESH` and `veteranSave` gain `v3.prefs.clock: 'on'` so the existing suites keep
  their meaning.

### WP7. Forgiving input and the big keyboard

- **Do:** §2.7: `pointerdown` targets, 350 ms guard in `runTrials`, hit areas, Spin Hunt nearest-token
  test, Letter Drift take-back and Clear, Letter Lock A to Z and QWERTY layouts with the switch, board
  fill and the collapsed-rows rule, stage sizing on tablets (§2.5).
- **Files:** `games/trials.js`, `spin.js`, `drift.js`, `vine.js`, `numpad.js`, their CSS, `games.css`,
  `settings2.js`.
- **Done when:** on a 320 px phone every Letter Lock key in the A to Z layout is ≥ 47×48 with a hit
  area ≥ 48×48; a tap 25 px off a Spin Hunt token still counts; a double tap never answers two
  questions.
- **Unit:** `game-spin.test.js`: `pick(tokens, x, y)` nearest within radius, ties, misses;
  `game-vine.test.js`: `keyRows('az')` has 26 letters once plus Enter and Delete; `trials` guard.
- **E2E:** `visual-taps.e2e.mjs`: type a word on both layouts at 320×568 and 800×1280 by tapping drawn
  key centres; tap 25 px beside a token; two taps 100 ms apart across a question change answer once;
  Letter Lock uses ≥ 85% of the stage height or width.

### WP8. Pace v2: below one, safety ladder, start shift, hints

- **Do:** §5.2–5.5: `baseSpec.below`; each of the ten games reads `below`; `spec.lives` bonus;
  `startShift`; `api.hint` and the Hint bar button; hints and Show again for the games of §5.5; the
  free hint at rung 2; star cap; results lines; "Try a practice round" at rung 4.
- **Files:** `progress.js`, `shell.js`, all ten game modules, `games/trials.js`, `docs/GAME-API.md`,
  `www/dev/play.html` (`&below=`).
- **Done when:** five misses in a row on any level ≤ 10 produce the floor spec with two extra hearts;
  every hint does what its row says; a hinted pass shows 2 stars and the hint line.
- **Unit:** new `floor.test.js` (§5.2 table, value by value); `difficulty.test.js`: measure
  non-increasing in `below` for every game; `progress.test.js`: ladder properties (§5.3),
  `startShift` cases; per-game tests for each hint's pure part (for example `vine.hintLetter`,
  `nextup.steps`).
- **E2E:** `trail.e2e.mjs`: force 2, 3, 4 misses and check the how-to, the heart count in the HUD
  (4, then 5) and the mounted spec's `below`; hint flow in Letter Lock and Next Up; Show again in Glow
  Grid costs no heart.

### WP9. The day's goal, streak v2, calendar

- **Do:** §3.2–3.4: `v3.goal`, `tickGoal`, goal row on Today, `#wk-line` table, goal sheet, rain-check
  rules, 400-day pruning, calendar sheet with month buttons; remove the week strip and its XP;
  `migrateV5` steps 3–5 and 7.
- **Files:** `progress.js`, `shell.js`, `hub.js`, new `calendar.js` and `css/v3/calendar.css`,
  `quests.js` (week helpers no longer used: delete the file and its test cases), `meta.js`,
  `index.html`, `achievements.js` (`week-7`).
- **Done when:** three finished games of any kind make the day; the goal sheet shows once a day;
  the calendar shows any of the last 12 months with the four marks and a legend.
- **Unit:** `progress.test.js`: `tickGoal` (reset on a new day, reached exactly once, counts misses,
  ignores practice), rain checks (gift at day 2 once, + 1 every 5th day, cap 3, covers up to 3 days),
  pruning; new `calendar.test.js`: `monthGrid(year, month, data)` cells and marks, month limits.
- **E2E:** new `daily.e2e.mjs` (part 1): three Games-list rounds extend the streak and show the goal
  sheet once; a stage still does; calendar opens from Today and Me, month buttons work and stop at the
  limits; a save with a 2-day gap and one rain check keeps its streak and shows the drop.

### WP10. Today's five

- **Do:** §3.1 and §3.5: `daily.js`, `build(level, shift, seed)` and `buildDaily` in the ten existing
  games, fallbacks for the three slots whose games do not exist yet, the list on Today, the primary
  button rule of §2.6.1, attempts and second try, points, `daily.log`, result sheet, share text,
  Daily trophies.
- **Files:** new `www/js/daily.js`, all ten game modules, `shell.js` (`openDailySlot`), `hub.js`,
  `share.js`, `progress.js` (`record` mode `daily` generalised), `achievements.js`, `index.html`,
  `v3/hub.css`.
- **Done when:** two fresh installs on the same date get the same five puzzles; a different date
  gives different ones; all five are playable on day one after stage 1; the share text matches §3.5.
- **Unit:** new `daily.test.js`: `setFor` for 28 consecutive days (weekday rota, fallbacks, real
  games when present), `buildDaily` deterministic per day and different across 400 days for every
  game, `finish` (points, second try cap, log string, `full`), `shareText` cases incl. no streak line
  under 2; `share.test.js`.
- **E2E:** `daily.e2e.mjs` (part 2): rows and states after a reload; same puzzle in two profiles;
  second try offered once and capped at 2 stars; primary button label follows the table; Share today
  copies the expected text on the web; a daily puzzle shows no clock even with Timed on and does not
  change the game's level or pace.

### WP11. Reminders v2

- **Do:** §4: offer card on the goal sheet (two moments), time buttons and ± 30 min, Settings group,
  `plan()` with five positions and the text table, `lapses` auto-pause, test button, Android channel,
  tap opens Today.
- **Files:** `remind.js`, `native.js` (`scheduleNotifs` with `channelId`, `createChannel`, listener
  for `localNotificationActionPerformed`), `settings2.js`, `shell.js` (goal sheet slot), `index.html`,
  `extras.css`, `android/app/src/main/res` (small icon).
- **Done when:** nothing asks for the permission before the first goal day; a plan never has more
  than five entries, two on one day, or a time outside 07:00–21:00.
- **Unit:** `remind.test.js`: `plan` for each case (goal done today, time passed, streak 0 / 1 / 5,
  rain checks 0 / 1), offsets 0, 1, 2, 4, 6, text selection and rotation, tone rules of §4.5,
  `lapses` logic (`noteOpen(remind, today)`), clamp of the time picker.
- **E2E:** `wp5.e2e.mjs` reminder tests rewritten with the stubbed native facade: card appears on the
  first goal sheet and not before; "Not now" → again at streak day 3 → never; time buttons set the
  time; denied permission shows the line; 8-day gap twice switches the reminder off with the note.

### WP12. Mini Sudoku

- **Do:** §6.1, with `buildDaily`, hint, practice, how-to art, icon, roster entry (stage 2, long),
  the `grid` daily slot switched to it.
- **Files:** new `games/sudoku.js`, `css/games/sudoku.css`; `games/index.js`, `progress.js`
  (`GAME_META`), `storage.js`, `campaigns.js`, `icons.js`, `share.js`, `daily.js`, `sw.js`.
- **Done when / Unit:** new `game-sudoku.test.js`: for levels 1–200, shifts −7, 0, +5 and 400 daily
  seeds: givens agree with the solution, `solveCount === 1`, the level's techniques suffice, givens
  count per the table, floor spec; `howto.test.js` and `difficulty.test.js` include it.
- **E2E:** `games.e2e.mjs`: solve a 4×4 and a 6×6 by tapping drawn cells and keys at 320×568 and
  800×1280 (cells ≥ 48); a wrong number costs one heart and is not placed; number-first entry works;
  notes; hint fills a cell and caps the stars.

### WP13. One Path

- **Do:** §6.2 (tap rules), with the `path` daily slot.
- **Files:** new `games/path.js`, `css/games/path.css`; the same registry files as WP12.
- **Unit:** new `game-path.test.js`: stored path is Hamiltonian, numbers in order with first and last
  at the ends, walls never on the path, `valid` accepts it and rejects a skipped square, a crossed
  wall and a wrong number order; `run()` cases (straight run, blocked run, cut back); floor spec.
- **E2E:** solve level 1 and level 60 by tapping the stored solution's corner squares at 320×568 and
  800×1280; Undo, cut back and Start again; a blocked tap changes nothing and shows its line; no drag
  is used anywhere in the test.

### WP14. Missing Piece

- **Do:** §6.3, daily Sunday mix.
- **Files:** new `games/piece.js`, `css/games/piece.css`; registry files.
- **Unit:** new `game-piece.test.js`: exactly one fitting tile over the whole property space, in the
  options once, no equal options, wrong options break a rule from tier 3, `describe()` distinct for
  distinct tiles, floor spec.
- **E2E:** pass a level by tapping `answerEl`; after a slip the rule line is visible for 2 s; options
  ≥ 92×64 at 320 px; hint removes two options.

### WP15. Number Chain

- **Do:** §6.4.
- **Files:** new `games/chain.js`, `css/games/chain.css`; registry files; `numpad.js` reused.
- **Unit:** new `game-chain.test.js`: totals whole and in 0–200 at every step for levels 1–200 and
  shifts −7 … +5, exact division, answer = last total, look-back options contain the true step once,
  two-chain rounds have two starts, floor spec.
- **E2E:** pass level 1 (buttons) and level 30 (typed); Show again replays without losing a heart;
  Help during the show restarts the round; card text ≥ 48 px.

### WP16. Number Forge

- **Do:** §6.5, with the `forge` daily slot.
- **Files:** new `games/forge.js`, `css/games/forge.css`; registry files.
- **Unit:** new `game-forge.test.js`: `join` rules (whole, 1–999, exact division); the stored
  sequence reaches the target for levels 1–200, shifts −7 … +5 and 400 daily seeds; the target is not
  a starting tile and not reachable in fewer than `steps − 1` joins; "use every tile" levels; floor
  spec; `build` under 20 ms on average.
- **E2E:** solve level 1 and level 110 by tapping the stored solution; an illegal join shows its line
  and changes nothing; Undo restores the tiles; hint rings two tiles and a sign; tiles ≥ 96×72 at
  320 px.

### WP17. Roster, unlocks, lazy loading

- **Do:** §6.6: stage numbers for all 15, `grantUnlocks` in `migrateV5` (step 6), planner rule "one
  long game", totals 3,000, trophy `all-15`, time estimates, dynamic `import()` of game modules and
  word lists, `sw.js` list.
- **Files:** `progress.js`, `meta.js`, `games/index.js`, `shell.js` (await `loadGame`), `campaigns.js`,
  `achievements.js`, `tools/time-estimate.mjs`, `sw.js`.
- **Unit:** `progress.test.js`: the stage column 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 17;
  `grantUnlocks` at each; `planStage`: stage 1 fixed, one unplayed game per stage, at most one long
  game, deterministic; `meta.test.js`: `migrateV5` on the five era fixtures (no throw, nothing earned
  is lost, `owned` is a superset, idempotent); `campaigns.test.js` 15 ids and 3,000 levels;
  `achievements.test.js`.
- **E2E:** `trail.e2e.mjs`: finishing stages 1 and 2 opens Math Rush then Mini Sudoku with the banner
  and the "Play stage 3: Mini Sudoku" button; a 4.0 veteran save opens with all earned games and no
  errors; the app works offline after one load (service worker) with a lazily loaded game.

### WP18. Share cards

- **Do:** §6.8.
- **Files:** new `sharecard.js`; `share.js`, `native.js` (`shareFile`), `settings2.js`, `package.json`
  (`@capacitor/filesystem`), `tools/patch-plugins.mjs` if needed.
- **Unit:** new `sharecard.test.js`: every box of every kind inside 1080×1080, no overlaps, text
  sizes ≥ 44; `share.test.js` texts.
- **E2E:** `wp5.e2e.mjs`: on the web with `canShare` stubbed true the share call receives a PNG file
  over 20 KB and the text; with it false, the text alone.

### WP19. Challenge links

- **Do:** §6.9.
- **Files:** new `site/c/index.html`, `site/.well-known/assetlinks.json` (template), `challenge.js`
  (build and parse); `app.js` (`appUrlOpen` and `?g=` on the web), `shell.js` (banner, one-off level),
  `AndroidManifest.xml`.
- **Unit:** `share.test.js` / new `challenge.test.js`: URL round trip, rejects unknown ids, levels out
  of range, bad scores and modes.
- **E2E:** new `challenge.e2e.mjs`: `?g=sum&l=12&s=2340&m=r` shows "Beat 2,340", plays level 12 with
  shift 0 and no clock, leaves the player's level alone; bad parameters open Today normally;
  `tests/device/android.mjs`: an App Link intent opens the challenge.

### WP20. Icon, listing, screenshots, rating moments

- **Do:** v4 §1.3 icon in all sizes (fixes R10); §6.7 rating moments; §6.10 texts, `tools/store-assets.mjs`
  scenes and captions, fastlane metadata and changelog.
- **Files:** `www/icons/*`, Android and iOS icon sets, `rate.js`, `tools/store-assets.mjs`,
  `fastlane/metadata/android/en-US/*`, `README.md`, `PLAY_STORE.md`.
- **Unit:** `rate.test.js`: new thresholds, moments and the two "never" rules; `copy.test.js`: "3,000
  levels" in README, PLAY_STORE.md and both descriptions, short description ≤ 80 and equal to §6.10,
  title unchanged, no Mahjong artwork reference, forbidden-claims list unchanged.
- **E2E:** `wp5.e2e.mjs`: each of the four moments triggers the stubbed review call once and respects
  the cooldown; no call in a first session or after an auto how-to. `node tools/store-assets.mjs`
  writes 16 PNGs of the right sizes.

### WP21. Release 5.0.0

- **Do:** version numbers; `WHATS_NEW['5.0.0']`; `sw.js` cache `tilebloom-v12` and the final file
  list; `docs/GAME-API.md` (third `build` argument, `buildDaily`, `spec.below`, `spec.lives`,
  `api.hint`); README; full unit, e2e and device runs; the playtest of §5.7.
- **Done when:** `npm test` and `npm run test:e2e` are green; the device suite passes on one small
  Android phone and one tablet; `www/` ≤ 3.0 MB; cold start to an interactive Today ≤ 2.0 s on a
  four-year-old mid-range phone; the playtest targets are met or the misses are written down with a
  decision.
- **E2E:** `allages.e2e.mjs` runs once more over all 15 games at every size, text size, contrast and
  play style (the full matrix); `tests/device/android.mjs` drives Today, one daily puzzle, Letter Lock
  with the A to Z keys (the system keyboard never opens), a One Path level by taps, and a scheduled
  test reminder.

If the scope must shrink, cut in this order: WP19, WP18, Number Chain (WP15), Missing Piece (WP14).
Never cut WP1–WP11.

---

## 8. Risks and open points

1. **Size of the release.** 21 packages. WP1–WP11 are the user's top priority and stand alone; ship
   them as a beta to testers before the games land.
2. **Test churn.** The type sweep, the third tab and the results rewrite touch most e2e files.
   Budget it inside WP1–WP4; `allages.e2e.mjs` becomes the one layout gate and can replace older
   per-screen size checks.
3. **Relaxed makes speed games too easy for strong players.** Pace raises content for them, Timed is
   one tap away, and the "Try Timed" banner points there. Watch the playtest: if adults clear Ink
   Clash and Math Rush without a slip for ten levels, raise their Relaxed content (more cards, harder
   tiers), not the clock.
4. **A to Z keys annoy touch typists.** The layout button is on the keyboard itself and tablets
   default to QWERTY. Decide after the playtest whether phones ≥ 400 px wide should also default to
   QWERTY.
5. **The streak rule changed** from "a stage" to "3 games". It is easier to explain and a stage
   still satisfies it, but every text that mentioned stages and streaks together must be found
   (`copy.test.js` gains a check for "stage" within 40 characters of "streak").
6. **Daily puzzles for locked games** show a game before its unlock. That is intended (a taste), and
   the row never moves the player's level. If testers find it confusing, hide a slot until its game
   is owned and show "Opens after stage 5" on the row.
7. **Generators** (Sudoku uniqueness and grading, Hamiltonian paths, the Forge search, Missing Piece's
   single answer) must stay under 20 ms per build; all are memoised and covered for 200 levels and
   400 daily seeds.
8. **Names.** Number Forge, Daily Grid, Daily Path, Daily Forge, Daily Mix and "Today's five" were not
   cleared. The owner checks Google Play, the App Store and a trademark register before release, as
   for "Thinkbloom" (v4 §1.1).
9. **Notifications on Android 13+ and iOS** need the runtime permission; inexact alarms may fire up
   to an hour late and some phone makers delay them further. The texts never name an exact time.
10. **Claims.** "For all ages", "easy to read" and "no time pressure" describe the product. Nothing
    in the app or the listing may say or hint that it helps memory, ageing or health.
11. **Owner's tasks:** publish `site/`, paste the signing SHA-256, upload the icon, screenshots and
    texts, recruit the fifteen playtesters (five children with a parent's consent, five adults, five
    people over 70), run the closed test.

## Implementation notes

Decisions taken while building 5.0.0, where the spec left room or a step had to move.

- **WP1.** Every `font-size` and `font` shorthand is written as `calc(Npx * var(--fs))` with N ≥ 16
  (16–17 became 18, 19 became 20); sizes on `--dev` (drawn in their own size, like the text-size
  segments) are allowed when ≥ 16. Letter tiles in Letter Drift keep upper case; everything else
  lost `text-transform: uppercase`. The backup file is `thinkbloom-backup.txt`.
- **WP2.** Top-bar titles are 24 px (`--t-h2`), not 30, so Back + title + one bar button fit at
  320 px with Extra large text. The tab bar counts as one control: its tabs sit flush (no 12 px gap).
  The three-row HUD and the intro top bar (Back, Help; no map button) were pulled forward from WP4,
  because the 56 px bar buttons with words did not fit beside the old HUD and the map button at
  320 px. The level map therefore opens from **All levels** on the pause sheet (also WP4) and Back
  from the map returns to the intro. Reset asks twice ("Reset all progress?" then "Are you sure?",
  both with **Keep my progress** as the safe button). A locked theme swatch shows "Rank N" and the hint
  below the swatches names the next one ("Next: Ink & Paper at rank 15"). The seconds beside the
  clock bar always show ("12 s") and turn red under 5 s.
- **WP3.** Until Today's five exists (WP10) the Today button drives the stage: "Play stage N",
  "Continue stage N", and after a finished stage "Play stage N+1"; a new player sees "Play" (the
  warm-up first) and the line "3 quick games to start". The stage row on Today starts the stage too.
  The Calendar row and the streak button open the 4.0 five-week calendar in a sheet until the month
  calendar arrives (WP9). Me has no accent button for a returning player (only a new player's Play),
  so the "one accent button" check asks for exactly one on Today and Games and at most one elsewhere.
  Settings' Back returns to Me (Settings is a Me row now). The "no zone, XP, fail" copy check reads
  every string literal in `www/js` that holds words, plus the text of `index.html`; the What's-new
  history of earlier versions is skipped. Achievement texts say "boss level" instead of "zone"; the
  fallback level map and the stage labels outside `journey.js` say "Levels 31 to 40". The rule on
  percent signs in results moved to WP4 with the results rewrite.
- **WP4.** The three-row HUD shipped in WP2 (see above). The results words live in
  `www/js/flowcopy.js` (pure, so node tests import them); games report `count: { done, of, unit }`
  for "4 of 5 rounds done". In a phone-sized card the Details link sits under the banner, above the
  sticky button row, so the accent button never needs a scroll; Details opens in place. Banners follow
  the order game, trophy, rank; the rank also shows in Details as "+16 points · New rank! 14". Toasts
  are cleared when results or stage complete open, and the trophy toast says "New trophy: …". Stage
  complete keeps its flame, week strip, points line and reminder offer under the button row until
  the goal sheet arrives in WP9. Back during play pauses and asks "Leave this level?" (**Keep
  playing** resumes, **Leave** goes home); Quit on the pause sheet asks the same. "Try a practice
  round" sits on the how-to sheet's last page except while a level is under way (a practice round
  would end it). The intro shows one "New:" line; other twists are on the how-to page "Twists so far".
  The pace chip keeps a short second line. `#sr-live` announces the results title and stars.
- **WP5.** The tick or cross is a 40 px disc placed by the shell over the centre of the tapped thing
  (`api.feedback(kind, combo, el)`), so it also works on SVG tokens; a timeout has no tapped thing
  and shows the right answer as before. With patterns on, the Ink Clash word keeps its outline
  (`-webkit-text-stroke`) and fills with the pattern. The tritanopia floor in `a11y-colour.test.js`
  is 14.5: the spec's "15" is the measured 14.6 for orange and pink, rounded. In high contrast the
  Patterns switch shows on and cannot be turned off. Stage-complete rows say "2 of 3" beside the
  stars; level-map nodes keep filled and hollow stars, which differ in shape. The cross-mark e2e
  covers the eight games with a single wrong tap; Letter Lock and Letter Drift mark the guess row
  and the word slots through the same call.
- **WP6.** `prefs.clock` has no default: `migrateV5` step 2 writes it once (Relaxed without plays,
  Timed with plays), which is how the step checks its own key. `prefs.run` counts 3-star Relaxed
  passes in a row for the "Try Timed" banner; that banner shows only when no unlock, trophy or rank
  banner does, and stays due until it can. The Relaxed question follows the What's-new sheet (after
  OK) or shows on Today by itself. Slips are the hearts a level lost, counted by the shell from the
  HUD, so games without their own count need no change; Spin Hunt reports its wrong taps. A passed
  Relaxed level drops the timed tip line. The how-to stars step has `text` (Relaxed) and `textTimed`;
  Glow Grid, Stepping Stones and Letter Lock say the same in both. The e2e harness seeds play Timed
  unless a seed names `prefs.clock`. On narrow phones with Large or Extra large text the topbar's
  invisible twin of Back is dropped so one-word titles do not break.
- **WP7.** Spin Hunt tokens keep their drawn size: at 44 px the outer ring's tokens would overlap,
  so the forgiving part is the hit test only (nearest token within 30 px × `--ui`, never less than
  the token). Earlier Letter Lock guesses open in place (the board scrolls) rather than in a sheet,
  so the marks stay next to the keyboard. Buttons in the quick-answer games, Glow Grid, Stepping
  Stones and Letter Lock answer on `pointerdown` (`games/press.js`); the click that follows is
  dropped. The quick-answer games ignore taps for 350 ms after a new question appears and the
  answer clock starts after that guard. The board is centred in the space above the keys (dials stay
  capped at 72 px, also on tablets). The ABC / QWERTY button is 48 px high. The e2e harness seeds
  keep the QWERTY keys unless a seed names `prefs.keys`, so the 4.0 keyboard tests keep their meaning.
- **WP8.** `below` is in `baseSpec`; the ten games read it as in §5.6, and Ink Clash exposes
  `match` and Letter Drift `placed` so the floor test can check them. Inside a level the ladder is
  read from `pace.fr` at mount: the shell sets `spec.bonus` and `spec.lives`; Relaxed Spin Hunt
  starts with `2 + spec.lives` hearts (5, 6, 7). Games compute quality from slips, so extra hearts
  never raise the stars. The free hint of rung 2 is the first hint of that try. The ladder's extra
  Letter Lock letter and the hint letter stay in place on every row (the level's own first-letter
  hint still applies to the first row only, as in 4.0). Show again restarts the current round
  (taps in it are cleared). One hint per level everywhere except Letter Drift (one per word, two per
  level). Letter Lock puts its Hint button in its own bar next to ABC / QWERTY, and its keys give
  up height (down to 36 px) when the stage is too short for a row of dials. "Try a practice round"
  shows on a failed result once `fr` ≥ 4 (after the miss is counted). The start shift applies when a
  game has no pace entry and no plays. Math Rush below 4 keeps the plausible neighbour answer
  among its 3 buttons. Twin Turn's "other shapes" are moved-cell shapes that are neither the shape
  nor its mirror image, turned. The difficulty test's below measures are content measures (counts,
  options, tiers), not the timed measures.
- **WP9.** `tickGoal` is called in `finish` for every round except practice and the warm-up: Games
  list, stage, daily word; win or miss. It pays the old daily bonus (50 + 5 per day up to 10 + 10
  per milestone) once, when the third game ends; a stage now pays only its 15 points, so a stage
  that holds the day's first three games gives the same total as in 4.0. The goal sheet is its own
  dialog (`#goal`) over the results; while it is open the automatic move to the stage-complete
  screen waits and runs on Continue (Back also closes the sheet). It shows the points earned under
  its line. The reminder offer (`#wd-remind`, same id) moved into it; `remind.js` listens to a new
  `goal-shown` event. The stage-complete screen keeps the slots, stars, the new game, the stage
  bonus and the break line; its Share button shows when today's goal is done. `#wk-line`'s
  "covered if not" sentence shows when the rain checks left after covering already missed days are
  at least one. The calendar shows the current month and the 11 before it, back to the month of
  `v3.firstDay` or of the oldest marked day, whichever is earlier (older saves have streak days
  from before `firstDay`). Future days have a plain label; past days with no mark say "not
  played". A flower day takes precedence over a goal mark. Narrow sheets and large text use
  two-letter weekday heads. The weekly strip, `quests.js` and its test are gone; `v3.week` stays
  in saves and is ignored. The `week-7` trophy (Full Week) opens the new Daily trophy group; it counts
  goal days in a row, so a day covered by a rain check breaks the run (WP10 adds the `day-*` ones). The goal sheet and calendar styles share `css/v3/calendar.css`. migrateV5 step 3
  copies a finished 4.0 daily word into `daily.slots.word` as `{ tries: 1, won, guesses }`.
- **WP10.** `daily.js` holds the slots, the rota, `DAILY_LEVEL`, `dailyOf` (the shared body of each
  game's `buildDaily`), `view`, `finish` and `shareText`; it imports no game, so the game modules can
  import it. A daily puzzle is built at its `DAILY_LEVEL` with three hearts and no ladder bonus, so a
  Relaxed Spin Hunt has 5. Its result screen has no Retry: a miss offers **Second try** once
  (not for Daily Word), otherwise **Next: <next unfinished row>** or **Home**; the Share button there
  shares the day (Daily Word's keeps its mark rows). A finished row opens the result read-only on
  the `#pdone` sheet with **Share today**. The row's end reads Play / 2nd try / a tick; its sub-line
  New today / Guess n of 6 / One more try / "n of 3 stars" / Missed. **Share today** under the list
  shows once any puzzle is finished (§3.5 wins over the "all five done" line of §2.6.1). Leaving a
  puzzle after its first lost heart counts as the attempt (the leave sheet says so); leaving before
  is free. `shareText` returns the lines without the store link; the share layer adds it, as for
  the word. Points: `record` pays 20 + 10 per star (5 for a miss) for the four non-word slots and
  `daily.finish` the +50 of a full day. The Today button rule uses state letters A (warm-up),
  S (stage 1), P (a puzzle), G (play a game), K (keep playing); S/G/K start the stage run.
  "All five solved" uses `daily.full`; the Daily trophies are First Bloom (`day-1`), Seven Blooms
  (`day-7`), Garden of Blooms (`day-30`) and Full Week (`week-7`). `share.js` needed no change.
- **WP11.** The offer card sits inside the goal sheet (`#wd-remind`); after "Not now" it comes back
  once, on the first goal sheet with a streak of 3 or more, and never after that. The Android
  channel (`daily`, "Daily reminder") is created on every `sync()`, which is harmless when it
  exists. The 07:00–21:00 clamp is applied when a time is picked and again in `plan()`, so an old
  saved time outside the range is pulled in. `lastOpen` is noted when the app starts (`init`),
  which is the moment `noteOpen` counts lapses from. The test notification uses id 1009 and fires
  in about five seconds; it is shown only on a device. Tapping any reminder opens Today. Old 4.0
  reminder ids 1006–1007 are cancelled on every sync. The time buttons are always laid out two by
  two, which reads better on both phone and tablet than one row of four.
  Also fixed here: the goal and calendar sheets keep their last button pinned to the bottom of the
  sheet when it scrolls (short phones in landscape), and the month buttons use three-letter names on
  narrow sheets.
- **WP12.** The generator and both solvers live in `games/sudoku-gen.js` so the game file stays
  readable. The level's techniques finishing a grid already proves it has one answer, so carving
  checks only that (the unit test still runs `solveCount` on every level and daily grid). "Pairs"
  for e 100+ is read as allowed, not required. "At least 4 of the second kind" (e 50–99) is reached
  by swapping givens after carving instead of carving again, which keeps every build under about
  25 ms on a desktop and memoised after that. A plain 6×6 from this generator cannot be carved to
  8 givens, so a 6×6 boss never goes under 9 (diagonal grids under 8). Givens and the clock move
  linearly inside each row of the table and are rounded. Squares have no gap: each square's hit area
  is its full pitch and the tile is drawn 1 px inside, so 6×6 squares are 49 px on a 320×568 phone.
  The Hint button sits in the game's own bar next to Notes, and on wide stages (phones in
  landscape) the keys and the bar move beside the board in rows of three. The prompt is short
  ("Fill in 1 to 6", "Diagonals too: 1 to 6") so it stays on one line. Mini Sudoku joins
  `GAME_META` now, after Math Rush with stage 2 and `long: true`; until WP17 renumbers the roster,
  Ink Clash also opens after stage 2, so the planner introduces Mini Sudoku first and Ink Clash a
  stage later. Totals read 2,200 levels until the other games ship. `AVG_SECONDS.sudoku` comes from
  the time-estimate tool (about 6 s per empty 4×4 square and 9 s per 6×6 square).
- **WP13.** Bosses (the table has none) get two more walls, or one number fewer on boards without
  walls. Walls and numbers move linearly inside each row of the table and are rounded, so a level's
  difficulty never jumps back.
  The hint cuts the line back to its longest start that follows the stored path and then draws that
  path's next three squares (drawing, not only showing, so the player is never left with a line the
  hint cannot continue). A tap that cannot be done also covers two cases the spec's lines do not
  name: "Pick a square in line with the end" and "Save 6 for the end" (entering the last number
  before every square is filled). Relaxed stars count fresh starts as slips after the first, so the
  shared rule gives 3 stars for at most one Start again. **Give up** sits in the pause sheet for any
  game whose handle offers `giveUp()` (One Path now, Number Forge later), in both modes. The HUD
  counter reads "13 of 36 squares" (`api.setProgress(a, b, unit)`, not read aloud on each move).
  The Undo / Start again / Hint bar wraps to two rows when large text does not fit one, and the
  board shrinks to make room. Sudoku and One Path re-measure their stage with a ResizeObserver, as
  the HUD prompt can change height after the board is laid out.
- **WP14.** A grid is kept only when every rule kind and direction that fits the eight visible tiles
  predicts the same tile, so a player can never read it two ways; the unit test then walks all 864
  plain tiles (or all 3,066 dot tiles) to check that exactly one fits. A property no rule governs is
  the same on every tile; turns only appear with the triangle, pentagon and star (the shapes that
  look different at each 45° step). Tier 1 grids mixed into a tier 2 level get that level's six
  options. "The plain overlay" is offered as a wrong option when the gap is the third tile of its
  overlay line (elsewhere it has no meaning); the other wrong options differ from the answer in one
  dot or the shape. After a slip the named rule is the one the chosen tile broke (the first rule on a
  property where it differs from the answer; a timeout names the grid's first rule). The rule shows
  as a banner over the foot of the grid for 2 s (`missMs` in the trial runner) so nothing moves. Grid
  tiles are 88 px whenever the height allows (360×800 and up); on a 320×568 phone the 3×2 options keep
  their 93×64 and the tiles shrink to 53 px. Phone landscape puts the options in two columns beside
  the grid. Until WP17 renumbers the roster, Missing Piece sits after Odd Bloom with stage 9.
  `AVG_SECONDS.piece` is 145 (time-estimate tool).
- **WP15.** Number Chain has its own play loop (a show, then the answer), not the trial runner. The
  steps knob `k` is `spec.nSteps`, because `spec.k` is the shell's clock scale below level 1. With
  two chains the `k` cards alternate between them (not `k` each), and the look-back question is
  asked only in one-chain rounds. A step never undoes the one before it (× 3 then ÷ 3), and × or ÷
  never meets a total of 0. The four buttons are the answer and near misses (the total one step
  before, ± 1, ± 2, ± 10). The answer pad keeps its room during the show so the cards never move.
  After a slip each step is replayed for 0.9 s with "= total" under it; Show again works while the
  answer is asked. `AVG_SECONDS.chain` is 161 (time-estimate tool); with it the average passes
  6 hours a game, so the campaign and time-estimate tests now allow 3.5 to 7 hours. Until WP17
  renumbers the roster, Number Chain opens with Next Up after stage 12.
  The Games-list tests now count rows from the registry instead of a fixed 11, and the target audit
  treats a row that scrolls under the fixed tab bar as cut by its edge (as it does for scrollers).
- **WP16.** Each generated join uses the tile the join before it made, so the target needs the whole
  run; × 1 and ÷ 1 are never part of a stored solution. "Joins needed 2–3" (and 3–4, 4–5) step up
  half way through the band. Bosses (the table has none) get one more join where the tiles allow it,
  else a 10% shorter clock; "every tile" levels are those ending in 5 from e 150, with tiles − 1
  joins. Only the band's signs are shown as keys. Tapping a second number before a sign moves the
  ring to it; a sign with no number picked says "Tap a number first". A join that is not allowed
  clears the sign and keeps the number. The hint follows the stored solution while the board matches
  one of its steps, else it searches from the tiles on the board; when no way is left it says "Undo
  once, then try this" and is not used up. Relaxed stars count Start again as one undo (3 stars: no
  hint and at most 2). On a small phone with large text the tiles and sign keys shrink (to 48 px at
  the least) until the screen fits; at Normal text a 320×568 phone keeps 96×72 tiles and 64 px keys.
  The Daily Forge slot now plays Number Forge. Number Forge sits after Stepping Stones with stage 6.
  `AVG_SECONDS.forge` is 105 (time-estimate tool, about 9 s a join).
- **WP17.** `GAME_META`, `GAME_IDS`, `CAMPAIGN_IDS` and the time-estimate list follow the §6.6 order.
  The planner fills each slot with the best game that keeps the stage to one long game; when too few
  owned games are left it fills from the rest so a stage always has three. `migrateV4` now skips any
  save already at gen 4 or later (it tested `=== 4`, which would have run again after gen 5);
  `migrateV5` grants the stage unlocks (step 6) and writes gen 5. Ink Clash, a stage-2 game in 4.0,
  stays owned by anyone who had it. The stage screen's button names the game the stage opened
  ("Play stage 3: Mini Sudoku"); other stages keep "Play stage N". `games/index.js` holds name, skill,
  icon and stage for each game; `loadGame(id)` imports the module (and, through it, the word lists)
  and merges it into the same entry. Every shell entry point (intro, play now, practice, the daily
  slots and the how-to sheet) loads the game first and then carries on; `needsIntro` answers "yes"
  for a game not yet loaded. `app.js` waits for every game before the migrations only for a pre-4.0
  save with plays (`migrateV4` reads their features); otherwise the games load right after first
  paint and `__tilebloom.ready` turns true, which the test harness waits for. Trophy "Full House"
  (all fifteen) sits in First steps, tier 3. The service worker cache is v19; it still precaches
  every game.
- **WP18.** The card's background is the theme's two background colours as a diagonal gradient
  with a soft light in the top corner, as on the app's screens. Daily rows read "Word ★★☆", "Path ✕"
  for a miss and "Mix –" for a puzzle not played. The streak card's small line is "Today’s goal
  done"; a stage card without a streak says "Three games, every day". The stage screen now always
  offers Share (its card); the goal sheet has a Share button on days 7, 30 and 100. Cards are drawn
  when the button appears, so the tap shares at once (the browser's share sheet needs the tap).
  The Daily Word's own Share stays text only; "Share today" sends the five-puzzle card. Native
  builds write the PNG to the cache directory with `@capacitor/filesystem` (9.0.0); the Android
  Gradle and iOS package lists were updated by hand because the Capacitor CLI needs Node 24.
- **WP19.** The site's address is not known to the code yet: `challenge.js` has `SITE = ''`, and while
  it is empty "Challenge a friend" ends with the store listing link instead of the `/c/` link (still
  a referral). The owner sets `SITE`, and for Android App Links the Gradle properties
  `challengeHost` / `challengePath` (default host `thinkbloom.invalid`, which never matches) and the
  SHA-256 in `site/.well-known/assetlinks.json`. "Challenge a friend" sits in Results → Details after
  a pass of a level or a challenge. A challenge round uses mode `challenge`: the level built with
  shift 0, three hearts, the sender's style (Relaxed or Timed, whatever the player's own setting),
  title "Spin Hunt · Beat 2,340"; it pays points like a daily puzzle and touches no level, map
  stars, record, pace or top list; the results line says whether the score was beaten, and the
  buttons are "Try again" and "Play my level". A game never played shows its how-to first. On the
  web the query is read once and removed from the address. The page's "Open the app" link is an
  Android intent link with the store as its fallback.
- **WP20.** The icon's six petals are three rounded lobes each side of the gap, tilted so each half
  reads as a rounded brain half; `tools/make-icons.mjs` draws `icon.svg` and every PNG from it in
  Chromium: web 192/512/1024, Android legacy, round, adaptive foreground (inside the 66 dp safe
  circle) and a new monochrome layer, the iOS 1024 icon and the Play icon as full squares, and the
  splash screens (which still showed the Mahjong tiles and the old name). The feature graphic says
  3,000 levels. Rating moments: "how-to opened by itself" means the reopen after repeated misses
  (the first-play sheet opens for everyone and does not count); rung 3 is a third miss in a row in
  one game. "First session" is a save with at most one session; with six sessions needed it can only
  matter for odd saves. The goal moment waits 2 s after Continue and asks on whatever screen is then
  showing (results may move on to the stage screen by themselves); a tap cancels it as before. The
  3-star free-play and stage-complete moments of 4.0 are gone. The listing and the release notes are
  rewritten for 5.0. `store-assets.mjs` is run by hand (it takes minutes) and wrote 8 phone
  (1080×1920) and 8 tablet (1600×2560) images.
- **WP21.** Version 5.0.0 in `package.json` and the lock file, `APP_VERSION`, the settings row, the
  build workflow's `VERSION_NAME`, the Gradle fallbacks (`versionName` 5.0.0, `versionCode` 2; CI
  still sets both) and the iOS marketing version 5.0.0 (build 2). The service worker cache is
  `tilebloom-v21` rather than v12 (it had already passed v12 during 4.x and 5.0 work); its list
  now also holds `flowcopy.js` and `games/press.js`, which were missing, and `tests/sw.test.js` checks
  the list against the files. The device suite and the playtest of §5.7 need a phone or emulator and
  were not run here.
- **WP19 (after the screenshots).** The play screen has no visible title, so the challenge banner is
  its own pill under the Pause / Help row (a trophy icon and "Beat 2,340" in the accent colour), shown only in a
  challenge round.
- **One Path and Number Forge bar.** With a wider system font (DejaVu Sans) the Undo / Start again /
  Hint bar did not fit one row at 320 px and its second row shrank the board under the §6 sizes. The
  bar's text now steps down to at most 80% of its size (not under 16 px) before it wraps
  (`fitBar` in `games/art.js`); with XL text it still wraps as before.
- **New name: Brain Games (owner's request after WP21).** Every place a player or store visitor sees
  the name now says "Brain Games" in place of "Thinkbloom": the launcher label (`app_name`,
  `title_activity_main`, `appName`, `CFBundleDisplayName`), the page title and web manifest, the
  welcome sheet, Settings (Share / Rate Brain Games, About), the skills caption, backup errors, the
  reminder note, share texts and cards ("Brain Games Daily · 14 Dec"), the challenge page, privacy and
  credits pages, the splash screens, the feature graphic and the listing (title "Brain Games"). Where
  this spec writes "Thinkbloom" in a user-facing string, read "Brain Games"; where it wrote
  "Thinkbloom: brain games for …" the text is now "Brain Games: puzzles for …" so the words do not
  repeat. Unchanged on purpose, so saves and installs carry over: the application id
  `com.thinkbloom.braingames`, `window.__tilebloom`, the storage keys, the service-worker cache name,
  file names (`thinkbloom-backup.txt`, the share PNG, the build outputs) and the challenge host
  placeholder. Older design docs keep the old name as history.

## 5.1 changes

Feedback on 5.0: with Relaxed as the default most rounds had no clock and the games felt too easy.
5.1 puts a clock in every game and makes the early levels harder.

**Timed by default.** `migrateV51` runs once per save (flag `data.v3.clock51`). It sets
`prefs.clock = 'on'` for everyone, Relaxed players included. The first-run "Relaxed?" question, the
"Try Timed" banner and the pause-sheet style switch are gone. The only way to turn the clock off is
the **No timer** switch in Settings. It is off by default, worded as an accessibility option
("turns off the clock in every game, for anyone who needs more time"), and stored as
`prefs.clock = 'off'`. `data.schema` stays 2.

**A clock everywhere.** All 15 games, Today's five and challenge rounds are timed unless No timer is
on. A challenge's `m=r` no longer turns the clock off. Practice rounds stay untimed. When the clock
reaches zero, the round ends through the existing fail flow: a heart is lost, the round counts as a
fail for the pace, and the retry offer is shown. Letter Lock is timed at every level (levels 1–3:
210→200 s; 4–24: 190→160 s; then down to 120→90 s at 150–200; bosses × 0.8). The daily word has a
whole-puzzle clock of 300 s.

**The HUD clock.** The clock has its own row under hearts and progress: a clock icon, the bar and
large digits (28 px × text size, capped at 9vw), shown as "2:29" or "42 s". In games without hearts,
"4 of 12" moves into this row, so the HUD has no extra row. Close to zero (10 s or less when the
budget is at least 20 s, otherwise the last third), four things change together:
- the digits read "8 s left";
- the icon becomes a warning triangle;
- the bar is striped and ringed;
- the colour turns red.

None of these animates forever, so a paused screen stays idle for the device suite. On portrait
screens up to 640 px high the HUD packs tighter and Sudoku's keys are 48 px high. This keeps 6×6
squares at 48 px at 320×568.

**The clock follows the pace.** `clockFactor(pace, k)` = k × (1 + 0.1 × min(fails in a row, 4)) ×
(0.92 after 2 wins in a row, 0.85 after 4), clamped to 0.85–1.6. `easeSpec` applies it to every
clock field (`deadlineMs`, `limit`, `timeMs`, `perLetterMs`, `recallMs` and the per-round and
per-trial clocks).

**Harder from level 1.** Level n plays effective level e = n + shift + 8 (`HEAD = 8`, `E_MAX = 208`),
so level 1 is roughly the old level 9. Below level 1 the head start fades out: b 0…7 gives e 9, 8,
7, 6, 4, 3, 2, 1, which leaves the floor (`build(1, -7)`) as before. Tables keyed on e run to
`E_MAX`, so levels 193–200 still get harder. Number Chain and Glow Grid round their card times to
0.1 ms so the curve keeps falling to 200.

New tables for the 5.0 games (e = effective level; clock in seconds):

| Game | Band | Content | Clock |
|---|---|---|---|
| Number Forge | e < 9 | 4 tiles, 2 joins, + − | 50 per board, 3 boards |
| | 9–24 | 5 tiles, 3 joins, + − ×, × required (no + − solution), targets 20–60→99 | 55→50 per board, 3 boards |
| | 25–49 | 5 tiles (one of 25/50), 3 joins, all signs, 30–200 | 65→55 per board, 2 boards |
| | 50–99 | 50–300, 3 then 4 joins | 70→60 per board, 2 boards |
| | 100–149 | 6 tiles | 100→85, 1 board |
| | 150–208 | 6 tiles, every tile used | 95→75 |
| Mini Sudoku | e < 9 | 4×4, 2 puzzles, 8→7 givens | 100 |
| | 9–20 | 4×4, 2 puzzles, 6→5 givens, hidden singles | 80→70 |
| | 21–49 | 6×6, 17→14 givens | 240→200 |
| | 50–99 | 14→12 givens, ≥ 4 hidden singles | 220→180 |
| | 100–149 | 11→10 givens, pairs, diagonals | 190→160 |
| | 150–208 | 10→9 givens | 160→140 |
| One Path | e < 9 | 4×4, 2 boards, 5 numbers | 90 |
| | 9–16 | 5×5, 2 boards, 6→5 numbers | 100→90 |
| | 17–24 | 5×5, 1 board, 5→4 numbers, 0→2 walls | 55→50 |
| | 25–49 | 4 numbers, 3→5 walls | 60→50 |
| | 50–99 | 6×6, 6→5 numbers, 4→6 walls | 110→90 |
| | 100–149 | 4 numbers, 6→8 walls | 100→85 |
| | 150–208 | 3 numbers, 8→10 walls | 90→75 |
| Missing Piece | tiers 1–6 | per grid | 25, 22→20, 20→18, 18→16, 17→15, 16→14 |

Bosses:
- Mini Sudoku: one given fewer (a 4×4 boss keeps two puzzles). A boss already at the givens floor
  gets a 10% shorter clock instead.
- Number Forge: needs e ≥ 9. From b 3 below level 1, × is no longer required.
- Number Forge's clock restarts on each board. A pass needs every board inside its own clock.
  Stars use the mean share of time left.

Level 1 now:

| Game | Level 1 | Clock |
|---|---|---|
| Spin Hunt | 15 numbers, counter-turning rings | 37 s |
| Glow Grid | 5×5, 6 lit, one decoy | 6.9 s recall |
| Letter Lock | 5 letters, 6 guesses, no hint | 181 s |
| Math Rush | + − × ÷ | 5.0 s a question |
| Mini Sudoku | two 4×4s, 6 givens | 80 s |
| Letter Drift | 6 words | 12.7 s a word |
| Ink Clash | 3 colours | 2.6 s a card |
| One Path | two 5×5 boards, 6 numbers | 100 s |
| Number Forge | 5 tiles, 3 joins, × needed, targets 20–60 | 55 s a board |
| Stepping Stones | 7 stones | 5 s recall |
| Missing Piece | tier 2, 6 options | 21.8 s a grid |
| Odd Bloom | 4×4 | 6.0 s a board |
| Number Chain | 4 steps, 1.67 s cards | 5 s |
| Twin Turn | tier 2 | 7.8 s |
| Next Up | tier 2 | 12.2 s |

**Fair clocks.** `tests/clock-budget.test.js` covers levels 1–200 at shifts −7, 0 and +5 and two
weeks of dailies. It checks that each budget, at the tightest pace factor 0.85, still meets a
per-step minimum:

| Game | Minimum |
|---|---|
| Spin Hunt | 1.25 s a number |
| Glow Grid | 0.8 s a lit cell |
| Letter Lock | 2 s a letter over every guess |
| Math Rush | 2.5 s a question |
| Mini Sudoku | 2.5 s an empty square |
| Letter Drift | 1.5 s a letter |
| Ink Clash | 1.4 s a card |
| One Path | 1.5 s a square |
| Number Forge | 10 s a join |
| Stepping Stones | 1 s a stone |
| Missing Piece | 11 s a grid |
| Odd Bloom | 2.5 s a board |
| Number Chain | 3 s an answer |
| Twin Turn | 3.5 s a question |
| Next Up | 6 s a question |

The generators' own tests still check that every puzzle is solvable. `AVG_SECONDS` is re-measured
with `tools/time-estimate.mjs`, which now counts Forge's clock per board.

## 5.2 changes

5.2 follows `DESIGN-v5.2.md`; its Implementation notes list every choice made on the way. In short:

- **Glow Grid**: no decoys at any level; the clock-scale bug is fixed (level 1 recall 8.0 s in every
  case); the difficulty moves to a shorter flash, more lit tiles and the 6×6 grid from level 17;
  every round ends with a review of right (✓), missed (!) and wrong (✕) tiles, none amber.
- **Words**: spare days, Brain score, Today's 5 puzzles, Mistakes, Adjust to me, Play without a
  clock; no zone or rank names; daily puzzles go by their games' names.
- **Screens**: one primary button on Today with a label table and no stage row; two locked rows on
  Games; four rows on Me and one My scores screen; a two-line level map reached from results → More;
  a first play that is the how-to and then Play; four pause buttons; More holding Share; a goal
  sheet with one button and a separate reminder question; one sheet at a time; Settings in one card
  with More settings.
- **Release**: 5.2.0, Android versionCode 4, iOS build 4, cache `tilebloom-v23`. `data.schema` stays
  2 and new state stays under `data.v3`; `body.className` stays `theme-<id>`.
