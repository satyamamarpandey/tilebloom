# Tilebloom: Focus Games & Mahjong

Daily focus training for **Android, iOS and the web**: ten short, original mind and word games played as
**Mind Trail** stages, plus a full mahjong solitaire adventure. **4,100 levels in 410 stages** across 12 game
modes, then endless play. Calm, offline, ad-free. Design specs: [docs/DESIGN-v3.md](docs/DESIGN-v3.md)
(look, campaigns, product layer; audit in [docs/AUDIT-v3.md](docs/AUDIT-v3.md)) and
[docs/DESIGN-v3.2.md](docs/DESIGN-v3.2.md) (simple Home, Mind Trail) and
[docs/DESIGN-v3.3.md](docs/DESIGN-v3.3.md) (four new games, stage-reward unlocks), building on
[docs/DESIGN-v2.md](docs/DESIGN-v2.md) (game rules, curve, stars, XP, Focus Score).

## Focus games

| Game | Skill | In short |
|---|---|---|
| Spin Hunt | Attention | Tap 1, 2, 3 ... in order on a spinning board before the clock runs out. Rings counter-rotate, digits tumble, decoys appear, the board sways and flips as levels rise. |
| Glow Grid | Memory | Tiles light up; tap every one once they go dark. The grid turns and flickers later on. |
| Word Vine | Words | Find the hidden word from a small tray of letters before the clock runs out; leaf marks show rooted, loose and bare letters. Real-word guesses from level 10. |
| Sum Sprint | Speed | Mental arithmetic against a per-question timer, six tiers of problems. |
| Ink Clash | Flexibility | Tap the ink colour or the word, as the rule card says; the rule switches. Colour-blind-safe palette. |
| Letter Drift | Words | Tap floating letters in order to make a word; any real word from those letters counts. A decoy letter joins later. |
| Stepping Stones | Memory | Stones light up one by one; tap the path back. Later: walk it back in reverse, ripples, drifting stones. |
| Odd Bloom | Attention | Find the one glyph that differs, in growing grids with visual noise. |
| Twin Turn | Logic | One of four shapes is the one on top, only turned; the others are mirror images or changed. |
| Next Up | Logic | Fill the gap in a number sequence (every puzzle is checked to have one answer). |

- **A 200-level campaign per game** (20 named stages of 10, each ending in a boss), then endless
  levels on one shared curve: every level a little harder than the one before, a **boss every 10th**, new twists switching on at fixed levels, and time limits that keep
  tightening after level 150. Every level is seeded, so level N is the same for everyone.
- **Mind Trail:** short brain games, three per stage (about 4 minutes), weakest skill first. Finish a
  stage and go straight on to the next; the first stage of each day is your daily goal and grows the streak.
- **Hooks without nagging:** streaks with rain checks, 1-3 stars per level, XP and player levels with
  ranks, a new game for each early Mind Trail stage (1, 2, 3, 5, 7, 9, 12) and themes by player level, a Focus
  Score across six skills that only rises, personal records, three daily quests, a weekly goal and 40 trophies. No ads, no purchases,
  no loot boxes; the only notification is an opt-in daily reminder.

## Campaigns

| Campaign | Levels | Stages | About |
|---|---|---|---|
| Ten brain games | 10 × 200 | 10 × 20 | 3 to 5 h each, about 43 h in total |
| Mahjong Solitaire | 2,000 | 200 (100 chapters, 5 Journeys) | about 320 h |
| Zen Hunt | 100 | 10 | about 12 h |
| **Total** | **4,100** | **410** | about 390 h, then endless |

The Journey tab shows progress and an honest estimate of the time left (planning numbers from
`node tools/time-estimate.mjs`, not a deadline).

## Mahjong solitaire

- **2,000 levels in 100 chapters, then endless.** 22 hand-designed boards (32 to 144 tiles)
  plus one-of-a-kind generated boards every third level.
- **Difficulty that rises every level** from a small 32-tile first board, with a boss every 10; each deal is measured by random play so
  "hard" really means hard. **Every deal can be cleared**; smart shuffle keeps it solvable.
- Hints from a real solver, unlimited undo, a daily board, stars, best times.
- **Zen Hunt:** the untimed "find the numbers in a shape" mode.

Large, clear targets (44 px minimum), phone, tablet and landscape layouts, text size (S to XL),
high contrast, Reduce motion, 8 themes, sound and haptics toggles, auto-save, backup and restore by
code, a share card, and native in-app review at good moments (never from a button, never with a
pre-prompt). No ads, no tracking, no network needed.

## Project layout

```
www/                 the game (plain HTML/CSS/JS ES modules, no build step)
  js/engine.js       rules, solvable dealing, shuffle, solver (pure logic)
  js/layouts.js      board shapes + procedural board generator
  js/levels.js       level plan: difficulty curve, deal selection, chapters, rewards
  js/faces.js        SVG tile artwork
  js/hunt.js         Zen Hunt puzzles
  js/progress.js     shared curve, stars, XP, Focus Score, streaks, Mind Trail stages (pure logic)
  js/games/*.js      the six focus games (build(level) is pure; mount() draws), trials.js runner
  js/shell.js        intro / play HUD / pause / results / Mind Trail flow
  js/hub.js          home hub and the Progress screen
  js/campaigns.js    campaign lengths, stages, time estimates (pure logic)
  js/journey.js      Journey screen and the path level maps
  js/achievements.js, quests.js, meta.js, trophies.js   badges, daily quests, weekly goal, records
  js/onboard.js, rate.js, remind.js, share.js, backup.js, native.js, settings2.js   product layer
  js/app.js          UI wiring, tab bar, mahjong and Zen Hunt screens
  css/v3/            design tokens and the v3 screen styles
tools/               store-assets.mjs (listing images), time-estimate.mjs (§5 time to finish)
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

- `npm test`: unit tests (engine solvability across the whole level range, campaigns, quests,
  achievements, rate rules, reminders, backup, share texts, theme contrast, time estimates, copy rules).
- `npm run test:e2e`: the real UI driven with touch taps on 5 phone and tablet profiles, plus the v3
  viewport matrix (`tests/e2e/v3.e2e.mjs`: every screen at the 10 audit viewports, with XL text and
  high contrast, checking overflow, 44 px targets, clipped text and primary buttons).
  `BROWSER=webkit npm run test:e2e` runs the same tests in WebKit, the engine iPhones use.
- CI also installs the app on an **Android 14 emulator**: it drives the debug build inside
  its WebView, smoke-tests the signed and minified release build, and launches the iOS app
  on an iPhone simulator.

## Publishing

See **[PLAY_STORE.md](PLAY_STORE.md)** for signing, the release workflow, store listing
assets (`fastlane/metadata/android/en-US`) and the Play Console checklist.

## Open source credits

- [Capacitor](https://capacitorjs.com) (MIT) wraps the web game as native Android and iOS apps.
- The *Turtle* layout and mahjong tile suits are traditional and in the public domain.
- PRNG: mulberry32 (public domain). Hash: FNV‑1a (public domain).
- Word list: [SCOWL](http://wordlist.aspell.net/) by Kevin Atkinson (Copyright 2000-2016, permissive
  notice in [www/licenses.html](www/licenses.html) and `tools/words/SCOWL-Copyright.txt`), via the
  [wordlist-english](https://www.npmjs.com/package/wordlist-english) npm package 1.2.1 (MIT).
  [cuss](https://www.npmjs.com/package/cuss) 2.2.0 (MIT, Titus Wormer) filters it at build time; its
  data is not shipped. `node tools/build-words.mjs` rebuilds `www/js/words/` (see `tools/words/`).

All game code and tile artwork in this repository are original.

License: MIT
