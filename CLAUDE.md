# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**The Last Village** is a browser game: a top-down town-defense shooter (twin-stick + tower defense) in a "cozy storybook diorama" style. The player survives 10 minutes until nightfall while protecting the town core. It is plain HTML5 canvas + vanilla JS with **no dependencies, no build step, no package manager, no tests and no linter**.

## Running

- Open `index.html` directly in a browser (works from `file://`), or serve the folder with any static server, e.g. `python3 -m http.server`.
- Debug: append `?speed=N` (0.1–50) to the URL to speed up the game clock, e.g. `index.html?speed=10` to reach late-game quickly. The update loop substeps so high speeds stay stable.
- Only external resource: Google Fonts (Lilita One, Nunito) loaded in `index.html`; canvas text falls back to system fonts if offline.

## Architecture

Three files: `index.html` (canvas + DOM start/end panels), `style.css` (menu/overlay styling and cursor states), and `game.js` (everything else, in one IIFE), plus the sprite images in `assets/sprites/`.

`game.js` is organized into banner-commented sections, in this order:

- **CONFIG**: all gameplay/balance numbers (durations, costs, HP, damage, spawn curve, coin behavior). Change balance here, not in logic code. Fixed logical resolution is `W=1280, H=720`; canvas is scaled by `DPR` (capped at 2) and CSS-fit to the window, and mouse coords are mapped back into the 1280×720 space.
- **PALETTE + FONTS** (`PAL`, `FONTS`, `fD()`/`fU()` font helpers): the visual look is tuned here. `style.css` mirrors the same colors/fonts as CSS variables; keep them in sync.
- **Game state**: a global `state` string (`menu | playing | ending | won | lost`) plus a single mutable object `G` rebuilt by `newGame()`. All entities live in arrays on `G` (`enemies`, `bullets`, `coins`, `particles`, `texts`, `rings`, `decals`, `dying`, `flyCoins`, ...). Interactive world objects are `G.core`, `G.forge`, and `G.spots` (tower spots, `level` 0 = empty, 1–3 = tower tiers), each tagged with `kind`.
- **Upgrades / interaction**: `getAction(o)` returns `{cost, tag}` for an object (build / upgrade / repair) and `interact(o)` applies it. Clicking an object (or R/F keys for core/forge, T for the empty tower spot nearest the player via `buildNearestTower`) goes through `interact`; clicks on objects never fire the weapon (`mouse.consumed`). Adding a new purchasable object means extending both functions plus `tooltipData`/`drawPriceTag`.
- **Update**: `update(dt)` calls `updatePlayer → updateSpawner → updateEnemies → updateTowers → updateBullets → updateCoins → updateFx`, then checks win (time ≥ `gameDuration`) / loss (core HP ≤ 0), which enter the `ending` state via `beginEnding()`; `updateEnding()` runs the outro, then `finishEnding()` fills the DOM end panel.
- **World build** (`buildWorld()`, runs once): pre-renders static scenery into offscreen canvases (`bgCanvas`, `fgCanvas` for tree canopies drawn above units, `vignetteCanvas`, `dangerCanvas`) using a seeded RNG (`mulberry32(1337)`) so the map is deterministic. Background canvases have a `BG_M` margin so screen shake doesn't expose edges.
- **Rendering**: `render()` draws in layers: background → decals/range rings → buildings sorted by `y` → coins/enemies/bullets/player → particles/smoke/canopies → `drawLighting` (time-of-day tint from the `TOD` keyframes via `timeOfDay()`) → screen overlays (vignette, low-HP danger, desaturation on defeat) → world-space UI not affected by lighting (labels, price tags, floating texts) → HUD/tooltip/hints/custom cursor/pause overlay. Visuals use the PNG sprites in `assets/sprites/` (listed in `SPRITE_FILES`, loaded by `loadSprites()`, drawn with `drawSpr()` at half their pixel size; `buildWorld()` runs again once they load). Every draw function keeps its procedural drawing as a fallback for a missing or still-loading image, so the game also runs without the folder. `assets/SPRITES.md` is the sprite spec. `glow()` must only be called while `globalCompositeOperation = 'lighter'`.
- **Main loop**: `frame()` via `requestAnimationFrame`, `dt` clamped to 0.05s, supports `G.hitStop` freeze frames and pause (Enter, or auto-pause on window blur). `REDUCED_MOTION` scales down screen shake.

## Conventions

- Balance numbers stay in `CONFIG`; visual passes have deliberately left gameplay/balance unchanged.
- Floating texts use a `key` in `addText()` so repeated messages for the same object replace each other instead of stacking.

## Audit docs

`audit/` holds a visual-quality audit (summary, problems, quick wins, high-impact upgrades, and a phased priority plan). Scope is presentation only; gameplay, layout and controls are meant to stay the same. Consult `audit/visual_priority_plan.md` when doing further visual polish work.
