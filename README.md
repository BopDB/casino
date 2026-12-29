# CASINO — Phase 1

**Beat the house. Climb the board.**

A first-person 3D casino floor that runs entirely from a single [`index.html`](index.html) file.
No build step, no framework, no bundled assets, no images or audio files — every texture, card, chip, sound and
light is generated procedurally at runtime with Three.js and the Web Audio API.

**Live:** https://bopdb.github.io/casino

---

## Play

Open the live link, enter a player name, and click **Enter Casino**.

| Action | Control |
| --- | --- |
| Look around | Mouse (click to lock the pointer) |
| Walk / sprint | `WASD` at 3 u/s · hold `Shift` for 5 u/s |
| Sit at the glowing ring in front of a table | `E` |
| Stand up | `E` while seated (hands in progress finish first when needed) |
| Pause / release mouse | `Esc` → click anywhere to resume |
| Toggle sound | `M` or the `SOUND` pill |

Seated views unlock the cursor so chips, bet spots, cards, buttons and the 3D slot levers are clickable directly.

### Tables

| Table | What is playable |
| --- | --- |
| **Blackjack ×2** | Single-deck 52-card shoe, 3:2 naturals, hit / stand / double, dealer hits to 17 and stands on all 17s. Click chip buttons ($1/$5/$25/$100/$500) to build a bet (max $500), `Enter` to deal, `H` hit, `S` stand, `D` double. Cards deal in with GSAP flips; winning hands pay immediately. |
| **Roulette** | European single-zero wheel with **37 real 3D pockets**, wooden bowl, rotor, frets, turret and an orbiting ivory ball. Pick a chip, bet **RED / BLACK / ODD / EVEN** or any specific number 0–36; `Space` spins the wheel 5 full turns over 4 seconds while the ball decelerates into the winning pocket. Straight-up pays 35:1, even-money pays 1:1. A small in-world display shows the result. |
| **Texas Hold'em** | Oval table, 5 community card slots, blinds, fixed-limit betting rounds (pre-flop, flop, turn, river, showdown) and 3 AI rivals (Vera, Miles, Odette) with hand-strength + random betting. `C` call/check, `R` raise, `F` fold. Full 7-card hand evaluator with split pots, side-by-side chip conservation, pot display and automatic next hands. |
| **Slots ×3** | Three cabinets — *Golden 7s*, *Lucky Bells*, *Cherry Dash* — with canvas-drawn reel strips and symbols. Choose a 1 or 3 credit bet, then click the red 3D lever (or pull it from the HUD). Reels spin and stop staggered left to right; winning spins flash, burst soft particles and pay according to the displayed paytable (7·7·7 = 300×). |

Other seats: **Bar** at the back is decorative, with backlit bottle shelves, brass rail, seven stools and pendants.
The floor also holds 12 wandering patrons in tailored eveningwear, 3 dealers, 3 poker rivals, 8 chandeliers, framed
velvet wall panels, wainscoting, a lit coffered ceiling, arched night windows and a carpet runner from the doors to the bar.

### HUD

- **Top-left** — balance in gold monospace (`$1,000`) and session profit (green/red/neutral).
- **Top-center** — subtle `COUNT: 0` pill. This is the Phase 1 placeholder for the future Hi-Lo counter.
- **Top-right** — current table, sound toggle, player name.
- **Bottom-center** — context-sensitive action bar:
  - Walking: `E: sit | Shift: sprint`
  - Blackjack: `H: hit | S: stand | D: double | E: stand up`
  - Roulette: `Space: spin | E: stand up`
  - Poker: `C: call | R: raise | F: fold | E: stand up`
  - Slots: `Click lever | E: stand up`
- **Center** — crosshair while walking; hidden when seated.
- **Seated panel** — game-specific controls, status and result readouts built in the DOM HUD; all game objects
  (tables, cards, chips, wheel, reels, lever, dice-free props, people) are Three.js meshes.

Virtual credits only. The house adds a tracked marker if the balance runs dry so a session can always continue;
markers never count as profit.

---

## Under the hood

- **Three.js r169** via CDN import map; **GSAP 3.12.5** via CDN; **Web Audio API** only.
- **Single file:** `index.html` holds markup, CSS and one `<script type="module">`. Everything is procedural.
- **Scene:** 60 × 40 floor (`0x2a1a0e` dark wood with procedural planks), 8.4-high walls with wainscoting/panels,
  coffered ceiling with 8 two-tier chandeliers, fog `0x0a0a12` at 15–50, entrance at one end, bar at the other.
- **Lighting budget:** 1 ambient (`0x1a1a2e`, 0.3), 4 warm point lights (`0xffaa44`, 1.2, distance 12) above the
  table areas, 1 cool directional light (`0x4466aa`, 0.4) from the north windows, and 2 shadow-casting spotlights
  (roulette wheel + slot row). No other real-time lights are added.
- **Image-based lighting:** a procedural `RoomEnvironment` PMREM supplies PBR reflections; per-material
  `envMapIntensity` keeps matte walls/felt dark while brass, gold, lacquered wood, leather and chips catch highlights.
- **People:** 12 wandering patrons + 3 dealers + 3 poker rivals share one `PeopleSystem` built from **22 InstancedMeshes**
  (tailored jacket, shirt V, collar, tie/bow tie, trousers, articulated arms/hands, legs/shoes, head with jaw/nose/ears,
  eyes/brows, hair, long hair, hat). Wandering patrons use a two-segment walk cycle, arm counter-swing, torso twist and
  idle head glances; dealers and seated rivals use table-ready poses.
- **Instancing + merging:** every chip in the room is an instance in one `InstancedMesh`; cards are two `InstancedMesh`
  pools (thin white bodies + a shared 13×5 atlas of 52 faces + back sampled by a custom shader, with per-instance flip
  and deal tweens); static architecture, bar, chandeliers, palms, chairs and signs are merged by material with
  `mergeGeometries`.
- **AABB collision:** axis-separated capsule-vs-AABB movement against walls, all tables, bar, slot row and potted palms;
  wandering people carry live AABBs and never trap the player.
- **Procedural textures:** wood planks/grain, felt noise, bespoke medallion rugs, carpet runner, night-window arch,
  blackjack and roulette felt prints, chip faces/edges, the 52-card atlas, slot marquee/reel canvases, bar glow wall and
  soft additive sprite/pool/particle maps.
- **Audio (all synthesized):**
  - Ambient: brown noise through a 240 Hz low-pass at **−35 dB**, plus randomized muffled filtered-noise “chatter” bursts
    with syllable-rate AM and stereo panning. Both ambient layers **duck when seated** (`~-10 dB` bed, chatter to 16%).
  - SFX: chip clicks, card deal swishes/soft flips, wheel ratchet ticks, slot reel ticks, slot lever thud, win jingle
    (`C5–E5–G5`, 523.25 / 659.25 / 783.99 Hz), and a soft losing tone. Master compressor/limiter, `M` mute.
- **GSAP choreography:** 0.4 s arc deals, card flip/reveal, chip-stack bounce drops and sweep-away, 4 s roulette wheel
  + ball with ease-out and ratchet ticks, staggered slot reel stops, lever elastic return, seat/stand camera blends,
  toast/prompt micro-interactions and camera-shake impulses.
- **Performance:** ~423 draw calls walking, ~119 seated on the slot row; ~500k triangles; a 144 Hz RTX-class GPU runs
  144 fps walking and seated at 1440 × 900. Shadows are limited to the two spotlights (1024² maps), pixel ratio is capped
  at 2, and people/chips/cards are instanced.

---

## Repo layout (main)

```text
index.html                    The entire game (HTML + CSS + ES module)
README.md
.nojekyll                     Keep GitHub Pages from running Jekyll
.github/workflows/pages.yml   Auto-deploy to GitHub Pages on every push to main
AGENTS.md                     Project working agreements
```

The previous CountLab app is preserved on the branch
[`legacy/countlab-pre-phase1`](https://github.com/BopDB/casino/tree/legacy/countlab-pre-phase1).

Deployment is automatic: any push to `main` triggers **Actions → Deploy Casino to GitHub Pages**, which publishes this
folder as-is. No build, secrets or environment variables are needed. The only runtime network requests are the Three.js
and GSAP CDN modules.

---

## Phase 1 extension points

`index.html` ends with a commented hand-off block for the next phases. In short:

- **Multiplayer (PeerJS):** wrap `sitAtSeat()` / `leaveSeatNow()`, broadcast table actions from the panel delegate,
  and feed remote descriptors into `PeopleSystem.addActor()` for interpolated remote avatars. Shared outcomes should use
  a host-authoritative RNG.
- **Security:** wrap `changeBalance()`, table bet/action methods and settle events to emit a timestamped event log for
  camera banks, suspicion/heat and pit-boss backoff behaviours.
- **Advanced cheat mechanics:** `#countValue` (`COUNT: 0`) is refreshed in `updateHUD()`; Hi-Lo counting can be driven
  from `CardStage` reveals. Each `BlackjackTable` already pulls its shoe from `this.deckFactory`, which can be swapped for
  a tracked or scripted shoe. Chip sizes/limits are centralized in `CHIP_COLORS`, `addChip()` and `addBet()`.
- **Leaderboard (Supabase):** swap the lobby placeholder handler for an async leaderboard fetch/submit and keep
  `casino_player_name` in `localStorage` as the anonymous display key.

No multiplayer, security, cheat or leaderboard backend is implemented in Phase 1.

---

## Visual direction & references

Lighting, layout and people were tuned against real casino interiors (research only — none of these images are shipped):

- [Las Vegas Cosmopolitan Floor](https://commons.wikimedia.org/wiki/File:Las_Vegas_Cosmopolitan_Floor.jpg) — Zachary Smith, CC BY-SA 2.0. Floor glow, chandelier rhythm and busy aisle.
- [Del Lago Casino Blackjack Table](https://commons.wikimedia.org/wiki/File:DelLagoCasinoBlackjackTable.jpg) — red leather high-back chairs with nailheads, felt print and rail.
- [Del Lago Casino Centrifico Bar](https://commons.wikimedia.org/wiki/File:DelLagoCasinoCentrificoBar.jpg) — backlit bar presentation.
- [Roulette-Tisch](https://commons.wikimedia.org/wiki/File:Roulette-Tisch.jpg) — warm wood-panelled roulette salon, green felt with gold layout and arched windows.

The game remains a self-contained, stylised-realistic procedural world: no external models, textures or sounds.

---

*Virtual credits only. No real-money gambling. Phase 1.*
