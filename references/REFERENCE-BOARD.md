# CountLab — Reference Board & Per-Game Art Direction

Research-only. Nothing in this folder is deployed or embedded in the site. Downloaded reference photos live in `raw/` (git-ignored) with `raw/manifest.json` recording title, category, license and source.

## Corpus

- **7 target frames supplied by the user** (the north star): live craps table across the pit with a dealer in purple and players at the rail; high-limit blue baccarat table with three players in warm wall-paneled room; ornate roulette salon with a chandelier and blue layout from a standing/seated edge; bubble-craps station with a dealer in red vest and players around blue felt; curved emerald blackjack table from a player's seat with mahogany rail, chip tray, shoe and cards; close-up of a hand pressing a slot button with purple/blue reflections; seated over-the-shoulder view at twin purple slot cabinets on a dark neon floor.
- **24 downloaded reference images** in `raw/` collected from Wikimedia Commons / Openverse for blackjack, baccarat, roulette, craps, slots, video poker, card-table scenes and luxury casino interiors. These are used only to study materials, lighting and composition; they are not shipped.

## What the target frames have in common

1. **Camera** — seated eye height (~1.1–1.3 m), narrow-to-normal lens (50–85 mm feel), shallow depth of field. The viewer's own rail, chips, hand or chair edge frames the bottom.
2. **Layering** — always foreground (rail / chips / hand / buttons) → midground (felt, betting layout, cards, wheel, reels) → dealer / other seated patrons → background room (chandeliers, wall panels, drapes, carpet, neon bokeh).
3. **People** — real-looking adults in soft focus, lit by warm practicals and rim light. Faces are never flat neon cartoon avatars; figures read as photographic silhouettes / out-of-focus people at a real distance.
4. **Materials** — felt weave with a faint specular pool under the lamp, polished mahogany rails with thick rounded edges, brass hardware, clay chips with edge spots, printed card faces, glass, CRT/LCD reflections, leather/vinyl seating.
5. **Light** — warm tungsten pools (2700–3200 K) from overhead fixtures, deep obsidian shadows, localized glow on the felt, natural vignette, low-key contrast. Slot zones switch to saturated magenta/violet/cyan cabinet light with dark-floor bokeh.
6. **Embodiment** — every game reads as "I am sitting here with money on the table": chips in reach, hand near the buttons, other players beside me, dealer across from me.

## Per-game art direction brief

| Game | Camera / POV | Foreground | Midground | Background | Materials & lighting |
|---|---|---|---|---|---|
| **Blackjack** | Seated at the player's seat, slightly above felt; 50 mm; curved felt fills lower half. | Mahogany rail, stacks of red/green/black chips, felt print arcs at bottom edge. | Emerald felt, shoe right of dealer, discard tray left, chip tray centre, your bet circle; dealer opposite behind tray; neighbours left/right. | Dark walnut paneling, wall sconces, heavy emerald drapes, brass chandelier glow. | Deep emerald felt, mahogany, brass; warm overhead key + shadowed edges. |
| **Baccarat** | Seated at the blue felt; dealer directly opposite; felt runs wide across the frame. | Chip stacks on the rail, shoe and discard boxes left, tray right. | Royal-blue felt with pale-gold printed arcs, Player/Banker zones and cards; dealer bust behind tray; high-limit players at sides. | Cream/walnut private salon, sconces, velvet drapes, chandelier bokeh. | Royal-blue felt, champagne gold print, dark vest/white shirt; warm low-key tungsten. |
| **Roulette** | Seated at the wheel end; wheel in near-left foreground, layout receding across the felt. | Brass-rimmed wheel lower-left, chip stacks left/right on the felt. | Full 12-column layout in perspective, result/history plaque to the right, dealer across. | Chandelier, draped windows, cream paneling, dark room corners. | Emerald felt, mahogany rim, brass wheel, warm gold pools and deep shadow. |
| **Crapless Craps** | Seated at the rail looking down at the felt; dealer and bubble machine across. | Rail edge, clay chips bottom corners, dice dome left/centre. | Rich green craps layout with numbered boxes, Pass/Field/Come/Odds bars; dealer in burgundy vest behind tray; other players at the rail. | Wood-panelled pit, crimson carpet, chandelier glow. | Emerald felt, cream/gold lines, burgundy vest; warm practicals and haze. |
| **Video Poker** | Seated in front of the cabinet, screen at eye level; hand resting at the button deck. | Player's hand at lower right near buttons, leather stool edge, coin tray below. | Glossy CRT/LCD screen with paytable and five cards, brushed-metal buttons, coin tray. | Dim upscale lounge, warm amber bokeh, neighbouring machines blurred. | Deep navy CRT glow, chrome/brass trim, warm lounge contrast. |
| **3-Card Poker** | Seated at the green felt; dealer opposite; cards in front. | Mahogany rail, chip stacks on the right rail, felt border. | Emerald felt with Dealer row, message strip, player row, Ante / Pair Plus / Play zones; dealer behind tray; players at sides. | Intimate wood-panelled room, green drapes, brass sconces, chandelier. | Emerald felt, cream/gold print, dark suits; intimate tungsten pools. |
| **Slots** | Seated at the cabinet, slightly below screen centre; hand on the button deck lower right. | Dark leather stool edge, hand with ring on illuminated spin button, cabinet frame. | Glossy purple/black cabinet, bright reels and marquee lights, chip/credit strip, physical button deck and coin tray. | Dark casino slot floor, magenta/violet/cyan bokeh, neighbouring machines. | Obsidian cabinet, chrome/brass trim, saturated neon glow, soft floor reflections. |
| **Floor** | Standing/seated arrival at the mouth of the aisle, looking down the casino floor. | Walkway carpet and threshold, dark foreground vignette. | Green tables left, violet slot banks right, tables and banks receding to a glowing archway; distant patrons/croupiers. | Crystal chandeliers, patterned ceiling, haze and gold bokeh. | Crimson/gold carpet, emerald felt, purple neon, warm chandelier pools. |
| **Leaderboard** | Seated in the private high-limit back room, looking across a baize card table. | Leather club chairs, table edge, low amber lamp glow. | Brass-and-velvet board framing the rankings; floor-record panel as a side ledger. | Walnut paneling, emerald drapes, chandelier, bar glints. | Walnut, brass, black glass, warm low-key light. |
| **Train pages** | Same back-room seat, focused on the baize practice table. | Table edge and cards; dark vignette. | Study panels, drills and cheat sheets floating over the felt. | Same salon backdrop, softly lit. | Consistent tokens, glass panels, brass accents. |

## Anti-references (old site — must not return)

Flat 2D cartoon avatars; blank slot reels / video-poker screen; huge dashboard cards burying the game; clashing per-page palettes (purple neon Craps marquee, flat saturated blue felt); side-on / floating schematic tables; clipped craps layout; Floor and Leaderboard repeating the same "Players on the floor" list; Train dropdown floating away from its button; generic dark SaaS panels with gold pasted on.

## Implementation note

Paid image generation was unavailable during this pass (image-generation balance empty), so the venue is built from original procedural SVG/CSS art (`js/venue.js` + `css/production.css`): layered room architecture, chandeliers, velvet drapes, sconces, blurred patrons/dealer, felt tables, mahogany rails, chip stacks and a player hand near the machine buttons. The reference board remains the target for a future pass that can use photographic asset generation or 3D renders.
