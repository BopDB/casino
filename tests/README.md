# CountLab E2E Suite (Visual · Logic · UX)

Zero-dependency browser tests driven through real headless Chrome + CDP. No `npm install` required (Node 22+ with built-in WebSocket).

## Run

```bash
node tests/run.js                     # all suites (~3–4 min)
node tests/run.js --suite=logic       # game logic / state (~80s)
node tests/run.js --suite=ux          # navigation, accessibility, responsive (~80s)
node tests/run.js --suite=visual      # canvas art, screenshots, baselines, geometry (~110s)
node tests/run.js --suite=visual --update-baseline   # accept intentional visual changes
node tests/run.js --quiet             # suppress per-test log lines
```

`CHROME_PATH=/path/to/chrome` overrides browser discovery. Windows Chrome/Edge, macOS Chrome and Linux Chrome/Chromium are auto-detected.

## What is covered

**Logic (`tests/suites/logic.js`)**
- App boot, all nav/train destinations, lazily painted scene canvases, zero console errors.
- Floor vs Leaderboard separation, 7 floor table launch cards, friends-room inputs/name persistence.
- Blackjack full round → checkpoint → vault/round update; Basic Strategy book mode.
- Baccarat deal → settle → bead plate; odds lab toggles/commission.
- Crapless Craps roll → point/message/history; Hop/Hardways toggle + odds lab.
- Roulette bet → spin → result/history/wheel switch → European edge.
- Video Poker idle cards, deal, hold, draw, Best hold; Slots 15 reels on load, bet chip, spin settle, paytable.
- 3-Card Poker ante → deal → Play/Fold settle.
- Leaderboard ranking + floor record; Learn tabs; Value Sprint; Count Drill; True Count.
- Sound/hint toggles, Dev drawer (requires `?dev=1`), multiplayer lobby modal.

**UX (`tests/suites/ux.js`)**
- Train dropdown geometry at 1440×900 and 1920×1080: left aligned with button, 8px below, arrow centered ±1.5px; keyboard Arrow/End/Escape; outside click; item navigation.
- Nav active state / aria-current; header fits without scrolling at desktop sizes.
- Skip link, aria-hidden canvases, no duplicate IDs, no unnamed visible buttons or unlabeled inputs on any tab, h2 presence.
- Toolbars do not collide with titles/switches; all game decks/controls inside 1440×900 viewport.
- Mobile 390×844: no horizontal overflow on 13 tabs, touch targets >=28px.
- Tablet 768×1024: no horizontal overflow.
- Header wallet/name controls and friends-room affordances.

**Visual (`tests/suites/visual.js`)**
- Old visual layers retired: no production/immersive/casino-hub/room-scene/ui-consistency CSS loaded; no visible old cartoon layers; Train menu outside header; full-width app.
- Scene canvases: 1600×900, painted, brightness/contrast/color-variety thresholds, aria-hidden.
- Screenshots of all 14 views at 1440×900 and 1920×1080: non-blank variance/color/exposure checks + pixel-diff baseline stored in `tests/baseline/` (threshold 10% changed pixels).
- Key pages differ from each other (floor vs leaderboard, blackjack vs baccarat, roulette vs slots).
- Geometry invariants: Baccarat result clears spots; Craps panels don't overlap number grid; Roulette/Wheel/layout/deck fit; Slots/Videopoker populated; Blackjack felt/betbar fit; 3-Card felt/spots/deck fit.
- Palette/typography consistency (Playfair headings, light text on dark, consistent body background).

## Artifacts

Every run writes `tests/artifacts/<timestamp>/report.json`, `report.md`, and `current/<width>/*.jpg` screenshots; the newest run is mirrored to `tests/artifacts/latest-report.{json,md}`. Artifacts folder is git-ignored; baselines in `tests/baseline/` are tracked.

## Self-improvement loop

```bash
node tests/improve.js                       # runs full suite, writes fix brief
node tests/improve.js --iterations=5        # retries if a fixer is configured
node tests/improve.js --suite=ux --iterations=3
node tests/improve.js --fix-cmd="<agent command>" --iterations=3
set COUNTALAB_FIX_CMD=<agent command> && node tests/improve.js
```

Flow:
1. Runs `tests/run.js` (filtered by `--suite` if given) and reads `latest-report.json`.
2. If green → saves history and exits 0.
3. If failures → classifies each failure, maps it to likely source files, writes `tests/artifacts/latest-fix-prompt.md`.
4. If `--fix-cmd` / `COUNTALAB_FIX_CMD` is set, invokes it with env `COUNTALAB_REPORT`, `COUNTALAB_FIX_PROMPT`, `COUNTALAB_ITERATION`, then loops up to `--iterations` (stops early if the failure signature repeats).
5. Without a fixer, exits 1 with the fix brief ready to hand to an OpenCode/coding agent; apply fixes and rerun.

History is appended to `tests/artifacts/improve-history.json` (timestamp, pass/fail counts, duration, failure signature hash, likely files).

Example fixer command: `--fix-cmd="opencode run --agent build"` (or any script/agent that reads the prompt file argument and edits site code).
