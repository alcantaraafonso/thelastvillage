# High-Impact Upgrades

Bigger changes (**half a day to 2 days each**) that move the game from "clean prototype" to "polished indie". None of them change the gameplay or the layout, and all of them can stay code-drawn (no image assets required).

---

## Top 5 high-impact upgrades

| # | Upgrade | Effort | Impact |
|---|---|---|---|
| 1 | **Environment pass**: prop-dressed world, real paths, gates and palisade, layered depth | 1–2 days | Very high: it's 80% of the screen in every frame |
| 2 | **Hero building redesign**: core, forge and 3 distinct tower levels with 2-tone shading | 1 day | Very high: these are what the player clicks and looks at most |
| 3 | **Lighting and atmosphere layer**: light direction, ambient color, glows, vignette and a subtle time-of-day shift over the 10 minutes | 0.5–1 day | High: gives mood and a sense of progression |
| 4 | **Feedback and "juice" system**: hit-stop, death pops, coin flight to HUD, build animations, core damage states | 1 day | High: makes every action satisfying |
| 5 | **UI skin**: one consistent HUD, tag, tooltip and menu style with fonts, icons and panel art | 1 day | High: first impression (the menu) and constant readability |

---

## 1. Environment pass
**Goal:** a world around the village, not a green rectangle.

- **Framing border:** draw a ring of trees and bushes just inside the screen edges (rounded canopies, 2-tone green with a darker bottom half and a cast shadow). Leave gaps where the 4 roads enter. Enemies then appear "out of the forest", which also adds drama.
- **Mid props:** scatter about 20–30 rocks, flower patches, tall grass tufts and a few crates or haystacks near the town. Keep them low-contrast and decorative, so they never look clickable.
- **Roads:** opaque dirt paths with darker edges and a few wheel-rut lines. They should pass *through* the palisade via 4 gates (two posts and an arch).
- **Palisade:** individual wooden stakes with pointed tops, a light left face and a dark right face, and a shadow on the ground inside.
- **Town ground:** packed earth with a soft inner shadow along the palisade, slightly lighter towards the center, plus a few cobblestone patches around the core.
- **Depth layering:** draw tree canopies *after* units (a second pass, at slight transparency when the player is under them) so things can pass "under" trees.
- Pre-render all of it to the existing `bg` offscreen canvas. It costs nothing at runtime.

## 2. Hero building redesign
**Goal:** every clickable object looks like an illustrated building with a clear silhouette and visible upgrade levels.

- **Shared drawing rule:** a light source from the top-left. Each building has a lit face, a shadow face, a dark warm outline and a ground contact shadow.
- **Town core:** a bigger keep or town hall with a stone base, wooden upper floor, a 2-color tiled roof and a banner. Add **damage states**: cracks below 66%, smoke below 50% and fire below 33%. Repairing visibly removes them, which is very satisfying.
- **Forge:** a stone hut with a big chimney (with constant smoke), an open front showing a glowing furnace (a radial gradient that flickers), an anvil out front, and sparks when you upgrade. Show the weapon level as small swords or stars on a sign board.
- **Towers, 3 visibly different levels:**
  - **Lv1:** a wooden watchtower with a crossbow.
  - **Lv2:** a stone tower with a ballista and a wider base.
  - **Lv3:** a tall stone tower with a gold-trimmed roof, a banner and a glowing crystal or cannon.
  - The turret still rotates toward its target. Add a recoil kick and a muzzle puff per shot.
- **Empty tower spot:** a stone foundation slab with stakes and a small wooden "build" sign, instead of a dashed circle. Keep the gold glow when you can afford it.

## 3. Lighting and atmosphere layer
**Goal:** mood, focus and a sense that time is passing.

- **Fixed light direction** (from the top-left): all shadows offset the same way, already mostly true. Formalize it.
- **Ambient color grading by time:** start at warm afternoon, move to golden hour at 5:00 and dusk/purple at 8:00–10:00, using a full-screen tint layer. This visually signals "it's getting harder" and makes the win at 10:00 feel like surviving until night.
- **Light sources at dusk:** the core windows, the forge furnace and tower crystals cast soft additive glows (`globalCompositeOperation = 'lighter'`, radial gradients). The town becomes a warm island of light, which is the emotional center of the game.
- **Glows:** bullets, coins and the price tags you can afford get soft halos.
- **Vignette:** permanent and soft. It gets slightly stronger and redder as core HP drops, replacing the current on/off effect below 30%.

## 4. Feedback and "juice" system
**Goal:** every action has a clear, satisfying response.

- **Hits:** 30–40 ms hit-stop on brute hits and kills (freeze the update, keep rendering), a white flash, a small knockback squash, and optional small damage numbers.
- **Deaths:** the enemy scales up 1.2× and fades within 0.12 s, a round particle burst in 2–3 colors, and a brief dark decal (a splat or scorch) on the ground that fades over 3 s.
- **Gold:** coins sparkle on the ground. On pickup they **fly in an arc to the HUD gold counter**, the counter bumps, and you hear a tiny "ding" if audio is added later.
- **Building:** a dust puff, the tower drops in from above with a squash-and-stretch bounce, plus a camera micro-shake. On upgrade: sparks, the new level drops in, and the range ring sweeps out once.
- **Repair:** green "+" particles rise from the core, and crack and fire overlays fade out.
- **Spawning:** red edge arrows or a soft red glow on the screen edge where a group spawns, and a bigger warning for packs and brutes.
- **Win/lose transitions:** on lose, slow-motion (0.3× for 1 s), the core collapses (it shakes, sinks and smokes), then the screen fades to the panel. On win, the timer pulses, the enemies flee or fade, fireworks or confetti go up over the town, then the panel appears.

## 5. UI skin
**Goal:** one coherent, game-like UI language.

- **Fonts:** a chunky display font for numbers and titles plus a clean rounded UI font (see quick wins).
- **HUD:** a semi-transparent wooden or parchment top bar with rounded ends, *or* three separate floating "pills" (left: gold, top-center: timer, right: town HP and weapon). Draw icons for each value. The timer gets a ring or sun-to-moon progress arc that matches the time-of-day lighting.
- **Price tags:** small wooden sign style with a gold coin and number. States:
  - affordable: bright, with a slow bounce;
  - not affordable: muted and still;
  - max: a gold star badge.
- **Tooltip:** the same panel style as the tags. A title line with the level badge, and "current → **next**" values with the next value in green.
- **Menus:** parchment or wood panel art drawn with CSS gradients, numbered "how to play" steps with small drawn icons instead of bullets, and a chunky 3D button with hover and press states. The background shows the town slightly blurred (`filter: blur(3px)` on the canvas behind the overlay).
- **End screens:** different art per outcome. Win: gold and sunrise colors with a banner. Lose: desaturated, smoke, with the collapsed core still visible behind. Stats laid out as icon and number cards.
- **Custom canvas cursor:** a crosshair while aiming and a pointing hand over clickable objects.
