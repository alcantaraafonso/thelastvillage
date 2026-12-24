# Visual Audit: Summary

**Project:** The Last Village (HTML5 canvas, everything drawn in code by `game.js`)
**Scope:** visual quality, presentation and polish only. Gameplay and balance are out of scope.
**Method:** I took screenshots in headless Chrome of the start menu, the first second of play and about 6 minutes into a run, then reviewed the rendering code (`buildBackground`, `drawCore`, `drawForge`, `drawSpot`, `drawEnemy`, `drawPlayer`, `drawHUD`, `drawPriceTag`, `drawTooltip`, `burst`).

---

## 1. Overall impression

**Verdict: clean and readable, but it looks like a prototype.** It reads as a well-organized "programmer art" MVP, not a finished product. Nothing is broken or ugly. It just has no identity yet.

### What makes it feel low-end
- **Every object is a basic shape**: circles for the player, enemies and towers, a rectangle for the forge, and a house with a triangle roof for the core. Nothing is drawn with care beyond an outline.
- **Flat, even lighting.** No light source, no ambient tint, no vignette. Every pixel is equally bright, so the scene has no mood.
- **Default system font** (`system-ui`) everywhere, in-game and in the menus. This is the single biggest "unbranded" signal.
- **The background competes with the action.** The grass is covered in random mid-tone blobs at the same value as the gameplay objects. It reads as camouflage-print noise, not grass.
- **Weak feedback.** Hits are 3 white square pixels, deaths are a square-confetti burst, and there is no screen shake, muzzle flash or hit-stop. Combat feels weightless.
- **Text overlaps.** Floating texts like "Need 40 more gold" stack on top of price tags and each other. The tooltip covers the core's label.

### What already looks good (keep it)
- **Readability is excellent.** The town, the four tower spots, the core and the forge are instantly recognizable, and the layout is symmetrical and calm.
- **The price tags on world objects** (`BUILD 50`, `UP 140`, `REPAIR 25`) are the best UI idea in the project. They are clear, diegetic and match the design goal.
- **Color coding is consistent**: gold means money and upgrades, green/yellow/red means health, red means fast enemy, purple means tough enemy.
- **Drop shadows** under objects and units already give a bit of depth.
- **The sharp canvas** (it respects devicePixelRatio) and the full-window 16:9 scaling.
- **The menu panel** is structured and readable. It's a good layout that only needs styling.

### What to improve first
1. **Background and lighting.** Calm down the grass, give the town ground texture and a real palisade, and add a vignette plus warm ambient light. This affects 100% of the screen at all times.
2. **Typography.** One display font for titles and numbers, one UI font for text.
3. **Hero objects.** Redraw the core, forge and towers as small illustrated buildings with a light side and a shadow side.
4. **Hit and death feedback.** Add screen shake, muzzle flash, bullet trails, white-flash pop on death, and coins flying to the HUD.

---

## 2. Art style

- **Is there a clear style?** Partially. It is consistently "flat vector with dark outlines", which is a valid base. But it is undecided: the core is a cartoon house, the forge is a grey box, and the player and enemies are abstract tokens. Two levels of detail are mixed (illustrative vs. geometric).
- **Do assets belong together?** Mostly yes: same outline weight, same flat fill. The mismatches:
  - the **forge** (flat grey box with an orange rectangle) is much less detailed than the core;
  - the **towers** are abstract (grey ring and colored dot) while the core is a literal house;
  - **particles are squares** while everything else is round;
  - the **dashed palisade** reads as a UI selection line, not a wooden wall.
- **Blurry/stretched/low quality?** Nothing is blurry or stretched. Everything is vector and DPR-aware. The weakness is *too simple*, not low resolution.
- **Recommended direction:** **"Cozy storybook diorama"**. Keep it flat vector but add:
  - a 2-tone shading rule (light top-left, darker bottom-right face on every object);
  - a fixed, limited palette (warm greens, earthy browns, slate stone, gold accent, enemy red/violet);
  - chunky rounded silhouettes with a consistent 3 px dark-brown outline (not pure black);
  - a warm "late afternoon" light with a soft vignette at the edges, where enemies come from.

  This needs no image assets. It can all stay as code-drawn shapes, which fits the no-install, single-folder setup.

## 3. Color and lighting (short version, details in the problems/upgrades files)
- The palette is pleasant but **saturated mid-tones everywhere**, so nothing pops. Gameplay elements need more value contrast against the ground.
- Needs: a **vignette**, **ambient warm light**, **glows** on bullets, coins and the forge, and **darker edges** of the map to frame the town.
- Enemies (red/purple) separate well on grass; **coins do not**, because they are small yellow dots on yellow-green.

## 4. UI quality (short version)
- The HUD is a flat black strip with mixed font sizes and colors and no icons apart from the gold coin. It works but feels "debug".
- Menus are a brown rounded box with a bulleted list. They are fine structurally and generic in style.
- Redesign first: the **HUD bar**, the **start/end panels**, and the **floating-text system** (which has overlap problems).

## 5. Animation and feedback (short version)
- Present: hit flash, square particles, an upgrade ring, floating numbers, a core hit flash and a low-HP vignette.
- Missing: screen shake, muzzle flash, bullet trails, death pop or squash, coin fly-to-counter, build or construct animation, idle animation on buildings (smoke, flag is the only one), enemy spawn telegraphing, and a win/lose transition.

## 6. Background and environment (short version)
- The world feels **flat and empty outside the town**, and **noisy at the same time** because of the blobs.
- Biggest upgrade: replace the noise with **sparse, intentional props**. Trees and bushes at the edges add a framing border, flowers and stones near the town add life, and the roads become real paths that enter through palisade gates. Add a soft shadow ring inside the palisade.

---

## Files in this audit
| File | Contents |
|---|---|
| `visual_problems.md` | Detailed list of every visual problem found, grouped by area, with the top 5 |
| `quick_wins.md` | Small changes (minutes to an hour each) with code pointers, with the top 5 |
| `high_impact_upgrades.md` | Bigger upgrades that change how premium the game feels, with the top 5 |
| `visual_priority_plan.md` | Order of work: what to do first, next, and what can wait |
