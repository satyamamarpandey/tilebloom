# HyperFocus: Brain Games

Short, original brain games for **Android, iOS and the web**: word puzzles, mental math, memory and
logic, played as three-game stages. **3,000 levels, in groups of ten,** across fifteen games, then endless
play. Big text and big buttons, light and dark, a clock you can turn off, five new puzzles every day,
levels that adapt to you and a how-to in every game. Offline, ad-free. Design spec:
[docs/DESIGN-v6.md](docs/DESIGN-v6.md) (6.0: the calm light and dark look, colours, the logo; it
replaces the visual parts of the older specs), building on [docs/DESIGN-v5.2.md](docs/DESIGN-v5.2.md),
[docs/DESIGN-v5.md](docs/DESIGN-v5.md), [docs/DESIGN-v4.md](docs/DESIGN-v4.md), [docs/DESIGN-v3.3.md](docs/DESIGN-v3.3.md),
[docs/DESIGN-v3.2.md](docs/DESIGN-v3.2.md), [docs/DESIGN-v3.md](docs/DESIGN-v3.md) and
[docs/DESIGN-v2.md](docs/DESIGN-v2.md) (game rules, curve, stars, XP, the overall score).

The app was called Brain Games until 6.0. Until 3.3 it was called Tilebloom and also had Mahjong Solitaire and Zen Hunt; 4.0 retired both
(saves keep XP, streak, colours, brain-game progress and earned trophies).

## Games

| Game | Skill | In short |
|---|---|---|
| Spin Hunt | Attention | Tap 1, 2, 3 ... in order on a spinning board. Later: count down, times tables, swapping and blinking tokens. |
| Glow Grid | Memory | Tiles light up; tap every one once they go dark. Later: decoys, rings, turns, mirrors, split shows. |
| Letter Lock | Words | Guess the hidden word with an on-screen keyboard; each dial shows locked, close or out. 4 to 7 letters, plus a daily word. |
| Math Rush | Speed | Mental arithmetic against the clock: + − × ÷, missing numbers, two steps, brackets, percentages, typed answers. |
| Ink Clash | Flexibility | Tap the ink colour or the word, as the rule card says; the rule switches. Colour-blind-safe palette. |
| Letter Drift | Words | Tap floating letters in order to make a word; any real word from those letters counts. |
| Stepping Stones | Memory | Stones light up one by one; tap the path back. Later: reverse, ripples, drifting stones. |
| Odd Bloom | Attention | Find the one glyph that differs, in growing grids with visual noise. |
| Twin Turn | Logic | One of four shapes is the one on top, only turned; the others are mirror images or changed. |
| Next Up | Logic | Fill the gap in a number sequence (every puzzle is checked to have one answer). |
| Mini Sudoku | Logic | 4×4 and 6×6 sudoku with one answer each; notes, hints, later diagonals. |
| One Path | Logic | Draw one line through every open square, from the start to the end. |
| Missing Piece | Logic | A 3×3 pattern with a gap: pick the tile that fits the rows and columns. |
| Number Chain | Memory | Keep a running total in your head as the steps show one by one. |
| Number Forge | Logic | Join numbers with + − × ÷ to hit the target. |

- **A 200-level campaign per game** (20 named zones of 10, each ending in a boss), then endless
  levels on one shared curve. Every level is seeded, so level N is the same for everyone.
- **Adaptive pace:** fails make the next try a little easier (and open the how-to after two), clean
  3-star runs step it up. The level number only goes up; a chip says when the pace changed, and a
  setting turns it off.
- **Hooks without nagging:** streaks with spare days, 1-3 stars per level, XP and ranks, a new
  game for each early stage, nine accent colours (six open by rank), an overall score that only rises,
  a daily goal, a week view and 41 trophies. No ads, no purchases; the only notification is an opt-in daily reminder.

## Campaigns

| Campaign | Levels | Zones | About |
|---|---|---|---|
| Fifteen brain games | 15 × 200 | 15 × 20 | 3 to 13 h each |
| **Total** | **3,000** | **300** | about 90 h, then endless |

Planning numbers from `node tools/time-estimate.mjs`, not a deadline.

Large, clear targets (48 px minimum, buttons 56; the Letter Lock keyboard is the one documented exception),
phone, tablet and landscape layouts, three text sizes (Normal, Large, Extra large),
light, dark or automatic appearance, high contrast on either, play without a clock, Reduce motion, 9 colours,
sound and haptics toggles, auto-save, backup and restore by code, share cards, challenge links, and native in-app
review at good moments (never from a button, never with a pre-prompt). No ads, no tracking, no
network needed.

## Project layout

```
www/                 the game (plain HTML/CSS/JS ES modules, no build step)
  js/progress.js     shared curve, adaptive pace, stars, XP, overall score, streaks, stages (pure logic)
  js/games/*.js      the fifteen games (build(level, shift, seed) is pure; mount() draws; loaded on
                     first use), trials.js runner,
                     numpad.js (typed answers), art.js (how-to pictures)
  js/words/          word lists for Letter Lock and Letter Drift (generated)
  js/shell.js        intro / play HUD / pause / results / stage flow / daily word
  js/howto.js        the how-to sheet
  js/hub.js          Today, Games (skill filter), Me (This week) and My scores
  js/campaigns.js    campaign lengths, zones, time estimates (pure logic)
  js/journey.js      the per-game level maps
  js/achievements.js, meta.js, trophies.js   trophies, week log, migrations, records
  js/onboard.js, rate.js, remind.js, share.js, backup.js, native.js, settings2.js, themes.js   product layer
  js/app.js          UI wiring, tab bar, settings
  css/v3/            tokens.css (colour, type, components, board tokens; mirrored in theme-colors.json)
                     and one stylesheet per part of the app
  css/games/         one stylesheet per board (board tokens only, no colour literals)
  fonts/             Inter and Newsreader (OFL), bundled
tools/               store-assets.mjs (listing images), make-icons.mjs and brand.mjs (the mark, icons,
                     splash screens), contrast.mjs (the contrast table), time-estimate.mjs (time to finish)
  dev/play.html      mount one game with a stub HUD: dev/play.html?game=spin&level=30
android/  ios/       native shells generated by Capacitor
tests/               unit tests (node --test)
```

## Run it

```bash
npm install
npm test                 # unit tests
npm run serve            # play in a browser at http://localhost:8080
```

## Build the apps

Requires Node 24+.

- **Android:** install Android Studio (or the SDK and JDK 21), then `npm run android`
  → `android/app/build/outputs/apk/debug/app-debug.apk`, or `npx cap open android`.
- **iOS:** on a Mac with Xcode, `npm run ios` opens the project. Pick your team under *Signing* and press Run.

CI (`.github/workflows/build.yml`) runs the tests, builds the Android APK and an
iOS Simulator build on every push, and uploads both as artifacts.
To publish the web version, enable GitHub Pages (Settings → Pages → Source: GitHub Actions)
and run the *Deploy web version to GitHub Pages* workflow.

## Testing

- `npm test`: unit tests (difficulty and adaptive-pace properties, word data, campaigns, migrations,
  achievements, rate rules, reminders, backup, share texts, theme contrast, time estimates, copy rules).
- `npm run test:e2e`: the real UI driven with touch taps on 5 phone and tablet profiles, plus the v3
  viewport matrix (`tests/e2e/v3.e2e.mjs`: every screen at the 10 audit viewports, with XL text and
  high contrast, checking overflow, targets, clipped text and primary buttons) and the 6.0 matrix
  (`tests/e2e/qa6.e2e.mjs`: light, dark and high contrast, all nine colours, 5.2 saves, the first
  launch offline). `THEME=dark` runs the suite in the dark theme.
  `BROWSER=webkit npm run test:e2e` runs the same tests in WebKit, the engine iPhones use.
- CI also installs the app on an **Android 14 emulator**: it drives the debug build inside
  its WebView, smoke-tests the signed and minified release build, and launches the iOS app
  on an iPhone simulator.

## Publishing

See **[PLAY_STORE.md](PLAY_STORE.md)** for signing, the release workflow, store listing
assets (`fastlane/metadata/android/en-US`) and the Play Console checklist.

## Open source credits

- [Capacitor](https://capacitorjs.com) (MIT) wraps the web game as native Android and iOS apps.
- PRNG: mulberry32 (public domain). Hash: FNV‑1a (public domain).
- Word list: [SCOWL](http://wordlist.aspell.net/) by Kevin Atkinson (Copyright 2000-2016, permissive
  notice in [www/licenses.html](www/licenses.html) and `tools/words/SCOWL-Copyright.txt`), via the
  [wordlist-english](https://www.npmjs.com/package/wordlist-english) npm package 1.2.1 (MIT).
  [cuss](https://www.npmjs.com/package/cuss) 2.2.0 (MIT, Titus Wormer) filters it at build time; its
  data is not shipped. `node tools/build-words.mjs` rebuilds `www/js/words/` (see `tools/words/`).

All game code and artwork in this repository are original.

License: MIT
