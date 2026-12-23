# Tilebloom v2 UI audit (input to DESIGN-v3)

Date: 2026-12-10 · Build audited: `main` (package version 2.0.0) · Browser: Playwright Chromium,
`deviceScaleFactor: 1`, `isMobile`, touch.

## 1. Method

- `www/` served with `python3 -m http.server`; every screen driven through `window.__tilebloom`.
- Two saves: **fresh** (empty storage) and **veteran** (the sample state from
  `tools/store-assets.mjs`: player level 13, 23-day streak, games at levels 15–41, Mahjong 37).
- 39 screen states × 10 viewports = 390 screenshots, plus 7 theme checks.
- Viewports: phones 320×568, 360×640, 375×667, 390×844, 412×915, 430×932; phone landscape
  640×360, 844×390; tablets 768×1024, 1024×1366.
- Programmatic checks on every state: document horizontal overflow, visible elements outside the
  viewport, interactive elements under 44 px, clipped text, and per-game target sizes.
- Safe-area behaviour was checked by reading the CSS (Chromium cannot emulate a notch).

Artifacts (all under `/tmp/claude-0/s/957216162682/scratchpad/fable-v3/`):

| Path | Content |
|---|---|
| `shots/<W>x<H>_<state>.png` | one screenshot per state and viewport (names in section 6) |
| `shots/theme_<theme>_home.png`, `_home2.png` | hub in each unlockable theme at 390×844 |
| `sheets/*.png` | contact sheets used for review (e.g. `sheets/320x568_A.png` … `_F.png`, `sheets/640x360_A.png`, `sheets/768x1024_A.png`, `sheets/1024x1366_A.png`, `sheets/themes.png`) |
| `report.json` | overflow / off-screen / small-target / clipped-text results per state |
| `metrics.json` | measured target sizes per game and viewport |
| `audit.mjs`, `metrics.mjs`, `themes.mjs`, `time.mjs` | the scripts (re-runnable; server on port 8791) |

## 2. What is already good (keep)

- No document-level horizontal overflow on any screen at any viewport.
- All six focus games keep their stage inside the viewport with no page scroll at every size.
- Focus-game targets are large enough everywhere: answer buttons ≥ 62×60, Glow cells ≥ 44,
  Odd Bloom glyphs ≥ 44, Spin Hunt hit spacing ≥ 41 px (table in section 5).
- Results, intro and pause cards read clearly on phones; one primary button per screen.
- The landscape play layout (HUD in a left column) works.
- No page errors or console errors in any state.

## 3. Problems, by severity

### 3.1 Bugs (broken or clipped)

| # | Where | Viewports | Problem | Evidence |
|---|---|---|---|---|
| B1 | Settings → Theme `<select>` | all phones ≤ 412 wide | The select sizes to its longest option ("Imperial Gold (Mahjong 200 or level 20)") and runs past the right edge: box spans x 83 → 425 on a 320–412 px screen. | `shots/320x568_settings.png`, `shots/390x844_settings.png`; `report.json` → `off: select x[83,425]` |
| B2 | Mahjong win dialog (`#modal .card`) | 640×360, 844×390 | The card is taller than the screen (0 → 392 px) and `.modal` does not scroll, so "Home" is cut off and unreachable at 640×360. Same risk for any long modal body (chapter complete + theme unlock + XP lines). | `shots/640x360_mahjong-win-modal.png` |
| B3 | Results and workout-complete | 640×360, 844×390 | The primary button ("Next level", "Try again", "Done") is below the fold; the player must scroll after every level. | `shots/640x360_results-pass.png`, `_results-fail.png`, `_wdone.png` |
| B4 | Intro | 640×360, 844×390, and 320×568 when a "New at this level" line is present | "Start" is below the fold (button at y 490–551 on a 360 px screen; 568–629 on 320×568). | `shots/640x360_intro-settled.png`, `shots/320x568_intro-settled.png`; `metrics.json` → `intro` |
| B5 | Light themes (Sakura, Sunset, Gold, Lavender, Ocean) | all | Cards are a 10% white film over the gradient, so text contrast collapses near the top of the screen: white on a Sakura card is 2.2:1, muted text 1.8:1, the pink "FLEXIBILITY" tag 1.06:1. Jade is the only theme near AA (5.1:1 white, 3.5:1 muted). | `sheets/themes.png` |
| B6 | Hub workout card | any | "New here? Start with these three short games." shows for a returning Mahjong player (level 240) who has not played a focus game. Wrong audience. | `shots/theme_sakura_home.png` |
| B7 | Stats → Mahjong section | all | Best-time rows (`.item`) sit flush against the stat grid with no gap; looks like an overlap. | `shots/390x844_stats-bottom.png` |
| B8 | Safe areas | notched phones in landscape | Only `#game` pads `safe-area-inset-left/right`. `#home`, `#play` (HUD column), lists, intro, results, the modal and the toast do not, so content can sit under the notch or the gesture bar. | `www/css/style.css` (`.screen` pads top and bottom only) |

### 3.2 Small or cramped targets (< 44 px)

| # | Element | Size | Viewports |
|---|---|---|---|
| T1 | `#btn-stats`, `#btn-settings` (`.icon-btn.sm`) | 40×40 | all |
| T2 | Mahjong chips `#btn-levels`, `#btn-boards`, `#btn-daily` | 40 px high | all |
| T3 | Settings checkboxes | 22×22 native box (the row is a label, but the visible control is tiny and unstyled) | all |
| T4 | Privacy policy link | 85×16 | all |
| T5 | Zen Hunt cells from level 9 up (105–173 cells) | 19–26 px on phones, 15–18 px in landscape; Zoom is manual and only 1.8× | `shots/320x568_hunt-12.png`, `shots/640x360_hunt-12.png` |
| T6 | Mahjong tiles, late levels | 28×38 at 320 px, 21×28 in landscape (Zoom is offered; acceptable, but the Zoom state is not remembered) | `shots/320x568_mahjong-1500.png` |
| T7 | Streak calendar dots | 28 px (display only, fine) but no tap/long-press explanation of the snowflake | |

### 3.3 Tablets: wasted space

| # | Where | Problem | Evidence |
|---|---|---|---|
| W1 | Hub | A single 560 px column. At 1024×1366 the content uses about 52% of the width and 37% of the height; the rest is empty gradient. | `shots/1024x1366_home-vet.png` |
| W2 | Trial games (Sum, Ink, Next Up) | Stimulus and pad are pinned to the bottom third; the top 55–60% of the screen is empty. Thumb reach does not apply on a tablet. | `shots/1024x1366_play-sum41.png`, `_play-ink70.png` |
| W3 | Spin Hunt | The 560 px board sits at the top of a 1243 px stage instead of the centre. | `shots/1024x1366_play-spin60.png` |
| W4 | HUD | Timer bar and prompt stretch the full 1000 px; lives and progress end up far apart from the play area. | same |
| W5 | Intro, results, workout-complete, pause | Small phone-sized cards (≤ 480 px) floating in the middle; no use of width (e.g. stats beside actions). | `shots/768x1024_results-pass.png` |
| W6 | Level maps, stats, settings, boards | 560 px list column; level tiles grow to 99 px squares with a tiny number; stats could be two columns. | `shots/768x1024_gmap.png`, `_stats.png` |

### 3.4 Phone landscape

| # | Where | Problem |
|---|---|---|
| L1 | Hub | Works (two columns) but the header, both top cards and the section title consume the first screen; the game grid starts at y ≈ 600. |
| L2 | Glow Grid | The 6×6 grid touches the top and bottom edges (0 px margin). `shots/640x360_play-glow60.png` |
| L3 | Zen Hunt | The toolbar stays at the bottom and takes 70 px of a 360 px screen; the puzzle is 230 px tall with 15 px cells. |
| L4 | Lists | Capped at 560 px wide in a 844 px screen; level grids need long scrolling. |

### 3.5 Hierarchy, consistency and "dull" areas

| # | Finding |
|---|---|
| H1 | **Two visual languages.** Focus games use dark glass cards and SVG icons; Mahjong and Zen Hunt use a cream paper modal, emoji toolbar icons (💡 🔍 ⇄ ↶ ⊕) and text glyph buttons (‹ ↻). The win moment of the app's biggest mode looks like a different product. |
| H2 | **The hub is a long stack of equal-weight cards** (1,240 px on a 390×844 phone). Workout, Focus Score, Mahjong and six game tiles all use the same surface, radius and size. Nothing is illustrated; the only art is two small tile glyphs. |
| H3 | **Progress is invisible on the hub.** A game tile shows "Level 34" and a thin bar of star share. There is no total, no stage name, no sense of how far there is to go. Locked tiles show only "Player level 3". |
| H4 | **The streak is a number in a chip.** No weekly view, no next milestone on the hub; rain checks appear as a text line. |
| H5 | **Level maps are plain accordions** ("Stage 4 · Levels 31–40 · ★ 8/30" with a 5×2 grid). No path, no stage identity, no reward at the end of a stage, and the map shows one locked stage only, so the length of the journey is unknown. The Mahjong map says "2,000 levels · then endless"; focus games say nothing. |
| H6 | **Results are static after the star pop.** The score does not count up, the XP bar always fills from 0 (not from where it was), a level-up is a text label ("+87 XP · Level up! 14"), an unlock is a small yellow line, and "New best" is a small pill. The fail state shows a bare "0" score in display size. |
| H7 | **Intro** repeats the same three rules every level; the best-score line and the goal line are small grey text. No preview of what the game looks like for a first-time player. |
| H8 | **Workout complete** is a short list with a flame; the card floats with empty space above and below, and tomorrow's hook is one grey line. |
| H9 | **Header line wraps badly.** "Next: Ink & Paper theme at level 15" breaks after "Paper" at 390 px and is the only place the next unlock is shown. |
| H10 | **Settings** is an ungrouped list; the destructive "Reset all progress" sits directly above the about text with no separation; there is no version number, no rate/share/backup entry, no text-size or contrast option. |
| H11 | **Stats** mixes v2 cards and v1 stat tiles under a "Mahjong & Zen Hunt" micro title; no personal-records section, no totals ("levels cleared across all games"). |
| H12 | **Empty states.** A new player's Focus Score card is a large "0" with five empty bars; the stats screen is mostly zeros with no guidance. |
| H13 | **Trial games on tall phones** leave a large empty band between the HUD and the stimulus (about 150 px at 390×844). Not broken, but the screen feels unfinished. |
| H14 | **No first-run guidance.** A new player lands on the full hub with a workout, a score, Mahjong, six tiles (three locked) and Zen Hunt at once. |
| H15 | **Toast position** is fixed at 110 px from the bottom on every screen, which lands on top of answer pads and the Mahjong toolbar. |

## 4. Programmatic results

- Horizontal document overflow: none (0 of 390 states).
- Elements outside the viewport: the Theme select (B1) on every phone; the modal card and its
  buttons in landscape (B2). Entries for `div.scroll` 2–5 px past the bottom on intro are the
  12 px enter animation caught mid-flight, not a layout fault.
- Interactive elements under 44 px: T1–T4 above, on every viewport.
- Scroll containers: hub 1,187–1,257 px tall on phones (2+ screens); intro scrolls at 320×568
  (611/510) and in landscape (533/302); results and workout-complete scroll in landscape.

## 5. Measured target sizes (CSS px, smallest target on screen)

| Viewport | Spin token / spacing | Glow L60 cell | Sum answer | Ink answer | Odd L60 glyph | Next Up answer | Mahjong tile L1 / L1500 | Zen cell L1 / L12 |
|---|---|---|---|---|---|---|---|---|
| 320×568 | 35 / 41 | 44 | 140×64 | 92×60 | 44 | 140×64 | 35×48 / 28×38 (zoom) | 37 / 19 |
| 360×640 | 39 / 46 | 50 | 160×64 | 105×60 | 49 | 160×64 | 40×54 / 33×45 (zoom) | 42 / 22 |
| 375×667 | 41 / 48 | 53 | 168×64 | 110×60 | 51 | 168×64 | 42×56 / 35×47 (zoom) | 44 / 22 |
| 390×844 | 43 / 50 | 55 | 175×64 | 115×60 | 54 | 175×64 | 44×59 / 48×64 | 46 / 23 |
| 412×915 | 45 / 53 | 59 | 186×64 | 123×60 | 58 | 186×64 | 46×62 / 51×68 | 48 / 25 |
| 430×932 | 47 / 55 | 62 | 195×64 | 129×60 | 61 | 195×64 | 48×65 / 53×72 | 50 / 26 |
| 640×360 | 40 / 47 | 53 | 100×64 | 62×60 | 52 | 100×64 | 34×46 / 21×28 (zoom) | 32 / 15 |
| 844×390 | 43 / 51 | 58 | 147×64 | 92×60 | 57 | 147×64 | 37×50 / 23×30 (zoom) | 37 / 17 |
| 768×1024 | 64 / 76 | 75 | 274×76 | 168×72 | 117 | 274×76 | 87×117 / 60×81 | 90 / 46 |
| 1024×1366 | 64 / 76 | 75 | 274×76 | 168×72 | 120 | 274×76 | 116×157 / 84×112 | 120 / 61 |

Hub geometry: `#btn-play` bottom edge is at 631 px on 320×568 (below the fold there, inside it at
320×658 as the device test requires) and 613 px on all taller phones.

## 6. Screenshot index (`shots/<W>x<H>_<state>.png`)

`home-fresh`, `home-fresh-bottom`, `home-vet`, `home-vet-bottom`, `home-vet-wdone`,
`intro-spin1`, `intro-spin30-boss`, `intro-glow41-new`, `intro-settled`,
`play-spin1`, `play-spin60`, `play-glow27`, `play-glow60`, `play-sum41`, `play-ink22`, `play-ink70`,
`play-odd18`, `play-odd60`, `play-nextup15`, `play-nextup80`, `ready`, `pause`,
`results-pass`, `results-pass-fresh`, `results-fail`, `wdone`,
`gmap`, `levels`, `boards`, `stats`, `stats-bottom`, `stats-fresh`, `settings`, `modal-reset`,
`mahjong-1-tutorial`, `mahjong-1`, `mahjong-1500`, `mahjong-win-modal`, `hunt-12`, `hunt-40`.

Note: `intro-spin1`, `intro-spin30-boss` and `intro-glow41-new` were captured during the 180 ms
enter animation and look faded; use `intro-settled` for the intro.

## 7. What the audit means for v3

1. Fix B1–B8 and T1–T5 regardless of any redesign (they are defects).
2. Replace the white-film card with a dark glass surface so every theme passes contrast (B5).
3. Give tablets and landscape real layouts (W1–W6, L1–L4, B3, B4) instead of a centred phone column.
4. Unify Mahjong and Zen Hunt chrome with the focus games (H1).
5. Make progress and the length of the journey visible: finite campaigns, named stages, path
   maps, totals on the hub (H3, H5).
6. Make wins feel earned: sequenced results, a real level-up moment, stage and campaign
   celebrations (H6, H8).
7. Add the missing product layer: onboarding, achievements, daily quests, reminders, share,
   backup, rate (H10, H12, H14).

## 8. Addendum: 6.0.0 (DESIGN-v6, December 2026)

The findings above describe v2. The look they were made on is gone: 6.0 has one light and one dark
theme, high contrast on either, nine accent colours and board tokens. What replaced this audit's manual pass:

- `tests/e2e/qa6.e2e.mjs`: twenty screens and sheets at five phone and tablet sizes both ways up, over
  light, dark, high contrast and Extra large text (overflow, clipped text, targets, the primary button
  in view, text contrast against what is painted behind it); all nine colours on Today, Glow Grid and
  Settings in both themes; a 5.2 save on each of the eight old themes; a start with no network, fonts
  included. The default run covers every size and every look; `QA6=full` runs all 80 combinations.
- `tests/contrast.test.js` and `tests/board-colours.test.js`: every token pair, and no colour literal
  in a board.

Found and fixed in that pass, all on a 320 px high screen (the smallest phones held sideways): Glow
Grid's 6 × 6 cells were 43 px, the calendar's Close was below the edge, and with large text Today's
main button was too; with large text the calendar's weekday names also ran into each other.
