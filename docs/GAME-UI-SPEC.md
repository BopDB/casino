# CountLab — Game UI Layout Specification

One reusable page shell for every playable game (table and non-table alike). The goal is a single visual grammar: the player always looks at the same places for title, controls, money, the game itself, messages and the action deck — while table games feel like sitting at a real table and machines feel like sitting at a real cabinet.

## 1. Audit — issues found and root causes

| Issue | Root cause |
|---|---|
| Blackjack was the only game with Table setup / Play with friends / Iron Man and a top control bar | Controls were authored per-game; Blackjack used `.head-actions` while Baccarat/Craps/Roulette/VP/3-Card/Slots kept sound/hint buttons in the bottom deck and had no shared toolbar row. |
| Blackjack was the only game with a pre-game welcome/Start screen | `tableStart()` gated betting behind `#tableEmpty`; other games start in a ready-to-bet state immediately. |
| Two balances on Blackjack (header Vault vs Practice bankroll) | `js/table.js` kept `tbl.bankroll = START_BANKROLL` locally while `Casino.recordBlackjack()` also moved the shared vault, so they drifted and auto-top-ups could create free credits. |
| Balance/bet labels and meter anatomy differed | Baccarat used `.bacc-topbar` row meters; Craps used a stacked `.bcb-meters` column beside the dome; Roulette/VP/3-Card/Slots used `.gm-meters`. Labels mixed Total bet / On the felt / On the table / Credits / Balance. |
| Game page headers/widths differed | Blackjack used only a panel header and wide layout; other games had `.game-top` + `.game-shell` at 1120px, with different right-side controls. |
| Baccarat deal stuttered / flashed | Every card call ran `baccRender()`, which replaced both hands' `innerHTML` (destroying/recreating all previous cards), recalculated beads/stats/buttons, forced synchronous layout (`void dealer.offsetWidth`), and restarted the dealer CSS animation. Fixed 440ms timers could overlap/reflow, and the old `is-new` animation was a flat slide with no GPU isolation. |
| People appeared to float above tables / rooms were pasted together | Cloned half-body figures were positioned so inner/outer torsos ended above the table edge with no far rail or chair grounding; Roulette's wheel sat on the room wall with no table surface at all. |
| Craps looked like a flat layout panel rather than a physical machine | No cabinet framing around the dome/screen/deck, hardways had text only instead of dice pairs, and Hardways/Hop tabs did not show active bet totals. |
| Chips could only be placed/removed by clicking | No pointer-drag layer; game handlers assumed click events only. |
| Duplicate navigation on Floor | Floor repeated the top-bar games as a tile directory plus extra shortcut buttons. Removed; top bar is the single navigation. |

## 2. Reusable page shell

```
.game-shell
├─ .game-top                title block (eyebrow + h2) + right slot (mode switch or fact pill)
├─ .game-toolbar            shared action bar: [Table setup / Play with friends / Iron Man] [Sound] [Rules/Paytable]
├─ .game-frame              the game surface container (panel / machine / cabinet)
│  ├─ .game-hud             four equal cells: Vault | Total bet/Bet | Win | game stat
│  ├─ .game-stage           table room / wheel table / bubble-cabinet / slot cabinet
│  ├─ .game-message         one live status LED/line (role=status)
│  ├─ .game-controls        [chip denominations on the left] ... [Clear/Rebet/Reload][primary action]
│  └─ .game-feedback        win/lose highlights, chip drag targets, sit-down vignette
└─ .game-info               rules/paytable details fold or compact side panel
```

### Token and placement rules

- **Width:** every game uses `.game-shell { max-width: 1320px }`; `.app` max width is 1320px. No narrower per-game shells.
- **Header:** `.game-top` is the first child of `.game-shell`; left = eyebrow (uppercase gold, 11px) + `h2` Playfair Display; right = `.game-fact` pill or `.seg`/`.lab-tabs` mode switch.
- **Toolbar:** injected by `js/game-ui.js` immediately after `.game-top`; right-aligned on desktop, left-aligned on mobile; every control is `.btn.ghost.small.gt-btn` (34px desktop / 38px mobile min height).
- **HUD:** always a 4-cell grid (`.gm-meters`, `.bcb-meters`, `.bacc-topbar` all map to the same anatomy): uppercase 10.5px label, 18px tabular value, `--grad-inset` well, 12px radius, 8px gap. First cell is always **Vault**. Win cell uses `--gold-hi`.
- **Stage:** takes the visual focus. Table games render inside a room with curved wood rail, dealer centered behind the rail, seated players behind the rail, felt/table surface in front. Solo machines (Crapless Craps, Slots, Video Poker) render a standalone cabinet with canopy/marquee/screen/button deck/coin tray and no dealer/crowd.
- **Message:** one `role="status"` line, centered under the stage, 12.5–13px, semantic win/lose/info borders.
- **Controls:** chips left, actions right. Primary action is the only gold button (`ROLL`, `SPIN`, `DEAL`, `Deal`). Clear/Rebet/Reload/Sound live in the same order.
- **Colors/spacing:** only `css/styles.css` tokens (`--gold`, `--green`, `--red`, `--space-1..8`, `--radius-xs..xl`, `--shadow-*`, `--dur-*`, `--ease`). `css/immersive.css` is loaded last and only refines shared components/scenes.
- **Responsive:** canonical breakpoints 1100 / 900 / 760 / 600 / 480px. Header stays sticky on phones, HUD becomes 2×2, toolbar wraps, touch targets ≥42–44px, labels never shrink below 10px for values and 11px for payouts.

### Game mapping

| Game | Header right | Shared toolbar (“where applicable”) | HUD cells | Stage / scene | Bottom controls | Info |
|---|---|---|---|---|---|---|
| **Blackjack** | Fact pill: rules | **Table setup**, **Play with friends**, **Iron Man**, Sound, New shoe; Reload in betbar | Vault, Round, Count acc., Tray acc., Streak, Suspicion | First-person blackjack room + curved felt, dealer, seated bots, shoe/tray | Chips, Your bet, Clear, Deal | Hi-Lo / strategy reference blocks |
| **Baccarat** | `Play the table / Odds lab` switch | Sound, Rules & payouts | Vault, Total bet, Win, Shoe | Blue-felt mini-baccarat table room, dealer + 4 seated players, shoe/tray | Chips, Clear, Rebet, Reload, Deal | Bead plate + patterns aside |
| **Crapless Craps** | `Play the machine / Odds lab` switch | Sound, Rules & payouts | Vault, Total bet, Win, Point | Standalone physical bubble-craps cabinet: dome, LED, green touchscreen, red ROLL, Hardways/Hop tabs with dice pairs | Chips, Clear bets, Reload, ROLL, Sound | Compact rules + edge summary aside |
| **Roulette** | American/European switch | Sound, Payouts & odds | Vault, Total bet, Win, House edge | Roulette room: curved green-felt table with wood rim, wheel in bowl, dealer + seated players | Chips, Clear, Rebet, Reload, Sound, Spin | Payouts & odds fold |
| **Video Poker** | Fact pill: RTP/edge | Best hold, Sound, Paytable | Vault, Bet, Win, Hands | Seated slant-top cabinet in room: canopy, marquee, paytable screen, glass table, button deck, coin tray | Chips/bet, Reload, Deal/Draw | Paytable & strategy fold |
| **3-Card Poker** | Fact pill: qualify/strategy | Sound, Paytable | Vault, Total bet, Win, Hands | Green-felt 3-card room table, dealer + 4 seated players, rail in front | Chips, Clear, Rebet, Reload, Fold/Play/Deal | Paytable & strategy fold |
| **Slots** | Fact pill: RTP | Sound, Paytable | Vault, Bet, Win, Lines | Seated upright cabinet: bulb canopy, marquee, 5×3 glass reels, physical button deck, coin tray | Bet chips, Reload, Spin | Paytable & exact reel math fold |
| **Floor** | — | — | Vault, Net profit, Wagered, Your edge | Summary hero + live board + private friends room (no game directory) | — | Leaderboard tab |

## 3. Reusable components (implementation)

- `js/game-ui.js` — builds `.game-toolbar` for every game from a single `MAP`, moves the game's existing controls into it (IDs/listeners preserved), adds the rules/paytable opener, relocates Reload into the shared bottom deck, and triggers light haptic ticks on chips/primary actions.
- `js/chips-drag.js` — generic pointer-drag layer for chips and placed chip badges across 3-Card, Baccarat, Roulette, Crapless Craps and Blackjack. Dragging a chip posts it through the game's own handlers; dragging a bet badge back to the rack removes one chip through the existing Shift-click/right-click removal path. Supports mouse, pen and touch with ghost chip, snapping animation and drop-target glow.
- `css/immersive.css` — shared visual refinements: toolbar, meter normalization, realistic rails/table, Baccarat 3D cards, draggable chips, cabinet framing, camera transition and responsive rules.
- `js/room-scene.js` / `css/room-scene.css` — per-game room scenes, dealer/player grounding, theme overlays and signage.
- `js/baccarat.js` — incremental card append + Web Animations API 3D deal/flip (no full-hand re-render during a deal).

## 4. Prioritized realism & immersion improvements

1. **P1 — Seated table geometry** (done): curved wood far rail in front of dealer/players, lowered seated figures so torsos are occluded, Roulette wheel seated in a felt bowl on a wood-rimmed table.
2. **P1 — One shared game chrome** (done): `.game-top` + `.game-toolbar` + 4-cell HUD + bottom deck on every game; Blackjack opens ready to bet on the shared Vault.
3. **P1 — Baccarat deal** (done): GPU transform/3D flip animation with incremental DOM, no layout thrash or full re-renders.
4. **P1 — Physical bubble-craps cabinet** (done): cabinet framing, glow marquee, touchscreen bezel, hardware-style deck and red ROLL, Hardways/Hop tabs with dice pairs and bet totals.
5. **P2 — Draggable chips** (done): chip ghosts, snap/drop highlights, drag-back removal.
6. **P2 — Cabinet lighting & seated framing** (done): deeper cabinet frames, canopy bulbs, coin trays, screen glass perspective, camera-sit tab transition, haptic ticks.
7. **P3 — Next:** recorded/looped ambient room tone (shuffling, distant slots, dice bounce), per-game dealer micro-animations (deal reach, card flip hand motion), chip stack height physics on large bets, optional camera push-in on sitting at a table, cabinet side-art variants.

## 5. Reference research and missing imagery

Researched specifications/layouts (text sources, not bundled as assets):

- Bubble Craps machine structure (clear dice dome, individual touchscreen stations, chip-select then touch-spot flow, large physical Roll button, hardways/hops): Bluff Craps `bubble-craps` guide, `bubble-craps.com/bubble-craps-explained-the-screen-and-meanings`, Craps Authority `crapsauthority.com/bubble-craps.php`, Chipy `chipy.com/academy/craps/how-to-play-bubble-craps`, Crapsee `v3.crapsee.com/bubble-craps`. User-supplied reference images 1 and 2 were used for the neon topper, red-ring dome, tilt touchscreen, green layout, dice-pair buttons and bottom chip/ROLL deck.
- Slot cabinet ergonomics (tilted 20–27" main screen, 1100mm top box, 950mm button deck, backlit buttons, bill/ticket, coin tray, side lighting): WECHE upright/slant-top cabinet specs, IGT Cobalt 27, CT Gaming Aurora/Tangra, Flip The Switch cabinet guide.
- Baccarat seating and dealer layout (curved player side, dealer/caller opposite with shoe, discard tray and chip tray, Player/Banker/Tie zones): Betting Gazette, Baccarat Pro Tips, Cache Creek, baccarat.net mini-baccarat layout.
- Roulette and blackjack player-seat views: based on existing Blackjack scene assets and common curved-rail/felt/dealer geometry.

Images that could not be sourced as downloadable, license-safe references (not included in the build):

1. A straight-on, player-eye-level photo of a modern upright/slant-top video-poker cabinet (button deck + coin tray detail).
2. A specific slot cabinet front view matching the game's ruby/gold colourway (for side-art and topper layout).
3. A mini-baccarat table straight across the curved rail from a seated player's eye height (for exact seat number/plaque placement).
4. A single-zero / double-zero roulette wheel table from the seated player perspective (for wheel bowl + layout proportion).
5. A live blackjack table from the player seat (to refine shoe/discard/chip-tray proportions and dealer arm poses).
6. A front 3/4 view of the specific physical Bubble Craps cabinet model (the user's two reference photos cover the main screen/dome; a full-cabinet shot would help side/top artwork).

## 6. Code references

- `js/game-ui.js` — shared `.game-toolbar` injection + rules opener + Reload relocation + haptic ticks.
- `js/chips-drag.js` — draggable chip/bet layer for 3-Card Poker, Baccarat, Roulette, Crapless Craps and Blackjack.
- `js/baccarat.js` / `css/immersive.css` — incremental 3D card deal/flip.
- `js/bubblecraps.js` / `css/immersive.css` — physical cabinet framing, dice-pair hardway/hop controls, bet totals on Hardways/Hop tabs.
- `js/room-scene.js` / `css/room-scene.css` / `css/immersive.css` — seated room geometry, rails, roulette table, lighting, scene signage.
