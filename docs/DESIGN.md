---
name: CountLab
description: Casino floor · Beat the house
colors:
  antique-gold: "#d9b262"
  candle-gold: "#f2d593"
  deep-brass: "#b78c3d"
  ink-on-gold: "#1b1407"
  midnight-bg: "#0a0b0e"
  charcoal-panel: "#13151b"
  inset-black: "#0d0f14"
  ivory-strong: "#f8f3e6"
  ivory-body: "#f2eee4"
  warm-muted: "#a4a198"
  felt-emerald: "#4cc48c"
  crimson-sign: "#e66d6d"
  amber-warn: "#e9a44d"
  ice-blue-info: "#7ec3ff"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, Times New Roman, serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Playfair Display, Georgia, Times New Roman, serif"
    fontSize: "28px"
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: "0.005em"
  title:
    fontFamily: "Playfair Display, Georgia, Times New Roman, serif"
    fontSize: "20px"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "0.01em"
  body:
    fontFamily: "Segoe UI, system-ui, -apple-system, Helvetica Neue, Roboto, Arial, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Segoe UI, system-ui, -apple-system, Helvetica Neue, Roboto, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "0.2em"
rounded:
  radius-xs: "6px"
  radius-sm: "10px"
  radius-md: "14px"
  radius-lg: "18px"
  radius-xl: "20px"
  radius-pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
  space-7: "32px"
  space-8: "40px"
components:
  button-primary:
    backgroundColor: "{colors.antique-gold}"
    textColor: "{colors.ink-on-gold}"
    rounded: "{rounded.radius-sm}"
    padding: "11px 18px"
  button-primary-hover:
    backgroundColor: "#f9dfa4"
    textColor: "{colors.ink-on-gold}"
  button-default:
    backgroundColor: "#262b36"
    textColor: "{colors.ivory-body}"
    rounded: "{rounded.radius-sm}"
    padding: "11px 18px"
  button-default-hover:
    backgroundColor: "#2d3340"
    textColor: "#ffffff"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ivory-body}"
    rounded: "{rounded.radius-sm}"
    padding: "11px 18px"
  panel:
    backgroundColor: "{colors.charcoal-panel}"
    textColor: "{colors.ivory-body}"
    rounded: "{rounded.radius-xl}"
    padding: "24px 32px"
  nav-tab:
    backgroundColor: "transparent"
    textColor: "{colors.warm-muted}"
    rounded: "{rounded.radius-pill}"
    padding: "8px 13px"
  nav-tab-active:
    backgroundColor: "{colors.antique-gold}"
    textColor: "{colors.ink-on-gold}"
    rounded: "{rounded.radius-pill}"
    padding: "8px 13px"
  segmented-active:
    backgroundColor: "{colors.antique-gold}"
    textColor: "{colors.ink-on-gold}"
    rounded: "{rounded.radius-xs}"
    padding: "7px 13px"
  input:
    backgroundColor: "{colors.inset-black}"
    textColor: "{colors.ivory-body}"
    rounded: "{rounded.radius-sm}"
    padding: "8px 12px"
    height: "42px"
---

# Design System: CountLab

## Overview

**Creative North Star: "The Late-Night Casino Floor"**

CountLab looks and feels like a real casino at night: dim wood-panelled table rooms, low pools of warm light, authentic felt, brass and cabinet trim, and glowing solo machines standing apart from the tables. The room, dealer and patron artwork belongs only where a real casino has it — tables carry a dealer and seated players, while solitary machines (Crapless bubble craps, Slots, Video Poker) stand alone with no dealer or crowd.

The voice is **quiet, adult and authentic**. Dark charcoal and near-black surfaces recede so the table, reels, cards and money readouts carry the scene. Antique gold is reserved for active controls, primary actions, trims and focus; emerald and crimson act as honest win/loss signs. Nothing is cartoon-bright, glitzy for its own sake, or borrowed from a generic SaaS dashboard: the design rejects anything that does not look and feel like a real casino at night.

**Key Characteristics:**
- Dark charcoal room with warm antique-gold accents and ivory text.
- Real-casino staging: dealers and players at tables, solitary machines left solitary.
- Layered, low-lit, tactile surfaces: inset wells, thin warm borders, ambient shadows.
- Honest, readable numbers with tabular numerals and visible edge/EV feedback.
- Consistent tokens and components across every game, lab, floor and trainer.

## Colors

Antique gold on charcoal: a warm, low-lit palette where gold marks action, ivory carries reading, and semantic colors stay restrained.

### Primary
- **Antique Gold** (#d9b262): primary accent — active nav pills, primary buttons, focus/metric highlights, cabinet and table trim.
- **Candle Gold** (#f2d593): high-light partner for gradients, hover peaks, eyebrow rules and focus outlines.
- **Deep Brass** (#b78c3d): low-light end of gold gradients, pressed and inset trim.
- **Ink on Gold** (#1b1407): text on gold surfaces and primary buttons.

### Neutral
- **Midnight Background** (#0a0b0e): page base beneath the radial gold/emerald room glow.
- **Charcoal Panel** (#13151b): cards, panels, header body and game consoles.
- **Inset Black** (#0d0f14): wells, chips racks, inputs, segmented tracks and recessed game screens.
- **Ivory Strong** (#f8f3e6): headings and strongest text.
- **Ivory Body** (#f2eee4): body copy and controls.
- **Warm Muted** (#a4a198): secondary copy, labels, inactive tabs and hints.

### Semantic
- **Felt Emerald** (#4cc48c): wins, positive edge, positive net profit and good states.
- **Crimson Sign** (#e66d6d): losses, errors, invalid fields and bad states.
- **Amber Warn** (#e9a44d): warnings and caution states.
- **Ice-Blue Info** (#7ec3ff): informational messages and secondary highlights.

### Named Rules
**The Gold Means Action Rule.** Antique gold only marks something active, primary, focused or part of the brass/felt casino material; never use it as decorative body text.

**The House Lights Rule.** Surfaces stay within charcoal, near-black and muted warm grays; bright color appears as a real light source (machine glow, felt/cabinet artwork, win/loss sign) rather than flat UI paint.

## Typography

**Display / Body / Label Fonts:** Playfair Display (self-hosted from `assets/fonts` with Georgia/serif fallback) for display headings, marquees, felt print and card signage; Segoe UI, system-ui, -apple-system, Helvetica Neue, Roboto, Arial, sans-serif for UI, body and labels; ui-monospace, Cascadia Mono, Consolas, Courier New, monospace for numeric readouts where monospaced digits are needed. The system pairs a high-contrast casino-serif display voice with a clean humanist sans for controls and body copy.

### Hierarchy
- **Display** (700, 32px, 1.15 line-height, 0.01em tracking): Floor hero and game-page hero headings.
- **Headline** (750, 28px, 1.15 line-height, 0.005em tracking): panel and section headings; collapses to 24px under 600px.
- **Title** (750, 20px, 1.25 line-height, 0.01em tracking): card and game-tile titles, panel subheads.
- **Body** (400, 14.5px, 1.6 line-height): paragraphs, rules, descriptions; small copy at 12.5px and compact labels at 10–11px.
- **Label** (750, 11px, 1.25 line-height, 0.2em tracking, uppercase): eyebrows with a short gold rule; controls use 10px uppercase at 0.12–0.14em tracking.

## Layout

- One page width: `max-width: 1320px` across tabs, with `.app` padding `18px 20px 40px` (tightening to 16/14/12px and 12px 10px under 900/760/480px).
- Panels use `24px 32px` padding, collapsing to `20px` at 1100px, `16px` at 760px and `16px 12px` at 600px; vertical rhythm comes from the 4–40px spacing scale and 20px gaps between panels.
- Header is a floating frosted pill bar (sticky at `top: 12px`), with brand/logo on the left and a single pill nav row on the right; nav scrolls horizontally on narrow screens.
- Game pages place the console/machine/table on the left and a compact info/odds aside on the right on desktop; floor uses a main column plus a 332px sidebar, collapsing to one column on smaller screens.
- Breakpoints are fixed at **1100px, 900px, 760px, 600px and 480px**; layout reflows to stacked columns and full-width controls on phones.

## Elevation & Depth

Layered, low-lit and tactile: dark panels sit above the midnight background with ambient black shadows and a 1px light top edge, while inputs, trays, table rails and segmented tracks read as inset wells. Primary controls and active nav pills lift with a warm gold glow; modal/popover surfaces use the deepest pop shadow.

**Shadow Vocabulary**
- `--shadow-sm: 0 8px 16px -12px rgba(0,0,0,.8)` — small lifted controls and default buttons.
- `--shadow-md: 0 18px 40px -24px rgba(0,0,0,.9)` — mid-level cards and menus.
- `--shadow-lg / --shadow-panel: 0 34px 80px -44px rgba(0,0,0,.95), inset 0 1px 0 rgba(255,255,255,.05)` — main panels.
- `--shadow-pop: 0 26px 54px -14px rgba(0,0,0,.92), inset 0 1px 0 rgba(255,255,255,.06)` — sticky header, popovers, room-code panels and modals.

**The Low-Light Layering Rule.** Depth comes from darkness and inset wells, not bright borders: surfaces step from `#0a0b0e` background to `#13151b` panel to `#0d0f14` inset, with only thin `rgba(255,255,255,.075–.22)` lines.

## Shapes

- Corner radii follow the token scale: 6px for small chips/pills, 10px for buttons/inputs/segmented tracks, 14px for HUD tiles and small cards, 18px for cards/panels on phones, 20px for primary panels/header and full `999px` pills for nav tabs and badges.
- Controls are rectangular with gently rounded corners; navigation and status badges are fully pill-shaped.
- Borders are 1px hairlines (`--line`, `--line2`, `--line3`) with slightly stronger gold-tinted borders (`rgba(255,228,170,.55–.6)`) on active/primary gold controls.
- Casino surfaces keep their own material shapes — curved blackjack/baccarat rails, round roulette wheel, rounded bubble-craps dome, cabinet canopy/marquee/coin tray — while sharing the same token transitions and focus rings.

## Components

**Buttons** — Tactile, low-lit controls that lift toward gold for primary actions.
- Default: dark gradient `#262b36 → #1a1e27`, 1px `--line2` border, 10px radius, `11px 18px` padding, 14px/650 text, inset top highlight plus `--shadow-sm`; hover brightens to `#2d3340 → #20242e` with `--line3` border; active translates down 1px; disabled drops to 38% opacity and desaturates.
- Primary: antique-gold gradient `#f3d797 → #d9b262 → #bd9244` with 1px warm border, ink-on-gold text at 750, inset white highlight plus gold ambient glow; hover brightens the gradient.
- Ghost: transparent with `--line2` border and ivory body text; hover fills `--surface-2`.
- Small variant: `8px 14px` padding, 13px text, 10px radius; all buttons show the shared `2px solid #f2d593` focus outline with 2px offset.

**Navigation tabs** — Pill bar inside a translucent inset container (`rgba(255,255,255,.035)`, 1px `--line`, 5px padding, 999px radius). Inactive tabs are `--muted` 13.5px/600 with 9px 16px padding; hover tints white 5.5%; active tabs use the gold gradient with ink text at 750 and a soft gold glow. On game pages the bar tightens to 8px 13px / 12.5px with no-wrap horizontal scroll.

**Panels & cards** — Charcoal gradient panel (`radial gold tint at top-right` + `#181b22 → #111319`) with 1px `--line`, 20px radius, `24px 32px` padding and `--shadow-panel`. Panel headings pair an uppercase gold eyebrow (with 16px gold rule) with a 28px headline and muted lead; nested cards/tiles use 14px radius, inset gradient and hairline borders.

**Segmented controls** — Recessed `--inset` track with 1px `--line`, 10px radius, 4px padding and inset shadow; inactive buttons are muted 13px/500 with 6px radius and `7px 13px` padding; the `.on` state lifts with the gold gradient, ink text at 750, warm border and gold/black shadow; disabled drops to 34% opacity.

**HUD stat tiles** — Flex row of equal tiles (`--grad-inset`, 1px `--line`, 14px radius, `11px 14px 12px`); label is 10px uppercase muted with wide tracking, value is ivory bold with tabular numerals; win tiles switch value color to emerald.

**Inputs** — Recessed `--inset` fields with 1px `--line2`, 10px radius, 13px text and 8–12px padding; hover lifts border to `--line3`, focus sets gold border, `--ring` (4px gold 24% halo) and the shared 2px gold outline; invalid state uses crimson border and 3px crimson 18% halo.

**Game tiles & pills** — Floor game tiles are 14px-radius charcoal cards with a 34px gold glyph tile (10px radius), 19px title and small muted description; edge/state pills are 999px badges at 10px/750 with semantic tinted borders (emerald positive/good, gold mid, crimson bad).

**Signature surfaces** — Casino room scenes (wood-panelled room, chandelier, dealer and seated figures) wrap table games; standalone machines (bubble-craps cabinet, slot/video-poker cabinet) sit centred in the room without dealers or crowds; felt/layout/machine artwork keeps its own color while controls and text use the global tokens.

## Do's and Don'ts

### Do:
- **Do** keep the base dark room and warm antique-gold accent; use `--gold` (#d9b262) for active/primary/focus and `--gold-hi` (#f2d593) for gradients and focus outlines.
- **Do** keep the self-hosted Playfair Display (`--font-display`) for headings, marquees, felt print and signage, and Segoe UI (`--font-ui`) for controls, body copy and labels.
- **Do** match real-casino logic: dealers and players at Blackjack, Baccarat, Roulette and 3-Card Poker; no dealer, crowd or neighbours on Crapless Craps, Slots or Video Poker.
- **Do** use `--space-*`, `--radius-*`, `--shadow-*`, `--dur-*` and `--ease` tokens from `css/styles.css` for every spacing, corner, elevation, transition and focus treatment.
- **Do** keep primary actions gold, secondary controls dark charcoal, and semantic wins/losses emerald/crimson with tabular numerals.
- **Do** keep the floating frosted header and single-pill navigation as the only primary navigation; keep game rules and odds readable in collapsible panels/asides.
- **Do** verify text contrast at WCAG AA, keep visible focus rings, reduced-motion handling and the canonical 1100/900/760/600/480px breakpoints.

### Don't:
- **Don't** use bright arcade flash, cartoon mascots, oversaturated rainbow gradients, fake spectacle or anything that does not look and feel like a real casino at night.
- **Don't** add fake dealers, seated crowds or neighbours to solitary machines, or invent props/feature bloat that contradicts how the game exists in a real casino.
- **Don't** adopt a generic SaaS dashboard look (purple gradients, glassy cards, stock illustrations) or strip the interface down to a plain utilitarian table tool that loses casino atmosphere.
- **Don't** use gold for long body copy or as flat decoration; keep it for action, focus, trim and material light.
- **Don't** replace the self-hosted Playfair Display heading voice with a generic platform sans, or introduce a competing display face outside `--font-display`.
- **Don't** hard-code one-off radii, shadows, colors or animation timings outside the shared tokens and `css/ui-consistency.css` layer.
