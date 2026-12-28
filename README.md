# CountLab - Casino Floor, Counting & Advantage-Play Lab

A social casino floor for playing with friends: real rules and true casino odds across Blackjack, Baccarat, Crapless Craps, Roulette, Video Poker, 3-Card Poker and Slots, tied together by one shared vault and an **Advantage Rating** leaderboard. The original Hi-Lo blackjack counting trainer, basic-strategy grader, drills, baccarat/craps math labs, blackjack table multiplayer and a live P2P friends leaderboard room are all still here. No install, no build step; rooms use the bundled PeerJS library.

## Run it

Double-click **`Start CountLab.bat`** (or open `index.html` in any browser).

Visual overhaul notes: [`docs/OVERHAUL-REPORT.md`](docs/OVERHAUL-REPORT.md) · reference board: [`references/REFERENCE-BOARD.md`](references/REFERENCE-BOARD.md).

## Project layout

```text
index.html            App entry point (all tabs and markup)
css/                  Stylesheets - styles.css holds the shared tokens
js/                   Game, floor, multiplayer and UI modules
js/vendor/            Bundled third-party libraries (PeerJS)
assets/fonts/         Self-hosted Playfair Display WOFF2 files
docs/                 Design, product and game-UI specifications
references/           Research-only visual references (never deployed)
tools/                Developer helper scripts
.github/              GitHub Pages deploy workflow and agent skills
```

## Auto-updates for friends (GitHub Pages)

- Push this folder to a GitHub repo (public is free and simplest). Every push to `main` triggers `.github/workflows/pages.yml`, which publishes the whole static site to GitHub Pages automatically.
- In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions** (once). The site goes live at `https://<your-username>.github.io/<repo-name>/`.
- Friends just open that URL — no zip, no install, and everyone gets every update as soon as you push. HTTPS also works with the P2P multiplayer rooms; each player's stats/settings stay in their own browser `localStorage` for that URL.
- Local zipped copies do not update themselves (a browser can't overwrite local files); if someone needs offline copies, they can clone the repo with GitHub Desktop and pull, or download the repo zip again.
- First-time push from this folder:

```bat
git init -b main
git add .
git commit -m "Initial CountLab"
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

## Interface

- **Dark card-room theme** — near-black charcoal panels, a warm gold accent for active controls and primary actions, emerald / crimson for the +1 / −1 count signs, ivory serif headings over a clean sans body, and tabular numerals for every count, bet and total. The same tokens drive every tab, so the whole site reads as one product.
- **Two-row header with wallet chips** - the top row carries the brand plus three compact chips (Vault, Edge/Advantage Rating, player name); the second row is the primary nav (Floor, Blackjack, Baccarat, Craps, Roulette, Video Poker, 3-Card Poker, Slots, Leaderboard) with a **Train** dropdown for the blackjack school (Basic Strategy, Learn, Value Sprint, Count Drill, True Count). The header floats (sticky, frosted) on desktop and stays static on phones; the nav scrolls horizontally on narrow screens.
- **Consistent casino room style** - the table games (Blackjack, Baccarat, Roulette, 3-Card Poker) share the same casino-room stage: dark wood room backdrop, chandelier, cashier, the same dealer figure behind the table and the same seated player figures around the rail. Each game keeps its own table colour and layout (blue Baccarat felt, green 3-Card/Roulette tables, green/black Blackjack). Crapless Craps stays a standalone neon bubble-craps machine (no dealer, no room scene, no seated crowd - it is a single-player cabinet with the dice popper and green touchscreen layout). Slots and Video Poker are standalone seated cabinets in the same room, with the cabinet framed centrally against the room backdrop (no dealer and no crowd). The room/dealer/seats are injected from the Blackjack assets by `js/room-scene.js` / `css/room-scene.css`.
- **Uniform building blocks** — eyebrow label → serif title → muted lead → content on every panel; the same HUD stat tiles, segmented pill controls, buttons, inputs, cards and feedback blocks on every tab.
- **Table Play / Basic Strategy layout** - a one-screen game on desktop (everything needed to play fits the viewport without scrolling):
  1. A compact **game console** with the action buttons (Table setup, Iron Man, Sound, New shoe, Start playing), the score strip (Bankroll, Round, Count/Book acc., Tray acc., Streak) and the **Suspicion meter**, all in view above the table.
  2. **Table setup** (Shoe, Cut card, Players, Your seat, Start, You, Pace and the cut-card preview) opens as a drop-down sheet over the table, so it never pushes the scene down.
  3. **Iron Man HUD** (when toggled on) floats over the top of the room, again without changing the layout height.
  4. The **felt** keeps its full width and is sized to the height left on screen (JS measures it), while the casino scene inside keeps its 1000 : 720 composition scaled to that height; the betting dock sits under it, visible with the table.
  5. The end-of-round checkpoint, feedback and round log open in a centred **popup over the table**, so locking in the count never needs scrolling either.
  6. **Reference panels below the scene** - the Hi-Lo cheat sheet (count mode) or the basic-strategy chart (book mode) laid out as tidy cards, three across on desktop and stacked on phones (below the fold; the game itself never needs a scroll). Quick facts stay open while deeper notes sit in collapsed folds.
- **Responsive** - desktop 3-column reference grids collapse to 2 and then 1 column; under 760 px the layout stacks normally (title, console, collapsible setup sheet, portrait felt) and page scrolling is available again. On phones the **Table setup** button opens the setup card inline.

## UI standards (design system)

- **Single source of truth:** all design tokens live in `css/styles.css` `:root` - palette (`--bg/--panel/--inset/--line/--text/--muted/--dim/--gold/--green/--red/--warn/--info`), typography (`--font-ui`, `--font-display`, `--font-mono`, `--fs-2xs` to `--fs-display`, line-height and weight tokens), spacing (`--space-1` to `--space-8`), radii (`--radius-xs` to `--radius-xl`, `--radius-pill`), icon/control sizes, elevation (`--shadow-sm/md/lg/panel/pop`), focus (`--focus`, `--ring`), motion (`--dur-fast/med/slow`, `--ease`) and layering (`--z-header/menu/dev`).
- **Component rules:** `css/ui-consistency.css` is loaded last and enforces one language for buttons (default/primary/ghost/small, hover/active/disabled/focus/busy), links, inputs/selects/textarea (hover/focus/error/disabled), navigation tabs, segmented controls, panels/modal cards, badges, status messages, empty states, data tables and status/loading indicators. Component-specific game surfaces (felt spots, chips, wheels, cabinets) keep their artwork but use the same transition/focus tokens.
- **Layout:** one page width (`1320px` max for all tabs; `.game-shell` no longer narrows game pages), one `.app` padding scale, one panel padding (`--space-6 --space-7`, collapsing to `--space-5`, `--space-4`, `--space-4 --space-3`), and one vertical rhythm (`--space-*`) for panel gaps, grids and sections.
- **Interaction:** all hover/press/focus transitions use `--dur-fast`/`--dur-med` and `--ease`; animations are effectively disabled for `prefers-reduced-motion: reduce`; `[aria-busy="true"]`/`.is-loading` show a spinner; status messages share win/lose/info colour treatment; empty states share typography.
- **Copy and formats:** sentence case for buttons, labels, hints, messages and descriptive headings; Title Case only for proper names and game titles (Blackjack, Video Poker, Lucky Reels, etc.). Common action labels are fixed terms (`Reset all stats`, `Reset career`, `Clear bets`, `Reload +$500`, `Sound: On`, `Odds & simulator lab`). Currency uses `$1,234.50` (`en-US`, two decimals for signed/net amounts, whole dollars for integer vault/wagers); percentages show two decimals with `+/-` signs for edge figures.
- **Accessibility:** all key text/background token pairs meet WCAG AA (text 17:1, muted 7:1, dim 5.3:1, placeholder 5.9:1 on their surfaces); every interactive element has a visible `:focus-visible` ring; a **Skip to content** link targets `<main id="main">`; active nav tabs carry `aria-current="page"`; icon-only controls and inputs have accessible names/labels; destructive resets keep native browser confirmations with consistent wording.
- **Responsive:** canonical breakpoints are **1100px, 900px, 760px, 600px and 480px** (with matching `min-width: 761px/1101px` layout rules for the one-screen Blackjack console). Shared reflow rules live in `css/ui-consistency.css`.

## Casino Floor (shared vault, Advantage Rating, leaderboard)

The **Floor** tab is a summary and social hub only: an Advantage Rating / Vault / Net profit / Wagered strip, the live net-profit board and the private friends room. There is no duplicate game directory because the **top bar** is the single game navigation (Floor, Blackjack, Baccarat, Crapless, Roulette, Video Poker, 3-Card Poker, Slots, Leaderboard, Train). Baccarat and Craps odds labs live inside their game pages, and the full leaderboard lives on the **Leaderboard** tab.

- **One shared vault (virtual credits).** Every solo game debits and credits the same vault (starts at $1,000). If the vault drops below a game's minimum, **Reload +$500** appears; reloads are tracked separately and never improve your rating. Slots accepts $1/$5/$10/$25 spins, the other tables start at $5.
- **Advantage Rating = expected value / total wagered.** Every settled wager adds its true theoretical EV, so the rating is the player edge your own bets carry. Positive means your decisions beat the house; `—` means you have not wagered yet. **$100 minimum wagered to rank**; net profit breaks ties. It is a skill measure over the long run - variance still decides short-term profit, and the rating is not a guarantee.
- **Climbing the board.** Every game on the floor has a negative house edge except blackjack with a bet spread. In **Blackjack**, each round's edge is estimated as `-0.43% + 0.50% x whole true count` at the moment the bet went down (6 decks, S17, DAS, 3:2). Flat-betting the minimum keeps the rating modestly negative; betting minimums at low/negative counts and spreading at high counts moves it positive. Low-edge alternatives (Baccarat Banker 1.06%, 9/6 Video Poker 0.46% with optimal holds, Craps Odds 0%) lose less rating than high-edge bets (Tie 14.36%, Any 7 16.67%, American Roulette 5.26%).
- **Leaderboard tab - live global board.** Every player who opens CountLab gets a persistent local player id and automatically syncs their chosen name, vault, wager handle, **net profit**, Advantage Rating and rounds to the shared live board. **Primary ranking is net profit** (ending virtual bankroll minus starting bankroll minus reloads); Advantage Rating breaks ties and shows the skill edge behind the result. The board polls every 7 seconds while open, pushes your snapshot after each settled bet/name change, caches the latest known players in localStorage and shows a **Live · N players** badge (or offline status if the shared store is unreachable). Real players are listed by net profit (you highlighted), followed by eight **House marks** to beat (Perfect counter +1.50%, 9/6 Video Poker -0.46%, Baccarat Banker -1.06%, Craps Pass + 2x Odds -1.79%, 3-Card Ante+Play -2.01%, European Roulette -2.70%, Lucky Reels -3.96%, American Roulette -5.26%) as edge reference benchmarks. Baccarat includes a live **Shoe patterns** tracker (Banker/Player/Tie shares, current and longest streaks, last-8 sequence) and Roulette includes a **Wheel tracker** (colour shares, unique numbers, hot-number counts). An expandable **How the Advantage Rating is calculated** panel lists every game's exact assumptions. Below that, **Your floor record** breaks down wagers, edge and net by game, and **Reset career** returns you to a fresh $1,000 (keeping your name and training stats).
- **Live board storage.** The shared board is a public JSON document on jsonstorage.com (`Di7fXXy-Giitlo`, 100 KB cap, expires 30 days after the last write; the write key is embedded in the client because this is a public virtual-credits board). Only the display name and virtual casino stats are stored - no emails, accounts or real money. The client validates/sanitizes entries and caps the board at 400 players. If the service is down, the last cached board plus your local player still render.
- **Private friends room (P2P).** On the Leaderboard tab, enter a name and **Create room** to get a 4-letter code (e.g. `K7QP`), or type a friend's code and **Join room**. Each person keeps playing any game on the floor on their own device; the host relays live snapshots of everyone's rating, vault, wagers and profit in a private room. Up to 8 players; the host leaving closes the room and returns guests to the live board. Uses the bundled PeerJS/WebRTC library and the free PeerJS broker for the initial handshake.
- **UI Dev / test menu.** The footer **UI Dev** link opens a non-intrusive dev drawer with local testing tools: add/remove **test friends** (custom name, edge %, wager, net; or add 4 samples), reset all stats/career, add or set vault credits, refresh/push the live board, view live board status, and jump to any screen. Test friends appear only on this device's leaderboard with a `test` badge and are stored separately in `localStorage` (`countlab_test_friends_v1`).
- **Blackjack "Play with friends"** (shared table, room-code P2P, up to 5 seats) remains under **Blackjack -> Play with friends**. That mode keeps its own per-room $1,000 stack and does not feed the solo vault or Advantage Rating; use the live global board above to compete with everyone while playing any game.
- **Reset stats.** The footer **Reset all stats** button resets both the training stats (`countlab_v1`) and the Casino Floor career (`countlab_casino_v1`: vault back to $1,000, wagers/edge/net/rounds cleared) and refreshes every header/Floor/Leaderboard view. **Reset career** on the Leaderboard resets only the casino career and keeps training stats.
- **Name and persistence.** Change your name on the Floor; vault, career stats, rating and name are saved in this browser's `localStorage` (`countlab_casino_v1`) and survive reloads. The player id lives in `countlab_player_id_v1` so resetting stats keeps the same live-board slot. Everything is virtual credits only.

## Modes

> In the app, **Basic Strategy**, **Learn**, **Value Sprint**, **Count Drill** and **True Count** live under the **Train** dropdown in the header; **Blackjack** opens Table Play. Baccarat and Crapless Craps each have **Play** (default) and **Odds & simulator lab** sub-tabs.

| Tab | What it does |
|---|---|
| **Table Play** | The real game from the player's seat: a 4–6 deck table with 1–5 players (or Random), a dealer, the pit, the cashier and a full room. You play your own hand, count every card, read the discard tray to estimate decks left, and see how the round built the count. A **Hi-Lo cheat sheet** reference sits right below the table. |
| **Basic Strategy** | Normal blackjack with the same 4–6 deck shoe, seats, dealer rules, payouts, **counting tools (Iron Man, Tray guide, Lost count? Reset) and suspicion meter** as Table Play. You practise **house rules** (dealer stands on all 17s, BJ 3:2, double any two cards, DAS, split up to 4 hands, split aces one card). Every Hit/Stand/Double/Split is graded against basic strategy immediately and reviewed right after the hand — there is **no count-entry checkpoint or count grading** in this tab; count on your own. Includes a compact hard-totals chart plus collapsible soft-totals, pairs and count reminders below the table, and the same real seat-order, cut-card and join-mid-shoe systems. |
| **Learn** | Five focused sub-tabs, one lesson at a time: **1 Count** (three card values, cancel-pairs steps and a collapsed extra-tips fold), **2 True count** (whole-deck shortcut table, bet ramp and a collapsed examples/half-deck fold), **3 Play & recover** (four quick freeze routines and a collapsed mid-shoe/interruption fold), **4 Freeze drill**, and **5 24h plan** (compact 24-hour path, session stats, collapsed crash course). |
| **Value Sprint** | 60 seconds: a card flashes; hit `+1` / `0` / `−1` (keys `1` `2` `3`). |
| **Count Drill** | Cards deal one by one; report the final running count. 10–52 cards, self-paced or 4 speeds. **Cards per hand** (1 / 2 / 3 / 5) shows a full hand at once so you can practise calculating whole hands; feedback groups the cards by hand with each hand's net. **Start count** (0 / −3 / −6) starts the drill already below zero so you can rehearse counting while "in the hole" — the hint reminds you that a high card digs 1 deeper and a low card pays off 1, and feedback starts the running count from the chosen value. |
| **True Count** | Whole-deck scenarios only (1–5 whole decks left), a dynamic shortcut hint and step-by-step “Easy way” feedback. Decks left are whole, and the true count is always a **whole number** — divide, then drop the fraction (e.g. +9 ÷ 6 = 1.5 → +1). Decimal answers are rejected. |
| **Baccarat** | **Play the table** (default): a blue-felt punto banco table with a dealer, shoe, chip tray, real cards and 8-deck third-card rules. Bet PLAYER (1:1, tie pushes), BANKER (0.95:1 after 5% commission), TIE (8:1), DRAGON 7 (Banker wins with a three-card 7, 40:1) or PANDA 8 (Player wins with a three-card 8, 25:1); Clear / Rebet / Cash-in, bead plate, Space-to-deal. **Odds & simulator lab**: one tool at a time - **Odds calculator** (commission 0/4/5/6/10%, Tie 7:1/8:1/9:1, wager size and three clean Player / Banker / Tie cards with win chance and expected value) or **Shoe simulator** (bet, hands and a real 8-deck shoe run with four result tiles). The counting reality check sits in a collapsed fold. |
| **Crapless Craps** | **Play the machine** (default): a standalone neon crapless bubble-craps cabinet (no dealer, no crowd) with a cylindrical dice popper (green scalloped cap, orange base ring), bright green touchscreen layout and physical red ROLL button. Pass Line (5.38% edge, 7 wins on come-out, every other total 2-12 becomes the point), true 2x Odds (0% edge), Come (7 wins, other totals travel), Place bets 2-12 (11:2 down to 7:6), Field, Hardways, Any 7, Any Craps and **Hop bets** - the **HOP** button on the layout swaps the Hardways panel into the Hop bets panel in place (tap **HARDWAYS** to swap back); 6 hard hops pay 30:1 and 15 easy hops pay 15:1, the machine chip rack sets the stake, bets resolve on the next roll, work on the come-out, and show in a live chip strip. Plus Clear/Take down, roll history, sounds, Space-to-roll and Reload. **Odds & simulator lab**: one tool at a time - **Bet explorer** (ranked dropdown grouped by edge, wager size, big house-edge tile plus win chance / pays / resolves cards, quick picks and a collapsed "All bets ranked by house edge" bar list) or **Roll simulator** (bet, cycles and four result tiles), with the RNG/counting note in a collapsed fold. |
| **Roulette** | American double-zero wheel (5.26% edge) or European single-zero wheel (2.70% edge), animated SVG wheel and ball, compact 12-column layout. Straight-up pays 35:1, dozens and columns 2:1, red/black/odd/even/1-18/19-36 1:1; Clear/Rebet/Reload, recent numbers, Space-to-spin. |
| **Video Poker** | 9/6 Jacks or Better at max coins ($5/hand, RTP 99.54%, 0.46% edge), fresh 52-card deck every hand. Seated cabinet view in the shared casino room. Click cards to HOLD then DRAW; paytable strip highlights the winning hand. **Best hold** computes the exact optimal hold by enumerating every draw for all 32 hold combinations. |
| **3-Card Poker** | Ante + Play against the dealer (dealer qualifies queen-high or better; play Q-6-4 or better; book hint on every hand) with ante bonus 1/4/5, plus independent Pair Plus (40/30/6/3/1). Dealer cards stay face down until Play/Fold; Fold still settles Pair Plus. Edges: Ante+Play 3.37% of the Ante (about 2.01% of total action), Pair Plus 2.32%. Space to deal, P to play, F to fold. |
| **Slots** | **Lucky Reels** - seated cabinet view in the shared casino room: 5 reels, 3 rows, 10 fixed lines, $1/$5/$10/$25 total bet. Nine symbols on independent 45-stop strips; line wins pay left-to-right for 3/4/5 and the Diamond is also a scatter (3/4/5 pay 5x/30x/300x total bet). Exact enumerated RTP 96.04% (3.96% edge), paytable and math in the fold below the machine. Space to spin. |

## Casino games - true algorithms and odds

All seven games use independent, unbiased random draws (`crypto.getRandomValues` when available, otherwise `Math.random`) and the real payout tables. The fold below each game lists payouts, and the Leaderboard's "How the Advantage Rating is calculated" panel lists the exact EV assumptions.

- **Roulette.** American wheel order has 38 pockets (0, 00, 1-36); European has 37 (single 0). Every straight number pays 35:1 (true 37:1 / 36:1), dozens and columns 2:1, even-money bets 1:1; 0 and 00 lose outside bets. Expected return: straight 35/38 - 1 = -5.26% (American) or 35/37 - 1 = -2.70% (European); all offered bets on a wheel share that edge. Splits/streets/corners/six-lines are not offered; they carry the same edge.
- **Video Poker (9/6 Jacks or Better, 5 coins).** Paytable in coins: Royal 4000 (800:1 at max coins), Straight Flush 250, Four of a Kind 125, Full House 45, Flush 30, Straight 20, Three of a Kind 15, Two Pair 10, Jacks or Better 5. Aces are low in A-2-3-4-5 straights; a wheel straight flush is not a royal. Perfect-play RTP is 99.5439% (0.4571% house edge). The **Best hold** hint is exact: it evaluates all 32 hold masks against every possible draw from the 47 unseen cards (with single-card holds cached by rank), so it never uses a heuristic strategy chart.
- **3-Card Poker.** Hand order: straight flush > three of a kind > straight > flush > pair > high card; A-2-3 is the lowest straight (ranked below 2-3-4) and A-K-Q is highest. Dealer qualifies on queen-high or better. Optimal ante strategy: play Q-6-4 or better, fold Q-6-3 or worse. Ante bonus 5/4/1 for straight flush/trips/straight, paid on the Ante even when the dealer wins. Pair Plus 40/30/6/3/1 pays on your cards alone, whether you play or fold. Combined Ante+Play house edge is 3.37% of the Ante (2.01% element of risk); Pair Plus is 2.32%.
- **Lucky Reels (slots).** Each reel is an independent 45-stop strip with weights 7x1, Diamond x2, Bell x3, BAR x4, Cherry x5, Lemon x6, Star x7, Ace x8, King x9. Ten fixed paylines; line prizes in credits per line bet (total bet / 10): 7 340/1700/8000, Diamond 160/640/3200, Bell 92/380/1550, BAR 64/275/1150, Cherry 48/185/750, Lemon 37/135/520, Star 30/105/370, Ace 24/74/250, King 15/50/155 (3/4/5 of a kind). Diamond scatter anywhere pays 5x/30x/300x total bet for 3/4/5. Full enumeration of the line EV plus the binomial scatter distribution gives RTP **96.04%** (house edge 3.96%); the in-game "Paytable & exact reel math" fold documents it.
- **Crapless Craps edges.** Pass Line 5.38%, Odds 0%, Come 5.38%, Place 2/12 7.14%, 3/11 6.25%, 4/10 6.67%, 5/9 4.00%, 6/8 1.52%, Field 5.56% (2 and 12 pay 2:1; 3,4,9,10,11 pay 1:1), Hard 4/10 11.11%, Hard 6/8 9.09%, Any 7 16.67%, Any Craps 11.11%, Easy hop 11.11% (15:1 on two different dice), Hard hop 13.89% (30:1 on a double). Place and Hardway bets are off on the come-out and working while a point is on; Hop bets are one-roll bets that work on every roll including the come-out. Pass Line wins leave the stake up for the next come-out until a seven-out or Take down; Odds are paid at true odds (2/12 6:1, 3/11 3:1, 4/10 2:1, 5/9 3:2, 6/8 6:5). Taking bets down or replacing them before they resolve reverses their recorded wager and EV, so the Advantage Rating only counts money that actually went into action.
- **Baccarat edges (8 decks, 5% Banker commission).** Player 1.24%, Banker 1.06%, Tie 14.36% (8:1), Dragon 7 about 7.61% (40:1), Panda 8 about 10.19% (25:1). Natural 8/9 stands; Player draws on 0-5; Banker follows the standard third-card table. Ties push Player and Banker; Dragon 7 and Panda 8 lose on a tie. Commission is rounded to the nearest cent.
- **Blackjack edge model.** The table uses the existing rules (6-deck default, dealer stands all 17s, 3:2 blackjack, double any two, DAS, split to 4 hands, split aces one card). For the rating, each settled round is weighted by its total wager (including doubles and splits) at `edge = -0.43% + 0.50% x tcWhole` using the actual whole true count when the bet went down. Auto-play and manual play both count; the wager decisions are yours.

## Table Play

### The room, from your seat (proper depth and perspective)
- The felt is a 2.5D casino scene viewed from your seat: wood-panelled room, chandelier, carpet, cashier cage, framed 21 art, wall sconces, ceiling camera.
- **The dealer** stands behind the far rail, large and facing you — head, torso, vest and bow tie visible, with separate animated arms and hands resting on the felt in front of the chip tray.
- **Other players** sit around the curved table as full **seated half-body characters** (four different people, 3/4 view turned toward the dealer, hands resting on the rail). Left-side seats face right and right-side seats are mirrored to face left. Inner seats sit beside the dealer; outer seats sit closer to you at the frame edges. Their cards and chips sit on the felt **in front of** them, with name tags between their body and their cards. On a phone the two outer figures sit beside the camera and the inner pair frames the dealer.
- **The table** is a real curved blackjack table in perspective: wood rail, deep green felt with a light pool and fine texture, arc-printed `BLACKJACK PAYS 3 TO 2`, a dealer chip tray at the far edge, and the discard tray and shoe set on the felt to either side of the dealer.
- **The pit** (podium + pit boss) stands in the background between the dealer and the far-right player, **behind the table rail** — he never overlays the felt. His base is naturally hidden by the rail. On a phone the pit sits in the background above the right-hand seats.
- **Layering is strict**: room → pit → dealer body + player figures → table → dealer arms → trays → live cards/chips → callouts → shuffle/sweep effects → pit boss walk-down and verdict.
- **Dealer's cards and chips never collide**: the chip tray sits high at the far edge, the dealer's hands rest just below it, and cards are dealt further down the felt, between the print arc and the betting circles.

### Physical trays (no more invisible stacks)
- The **shoe** is a real box with a front lip, a stack of striped cream card backs that shrinks as cards leave, a gold `CUT` tab, and a yellow glow when the cut card is out.
- The **discard tray** is a real tray box that fills with a visible striped card stack as the shoe is dealt (it updates at the end of each round so you can read it at the checkpoint). The optional **Tray guide** ruler marks full-deck steps in bold (with faint half-deck marks for optional precision).

### Every action is animated
- **Fresh shoe shuffle** (Start, New shoe, or the automatic cut-card reshuffle): the dealer's arms work a riffle, two five-card packets spread and bridge, loose cards fly from both packets into a neat stack and sweep into the shoe, the shoe stack rises from empty to full, the discard tray empties, the cut tab lands, two shuffle sounds play, and the status reads “Dealer is opening fresh decks and shuffling…”. Nothing can be clicked until the shoe is loaded.
- **Pulling cards**: every card slides out of the shoe to its seat with a Web Animations flight while the dealer's shoe-side arm reaches and pulls, the shoe nudges, and a card sound plays. The hole card flies face down and flips with a reveal animation.
- **Bots / Auto-you**: a short randomized think pause, a `Hit` / `Stand` / `Double!` bubble on their seat, then the action.
- **Dealer sweep** before each new bet: every card and chip lifts off the felt as an animated ghost and flies to the discard tray or dealer chip tray while the dealer leans and sweeps with both arms.
- **The dealer always plays the real rules**: stands on all 17s (including soft 17), hits below 17, and **draws whenever any seat still has a live hand** — not just yours — so he never “stands on 13” because you busted while another player is still alive. If every hand is bust or blackjack, the hole card is revealed and the dealer correctly does not draw (“All hands settled — dealer doesn't draw.”).
- **Totals** pop when they change, **result pills** (`WIN`, `LOSE`, `PUSH`, `BLACKJACK`) pop in, **chips** drop onto betting circles, **round net** floats up, **seat figures** fade in, **status/feedback panels** slide in, and the **suspicion bar** eases between colours.
- **Pit call**: dealer's arm raises and waves, the call bubble pops in, the pit boss's reply bubble pops in, and the pit boss glows while notified.
- **Backoff**: scene dims, the pit boss walks from the podium down around the table into the foreground (growing as he approaches), the verdict bubble slides in, and the `BACKED OFF` stamp slams down.

### Iron Man HUD (training aid toggle)
- Click **Iron Man: Off / On** in the Table Play header to show a live training strip above the felt; the choice is saved between visits. Off by default, so normal runs keep the count hidden.
- While it is on, the strip updates after **every counted card** and shows:
  - **Running count** — big live RC plus the equation `lows (+1) − highs (−1) = RC`.
  - **Decks left** — exact live decks left, e.g. `6 − 2.8 dealt = 3.2`.
  - **True count** — live whole-number TC with the full equation `TC = RC ÷ decks left = … → drop the fraction`, and a whole-deck check (`… ÷ 3 = …`).
  - **Bet ramp** — the recommended units for the current TC, insurance advice and approximate edge.
- Every face-up card on the felt gets a small **+1 / 0 / −1** tag (green / grey / red) while Iron Man is on. Face-down hole cards get no tag until they flip, and the tags appear immediately on cards already on the table when you toggle it on.
- Toggling it off hides the HUD and all tags (the data stays ready if you toggle it back on). The HUD hides automatically when the session is over (backed off) and returns on a new session.

### Reading the tray — no deck counter
- Like a real table, there is **no HUD showing exact decks left**. The only instrument is the **discard tray**.
- A **Tray guide** ruler (toggle top-left of the scene, preference saved) marks **full-deck steps** (1, 2, 3…) in bold, with faint half-deck marks only if you want extra precision. Turn it off as you improve.
- At the end of every round the checkpoint asks for two things:
  1. **Running count** — the count you tracked.
  2. **Decks remaining** — your estimate rounded to the **nearest whole deck** (`−` / `+` by one deck, or the whole-deck slider, 1 to shoe size). No .5 steps. The estimate keeps your last value; it is never auto-filled with the answer.
- **Why whole decks (and whole true counts)?** Dividing RC +1 by 5.5 is slow and error-prone. Round the tray to a whole deck instead: early in a 6-deck shoe the tray looks like 0–0.4 of a deck → still 6 left → +1 ÷ 6 = 0.2 → drop the fraction = **0**, so you bet the minimum and move on. True count is always a whole number — divide, then drop the fraction. Whole-deck rounding gives the same betting decision almost every time, in one second. If you ever want finer precision, double the RC and double the decks (2.5 left → ÷5; 3.5 left → ÷7; 1.5 left → ÷3) — taught as an optional extra in Learn, still dropping the fraction at the end.
- Stuck? **Coach my tray read** walks through the read step by step in whole decks — how deep the tray stack is to the nearest whole deck, the starting shoe size, and the subtraction — and offers **Use x decks** to apply it. It never reveals the running count or true count.
- **Reveal answer** (or submitting with an empty count) shows the full answer without grading or changing stats.
- Feedback grades **both** skills: the count, and whether your whole-deck read was within **half a deck** of the actual decks left (rounding to the nearest whole deck always meets this). It shows the actual decks left next to your read, the whole-number true count next to your own TC (`your count ÷ your decks`, fraction dropped), the bet ramp, insurance, edge, suspicion change, and the per-round card breakdown behind it.
- Two HUD accuracy stats track progress: **Count acc.** and **Tray acc.** (whole-deck reads within half a deck).

### Real seat order (not always first)
- **Your seat** selector: **Random** (default — a new random seat between shoes), **First** (first base), **Middle**, or **Last** (third base). The control is set before starting a session and is locked while a hand is in play.
- You are **not always dealt first**. The dealer deals and players act in real seat order from first base around to third base: bots seated before you get their cards and play before you; bots after you go after you. Your seat badge above your hand reads e.g. `Seat 3 of 5 · middle seat`, and the betting status names your seat and who acts first.
- The view stays **first-person** (the felt is always centred on you, as if you are looking down from your chair). Random seats default to a fresh position each shoe; choose First/Middle/Last if you want a fixed seat.

### Your move — Hit / Stand / Double / Split
- Switch **You** between **Play** (you decide) and **Auto** (basic strategy plays your seat). The toggle locks while a round is in progress or the dealer is shuffling.
- On your turn the table shows a **Your move** badge, highlights the active hand, and offers four buttons (also keys `H` `S` `D` `P`):
  - **Hit (H)** — take another card; the buttons return after the card lands.
  - **Stand (S)** — keep your total.
  - **Double (D)** — only on a live two-card hand (not split aces, not 21+); doubles your wager, takes exactly one card and ends that hand. Needs enough bankroll for the extra wager.
  - **Split (P)** — only on a matching pair (same value, so any two 10-value cards count too). Adds a matching wager and a new hand. You can re-split up to **4 hands**. Split aces get one card each and stand automatically; 21 after a split is not a blackjack.
- Disabled buttons explain why in their tooltip (not a pair, already hit, not enough bankroll, maximum 4 hands, etc.). Held keys and illegal keys are ignored safely.
- Each hand has its own cards, total, flag (DOUBLE / SPLIT / BLACKJACK), result pill and physical chip stack on its own betting circle. Round net flies up on the felt.

### Chips and bankroll
- Buy-in is $1,000; 1 unit = $10. Chips: $10, $25, $50, $100, drawn as real chip stacks. Click chips to add them to your bet, **Clear** to take them back, **Deal** (or Enter) to start the round.
- Your last bet is auto-placed at the start of each betting phase, so you can just press Deal.
- Payouts: win 2× wager, blackjack 3:2 (2.5×), push returns the wager, loss pays nothing. Doubling and splitting take the extra wager from the bankroll when you click.
- If the bankroll drops below $10 it is topped up by $1,000 at the next bet (plus a notice).

### Switching shoe size + Lost count? Reset
- The **4 / 5 / 6 decks** selector works without refreshing: while idle it just changes the shoe size, and between rounds (betting, checkpoint or feedback) clicking another size starts a fresh shoe of that size with the full dealer shuffle (bankroll, seats and session stats are kept). During a live hand the shoe-size buttons are locked and visibly dimmed.

### Deck cutting + joining mid-shoe
- **Cut card** selector: **Early / Standard / Deep** controls how deep the shoe is cut before the reshuffle.
  - **Standard** (default) cuts like a typical strip: roughly 1.7–2.2 decks left in a 6-deck shoe.
  - **Early** leaves more cards behind the cut card (~40% of the shoe left — shorter play between shuffles).
  - **Deep** cuts near the end (~15% of the shoe left — about one deck in a 6-deck shoe, longer play and better penetration).
  - **Visible cut point**: a gold band inside the shoe stack (plus a mini shoe preview beside the controls) marks exactly where the cut card sits — Deep sits near the bottom, Standard around a third of the way up, Early higher. A note under the controls shows the cut depth in cards/decks and updates immediately when you click Early/Standard/Deep (even before starting).
  - **The shoe is full at the start by design** — the cut card does not remove cards; it marks the penetration point. As cards are dealt the stack shrinks down to the gold band; when it reaches the band the shoe glows and reshuffles before the next round. (Deep = long play, ~1 deck left behind the cut; Early = short play, ~2.5 decks left.)
  - The cut depth is applied when the dealer makes the shoe; changing it between rounds (betting, checkpoint or feedback) starts a fresh dealer shuffle with the new cut. During a live hand the cut buttons are locked.
- **Start → Join mid-shoe** (beside Fresh shoe) simulates walking up to a table already in play — the usual casino situation.
  - Pressing Start goes straight to betting with **no fresh-shoe shuffle**: the dealer loads a freshly shuffled shoe and randomly removes **~28–68%** of it into the discard tray (always leaving the cut card ahead), so the shoe stack is partly used and the discard tray already shows cards.
  - The count starts at **0 from arrival** (no knowledge of cards already in the tray): `tbl.rc`, lows and highs are 0, and every card dealt from then on is counted normally.
  - At the checkpoint the field reads **Count from arrival**, and a banner explains that cards already in the tray are unknown and there is **no true full-shoe count until the next shuffle**.
  - Submitting is graded as **“Arrival count correct!”** (or Count off); feedback labels the true-count cell **TC from arrival**, states it is a partial shoe, and sets **Next bet** to Minimum ($10) — *wait for the next shuffle* — and **Insurance** to Decline (no reliable true count). Suspicion treats the partial-count bet as non-counter action.
  - Tray reading still works exactly as normal because the discard stack and shoe stack reflect the pre-dealt cards.
  - Starting a new shoe / cut-card reshuffle clears mid-join and returns to a fresh full shoe with count 0. Join mid-shoe works identically in **Basic Strategy** — same partly used shoe/tray, same count-from-arrival note and the same suspicion flow (no count checkpoint in Basic Strategy).
  - The **Join mid-shoe** choice applies when you press Start playing; it is locked once a session is running. To re-roll a new mid-shoe table, start a new session.
- **Lost count? Reset** is always visible at the top-left of the felt (under the Tray guide chip) for the whole session - betting, dealing, your turn, dealer's draw, checkpoint/feedback, sweep and shuffle - because you can lose the count at any moment. It is only disabled (dimmed) before a session starts and after being backed off (the welcome / back-off panel covers the scene then).
  - Clicking it during live play (or during betting / sweep / shuffle) marks a reset point at that exact moment in the shoe and tells you to restart at **0 from the next card**.
  - Clicking it at the **checkpoint or feedback** marks the reset **for the next card**: the round currently on screen is still graded on the full-shoe count, and the new count starts at 0 on the first card of the next round. The button reads "Lost count? Reset for next card" -> "Reset set for next card", and the checkpoint banner explains that this round uses the full-shoe count.
  - From then on, the checkpoint asks for - and grades - the **running count since your reset** (until the shuffle). A banner explains the reset point ("after N cards, X decks still in the shoe"), the round log dims cards counted before the reset, and feedback shows both your reset count and the full-shoe count for reference. The true count and tray math still use the full shoe; big bets wait for the shuffle.
  - The reset stays active across rounds in the same shoe (the button reads "Reset again (from next card)" during play if you lose it again, or "Lost count? Reset for next card" at the checkpoint). A new shoe / shuffle clears it automatically.
  - With Iron Man on, the running-count cell also shows "· since reset: +x" (hidden while a checkpoint/feedback reset is still waiting for the next card).

### Suspicion, the pit call and being backed off
- 0–39% **Cool** · 40–69% **Floor watching** · 70–99% **Pit boss notified** · 100% **Backed off**.
- **Small action never gets you flagged.** $10–$20 total action (all your hands and doubles combined) adds no heat at all; $10 bets cool you down (−5 at TC < 1, −2 otherwise). $30–$40 action only gets a tiny glance (+1.5) when it lands at TC 2+, and cools at low counts — so flat betting, casual $20–$40 mixes, or a small $30–$40 spread at high counts stay under the radar.
- **Real heat comes from $50+ total action.** Base heat grows with the number of units, plus a ramp bonus when it tracks a high count (TC 2+), plus the classic counter-tell bonus at TC 3+. A clueless $100 flat bettor eventually draws attention too (+8 a round at a low count). Examples: a $50 bet at TC 4 adds +13.5 per round (about six rounds to the pit call); $100 at TC 5 adds +21.
- When suspicion reaches **70%**, the dealer raises his arm and calls **"Pit boss, may I see you?"**; the pit boss at the podium answers **"On my way."** and stays lit up while notified.
- At **100%** the scene darkens, the pit boss walks down from the podium into the foreground and delivers his verdict, a **BACKED OFF** stamp lands, and the session ends with final bankroll, session net, peak suspicion, count accuracy and tray-read accuracy. **Start a new session** resets the session (bankroll, shoe, heat, round, scene, shuffle) while keeping lifetime stats.
- Each round's feedback explains exactly what moved the meter.

### Pace and sound
- **Slow**: ~1.15 s per card with matching slow card flights and dealer arm, ~1.9 s think pauses, ~1.05 s per hit, ~1.5 s hole reveal, ~2.3 s to settle, ~1.25 s dealer sweep, ~2.6 s shuffle sequence.
- **Relaxed**: ~0.85 s per card, ~1.45 s think pauses, ~0.82 s per hit, ~1.2 s hole reveal, ~1.8 s to settle, ~1.0 s sweep, ~2.0 s shuffle.
- **Realistic** (default): ~580 ms per card with flights out of the shoe, ~1.05 s think pauses (randomized ±35%), ~640 ms per hit, ~0.98 s hole reveal, ~1.45 s to settle, ~0.84 s dealer sweep, ~1.5 s shuffle sequence.
- **Brisk** and **Fast** speed everything up (Fast is used for quick drills/testing). The dealer's arm swing follows the chosen pace too.
- **Sound** toggles light WebAudio effects (deal, flip, chips, win/lose, blackjack, shuffle riffles, sweep, pit call/reply, alarm); the choice is saved between visits.

### Counting each round
- After each round, type the running count, set your tray estimate, and press **Check** (Enter works), or press **Reveal answer** to see the answer without scoring.
- Feedback shows the count result, a tray-read verdict banner, decks remaining (actual + your read), true count (sharp + your read), next bet from the ramp, insurance advice, and the suspicion change.
- **How this round's count was built** lists every counted card in the exact order it was counted — your cards, the dealer's upcard, each split draw, each double card, your hits, the hole card when revealed, and dealer hits — with who had it, its rank/suit, its Hi-Lo value (+1 / 0 / −1) and the running tally after each card. It stays hidden while you lock in the count (so the summary cannot spoil the answer) and opens under the feedback inside the popup, with a one-line summary and a plain-English intro.

### Learn cheat sheet (always below the table)
- A compact reference card grid: **Hi-Lo values** and **Easiest count — cancel pairs** stay visible, while **Decks left & TC** (the one-glance shortcut table for 1–6 decks and a worked example), **Your move** (Hit / Stand / Double / Split keys and rules), **Bet ramp** ($10 / $20 / $30 / $40+) and **Staying sharp** (freeze, reset, suspicion) open in collapsed folds. It is a responsive card grid under the felt (three columns on desktop, stacking on narrow screens).

## Basic Strategy tab — normal blackjack, play by the book + count on your own

- A **separate tab** that reuses the same Table Play scene, shoe, card values, seat layout, dealer AI (stands on all 17s, draws when any hand is live), double/split rules and 3:2 payouts — with the **counting tools and suspicion layer** on, but **no count-entry checkpoint or count grading**.
- **House rules practised**: 4–6 deck shoe, dealer stands on all 17s, blackjack pays 3:2, $10 minimum, double on any first two cards, double after split, split up to 4 hands, split aces get one card and stand, no surrender.
- **Count on your own here** — the Hi-Lo running count still tracks every card (and resets with each shoe), and **Iron Man** (live RC/TC + card tags), **Tray guide**, **Lost count? Reset** and mid-shoe join all work as in Table Play. There is deliberately **no “what's the count / how deep is the tray?” checkpoint** at the bottom of Basic Strategy and no count grading — the only round-end panel is the book review.
- **Same suspicion model** — bankroll/action heat uses the true count at the time the bet went down: small $10–$20 action stays cool, $30–$40 gets a tiny glance only at TC 2+, and $50+ action builds real heat (more when it tracks a high count). At 70% the dealer calls the pit boss; at 100% the boss walks down and backs you off (the back-off summary shows **Book accuracy** in this mode). Feedback includes the same suspicion note/explanation after every round.
- **Basic strategy grading** — every time it is your turn, the book play is computed from your hand and the dealer's upcard (hard totals, soft totals, pairs, including double-after-split and fallbacks when doubling/splitting is not legal). Your decision is logged and graded:
  - A chip at the top-left of the felt shows the result immediately (`Book: Hit ✓` / `Off the book — book says Stand`).
  - After the hand a **book review** appears immediately (no count quiz first): every decision with your cards, total, dealer upcard, what you chose, what the book says and ✓/✗, plus net result, book accuracy, book streak, hands played and the suspicion note.
  - Persistent stats: `bookHands`, `bookMoves`, `bookMovesCorrect` (shown as **Book acc.** and **Book streak** in the HUD).
- **Basic-strategy chart** sits below the table: **Hard totals** stays open, while **Soft totals**, **Pairs**, **Count on your own** (Hi-Lo values + suspicion reminder) and **Your seat** open in collapsed folds for the exact house rules.
- **Same real seat-order, cut-card and mid-shoe systems** as Table Play: Random / First / Middle / Last, Early / Standard / Deep cut, Fresh shoe / Join mid-shoe.

## Learn tab — five focused lessons

The Learn tab is split into **five sub-tabs**, so only one short lesson is on screen at a time. Each lesson leads with the essentials; deeper notes and examples sit in collapsed folds:

1. **Count** — the three card values, three cancel-pairs steps, a worked example, and a **starts at −6** Count Drill shortcut; **negative counts (“in the hole”)**, what to count and the sanity check sit in the extra-tips fold.
2. **True count** — the whole-deck shortcut table and bet ramp stay visible; worked whole-deck examples and the optional half-deck ×2 trick sit in a collapsed fold. A callout explains that **true count is always a whole number** — divide, then drop the fraction (+9 ÷ 6 = 1.5 → +1, +4 ÷ 3 = 1.3 → +1).
3. **Play & recover** — four quick routines (Freeze & Count, count to the felt, reset rule, back-counting) with a collapsed fold for **mid-shoe entry** and **“someone hits while I'm still counting?”** — the three-layer method:
   - **Layer 1 (initial deal):** count each two-card hand once, then freeze the total.
   - **Layer 2 (action cards):** a hit or double is just **one new card** — add it as it lands; never recount the first two cards.
   - **Layer 3 (dealer):** add the hole card when it flips, then each dealer hit.
   - If someone hits mid-scan: add the hit card now, then return to your place-marker.
4. **Freeze drill** — the mini-round includes **Player 2 playing basic hit/stand**, so their hits interrupt you while you keep the count.
5. **24h plan** — the compact six-block 24-hour path with Go buttons, session stats, a collapsed 6-step crash course, and practice tips.

- **① Count — cancel pairs**: only lows (2–6, +1) and highs (10–A, −1) matter; 7–9 are invisible. Every low cancels one high — cross out pairs and count only leftovers, saying “plus”, “minus”, or “zero” for what remains, keeping one running total. Worked cancel examples are shown on the page.
- **② Divide — RC ÷ whole decks left**: **round the tray to the nearest whole deck** (3, 4, 5…) and subtract (`decks left = shoe size − tray`). No half-decks needed. The 2-second rule: round the tray → subtract from the shoe → use the shortcut table:
  - 1 deck → RC stays the same
  - 2 → halve the RC
  - 3 → thirds (ask “3 × what = RC?”: 3→1, 6→2, 9→3, 12→4)
  - 4 → quarters (halve twice)
  - 5 → double the RC, then ÷10
  - 6 → halve the RC, then ÷3
- **Worked whole-deck examples** are on the page: RC +8 with 5 left → 16 ÷ 10 = 1.6 → +1; RC +6 with 3 left → +2; RC −6 with 2 left → −3; RC +1 with 6 left → 0.2 → 0 (bet the minimum).
- **Optional half-deck precision (collapsed by default)**: double the RC and double the decks, then divide by the whole number — 1.5 left → ÷3, 2.5 left → ÷5, 3.5 left → ÷7, 5.5 left → ÷11. Examples: RC −9, 1.5 left → −18 ÷ 3 = −6; RC +8, 2.5 left → 16 ÷ 5 = 3.2 → +3; RC +7, 3.5 left → 14 ÷ 7 = +2; RC +1, 5.5 left → 2 ÷ 11 = 0.2 → 0 (bet the minimum).
- **③ Bet — keep it simple**: ≤ +1 → 1 unit · +2 → 2 units · +3 → 3 units · +4+ → 4+ units; insurance at +3 or more.
- A 6-step crash course with **Go** buttons, “Three tricks to remember” (cancel first, one-glance division, sanity check), and session stats.
- The **True Count** drill uses **whole-deck scenarios only**: integer tray and decks-left values, one block per deck, a dynamic shortcut hint for the current number of decks left, whole-number answers only (divide, then drop the fraction; decimal input is rejected), and feedback with an “Easy way” worked line (e.g. “3 decks left → thirds → +3”).

### Never lose the count — the pro routine
- **Your turn: Freeze & Count** — before clicking Hit or Stand, lock the count in your head (“count is +3 — frozen”). Basic strategy only needs your hand and the dealer's upcard, not the count. If you hit, add only that one new card to your frozen number; after you stand, pick counting back up with the rest of the table.
- **Count to the felt — by seat or by pass** — count each card the moment it lands (not while it is in the air). Then verify by pass (first card to every seat + dealer upcard, then second cards + hole) or by seat (tally each two-card hand as a group, then the dealer); every card stays on the felt until the sweep.
- **Lost the count? Reset — never guess** — start again at **0 from the very next card**, keep playing basic strategy, treat the rest of the shoe as practice (big bets wait for the shuffle), and in Table Play press **Reveal answer** to see the exact breakdown and find where you drifted.
- **Joining mid-shoe: back-count to assume the count** — start at 0 when you arrive, count every face-up card and the hole as it flips, and only treat the true count as complete after watching a full shoe or after the shuffle. Most casino tables are half-dealt when you walk up: wait for the shuffle for a clean full-shoe count, back-count from the rail and join only if the count turns favorable (where mid-shoe entry is allowed), or sit and keep a partial “count from arrival” with no real true count until the next shuffle. Never guess the values of cards already in the tray. Practise it directly: Table Play → **Join mid-shoe** before Start, and choose a **Cut card** depth (Early / Standard / Deep).
- **Count Drill full-hand mode** — the Count Drill's **Cards per hand** option (1 / 2 / 3 / 5) shows 2, 3 or 5 cards together each step, so you can practise reading whole hands at a glance and adding the hand's net to the running total. Feedback groups the cards into hands and shows each hand's value alongside the running count.
- **Negative-count practice (“in the hole”)** — the Count Drill's **Start count** option (0 / −3 / −6) begins the round below zero. While the round runs, the hint reminds you: starting at −3 (3 in the hole), a high card digs 1 deeper (hole gets bigger, e.g. 10 → 4 in the hole) and a low card pays off 1 (hole gets smaller, e.g. 5 → 2 in the hole). Feedback shows the starting debt and runs the count from that value. Learn → Count explains the full method, including true count with a negative RC (divide the hole, keep the minus).
- The table **cheat sheet** repeats the freeze/reset rules right below the felt.

### Freeze Drill (Learn tab) — practice the exact skill
- A mini round with Player 2, the dealer and you. Cards are dealt one at a time; on your turn you must call **Hit** or **Stand** by basic strategy, the dealer reveals the hole card and draws to 17+, and only then do you report the running count.
- After every round you see your move graded **by the book**, the count result, the **whole-round cancel-pair breakdown** (lows vs highs, cancel pairs, leftovers) and a chip for every counted card so you can see exactly where a drift happened.
- **Lost the count? Show the reset rule** ends the round honestly, explains the reset-to-0-next-card rule and marks it as a miss — training the recovery habit instead of guessing.
- The drill tracks **Rounds**, **Count acc.**, **Moves by the book** and **Streak** and saves them with your other stats.

### The 24-hour path (Learn tab)
- Six focused blocks with **Go** buttons: Hour 0–1 learn the three numbers → Hour 1–3 make values automatic → Hour 3–5 Freeze Drill → Hour 5–7 tray reading + division shortcuts → Hour 7–12 full shoes on Table Play → Hour 12–24 speed and discretion ($10–$40 to stay cool, $50+ only when you can hold the count through your own move and the dealer's draw).

## Multiplayer - play with friends (room-code P2P)

- **Play with friends** in the Table Play console opens the room lobby. One player clicks **Create room** and gets a 4-character code (e.g. `ZMCJ`); friends open the same folder, press **Play with friends**, enter their name and the code, and join. One code covers the whole room (up to **5 players** including the host).
- **No server of our own**: browsers connect peer-to-peer over WebRTC using the bundled `js/vendor/peerjs.min.js`. The free PeerJS cloud broker is only used for the initial handshake; cards and actions travel directly between the host and each guest. Both sides need internet access for that handshake.
- **Host-authoritative table**: the host's browser owns the shoe, dealer, bets, turns, payouts and settlement. Guests send their own bet / Hit / Stand / Double / Split actions; the dealer's hole card is never sent to guests until it is revealed.
- **Lobby**: host picks 4/5/6 decks and the pace (Slow / Relaxed / Realistic / Brisk / Fast); everyone sees the live player list, and a **Copy code** button makes sharing easy. Friends can also join during a session - between rounds they take a seat right away, mid-round they spectate and are seated at the next betting round.
- **Each player has their own** bankroll, bet chips (Clear / Ready), suspicion meter, Hot-streak/count/tray accuracy and round net. Everyone plays from their own seat at the bottom-centre of the felt while the other players sit around the table with name tags and cards.
- **Betting**: every seated player starts each round with their last bet pre-placed; adjust with chips, then press **Deal** (host) / **Ready** (guests). The round starts when everyone is ready. During a hand only the player whose turn it is sees the action buttons; everyone else sees "Waiting for ...".
- **End of round**: each player gets their own private **Lock in the count** popup (running count + tray estimate). Answers are graded on the host's shoe; once everyone has answered, each player sees their own feedback (count, tray read, whole-number true count, next bet, insurance, suspicion change, round net and the card-by-card breakdown). Everyone presses **Next round** to continue.
- **Fully customisable like offline play**: the multiplayer console has **Iron: On/Off** (per-player training aid: live running-count / decks-left / whole-number true-count / bet-ramp HUD plus +1 / 0 / −1 tags on every face-up card), **Sound: On/Off** (local), **Setup**, and **Leave**. The **Setup** sheet works in-game for the host (and read-only for guests): **Shoe** (4/5/6 decks), **Cut card** (Early / Standard / Deep), **Bots** (0–4), **Pace** (Slow / Relaxed / Realistic / Brisk / Fast), **New shoe**, and a per-player **You: Play / Auto** toggle (Auto lets basic strategy play your hands, just like offline). The same Shoe / Cut card / Bots / Pace options are in the lobby before starting. Shoe, cut card, bots and New shoe apply while betting between rounds (changing shoe or cut shuffles a fresh shoe and resets the count to 0); pace can be changed anytime.
- **Bots alongside friends**: the host can seat 0–4 bots. Friends always get priority — bots fill whatever seats are left out of 5 total, and joining friends automatically reduce the bot count (any unused bot settings sit out until seats open). Bots are named `Bot 1…4`, place their own bets, play basic strategy (hit / stand / double / split), settle payouts and appear at the table for every player.
- **Robustness**: a ping/pong heartbeat spots closed tabs; a disconnected player's hand is auto-played with basic strategy, their checkpoint is auto-skipped and they are dropped next round. An AFK player gets basic strategy after 30 s and an unanswered checkpoint reveals after 60 s. If the host leaves or disconnects, guests see a "Room closed" notice and can return to solo. Switching tabs or pressing **Leave room** cleanly returns to solo mode, which is completely unchanged.
- **Files added**: `js/vendor/peerjs.min.js` (PeerJS 1.5.4, bundled locally) and `js/multiplayer.js` (lobby UI, networking, host game engine, shared-table renderer and multiplayer checkpoint/feedback popup).

## Files

- `index.html` - page structure: two-row header with wallet chips, Floor summary strip, live Leaderboard + private friends room, UI Dev drawer, blackjack table scene and training tabs, Baccarat play + lab, Crapless Craps play + lab, Roulette, Video Poker, 3-Card Poker, Slots, modals.
- `css/styles.css` - single source of truth for design tokens + shared design system (tokens, header, panels, buttons, HUD tiles, controls, cards, Learn/Sprint/Count/True Count/Freeze Drill styles, responsive rules).
- `css/ui-consistency.css` - last-loaded consistency layer: shared focus/aria/reduced-motion rules, inputs/errors, messages/empty states, component transitions, badges/modals/tables, canonical responsive breakpoints.
- `css/casino-hub.css` - Floor summary strip, Advantage leaderboard, live/dev leaderboard badges, Train menu, compact aside overrides and responsive rules.
- `js/casino.js` - Casino Floor state: shared vault, career stats and EV tracking, Advantage Rating, Floor/Leaderboard rendering, live global leaderboard sync (`jsonstorage.com` public bin, localStorage cache, player id, test friends), name/reload/reset career/all, Train menu, and the private P2P friends room (PeerJS host/guest relay with live snapshots).
- `js/devtools.js` / `css/devtools.css` - footer **UI Dev** drawer: add/remove test friends and samples, reset/vault tools, live-board refresh/push, status readouts and screen jump buttons.
- `js/room-scene.js` / `css/room-scene.css` - shared casino-room stage: clones the Blackjack room backdrop + dealer SVG (stripping the Blackjack-specific `21` art and `CASHIER` sign for other rooms, adding per-theme signage/light/vignette, curved far rails, grounded seated players and subtle idle motion) and reuses `seatFigureSVG` to add seated players behind Baccarat, Roulette and 3-Card Poker tables, and frames Slots/Video Poker as standalone cabinets against the same room backdrop (no dealer or crowd). Each game keeps its own table/felt colour and layout; Crapless Craps is intentionally NOT injected with the room/dealer/seat scene - it stays a standalone bubble-craps machine.
- `js/game-ui.js` - injects the shared game toolbar (Table setup / Play with friends / Iron Man where applicable, Sound, Rules/Paytable) and normalizes reload placement and haptic feedback.
- `js/chips-drag.js` - pointer-drag chips and bet badges for poker and table games (drag from rack to spot, drag badge back to rack).
- `docs/GAME-UI-SPEC.md` - audit, unified game layout specification, per-game mapping, reference notes and prioritized realism roadmap.
- `css/immersive.css` - loaded last: late-night casino materials (floor hub, felt room panel, brass panel edges), unified game headers/meters, realistic table rails and roulette table, Playfair Display heading voice, readable label minimums, phone touch targets, sticky condensed mobile header and state fixes.
- `assets/fonts/` - self-hosted Playfair Display WOFF2 files used by `--font-display`.
- `js/roulette.js` / `css/roulette.css` - Roulette playable table (American/European wheels, SVG wheel + ball, compact layout, exact payouts, EV tracking) plus shared game-kit styles used by the new games.
- `js/videopoker.js` / `css/videopoker.css` - 9/6 Jacks or Better video poker (52-card deck, paytable, exact optimal-hold hint engine, EV tracking).
- `js/threecard.js` / `css/threecard.css` - Three Card Poker (Ante/Play with dealer qualification and ante bonus, Pair Plus, book hint, exact settlement, EV tracking).
- `js/slots.js` / `css/slots.css` - Lucky Reels 5-reel 10-line slot (45-stop weighted strips, exact RTP enumeration, scatter, spin animation, win highlights, EV tracking).
- `js/baccarat.js` / `css/baccarat.css` - playable Punto Banco baccarat table (play/lab sub-tabs, 8-deck shoe, full third-card rules, commission, Dragon 7/Panda 8, bead plate, dealer/cards animation, EV tracking; Clear/Rebet reverse unreleased wagers) - the Baccarat math lab lives in `js/games.js` and `css/casino.css`.
- `js/bubblecraps.js` / `css/bubblecraps.css` - playable Crapless Bubble Craps machine (play/lab sub-tabs, neon marquee, cylindrical dice popper, green touchscreen layout, all crapless bets including Hardways and an in-machine HOP/HARDWAYS toggle that swaps the Hardways panel into Easy/Hard Hop bets, true 2x odds, roll history, sounds, EV tracking) - lab in `js/games.js` / `css/casino.css`.
- `css/table.css` - blackjack table page chrome (setup card, HUD, Iron Man, betting dock, reference grids, checkpoint, feedback, round log, scene, characters, trays, shuffle/sweep/call/backoff animations, responsive).
- `js/app.js` - shared helpers, stats, tabs (including Train menu state, aria-current active tab and Floor/Leaderboard hooks), Value Sprint, Count Drill, True Count, Freeze Drill, Reset all stats.
- `js/table.js` - blackjack Table Play / Basic Strategy (shoe, shuffle, dealing, sweep, tray reading, manual actions, split/double, basic strategy, count log, suspicion, pit call/backoff, sound) and the solo-round record into the Casino career.
- `js/multiplayer.js` - blackjack shared-table room-code P2P multiplayer (lobby, WebRTC wire protocol, host-authoritative engine, client renderer, checkpoint/feedback popup, heartbeat/timeouts); keeps its own per-room stack.
- `js/games.js` / `css/casino.css` - simplified Baccarat and Crapless Craps odds labs (one tool at a time: odds calculator / shoe simulator, bet explorer / roll simulator) and their compact styles.
- `js/vendor/peerjs.min.js` - bundled PeerJS 1.5.4 WebRTC library (signaling + data channels) for both blackjack multiplayer and the Floor friends room.
- `Start CountLab.bat` - Windows launcher.

## Note

CountLab is a virtual-credits casino floor and gambling-math practice tool. Odds and house edges are real, so no bet is a guaranteed win and the Advantage Rating is a long-run skill measure, not a promise of profit. In real casinos the pit watches bet spreads, baccarat counting is not a practical edge, bubble craps and slots use independent RNG rolls with nothing to count, and tampering with machines or exploiting dealer errors is fraud - not advantage play. Private friends rooms use the free PeerJS broker only for the initial WebRTC handshake; the public live leaderboard stores only chosen display names and virtual casino stats in a shared jsonstorage.com document (no accounts, emails or real-money data).
