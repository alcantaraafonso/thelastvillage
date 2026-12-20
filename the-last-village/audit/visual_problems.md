# Visual Problems

Problems found in screenshots (menu, start of play, about 6:00 into a run) and in the rendering code of `game.js`.
Severity: **High** means it noticeably cheapens the look in every frame. **Medium** means it's noticeable but situational. **Low** is polish.

---

## Top 5 visual problems

| # | Problem | Severity | Where |
|---|---|---|---|
| 1 | **Noisy, flat background.** Random green blobs at the same brightness as gameplay objects make the field look like camouflage print and fight with the action. The roads are translucent strips that fade out. | High | `buildBackground()` |
| 2 | **No lighting or atmosphere.** Uniform brightness, no vignette, no light direction, no ambient color. The scene has no mood and no focus on the town. | High | `render()` |
| 3 | **Default system font everywhere.** The HUD, world labels, tooltips and menus all use `system-ui`. It reads as a web form, not a game. | High | `drawOutlinedText`, `style.css` |
| 4 | **Placeholder-level hero objects.** The forge is a grey box with an orange rectangle, towers are a grey ring with a colored dot, and the player is a plain blue circle. The core is the only "drawn" object, so the style is inconsistent. | High | `drawForge`, `drawSpot`, `drawPlayer` |
| 5 | **Overlapping and stacking floating text.** Repeated clicks produce a pile of "Need 40 more gold" labels that cover price tags. The tooltip covers the core's HP label. It looks messy and unfinished. | Medium-High | `interact()`, `addText()`, `drawTooltip()` |

---

## All problems by area

### Art style and assets
- **Two levels of detail mixed.** The core is an illustrated house, while the forge, towers, player and enemies are abstract tokens.
- **The forge doesn't read as a forge** without the label. The anvil is tiny and the "fire" is a flat orange rectangle.
- **Towers are hard to tell apart by level.** Only the center dot color and small pips change. A Lv3 tower should look clearly bigger and stronger than a Lv1.
- **Tower spots look like UI**, not like places in the world. A dashed white circle with a plus sign reads as an editor gizmo.
- **The player is visually weak.** It's about the same size and weight as a runner, so in busy moments it gets lost. There is no character silhouette (head, body, weapon).
- **Enemies are simple balls with eyes.** Acceptable, but they don't animate when walking (only a vertical bob) and have no attack wind-up.
- **Particles are squares** (`fillRect`) while everything else is round. The burst looks like confetti, not impact.
- **Bullets are plain dots** without a trail or glow, so it's hard to follow your own fire.

### Color and lighting
- **Low value contrast between ground and gameplay.** The green grass (#4a7a3a) and its blobs sit in the same mid-tone range as the towers, coins and enemies.
- **Coins blend into the grass.** Small yellow dots with no glow or sparkle get lost, which matters because gold is the core loop.
- **Pure black outlines and shadows** (`#222`, `rgba(0,0,0,…)`) feel harsh against the warm palette. Use a dark warm brown or dark green instead.
- **No vignette.** The screen edges, where enemies enter, are as bright as the center, so there is no framing.
- **No light source.** Shadows offset to the bottom-right exist, but objects have no lit face and no shaded face.
- **The danger vignette at low HP** is a flat red radial gradient. It works, but it is the only lighting effect in the game.
- **The town ground is a flat tan oval.** The speckle dots barely register, and there's no shading at the palisade edge.

### UI
- **HUD bar:** flat black strip. Items are spaced unevenly (gold far left, kills, then a big gap). "SURVIVE" is a tiny label beside the timer, and there are no icons for kills, town or weapon. Five different text colors.
- **Duplicate information:** the core HP is shown in the HUD *and* under the core. That's acceptable, but the world bar is tiny and overlaps the "TOWN CORE" label when the tooltip is open.
- **Price tags:** good concept. But the "unaffordable" state greys out the coin as well as the text, so it looks broken rather than "not yet". The tags also sit very close to the object's top and collide with the tower range ring.
- **Tooltip:** generic dark box. The "→" upgrade previews are not highlighted (new values should be green). It can cover the hovered object's own labels.
- **Hint bar:** readable but plain, and it uses the same style as the tooltip. No icon, and it pops in and out instead of animating.
- **Menu/end panels:** a generic brown rounded box with a 3 px gold border. The bullet list is plain HTML bullets, the title text-shadow is a hard 3 px offset, and the button is a flat yellow block. The end screen has no visual difference between win and lose apart from the title color.
- **No custom cursor.** The OS crosshair is used, which looks out of place on a styled game.

### Animation and feedback
- **No screen shake** on core hits, brute deaths or building.
- **No muzzle flash or recoil effect** apart from the barrel moving back 3 px.
- **Weak hit feedback.** Enemies flash white for 0.08 s, with 3 tiny square particles. No hit-stop, no damage numbers.
- **Weak death.** The enemy disappears instantly and spawns confetti. No pop, squash or fade.
- **Coins:** no sparkle, and no "fly to the gold counter" when collected. The HUD gold number doesn't bump or pulse.
- **Building/upgrading:** the object scales up briefly and a ring expands. There is no "construction" moment (dust, pieces dropping in, a bounce).
- **Core damage:** a red overlay rectangle. No cracks, smoke or fire as HP drops, so the core looks the same at 590 HP and at 20 HP.
- **Win/lose:** the overlay appears instantly. There is no slow-motion, fade, camera zoom or celebration (confetti or fireworks) on a win.
- **Spawns:** enemies just walk in from off-screen with no edge warning indicator.

### Background and environment
- **Outside the town is empty**, apart from blob noise. There are no trees, rocks, bushes, fences or anything that suggests a world around the village.
- **The roads don't connect** to anything. They stop at the oval, and there are no gates in the palisade.
- **The palisade is a dashed line**, not a wall. No posts, no thickness, no shadow.
- **No depth layering.** Everything is on one ground plane with no tall elements (trees, tower tops) overlapping units.
- **No ambient motion** (drifting leaves, chimney smoke, grass sway, birds, clouds), so the world feels frozen between waves of enemies.
