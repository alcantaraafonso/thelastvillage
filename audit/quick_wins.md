# Quick Wins

Small, low-risk changes. Each one is **about 5–60 minutes** and none needs new image files. Code pointers refer to `game.js` and `style.css`.

---

## Top 5 quick wins

| # | Quick win | Effort | Why it matters |
|---|---|---|---|
| 1 | **Add a vignette and a warm ambient tint** | 15 min | Instantly gives the scene mood and focus on the town. Biggest "looks finished" gain per line of code. |
| 2 | **Load a game font** (display font for titles, numbers and timer, plus a clean UI font) | 20 min | Removes the "web form" look from the HUD, tags, tooltips and menus at once. |
| 3 | **Calm the grass**: fewer, softer, lower-contrast blobs | 15 min | Gameplay objects pop and the background stops competing. |
| 4 | **Screen shake + muzzle flash + bullet glow** | 45 min | Combat suddenly feels powerful. This is the biggest "juice" gain. |
| 5 | **Fix floating-text stacking** (one message per object, replace and don't add) | 20 min | Removes the messiest thing visible in screenshots. |

---

## Details

### 1. Vignette + ambient light (`render()`, after the world and before the UI)
- Draw a radial gradient once per frame (or pre-render it to an offscreen canvas): transparent in the middle, `rgba(20,12,5,0.45)` at the corners.
- Add a soft warm overlay with `globalCompositeOperation = 'soft-light'` or a 6–8% `#ffb35a` fill to fake late-afternoon light.
- Keep the existing low-HP red vignette on top of it.

### 2. Typography (`index.html`, `style.css`, `drawOutlinedText`)
- Suggested pairing: **"Lilita One"** or **"Luckiest Guy"** for the title, timer, gold count, price numbers and banners, and **"Nunito"** (700/800) for body and UI text. Both are on Google Fonts. For fully offline play, bundle the `.woff2` files in a `fonts/` folder.
- Wait for `document.fonts.ready` before the first `render()` so canvas text doesn't flash in the fallback font.
- Replace the `system-ui` strings with two constants, `FONT_DISPLAY` and `FONT_UI`.

### 3. Calmer background (`buildBackground()`)
- Cut the blob count from 260 to about 90 and reduce their alpha to about 0.12–0.18.
- Add a subtle large-scale variation: 4–6 huge, very faint light and dark patches (radius 200–400) for "meadow" lighting.
- Make the roads opaque `#b39563` with a 2 px darker edge so they read as real paths.

### 4. Combat juice (`updatePlayer`, `damageEnemy`, `render`)
- **Screen shake:** keep a `shake` value. Add 2 on a player shot (tiny), 6 on a brute death and 8 on a core hit, decay it each frame, and `ctx.translate(rand(-s,s), rand(-s,s))` before drawing the world. Don't shake the HUD.
- **Muzzle flash:** for 40 ms after each shot, draw a small yellow-white star or circle at the barrel tip.
- **Bullet glow:** draw each bullet twice, a 3× radius `rgba(255,220,120,0.25)` circle and then the core dot. Or use `ctx.shadowBlur = 8`, but only on bullets, because it's expensive.
- **Short bullet trail:** a line from `(x - vx*0.02, y - vy*0.02)` to `(x, y)` with a fading stroke.

### 5. Floating-text cleanup (`interact()`, `addText()`)
- Give each object one "message slot". A new "Need X gold" message replaces the previous one (resets its life) instead of adding another.
- Place error messages *below* the object so they never cover the price tag.
- Add a short scale-pop (1.3 → 1.0 over 0.15 s) when a text appears.

---

## More quick wins (do whenever)

### Color and shapes
- **Warm outlines:** replace the pure-black strokes (`#222`, `#2a2724`) with a dark warm brown such as `#3a2614`. Use a dark violet for the brute (it already does) and dark red for the runner.
- **Round particles:** change `fillRect` in `render()` to `arc`, and give death bursts 2–3 colors (body color, white, dark).
- **Coin visibility:** add a 1 px white highlight arc, a soft yellow glow circle behind each coin, and a twinkle every ~1.5 s.
- **Unaffordable price tags:** keep the coin gold and dim only the number (or use a muted red number). Grey coins look broken.

### HUD and UI
- **Gold counter bump:** when gold changes, scale the HUD number 1.25 → 1.0 over 0.2 s, plus the color flash already used.
- **HUD spacing:** group the items into three clusters with equal padding: left (gold, kills), center (timer with "SURVIVE" above it), right (town HP, weapon). Add simple drawn icons: a skull for kills, a house for the town, a hammer for the weapon.
- **Tooltip arrows:** color the "→ new value" part green (`#7dff8a`) so upgrades read at a glance.
- **Custom cursor:** draw your own crosshair on the canvas (a ring and 4 ticks) and hide the system cursor with `cursor: none`. Switch to a "hand" glyph over clickable objects.
- **Menu button:** add a subtle top-light gradient, a 1 px inner highlight and a hover lift (`translateY(-2px)`).
- **Title shadow:** replace the hard 3 px shadow with a 2-layer shadow (a dark offset plus a soft blur glow).
- **Hint bar:** slide in from the bottom (0.2 s) and fade out instead of popping.

### Environment and buildings
- **Palisade:** replace the dashed ellipse with posts. Draw small brown rounded rectangles every ~18 px along the ellipse, each with a lighter top cap and a shadow.
- **Chimney smoke:** spawn a soft grey circle every 0.4 s from the forge chimney (and the core), rising and fading. It makes the town feel alive at almost no cost.
- **Core damage states:** when HP < 66%, draw 1–2 crack lines on the wall. When HP < 33%, add small flickering fire particles on the roof.
