# Visual Priority Plan

The order to apply the improvements so each step makes the game look clearly better, without redesigning it from scratch. Gameplay, layout and controls stay the same throughout.

Guiding principle: **fix what is on screen in every frame first** (background, light, fonts), **then what the player interacts with** (buildings, feedback), **then presentation moments** (menus, win/lose).

---

## What to change first: Phase 1 "Instant polish" (about 1 day)
Mostly quick wins. After this phase the game should no longer look like a prototype.

1. **Vignette + warm ambient tint** (quick win #1)
2. **Calm the grass and make the roads solid** (quick win #3)
3. **Game fonts** for HUD, tags, tooltips and menus (quick win #2)
4. **Warm outlines, round particles, coin glow, and gold coin on unaffordable tags** (more quick wins)
5. **Screen shake, muzzle flash, bullet glow and trails** (quick win #4)
6. **Floating-text cleanup** (quick win #5)
7. **Palisade posts and chimney smoke** (more quick wins)

**Check:** compare the same mid-game screenshot before and after. The town should be the clear focal point, combat should feel punchy, and no text should overlap.

## Phase 2 "Look like a real game" (about 2–3 days)
The high-impact upgrades that matter most.

1. **Hero building redesign** (upgrade #2): core with damage states, forge with furnace and smoke, 3 visually distinct tower levels, stone-slab tower spots.
2. **Environment pass** (upgrade #1): tree border, props, gates, layered canopies.
3. **Feedback system** (upgrade #4): death pops, coin flight to HUD, build and upgrade drop-in animation, hit-stop.

**Check:** a new viewer should identify the core, forge, towers and tower spots in a still screenshot *without* reading labels.

## Phase 3 "Premium presentation" (about 1–2 days)
1. **UI skin** (upgrade #5): HUD pills with icons, sign-style price tags, styled tooltip, redesigned start and end panels, custom cursor.
2. **Lighting layer** (upgrade #3): time-of-day color grading over the 10 minutes, with town light sources at dusk.
3. **Win/lose transitions:** slow-motion collapse, fireworks on a win.

**Check:** record a 30-second clip. It should look like something you could put on a store page.

---

## What can wait (later or optional)
- **Damage numbers** above enemies. Nice, but adds clutter. Try it after the juice pass.
- **Ambient life:** birds, drifting leaves, clouds, grass sway.
- **Enemy walk animations** (feet, squash cycles) and attack wind-ups.
- **Spawn edge warnings.** They are useful, but the tree border plus vignette already frames the edges.
- **Ground decals** (scorch marks, footprints) that accumulate over the match.
- **Sound design.** Not visual, but it multiplies every visual effect above. Plan it right after Phase 2.
- **Settings:** reduce screen shake, reduce effects, colorblind-safe enemy outlines. These are important for a release, not urgent for the MVP.
- **Bitmap/sprite art.** Only if a specific art direction is chosen later. The code-drawn "storybook diorama" style can carry the game to a polished level on its own.

## What to avoid
- Don't add bloom or glow to everything. Keep glows for bullets, coins, affordable upgrades and light sources, so they still mean something.
- Don't let props or decorations look clickable. Keep interactive objects the only things with strong outlines and gold highlights.
- Don't make the grass more detailed than the buildings. Contrast and detail should always be highest on gameplay objects.
- Don't change the layout or the price-tag-in-the-world concept. It is the strongest part of the current presentation.

---

## Summary table

| Priority | Item | Source file | Effort |
|---|---|---|---|
| 1 | Vignette + ambient tint | quick_wins #1 | 15 min |
| 2 | Calm grass, solid roads | quick_wins #3 | 15 min |
| 3 | Game fonts | quick_wins #2 | 20 min |
| 4 | Shake, muzzle flash, bullet glow | quick_wins #4 | 45 min |
| 5 | Floating-text cleanup | quick_wins #5 | 20 min |
| 6 | Hero buildings + tower levels | high_impact #2 | 1 day |
| 7 | Environment pass | high_impact #1 | 1–2 days |
| 8 | Feedback system | high_impact #4 | 1 day |
| 9 | UI skin | high_impact #5 | 1 day |
| 10 | Lighting and time of day | high_impact #3 | 0.5–1 day |
| Later | Damage numbers, ambient life, decals, sound, settings | this file | — |
