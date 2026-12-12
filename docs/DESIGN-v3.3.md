# Tilebloom 3.3 — four new brain games, word data, a firmer start

Status: design spec, not implemented. Builds on DESIGN-v3.2.md and GAME-API.md. Target version 3.3.0.

User request: "Add more brain games like wordle etc and make it little difficult and hooked in the
beginning".

What this spec adds:

1. Four new Mind Trail games (10 in total): **Word Vine** (guess a hidden word), **Letter Drift**
   (anagrams), **Stepping Stones** (sequence memory), **Twin Turn** (mental rotation).
2. A bundled offline English word list (answers + valid words).
3. A harder, faster-moving start for all games, with a game unlock as the reward for early stages.
4. Integration, save compatibility, tests, store copy.

Hard constraints kept: `data.schema` stays 2; new state lives under `data.v3`; `data.v3.rev` stays 1;
`body.className` is written only by `applySettings()` (`theme-<id>`), no game adds a body class; no
runtime dependencies; no IQ or medical wording (tests/copy.test.js); every design is our own.

Numbers marked "measured" come from a scratch prototype run against the real `progress.js` with the
new curve of §4.1 and against the real npm packages of §3. Nothing in the repo was changed.

---

## 1. Overview

| Id | Name | Skill | Pitch | Session |
|---|---|---|---|---|
| `vine` | Word Vine | Words (new) | Find the hidden word from a small tray of letters before the clock runs out. | 30–85 s |
| `drift` | Letter Drift | Words (new) | Floating letters, one word: tap them into order. | 35–70 s |
| `stones` | Stepping Stones | Memory | Stones light up one by one. Walk the same path. | 40–90 s |
| `twin` | Twin Turn | Logic | Find the shape that is the same one, just turned. | 35–75 s |

Why these four: the six existing games cover visual search (Spin Hunt, Odd Bloom), spatial pattern
memory (Glow Grid), arithmetic speed (Sum Sprint), rule switching (Ink Clash) and number patterns (Next
Up). Missing were language, ordered memory and spatial reasoning. Game id `turn` is not used because
`ICONS.turn` already exists as a generic icon.

Names were not trademark-checked. Search Google Play and the App Store before release. Alternates:
Word Vine → "Root Word", "Letter Garden"; Letter Drift → "Petal Mix"; Stepping Stones → "Stone Path";
Twin Turn → "Turn Match".

All four follow GAME-API.md: `build(level)` is pure and deterministic
(`mulberry32(hashString(id + '-' + level))`), the spec starts from `baseSpec(id, level)`, `news` is set
only on the first level of a feature, timing uses `api.clock` only. Feature thresholds are given on
`t = trend(level)` and, in brackets, as the level they land on under the new curve (§4.1).
Bosses are every 10th level, as now.

Minimum tap target in all four games: 44×44 CSS px at 320 px width (the existing e2e floor is 40).

---

## 2. New games

### 2.1 Word Vine (`vine`) — skill: Words

**Pitch.** A hidden word, a small tray of letters, a few guesses, one clock.

**How it differs from the well-known daily word game.** No 5×6 grid of squares, no green/yellow/grey, no
one-word-a-day, no emoji share grid, no "-dle" name. Ours has: a tray of 8–15 letters instead of a
keyboard (this is also what makes it work one-handed at 320 px), 200 levels with word length 4→6, a
clock, starting hints, placed letters that carry up into the next guess, leaf-shaped slots on a stem,
and feedback shown by fill and shape.

**Rules**

- One hidden word per level (`spec.answer`), length `len`.
- The tray holds `T` letters: every letter of the answer plus decoys. Only tray letters can be typed.
- A guess fills all `len` slots. Tap **Check** to submit. After a guess each letter is marked:
  - **Rooted**: right letter, right place.
  - **Loose**: in the word, other place.
  - **Bare**: not in the word.
  Repeated letters are marked the standard way: rooted first, then loose left to right, limited by how
  often the letter occurs in the answer.
- **Roots carry up**: rooted letters are pre-filled in the next guess row (tap one to change it). This
  saves typing under the clock.
- `H` starting hints: with `H = 1` the first letter is rooted before the first guess.
- Free guesses: until level 25 any letter combination is accepted. From `t ≥ 0.50` [level 26]
  ("New: every guess must be a real word") a guess must be in the valid list (§3). A rejected guess
  shakes, shows "Not in the word list", costs no guess; the clock keeps running.
- Win: the guess equals the answer. Lose: `G` guesses used or the clock at 0. On a loss the answer is
  shown ("The word was PLANT").
- Tray keys remember what was learned: rooted, loose or bare. Bare keys stay tappable.

**Controls (320 px)**

```
 Guess 2 of 6                    timer bar (HUD)
 w i r e   ← older guesses, compact rows, 28 px
 (W)(A)(·)(·)   ← active row, slots 48 px
 ┌────┬────┬────┬────┐
 │ W  │ I  │ R  │ E  │   tray: 4 columns when T ≤ 8, else 5
 │ O  │ A  │ D  │ U  │   keys ≥ 54×48 px (5 columns at 320 px)
 └────┴────┴────┴────┘
 [  ⌫  Delete  ] [   Check   ]   two buttons, 52 px high
```

- Tap a key: fills the next empty slot. Tap a filled slot: clears it. Delete: clears the last filled
  slot. Check is disabled until the row is full.
- Height budget at 320×568, worst case (G = 5, three tray rows): history 4 × 30 + active 52 + tray
  156 + buttons 52 + gaps 24 = 404 px. If the stage is shorter, history rows shrink to 24 px and only
  the last three are shown.
- Tray order is fixed for the level (shuffled once in `build`), so the thumb learns it.
- Hardware keyboard (web): letters, Backspace, Enter.

**Difficulty, level 1 → 200**

| Knob | Rule |
|---|---|
| Word length `len` | 4 while `t < 0.30` [1–9]; 5 while `t < 0.60` [10–37]; 6 after [38+] |
| Hints `H` | 1 in the first part of each length band: `t < 0.25` [1–6], `0.30 ≤ t < 0.45` [10–20], `0.60 ≤ t < 0.70` [38–53]; else 0. Bosses: always 0 |
| Tray `T` | `min(15, len + 3 + floor(7·t))` → 8 … 15 |
| Guesses `G` | 6 while `t < 0.45` [1–20]; 5 while `t < 0.75` [21–64]; 4 after [65+] |
| Real words only | `t ≥ 0.50` [26+] |
| Repeated letters in the answer | only from `t ≥ 0.70` [54+] ("New: a letter can appear twice") |
| Answer pool | tier A (most common) while `t < 0.50`; tiers A + B after (§3.3) |
| Clock | `bits = (len − H) · log2(T)`; `timeMs = (30 + 3.4·bits) · (1.12 − 0.42·d) · ts · (boss ? 0.8 : 1)` seconds, stored in ms rounded to 10 ms |

The clock formula drops a little every level (through `d`), so every level is strictly harder than the
one before even when nothing else changes. Measured:

| Level | len | H | T | G | Real words | Clock |
|---|---|---|---|---|---|---|
| 1 | 4 | 1 | 8 | 6 | no | 63.8 s |
| 9 | 4 | 0 | 9 | 6 | no | 72.7 s |
| 10 (boss) | 5 | 0 | 10 | 6 | no | 68.4 s |
| 25 | 5 | 0 | 11 | 5 | no | 80.6 s |
| 49 | 6 | 1 | 13 | 5 | yes | 76.7 s |
| 50 (boss) | 6 | 0 | 13 | 5 | yes | 69.5 s |
| 99 | 6 | 0 | 14 | 4 | yes | 80.5 s |
| 100 (boss) | 6 | 0 | 14 | 4 | yes | 64.4 s |
| 199 | 6 | 0 | 15 | 4 | yes | 76.2 s |
| 200 (boss) | 6 | 0 | 15 | 4 | yes | 60.9 s |

The clock is the limit, not the expected time: a typical solve uses about half of it.

Difficulty measure for tests/difficulty.test.js: `m = bits · (bits / (timeMs/1000)) · 6 / G`, `every: 2`.
Measured: no drop and no flat stretch over 1..200, every boss above the level before it, m(200) ≈ 10.7 × m(1).

**Tray building (in `build`)**: start with the answer's distinct letters; add decoys drawn without
replacement, weighted towards common letters (`etaoinsrhldcumfpgwybvk`; never q, x, z, j as decoys);
require ≥ 2 vowels when `T ≤ 8`, ≥ 3 otherwise; when real words are required, redraw (up to 40 seeded
tries) until at least 30 valid words of length `len` can be spelled from the tray. Measured over levels
26–200: the minimum was 297 spellable valid words, so the redraw rarely runs.

**Answers per level**: a pure, memoised table for levels 1..200. For each length band take a seeded
shuffle of that length's answer pool and give each level the first unused word that meets its rules
(tier, no repeated letters before level 54). No answer repeats within 1..200. Endless levels (201+):
6-letter pool, index `(level − 201) mod poolSize`.

**Stars** (`q` passed to `api.finish`): `need = G ≥ 5 ? 2 : 1`;
`guessPart = clamp((G − used) / need, 0, 1)`; `timePart = clamp((left / time) / 0.35, 0, 1)`;
`q = 0.6·guessPart + 0.4·timePart`. Goal line: "3 stars: guesses to spare and time on the clock".
Solving on the last guess is always 1 star. Score: `round((100·len + 400·guessPart + 300·left/time) · (1 + d))`.

**Fail / success**: pass = solved. On a fail `progress = best rooted count in any guess / len` and
`near = "4 of 5 letters rooted"` (§4.5). Stats: Guesses `3/6`, Time `41 s`.

**HUD**: timer bar; `setProgress(used, G)`; `setPrompt('Guess 2 of 6')`; no lives.

**Coach (level 1 in the guided first stage)**: the clock does not start until the first guess is
checked. Bubble: "Tap letters, then Check. Filled leaf = right place."

**Look and accessibility**

- Slots are leaf shapes (`border-radius: 60% 12% 60% 12%`, alternating direction) along a thin stem.
- One hue only (`--sk-words`), so nothing depends on telling two colours apart:
  - Rooted: solid fill, dark letter, small root mark (▾) under the slot.
  - Loose: no fill, 2 px dashed outline, small ↔ mark in the corner.
  - Bare: 45% opacity, dotted hairline, letter struck through.
- Letter/fill contrast ≥ 4.5:1 in all eight themes (add to tests/contrast.test.js).
- Each marked slot and tray key has an `aria-label` ("W, rooted", "A, in the word, other place",
  "D, not in the word"); a polite live region reads the result of each guess.
- Reduced motion: no leaf-unfurl or shake; marks appear with a 150 ms fade, a rejected guess shows the
  message only.

**Spec fields**: `{ ...base, news, len, hints: [0] | [], tray: ['w','i',…], guesses, strict, repeats,
answer, bits, timeMs }`. Exports for tests: `build`, `mark(guess, answer) → ['root'|'loose'|'bare']`,
`spellable(tray, len) → number`, `answerFor(level)`.

### 2.2 Letter Drift (`drift`) — skill: Words

**Pitch.** Letters float on the water. Tap them in order to make the word.

**Rules**

- Trial game on the shared runner (trials.js): one scrambled word per trial, its own deadline, 3 lives.
- Tap tiles to fill the slots left to right. When the last slot fills, the word is checked
  automatically. **Any valid word that uses the right tiles is accepted** (STALE / LEAST / STEAL all
  count), checked against the valid list (§3).
- Not a word: the tiles slide back, no life lost, the deadline keeps running. Only a timeout costs a
  life; the answer is then shown.
- From tier 4 one tile is a decoy that belongs to no solution ("New: one letter does not belong").
- 6 words per level, 8 on a boss.

**Controls**: tiles ≥ 52×52 px in two loose rows (at most 7 tiles: 4 + 3); slots 44 px; tap a filled
slot to send its tile back; a 48 px **Shuffle** button re-scatters the tiles (free). Tiles bob ±6 px;
positions are stable enough that a tap never misses because of the motion (hit box is the resting
position).

**Difficulty**: tiers with a rising share, the same pattern as Sum Sprint (`tier`, `pTop`).

| Tier | From | Top words | Rest |
|---|---|---|---|
| 1 | level 1 | 4 letters | 3 letters |
| 2 | `t ≥ 0.30` [10] | 5 letters | 4 letters |
| 3 | `t ≥ 0.50` [26] | 6 letters | 5 letters |
| 4 | `t ≥ 0.70` [54] | 6 letters + 1 decoy tile | 6 letters |
| 5 | `t ≥ 0.80` [82] | 6 letters + decoy, tier B words | tier 4 |

`pTop` climbs 0.60 → 0.85 across a tier and to 1.0 by level 200 in tier 5. Deadline per word =
`letters × perLetterMs`, `perLetterMs = (3.6 − 1.4·d) · 1000 · ts · (boss ? 0.9 : 1)`. Measured:

| Level | Tier | pTop | Per letter | Deadline, top word | Words |
|---|---|---|---|---|---|
| 1 | 1 | 0.60 | 3.38 s | 13.5 s (4 letters) | 6 |
| 10 (boss) | 2 | 0.60 | 2.85 s | 14.2 s (5) | 8 |
| 25 | 2 | 0.83 | 2.89 s | 14.5 s (5) | 6 |
| 50 (boss) | 3 | 0.81 | 2.35 s | 14.1 s (6) | 8 |
| 100 (boss) | 5 | 0.66 | 2.12 s | 12.7 s (6 + decoy) | 8 |
| 200 (boss) | 5 | 1.00 | 1.96 s | 11.8 s (6 + decoy) | 8 |

Measure: `m = (tier + pTop) · 1000 / perLetterMs`, `every: 2` (measured: monotone, m(200) ≈ 6.4 × m(1)).

`build` guarantees for every trial: the shown order is not itself a valid word; no tile order is forced
by duplicates; with a decoy, removing any other tile gives no valid word (so the decoy is unambiguous).

**Stars**: the trial runner's `q` (lives and speed); goal line = `GOAL` from trials.js. Runner change
needed: `opts.accept(trial, value) → boolean` (default: `String(value) === String(trial.answer)`), and
an `opts.softMiss` path for "not a word" (feedback, no life).

**Accessibility**: letters are dark on a light tile in every theme (no colour meaning). Reduced
motion: tiles do not bob and move to their slot with a 100 ms fade. Each tile is a `<button>` with the
letter as its label; slots announce "slot 2 of 5, empty".

**Spec trial**: `{ letters: ['t','s','a','e','l'], len: 5, answer: 'least', decoy: null }`. Exports:
`build`, `solutions(letters, len) → string[]`, `tierFor`, `topShare`.

### 2.3 Stepping Stones (`stones`) — skill: Memory

**Pitch.** Stones light up one by one. Tap them back in the same order.

**Rules**

- `N` round stones sit scattered on a pond (fixed for the level, drawn from a jittered 4×5 grid so no
  two touch).
- Each round: `k` stones light in turn (`stepMs` each, 250 ms gap), then the player taps the same
  stones in the same order within `recallMs`.
- A wrong tap or a timeout is a slip: one of 3 lives is lost, the correct path replays quickly, the
  next round starts. 5 rounds per level, 7 on a boss. Pass = finish the rounds with a life left.
- Later features: **Walk it back** (some rounds are recalled in reverse order; the prompt and a ↩ badge
  say so before the stones light), **Ripples** (one or two other stones flicker with a dashed ring
  during the show; they are not part of the path), **Drifting stones** (after the show all stones glide
  about one stone-width to new places, keeping their neighbours).

**Controls**: stones ≥ 52 px diameter, centres ≥ 64 px apart at 320 px. Tapped stones show their order
number so the player sees where they are in the path.

**Difficulty**

| Knob | Rule |
|---|---|
| Stones `N` | 6 `t < 0.25` [1–6]; 7 [7–12]; 8 `t ≥ 0.35` [13–25]; 9 `t ≥ 0.50` [26–53]; 10 `t ≥ 0.70` [54+] |
| Path lengths | `total = round(R · (3 + 4.2·d))` spread over the `R` rounds, rising; one step moves from the first round to the last when the first is above 3 and the last below 8; no round longer than 8 |
| Step time | `stepMs = 720 − 320·d` (not rounded to whole ms, so it falls every level) |
| Recall time | `(2 + 1.0·k) · ts` s per round |
| Walk it back | `t ≥ 0.45` [21]; share of rounds `0.2 + 0.4·d` |
| Ripples | `t ≥ 0.60` [38] |
| Drifting stones | `t ≥ 0.75` [65] |

| Level | N | Rounds | Path lengths | Step | Features |
|---|---|---|---|---|---|
| 1 | 6 | 5 | 3, 3, 4, 4, 4 | 669 ms | — |
| 10 (boss) | 7 | 7 | 3 … 6 | 620 ms | — |
| 25 | 8 | 5 | 4 … 7 | 558 ms | reverse |
| 50 (boss) | 9 | 7 | 5 … 7 | 494 ms | reverse, ripples |
| 100 (boss) | 10 | 7 | 5 … 8 | 436 ms | all |
| 200 (boss) | 10 | 7 | 7 … 8 | 402 ms | all |

Measure: `m = N · (sum of path lengths) / stepMs`, `every: 2` (measured: monotone, longest path 8,
m(200) ≈ 7.7 × m(1)).

**Stars**: same rule as Glow Grid ("3 stars: a flawless run, no slips"; one slip = 2 stars). Fail:
`progress = rounds finished / R`, `near = "1 round to go"`.

**Accessibility**: a lit stone is larger, filled and has a thick ring (brightness and shape, not hue);
a ripple is a dashed ring with no fill. Reduced motion: no scale or glide; lit = filled + ring shown
instantly, drifting stones cross-fade to their new places over 300 ms (the feature stays, the motion
goes). Stones are buttons labelled "stone 3"; the live region says "Watch", "Your turn", "Your turn, in
reverse".

**Coach**: round 1 has no recall timer; bubble "Watch the stones, then tap them in the same order".

### 2.4 Twin Turn (`twin`) — skill: Logic

**Pitch.** One of four shapes is the same as the one on top, only turned. Find it.

**Rules**

- Trial game on the shared runner: a target shape on top (cells on a small grid, drawn as rounded
  petals), four option cards below in a 2×2 grid. Exactly one option is the target rotated. The others
  are mirror images or shapes with one cell moved.
- Tap the twin before the deadline. 3 lives. 10 trials, 12 on a boss.

**Controls**: option cards ≥ 136×104 px at 320 px (`data-v="0..3"`), 8 px gaps. Target card 120 px.

**Difficulty**: tiers with a rising share (`tier`, `pTop`), like Sum Sprint.

| Tier | From | Shape | Wrong options | Turns |
|---|---|---|---|---|
| 1 | level 1 | 4 cells on 3×3 | 3 with one cell moved | 90° steps |
| 2 | `t ≥ 0.25` [7] | 5 cells on 3×3 | 1 mirror, 2 moved | 90° steps |
| 3 | `t ≥ 0.35` [13] | 5–6 cells on 4×4 | 2 mirrors, 1 moved | 90° steps |
| 4 | `t ≥ 0.50` [26] | 6 cells on 4×4 | 3 mirrors (each at its own turn) | 45° steps |
| 5 | `t ≥ 0.70` [54] | 7 cells, two cells hollow | mirrors and swapped hollow cells | 45° steps |
| 6 | `t ≥ 0.80` [82] | 8 cells on 5×5, target shown turned too | as tier 5 | any 45° step |

Deadline `= (9 − 4·d) · 1000 · ts · (boss ? 0.9 : 1)` ms. Measured:

| Level | Tier | pTop | Deadline | Trials |
|---|---|---|---|---|
| 1 | 1 | 0.60 | 8.36 s | 10 |
| 10 (boss) | 2 | 0.73 | 6.97 s | 12 |
| 25 | 3 | 0.83 | 6.98 s | 10 |
| 50 (boss) | 4 | 0.81 | 5.55 s | 12 |
| 100 (boss) | 6 | 0.66 | 4.91 s | 12 |
| 200 (boss) | 6 | 1.00 | 4.47 s | 12 |

Measure: `m = (tier + pTop) · 1000 / deadlineMs`, `every: 2` (measured: monotone, m(200) ≈ 8.2 × m(1)).

`build` guarantees: shapes are connected; from tier 2 the target is chiral (no rotation equals its
mirror); no wrong option equals the target under any rotation; exactly one option does. Pure helpers:
`canon(cells)` (smallest of the 4 rotations after normalising), `mirror(cells)`, `isChiral(cells)`.

**Stars**: trial runner `q`; `GOAL` from trials.js. **Accessibility**: all shapes use one colour with a
2 px outline; hollow cells differ by fill, not hue. Reduced motion: options do not spin in. Option
cards have labels "option 1"…"option 4"; this game is visual by nature, so there is no non-visual
equivalent (same as Odd Bloom).

**Coach**: trial 1 untimed; bubble "Which one is the same shape, just turned?" (add to `COACH_TEXT`).

---

## 3. Word data

### 3.1 Source and licence (checked)

| What | Package | Version | Licence | Use |
|---|---|---|---|---|
| Word source | `wordlist-english` (npm) | 1.2.1 | package.json: MIT. Data: SCOWL, "Copyright 2000-2016 by Kevin Atkinson", permission "to use, copy, modify, distribute and sell these word lists … for any purpose … without fee", provided the copyright and permission notice appear in all copies and supporting documentation | devDependency; build-time input |
| Profanity list | `cuss` (npm) | 2.2.0 | MIT (Titus Wormer) | devDependency; build-time filter only, its data is not shipped |

I downloaded both tarballs and read the licence files. Points that matter:

- The SCOWL `Copyright` file in the package lists the sources per size. Sizes 10–60, which are all we
  use, come from public-domain lists (Moby Words, Brian Kelk's frequency list, 12Dicts, the Jargon File
  lists), a WordNet-derived inflection database (permissive, notice required) and VarCon (same licence
  as SCOWL, plus an Ispell BSD-style notice). The one source with a "display the notice prominently and
  include this text verbatim" rule (UKACD) enters only at size 80, which the package does not even
  ship (it stops at 70) and we do not use.
- Obligation: ship the SCOWL `Copyright` text verbatim. Put it in `www/licenses.html` (linked from
  Settings → About, "Word list credits") and in `tools/words/SCOWL-Copyright.txt`; credit both packages
  in README.md.
- Rejected: `@skedwards88/word_lists` (CC-BY-NC, not usable commercially), `naughty-words`
  (CC-BY-4.0, attribution chain for a block list is not worth it), `google-10000-english` style lists
  (derived from a corpus with unclear redistribution terms), `word-list` 4.1.0 (MIT, 275k words but no
  frequency information, so it cannot give a "common words" list).
- This is a licence reading, not legal advice.

### 3.2 Build step

New script `tools/build-words.mjs` (run by hand, output committed; not part of `npm test` or
`postinstall`). Input: the two devDependencies plus `tools/words/deny.txt`, `tools/words/deny-hard.txt`,
`tools/words/allow.txt`. Output: `www/js/words/answers.js`, `www/js/words/valid.js`.

Common rules: keep only `^[a-z]+$` (this drops proper nouns, which SCOWL keeps capitalised, plus
abbreviations with dots, apostrophes, hyphens and accents); lengths 3–6 only.

**Valid list** (what the player may type):

- Union of the `english`, `american`, `british`, `canadian` and `australian` files at sizes 10, 20, 35,
  40, 50, 55, 60. All dialects, so both "color" and "colour" are accepted.
- Remove words rated 2 ("sure") in `cuss`, and everything in `deny-hard.txt` (slurs). Ordinary words
  that `cuss` rates 0 or 1 ("black", "death", "fight") stay valid: rejecting them would look like a bug.
- Measured: 16,575 words (652 of 3 letters, 2,556 of 4, 5,096 of 5, 8,271 of 6).

**Answer list** (what the game may ask for):

- Only the `english` and `american` files at sizes 10 and 20 (the most common words; American
  spelling). Tier A = size 10, tier B = size 20.
- Prefer base forms: drop a word ending in -s, -es, -ed, -ies, -ied, -ing, -ier, -est when its stem is
  in SCOWL size ≤ 35.
- Block list, three layers:
  1. Automatic: drop every word that appears in `cuss` at any rating (1,788 entries; it also removes
     merely grim words such as "death", "kill", "drunk"), and any word whose stem does.
  2. `deny.txt`, hand-kept, one word per line with a `# reason` comment: slurs and insults, sexual and
     bodily terms, drugs and alcohol, weapons and violence, illness and death, religion, politics,
     ethnic and national terms, brand names, archaic or odd words ("borne", "physic" showed up in the
     prototype).
  3. A person reads the whole answer file once before release (about 2,800 words, 1–2 hours) and after
     every regeneration reads the diff.
- `allow.txt` re-admits false positives to the valid list only.
- Measured before the hand pass: 256 (3 letters), 772 (4), 842 (5), 943 (6) = 2,813 answers; tier A is
  about half of each. Words without a repeated letter (needed by Word Vine before level 54): 647 / 592 /
  443 for 4 / 5 / 6 letters. Word Vine needs 200 answers and Letter Drift about 1,300 trial words over
  200 levels, so there is room to cut the list hard in the hand pass.

### 3.3 File format and size

- `valid.js`: `export const VALID = { 3: 'aahaba…', 4: '…', 5: '…', 6: '…' }`. Each value is the sorted
  words of that length joined with no separator. Lookup is a binary search on fixed-width slices; no
  Set is built. `export function isWord(w)`.
- `answers.js`: `export const ANSWERS = { 3: { a: '…', b: '…' }, … }` (tier A and B strings, same
  format) plus `answersOf(len, tier)`.
- Measured: valid 87 KB raw, about 42 KB deflated; answers 14 KB raw, about 7 KB deflated. `www/` is
  1.9 MB today, so +5% on disk and about +50 KB in the APK/AAB (assets are deflated).
- Keeping it small: lengths 3–6 only (7-letter words would add 81 KB raw); no size-70 words; one shared
  valid list for both games; anagram index for Letter Drift built lazily in memory on first use
  (`Map` from sorted letters to words, per length).
- Both files are static ES-module imports of the two word games (no `fetch`, works offline and under
  `node --test`); add them to the `FILES` list in `www/sw.js`.
- English only in 3.3. The lists are data files, so another language is a later drop-in.

---

## 4. "A little difficult and hooked in the beginning"

Today a new player gets: Sum Sprint level 1 = twenty single-digit additions with 5.9 s each; Spin
Hunt level 1 = 7 numbers in 22 s; the first new feature in most games at level 17; and all six games
unlocked by about the end of stage 2, after which nothing new arrives. The plan below changes five
things.

### 4.1 Curve: start higher, climb faster

```js
// progress.js
export const trend = (n) => 0.16 + 0.74 * (1 - Math.exp(-(n - 1) / 40));   // was 0.05 + 0.85·(1 − e^(−(n−1)/45))
// ramp, curve, late, timeScale unchanged; firstLevelWith inverts the new trend
```

Same ceiling (0.90), so the late game is unchanged; the start moves from 0.05 to 0.16 and the time
constant from 45 to 40 levels. New level 1 is about as hard as old level 7, new 10 ≈ old 17, new 25 ≈
old 34, new 50 ≈ old 62, new 100 ≈ old 118, 200 ≈ 200.

Measured with the six existing `build()` functions (old → new):

| Game | Level 1 | Level 5 | Level 10 (boss) |
|---|---|---|---|
| Spin Hunt | 7 numbers / 22.2 s → 9 / 26.6 s | 8 → 10 numbers | 12 → 14 numbers |
| Glow Grid | 3×3, 2–4 lit → 3×3, 3–4 lit | 3×3 → 4×4 | 4×4, up to 5 → up to 6 lit |
| Sum Sprint | + only to 9, 5.9 s → + and − to 20, 5.6 s | tier 1 → tier 2 | tier 2 → tier 3 (two digits, small ×) |
| Ink Clash | 2.94 s → 2.79 s | 2.84 → 2.70 s | 3 → 4 colours and rule switching |
| Odd Bloom | 3×3, 6.8 s → 3×3, 6.4 s | 3×3 → 4×4 | 4×4, 6.3 → 5.9 s |
| Next Up | tier 1, 13.7 s → tier 2, 13.0 s | tier 1 → tier 2 | tier 2 → tier 3 |

First "New at this level" moment per threshold (old level → new level): t 0.25: 13 → 7; 0.30: 17 → 10;
0.35: 21 → 13; 0.45: 30 → 21; 0.50: 35 → 26; 0.60: 48 → 38; 0.75: 80 → 65. Every game now shows
something new inside its first 10 levels.

Details for the implementer:

- Sum Sprint and Next Up: tier 1 is no longer reached on its own (level 1 is tier 2 with 40% tier-1
  trials). `news` must stay `null` at level 1 (today `level === first` would fire there).
- I ran the whole unit suite against this curve in a scratch copy: all six "difficulty never drops"
  tests still pass; 11 tests that pin old numbers fail and need new expectations (§6.1).
- Existing players keep their level numbers and stars. Their next level is harder than it would have
  been (most at levels 10–60). §4.4 catches anyone this trips.
- XP per level uses `d`, so early levels pay about 4 XP more. No other XP change.

### 4.2 Game unlocks become stage rewards

Today games unlock by player level (XP). New rule: a game unlocks when the player has **completed N
Mind Trail stages**. It is a fixed, visible promise ("finish this stage to unlock Sum Sprint") instead
of a side effect of XP. Themes keep their player-level gates.

| Order | Game | Skill | Unlocks after stage | Was |
|---|---|---|---|---|
| 1 | Spin Hunt | Attention | start | start |
| 2 | Glow Grid | Memory | start | start |
| 3 | **Word Vine** | Words | start | new |
| 4 | Sum Sprint | Speed | 1 | start |
| 5 | Ink Clash | Flexibility | 2 | player level 2 |
| 6 | **Letter Drift** | Words | 3 | new |
| 7 | **Stepping Stones** | Memory | 5 | new |
| 8 | Odd Bloom | Attention | 7 | player level 3 |
| 9 | **Twin Turn** | Logic | 9 | new |
| 10 | Next Up | Logic | 12 | player level 4 |

A reward after each of the first three stages, then every two, then three: 1, 2, 3, 5, 7, 9, 12. At one
stage a day that is twelve days of something new; a keen player gets there in two sittings. Word Vine
is in the starting three because it is what the user asked for.

State and rules:

```js
data.v3.owned = null | ['spin', 'glow', 'vine', …]   // null = not migrated yet
```

- `GAME_META` entries get `stage` (0, 0, 0, 1, 2, 3, 5, 7, 9, 12). The `plv` field stays only as the
  3.2 value used by migration (`sum` 1, `ink` 2, `odd` 3, `nextup` 4; new games none).
- `stagesDone(data)` = `trail.stage − 1 + (stageComplete(trail) ? 1 : 0)` (derived, no new counter).
- `isUnlocked(id, data)` = `owned.includes(id)`.
- `grantUnlocks(data)` (called from `tickStage` when a stage completes, and after migration): adds every
  game with `stage ≤ stagesDone` to `owned`; returns the newly added games. `tickStage`'s result gets
  `games: [...]` next to the existing `unlocked` (themes).
- `migrateUnlocks(data)` (meta.js, runs when `owned` is null): `owned` = the three starters ∪ every 3.2
  game the old rule had unlocked (`playerLevel(xp) ≥ plv`) ∪ every game with `plays > 0` ∪ every game
  with `stage ≤ stagesDone`. **No existing player loses a game.** A veteran with 12+ stages gets all
  four new games at once.
- `UNLOCKS` / `nextUnlock(L)` list themes only. New `nextGameUnlock(data) → { id, name, stage, left } | null`.
- Journey cards and maps of locked games read "Finish Mind Trail stage N to unlock" with a
  **Play Mind Trail** button, instead of "Unlocks at player level N".

### 4.3 The Mind Trail planner with ten games

`planStage` keeps its shape (unlocked games not in the previous stage, weakest skill first, distinct
skills preferred, top up from the previous stage). Three additions:

1. **Stage 1 is fixed**: Spin Hunt, Glow Grid, Word Vine, in that order. A 25-second tap game that
   needs no explanation, then memory, then the word game as the finale.
2. **New game first**: if any unlocked game has `plays === 0`, exactly one of them (the earliest in
   `GAME_META` order) is slot 1 of the next stage. The other two slots come from the normal rule and
   exclude other unplayed games, so new games arrive one per stage, also for a veteran who got four at
   once.
3. `SKILL_ORDER` gains `'words'`. Because distinct skills are preferred, the two word games do not
   share a stage unless fewer than three skills are available.

With ten games each one comes round about every third stage; the ten campaigns (2,000 levels) take
roughly 670 stages.

### 4.4 Stages 1–5 for a new player

XP figures assume 2 stars per game and are estimates from the existing formulas.

| Stage | Games (level) | What the player meets | Reward at the end |
|---|---|---|---|
| 1 | Spin Hunt 1 (coach) · Glow Grid 1 · Word Vine 1 | Quick first win: 9 numbers, first tap untimed. Then 3–4 lit tiles. Then a 4-letter word with the first letter given, 8 tray letters, 6 guesses: winnable, but it takes two or three guesses. Player level 2 arrives after game 2 | **Sum Sprint unlocked**. Day-1 flame. +55 XP. About 238 XP: level 3 is one good run away |
| 2 | **Sum Sprint 1** (new) · two of Spin Hunt 2 / Glow Grid 2 / Word Vine 2 | Sums with subtraction from the first trial. Level 2s are visibly tighter | **Ink Clash unlocked**. Player level 3, then 4 (≈ 440 XP) |
| 3 | **Ink Clash 1** (new) · Sum Sprint 2 · one starter at level 2–3 | First rule-under-pressure game | **Letter Drift unlocked**. ≈ 640 XP: player level 5, **Lavender theme** |
| 4 | **Letter Drift 1** (new) · two others at level 2–3 | Second word game. No game unlock this stage; the card says "1 more stage to unlock Stepping Stones" | Stage bonus; the reward line counts down |
| 5 | three games at level 2–4 | Around here the first game reaches level 4–5: Glow Grid's board grows to 4×4, Spin Hunt has 10 numbers | **Stepping Stones unlocked** |

After that: Odd Bloom at 7, Twin Turn at 9, Next Up at 12; each game's first boss (level 10) arrives
around stages 25–30; theme unlocks continue at player levels 7, 9, 12, 15, 20.

Why this is "a little difficult" without a wall:

- Level 1 of every game sits where level 7 used to be. Target pass rates for a first-time player:
  about 90% at level 1, 75–80% at levels 2–5, 60% at a boss. Check with five fresh testers; tune only
  the start value 0.16 (0.12–0.20) if it is off.
- The first trial or round of each stage-1 game is untimed (existing coach mode; Word Vine and Stepping
  Stones add theirs).
- A failed game never blocks a stage (3.2 rule), and the primary button after a fail is "Try again".
- **Second wind**: after two fails in a row on the same level of a game, the next try is eased: every
  clock × 1.25 (Word Vine also +1 guess), at most 2 stars, a chip on the intro says "Extra time on this
  try". Cleared by a pass. State: `data.v3.fails = { [gameId]: { level, n } }`. Each game exports
  `ease(spec) → spec` (scale `deadlineMs`, `limit`, `recallMs`, `timeMs`, `perLetterMs`); the shell
  calls it when `n ≥ 2` and caps `q` at 0.79. `build(level)` itself stays pure and unchanged, so the
  difficulty tests are unaffected.

### 4.5 Visible progress and reward moments

| Where | Change |
|---|---|
| Home, Mind Trail card | New line `#wk-reward` under the stage row: "Unlocks Sum Sprint" with the game's icon when finishing the current stage unlocks a game; otherwise "2 stages to Stepping Stones"; hidden when all ten are owned. +22 px: at 320×568 the two primary buttons still fit (522 → 544 ≤ 568) |
| Stage-complete screen | Reward tile above the buttons: icon, "New game", "**Sum Sprint** unlocked". Primary button reads "Next stage: Sum Sprint". Also a stars line "7 of 9 stars" for the stage (from `trail.slots`) |
| Results, fail | **Near miss**: when `progress ≥ 0.75` the title is "So close" and one line says what was missing, from the new optional `near` string in `api.finish` ("4 of 5 letters rooted", "1 round to go", "2 numbers left", "1 more answer"). Trial games derive it in trials.js; Spin Hunt and Glow Grid add one line each |
| Results, pass with 1–2 stars | Existing `tip` line stays ("3 stars needs …"); the new games supply theirs |
| Results, any | The existing next-unlock bar (`#r-unlock`) shows the next game reward ("Stage 2 of 3 to Letter Drift") while games remain, then goes back to themes |
| Intro | "New at this level" (`news`) now fires within the first 10 levels of every game (§4.1) |
| Streak | Unchanged rules. Day 1 flame on the first stage; the stage-complete screen on day 1 adds "Finish a stage tomorrow for day 2" |
| Onboarding card 2 | Mentions the reward: "Three quick brain games make a stage. Each early stage unlocks a new game." |
| What's new (existing players) | "Four new games: Word Vine, Letter Drift, Stepping Stones, Twin Turn" · "Levels start a little harder and move faster" · "New games now unlock as you finish stages" |

No countdowns, no lives that refill over time, no pressure copy: the hook is "one more stage for the
next game", and it runs out by design after stage 12.

---

## 5. Integration

### 5.1 Skills and Focus Score

- `SKILLS` gains `{ key: 'words', name: 'Words', icon: 'text' }`; `--sk-words` token (suggest
  `#d9e86a`; verify with tests/contrast.test.js and `theme-colors.json`).
- A skill's rating becomes the mean of its **best K** game ratings, K = the number of 3.2 games in the
  skill: attention 2, memory 1, speed 1, flex 1, logic 2 (Next Up, Mahjong, now also Twin Turn), words 1.
- Focus Score becomes the mean of the **best five of the six** skills.
- Result: for every existing save both numbers are exactly what they were (unplayed new games rate 0
  and are never in the best K; Words rates 0 and is the dropped sixth). Playing a new game can only
  raise a number, never lower it. Add a test with a 3.2 fixture.
- Focus caption stays "Reflects your play in Tilebloom only."

### 5.2 Files

| File | Change |
|---|---|
| `www/js/games/vine.js`, `drift.js`, `stones.js`, `twin.js` | New modules per §2 |
| `www/css/games/vine.css`, `drift.css`, `stones.css`, `twin.css` | New; classes prefixed with the game id |
| `www/js/words/answers.js`, `valid.js` | Generated (§3) |
| `tools/build-words.mjs`, `tools/words/{deny,deny-hard,allow}.txt`, `tools/words/SCOWL-Copyright.txt` | New |
| `www/licenses.html` | New; SCOWL copyright text; linked from Settings → About |
| `www/js/games/index.js` | Register the four games (order = `GAME_META`) |
| `www/js/games/trials.js` | `opts.accept`, `opts.softMiss`, `near` in `finish`; `COACH_TEXT` for `drift`, `twin` |
| `www/js/games/*.js` (six existing) | `ease(spec)`; `near` for Spin Hunt and Glow Grid; Sum Sprint / Next Up `news` null at level 1 |
| `www/js/progress.js` | New `trend` and `firstLevelWith`; `SKILLS` + words; `GAME_META` (10 entries, `stage`); `ALL_GAME_IDS`; `skills()` best-K; `focus()` best five; `isUnlocked` via `owned`; `stagesDone`, `grantUnlocks`, `nextGameUnlock`; `planStage` rules of §4.3; `tickStage` returns `games`; `UNLOCKS` themes only |
| `www/js/storage.js`, `www/js/meta.js` | `v3.owned: null`, `v3.fails: {}` in both defaults; `migrateUnlocks`; records `levelsTotal` 4,100 |
| `www/js/campaigns.js` | `CAMPAIGNS`, `CAMPAIGN_IDS`, `FOCUS_IDS`, `NAMES` + four games (200 levels, 20 stages each); `AVG_SECONDS` for the four and re-measured values for the six (run `tools/time-estimate.mjs`; add the four games to it); totals become 4,100 levels / 410 stages, 2,000 / 200 for the brain games |
| `www/js/journey.js` | Four more campaign cards and maps (driven by `CAMPAIGN_IDS`); locked-card text and button (§4.2) |
| `www/js/hub.js` | `#wk-reward`; totals 4,100 / 410; skills list shows six bars (data-driven) |
| `www/js/shell.js` | `ease` + `fails` handling; near-miss title/line; reward tile and button label on the stage-complete screen; stage stars line; `unlockHTML` handles game rewards from `tickStage` |
| `www/js/onboard.js` | Card copy; ring art shows the three starters; "4,100"; `WHATS_NEW['3.3.0']` |
| `www/js/achievements.js`, `trophies.js` | `FOCUS_IDS` grows automatically (campaign, star and boss trophies include the new games). Keep `all-six` (id and target 6, text "Play six different brain games"); add `all-ten` "Full Bouquet" (play all ten), `vine-10` "Word Gardener" (solve 10 Word Vine words), `vine-2` "Green Thumb" (solve one with at most 2 guesses). Counter `v3.counters.vineIn2`; the others derive from `games.vine` |
| `www/js/icons.js` | `vine`, `drift`, `stones`, `twin` icons (original line art, same 24 px grid) |
| `www/index.html` | `#wk-reward`; stage-complete reward tile; licences link; game CSS links |
| `www/css/v3/tokens.css`, `hub.css`, `flow.css` | `--sk-words`; reward line; reward tile; near-miss style |
| `www/sw.js`, `www/js/native.js`, `package.json` | New files in `FILES`; `CACHE` → `tilebloom-v10`; version 3.3.0; devDependencies `wordlist-english@1.2.1`, `cuss@2.2.0` |
| `www/dev/play.html` | Works unchanged (`?game=vine&level=26`) |
| `docs/GAME-API.md` | `ease`, `near`, `accept`, `softMiss` |

### 5.3 Save compatibility

- `data.schema` 2, `data.v3.rev` 1. New keys: `v3.owned`, `v3.fails`, `v3.counters.vineIn2`.
  `data.games.{vine,drift,stones,twin}` are created by `ensureGames` (same shape as the others).
- 3.2 save opened in 3.3: `migrateUnlocks` fills `owned` (§4.2); `ensureV3` fills the rest. Levels,
  stars, XP, streak, trail, Focus Score and skill numbers are untouched. A stage planned in 3.2 and
  half played keeps its slots.
- 3.2 backup restored into 3.3: same path. 3.3 backup restored into 3.2: unknown keys and games are
  ignored, with one gap: a half-played stage that contains a new game id would not open in 3.2.
  Downgrades are not offered by the stores; accept, or have `backup.js` export `trail.slots = null`
  when a slot's game is not one of the 3.2 six (the stage is simply re-planned).
- `body.className` is not touched; the word games' colours come from tokens under `.theme-<id>`.

---

## 6. Tests

### 6.1 Unit (`tests/`)

| File | Add / change |
|---|---|
| `difficulty.test.js` | Four entries in `GAMES` with the measures of §2 (`every: 2`). Update the three pinned assertions that the new curve breaks (glow cells 1..9, sum/nextup "past the last tier at 80" → 65, ink level-1 deadline `> 2800` → `> 2700`) |
| `progress.test.js` | New curve values; `trend(1) === 0.16`; still strictly rising in [0, 1]. `skills`/`focus` unchanged for a 3.2 fixture and never lower after a new-game session. `isUnlocked` via `owned`; `grantUnlocks` at stages 1, 2, 3, 5, 7, 9, 12; `nextGameUnlock`. `planStage`: stage 1 is spin, glow, vine; an unplayed unlocked game is slot 1 and there is only one per stage; no repeat of the previous stage with ≥ 6 games; deterministic |
| `meta.test.js` | `migrateUnlocks`: fresh save → three starters; 3.2 save at player level 4 → the six old games plus stage-earned new ones; a game with `plays > 0` is always owned; idempotent. `levelsTotal` 4,100 |
| `game-spin/glow/ink/sum/…` | Feature levels and formulas pinned to the old curve (7 tests failed in my scratch run: grid thresholds, news levels, shuffle threshold, spin table) |
| New `game-vine.test.js` | For levels 1..200: answer is in the answer list and the valid list, has length `len`, no repeated letter before level 54; all 200 answers distinct; tray has `T` distinct letters and contains the answer's letters; hint positions are in range; from level 26 at least 30 valid words are spellable; `mark()` cases incl. repeated letters (answer "level", guess "eerie"); `mark(answer, answer)` is all rooted; **solvability**: a simple solver (filter the spellable candidates by feedback, guess the first) solves every level within `G` guesses under the level's rules; build is deterministic and JSON-serialisable |
| New `game-drift.test.js` | Every trial: `answer` uses exactly the non-decoy tiles, is in the answer list; shown order is not a valid word; `solutions()` is non-empty and contains `answer`; with a decoy no other tile can be the one left out; tier/pTop monotone |
| New `game-stones.test.js` | Path stones are distinct per round and within `N`; lengths ≤ 8 and non-decreasing within a level; stone centres ≥ 1 stone apart; feature thresholds; ripples never on path stones |
| New `game-twin.test.js` | Exactly one option matches the target under rotation (independent check via `canon`); mirrors of chiral shapes never match; shapes connected and inside the grid |
| New `words.test.js` | Both files parse; strings are sorted, fixed width, `a–z` only; every answer is valid; no answer is in `cuss` (any rating) or `deny.txt`; no valid word is `cuss` rating 2 or in `deny-hard.txt`; counts within ±10% of §3.2; `isWord` agrees with a Set built from the same data; a snapshot hash of both files so a regeneration shows up in review |
| `campaigns.test.js`, `time-estimate.test.js` | New ids, totals 4,100 / 410, new `AVG_SECONDS` |
| `achievements.test.js` | New trophies; `all-six` still earned by old saves |
| `copy.test.js` | "4,100 levels in 410 stages" and "4,100 levels" in the short description. Skip `www/js/words/` in the forbidden-word scan (see note below) |
| `contrast.test.js`, `css-scope.test.js` | `--sk-words` and the Word Vine states in all themes; new CSS files scoped by game id |
| `backup.test.js` | Round trip keeps `v3.owned` and `v3.fails`; a 3.2 payload decodes and migrates |

Note on the copy test: it scans every file under `www/js`, and the word lists legitimately contain
"cure", "treat" and "doctor". Skip `www/js/words/` there so dictionary words can never trip it.

### 6.2 E2E (`tests/e2e/`)

- `visual-taps.e2e.mjs` (tap at the drawn position, levels 1 and 120, Pixel 7), per new game:
  - Word Vine: tap tray keys at their drawn centres to type the answer from `debug.answer()`; check
    `elementFromPoint`, that the slot filled, that Check accepts, that rooted slots are painted with
    ≥ 4.5:1 letter contrast and carry the root mark; at 120 type a non-word first and expect no guess
    used.
  - Letter Drift: tap tiles at their drawn (bobbing) positions in solution order; each tap must land;
    with reduced motion off, a tile's drawn centre moves between two frames.
  - Stepping Stones: record the lit order from the DOM (not from `debug`), tap it back; at 120 confirm
    stones moved after the show and the taps at the new drawn positions are accepted.
  - Twin Turn: tap the centre of `debug.answerEl()`; check option cards ≥ 44 px and painted.
- `games.e2e.mjs`: the per-device target-size loop (≥ 40 px, no horizontal overflow at 320×568 and
  360×800) covers the four new ids; Word Vine keyboard fits without scrolling at 320×568 for levels 1,
  26, 54, 200; unlock test rewritten: fresh save has spin, glow, vine; finishing stage 1 shows the
  reward tile and `#wk-reward`, Sum Sprint opens as slot 1 of stage 2.
- `trail.e2e.mjs`: stage 1 order; "Next stage: Sum Sprint" button; two forced fails on one level → the
  intro shows "Extra time on this try" and the spec clock is 1.25×; a 3.2 save at player level 4 keeps
  all six games and sees the what's-new card.
- `wp3.e2e.mjs` / Journey: ten game cards; locked card text; four new maps render 200 nodes.
- `harness.mjs`: helpers to finish the new games through their `debug` surface (`answer`, `tray`,
  `path`, `answerEl`).
- `tests/device/android.mjs`: one Word Vine level on the device run (soft keyboard must never open:
  the tray is buttons, there is no text input).

---

## 7. Store copy

No use of the word "Wordle" (a trademark of another publisher) in the app, the listing, keywords or
screenshots. No IQ, medical or "gets you sharper" claims.

| Where | New text |
|---|---|
| Short description (≤ 80) | "Brain games, word puzzles and Mahjong Solitaire. 4,100 levels. Offline, ad-free." (80 characters) |
| Full description, headline numbers | "4,100 levels in 410 stages: a 200-level campaign for each of ten brain games, 2,000 Mahjong boards …" |
| Full description, new paragraph | "New word games. Word Vine: find the hidden word from a handful of letters before the clock runs out. Letter Drift: untangle floating letters into a word. Both work fully offline." |
| Full description, games list | add "Stepping Stones: remember the path." and "Twin Turn: spot the same shape, turned." |
| Changelog 3.3.0 (≤ 500) | "Four new games: Word Vine, Letter Drift, Stepping Stones and Twin Turn. Each early Mind Trail stage now unlocks a new game. Levels start a little harder and pick up faster; if a level beats you twice, the next try gives extra time." |
| README.md, PLAY_STORE.md | Same numbers and names; game table gains four rows; credits for SCOWL and `cuss`; disclaimer unchanged ("It is not a medical product.") |
| Screenshots | Add one Word Vine and one Letter Drift screenshot (`tools/store-assets.mjs`) |
| Data safety / privacy | Unchanged: the word list is bundled, nothing is sent anywhere |

---

## 8. Risks and open points

1. **Harder start may be too hard for some.** The start value 0.16 is a judgement, not data. Second
   wind limits the damage; playtest five new users before release and adjust within 0.12–0.20.
2. **Existing players mid-campaign** meet a step up at their current level (largest around levels
   15–50). Stars and levels are kept. If reviews complain, apply second wind after one fail for saves
   that existed before 3.3.
3. **Sum Sprint is no longer a starter.** New players get it after stage 1. Existing players keep it.
4. **Word Vine is not a dictionary game before level 26.** Fans of the genre may expect real-word
   guesses from the start. The free-letter early game is deliberate (no rejected guesses in the first
   session); if testers find it too loose, move the real-word rule to `t ≥ 0.30` (level 10 boss).
5. **Answer quality** depends on the hand pass (§3.2). Budget the time; a single unpleasant answer is
   a store-review risk.
6. **British spellers** see American answers ("color"). British spellings are accepted as guesses. A
   spelling setting is out of scope.
7. **Stepping Stones at 8 steps** is at the edge of what people can hold. Level 200 is meant to be
   that; watch pass rates from level 100.
8. **Unlock rule change** touches tests and Journey copy that assume player-level gates.
9. **Two meanings of "Stage"** (DESIGN-v3.2 §3.7) get more exposure: "Finish Mind Trail stage 5 to
   unlock" next to "Stage 4 of 20: Leaf" in Journey. Always write "Mind Trail stage" in unlock text.
10. **Name and look clearance** for the four games was not done; the mechanics are long-established
    genres (word deduction, anagrams, block-tapping span, mental rotation) and the presentation is ours.
11. **Licence text** must ship (§3.1). Missing it is the only way this word source becomes a problem.
