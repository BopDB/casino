# CountLab — Production Overhaul Report

## Rollback / restore

Snapshots made before editing:

- **Git tag `pre-redesign`** — the cleaned project before this overhaul (`a40c947`).
  - Restore everything to that point: `git reset --hard pre-redesign` (destructive to later edits) or inspect a file with `git show pre-redesign:path/to/file`.
- **Git tag `pre-overhaul`** — the original site before the folder cleanup (`3c56af6`).
- **Zip backups**
  - `C:\Users\gwdid\Downloads\perpAI-backup-pre-redesign-2026-12-28.zip`
  - `C:\Users\gwdid\Downloads\perpAI-backup-pre-overhaul-2026-12-28.zip`

Nothing was pushed to GitHub, so the live GitHub Pages site was not redeployed by this pass.

## Audit findings (old site)

- Floor and Leaderboard both rendered the same "Players on the floor" board — duplicate content on two tabs.
- Train dropdown was positioned `right: 12px` on the header instead of anchored to its button, and was 292px wide with an unanchored arrow.
- Blackjack / Baccarat / Roulette / 3-Card Poker used flat 2D cartoon dealer and crowd SVGs with mismatched room framing; Baccarat was oversaturated flat blue; Crapless Craps used a random purple neon marquee over a green felt machine.
- Game layouts were dashboard cards: large empty centers in Video Poker (blank play area) and Slots (unstyled empty cabinet visually), oversized stat tiles, Craps felt layout spilling below the machine with the deck below the fold.
- Side panels (Baccarat / Craps) squeezed the game area into a narrow column and caused control overlap.
- Per-page styles (14 CSS files loaded in sequence, with later `immersive.css` and `room-scene.css` patches fighting earlier files) caused clipped rails, stray pseudo-element arcs, and inconsistent card radii/buttons.
- Many old high-specificity rules (`#slotMachine`, `#baccMachine::after`, `#tab-threecard .tcp-machine::after`, `room-scene.js` clones) survived later CSS overrides.

## New architecture

- `css/production.css` — loaded last; single venue design system and per-page layouts. Obsidian/walnut base, emerald and royal-blue felts, champagne brass, warm tungsten light, shared HUD/glass panels, buttons, chips, tab pills, windows and responsive rules.
- `js/venue.js` — original procedural venue-art layer:
  - `roomSvg()` builds room architecture per venue (walnut panelling, framed art, velvet drapes, brass sconces, glowing crystal chandelier, bokeh haze, vignette).
  - `peopleSvg()` builds blurred seated patrons and a soft-focus dealer across the table.
  - `loungeSvg()` builds the slot-floor neon bokeh, Video Poker lounge, first-person Floor aisle and back-room salon.
  - `fgHTML()` builds foreground clay-chip stacks on the rail and a player's hand near the machine buttons.
  - Repositions `#trainMenu` under `#navTrain` on open, resize and scroll and sets the dropdown arrow to the button centre.
- `index.html` — Floor tab no longer duplicates the leaderboard; it now contains a first-person lobby scene plus seven clickable table cards and the private friends-room panel. `production.css` + `venue.js` added to the bundle.
- Docs: `references/REFERENCE-BOARD.md` (per-game art direction) and `docs/screenshots/` (1440×900 and 1920×1080 captures of all 14 views).

## Page-by-page changes

- **Floor** — first-person aisle scene: receding green tables left, violet slot banks right, chandeliers, distant silhouettes. Hero + Advantage Rating glass panels sit over the scene; "Take a seat" directory launches every game; friends room remains. Leaderboard list removed from Floor.
- **Leaderboard** — single authoritative ranking; brass-and-velvet board over the private salon backdrop, cleaner row grid, floor-record ledger, house marks and method folds intact.
- **Blackjack** — full-width seated table: curved emerald felt, mahogany rim, chip tray, shoe/discard trays, felt arcs, blurred dealer in dark vest opposite, soft-focus patrons on both sides. New first-person chip stacks at bottom-left/right. Console/HUD/heat/controls restyled into slim glass plaques; setup sheet, Iron Man HUD, action buttons and bet bar preserved.
- **Baccarat** — royal-blue felt table under warm salon lighting; dealer/pair of patrons above the rail; chip stacks foreground; Player/Banker/Tie/Dragon/Panda spots and bead plate intact; message pill no longer overlaps bets; info panel moved below the game into a wide story panel.
- **Crapless Craps** — warm wood-pit room with dealer in burgundy vest and patrons behind the bubble machine; compact stage and full felt layout fit the 1440×900 viewport including chip/action deck; grade-school neon marquee replaced with a quiet serif table plaque; all Hardways/Hop/One-roll/come-point controls preserved.
- **Roulette** — seated at the wheel end: brass-rimmed wheel lower-left, green felt stage with result/history plaques right, full 12-column layout below on deep emerald felt framed by mahogany/brass rails; foreground chips. American/European switch, wheel tracker and payouts fold intact.
- **Video Poker** — seated machine: deep-blue CRT screen cabinet, full paytable row, five visible card slots on load (never a blank screen), coin tray and player hand; physical buttons/actions and Best Hold preserved.
- **3-Card Poker** — full-width green felt under warm room, soft dealer opposite, blurred patrons, Ante / Pair Plus / Play zones, card slots and chips; table fits with its chip/action deck at 1440×900.
- **Slots** — seated neon cabinet over dark violet slot-floor bokeh; full 5×3 reel grid visible on load (never blank), glowing marquee, chip strip, button deck, coin tray, player hand; SPIN flow and paytable preserved.
- **Learn / Basic Strategy / Value Sprint / Count Drill / True Count** — restyled with the same salon backdrop, serif headings, glass panels, brass chips and green/indigo practice stages.

## Bugs fixed

1. Floor/Leaderboard duplication removed (`#floorBoard` retired; Floor = lobby + table directory, Leaderboard = rankings).
2. Train dropdown now anchored directly below the Train button, clamped to the viewport, arrow tracks the button; outside click / Escape / keyboard navigation unchanged.
3. Slots reels and Video Poker idle state render real visible content on load instead of an empty cabinet/screen.
4. Old cartoon room/dealer/crowd layers and stray rail pseudo-elements hidden; `#baccMachine::after`, `#tab-threecard .tcp-machine::after`, `#tab-roulette .rou-stage::before` retired.
5. Baccarat bet message moved clear of the betting spots; Baccarat/Craps side panels no longer squeeze or overlap the game.
6. Craps layout no longer clips its bottom deck at 1440×900; felt layout and controls are fully reachable.
7. Header/nav hierarchy unified; active pill state consistent; mobile horizontal overflow removed.
8. All existing game logic, payouts, EV tracking, multiplayer/PeerJS rooms, leaderboard sync, dev drawer and localStorage behaviour left untouched.

## Verification

- Browser smoke pass (real Chromium): zero console errors across all 14 views; no horizontal overflow at narrow viewport (window 493px, all tabs `scrollWidth <= innerWidth`).
- End-to-end functional checks (DOM-driven, real handlers):
  - Baccarat: chip → Player bet → DEAL → round settled (`BANKER WINS — Player 0 · Banker 7`, vault debited $25).
  - Slots: SPIN → reels rendered (15 cells), result message, vault debited $5.
  - Video Poker: DEAL → 5 cards rendered → hold → DRAW → hand settled and message shown.
  - Roulette: bet cell → SPIN → number landed (`00 green`), vault debited $25, result/history updated.
  - 3-Card Poker: chip → Ante → DEAL → Play → hand settled (`Dealer wins. Net -$50.00`).
  - Crapless Craps: chip → Pass Line → ROLL → point established (`Point is 8`, message updated), vault debited $25.
  - Blackjack: chip → Deal → arms round → Stand → checkpoint reached (`Dealer stands on 20`), round/vault updated.
  - Floor table card → Blackjack navigation; Train button opens menu → Learn selection navigates, closes menu, updates Train label.
  - Baccarat/Craps lab toggles open their lab panes.
- Screenshots: `docs/screenshots/1440/*.jpg` and `docs/screenshots/1920/*.jpg` — 14 views × 2 resolutions.

## Reference research

`references/raw/` holds 24 downloaded Wikimedia Commons / Openverse reference images (git-ignored, never deployed) plus `references/raw/manifest.json` with titles/licenses/sources. The 7 user-supplied target frames remain the primary visual north star and are described in `references/REFERENCE-BOARD.md`.

## Limitation / next step

The configured image-generation model returned an empty-balance error (`opencode/muse-image-2.0` billed to an OpenCode API balance), so no photographic asset generation was performed. The venue is therefore original procedural SVG/CSS art. If photographic or 3D-rendered backdrops are approved later, `js/venue.js` layers are already separated (`venue-bg`, `venue-people`, `venue-fg-wrap`) and can be swapped for rendered images without touching game logic.
