# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two equally important audiences:
- **Friends playing a social casino floor** — a group using virtual credits across the table games and machines, comparing results on the live leaderboard and in private room codes.
- **Solo advantage-play learners** — one person using the blackjack counting trainer, basic-strategy grading, odds labs and true casino rules to understand counting, strategy and house edge.
- **Average casino goers** — attracted by a clean, realistic, immersive casino environment that feels like a real floor rather than an arcade toy.

## Product Purpose

CountLab is a social casino floor and counting/advantage-play lab with real rules, real payout tables and true casino odds across Blackjack, Baccarat, Crapless Craps, Roulette, Video Poker, 3-Card Poker and Slots, tied together by one shared virtual vault, an Advantage Rating leaderboard and private P2P friends rooms. The original Hi-Lo blackjack counting trainer, basic-strategy grader, drills and odds/simulator labs remain part of the product. Success is friends having fun playing together with virtual credits while anyone can see and learn the real edge behind every bet — in an environment that feels authentically like a casino.

## Positioning

The combination of (1) playable, mathematically honest casino games using real rules, payouts and independently random draws, (2) a social layer with a shared vault, net-profit leaderboard and private friends rooms, and (3) a clean, realistic casino immersion with real-casino logic (dealers and players at table games, solitary machines left solitary) — which a generic casino arcade or a pure blackjack trainer could not truthfully copy.

## Operating Context

- Static site opened directly from `index.html` or via GitHub Pages; friends receive updates when `main` is pushed.
- Players keep vault, career stats, rating and name in browser `localStorage`; the live board syncs snapshots to a public JSON bin and P2P rooms use the bundled PeerJS library.
- Each game has a playable table/machine view plus, where relevant, an odds/simulator lab and collapsible rules/paytable notes.
- A footer UI Dev drawer supports testing friends, vault adjustments, leaderboard refresh and resets.
- Used on desktop and mobile browsers; header navigation is the single way to switch between Floor, games, Leaderboard and Train.

## Capabilities and Constraints

- Confirmed capabilities: all seven games playable with real rules and payouts; shared vault (starts at $1,000, reload +$500 when short); Advantage Rating (expected value / total wagered, $100 minimum wagered to rank); live leaderboard ranked primarily by net profit with rating as tiebreaker; private P2P friends rooms (up to 8); blackjack Table Play, Basic Strategy, Learn, Value Sprint, Count Drill and True Count; baccarat and crapless craps odds/simulator labs; UI Dev drawer; reset career / reset all stats.
- **All play is virtual credits only — no real-money wagering, payments or accounts.**
- **Real casino logic over decoration:** table games (Blackjack, Baccarat, Roulette, 3-Card Poker) have a dealer and players; solitary machines (Crapless bubble craps, Slots, Video Poker) are single standalone machines with no dealer, no room crowd and no fake neighbours. No invented props or unrequested feature bloat.
- **Clean, realistic, immersive casino environment** to attract an average casino goer — authenticity and immersion are required, but only where they match how the game actually exists in a casino.
- Technical constraints: plain static HTML/CSS/JS with no install and no build step; bundled PeerJS for rooms; GitHub Pages auto-deploy from `main`; fair draws via `crypto.getRandomValues` with `Math.random` fallback; page width capped at 1320px; canonical breakpoints 1100/900/760/600/480px; WCAG AA text contrast and visible focus rings.
- Terminology kept in the product: CountLab, Floor, Vault, Edge/Advantage Rating, Train, Crapless Craps ("Play the machine"), Lucky Reels, virtual credits only.

## Brand Commitments

- Name: **CountLab** (tagline "Casino floor · Beat the house").
- Voice: direct, honest about house edge and variance; sentence case for controls and messages, Title Case for game names.
- Binding constraint from the user: realistic casino immersion with real-casino logic; do not add fake dealers/crowds to solitary machines and do not add unrequested gimmicks that drift from real gameplay and math.

## Evidence on Hand

- `README.md` — full product, game-rule, odds and file-map documentation.
- `index.html`, `css/styles.css`, `css/ui-consistency.css`, `js/room-scene.js` / `css/room-scene.css` — existing static implementation.
- Game modules: `js/table.js`, `js/baccarat.js`, `js/bubblecraps.js`, `js/roulette.js`, `js/videopoker.js`, `js/threecard.js`, `js/slots.js`, `js/casino.js`, `js/multiplayer.js`, `js/devtools.js`.
- No real-money accounts, payments or external backend beyond the public leaderboard JSON bin and PeerJS broker.

## Product Principles

1. **Real math, playable.** Every game uses true rules, real payouts, independently random draws and transparent edge/EV tracking; never fudge odds or hide the house edge.
2. **Real casino logic.** Visuals and behaviour match how each game actually exists in a casino: dealers and players at tables, solitary machines as standalone cabinets with no dealer or crowd.
3. **Social by default, solo when wanted.** Friends can play separately, compare on the live board or share a private room code; a solo learner gets the same floor plus the full counting school and labs.
4. **Immersion without clutter.** A clean, realistic casino atmosphere attracts casual casino goers, but immersion stops where it would invent fake people, props or unrequested complexity.
5. **Zero friction to play.** Virtual credits only, static site, no install/build, persists locally, updates for friends automatically on push.

## Accessibility & Inclusion

- WCAG AA contrast for key text/background token pairs; visible `:focus-visible` rings; skip-to-content link; `aria-current` on active nav; accessible names for icon-only controls; native confirmations for destructive resets; reduced-motion support disables animations; responsive layouts across phones, tablets and desktop.
