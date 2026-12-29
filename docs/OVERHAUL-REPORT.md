# CountLab — Rebuild Report (2026-12-28)

## Fallback save (created & verified before any edit)

- Git tag: `pre-rebuild-2026-12-28` at commit `e72e514`
- Zip backup: `C:\Users\gwdid\Downloads\perpAI-backup-pre-rebuild-2026-12-28.zip` (225 entries; `index.html`, `css/`, `js/`, `assets/`, `docs/`, `references/`, `.github/` verified present)
- Restore via git: `git reset --hard pre-rebuild-2026-12-28`
- Restore via zip: extract to a clean folder and replace project files.

## What was rebuilt (not reskinned)

- **Old visual layers retired:** stopped loading `casino-hub.css`, `room-scene.css`, `ui-consistency.css`, `immersive.css`, `production.css`; removed `room-scene.js` and the old `venue.js`; deleted `production.css` / old `venue.js`.
- **New shell + scene engine:** `css/rebuilt.css` (fresh neo-noir editorial system) and `js/scenes.js` (original painterly Canvas scene painter).
- **New markup:** replaced the site header (slim editorial bar, underline nav, text wallet, Train menu moved outside `<header>`) and rewrote the Floor tab (editorial hero, numeric table directory, friends room; no duplicate live board).
- **Original art only:** every backdrop is painted procedurally in Canvas 2D — venue paneling, drapes, sconces, chandeliers, bokeh, grain, felt, and soft-focus shadowed human silhouettes. No reference/stock photos, no watermarked AI images, and no paid generation were used in the site. Stock photos in `references/` were study/reference only.

## Page-by-page

- **Floor:** full-bleed painted casino aisle (chandeliers, green tables left, violet slot banks right, carpet perspective, silhouettes), large editorial headline, minimal stat strip with gold hairline rules, numbered table list (7 launch buttons), private friends room, no leaderboard duplicate.
- **Leaderboard:** full-bleed private salon; hairline editorial ranking table over a translucent dark plane, floor record panel, folds and reset intact.
- **Blackjack:** full-viewport painterly card room + shadowed dealer silhouette, new emerald felt/rail, HUD as open text row, minimal toolbar/nav, setup sheet/Iron Man/multiplayer/action bar and bet bar restyled and reachable.
- **Baccarat:** full-bleed cobalt felt table under warm room; silhouette dealer/patrons; new spot buttons, message pill clear of bets, bead plate and info panel below fold, lab styled.
- **Crapless Craps:** wood-pit room with silhouette dealer, bubble popper left, last-roll side screen right, compact full-width green layout (Hardways/Hop/One-roll/number/Field/Come/Pass/Odds) with chips + red ROLL deck, no overlap/clipping at 1440×900.
- **Roulette:** seated-room scene, wheel in left stage, result/history/wheel-tracker plaques right, compact 12-column layout below on green felt, chips/deck bottom; American/European/speed controls intact.
- **Video Poker:** centered dark cabinet with CRT blue screen, visible paytable + five card slots on load, coin tray, footer fold; Best Hold/Sound/Paytable accessible.
- **3-Card Poker:** full-width green felt with dealer/player rows, Ante/Pair Plus/Play zones, dealer silhouette above, deck/chips visible.
- **Slots:** dark violet cabinet over neon slot-floor bokeh; 5×3 reels always rendered on load, marquee, credits strip, chip strip/deck, paytable fold.
- **Train pages:** same salon backdrop, editorial serif headings, hairline panels/controls; Learn/Basic Strategy/Sprint/Count/True Count layouts restyled.

## Bugs fixed (verified)

1. **Train dropdown alignment** — root cause was `header` backdrop-filter creating a containing block for fixed-position descendants. Menu is now outside `<header>`; `scenes.js` sets fixed viewport coordinates and arrow offset.
   - 1440 geometry: button left 1050→right 1100 (center 1075); menu left 1050→right 1380; menu top 65 = button bottom 57 + 8; arrow 24.65px inside menu = x 1074.65.
   - 1920 geometry: button 1290→1340 (center 1315); menu left 1290→right 1620; top diff 8; arrow center 1314.65.
   - Outside click closes, Escape closes, clicking Learn closes menu, navigates to Learn and updates Train label.
2. **Floor/Leaderboard duplication** — `#floorBoard` removed; Floor has 7 table cards + friends room; Leaderboard has unique rankings/record.
3. **Slots/Video Poker empty states** — reels render 15 cells on load; Video Poker paytable + 5 card slots visible on load.
4. **Craps clipping/overlap** — full layout + deck fit 1440×900; Hardways/Hop panel no longer overlaps number grid.
5. **Baccarat message vs spots** — result pill sits clear above spot row.
6. **Old CSS conflicts / stray rails** — retired old overlay CSS layers and pseudo-element rails; rebuilt shell owns header/nav/overlays.

## Original art notes

`js/scenes.js` paints 1600×900 original scenes for each tab: shared venue room (walnut panels, framed art, velvet drapes, sconces, chandelier bokeh, grain, vignette), table games add shadowed blur-tinted dealer + flanking patron silhouettes (no bright cartoon faces), Floor paint adds perspective aisle/tables/slot banks, Slots/VP/Lounge paint dedicated atmospheric backgrounds.

## Verification evidence

- **Console errors:** none across all 14 tabs and full game passes.
- **Overflow:** all 14 tabs scrollWidth − innerWidth = −8 (no horizontal overflow) at 1440.
- **End-to-end results (Chromium, real DOM handlers):**
  - Floor table card → Blackjack `tab-table`.
  - Blackjack: $10 chip → Deal → Stand loop → checkpoint reached; Round 1; bank updated.
  - Baccarat: $25 Player → DEAL → `PLAYER WINS — Player 7 · Banker 2. Player +$25`; vault $1,015.
  - Crapless Craps: $10 Pass Line → ROLL → `Point is 6!`; last roll `2 + 4 = 6`; vault $1,005.
  - Roulette: bet cell → SPIN → `0 green — Straight 0 +$875`; vault $1,880.
  - Video Poker: DEAL → 5 cards → hold → DRAW → hand settled (`No winning hand … Net -$5`).
  - 3-Card Poker: $25 Ante → DEAL → Play → `Dealer wins. Net -$50.00`; vault $1,825.
  - Slots: 15 cells on load → SPIN → `Won $18.50 — Lemon ×3 on line 1`; vault $1,838.50.
  - Baccarat and Craps lab toggles open their panes.
- **Screenshots:** `docs/screenshots/1440/*.jpg` and `docs/screenshots/1920/*.jpg` — all 14 views at each size, plus `train-open.jpg` at each size showing the aligned dropdown.
- **Mobile spot-check:** 500×900 Floor and Slots render without horizontal overflow; nav scrolls horizontally.

## Known limitation

The visual identity is original procedural Canvas/CSS art, not photographic; the reference brief calls for photoreal-leaning realism and true first-person photographic depth. Photo-real stock photos were used strictly as study, per instructions; no image generation service was used because the built-in image model required separate paid API balance and watermarked free output was rejected. If future approval allows original rendered/3D or paid generation, scene plates can be swapped behind the already-separated `.scene-canvas` layer without touching game logic.
