# Tilebloom v3 design spec

Status: ready to implement. Builds on `docs/DESIGN-v2.md`, which stays the authority for game
rules, the difficulty curve, stars, XP, Focus Score, streaks and the workout. v3 changes how the
app looks, how progress is framed, and adds the product layer around the games. Where this
document and v2 disagree, v3 wins. Audit evidence is in `docs/AUDIT-v3.md` (finding ids such as
B1, T5, W2, H6 refer to it).

Constants marked *tunable* live in a `TUNING` object in the module that owns them.

## 0. Summary

| Area | v3 decision |
|---|---|
| Look | "Dusk garden": dark glass surfaces over the theme gradient, one type scale, SVG icons everywhere, a tab bar, real tablet and landscape layouts. |
| Progress | Every mode gets a finite campaign, then endless play. 3,300 levels in 330 stages across the app. |
| Time | About 24 hours for the six focus campaigns, about 320 hours for Mahjong, about 12 hours for Zen Hunt. Shown honestly in the Journey screen. |
| Wins | Sequenced results (stars, score, XP fill, level-up, unlock), stage and campaign celebrations. Never a blocking overlay inside the play loop. |
| Habit | Daily quests, a weekly goal, achievements, an opt-in reminder. No fake urgency, no loss framing, no purchases, no loot boxes. |
| Store | Native in-app review at good moments, with caps. "Rate Tilebloom" in settings opens the listing. |
| Trust | Backup code, share card, text size, high contrast, reduced motion, what's-new card. |

Copy rules from v2 §1 still apply (no IQ, medical or percentile claims; the Focus Score caption
stays "Reflects your play in Tilebloom only.").

**Hard constraints that shape the design** (from the existing tests):

1. `document.body.className` must stay exactly `theme-<id>` or `theme-<id> reduce-motion`. New
   display settings go on `<html>` as data attributes (`data-text`, `data-contrast`).
2. `data.schema` stays `2`. All new state lives under `data.v3` (section 9).
3. `#btn-play` must end at or above y = 658 on a 320×658 screen with a fresh save.
4. Nothing may cover `#r-next`, `#wd-home`, `#intro-start` or the Mahjong modal buttons when their
   screen appears. Celebrations are inline or `pointer-events: none`.
5. A save of `{ "tutorialDone": true }` must open straight on the hub with no overlay.
6. All ids and classes listed in section 10 keep their meaning.

---

## 1. Visual system

### 1.1 Colour tokens

Themes keep overriding only `--bg1, --bg2, --accent, --accent-ink, --side, --side2, --tile`.
Everything else derives from the tokens below, defined once in `:root`.

```css
/* surfaces: dark glass, so text contrast no longer depends on the theme (fixes B5) */
--glass-1: rgba(6, 14, 11, .30);     /* cards */
--glass-2: rgba(6, 14, 11, .44);     /* inset wells inside cards, slot pills, stat cells */
--glass-3: rgba(255, 255, 255, .12); /* tonal buttons, chips (sit on glass-1 only) */
--sheet:   #14201b;                  /* modal, pause, onboarding: opaque */
--stroke:  rgba(255, 255, 255, .14);
--stroke-strong: rgba(255, 255, 255, .28);
--ink: #fff;  --muted: rgba(255, 255, 255, .78);  --faint: rgba(255, 255, 255, .56);
--good: #3ddc97;  --bad: #ff6b6b;  --warn: #ffd166;  --star: #ffd76a;  --star-off: rgba(255,255,255,.22);
--sk-attention: #6fd3ff; --sk-memory: #c4a5ff; --sk-speed: #ffc266; --sk-flex: #ff9cc7; --sk-logic: #5fe3ab;
--paper: var(--tile);  --paper-ink: #2b2b2b;
/* aliases so v2 CSS keeps working */
--panel: var(--glass-1); --surface: var(--glass-1); --surface-2: var(--glass-3);
```

Rules:

- `body` gets a second background layer `linear-gradient(rgba(0,0,0,.16), rgba(0,0,0,.16))` over
  the theme gradient, so text placed directly on the background (section titles, top bars) also
  holds contrast on Sakura, Sunset and Gold.
- `--sheet` is per theme: `color-mix(in srgb, var(--bg1) 70%, #000)` with the static fallback
  `#14201b` declared first (old WebViews ignore `color-mix`).
- Body text is always `--ink` or `--muted`. Skill colours are used for icons, bars, rings and the
  4 px accent edge only, never for text smaller than 16 px. A skill tag is white text beside a
  coloured icon.
- **Contrast targets (unit-tested, section 12):** `--ink` on `--glass-1` ≥ 4.5:1 and `--muted`
  on `--glass-1` ≥ 3.5:1 at the top (`--bg2`) and bottom (`--bg1`) of all eight themes; skill
  colours on `--glass-2` ≥ 3:1.
- High contrast (`html[data-contrast="high"]`): `--glass-1: rgba(0,0,0,.62)`, `--muted: #fff`,
  `--stroke: rgba(255,255,255,.5)`, focus rings 3 px, locked items get a lock icon and a dashed
  outline instead of reduced opacity.

### 1.2 Type

System font stack as today. All sizes are multiplied by `--fs` (text-size setting: S 0.92,
M 1, L 1.12, XL 1.25, set by `html[data-text]`). Write sizes as `calc(16px * var(--fs))`.

| Token | Size / line / weight | Use |
|---|---|---|
| `.t-display` | 44 / 48 / 800, tabular | scores, Focus Score, streak count |
| `.t-title` | 28 / 32 / 800, −0.01em | screen and card titles on results, intro |
| `.t-h2` | 20 / 24 / 800 | card titles |
| `.t-body` | 16 / 22 / 600 | rules, list rows |
| `.t-label` | 14 / 18 / 700 | buttons (secondary), chips, tab labels 12/14 |
| `.t-small` | 13 / 18 / 600, `--muted` | meta lines |
| `.t-micro` | 11 / 14 / 800, uppercase, +0.06em, `--muted` | section titles, tags |

The v2 classes `.display, .h1, .h2, .small, .micro` stay as aliases. At XL text, cards may grow;
nothing may clip (acceptance: no element with `scrollWidth > clientWidth` on hub, intro, results
at 320×568 with `data-text="xl"`).

### 1.3 Space, radius, elevation

```css
--sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 32px; --sp-7: 48px;
--r-sm: 10px; --r-md: 16px; --r-lg: 24px; --r-pill: 999px;
--e-1: inset 0 0 0 1px var(--stroke);                               /* resting card */
--e-2: inset 0 0 0 1px var(--stroke), 0 8px 24px rgba(0,0,0,.28);   /* hero card, tab bar */
--e-3: 0 20px 50px rgba(0,0,0,.45);                                 /* sheets */
--e-press: 0 4px 0 rgba(0,0,0,.28);                                 /* primary button */
--tap: 48px;                                                        /* minimum target */
--gutter: 16px;                                                     /* 12px under 360 px wide */
--safe-l: env(safe-area-inset-left, 0px); --safe-r: env(safe-area-inset-right, 0px);
```

Every interactive element is at least 44×44 CSS px; primary actions 52 px high; icon buttons
44×44 (remove `.icon-btn.sm` 40 px; fixes T1, T2). Controls closer than 8 px apart are not allowed.

Components (class → look):

| Class | Look |
|---|---|
| `.card2` | `--glass-1`, `--r-lg`, `--e-1`, padding 16. `backdrop-filter: blur(10px)` only when `@supports`; never on more than 3 elements per screen. |
| `.card2.hero` | `--e-2` plus a 1 px `--accent` stroke at 55% and a soft radial accent glow in the top-right corner (CSS gradient, no image). |
| `.well` | `--glass-2`, `--r-md`. Slot pills, stat cells, rule rows. |
| `.btn.primary` | `--accent` fill, `--accent-ink` text, `--e-press`; pressed = translateY(2px) and shadow 2 px. One per screen. |
| `.btn.tonal` / `.chip` | `--glass-3`, 1 px `--stroke`. |
| `.btn.ghost` | text only, `--muted`. |
| `.sheet` | opaque `--sheet`, `--r-lg`, `--e-3`, white text. Replaces the cream `.card` in `#modal` (fixes H1). `max-height: calc(100% - 32px - var(--safe-top) - var(--safe-bottom)); overflow-y: auto` (fixes B2). Buttons inside use the normal `.btn` styles. |
| `.switch` | `input[type=checkbox]` restyled with `appearance: none`: 52×32 track, 26 px thumb, `--accent` when on. The input stays the clickable element (tests call `.check()` on it). |
| `.ring` | SVG progress ring (level ring, campaign ring, quest ring). |

### 1.4 Icons

Inline SVG from `icons.js` only. Emoji and text glyphs are removed from buttons (‹ ↻ ⇄ 💡 ↶ ⊕ 🔍
☀ 🔒 🎁 🏆 ▸ ▾). New icons to add: `home, path, trophy, share, bell, shuffle, bulb, undo, zoomIn,
zoomOut, search, restart, close, chevronR, chevronD, crown, calendar, copy, download, upload, info,
sparkle, target, sun, flag, infinity, textSize, contrast, starOutline`. Button text stays in the
DOM where tests read it (for example `#btn-daily` still contains "Daily", and the BOSS label stays
text).

### 1.5 Motion

| Token | Value | Use |
|---|---|---|
| `--t-fast` | 120 ms | press, toggle, colour |
| `--t-base` | 200 ms | screen enter, chips, sheet |
| `--t-slow` | 320 ms | card reveal, path scroll |
| `--t-fill` | 600 ms | bars and rings |
| `--ease` | `cubic-bezier(.2,.8,.2,1)` | default |
| `--spring` | `cubic-bezier(.3,1.6,.6,1)` | pops (stars, badges, node unlock) |

- Screen change: 200 ms fade plus 12 px rise (as v2). Tab switches: fade only.
- Lists and grids stagger their children by 30 ms, capped at 8 items.
- Nothing loops forever except the current-level node (2 s gentle bob) and the timer warning pulse.
- Celebrations are the only motion over 600 ms and all are skippable by tapping anywhere on the
  card (adds `.skip`, which jumps every animation to its end state).
- **Reduced motion** (`body.reduce-motion` or the media query): no translate, scale, rotate, bob,
  stagger or confetti. Fades up to 120 ms remain. Counters and bars show their final value at
  once. Star reveals become a simple fade. Sound and haptics still play.
- Confetti: keep `confetti()`, cap at 60 pieces, use theme accent plus the five skill colours.
  Add `burst(el)`: 14 small sparks from an element's centre (used for a star, a badge, a path
  node). Both render in `#confetti` (`pointer-events: none`).

### 1.6 Sound and haptics

New entries in `audio.js` (same synth): `tabTick` (soft click for tabs and chips), `count`
(very quiet tick used at most 8 times during a score count-up), `fill` (rising sweep for the XP
bar, 600 ms), `stage` (4-note arpeggio for a stage clear), `campaign` (8-note fanfare),
`badge` (two-note chime), `quest` (single bell). Haptics: `light` for tab and chip presses,
`medium` per star, `success` for level-up, stage, badge; nothing on screen changes alone.
Sound and Vibration switches stay; add nothing else here.

---

## 2. Responsive system

### 2.1 Size classes

Set by CSS media queries only (no JS layout):

| Class | Query | Devices from the audit |
|---|---|---|
| `xs` | width < 360 | 320×568 |
| `phone` | width 360–599, portrait | 360×640, 375×667, 390×844, 412×915, 430×932 |
| `land` | `(orientation: landscape) and (max-height: 560px)` | 640×360, 844×390 |
| `tablet` | width ≥ 600 and not `land` | 768×1024 |
| `wide` | width ≥ 960 and not `land` | 1024×1366, tablets in landscape |

`short` (`max-height: 620px`, portrait) is an extra flag for 320×568 and 360×640: tighter
vertical padding, icon sizes down one step.

### 2.2 Safe areas (fixes B8)

```css
.screen { padding: var(--safe-top) var(--safe-r) var(--safe-bottom) var(--safe-l); }
```

The tab bar adds `--safe-bottom` to its height; the rail adds `--safe-l` to its width. `#modal`,
`#onboard`, `#toast` and `#toasts` respect all four insets. `viewport-fit=cover` is already set.

### 2.3 Navigation chrome

`#tabbar` (new, a child of `<body>`, shown only on the four top-level screens `home, journey,
trophies, stats`):

| Tab | id | Screen |
|---|---|---|
| Home | `#tab-home` | `home` |
| Journey | `#tab-journey` | `journey` (new) |
| Trophies | `#tab-trophies` | `trophies` (new), with a dot when a badge is new |
| Progress | `#btn-stats` (existing id, moved here) | `stats` |

- `phone`, `xs`, `tablet`: bottom bar, 60 px plus safe area, icon over 12 px label, opaque
  `--sheet` at 92% with `--e-2`. Scroll containers of the four screens add 76 px bottom padding.
- `land`, `wide`: left rail, 72 px (`land`) or 88 px (`wide`) plus `--safe-l`; the four screens
  get the matching left padding. Icons 28 px with labels on `wide`, icons only on `land`.
- The active tab has `aria-current="page"`, an accent pill behind the icon and bold label.
- `#btn-settings` stays a 44 px gear in the hub header (and is repeated in the header of the
  other three top-level screens with class `.to-settings`).
- Back/Escape from `journey`, `trophies`, `stats` goes to `home` (existing rule).

### 2.4 Layout rules per screen

| Screen | `xs` / `phone` | `land` | `tablet` | `wide` |
|---|---|---|---|---|
| Hub | one column, max 520 | rail + 2 columns (Today left; Mahjong, quests right), games grid 3 across below | 2 columns in a 720 max container: left Today + quests + Focus strip, right Mahjong + games (2 across) + Unwind | rail + 2 columns in a 1040 max container, games 3 across |
| Journey | one column of campaign cards | rail + 2 columns | 2 columns | 3 columns |
| Level map | path, 5 nodes per row, node 52–64 px | path, 10 per row | path, 5 per row, node 72 px, container 640 | 10 per row, container 900 |
| Intro, results, workout complete, pause | one card, max 480, vertically centred; the primary button is always visible without scrolling (the card body scrolls, the action row is sticky at the bottom of the card) | **two columns** inside one card: summary left, actions right (fixes B3, B4) | one card max 560 with a two-column body (stats beside XP) | same as tablet |
| Play | HUD on top, stage below | HUD column 168 px + `--safe-l`, stage right (v2) | HUD max 720 centred; stage content max 600 and **vertically centred** (fixes W2, W3, W4) | same as tablet |
| Mahjong, Zen | bars top and bottom | toolbar in a right column for both `#game` and `#hunt` (fixes L3) | as phone, bars max 720 centred | as tablet |
| Stats, trophies, settings, boards | one column | rail + 2 columns | 2 columns of cards, container 720 | rail + 3 columns (settings stays 1 column, max 640) |
| Modal sheet | width min(360, 100% − 32) | width min(520, 100% − 32), body scrolls | 420 | 420 |

Game-stage rules (CSS only, in each game's stylesheet):

- Trial games: on `tablet` and `wide` the stimulus and pad form one centred group, max width
  560, with a 32 px gap; the pad is no longer pinned to the bottom. On `phone` the pad stays at
  the bottom and the stimulus is centred in the remaining space with a max top gap of 96 px (H13).
- Spin Hunt: board centred on both axes at every size; max side 600.
- Glow Grid: 8 px minimum margin around the grid in `land` (fixes L2).
- The measured minimums in `AUDIT-v3.md` §5 are the floor: no target may get smaller.

### 2.5 Zen Hunt and Mahjong sizing

- Zen Hunt (fixes T5): if a fitted cell would be under 30 px wide, the board opens zoomed so
  cells are 38 px and the wrap scrolls both ways; the Zoom button toggles between "fit" and
  38 px. "Reveal" scrolls the target into view (existing). Level 1 on every audited viewport
  stays unzoomed (cells ≥ 32 px), which the existing fit test requires.
- Mahjong: unchanged rule (Zoom offered under 38 px). The zoom state is remembered for the
  board (`G.zoomed` is saved with `data.saved`).
- Toast: `#toast` moves to the top (`top: calc(var(--safe-top) + 64px)`) on `game, hunt, play`,
  and above the tab bar on tabbed screens (fixes H15).

---

## 3. Screens

Element ids in **bold** are new. Existing ids keep their roles.

### 3.1 Hub (`#home`)

Order on a phone (heights are budgets at 320 px width, fresh save):

1. **Header** `#hub-head`, 56 px: level ring `#hub-level` (48 px, number `#hub-plv`, arc
   `#hub-ring`); `#hub-rank` with **`#hub-xp`** "120 / 240 XP" under it; streak chip
   `#hub-streak` (flame + `#hub-streak-n`, 44 px high, tap opens stats); `#btn-settings`.
   `#hub-next` moves out of the header (H9) into the Today card footer.
2. **Today card** `#workout-card.card2.hero`, ≤ 340 px (on `short` screens the week row and the
   footer share one line to save 32 px):
   - Row 1: title "Today's Focus Workout", meta `#wk-meta` "3 games · about 4 min".
   - Row 2: `.wk-slots` as a **mini path**: three 56 px circular slot nodes `#wk-slot-0..2`
     joined by a line that fills with `--accent` as slots complete. A node shows the game icon;
     when done, a check badge and the stars under it. The game name sits under each node.
   - Row 3: **`#wk-week`**: seven 20 px day dots, Monday to Sunday, for the current week
     (done = filled check, rain check = snowflake, today = ring), followed by the weekly goal text
     **`#wk-goal`** "Weekly goal 3 / 5".
   - Row 4: `#wk-line` (same strings as v2; the "New here?" line shows only when
     `v3.sessions === 0`, fixing B6) and `#btn-workout`.
   - Footer: `#hub-next` as a full-width line with a small lock icon and a thin progress bar of
     XP toward that unlock: "Next: Ink Clash at level 2".
3. **Mahjong card** `#mahjong-card`, ≤ 176 px: `.mj-art`; title; `#mj-meta` "Bamboo Grove · 1 of
   2,000"; a thin chapter bar **`#mj-bar`** (levels done in the chapter / 20); `#btn-continue`,
   `#btn-play` (same visibility and primary/tonal rules as v2); chips `#btn-levels`,
   `#btn-boards`, `#btn-daily` at 44 px.
   Budget check for constraint 3: 56 + 12 + 340 + 12 + (16 + 50 + 10 + 8 + 10 + 52) = 566 px
   to the bottom of `#btn-play`, which clears the 598 px line where the tab bar starts on a
   320×658 screen. Treat 598 as the hard limit when tuning paddings.
4. **Daily quests** **`#quests`**: title "Today's quests" with a small ring "1 / 3"; three rows
   **`#quest-0..2`**, each a `.well` with an icon, the quest text, a progress label ("4 / 6") and
   a check when complete. A completed quest shows "+25 XP". See 6.3.
5. **Focus strip** `#hub-focus` (unchanged content: `#hub-focus-n`, `#hub-focus-bars`,
   `#hub-focus-cap`), one row, tap opens stats. For a new player the bars are replaced by the
   line "Play a workout to set your Focus Score." (H12).
6. **Focus games** `#game-grid`: `.gcard#card-<id>` redesigned (H3):
   - top row: 40 px icon in a skill-coloured circle, and a 36 px **campaign ring** on the right
     with the percentage of the 200-level campaign cleared;
   - name; white skill tag with the small skill icon;
   - "Level 34 · Stage 4 Leaf" (`.gc-level`);
   - a star line "★ 93 / 600".
   - Locked: lock icon in the circle, "Unlocks at player level 3", and a thin bar of XP progress
     toward that level. Still `aria-disabled="true"`, still toasts "Unlocks at player level 3".
   - After the campaign: ring replaced by a crown, line reads "Endless · Level 214".
7. **Unwind** `#unwind` with `#btn-hunt` ("Zen Hunt · Level N of 100 · No timer").
8. **What's new card** **`#whatsnew`** (only for a returning player after an update, section 8.6),
   placed above the Today card.

The hub scrolls; the header scrolls with it. The tab bar is fixed.

### 3.2 Journey (`#journey`, new)

The answer to "how big is this?" in the product. `#journey-list` contains:

- A summary card **`#journey-total`**: "1,284 of 3,300 levels · 128 of 330 stages" with one
  segmented bar (one segment per campaign, skill coloured), and the line "A full journey is
  about 360 hours of play. Take your time." (numbers from section 4 and 5, constants in
  `campaigns.js`).
- One card per campaign **`#jc-<id>`** for `mahjong, spin, glow, sum, ink, odd, nextup, zen`:
  icon, name, "Level 34 of 200 · Stage 4 of 20: Leaf", a progress bar, stars "93 / 600", an
  estimate "about 3 h left" (remaining levels × the per-level average in section 5, rounded to
  the nearest half hour above 2 h, to 10 minutes below), and a button "Open map" (focus games →
  `gmap`, Mahjong → `levels`, Zen → starts the current hunt). Completed campaigns show a crown
  and "Complete · playing endless".
- Locked games show their unlock condition and no estimate.

### 3.3 Level map (`#gmap`, and `#levels` for Mahjong)

A vertical **path** replaces the accordion (H5). Both maps share one renderer.

- The list is a sequence of **stage sections**. Focus games: `section.stage[data-gstage="k"]`
  (k from 0, same attribute the tests use). Mahjong: `section.stage[data-chapter="c"]` per
  chapter of 20 levels (two rows of 10 on wide layouts, four rows of 5 on phones).
- Stage header: stage number and name ("Stage 4 · Leaf"), level range, stars "★ 8 / 30", and a
  state chip: `Complete` (check), `Perfect` (crown, 30/30), `Current`, or `Locked` (lock icon).
- Nodes: `button.lvl[data-glevel="n"]` (Mahjong: `[data-level="n"]`) as 52–72 px circles laid
  out as a **serpentine**: rows of 5 that alternate direction, joined by an SVG connector drawn
  behind the nodes (`.path-line`; the part up to the current level is `--accent`, the rest
  `--stroke`). Classes stay `done / current / locked / boss`; content stays `<b>n</b><small>…</small>`
  with `★` characters for done levels (★★☆ format unchanged) and the text `BOSS` (Mahjong) or
  `Boss` (focus games) for an uncleared boss. Locked nodes are `disabled`.
- Boss nodes are 1.25× size with a crown above; the current node bobs and carries a "Play" tag
  (Mahjong keeps the text `PLAY`).
- A **stage gate** sits between sections: a small plaque with the next stage name; locked gates
  show the lock.
- Which stages render: all stages up to the current one, plus the next locked stage in full
  (so `[data-gstage="1"]` exists for a player on level 2), plus collapsed one-line plaques for
  the remaining stages up to the campaign end ("Stage 6 · Bud … Stage 20 · Master's Garden"), and
  a final **finish plaque** `#gmap-finish` "Level 200 · Campaign complete" with a flag. Past the
  campaign the map adds an "Endless" section in the same style, 10 levels at a time.
- Completed stages before the previous one are collapsed to their header by default; tapping a
  header toggles it. Opening the map scrolls the current node to the vertical centre
  (`scrollIntoView({ block: 'center' })`, instant under reduced motion).
- Header of the screen: `#gmap-title` "Spin Hunt levels", and under it a campaign strip
  **`#gmap-campaign`**: "34 of 200 · Stage 4 of 20 · about 3 h left" with a bar.
- Mahjong map (`#levels`): same renderer. The existing first line becomes the campaign strip
  ("36 of 2,000 · Chapter 2 of 100 · Journey I of V"). Chapters are grouped under five Journey
  headings (20 chapters each). `openChapter` behaviour is kept: the current chapter is open,
  others collapsed, locked chapters cannot open. At least the current chapter plus four more
  chapter headers are shown (as today), then one plaque per remaining Journey.
- Tapping a done or current node behaves as today (focus → intro; Mahjong → start, with the
  saved-game confirmation).

### 3.4 Intro (`#intro`)

Card layout, top to bottom: workout strip `#intro-wk` (as a pill with three dots); a 72 px icon
badge (`#intro-icon` in a skill-coloured disc with a soft glow); white skill tag `#intro-skill`;
`#intro-level` "Level 34" with Boss/Breather badge and under it **`#intro-stage`** "Stage 4 · Leaf ·
4 of 10" with ten small dots for the stage; `#intro-new` (accent-outlined callout with the
sparkle icon); `#intro-rules`; a two-cell row: `#intro-best` ("Best 1,240" with stars) and
`#intro-goal` (target icon + goal); sticky action row with `#intro-start`.

- After a game has been played 3 times (`games[id].plays ≥ 3`) the rules collapse into one row
  "How to play" that expands on tap; `#intro-new`, when present, is always open (H7).
- First ever intro of a game shows a small looping **preview** above the rules (`.intro-demo`,
  a 160×100 CSS/SVG vignette per game drawn by the game module: optional `demo(el)` on the game
  object; a static frame under reduced motion). COULD priority; the layout works without it.

### 3.5 Play HUD (`#play`)

Same ids, tidier grouping:

```
[‖ p-pause]      Find 8  (p-prompt)             1,240 (p-score)
♥♥♥ (p-lives)  [======= p-timer =======]  4/20 (p-progress)
```

- Row 1: pause (44 px), prompt centred at 20/800 (the game title `#p-title` moves into the pause
  sheet and the Ready overlay; it stays in the DOM, visually hidden on `phone`, shown on `tablet`
  under the prompt), score right-aligned with a small `+N` floater on gains.
- Row 2: lives left, timer bar (12 px, rounded, with a moving highlight at the fill edge),
  progress right. Spin Hunt hides lives and the bar spans from the left edge.
- Timer colours and pulse as v2. Under 5 s the seconds also appear as a number in the bar's
  right end (helps colour-blind players; the bar must not be the only cue).
- A streak of 5+ correct answers shows a small chip **`#p-combo`** "×5" beside the score; it
  disappears on a slip. No sound beyond the existing rising pitch.
- Ready overlay `#p-ready`: game icon, `#p-ready-name`, "Level 34", a 3-2-1 dot fill over the
  same 1 s. Pause sheet `#pause` uses `.sheet` and adds the title and "Level 34 · Stage 4" above
  the three buttons.
- `tablet`/`wide`: `.hud` max width 720, centred.

### 3.6 Results (`#results`)

One card. All buttons are active from the first frame (constraint 4). Sequence for a pass
(times from the moment the screen shows; a tap on the card outside a button skips to the end):

| t (ms) | Step |
|---|---|
| 0 | `#r-title` fades in. Card background shows a soft accent glow at the top. |
| 150, 400, 650 | `#r-stars`: each earned star flies up 16 px, pops (`--spring`), `burst()`, `sfx.star(i)`, medium haptic. Unearned stars fade in as outlines. Stars are 48 px SVG `ICONS.star` inside the same `span` / `span.off` markup. |
| 900–1400 | `#r-score` counts from 0 to the score (ease-out). If `#r-best` applies, the "New best" ribbon slides in at 1400 with `burst()`. |
| 1400 | `#r-stats` cells fade in (staggered). |
| 1600–2200 | **XP**: `#r-xp-label` "+87 XP". `#r-xp-bar` fills from the fraction **before** this session to the new one (H6). On a level-up the bar fills to 100%, flashes, the level chip **`#r-level`** flips to the new number with a pop and `sfx.levelUp`, then the bar restarts from 0 to the new fraction. The label keeps the v2 text ("+87 XP · Level up! 14"). |
| 2200 | `#r-focus` (if changed): "Focus Score 212 ▲ 9" with the delta counting. |
| 2400 | `#r-unlock`: an **unlock tile** when something unlocked (icon of the game or a theme swatch, "Unlocked: Ink Clash", a tonal button "Try it" that opens that game's intro, or "Use theme" for themes). Otherwise the next-unlock line with its XP bar. |
| 2600 | **`#r-badges`**: chips for achievements earned by this session and quests completed ("Quest done · +25 XP"). Empty and hidden when none. |
| 2800 | **`#r-stage`**: only when the session cleared a boss for the first time: "Stage 4 · Leaf complete · ★ 24 / 30" with ten mini nodes; `sfx.stage`. On the last campaign level: "Campaign complete: 200 levels" with a crown, `sfx.campaign`, confetti, and the line "Endless mode is open. Levels keep getting faster." |

Confetti rules as v2 (3 stars, boss pass, new best, level-up, unlock) plus stage and campaign.

Fail state (softer, H6): title as v2 ("Time's up", "Out of lives"); no stars row; instead of a
big "0", a **progress ring** `#r-progress` showing how far the run got ("62%") with the score as
a small line under it; the tip box; XP line; primary "Try again"; "Home". No red anywhere on
this screen; the ring uses `--accent`.

Action row (sticky at the card bottom): `#r-next` (texts exactly as v2: "Next level", "Try
again", "Next: Glow Grid (2 of 3)", "Finish workout"), `#r-retry`, `#r-home`, and a 44 px icon
button **`#r-share`** (pass only; section 8.3).

On the campaign's last level, `#r-next` still reads "Next level" and opens level 201.

### 3.7 Workout complete (`#wdone`)

- A large flame badge with `#wd-streak` counting from the old to the new value (final text is
  the plain number), with the label "day streak" under it.
- **`#wd-week`**: this week's seven dots (same component as the hub), today's dot pops in.
- `#wd-slots` as three wells with icon, name, stars.
- `#wd-xp` with an XP bar that fills like results; `#wd-focus`; `#wd-milestone` as a ribbon.
- Rain-check line when one was earned today: "Rain check earned. It covers one missed day."
- **`#wd-goal`**: weekly goal progress ("4 of 5 workouts this week").
- `#wd-next` "New workout in 5 h 12 min", then a quiet row "While you're here:" with two tonal
  chips: "Mahjong Level N" and the first unfinished quest. These are suggestions, not required.
- **`#wd-remind`**: the reminder offer (section 8.2), shown at most twice ever.
- Actions: `#wd-home` "Done" (primary), **`#wd-share`** icon button.

### 3.8 Stats (`#stats`, tab label "Progress")

`#stats-v2` gains, in order: the Focus card (score, caption, level, XP bar); `#skill-bars`
(unchanged rows); the streak card with `#streak-cal` (still exactly 35 `.day` cells; a legend row
under it: check = workout, snowflake = rain check, ring = today); a **Records** card
**`#records`** (best streak, highest Focus Score, most stars in a day, best score per game,
fastest Mahjong board); a **Totals** card (levels cleared across all campaigns of 3,300, stars
earned, sessions played, days played); `#stats-games`. `#stats-list` (v1 tiles) stays below
under "Mahjong & Zen Hunt", with a 10 px gap before the best-time rows (B7). A new player sees
a friendly empty card "Your progress will grow here. Start with today's workout." with a button.

### 3.9 Trophies (`#trophies`, new)

Header: "Trophies" and "12 of 36". A grid `#trophy-grid` of `.trophy[data-ach="<id>"]` tiles
(3 across on phones, 4 on tablet, 6 on wide): a medal icon tinted by tier (bronze, silver, gold;
the tier is also a 1/2/3-notch shape on the medal so it does not rely on colour), the name, and
either the date earned or a progress bar with "7 / 30". Locked tiles are outlined, not hidden;
none are secret. Tapping a tile opens a sheet with the description. New badges have a dot until
seen.

### 3.10 Settings (`#settings`)

Grouped cards with section titles; each row ≥ 52 px; switches use `.switch` (T3):

| Group | Rows |
|---|---|
| Play | Sound (`data-set="sound"`), Vibration (`haptics`), Dim blocked tiles (`freeHighlight`), Corner numbers on tiles (`cornerIndex`) |
| Display | Theme: the `<select data-set="theme">` stays (styled, `max-width: 60%`, `text-overflow: ellipsis`; option labels shortened to "Lavender · locked" with the unlock rule shown as a hint line under the row, fixing B1) plus a row of eight theme swatches `#theme-swatches` that set the same value; Text size (`<select data-set="textSize">` S/M/L/XL); High contrast (`data-set="highContrast"`); Reduce motion (`reduceMotion`) |
| Reminders | Daily reminder switch `#remind-on`, time `<input type="time" id="remind-time">` (section 8.2) |
| Your data | "Back up progress" `#btn-export`, "Restore from backup" `#btn-import` (section 8.4) |
| About | "Rate Tilebloom" `#btn-rate`, "Share Tilebloom" `#btn-share-app`, "What's new" `#btn-whatsnew`, "Replay the welcome tour" `#btn-tour`, Privacy policy (a 48 px row), version `#app-version` "3.0.0" |
| Danger zone | `#btn-reset`, separated by 24 px, outlined in `--bad` |

The about paragraph stays (same three sentences).

### 3.11 Mahjong and Zen Hunt chrome

No rule or layout-engine changes. Visual only: SVG icons in `.topbar` and `.toolbar` (labels
stay), `.tool` buttons become `.well` style 56 px high, the `.progress` bar matches the HUD timer
style, the win dialog uses `.sheet` with star SVGs in `#m-stars` (same `span` / `span.off`
markup), the chapter bar and reward lines restyled for dark. Body strings that tests read stay
verbatim: "Bamboo Grove · 1/20", "New theme unlocked: Lavender", "How to play", "Boss level 10",
the cheer titles, "Next: Level N", "Home". The Mahjong win dialog also gains a stage line on
levels divisible by 10 ("Stage 2 of Bamboo Grove complete") and a Journey line on levels
divisible by 400.

---

## 4. Finite campaigns

### 4.1 Lengths

A **stage** is 10 consecutive levels ending in a boss. This is already true for every mode
(focus bosses at every 10th level; Mahjong bosses at every 10th level).

| Campaign | Levels | Stages | Grouping | After the campaign |
|---|---|---|---|---|
| Mahjong Solitaire | 2,000 | 200 | 100 chapters of 20 levels (2 stages each), in 5 Journeys of 20 chapters (the chapter names repeat with II–V, as `chapterName()` already does) | endless (existing) |
| Spin Hunt | 200 | 20 | 20 named stages | endless |
| Glow Grid | 200 | 20 | same | endless |
| Sum Sprint | 200 | 20 | same | endless |
| Ink Clash | 200 | 20 | same | endless |
| Odd Bloom | 200 | 20 | same | endless |
| Next Up | 200 | 20 | same | endless |
| Zen Hunt | 100 | 10 | 10 stages | endless |
| **Total** | **3,300** | **330** | | |

Sub-totals to use in copy: **1,200 focus levels in 120 stages**; **2,000 Mahjong boards in 100
chapters**; **100 Zen Hunts**. Store and onboarding line: "3,300 levels across 8 game modes,
then endless play."

Why 200 for the focus games: every twist has appeared by level 98, the difficulty trend reaches
0.89 of its ceiling at level 200, and a 200-level campaign is 3 to 5 hours per game (section 5),
which a daily player finishes in a few months. Levels past 200 keep tightening time until 1,000
(`timeScale`), so endless play still gets harder. No level content changes: `build(level)` is
untouched, so existing saves keep their meaning.

### 4.2 Stage names (focus games and Zen Hunt)

Shared by all six focus games (index 0–19). Zen Hunt uses the first ten.

`Seed, Sprout, Shoot, Leaf, Stem, Bud, Bloom, Petal, Dew, Meadow, Grove, Orchard, Canopy, Brook,
Ridge, Summit, Aurora, Comet, Zenith, Master's Garden`

### 4.3 Rules

- Stage `k` (from 0) holds levels `10k + 1 … 10k + 10`. A stage is **complete** when its boss
  level has a star; **perfect** when all ten levels have 3 stars.
- A campaign is **complete** when its last level has been passed (`games[id].level > 200`,
  `data.level > 2000`, `data.hunt.level > 100`). The first time this happens the day is stored in
  `v3.campaignsDone[id]`.
- Player-facing level labels: "Level 34 of 200" inside the campaign; "Endless · Level 214" after.
- Nothing is locked by the campaign end; `#r-next` continues to level 201.
- Existing players who are already past a campaign end are marked complete on first v3 launch
  (no celebration replay; the badge is granted silently with today's date).

### 4.4 Pure module `www/js/campaigns.js`

```js
export const CAMPAIGNS = { mahjong: 2000, spin: 200, glow: 200, sum: 200, ink: 200, odd: 200, nextup: 200, zen: 100 };
export const STAGE = 10;
export const STAGE_NAMES = [ /* 20 names above */ ];
export const AVG_SECONDS = { mahjong: 583, spin: 65, glow: 86, sum: 85, ink: 51, odd: 59, nextup: 88, zen: 450 }; // section 5
export function totals()                       // → { levels: 3300, stages: 330, focusLevels: 1200, focusStages: 120 }
export function stageOf(level)                 // → 0-based stage index (level 1..10 → 0)
export function stageInfo(id, level)           // → { stage, name, first, last, inStage (1..10), stages, endless }
export function currentLevel(data, id)         // → next level to clear (mahjong: data.level, zen: data.hunt.level, else data.games[id].level)
export function clearedLevels(data, id)        // → min(currentLevel − 1, CAMPAIGNS[id])
export function campaignProgress(data, id)     // → { cleared, total, frac, stagesDone, stages, complete, stars, maxStars }
export function stageStars(data, id, stage)    // → { earned, max: 30, complete, perfect }
export function overall(data)                  // → { cleared, total: 3300, stagesDone, stages: 330, frac }
export function secondsLeft(data, id)          // → (total − cleared) × AVG_SECONDS[id]
export function formatLeft(seconds)            // → "about 3 h left" | "about 40 min left" | ""
```

Mahjong stage names: `"<chapter name> · part 1|2"`; `stageInfo('mahjong', n)` also returns
`{ chapter, chapterName, journey (1..5) }`. Stars for Mahjong come from `data.stars`; Zen Hunt
has no stored stars (use `maxStars: 0` and hide the star line).

---

## 5. Time to finish

### 5.1 Method

Scripted in `/tmp/claude-0/s/957216162682/scratchpad/fable-v3/time.mjs` (to be moved to
`tools/time-estimate.mjs` by WP6 so the numbers can be regenerated). For every level of every
campaign the real `build(level)` (or `buildLevel(n)` / `buildHunt(n)`) is run and a typical
player is modelled:

**Focus games, per level** `time = cleanRun + 12 s + (1/p − 1) × (failedRun + 8 s)`

- `cleanRun` from the level spec:
  - Spin Hunt: `(0.5 + 0.2·d) × limit` (a typical pass uses half to 70% of the clock).
  - Glow Grid: per round `showMs + 0.6 s + 0.75 s × cells + 0.7 s` (+0.5 s when the grid turns).
  - Trial games: `trials × ((0.35 + 0.25·d) × deadline + 0.4 s feedback)`.
- 12 s overhead per level: intro, the 1 s Ready, results. 8 s per retry (no intro).
- Pass chance per attempt `p = max(0.5, 0.95 − 0.35·d − 0.1 if boss)`: about 93% at level 1,
  falling to 50% in the late campaign, so late levels take two attempts on average.
- A failed run lasts 60% of a full run (Spin Hunt: the whole clock).

**Mahjong, per level** `time = pairs × (4 + 6·d) s × 1.08 + 15 s`

- `pairs` is the real tile count of the level's layout ÷ 2 (average 117 tiles; 79 in the first
  100 levels, 123 after level 1,000).
- 4 to 10 seconds per pair depending on difficulty `d` (search time grows with board size and
  the number of distinct faces). For comparison, the game's own 3-star par is 3.2 to 8 seconds
  per pair.
- 8% extra for restarts and stuck boards (every deal is solvable and Shuffle/Undo exist, so
  full restarts are rare), 15 s for the win dialog.

**Zen Hunt** `time = cells × 3.2 s + 10 s` (49 cells at level 1, 105–173 from level 9).

These are planning estimates, not measurements of real players. Expect ±30% between a fast and
a relaxed player. Revisit after launch if play-time data is ever collected (it is not today).

### 5.2 Results

| Campaign | Levels | Clean run (avg) | Time per level (avg, with retries and screens) | Campaign total |
|---|---|---|---|---|
| Spin Hunt | 200 | 27 s | 65 s | 3.6 h |
| Glow Grid | 200 | 53 s | 86 s | 4.8 h |
| Sum Sprint | 200 | 53 s | 85 s | 4.7 h |
| Ink Clash | 200 | 27 s | 51 s | 2.8 h |
| Odd Bloom | 200 | 33 s | 59 s | 3.3 h |
| Next Up | 200 | 55 s | 88 s | 4.9 h |
| **Six focus campaigns** | **1,200** | | **72 s** | **24 h** |
| Mahjong | 2,000 | | 9.7 min (4.8 min in levels 1–100; 8.4 in 101–500; 10.2 in 501–1,000; 10.5 after) | **about 320 h** (230 h at 3-star par pace) |
| Zen Hunt | 100 | | 7.5 min | 12.5 h |
| **Whole app** | **3,300** | | | **about 360 h** (range 270–450 h) |

Mahjong by part: levels 1–100 about 8 h; 101–500 about 56 h; 501–1,000 about 85 h;
1,001–2,000 about 175 h. Journey I (chapters 1–20, 400 levels) is about 50 h.

### 5.3 At a daily cadence

| Goal | 15 min a day | 30 min a day |
|---|---|---|
| One focus campaign (3–5 h) | 2 to 3 weeks | about 1 week |
| All six focus campaigns (24 h) | about 14 weeks (96 days) | about 7 weeks |
| Focus campaigns through the daily workout only (3 levels, about 4 min) | 400 days | |
| Mahjong Journey I (50 h) | about 200 days | about 100 days |
| All of Mahjong (320 h) | about 3.5 years | about 1.8 years |
| Everything (360 h) | about 4 years | about 2 years |

How to say it to players (Journey screen, store text): "3,300 levels. The six focus campaigns
take about a day of play in total. Mahjong is a long journey of 2,000 boards. Everything keeps
going in endless mode." Never present the total as a deadline.

---

## 6. Engagement features

Principles: reward showing up and finishing, not perfection; always show one next goal; never
take anything away; no countdown that pressures (the only timer shown outside a game is "New
workout in H h M min"); no purchase, ad, loot box or random reward anywhere.

### 6.1 Feature list and priority

| # | Feature | Priority | Section |
|---|---|---|---|
| F1 | Visual refresh, responsive layouts, safe areas, defect fixes | MUST | 1–3 |
| F2 | Finite campaigns, Journey screen, path level maps | MUST | 3.2, 3.3, 4 |
| F3 | Results celebration sequence, stage and campaign moments | MUST | 3.6 |
| F4 | First-run onboarding (3 cards) and a guided first game | MUST | 7 |
| F5 | Achievements and the Trophies screen | MUST | 6.2 |
| F6 | Daily quests | MUST | 6.3 |
| F7 | In-app review prompt and "Rate Tilebloom" | MUST | 8.1 |
| F8 | Accessibility: text size, high contrast, non-colour cues, reduced motion audit | MUST | 1.1, 1.2, 8.5 |
| F9 | Personal records and totals in Progress | SHOULD | 3.8 |
| F10 | Weekly goal | SHOULD | 6.4 |
| F11 | Opt-in daily reminder (local notification) | SHOULD | 8.2 |
| F12 | Share a result (text card) | SHOULD | 8.3 |
| F13 | Backup and restore by code | SHOULD | 8.4 |
| F14 | What's-new card after updates | SHOULD | 8.6 |
| F15 | Sound and haptic polish | SHOULD | 1.6 |
| F16 | Theme swatch picker | COULD | 3.10 |
| F17 | Intro preview vignette per game | COULD | 3.4 |
| F18 | Share as an image (canvas-rendered card) | COULD | 8.3 |
| F19 | iOS App Store review link (needs the App Store id) | COULD | 8.1 |

All MUST and SHOULD items fit one release with the packages in section 11. COULD items ship
only if their package finishes early.

### 6.2 Achievements (`www/js/achievements.js`, pure)

```js
export const ACHIEVEMENTS = [ { id, name, desc, tier: 1|2|3, group, target, value: (data) => number } ];
export function progressOf(data, id)   // → { value, target, done }
export function evaluate(data)         // → ids that are done and not yet in data.v3.ach
export function grant(data, day)       // → newly granted ids (writes data.v3.ach[id] = day)
```

`value(data)` reads only saved data, so badges are granted retroactively to existing players on
first launch (silently, without toasts, and the Trophies tab gets a dot).

| Group | id (target) | Name | Value |
|---|---|---|---|
| First steps | `first-clear` (1) | First Bloom | levels cleared in any campaign |
| | `first-workout` (1) | Warm-up | `v3.counters.workouts` |
| | `first-3star` (1) | Three for Three | `v3.counters.threeStar` |
| | `all-six` (6) | Well Rounded | focus games with `plays ≥ 1` |
| Stars | `stars-50`, `stars-250`, `stars-1000` | Star Gatherer I–III | all stars: focus `stars` + `data.stars` |
| Streak | `streak-3`, `streak-7`, `streak-30`, `streak-100` | Steady, One Week, One Month, Evergreen | `streak.best` |
| Workouts | `workouts-10`, `workouts-50`, `workouts-200` | Regular I–III | `v3.counters.workouts` |
| Stages | `stage-1`, `stages-10`, `stages-50`, `stages-150` | Stage Clear I–IV | completed stages, all campaigns |
| | `perfect-stage` (1), `perfect-10` (10) | Spotless, Immaculate | perfect stages (focus + Mahjong) |
| Bosses | `boss-10`, `boss-50` | Boss Tamer I–II | boss levels with a star |
| Campaigns | `campaign-1` (1), `campaign-6` (6) | Full Bloom, Master Gardener | completed focus campaigns |
| Mahjong | `mj-20`, `mj-100`, `mj-400`, `mj-1000`, `mj-2000` | First Chapter, Tile Hand, Journey I, Halfway There, Grand Master of Tiles | `data.level − 1` |
| Zen | `zen-10`, `zen-100` | Still Water, Deep Calm | `data.hunt.level − 1` |
| Level | `plv-10`, `plv-25`, `plv-40` | Bud, Garden, Grove | player level |
| Focus | `focus-250`, `focus-500`, `focus-750` | Focused I–III | Focus Score |
| Quests | `quests-10`, `quests-100` | Helpful Habit I–II | `v3.counters.questsDone` |

That is 37 badges. Tiers: the first of a series is bronze (1), middle silver (2), last gold (3);
singles are bronze except `campaign-6`, `mj-2000`, `streak-100` (gold). Badges are cosmetic: no
XP, so they cannot unbalance levels. A new badge shows a top toast (`#toasts .toast-badge`,
3 s, `pointer-events: none`), a chip in `#r-badges` when earned by a session, `sfx.badge`, and a
dot on the Trophies tab.

Migration of counters: `workouts` = number of `streak.days` entries equal to 1;
`threeStar` = count of 3-star entries across `games[*].stars` and `data.stars`.

### 6.3 Daily quests (`www/js/quests.js`, pure)

Three small goals per local day. They are easy on purpose: a workout plus a little free play
completes all three.

```js
export const QUEST_POOL = [
  { id: 'workout',  text: "Finish today's Focus Workout", target: 1, metric: 'workout' },
  { id: 'stars6',   text: 'Earn 6 stars',                 target: 6, metric: 'stars' },
  { id: 'three1',   text: 'Get a 3-star clear',           target: 1, metric: 'threeStar' },
  { id: 'clears3',  text: 'Clear 3 new levels',           target: 3, metric: 'clears' },
  { id: 'games3',   text: 'Play 3 different games',       target: 3, metric: 'games' },
  { id: 'mahjong1', text: 'Clear a Mahjong board',        target: 1, metric: 'mahjong' },
  { id: 'zen1',     text: 'Finish a Zen Hunt',            target: 1, metric: 'zen' },
];
export function plan(day)                 // → 3 quest ids: 'workout' first, then 2 from the rest by shuffle(mulberry32(hashString('quests-' + day)))
export function freshToday(day)           // → { day, stars: 0, clears: 0, threeStar: 0, sessions: 0, games: [], mahjong: 0, zen: 0, workout: false, paid: [false, false, false], bonus: false }
export function track(today, event)       // mutates counters from a session or workout event (section 9.3)
export function status(today)             // → [{ id, text, value, target, done, paid }] for plan(today.day)
export function claim(today)              // → { xp, newlyDone: [ids], allDone } and marks paid
```

- Rewards (*tunable*): 25 XP per quest, plus 50 XP when all three are done. Paid automatically
  when the quest completes (no "claim" tap, nothing to miss). XP is added with
  `progress.grantXp(data, n)` (new export; returns `{ levelUp, unlocked }`).
- `today` resets when the day changes (checked on hub render and on every event). Unfinished
  quests simply disappear; there is no penalty and no "you missed" copy.
- Feedback: a top toast "Quest done · +25 XP" (`sfx.quest`), a chip in `#r-badges` when it
  happens during a session, and the hub rows update. If quest XP causes a level-up, the toast
  adds "Level up! 4" and any unlock shows on the hub as the usual `#hub-next` change plus a toast.
- `mahjong` counts level, daily and free-board wins. `clears` counts first clears of focus
  levels and Mahjong levels.

### 6.4 Weekly goal

"Complete 5 workouts this week" (Monday to Sunday, local time; *tunable* target 5). Progress is
the number of days in the current week with `streak.days[day] === 1`. Reward 150 XP, once per
week (`v3.week = { key: '<Monday date>', paid }`). Shown in `#wk-goal`, `#wd-goal` and as a toast
when reached. Missing it has no consequence and no message.

Pure helpers in `quests.js`: `weekKey(day)`, `weekDays(day)` (7 day keys), `weekProgress(data, day)`
→ `{ done, target, paid }`.

---

## 7. Onboarding

### 7.1 When

`#onboard` shows on launch only when all of these hold: `!data.v3.onboarded`,
`!data.tutorialDone`, `data.xp === 0`, `data.level === 1`, and no focus game has `plays > 0`.
Any other save sets `v3.onboarded = true` silently. So existing players and the test seed
`{ tutorialDone: true }` never see it (constraint 5). `#home` stays un-hidden underneath.

### 7.2 Cards

`#onboard` is a full-screen opaque `.sheet` overlay (`role="dialog"`, `aria-modal="true"`) with
three cards, dots **`#ob-dots`**, **`#ob-next`** ("Next", primary), and **`#ob-skip`** ("Skip",
ghost, top right, always visible). Swipe left/right also moves between cards. Each card has a
CSS/SVG illustration built from existing icons (no image files).

| # | Title | Body | Illustration |
|---|---|---|---|
| 1 | Welcome to Tilebloom | Short games for attention, memory and quick thinking. Plus 2,000 boards of Mahjong Solitaire. | the two logo tiles and the six game icons in a ring |
| 2 | Four minutes a day | Each day brings a Focus Workout: three quick games. Finish it to grow your streak. | the three-node workout path filling, a flame |
| 3 | Yours, offline | 3,300 levels. No ads, no account, nothing to buy. Your progress stays on this device. | the Journey bar and a small padlock |

On card 3 the primary button becomes **`#ob-start`** "Play my first game". "Skip" on any card
closes the overlay and leaves the player on the hub. Both set `v3.onboarded = true`.

"Replay the welcome tour" in settings (`#btn-tour`) opens the same overlay; there `#ob-start`
reads "Done" and only closes it.

### 7.3 Guided first game

`#ob-start` starts today's workout at slot 1 in **coach mode**: `shell.openIntro(id, level,
{ slot: 0, coach: true })`. Coach mode stays on for the rest of that first workout and is never
set by any other entry point (hub cards, `startGame`, tests), so existing behaviour is unchanged.

- Intro in coach mode: a one-line hint above Start: "No rush. The first round waits for you."
- The shell passes `api.coach = true`. Each game honours it at level 1 only:
  - Spin Hunt: the clock and the spin do not start until the first correct tap; the current
    target has a pulsing ring (`.tok.coach`) for targets 1 to 3; a bubble `#coach` under the HUD
    reads "Tap 1, then 2, then 3 …".
  - Trial games (`trials.js`): the first trial has no deadline; bubble text per game ("Tap the
    answer", "Tap the colour of the ink", "Tap the one that looks different", "Which number comes
    next?").
  - Glow Grid: round 1 recall is untimed; bubble "Watch the tiles … now tap the ones that lit up".
- The bubble disappears after the first correct action. Scores and stars are computed normally
  (untimed parts count as an instant answer for `q`).
- After the first results screen in coach mode, a one-time tip chip under the stars: "Stars
  reward clean, quick runs. One star is enough to move on."

The Mahjong "How to play" dialog (`tutorialDone`) is unchanged.

---

## 8. Platform features

All native calls go through one new module `www/js/native.js`, which wraps
`window.Capacitor.registerPlugin(name)` (there is no bundler, so plugins are reached by name as
the app already does for `App` and `Haptics`). Every function resolves to a safe default on the
web and when a plugin is missing.

```js
export const isNative, platform                       // 'android' | 'ios' | 'web'
export async function requestReview()                  // InAppReview.requestReview(); web: no-op → false
export function openStoreListing()                     // section 8.1
export async function share({ title, text, url })      // Share.share → navigator.share → clipboard; returns 'shared' | 'copied' | 'failed'
export async function notifPermission(ask = false)     // LocalNotifications.checkPermissions / requestPermissions → 'granted' | 'denied' | 'prompt' | 'unsupported'
export async function scheduleNotifs(list), cancelNotifs(ids)
```

New dependencies (`package.json`): `@capacitor-community/in-app-review` ^8.0.0 (peer
`@capacitor/core >= 8`, so it installs with Capacitor 9), `@capacitor/local-notifications` ^9.0.0,
`@capacitor/share` ^9.0.0. Run `npx cap sync` after install. Android needs no manual manifest
edits (the notifications plugin contributes `POST_NOTIFICATIONS`); do not add exact-alarm
permissions. The data-safety answers do not change: nothing leaves the device.

### 8.1 Rate prompt

**Policy** (Google Play In-App Review): call the API at a natural pause; never ask a question
first ("Enjoying Tilebloom?"), never offer anything for a review, never show our own star
widget, never call it from a button (the quota can make the call a silent no-op), and do not
assume the dialog appeared. v3 follows all of these: there is **no custom pre-prompt of any
kind**. The native sheet is the only thing the player sees.

**Trigger moments** (the only three call sites; each waits for its celebration to settle and
checks that the player is still on that screen and has not pressed anything):

1. Results of a passed focus session with 3 stars, in free play (not inside a workout),
   2.5 s after the screen appears.
2. Workout complete, 2 s after the screen appears.
3. Mahjong level win with 3 stars, 1.5 s after the dialog appears.

Never: during play, on intro, on a fail, on the hub at launch, during onboarding or coach mode,
or after a share/backup action.

**Eligibility** (`www/js/rate.js`, pure; all thresholds *tunable* in `RATE`):

```js
export const RATE = { minSessions: 8, minPlayDays: 3, minDaysSinceInstall: 2, cooldownDays: 60, maxPerYear: 3, noFailWithinMs: 120000 };
export function eligible(v3, ctx)   // ctx: { today, platform, moment: 'results3' | 'wdone' | 'mahjong3', lastFailAt, now, version }
// true only when ALL hold:
//   ctx.platform is 'android' or 'ios'
//   v3.sessions ≥ minSessions
//   v3.playDays ≥ minPlayDays                      (distinct days with a finished session; ≥ 2 required by the brief, 3 chosen)
//   daysBetween(v3.firstDay, today) ≥ minDaysSinceInstall
//   no entry of v3.rate.asks within cooldownDays of today
//   fewer than maxPerYear entries of v3.rate.asks in the last 365 days
//   v3.rate.lastVersion !== ctx.version OR the cooldown has passed (at most one ask per app version per cooldown)
//   no failed session in the last noFailWithinMs  (ctx.now − ctx.lastFailAt)
//   v3.onboarded === true and coach mode is off
export function recordAsk(v3, today, version)   // pushes today to asks (keeps the last 6), sets lastVersion
```

Flow: `rate.maybeAsk(moment)` → `eligible` → `recordAsk` and save → `native.requestReview()`.
The ask is recorded whether or not the OS shows the sheet. Failures are swallowed.

**Settings → "Rate Tilebloom"** (`#btn-rate`): calls `native.openStoreListing()`:

- Android: `window.location.href = 'market://details?id=com.tilebloom.mahjong'`; if the page is
  still visible after 800 ms (no Play Store), open
  `https://play.google.com/store/apps/details?id=com.tilebloom.mahjong`.
- Web: open the https URL in a new tab.
- iOS: `https://apps.apple.com/app/id<APP_STORE_ID>?action=write-review` when `APP_STORE_ID` is
  set in `native.js`; the row is hidden until then (F19).

The row never calls `requestReview()` and is never highlighted, badged or nagged.

### 8.2 Daily reminder (opt-in, off by default)

- Copy: title "Your Focus Workout is ready", body "Three short games, about four minutes."
  No streak-loss wording, no emoji, one notification a day at most.
- **Asking.** The app never shows the OS permission prompt on its own. The offer `#wd-remind`
  appears on the workout-complete screen after the player's **first** completed workout, and once
  more after the 3rd streak day if it was dismissed (`v3.remind.asked` ≤ 2): "Want a nudge
  tomorrow?" with a time chip (default 19:00, opens a time input), "Remind me" (tonal) and "No
  thanks" (ghost). Only "Remind me" (or turning on the switch in settings) requests permission.
  If the OS denies, the switch turns off and a line explains how to enable notifications in
  system settings. Hidden on the web when notifications are unsupported.
- **Scheduling** (`www/js/remind.js`): pure `plan(now, { hour, minute }, workoutDoneToday)` →
  up to 7 fire times (the next 7 days at the chosen time, skipping today if the workout is done
  or the time has passed). On every launch, on workout completion and on any settings change:
  cancel ids 1001–1007 and schedule the plan as one-off notifications. Result: a player who
  finishes today's workout gets no reminder today, and a player who has not opened the app for
  a week stops getting reminders altogether.
- Settings: switch `#remind-on`, time `#remind-time`. Turning off cancels everything.
- Tapping the notification opens the app on the hub (default behaviour; no deep link needed).

### 8.3 Share

`www/js/share.js`, pure `resultText(kind, info)`:

- Session: "Tilebloom · Spin Hunt Level 34 · ★★★ · 1,621 points"
- Workout: "Tilebloom · Focus Workout done · 24-day streak"
- Campaign: "Tilebloom · Spin Hunt campaign complete · 200 levels"
- App (`#btn-share-app`): "Tilebloom: calm daily focus games and Mahjong. Offline, no ads."

Each ends with the Play listing URL. `#r-share` and `#wd-share` call `native.share`. On the web
without `navigator.share` the text is copied and a toast says "Copied". No reward for sharing,
no counter shown, no badge (sharing must stay a free choice). F18 (COULD): render a 1080×1080
card on a `<canvas>` (theme gradient, game icon, stars, score) and pass it as a file where the
platform supports it.

### 8.4 Backup and restore

No account and no server, so a lost phone means lost progress. `www/js/backup.js` (pure):

```js
export function encode(data)   // → 'TB1.' + base64url(JSON of data without `saved`) + '.' + hashString(payload).toString(36)
export function decode(text)   // → { ok: true, data } | { ok: false, reason: 'format' | 'checksum' | 'version' }
export function summary(data)  // → "Player level 13 · 1,284 levels · 23-day streak" (shown before restoring)
```

- `#btn-export` opens a sheet with the summary, the code in a read-only `<textarea id="backup-code">`,
  and buttons "Copy" and "Share / save" (`native.share` with the code as text; on the web also a
  "Download .txt" link built from a Blob).
- `#btn-import` opens a sheet with `<textarea id="import-code">` and "Check code". A valid code
  shows its summary next to the current save's summary, then "Replace my progress" (confirmation
  in the same sheet). Restoring writes the data, runs the normal `load()` defaults and reloads.
  Invalid codes show which check failed. A backup from a newer schema is refused.
- A typical code is 3 to 15 kB of text; that is fine for clipboard, share sheets and notes apps.

### 8.5 Accessibility

- Text size S/M/L/XL (`--fs`), applied to all v3 type tokens and the HUD; game stimuli (sums,
  sequence chips, Ink word) already scale with their containers and are not multiplied.
- High contrast mode (1.1). Default follows `prefers-contrast: more` on first run.
- Colour is never the only cue: timer adds seconds text under 5 s; quest and day dots use check /
  snowflake / ring shapes; trophy tiers use notches; locked uses a lock icon; skill identity
  always pairs colour with its icon; Ink Clash keeps its text labels and rule-card shapes.
- Focus-visible outlines (3 px `--accent`, 2 px offset) on every control for keyboard and
  switch users. All icon-only buttons have `aria-label`. `#toasts` is `aria-live="polite"`.
  Results announce "Level 34 complete, 3 stars, score 1,621" once via an `aria-live` region.
- Reduced motion: rules in 1.5; WP6 audits every new animation against it.
- Minimum target 44 px everywhere (48 px preferred), checked by the viewport test in section 12.

### 8.6 What's new

`APP_VERSION = '3.0.0'` in `native.js` (also shown in settings; `package.json` version becomes
3.0.0). When `v3.seenVersion !== APP_VERSION` and the save is not fresh (`v3.sessions > 0` or
`data.xp > 0`), the hub shows the card `#whatsnew` with up to four bullet lines and "Got it"
(`#whatsnew-ok`), which sets `seenVersion`. Fresh installs set `seenVersion` silently. It is a
card in the hub flow, never a modal. Settings → "What's new" shows the same content in a sheet.

v3.0.0 bullets: "A new look, built for every screen size" · "Campaigns: 200 levels per focus
game, with stage maps" · "Daily quests, trophies and a weekly goal" · "Backup, reminders and
bigger text in Settings".

---

## 9. Data model

### 9.1 New state

`schema` stays 2. `storage.js` adds the default below and merges `v3` two levels deep.

```jsonc
"v3": {
  "rev": 1,
  "onboarded": false,
  "firstDay": null,                 // set to today on the first v3 load
  "seenVersion": null,
  "sessions": 0,                    // finished sessions, all modes, pass or fail
  "playDays": 0, "lastPlayDay": null,
  "ach": {},                        // id → day earned
  "achSeen": {},                    // id → true once viewed in Trophies
  "counters": { "workouts": 0, "threeStar": 0, "questsDone": 0 },
  "records": { "starsDay": 0, "focusBest": 0 },
  "today": null,                    // quests.freshToday(day)
  "week": { "key": null, "paid": false },
  "campaignsDone": {},              // campaign id → day
  "rate": { "asks": [], "lastVersion": null },
  "remind": { "on": false, "hour": 19, "minute": 0, "asked": 0 },
  "coached": false                  // true after the guided first workout or a skip
}
// settings gains:
"settings": { "textSize": "m", "highContrast": false }
```

### 9.2 First v3 launch (`meta.migrate(data)`, called once from `app.js` after `progress.backfill`)

If `v3.firstDay` is null: set it to today; set `onboarded = true` unless the save is fresh
(7.1); backfill `counters.workouts`, `counters.threeStar`, `records.focusBest`; mark completed
campaigns; run `achievements.grant` silently; set `seenVersion` only for fresh saves;
`sessions = Σ games[*].plays + stats.played` (so long-time players are immediately eligible for
the rate rule's session count but still need 3 play days on v3).

### 9.3 Events (`www/js/events.js`)

A 15-line pub/sub so feature modules never edit each other's files:

```js
export function on(name, fn), emit(name, payload)
```

| Event | Emitted by | Payload |
|---|---|---|
| `session` | `shell.finish` after `P.record` and `tickWorkout`; `winMahjong`; `winHunt` | `{ game, mode, level, passed, stars, score, firstClear, newBest, levelUp, unlocked, inWorkout, coach, summary }` |
| `workout` | `shell.finish` when `tickWorkout` returns a summary | `{ streak, milestone, xp }` |
| `screen` | `app.show(id)` | `{ id, from }` |
| `results-shown` | `shell.renderResults` end | `{ passed, stars, inWorkout, lastSlot }` |
| `wdone-shown` | `shell.showWorkoutDone` end | `{ first: boolean }` |
| `mahjong-win-shown` | `winMahjong` after `modal()` | `{ stars, mode }` |
| `xp` | `progress.grantXp` callers | `{ amount, levelUp, unlocked, source }` |

`www/js/meta.js` (owner WP4) subscribes to `session` and `workout` and, in this order: updates
`v3.sessions / playDays / records`, tracks quests and pays them, checks the weekly goal, marks
stage/campaign completion, grants achievements, saves, and returns its findings through
`meta.lastOutcome()` → `{ quests: [...], badges: [...], stage: {...} | null, campaign: id | null }`,
which `shell.renderResults` reads to fill `#r-badges` and `#r-stage`. `rate.js`, `remind.js` and
`onboard.js` subscribe to the `*-shown` events.

---

## 10. Ids and test compatibility

**Unchanged and still required** (used by `tests/e2e/*.mjs`, `tests/device/android.mjs`):
`#home, #btn-play, #btn-continue, #home-level, #btn-daily, #btn-hunt, #btn-levels, #btn-boards,
#btn-stats, #btn-settings, #btn-reset, #workout-card, #wk-line, #btn-workout, #hub-streak-n,
#hub-next, #hub-focus, #mahjong-card, #card-<id>, #intro, #intro-level, #intro-wk, #intro-start,
#intro-levels, #play, #p-stage, #pause, #pause-quit, #results, #r-title, #r-stars, #r-next,
#wdone, #wd-streak, #wd-home, #gmap, #stats-list, #streak-cal, #modal, #m-title, #m-body,
#m-actions, #m-stars, #toast, #g-title, #g-left, #g-hint, #g-undo, #g-shuffle, #g-zoom, #g-back,
#hunt-svg, #h-level`, classes `.tile(.gone|.hint)`, `.hex`, `.toolbar`, `.topbar`, `.lvl`
(with `[data-level]`, `[data-glevel]`, `.current`, `b`, `small`), `[data-gstage]`, `.skill-row`,
`.day`, `.ans`, `.cell`, `.glyph`, `input[data-set=…]`, `select[data-set=theme]` and its
`option[value=…]` with `disabled` for locked themes, `#m-actions .btn(.primary)`,
`#r-stars span:not(.off)`, `#m-stars span:not(.off)`.

**Text the tests read, unchanged:** see 3.6 and 3.11, plus `#btn-play` contains "Level N",
`#btn-workout` "Start workout", `#wk-line` contains "Done for today", `#toast` "Unlocks at
player level N", `#hub-next` names the next unlock, `.lvl small` uses `★` characters and `BOSS`.

**Renames: none. Removals: none.** Moves: `#btn-stats` (hub header → tab bar), `#hub-next`
(header → Today card footer), `#hub-focus` (third card → after quests). Class removed:
`.icon-btn.sm`. The `.card` class inside `#modal` gains `.sheet` (both classes present).

**Test files that must change** (WP6):

1. `tests/e2e/game.e2e.mjs`, first test (opens with empty storage): click `#ob-skip` before
   `#btn-play`. Everything after that is unchanged.
2. `tests/device/android.mjs`, fresh-install flow: tap `#ob-skip` after the hub appears.
3. `tests/e2e/harness.mjs`: add an `open()` option `{ fresh: true }` (no seed) used by the new
   onboarding tests; default behaviour unchanged.
4. `tools/store-assets.mjs`: add `v3: { onboarded: true, seenVersion: '3.0.0', firstDay: … }` to
   the sample save so screenshots have no what's-new card; regenerate captions (section 13).

---

## 11. Work packages

Six packages. WP1 lands a **skeleton commit first** (half a day): it adds every new container,
stylesheet link, module stub and event hook so that WP2–WP5 can work in parallel without
touching shared files. After the skeleton, each shared file has exactly one owner; other
packages request changes through the owner.

### 11.0 Skeleton (part of WP1, merged before anything else)

- `www/index.html`: `#tabbar` with the four tab buttons; sections `#journey` (`#journey-list`),
  `#trophies` (`#trophy-grid`), overlay `#onboard`, container `#toasts`; inside existing
  sections the empty elements named in section 3 (`#hub-xp, #wk-week, #wk-goal, #mj-bar, #quests,
  #whatsnew, #intro-stage, #p-combo, #coach, #r-level, #r-badges, #r-stage, #r-progress, #r-share,
  #wd-week, #wd-goal, #wd-remind, #wd-share, #gmap-campaign, #records`, the settings groups and
  their controls); `<link>` tags for `css/v3/tokens.css, shell.css, hub.css, flow.css,
  journey.css, meta.css, extras.css`; `<html data-text="m" data-contrast="normal">`.
- `www/js/events.js`; stubs with the final export names for `campaigns.js, journey.js, meta.js,
  achievements.js, quests.js, trophies.js, onboard.js, rate.js, remind.js, share.js, backup.js,
  native.js, settings2.js`.
- `www/js/app.js`: `show()` handles `journey` and `trophies`, toggles `#tabbar`, emits `screen`;
  `winMahjong` / `winHunt` emit `session` and `mahjong-win-shown`; `renderLevels()` delegates to
  `journey.renderMahjongMap(env)`; `applySettings()` sets the `<html>` data attributes; start-up
  calls `meta.migrate`, `onboard.init`, `rate.init`, `remind.init`, `settings2.init`;
  `window.__tilebloom` gains `{ events, campaigns, meta, achievements, quests, rate, remind,
  backup, native, onboard }`.
- `www/js/shell.js`: `emit` calls from section 9.3; `openIntro` accepts `opts.coach`;
  `api.coach`. `www/js/storage.js`: `v3` defaults and the two-level merge; new settings.
- `www/js/progress.js`: `export function grantXp(data, amount)`.
- `www/sw.js`: `CACHE = 'tilebloom-v6'`, all new files in `FILES`.

### WP1 · Foundation, navigation and responsive shell

Owns: `www/index.html`, `www/css/style.css`, `www/css/v3/tokens.css`, `www/css/v3/shell.css`,
`www/js/app.js`, `www/js/storage.js`, `www/js/icons.js`, `www/js/events.js`, `www/js/native.js`
(file and `APP_VERSION`; WP5 fills the function bodies), `www/sw.js`, `capacitor.config.json`.

Scope: tokens and components (1.1–1.4); tab bar and rail (2.3); safe areas (2.2); `.sheet`
modal; Mahjong and Zen chrome (3.11); Zen auto-zoom and remembered Mahjong zoom (2.5); toast
positions; settings screen layout and the display settings (text size, high contrast, theme
select fix); layout rules for lists, stats, boards and settings on every size class; all new
icons.

Acceptance (Playwright unless noted):

- At all 10 audit viewports and both saves: no element of the visible screen extends past the
  viewport horizontally on `home, journey, trophies, stats, settings, boards, levels, game, hunt`
  and with `#modal` open; `select[data-set=theme]` right edge ≤ viewport width (B1).
- At 640×360 after a Mahjong win: `#m-actions .btn` elements are reachable (the sheet scrolls;
  `scrollIntoViewIfNeeded` then click "Home" works) (B2).
- `#tabbar` is visible on `home, journey, trophies, stats` and hidden on every other screen;
  clicking `#tab-journey`, `#tab-trophies`, `#btn-stats`, `#tab-home` shows the matching section;
  the active tab has `aria-current="page"`; at 844×390 and 1024×1366 the bar's bounding box is
  taller than wide (rail), at 390×844 wider than tall.
- Every visible `button, a, input, select` on those screens is ≥ 44×44 (the checkbox switch
  counts by its own box).
- `document.body.className` is `theme-jade` after load; selecting text size XL sets
  `document.documentElement.dataset.text === 'xl'` and persists across reload; body class
  unchanged.
- Hunt level 12 at 320×568 opens with `.hex polygon` width ≥ 34 px; level 1 at every viewport
  has `#hunt-svg` width ≤ viewport width.
- No emoji characters remain in `#game .toolbar`, `#hunt .toolbar` or `.topbar` buttons
  (`textContent` matches `/^[\x20-\x7E]*$/`).
- Unit: contrast test over the 8 theme colour pairs (1.1 targets) using the token values
  exported from a small JSON (`www/css/v3/theme-colors.json`, also read by the test).
- `npm test` and both existing e2e suites pass (with the two edits in section 10).

### WP2 · Hub and session flow (intro, HUD, results, workout complete)

Owns: `www/js/hub.js` (hub and stats rendering; `renderGmap` moves to WP3's `journey.js`),
`www/js/shell.js` (after the skeleton), `www/js/audio.js`, `www/js/games/trials.js` and the six
game files **for coach mode and stage CSS only**, `www/css/games.css`, `www/css/games/*.css`,
`www/css/v3/hub.css`, `www/css/v3/flow.css`.

Scope: hub layout (3.1) for every size class, including the quest rows' markup container (WP4
renders into `#quests`); intro (3.4); HUD (3.5); results sequence and fail state (3.6); workout
complete (3.7); stats additions that are pure rendering (3.8, reading `meta` and `campaigns`);
tablet and landscape rules for intro/results/pause/play (2.4); coach mode behaviour in the games
(7.3); sound and haptics (1.6).

Acceptance:

- 320×658, fresh save: `#btn-play` bottom ≤ 598 (clear of the tab bar) and existing hub test passes.
- At 640×360 and 844×390: `#intro-start`, `#r-next` and `#wd-home` are fully inside the viewport
  without scrolling (B3, B4). At 320×568 with a "New at this level" line `#intro-start` is inside
  the viewport.
- At 768×1024 and 1024×1366 in Sum Sprint: the vertical centre of the group `.stim` + `.pad` is
  within 12% of the stage centre; Spin Hunt board centre within 4% of the stage centre (W2, W3).
- Existing "focus games fit" assertions hold at all 10 viewports (stage inside the viewport, no
  page scroll, targets ≥ 40 px, spin spacing ≥ 40 px).
- Results: immediately after `#results` becomes visible, `#r-next` is clickable (no element
  from `document.elementsFromPoint` at its centre other than itself and ancestors). With
  `data.xp` set so the session crosses a level: `#r-xp-label` contains "Level up!", `#r-level`
  shows the new level after ≤ 3 s, `#r-unlock` contains "Unlocked". `#r-xp-bar` start width equals
  the pre-session fraction (read `style.width` on the first frame via `shell.state.xpFrom`).
- Fail: `#r-progress` visible, `#r-stars` hidden, `#r-next` text "Try again".
- Reduced motion on: 100 ms after results show, `#r-score` already equals the final score and
  `getAnimations()` on `#results` returns none longer than 150 ms.
- Workout complete: `#wd-streak` ends as the plain streak number; `#wd-week .day` count is 7.
- Hub card `#card-spin` shows text matching `/of 200|Stage \d+/`; a locked card still has
  `aria-disabled="true"` and toasts.
- Coach mode: with a fresh save, `#ob-start` flow (or `shell.openIntro('spin', 1, { coach: true })`
  then start): `debug.timeLeft()` does not decrease for 1 s before the first correct tap and
  decreases after it; `#coach` is visible before and hidden after. Without `coach`, the existing
  Spin Hunt timing tests pass unchanged.
- Unit: none new (pure logic lives in other packages).

### WP3 · Campaigns, Journey and path maps

Owns: `www/js/campaigns.js`, `www/js/journey.js`, `www/css/v3/journey.css`,
`tests/campaigns.test.js`.

Scope: section 4; Journey screen (3.2); path renderer for `#gmap` and `#levels` (3.3) with
`journey.renderGmap(id)`, `journey.renderMahjongMap(env)`; stage and campaign completion
detection helpers used by `meta.js` (`campaigns.justCompletedStage(before, after, id)`).

Acceptance:

- Unit: `totals()` deep-equals `{ levels: 3300, stages: 330, focusLevels: 1200, focusStages: 120 }`;
  `stageInfo('spin', 1).stage === 0`, `(…, 10).inStage === 10`, `(…, 11).name === 'Sprout'`,
  `(…, 200).stage === 19`, `(…, 201).endless === true`; Mahjong `stageInfo('mahjong', 21)` is
  chapter index 1 ("Jade River"), journey 1; level 401 is journey 2; `campaignProgress` for a fresh
  save is `cleared 0`, for `games.spin.level = 201` is `complete: true, cleared: 200`;
  `stageStars` complete/perfect rules; `overall()` sums to 3,300 and never exceeds it for
  endless players; `formatLeft` boundaries (0 → "", 2,400 s → "about 40 min left",
  10,000 s → "about 3 h left").
- E2E: `#tab-journey` → `#journey-total` text contains "3,300" and "330"; eight `[id^="jc-"]`
  cards; "Open map" on `#jc-spin` shows `#gmap`.
- Existing level-map tests pass unmodified (`.lvl[data-glevel="1"]` contains ★,
  `.lvl.current[data-glevel="2"]`, `[data-gstage="1"]` exists, tapping level 1 opens its intro;
  Mahjong: `.lvl.current b` is "12", level 13 disabled, `small` texts ★★★ and BOSS, boss intro).
- `#gmap-campaign` contains "of 200"; `#gmap-finish` exists; with `games.spin.level = 201` the
  map contains an element with text "Endless" and `.lvl[data-glevel="201"].current`.
- The current node is inside the viewport after opening the map at level 87 (scroll-to-current).
- At 320×568 every `.lvl` is ≥ 44×44; at 1024×1366 a stage row has 10 nodes on one line.

### WP4 · Achievements, quests, weekly goal, records

Owns: `www/js/achievements.js`, `www/js/quests.js`, `www/js/meta.js`, `www/js/trophies.js`,
`www/js/progress.js` (after the skeleton), `www/css/v3/meta.css`, `tests/achievements.test.js`,
`tests/quests.test.js`, `tests/meta.test.js`.

Scope: sections 6.2–6.4, 9.2, 9.3 (`meta.js` subscriber and `lastOutcome`), Trophies screen
(3.9), rendering of `#quests`, `#wk-goal`, `#wk-week` data helpers, `#records` data
(`meta.records(data)`), toasts for badges and quests (`#toasts`).

Acceptance:

- Unit, achievements: 37 unique ids; every `value` returns a finite number for a fresh save and
  for a save with only `{ tutorialDone: true }`; `grant` is idempotent; a save with
  `streak.best = 7` grants `streak-3` and `streak-7` but not `streak-30`; `mj-20` at
  `data.level = 21`; `campaign-1` when one focus game is past 200.
- Unit, quests: `plan(day)` is deterministic, returns 3 distinct ids, first is `workout`,
  differs across at least 5 of 30 consecutive days; `track` + `status` for each metric; `claim`
  pays each quest once (25) and the bonus once (50); a day change resets `today`;
  `weekKey('2026-12-10') === '2026-12-07'`; `weekProgress` counts only value 1 days.
- Unit, meta: `migrate` on a veteran fixture sets `onboarded`, counters and silent badges;
  a `session` event increments `sessions`, sets `playDays` once per day, updates `records.starsDay`.
- E2E: fresh hub shows three `#quest-0..2` rows; after passing one Sum Sprint level with 3 stars
  (`three1` forced into today's plan via `quests` test hook `__setPlan(ids)`) the row has class
  `done`, `data.xp` rose by the session XP + 25, and `#r-badges` contains "Quest".
- E2E: after the first pass, `#tab-trophies` → `.trophy[data-ach="first-clear"]` has class
  `earned`; `#trophy-grid .trophy` count is 37; the tab shows a dot before the visit and not after.
- E2E: toasts never intercept input: with a badge toast visible on results,
  `#r-next` click succeeds (`#toasts` has `pointer-events: none`).

### WP5 · Onboarding, rate, reminders, share, backup, what's new

Owns: `www/js/onboard.js`, `www/js/rate.js`, `www/js/remind.js`, `www/js/share.js`,
`www/js/backup.js`, `www/js/settings2.js` (handlers for the new settings rows), function bodies
in `www/js/native.js` (coordinated with WP1), `www/css/v3/extras.css`, `package.json`,
`android/` and `ios/` plugin sync, `tests/rate.test.js`, `tests/remind.test.js`,
`tests/backup.test.js`, `tests/share.test.js`.

Scope: sections 7.1, 7.2 (7.3's game behaviour is WP2; WP5 triggers it), 8.1–8.4, 8.6.

Acceptance:

- Unit, rate: `eligible` is false on `platform: 'web'`; false with 7 sessions, true with 8 (other
  conditions met); false with 2 play days; false 1 day after install; false within 60 days of
  the last ask; false with 3 asks in the last 365 days; false when a fail happened 60 s ago and
  true at 121 s; false while `onboarded` is false; `recordAsk` keeps at most 6 entries.
- Unit, remind: `plan` returns 7 times at the chosen hour; skips today when the workout is done
  or the time has passed; all times are in the future and 24 h apart.
- Unit, backup: `decode(encode(data))` round-trips a veteran fixture (without `saved`); a
  flipped character fails with `checksum`; garbage fails with `format`; `rev` above the current
  one fails with `version`.
- Unit, share: `resultText` snapshots for the four kinds; every text ends with the listing URL.
- E2E onboarding: with empty storage `#onboard` is visible and `#home` is not `.hidden`;
  `#ob-next` twice shows `#ob-start`; `#ob-start` leads to `#intro` with `#intro-wk` "1 of 3";
  reload shows no `#onboard`. With the seed `{ tutorialDone: true }` `#onboard` never appears.
  `#ob-skip` on card 1 lands on the hub and `#btn-play` is clickable.
- E2E rate: replace `__tilebloom.native.requestReview` with a counter and set
  `__tilebloom.rate.__platform('android')`; with an eligible `v3` state, finishing a 3-star free
  session calls it exactly once after ≤ 3 s; a second 3-star session does not call it again; a
  failed session never calls it; with 7 sessions it is not called. No element with text
  matching `/enjoy|like (the|this) app|rate us/i` exists in the DOM at any point.
- E2E settings: `#btn-rate` exists; clicking it on the web calls `window.open` with a URL
  containing `details?id=com.tilebloom.mahjong` (stub `window.open`). `#btn-export` shows
  `#backup-code` starting with `TB1.`; pasting it into `#import-code` after a reset restores
  `#home-level`.
- E2E reminders: `#wd-remind` appears on the first workout completion when
  `native.notifPermission` is stubbed to `'prompt'`, and never calls the permission request
  until "Remind me" is tapped; `#remind-on` off → `cancelNotifs` called with ids 1001–1007.
- E2E what's new: veteran seed without `v3` shows `#whatsnew` on the hub; `#whatsnew-ok`
  removes it and it stays gone after reload; fresh seed never shows it.
- Device (manual, release checklist): on an internal-test track build the review sheet appears
  once conditions are met; the notification fires at the chosen time; "Rate Tilebloom" opens the
  Play listing.

### WP6 · QA matrix, test updates, copy and store assets

Owns: `tests/e2e/harness.mjs`, `tests/e2e/v3.e2e.mjs` (new), edits to `tests/e2e/game.e2e.mjs`
and `tests/device/android.mjs` (section 10), `tools/time-estimate.mjs`, `tools/store-assets.mjs`,
`README.md`, `PLAY_STORE.md`, `fastlane/metadata`, `docs/`.

Scope: a viewport-matrix test that codifies the audit; the time-estimate tool; store copy with
the campaign totals; regenerated screenshots; the reduced-motion and contrast sweeps.

Acceptance:

- `tests/e2e/v3.e2e.mjs` runs the audit's screen list (AUDIT-v3 §6 plus `journey`, `trophies`,
  onboarding cards, the backup sheet) at the 10 viewports and asserts for each: no horizontal
  document overflow; no visible element outside the viewport horizontally; no visible
  interactive element under 44×44 (allow-list: `.tile`, `.hex`, Spin tokens, which have their own
  rules); no clipped single-line text (`scrollWidth > clientWidth + 1` with `overflow: hidden`)
  outside elements marked `.clip-ok`; the screen's primary button (`.btn.primary`) fully inside
  the viewport on `intro, results, wdone, pause, onboard`; no page errors.
- The same matrix passes with `data-text="xl"` at 320×568 and 390×844, and with high contrast on.
- `node tools/time-estimate.mjs` prints the table in 5.2; a unit test asserts
  `campaigns.AVG_SECONDS` is within 10% of the tool's output for each campaign.
- README and store text state "3,300 levels in 330 stages" and contain none of the forbidden
  words from v2 §1 (grep test over `README.md`, `PLAY_STORE.md`, `fastlane/metadata/**`,
  `www/index.html`, `www/js/**`).
- Existing suites (`npm test`, `npm run test:e2e`) pass on Chromium and WebKit.

### 11.1 Dependency order and conflict notes

```
skeleton (WP1) ──► WP1 rest ─┐
                 ├► WP2 ─────┤
                 ├► WP3 ─────┼─► WP6 (starts with the harness + matrix on day 1, finishes last)
                 ├► WP4 ─────┤
                 └► WP5 ─────┘
```

- `index.html`, `app.js`, `style.css`, `storage.js`, `sw.js`: WP1 only. Others send the exact
  markup or call they need; the skeleton already contains everything in this spec.
- `shell.js`, `hub.js`, `games.css`, game files: WP2 only. WP4 and WP3 expose data functions
  (`meta.lastOutcome()`, `campaigns.stageInfo`) and render into their own containers
  (`#quests`, `#r-badges` content is built by WP2 from `lastOutcome`; `#trophy-grid`, `#journey-list`,
  `#gmap-list`, `#levels-list` by their owners).
- `progress.js`: WP4 only (adds `grantXp`; no formula changes).
- CSS: each package writes only its own `css/v3/*.css`; shared tokens come from `tokens.css`.
  No package may restyle another package's ids.
- Integration checkpoints: (1) skeleton merged; (2) `events` payloads verified with a logging
  subscriber; (3) full matrix run on the merged branch.

---

## 12. Unit-testable logic (summary)

| Module | Tests |
|---|---|
| `campaigns.js` | totals 3,300 / 330; stage maths; completion; estimates |
| `achievements.js` | 37 ids; retroactive grants; idempotence |
| `quests.js` | deterministic plan; tracking; payouts once; week maths |
| `meta.js` | migration; event handling; records |
| `rate.js` | every eligibility clause; caps |
| `remind.js` | schedule plan |
| `backup.js` | round trip; checksum; version |
| `share.js` | text snapshots |
| theme contrast | 1.1 targets for all 8 themes |

All of these modules import nothing that touches `window` or `document` at top level.

## 13. Copy updates

- Store short description: "Daily focus games and Mahjong Solitaire. 3,300 levels. Calm,
  offline, ad-free."
- Screenshot captions: replace "Endless levels" with "3,300 levels, then endless" and add
  "Follow your journey: 330 stages".
- Hub subtitle and the about paragraph are unchanged. Nowhere does the app promise a time to
  finish as a selling point; the Journey screen shows estimates as information only.
