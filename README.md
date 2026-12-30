# CASINO — Phase 1

**Beat the house. Climb the board.**

A first-person 3D casino floor built as a normal multi-file static site: HTML, stylesheet, ES modules and
Blender-authored GLB props. No build step, no framework and no runtime texture/audio downloads — cards, chips,
felt prints, carpet, neon signs and the complete soundscape are generated procedurally in the browser, while the
casino furniture and columns are modelled in Blender with [`tools/blender_build_assets.py`](tools/blender_build_assets.py)
and exported to `assets/models/`.

**Live:** https://bopdb.github.io/casino

---

## Play

Open the live link, enter a player name, and click **Enter Casino**.

| Action | Control |
| --- | --- |
| Look around | Mouse (click to lock the pointer) |
| Walk / sprint | `WASD` at 3 m/s · hold `Shift` for 5 m/s |
| Sit at the glowing ring in front of a table | `E` |
| Stand up | `E` while seated (hands in progress finish first when needed) |
| Pause / release mouse | `Esc` → click anywhere to resume |
| Toggle sound | `M` or the `SOUND` pill |

Seated views unlock the cursor so chips, bet spots, cards, buttons and the 3D slot levers are clickable directly.
Every seat uses a closer, higher camera and a narrower field of view (blackjack 58°, poker/roulette 62–64°, slots 56°)
so dealt cards, the roulette layout and the reel windows stay comfortably readable without becoming oversized.

### Tables

| Table | What is playable |
| --- | --- |
| **Blackjack ×2** | Real-scale half-moon tables (1.30 m felt radius) with padded leather rails, brass nailheads, panelled cabinets, brass foot rails, clean arc-printed green felt, dealer chip tray/discard tray/shoe, and five Blender leather chairs. A dealer stands behind the flat edge. Single-deck 52-card shoe, 3:2 naturals, hit / stand / double, dealer hits to 17 and stands on all 17s. Click chips ($1/$5/$25/$100/$500) to bet (max $500), `Enter` deal, `H` hit, `S` stand, `D` double. |
| **Roulette** | Boat-shaped table (≈3.7 × 2.2 m) with a semicircular padded player end, a 1.1 m 37-pocket European wheel, crisp 1.36 × 1.34 m layout print, brass foot rail, an off-centre result display and five chairs. Pick a chip, bet **RED / BLACK / ODD / EVEN** or any number 0–36; `Space` spins five rotor turns over 4 s while the ivory ball decelerates into the winning pocket. Straight-up 35:1, even-money 1:1. |
| **Texas Hold'em** | Blue oval felt (2.24 × 1.36 m) with gold betting line, padded leather rail, brass nailheads, four Blender leather chairs and three seated AI rivals (Vera, Miles, Odette). 5 community slots, blinds, fixed-limit betting (pre-flop, flop, turn, river, showdown) and automatic next hands. `C` call/check, `R` raise, `F` fold. At showdown every shown AI hand is revealed in 3D **and** in the HUD as suit-coloured card chips with the evaluated hand name (e.g. `Vera J♥ J♣ · Pair`). |
| **Slots ×3** | *Golden 7s*, *Lucky Bells* and *Cherry Dash* set into the **Jackpot Alley** canopy with marquee, pendant lamps and brass-framed reels. Choose a 1 or 3 credit bet, then click the red 3D lever (or pull from the HUD). Reels spin and stop staggered left to right; wins flash, burst particles and pay according to the paytable (7·7·7 = 300×). |

### The floor

The 60 × 40 m hall is zoned like a real casino rather than a square room with loose tables:

- **Grand entrance (west):** `CASINO` lightbox over panelled double doors, a crimson-and-gold runner, fluted entrance
  columns and four brass **velvet-rope stanchions** framing the promenade.
- **Cashier cage (north-west):** walnut counter, brass grille, backlit chip shelves and a marquee **CASHIER** sign.
- **Central roulette rotunda:** circular inlaid floor medallion, engraved compass-star carpet disc, seven fluted
  verde-marble columns with brass bases and capitals, a painted dome with gilded ribs and glowing cove ring, and a
  grand two-tier crystal chandelier.
- **Blackjack Pit (west-centre):** a columned timber portico with hanging **BLACKJACK PIT** plaques, two half-moon
  tables on deep-green bordered rugs, dedicated chandeliers and a dealer at each table.
- **Poker Room alcove (north-east):** an amber glass screen with gold diamond lattice and walnut frame, flanking
  marble columns, **POKER ROOM** plaque, burgundy rug and chandelier.
- **Jackpot Alley (south):** three slot cabinets under a deep timber canopy with cove lighting, front columns,
  three pendant lamps and a bulb-lit **JACKPOT ALLEY** marquee; the **LUCKY REELS** sign sits above.
- **The Gilded Bar & lounge (east):** 22 m backlit bottle wall, brass footrail, seven Blender bar stools, five brass
  globe pendants, a long navy-and-gold lounge runner, three cocktail tables with candles and six more Blender stools.
- **Population:** 12 wandering patrons in tailored eveningwear, 3 dealers, 3 poker rivals and 8 seated bar/lounge
  guests (26 actors total) built from one instanced `PeopleSystem`.

The architecture also carries wall-to-wall woven carpet, cream coffered ceiling with walnut beams and gold inlay,
damask-crimson wall panels with wall sconces, arched north windows, potted palms and nine Blender chandeliers.

### HUD

- **Top-left** — balance in gold monospace (`$1,000`) and session profit (green/red/neutral).
- **Top-center** — `COUNT: 0` pill, the Phase 1 placeholder for the future Hi-Lo counter.
- **Top-right** — current table, sound toggle, player name.
- **Bottom-center** — context-sensitive action bar:
  - Walking: `E: sit | Shift: sprint` (shows the table name when near a seat)
  - Blackjack: `H: hit | S: stand | D: double | E: stand up`
  - Roulette: `Space: spin | E: stand up`
  - Poker: `C: call | R: raise | F: fold | E: stand up`
  - Slots: `Click lever | E: stand up`
- **Seated panel** — game controls, status and result readouts in the DOM; the tables, cards, chips, wheel, reels,
  lever, dice-free props and people are all Three.js meshes. Poker reveals shown AI hole cards and hand names in
  both the 3D scene and the panel at showdown.

Virtual credits only. The house adds a tracked marker if the balance runs dry so a session can always continue;
markers never count as profit.

---

## Under the hood

- **Stack:** Three.js r169 and GSAP 3.12.5 loaded from CDN via an import map; Web Audio API only. No bundler,
  no backend.
- **Files:** `index.html` (markup + import map), `css/casino.css`, and ES modules under `js/`:
  - `js/core.js` — DOM refs/state, synth audio engine, renderer/scene/camera, procedural textures & card atlas,
    materials, static merger, chip pool, instanced cards and particles.
  - `js/assets.js` — `GLTFLoader` for the five Blender models, material remapping and cloning helper.
  - `js/people.js` — articulated instanced people, walk cycles, seated/dealer poses and NPC patrol paths.
  - `js/world.js` — zoned architecture, cashier, rotunda, bar, lounge, Jackpot Alley canopy, pit colonnade,
    poker screen, chandeliers, signs, lights and dust.
  - `js/tables.js` — table construction, card placement, blackjack, roulette, poker (evaluator + AI + showdown HUD)
    and slot machine logic.
  - `js/ui.js` — wallet HUD, toasts, action bar, panel click delegation, slot raycasting.
  - `js/main.js` — world boot, table instantiation, movement/collision, seating transitions, lobby and render loop,
    plus the commented Phase 1 extension-point hand-off at the bottom.
- **Blender models** (`tools/blender_build_assets.py`, run headless with Blender 5.x):
  `assets/models/chair.glb` (channel-tufted leather barrel chair, walnut shell, brass nailheads and ferrules),
  `chandelier.glb` (two-tier brass, 20 candles, faceted crystals), `column.glb` (fluted verde-marble shaft,
  brass base/capital, volute corner blocks), `bar_stool.glb` (leather cushion, walnut ring, brass column/footrest)
  and `stanchion.glb` (brass velvet-rope post). 261 prop meshes are instanced by cloning across the hall.
- **Scene:** 60 × 40 m floor with a 56.4 × 36.4 m woven carpet and inset dark-wood border, 8.4 m walls with
  wainscoting and damask panels, cream coffered ceiling, nine Blender chandeliers, fog `0x160d12` at 17–60.
- **Lighting:** 1 warm ambient fill, 10 zone point lights (blackjack tables, roulette rotunda, poker alcove,
  slots canopy, bar, lounge, entrance, cashier), 1 cool directional light from the north windows and 2
  shadow-casting spotlights (roulette wheel + slot bank). No other real-time lights.
- **Image-based lighting:** procedural `RoomEnvironment` PMREM supplies PBR reflections; brass, gold, leather,
  marble and lacquered wood catch highlights while felt and carpet stay soft.
- **Cards & chips:** 52-card atlas at 256 × 352 px per card (13 × 5 sheet), 0.20 × 0.278 m card bodies with
  0.188 × 0.262 m faces lifted 2.2 mm above the body to avoid z-fighting; chips are 10.4 cm across and instanced
  in a single pool. Chips and cards are instanced; all people share 23 InstancedMeshes.
- **People:** 26 actors (12 walkers, 3 dealers, 3 poker rivals, 8 seated bar/lounge guests). Wandering patrons
  use a two-segment walk cycle, counter-swinging arms, torso twist and idle head glances; seated actors bend
  thighs and knees onto chairs/stools.
- **Collision:** axis-separated capsule-vs-AABB movement against walls, tables, columns, bar, cashier, canopy,
  poker screen, palms and stanchions; wandering people carry live AABBs and never trap the player. All seven seat
  markers are reachable on foot and all 12 NPC patrol loops clear every collider.
- **Audio (all synthesized with Web Audio):**
  - Room tone: brown-noise rumble + filtered air wash + low hum at **−24 dB** (raised from the old −35 dB bed).
  - Crowd: stereo-panned formant-filtered chatter bursts every 0.65–2.15 s, 2–4 voices plus occasional laughter.
  - Lounge music: a slow four-chord pad progression (Dmaj9 → Bm9 → Gmaj7 → A6/9) with a soft feedback delay,
    randomized vibraphone notes and faint distant jackpot chimes.
  - Ducking while seated: room tone ×0.44, chatter ×0.24, music ×0.52; master compressor and `M` mute.
  - SFX: chip clicks, card deal swishes/soft flips, roulette ratchet ticks, slot reel ticks, lever thud,
    C–E–G win jingle and soft losing tone.
- **GSAP choreography:** 0.4 s arc deals, card flip/reveal, chip bounce drops and sweep-away, 4 s roulette spin
  with ball drop, staggered slot stops, elastic lever return, 0.68 s seat-in camera/FOV blend, 0.58 s stand-up
  blend, toasts and camera-shake impulses.
- **Performance (1440 × 900, RTX-class GPU):** ~617 draw calls / ~1.04 M triangles walking; ~420 calls seated
  at blackjack; ~315 calls seated at roulette; measured 144 fps walking and seated. Shadow maps are limited to
  two 1024² spotlights; pixel ratio is capped at 2.

---

## Repo layout (main)

```text
index.html                     Markup, import map, HUD / lobby DOM
css/casino.css                 All HUD, lobby and panel styling (including 720p compact rules)
js/core.js                     State, audio, renderer, textures, card atlas, chips, particles
js/assets.js                   GLTFLoader + Blender GLB prop cache / cloning
js/people.js                   Instanced PeopleSystem + NPC specs
js/world.js                    Zoned architecture and decor
js/tables.js                   Blackjack, Roulette, Poker, Slots + table furniture
js/ui.js                       HUD, toasts, action bar, panel delegation, slot picking
js/main.js                     Boot, movement, seating, lobby, render loop, extension notes
assets/models/*.glb            Blender-authored chair, chandelier, column, bar_stool, stanchion
tools/blender_build_assets.py  Reproducible Blender generator for the GLBs
README.md
.nojekyll                      Keep GitHub Pages from running Jekyll
.github/workflows/pages.yml    Auto-deploy to GitHub Pages on every push to main
AGENTS.md                      Project working agreements
```

The previous CountLab app is preserved on the branch
[`legacy/countlab-pre-phase1`](https://github.com/BopDB/casino/tree/legacy/countlab-pre-phase1).

Deployment is automatic: any push to `main` triggers **Actions → Deploy Casino to GitHub Pages**, which publishes
this folder as-is. No build, secrets or environment variables are needed. The only runtime network requests are
the Three.js and GSAP CDN modules.

To regenerate the Blender models:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --python tools/blender_build_assets.py
```

---

## Phase 1 extension points

`js/main.js` ends with a commented hand-off block for the next phases:

- **Multiplayer (PeerJS):** wrap `sitAtSeat()` / `leaveSeatNow()`, broadcast table actions from the panel delegate,
  and feed remote descriptors into `PeopleSystem.addActor()` for interpolated remote avatars. Shared outcomes
  should use a host-authoritative RNG.
- **Security:** wrap `changeBalance()`, table bet/action methods and settle events to emit a timestamped event log
  for camera banks, suspicion/heat and pit-boss backoff behaviours.
- **Advanced cheat mechanics:** `#countValue` (`COUNT: 0`) is refreshed in `updateHUD()`; Hi-Lo counting can be
  driven from `CardStage` reveals. Each `BlackjackTable` already pulls its shoe from `this.deckFactory`, which can
  be swapped for a tracked or scripted shoe. Chip sizes/limits are centralized in `CHIP_COLORS`, `addChip()` and
  `addBet()`.
- **Leaderboard (Supabase):** swap the lobby placeholder handler for an async leaderboard fetch/submit and keep
  `casino_player_name` in `localStorage` as the anonymous display key.

No multiplayer, security, cheat or leaderboard backend is implemented in Phase 1.

---

## Visual direction & references

Lighting, layout and people were tuned against real casino interiors (research only — none of these images are
shipped; the Blender models are original and all textures are procedural):

- [Las Vegas Cosmopolitan Floor](https://commons.wikimedia.org/wiki/File:Las_Vegas_Cosmopolitan_Floor.jpg) — Zachary Smith, CC BY-SA 2.0. Warm glow, chandelier rhythm and busy floor.
- [Del Lago Casino Blackjack Table](https://commons.wikimedia.org/wiki/File:DelLagoCasinoBlackjackTable.jpg) — red leather high-back chairs with nailheads, felt print and rail.
- [Del Lago Single Big Blind Poker Tournament](https://commons.wikimedia.org/wiki/File:DelLagoCasinoSingleBigBlindPokerTournament.jpg) — bright warm room, oval tables ringed by red leather chairs.
- [Del Lago Casino Centrifico Bar](https://commons.wikimedia.org/wiki/File:DelLagoCasinoCentrificoBar.jpg) — backlit bar presentation.
- [Auckland SkyCity Tables Inside](https://commons.wikimedia.org/wiki/File:Auckland_SkyCity_Tables_Inside.jpg) — half-moon tables, closely packed chairs, red pattern carpet and gold ceiling lights.
- [Norwegian Bliss casino](https://commons.wikimedia.org/wiki/File:Norwegian_Bliss_casino_0713.jpg) — cream ceiling, recessed lamps and patterned carpet.
- [Roulette-Tisch](https://commons.wikimedia.org/wiki/File:Roulette-Tisch.jpg) — warm wood-panelled roulette salon, green felt with gold layout and arched windows.
- [Interior of Casino de Monte Carlo](https://commons.wikimedia.org/wiki/Category:Interior_of_Casino_de_Monte_Carlo) — ornate coffered ceilings, gilded wall panels and chandelier salons.

The game remains a stylised-realistic world: original Blender GLB models, procedural Canvas textures and
synthesised Web Audio.

---

*Virtual credits only. No real-money gambling. Phase 1.*
