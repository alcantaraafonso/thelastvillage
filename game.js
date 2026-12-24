/* The Last Village — top-down town defense MVP
 * Plain canvas + vanilla JS. No dependencies, runs from file://.
 * Visual style: "cozy storybook diorama", everything drawn in code.
 */
(() => {
  'use strict';

  // ===================================================================
  // CONFIG — all balance numbers live here (unchanged by the visual pass)
  // ===================================================================
  const W = 1280, H = 720;
  const TOP_SAFE = 64;            // coins stay below the HUD pills

  const CONFIG = {
    gameDuration: 600,          // seconds to survive (10 minutes)
    startGold: 60,
    player: { speed: 230, radius: 14 },
    weapon: {
      baseDamage: 10, baseRate: 4,          // shots per second
      dmgGrowth: 1.35, rateGrowth: 1.12,    // per forge level
      bulletSpeed: 750, bulletRadius: 4, bulletLife: 1.2,
    },
    forgeCosts: [40, 80, 130, 200, 300],    // Lv1->2 ... Lv5->6
    core: { maxHp: 600, radius: 54, repairCost: 25, repairAmount: 150 },
    tower: {
      buildCost: 50,
      upgradeCosts: [80, 140],              // Lv1->2, Lv2->3
      range: [170, 200, 240],
      damage: [8, 15, 28],
      rate: [1.2, 1.6, 2.2],
      projectileSpeed: 620,
    },
    enemies: {
      runner: { hp: 18, speed: 105, damage: 4, attackInterval: 0.8, gold: 3, coins: 1, radius: 11 },
      brute:  { hp: 95, speed: 42, damage: 18, attackInterval: 1.4, gold: 12, coins: 3, radius: 20 },
    },
    spawn: {
      rampPower: 1.35,                      // difficulty follows (t / gameDuration) ^ this: calm start, late climb
      startInterval: 1.6, endInterval: 0.33,
      doubleSpawnMax: 0.65,                 // late-game chance that a spawn brings 2 enemies
      bruteStartTime: 75, bruteChanceStart: 0.07, bruteChanceEnd: 0.42,
      bruteCapStart: 1, bruteCapEnd: 10,    // most brutes alive at once (grows with the ramp)
      hpScaleSeconds: 250,                  // hp multiplier = 1 + t / this
      packStartTime: 300, packInterval: 25, packMin: 3, packMax: 5,
    },
    coin: { pickupRadius: 28, magnetRadius: 110, magnetSpeed: 420, life: 20, blinkTime: 4 },
  };

  const SPOT_POSITIONS = [[470, 215], [810, 215], [470, 478], [810, 478]];
  const TOWN = { x: 640, y: 350, rx: 300, ry: 232 };

  // Debug: ?speed=10 speeds up the game clock.
  const params = new URLSearchParams(location.search);
  const TIME_SCALE = Math.max(0.1, Math.min(50, parseFloat(params.get('speed')) || 1));
  const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ===================================================================
  // PALETTE + FONTS — the whole look is tuned from here
  // ===================================================================
  const PAL = {
    outline: '#2e1d10',
    gold: '#ffd34d', goldDeep: '#e0a420', goldDark: '#7a4e00',
    cream: '#f6ecd6', muted: '#bfae90',
    hp: '#6fd65a', hpMid: '#f0c63a', hpLow: '#e8503a',
    heal: '#8dff8a', info: '#a6e6ff', fire: '#ffa04a', danger: '#ff6b5a',
    stone: '#a8a296', stoneLight: '#cbc4b6', stoneDark: '#77715f',
    wood: '#9a6a3c', woodLight: '#bd8a55', woodDark: '#5e3d20',
    roof: '#c4543c', roofDark: '#913628',
    plaster: '#eedcb3', plasterDark: '#cfb88b',
    runner: ['#d9483b', '#f37a5f', '#5a1610'],
    brute: ['#8a43b0', '#b072d4', '#2e0f42'],
    skin: '#f0c48a', hair: '#6b4423',
    player: ['#3d8bd9', '#79b9f2', '#14304f'],
    towerAccent: ['#4fa3d9', '#3cc47c', '#e8b923'],
  };
  const FONTS = {
    display: '"Lilita One", "Arial Black", Impact, sans-serif',
    ui: '"Nunito", "Segoe UI", system-ui, sans-serif',
  };
  const fD = (s) => `${s}px ${FONTS.display}`;
  const fU = (s, w = 800) => `${w} ${s}px ${FONTS.ui}`;

  // ===================================================================
  // Setup / utils
  // ===================================================================
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('wrap');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  const TAU = Math.PI * 2;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function ellipse(c, x, y, rx, ry) {
    c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
  }

  function circle(c, x, y, r) {
    c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU);
  }

  function weaponStats(level) {
    const w = CONFIG.weapon;
    return {
      dmg: w.baseDamage * Math.pow(w.dmgGrowth, level - 1),
      rate: w.baseRate * Math.pow(w.rateGrowth, level - 1),
    };
  }

  // Soft additive light sprites, cached per color.
  const glowCache = {};
  function glowSprite(rgb) {
    if (glowCache[rgb]) return glowCache[rgb];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.35, `rgba(${rgb},0.45)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return (glowCache[rgb] = c);
  }
  // call only while globalCompositeOperation = 'lighter'
  function glow(x, y, r, rgb, a) {
    if (a <= 0.01 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  }

  // ===================================================================
  // SPRITES — PNGs from assets/sprites (see assets/SPRITES.md). Files are
  // drawn at half their pixel size (they are 2x for retina). Every draw
  // function keeps its procedural version as a fallback, so the game still
  // works if an image is missing or still loading.
  // ===================================================================
  const SPRITE_DIR = 'assets/sprites/';
  const SPRITE_FILES = {
    core_intact: 'buildings/core_intact', core_cracked: 'buildings/core_cracked',
    core_damaged: 'buildings/core_damaged', core_ruined: 'buildings/core_ruined',
    forge: 'buildings/forge', tower_spot: 'buildings/tower_spot',
    tower_lv1: 'buildings/tower_lv1_base', tower_lv2: 'buildings/tower_lv2_base', tower_lv3: 'buildings/tower_lv3_base',
    turret_lv1: 'buildings/turret_lv1_crossbow', turret_lv2: 'buildings/turret_lv2_ballista', turret_lv3: 'buildings/turret_lv3_cannon',
    player: 'units/player_body', weapon_lv1: 'units/weapon_lv1', weapon_lv3: 'units/weapon_lv3', weapon_lv5: 'units/weapon_lv5',
    runner: 'units/runner_walk', brute: 'units/brute_walk',
    proj_arrow: 'units/projectile_arrow', proj_bolt: 'units/projectile_bolt',
    proj_cannonball: 'units/projectile_cannonball', proj_player: 'units/projectile_player',
    coin: 'items/coin', coin_spin: 'items/coin_spin',
    explosion: 'fx/explosion', muzzle: 'fx/muzzle_flash', smoke: 'fx/smoke_puff',
    grass: 'world/grass_tile', dirt: 'world/dirt_tile', cobble: 'world/cobble_tile',
    canopy1: 'world/tree_canopy_1', canopy2: 'world/tree_canopy_2', canopy3: 'world/tree_canopy_3', canopy4: 'world/tree_canopy_4',
    bush1: 'world/bush_1', bush2: 'world/bush_2', rock1: 'world/rock_1', rock2: 'world/rock_2', rock3: 'world/rock_3',
    flowers1: 'world/flowers_1', flowers2: 'world/flowers_2',
    barrel: 'world/barrel', crate: 'world/crate', haystack: 'world/haystack', torch: 'world/torch_flame',
    icon_skull: 'ui/icon_skull', icon_house: 'ui/icon_house', icon_hammer: 'ui/icon_hammer',
    icon_sun: 'ui/icon_sun', icon_moon: 'ui/icon_moon',
  };
  // frame counts of the horizontal strips (frames are square unless noted)
  const SPRITE_FRAMES = { runner: 4, brute: 4, coin_spin: 5, explosion: 5, torch: 4 };
  const SPR = {};

  function loadSprites(onDone) {
    const names = Object.keys(SPRITE_FILES);
    let left = names.length;
    const settle = () => { if (--left === 0) onDone(); };
    for (const name of names) {
      const img = new Image();
      img.onload = () => { SPR[name] = img; settle(); };
      img.onerror = settle;   // missing file: the procedural drawing stays
      img.src = `${SPRITE_DIR}${SPRITE_FILES[name]}.png`;
    }
  }

  // Draw frame i of sprite `name` at (x, y). ax/ay = anchor (0..1) inside the frame,
  // size = displayed height in logical px (default: half the file height).
  function drawSpr(c, name, x, y, o = {}) {
    const img = SPR[name];
    if (!img) return false;
    const n = SPRITE_FRAMES[name] || 1;
    const fw = img.width / n, fh = img.height;
    const s = o.size ? o.size / fh : 0.5;
    const w = fw * s, h = fh * s;
    const i = ((o.frame || 0) % n + n) % n;
    const src = o.tint ? tinted(name, o.tint) : img;
    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    if (o.flip) c.scale(-1, 1);
    c.drawImage(src, i * fw, 0, fw, fh, -w * (o.ax ?? 0.5), -h * (o.ay ?? 0.5), w, h);
    c.restore();
    return true;
  }

  // Solid-colour silhouette of a sprite (hit flashes), cached per colour.
  const tintCache = {};
  function tinted(name, color) {
    const key = name + color;
    if (tintCache[key]) return tintCache[key];
    const img = SPR[name];
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, cv.width, cv.height);
    return (tintCache[key] = cv);
  }

  // Repeating texture at its in-game scale (half the file size).
  function spritePattern(c, name) {
    const img = SPR[name];
    if (!img) return null;
    const p = c.createPattern(img, 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix().scale(0.5));
    return p;
  }

  // ===================================================================
  // Input
  // ===================================================================
  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2, down: false, consumed: false, inside: false };

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyR' && !e.repeat && state === 'playing' && G && !G.paused) interact(G.core);
    if (e.code === 'KeyF' && !e.repeat && state === 'playing' && G && !G.paused) interact(G.forge);
    if (e.code === 'KeyT' && !e.repeat && state === 'playing' && G && !G.paused) buildNearestTower();
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) {
      e.preventDefault();
      if (state === 'menu' || state === 'won' || state === 'lost') startGame();
      else if (state === 'playing') setPaused(!G.paused);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
    if (state === 'playing' && G && !G.paused) setPaused(true);   // auto-pause when the window loses focus
  });

  function updateMousePos(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * W / r.width;
    mouse.y = (e.clientY - r.top) * H / r.height;
  }
  window.addEventListener('mousemove', updateMousePos);
  canvas.addEventListener('mouseenter', () => { mouse.inside = true; });
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (G && G.paused) return;
    updateMousePos(e);
    mouse.inside = true;
    mouse.down = true;
    mouse.consumed = false;
    if (state === 'playing') {
      const obj = objectAt(mouse.x, mouse.y);
      if (obj) { mouse.consumed = true; interact(obj); }  // clicking an object never fires
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) { mouse.down = false; mouse.consumed = false; }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ===================================================================
  // Game state
  // ===================================================================
  let state = 'menu';   // menu | playing | ending | won | lost
  let G = null;

  function newGame() {
    G = {
      t: 0,
      gold: CONFIG.startGold,
      goldEarned: 0, kills: 0, towersBuilt: 0,
      player: { x: 640, y: 620, angle: -Math.PI / 2, cooldown: 0, recoil: 0, flash: 0 },
      core: { kind: 'core', id: 'core', x: 640, y: 330, w: 104, h: 92, hp: CONFIG.core.maxHp, flash: 0, pulse: 0, shake: 0 },
      forge: { kind: 'forge', id: 'forge', x: 640, y: 482, w: 88, h: 62, level: 1, pulse: 0, shake: 0 },
      spots: SPOT_POSITIONS.map(([x, y], i) => ({
        kind: 'spot', id: 'spot' + i, x, y, level: 0, cooldown: 0, angle: -Math.PI / 2,
        pulse: 0, shake: 0, showRange: 0, recoil: 0, build: 1, landed: true,
      })),
      enemies: [], bullets: [], coins: [], particles: [], smoke: [], texts: [], rings: [],
      decals: [], dying: [], flyCoins: [], booms: [],
      spawnTimer: 1.2, packTimer: 0, banner: null,
      shake: 0, hitStop: 0, goldBump: 0,
      emit: { forge: 0, core: 0, fire: 0, fw: 0 },
      hint: { text: '', color: '#fff', a: 0 },
      ending: null,
      paused: false,
    };
  }

  function setPaused(p) {
    if (!G || state !== 'playing') return;
    G.paused = p;
    mouse.down = false;
    wrap.classList.toggle('playing', !p);   // show the system cursor while paused
  }

  function allObjects() { return [G.core, G.forge, ...G.spots]; }

  // The empty tower spot the T key builds on: the one nearest to the hero.
  function nearestEmptySpot() {
    let best = null, bestD = Infinity;
    for (const s of G.spots) {
      if (s.level !== 0) continue;
      const d = dist2(s.x, s.y, G.player.x, G.player.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function buildNearestTower() {
    const s = nearestEmptySpot();
    if (s) interact(s);
    else addText(G.player.x, G.player.y - 34, 'All tower spots are built', PAL.cream, 16, 'tkey');
  }

  function objectAt(x, y) {
    for (const s of G.spots) {
      if (dist2(x, y, s.x, s.y) <= 32 * 32) return s;
    }
    const c = G.core;
    if (Math.abs(x - c.x) <= 60 && y >= c.y - 62 && y <= c.y + 50) return c;
    const f = G.forge;
    if (Math.abs(x - f.x) <= 50 && y >= f.y - 52 && y <= f.y + 34) return f;
    return null;
  }

  function objectTop(o) {
    if (o.kind === 'spot') return o.y - 36 - (o.level === 3 ? 6 : 0);
    if (o.kind === 'core') return o.y - 94;
    return o.y - 62;
  }
  // where feedback messages for an object appear (never over a price tag)
  function messageAnchor(o) {
    if (o.kind === 'spot') return { x: o.x, y: o.y + 50 };
    if (o.kind === 'core') return { x: o.x + 150, y: o.y - 6 };
    return { x: o.x, y: o.y + 82 };
  }

  // ===================================================================
  // Upgrades (in-world clicks)
  // ===================================================================
  function getAction(o) {
    if (o.kind === 'spot') {
      if (o.level === 0) return { cost: CONFIG.tower.buildCost, tag: 'Build' };
      if (o.level < 3) return { cost: CONFIG.tower.upgradeCosts[o.level - 1], tag: 'Up' };
      return null;
    }
    if (o.kind === 'forge') {
      if (o.level - 1 < CONFIG.forgeCosts.length) return { cost: CONFIG.forgeCosts[o.level - 1], tag: 'F · Up' };
      return null;
    }
    if (o.kind === 'core') {
      if (o.hp < CONFIG.core.maxHp) return { cost: CONFIG.core.repairCost, tag: 'R · Repair' };
      return null;
    }
    return null;
  }

  function interact(o) {
    const a = getAction(o);
    const m = messageAnchor(o);
    if (!a) {
      addText(m.x, m.y, o.kind === 'core' ? 'Already at full HP' : 'Max level', PAL.cream, 16, o.id);
      return;
    }
    if (G.gold < a.cost) {
      addText(m.x, m.y, `Need ${a.cost - G.gold} more gold`, PAL.danger, 16, o.id);
      o.shake = 0.3;
      return;
    }
    G.gold -= a.cost;
    addText(o.x, objectTop(o) - 18, `-${a.cost}`, PAL.gold, 22, o.id + 'cost');
    o.pulse = 1;

    if (o.kind === 'spot') {
      o.level++;
      o.build = 0;
      o.landed = false;
      o.showRange = 2.4;
      if (o.level === 1) { G.towersBuilt++; addText(m.x, m.y, 'Tower built!', PAL.info, 18, o.id); }
      else addText(m.x, m.y, `Tower level ${o.level}!`, PAL.info, 18, o.id);
    } else if (o.kind === 'forge') {
      o.level++;
      addText(m.x, m.y, `Weapon level ${o.level}!`, '#ffb36b', 18, o.id);
      addRing(o.x, o.y, 90, '#ff9a3c');
      burst(o.x - 4, o.y + 10, ['#ffd27a', '#ff9a3c', '#fff1c0'], 26, 260, { glow: '255,170,70', grav: 260, size: [1.5, 3], life: [0.35, 0.8], shape: 'spark' });
      G.shake = Math.max(G.shake, 3);
    } else if (o.kind === 'core') {
      const before = o.hp;
      o.hp = Math.min(CONFIG.core.maxHp, o.hp + CONFIG.core.repairAmount);
      addText(m.x, m.y, `+${Math.round(o.hp - before)} HP`, PAL.heal, 20, o.id);
      addRing(o.x, o.y, 110, PAL.heal);
      burst(o.x, o.y, [PAL.heal, '#ffffff'], 16, 120, { shape: 'plus', size: [3, 5], life: [0.6, 1], up: 60, drag: 0.94 });
    }
  }

  // ===================================================================
  // Effects
  // ===================================================================
  function addText(x, y, text, color, size = 16, key = null) {
    if (key) {
      const ex = G.texts.find((t) => t.key === key);
      if (ex) { Object.assign(ex, { x, y, text, color, size, life: 1.2, age: 0 }); return; }
    }
    G.texts.push({ x, y, text, color, size, key, life: 1.2, maxLife: 1.2, age: 0 });
  }
  function addRing(x, y, maxR, color) {
    G.rings.push({ x, y, maxR, color, life: 0.5, maxLife: 0.5 });
  }
  function burst(x, y, colors, n, speed, o = {}) {
    const cols = Array.isArray(colors) ? colors : [colors];
    const [s0, s1] = o.size || [2, 4];
    const [l0, l1] = o.life || [0.25, 0.55];
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(speed * 0.3, speed);
      const life = rand(l0, l1);
      G.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 0),
        life, maxLife: life, color: cols[i % cols.length], size: rand(s0, s1),
        grav: o.grav || 0, drag: o.drag ?? 0.9, glow: o.glow || null, shape: o.shape || 'dot',
      });
    }
    if (G.particles.length > 700) G.particles.splice(0, G.particles.length - 700);
  }
  function puff(x, y, o = {}) {
    const life = o.life ?? rand(1.6, 2.4);
    G.smoke.push({
      x, y, vx: o.vx ?? rand(-6, 6) + 9, vy: o.vy ?? rand(-30, -20),
      size: o.size ?? rand(4, 6), grow: o.grow ?? 8, life, maxLife: life,
      rgb: o.rgb ?? '150,145,140', alpha: o.alpha ?? 0.35,
    });
    if (G.smoke.length > 180) G.smoke.splice(0, G.smoke.length - 180);
  }
  function addShake(v) { G.shake = Math.min(14, Math.max(G.shake, v * (REDUCED_MOTION ? 0.25 : 1))); }

  // ===================================================================
  // Spawning — continuous, no waves
  // ===================================================================
  function edgePoint() {
    const m = 30;
    switch (randInt(0, 3)) {
      case 0: return { x: rand(0, W), y: -m };
      case 1: return { x: W + m, y: rand(0, H) };
      case 2: return { x: rand(0, W), y: H + m };
      default: return { x: -m, y: rand(0, H) };
    }
  }

  function spawnEnemy(type, pos) {
    const def = CONFIG.enemies[type];
    const hpMult = 1 + G.t / CONFIG.spawn.hpScaleSeconds;
    const p = pos || edgePoint();
    const hp = def.hp * hpMult;
    G.enemies.push({
      type, x: p.x, y: p.y, r: def.radius,
      hp, maxHp: hp,
      speed: def.speed * rand(0.92, 1.08),
      damage: def.damage, attackInterval: def.attackInterval, attackTimer: 0,
      gold: def.gold, coins: def.coins,
      flash: 0, lunge: 0, dead: false, wobble: rand(0, TAU),
    });
  }

  function updateSpawner(dt) {
    const S = CONFIG.spawn;
    const f = Math.pow(clamp(G.t / CONFIG.gameDuration, 0, 1), S.rampPower);
    const bruteCap = Math.round(lerp(S.bruteCapStart, S.bruteCapEnd, f));
    let brutes = 0;
    for (const e of G.enemies) if (e.type === 'brute') brutes++;

    G.spawnTimer -= dt;
    while (G.spawnTimer <= 0) {
      const count = Math.random() < S.doubleSpawnMax * f * f ? 2 : 1;
      for (let i = 0; i < count; i++) {
        let type = 'runner';
        if (G.t >= S.bruteStartTime) {
          const chance = lerp(S.bruteChanceStart, S.bruteChanceEnd, f);
          if (brutes < bruteCap && Math.random() < chance) { type = 'brute'; brutes++; }
        }
        spawnEnemy(type);
      }
      G.spawnTimer += lerp(S.startInterval, S.endInterval, f) * rand(0.75, 1.25);
    }

    if (G.t >= S.packStartTime) {
      G.packTimer -= dt;
      if (G.packTimer <= 0) {
        G.packTimer += S.packInterval;
        const p = edgePoint();
        const n = randInt(S.packMin, S.packMax);
        for (let i = 0; i < n; i++) spawnEnemy('runner', { x: p.x + rand(-40, 40), y: p.y + rand(-40, 40) });
        G.banner = { text: 'A pack of runners is coming!', life: 2.5 };
      }
    }

    if (G.t >= S.bruteStartTime && G.t - dt < S.bruteStartTime) {
      G.banner = { text: 'Brutes are coming! Slow but tough', life: 3 };
    }
  }

  // ===================================================================
  // Update
  // ===================================================================
  function update(dt) {
    G.t += dt;
    if (G.t >= CONFIG.gameDuration) { G.t = CONFIG.gameDuration; beginEnding(true); return; }

    updatePlayer(dt);
    updateSpawner(dt);
    updateEnemies(dt);
    updateTowers(dt);
    updateBullets(dt);
    updateCoins(dt);
    updateFx(dt);

    if (G.core.hp <= 0) { G.core.hp = 0; beginEnding(false); }
  }

  function updatePlayer(dt) {
    const p = G.player, r = CONFIG.player.radius;
    let dx = 0, dy = 0;
    if (keys.has('ArrowUp')) dy -= 1;
    if (keys.has('ArrowDown')) dy += 1;
    if (keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('ArrowRight')) dx += 1;
    const len = Math.hypot(dx, dy);
    if (len) {
      p.x += dx / len * CONFIG.player.speed * dt;
      p.y += dy / len * CONFIG.player.speed * dt;
    }
    p.x = clamp(p.x, r, W - r);
    p.y = clamp(p.y, r + 16, H - r);
    // the hero always faces the town core, so shots fly at the enemies attacking it
    const cdx = G.core.x - p.x, cdy = G.core.y - p.y;
    if (cdx * cdx + cdy * cdy > 4) p.angle = Math.atan2(cdy, cdx);
    p.recoil = Math.max(0, p.recoil - dt * 8);
    p.flash = Math.max(0, p.flash - dt);

    p.cooldown = Math.max(0, p.cooldown - dt);
    const firing = (mouse.down && !mouse.consumed) || keys.has('Space');
    if (firing && p.cooldown <= 0) {
      const ws = weaponStats(G.forge.level);
      const Wp = CONFIG.weapon;
      const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
      G.bullets.push({
        x: p.x + ca * 28, y: p.y + sa * 28,
        vx: ca * Wp.bulletSpeed, vy: sa * Wp.bulletSpeed,
        r: Wp.bulletRadius + Math.min(3, (G.forge.level - 1) * 0.5),
        dmg: ws.dmg, life: Wp.bulletLife, target: null, speed: Wp.bulletSpeed,
        color: G.forge.level >= 4 ? '#ffb347' : '#fff3a8', glow: G.forge.level >= 4 ? '255,170,70' : '255,225,140',
        fromPlayer: true,
      });
      p.cooldown = 1 / ws.rate;
      p.recoil = 1;
      p.flash = 0.05;
      addShake(1.1);
    }
  }

  function updateEnemies(dt) {
    const core = G.core, coreR = CONFIG.core.radius;
    for (const e of G.enemies) {
      const dx = core.x - e.x, dy = core.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.flash = Math.max(0, e.flash - dt);
      e.lunge = Math.max(0, e.lunge - dt);
      if (d > coreR + e.r) {
        e.wobble += dt * (e.type === 'runner' ? 16 : 7);
        e.x += dx / d * e.speed * dt;
        e.y += dy / d * e.speed * dt;
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackInterval;
          core.hp -= e.damage;
          core.flash = 0.15;
          e.lunge = 0.15;
          addShake(e.type === 'brute' ? 5 : 1.8);
          burst(e.x + dx / d * e.r, e.y + dy / d * e.r, ['#ff6a4a', '#ffd0a0', '#8a5a3a'], 6, 130);
        }
      }
    }
    // light separation so enemies don't stack on one pixel
    const list = G.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const min = a.r + b.r;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < min * min) {
          const d = Math.sqrt(d2), push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  }

  function updateTowers(dt) {
    const T = CONFIG.tower, core = G.core;
    for (const s of G.spots) {
      s.showRange = Math.max(0, s.showRange - dt);
      s.recoil = Math.max(0, s.recoil - dt * 6);
      if (s.level === 0 || s.build < 1) continue;
      s.cooldown = Math.max(0, s.cooldown - dt);
      const range = T.range[s.level - 1];
      let target = null, best = Infinity;
      for (const e of G.enemies) {
        if (e.dead) continue;
        const rr2 = range + e.r;
        if (dist2(s.x, s.y, e.x, e.y) <= rr2 * rr2) {
          const dc = dist2(e.x, e.y, core.x, core.y);
          if (dc < best) { best = dc; target = e; }
        }
      }
      if (target) {
        s.angle = Math.atan2(target.y - s.y, target.x - s.x);
        if (s.cooldown <= 0) {
          const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
          const tip = 22 + s.level * 4;
          G.bullets.push({
            x: s.x + ca * tip, y: s.y + sa * tip,
            vx: ca * T.projectileSpeed, vy: sa * T.projectileSpeed,
            r: 3.5 + s.level, dmg: T.damage[s.level - 1], life: 1.5,
            target, speed: T.projectileSpeed,
            color: ['#bfeaff', '#a8ffcb', '#ffe680'][s.level - 1],
            glow: ['140,210,255', '120,255,170', '255,220,110'][s.level - 1],
            fromPlayer: false, level: s.level,
          });
          s.cooldown = 1 / T.rate[s.level - 1];
          s.recoil = 1;
          puff(s.x + ca * tip, s.y + sa * tip, { vx: ca * 20, vy: sa * 20 - 10, size: 3, grow: 10, life: 0.5, alpha: 0.3, rgb: '230,225,215' });
        }
      }
    }
  }

  function damageEnemy(e, dmg, b) {
    e.hp -= dmg;
    e.flash = 0.08;
    if (b) {
      const k = e.type === 'brute' ? 1.5 : 4;
      e.x += b.vx / b.speed * k;
      e.y += b.vy / b.speed * k;
    }
    burst(e.x, e.y, ['#ffffff', '#ffe9c0'], 3, 150, { size: [1.5, 3] });
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      G.kills++;
      const brute = e.type === 'brute';
      const cols = brute ? PAL.brute : PAL.runner;
      G.dying.push({ type: e.type, x: e.x, y: e.y, r: e.r, t: 0 });
      burst(e.x, e.y, [cols[0], cols[1], '#ffffff', cols[2]], brute ? 22 : 12, brute ? 260 : 200, { size: [2, brute ? 5 : 4] });
      G.decals.push({
        x: e.x, y: e.y, r: e.r * 1.1, rgb: brute ? '60,20,75' : '95,30,22', life: 5, maxLife: 5,
        dots: [0, 1, 2].map(() => ({ a: rand(0, TAU), d: rand(0.9, 1.5), s: rand(0.18, 0.32) })),
      });
      if (G.decals.length > 70) G.decals.shift();
      addShake(brute ? 5 : 1.6);
      if (brute) G.hitStop = Math.max(G.hitStop, 0.045);
      const per = e.gold / e.coins;
      for (let i = 0; i < e.coins; i++) {
        G.coins.push({
          x: e.x, y: e.y, vx: rand(-110, 110), vy: rand(-110, 110),
          value: per, life: CONFIG.coin.life, bob: rand(0, 6),
        });
      }
    }
  }

  function updateBullets(dt) {
    for (const b of G.bullets) {
      if (b.target) {
        if (b.target.dead) b.target = null;
        else {
          const a = Math.atan2(b.target.y - b.y, b.target.x - b.x);
          b.vx = Math.cos(a) * b.speed;
          b.vy = Math.sin(a) * b.speed;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) b.life = 0;
      if (b.life <= 0) continue;
      for (const e of G.enemies) {
        if (e.dead) continue;
        const rr2 = e.r + b.r;
        if (dist2(b.x, b.y, e.x, e.y) <= rr2 * rr2) {
          damageEnemy(e, b.dmg, b);
          if (b.level === 3) G.booms.push({ x: b.x, y: b.y, t: 0 });
          b.life = 0;
          break;
        }
      }
    }
    G.bullets = G.bullets.filter((b) => b.life > 0);
    G.enemies = G.enemies.filter((e) => !e.dead);
  }

  function collectCoin(c) {
    G.gold += c.value;
    G.goldEarned += c.value;
    G.flyCoins.push({ x0: c.x, y0: c.y, t: 0 });
  }

  function updateCoins(dt) {
    const C = CONFIG.coin, p = G.player;
    const fr = Math.exp(-5 * dt);
    for (const c of G.coins) {
      c.vx *= fr; c.vy *= fr;
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.x = clamp(c.x, 8, W - 8);
      c.y = clamp(c.y, TOP_SAFE, H - 8);
      c.life -= dt;
      c.bob += dt * 5;
      const d = Math.sqrt(dist2(c.x, c.y, p.x, p.y));
      if (d < C.pickupRadius) {
        c.life = 0;
        collectCoin(c);
        addText(c.x, c.y - 12, `+${c.value}`, PAL.gold, 16);
      } else if (d < C.magnetRadius) {
        const s = C.magnetSpeed * (1 + (1 - d / C.magnetRadius)) * dt;
        c.x += (p.x - c.x) / d * s;
        c.y += (p.y - c.y) / d * s;
      }
    }
    G.coins = G.coins.filter((c) => c.life > 0);
  }

  function updateFx(dt) {
    for (const pt of G.particles) {
      const dr = Math.pow(pt.drag, dt * 60);
      pt.vx *= dr; pt.vy *= dr;
      pt.vy += pt.grav * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    G.particles = G.particles.filter((pt) => pt.life > 0);
    for (const s of G.smoke) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.size += s.grow * dt;
      s.life -= dt;
    }
    G.smoke = G.smoke.filter((s) => s.life > 0);
    for (const t of G.texts) { t.y -= 34 * dt; t.life -= dt; t.age += dt; }
    G.texts = G.texts.filter((t) => t.life > 0);
    for (const r of G.rings) r.life -= dt;
    G.rings = G.rings.filter((r) => r.life > 0);
    for (const d of G.decals) d.life -= dt;
    G.decals = G.decals.filter((d) => d.life > 0);
    for (const bm of G.booms) bm.t += dt;
    G.booms = G.booms.filter((bm) => bm.t < 0.4);
    for (const d of G.dying) d.t += dt;
    G.dying = G.dying.filter((d) => d.t < 0.18);
    for (const f of G.flyCoins) {
      f.t += dt / 0.55;
      if (f.t >= 1) G.goldBump = 1;
    }
    G.flyCoins = G.flyCoins.filter((f) => f.t < 1);

    for (const o of allObjects()) {
      o.pulse = Math.max(0, o.pulse - dt * 2.5);
      o.shake = Math.max(0, o.shake - dt);
    }
    for (const s of G.spots) {
      if (s.build < 1) {
        s.build = Math.min(1, s.build + dt / 0.45);
        if (!s.landed && s.build >= 0.6) {
          s.landed = true;
          burst(s.x, s.y + 8, ['#c9ad7c', '#a68a5c', '#e3d1a8'], 18, 160, { size: [2.5, 5], life: [0.35, 0.7], drag: 0.86 });
          addRing(s.x, s.y, CONFIG.tower.range[s.level - 1], PAL.info);
          addShake(4);
        }
      }
    }
    G.core.flash = Math.max(0, G.core.flash - dt);
    G.shake *= Math.exp(-12 * dt);
    G.goldBump = Math.max(0, G.goldBump - dt * 5);
    if (G.banner) { G.banner.life -= dt; if (G.banner.life <= 0) G.banner = null; }

    // ambient emitters: forge chimney, core smoke and fire when damaged
    const E = G.emit, f = G.forge, c = G.core;
    E.forge -= dt;
    if (E.forge <= 0) { E.forge = 0.32; puff(f.x + 26, f.y - 52); }
    const hpFrac = c.hp / CONFIG.core.maxHp;
    if (hpFrac < 0.5) {
      E.core -= dt;
      if (E.core <= 0) {
        E.core = lerp(0.1, 0.35, hpFrac / 0.5);
        puff(c.x + rand(-34, 34), c.y - rand(20, 40), { rgb: '70,62,58', alpha: 0.45, size: rand(5, 8), grow: 12 });
      }
    }
    if (hpFrac < 0.33) {
      E.fire -= dt;
      if (E.fire <= 0) {
        E.fire = 0.05;
        const fx = c.x + rand(-38, 38), fy = c.y - rand(14, 36);
        G.particles.push({ x: fx, y: fy, vx: rand(-12, 12), vy: rand(-70, -40), life: rand(0.35, 0.6), maxLife: 0.6,
          color: Math.random() < 0.5 ? '#ffb347' : '#ff6a2a', size: rand(3, 6), grav: 0, drag: 0.97, glow: '255,140,50', shape: 'dot' });
      }
    }
  }

  function updateHint(dt) {
    const h = currentHint();
    const hint = G.hint;
    if (h && h.text === hint.text) hint.a = Math.min(1, hint.a + dt * 6);
    else if (hint.a > 0) hint.a = Math.max(0, hint.a - dt * 8);
    else if (h) { hint.text = h.text; hint.color = h.color; }
  }

  // ===================================================================
  // Ending sequence (slow-mo collapse or nightfall celebration)
  // ===================================================================
  function beginEnding(won) {
    if (state !== 'playing') return;
    state = 'ending';
    mouse.down = false;
    G.ending = { won, t: 0 };
    wrap.classList.remove('playing');
    if (won) {
      for (const e of G.enemies) {
        G.dying.push({ type: e.type, x: e.x, y: e.y, r: e.r, t: 0 });
        burst(e.x, e.y, ['#ffffff', '#ffe9a0'], 6, 160);
      }
      G.enemies = [];
      G.bullets = [];
      for (const c of G.coins) collectCoin(c);
      G.coins = [];
      G.banner = { text: 'Nightfall! The village survived!', life: 4 };
    } else {
      addShake(14);
      G.hitStop = 0.12;
      burst(G.core.x, G.core.y, ['#ff8a4a', '#ffd27a', '#5a4a40'], 40, 320, { size: [3, 6], life: [0.5, 1.1], glow: '255,140,60' });
      G.banner = { text: 'The town core has fallen...', life: 4 };
    }
  }

  function firework(x, y) {
    const sets = ['255,210,90', '255,120,90', '140,220,255', '190,140,255', '140,255,170'];
    const rgb = sets[randInt(0, sets.length - 1)];
    burst(x, y, [`rgb(${rgb})`, '#ffffff'], 34, 240, { glow: rgb, grav: 70, size: [2, 3.5], life: [0.9, 1.5], drag: 0.95 });
    addRing(x, y, 70, `rgb(${rgb})`);
  }

  function updateEnding(dt) {
    const E = G.ending;
    E.t += dt;
    if (E.won) {
      G.emit.fw -= dt;
      if (G.emit.fw <= 0) { G.emit.fw = 0.28; firework(rand(400, 880), rand(110, 280)); }
      updateFx(dt);
      if (E.t >= 3) finishEnding();
    } else {
      const sdt = dt * 0.3;
      updateEnemies(sdt);
      updateBullets(sdt);
      updateFx(sdt);
      G.emit.core -= dt;
      if (G.emit.core <= 0) {
        G.emit.core = 0.05;
        puff(G.core.x + rand(-50, 50), G.core.y - rand(0, 40), { rgb: '50,45,42', alpha: 0.55, size: rand(8, 14), grow: 22, vy: rand(-50, -25), life: 2.5 });
      }
      if (E.t >= 2.4) finishEnding();
    }
  }

  // ===================================================================
  // World pre-render (background + foreground canopies)
  // ===================================================================
  const BG_M = 24;   // margin so screen shake never shows an edge
  const bgCanvas = document.createElement('canvas');
  const fgCanvas = document.createElement('canvas');
  const vignetteCanvas = document.createElement('canvas');
  const dangerCanvas = document.createElement('canvas');
  let TREES = [], TORCHES = [];

  function buildWorld() {
    const rnd = mulberry32(1337);
    const R = (a, b) => a + rnd() * (b - a);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const inTown = (x, y, pad = 0) => ((x - TOWN.x) / (TOWN.rx + pad)) ** 2 + ((y - TOWN.y) / (TOWN.ry + pad)) ** 2 < 1;
    const onRoad = (x, y, pad = 30) => (Math.abs(x - TOWN.x) < pad && !inTown(x, y)) || (Math.abs(y - TOWN.y) < pad && !inTown(x, y));

    for (const cv of [bgCanvas, fgCanvas]) {
      cv.width = (W + BG_M * 2) * DPR;
      cv.height = (H + BG_M * 2) * DPR;
    }
    const b = bgCanvas.getContext('2d');
    const f = fgCanvas.getContext('2d');
    for (const c of [b, f]) c.setTransform(DPR, 0, 0, DPR, BG_M * DPR, BG_M * DPR);
    f.clearRect(-BG_M, -BG_M, W + BG_M * 2, H + BG_M * 2);

    // --- grass base with soft meadow light
    const gg = b.createLinearGradient(0, 0, W, H);
    gg.addColorStop(0, '#5a8c41');
    gg.addColorStop(1, '#4a7936');
    b.fillStyle = spritePattern(b, 'grass') || gg;
    b.fillRect(-BG_M, -BG_M, W + BG_M * 2, H + BG_M * 2);
    for (let i = 0; i < 8; i++) {
      const x = R(0, W), y = R(0, H), r = R(180, 380);
      const light = rnd() < 0.5;
      const g = b.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, light ? 'rgba(150,195,95,0.16)' : 'rgba(30,60,25,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = g;
      b.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // --- dirt roads from each edge to the gates
    const gates = [
      { x: TOWN.x + TOWN.rx, y: TOWN.y, th: 0, ex: W + BG_M + 10, ey: TOWN.y },
      { x: TOWN.x, y: TOWN.y + TOWN.ry, th: Math.PI / 2, ex: TOWN.x, ey: H + BG_M + 10 },
      { x: TOWN.x - TOWN.rx, y: TOWN.y, th: Math.PI, ex: -BG_M - 10, ey: TOWN.y },
      { x: TOWN.x, y: TOWN.y - TOWN.ry, th: Math.PI * 1.5, ex: TOWN.x, ey: -BG_M - 10 },
    ];
    b.lineCap = 'round';
    for (const g of gates) {
      b.strokeStyle = '#86693f'; b.lineWidth = 54;
      b.beginPath(); b.moveTo(g.ex, g.ey); b.lineTo(g.x, g.y); b.stroke();
      b.strokeStyle = spritePattern(b, 'dirt') || '#b39562'; b.lineWidth = 46;
      b.beginPath(); b.moveTo(g.ex, g.ey); b.lineTo(g.x, g.y); b.stroke();
      // wheel ruts
      const vx = g.x - g.ex, vy = g.y - g.ey, len = Math.hypot(vx, vy);
      const nx = -vy / len, ny = vx / len;
      b.strokeStyle = 'rgba(110,85,50,0.35)'; b.lineWidth = 3;
      for (const side of [-1, 1]) {
        b.beginPath();
        b.moveTo(g.ex + nx * 9 * side, g.ey + ny * 9 * side);
        b.lineTo(g.x + nx * 9 * side, g.y + ny * 9 * side);
        b.stroke();
      }
    }

    // --- grass tufts (sparse, low contrast)
    for (let i = 0; i < 170; i++) {
      const x = R(-10, W + 10), y = R(-10, H + 10);
      if (inTown(x, y, 18) || onRoad(x, y, 34)) continue;
      b.strokeStyle = rnd() < 0.5 ? 'rgba(38,78,28,0.45)' : 'rgba(150,200,105,0.35)';
      b.lineWidth = 1.6;
      b.beginPath();
      for (let k = -1; k <= 1; k++) { b.moveTo(x + k * 3, y); b.lineTo(x + k * 4 + R(-1, 1), y - R(5, 9)); }
      if (!SPR.grass) b.stroke();
    }
    // flower patches
    for (let i = 0; i < 16; i++) {
      const x = R(30, W - 30), y = R(70, H - 30);
      if (inTown(x, y, 30) || onRoad(x, y, 40)) continue;
      const col = pick(['#f4e3a1', '#f29bb0', '#ffffff', '#c9a7f0', '#ffcf7a']);
      if (drawSpr(b, i % 2 ? 'flowers2' : 'flowers1', x, y, { ay: 0.75 })) continue;
      for (let k = 0; k < 7; k++) {
        const fx = x + R(-14, 14), fy = y + R(-9, 9);
        b.fillStyle = 'rgba(40,70,30,0.35)'; circle(b, fx + 1, fy + 1.5, 2.4); b.fill();
        b.fillStyle = col; circle(b, fx, fy, 2.2); b.fill();
        b.fillStyle = '#f3c74a'; circle(b, fx, fy, 0.9); b.fill();
      }
    }
    // rocks
    for (let i = 0; i < 12; i++) {
      const x = R(30, W - 30), y = R(80, H - 30);
      if (inTown(x, y, 30) || onRoad(x, y, 44)) continue;
      const r = R(7, 15);
      b.fillStyle = 'rgba(25,35,15,0.3)'; ellipse(b, x + 3, y + r * 0.5, r * 1.1, r * 0.55); b.fill();
      if (drawSpr(b, 'rock' + (i % 3 + 1), x, y, { size: r * 2.1, ay: 0.6 })) continue;
      b.fillStyle = '#8f8a80'; ellipse(b, x, y, r, r * 0.78); b.fill();
      b.fillStyle = '#b6b1a6'; ellipse(b, x - r * 0.25, y - r * 0.25, r * 0.55, r * 0.38); b.fill();
      b.strokeStyle = 'rgba(45,35,25,0.55)'; b.lineWidth = 1.5; ellipse(b, x, y, r, r * 0.78); b.stroke();
    }
    // bushes
    for (let i = 0; i < 12; i++) {
      const x = R(40, W - 40), y = R(90, H - 40);
      if (inTown(x, y, 36) || onRoad(x, y, 48)) continue;
      const r = R(9, 14);
      b.fillStyle = 'rgba(20,40,15,0.3)'; ellipse(b, x + 4, y + r * 0.7, r * 1.5, r * 0.6); b.fill();
      if (drawSpr(b, i % 2 ? 'bush2' : 'bush1', x, y, { size: r * 2.6, ay: 0.6 })) continue;
      const blobs = [[-r * 0.6, 0], [r * 0.6, 0], [0, -r * 0.4]];
      b.fillStyle = '#2c5426';
      for (const [ox, oy] of blobs) { circle(b, x + ox, y + oy, r + 1.5); b.fill(); }
      b.fillStyle = '#3f7434';
      for (const [ox, oy] of blobs) { circle(b, x + ox, y + oy, r); b.fill(); }
      b.fillStyle = '#5d9748';
      for (const [ox, oy] of blobs) { circle(b, x + ox - r * 0.3, y + oy - r * 0.35, r * 0.4); b.fill(); }
    }

    // --- town ground
    b.save();
    ellipse(b, TOWN.x, TOWN.y, TOWN.rx, TOWN.ry);
    const tg = b.createRadialGradient(TOWN.x, TOWN.y - 30, 40, TOWN.x, TOWN.y, TOWN.rx);
    tg.addColorStop(0, '#caab78');
    tg.addColorStop(1, '#a3875a');
    b.fillStyle = tg;
    b.fill();
    const dirt = spritePattern(b, 'dirt');
    if (dirt) { b.globalAlpha = 0.85; b.fillStyle = dirt; b.fill(); b.globalAlpha = 1; }
    b.clip();
    // inner shadow along the palisade
    for (let i = 0; i < 7; i++) {
      b.strokeStyle = 'rgba(70,45,20,0.07)';
      b.lineWidth = 6 + i * 9;
      ellipse(b, TOWN.x, TOWN.y, TOWN.rx, TOWN.ry); b.stroke();
    }
    // inner paths from each gate to the plaza
    b.strokeStyle = 'rgba(226,202,150,0.5)';
    b.lineWidth = 36;
    b.lineCap = 'round';
    for (const g of gates) { b.beginPath(); b.moveTo(g.x, g.y); b.lineTo(640, 345); b.stroke(); }
    // pebbles
    for (let i = 0; i < 140; i++) {
      const a = R(0, TAU), d = Math.sqrt(rnd());
      const x = TOWN.x + Math.cos(a) * TOWN.rx * d, y = TOWN.y + Math.sin(a) * TOWN.ry * d;
      b.fillStyle = rnd() < 0.5 ? 'rgba(90,65,35,0.25)' : 'rgba(235,215,170,0.35)';
      circle(b, x, y, R(1.2, 3)); b.fill();
    }
    b.restore();

    // --- cobblestone plaza around the core
    const PX = 640, PY = 345, PRX = 122, PRY = 96;
    b.fillStyle = '#8f8678';
    ellipse(b, PX, PY, PRX + 4, PRY + 4); b.fill();
    b.save();
    ellipse(b, PX, PY, PRX, PRY); b.clip();
    b.fillStyle = '#a59c8d';
    b.fillRect(PX - PRX, PY - PRY, PRX * 2, PRY * 2);
    const cobble = spritePattern(b, 'cobble');
    for (let y = PY - PRY; y < PY + PRY; y += 10) {
      const off = ((y - PY) / 10) % 2 ? 6 : 0;
      for (let x = PX - PRX - off; x < PX + PRX; x += 13) {
        b.fillStyle = pick(['#b8b0a0', '#aca393', '#c3bbab', '#9e9585']);
        if (!cobble) { rr(b, x + 1, y + 1, 11, 8, 3); b.fill(); }
      }
    }
    if (cobble) { b.fillStyle = cobble; b.fillRect(PX - PRX, PY - PRY, PRX * 2, PRY * 2); }
    b.restore();
    b.strokeStyle = 'rgba(60,45,30,0.4)'; b.lineWidth = 2;
    ellipse(b, PX, PY, PRX + 3, PRY + 3); b.stroke();

    // --- palisade: rail + individual stakes, gaps at the 4 gates
    const gap = 0.12;
    const nearGate = (th) => gates.some((g) => {
      const d = Math.abs(((th - g.th) % TAU + TAU + Math.PI) % TAU - Math.PI);
      return d < gap;
    });
    const P = (th) => ({ x: TOWN.x + Math.cos(th) * TOWN.rx, y: TOWN.y + Math.sin(th) * TOWN.ry });
    b.strokeStyle = '#5a3b1f';
    b.lineWidth = 5;
    b.beginPath();
    let pen = false;
    for (let th = 0; th <= TAU + 0.001; th += 0.01) {
      const p = P(th);
      if (nearGate(th)) { pen = false; continue; }
      if (!pen) { b.moveTo(p.x, p.y); pen = true; } else b.lineTo(p.x, p.y);
    }
    b.stroke();
    const posts = [];
    const N = 116;
    for (let i = 0; i < N; i++) {
      const th = i / N * TAU;
      if (!nearGate(th)) posts.push(P(th));
    }
    posts.sort((p1, p2) => p1.y - p2.y);
    for (const p of posts) {
      b.fillStyle = 'rgba(40,25,10,0.3)'; ellipse(b, p.x + 3, p.y + 4, 6.5, 4.5); b.fill();
      b.fillStyle = PAL.wood; circle(b, p.x, p.y, 6); b.fill();
      b.fillStyle = PAL.woodLight; circle(b, p.x - 1.6, p.y - 1.8, 2.6); b.fill();
      b.strokeStyle = PAL.outline; b.lineWidth = 1.6; circle(b, p.x, p.y, 6); b.stroke();
    }
    // gate posts with torches
    TORCHES = [];
    for (const g of gates) {
      for (const side of [-1, 1]) {
        const p = P(g.th + side * (gap + 0.015));
        b.fillStyle = 'rgba(40,25,10,0.35)'; ellipse(b, p.x + 4, p.y + 5, 10, 6); b.fill();
        b.fillStyle = '#6e4a28'; circle(b, p.x, p.y, 9); b.fill();
        b.fillStyle = '#8f6438'; circle(b, p.x - 2.5, p.y - 2.5, 4); b.fill();
        b.strokeStyle = PAL.outline; b.lineWidth = 2; circle(b, p.x, p.y, 9); b.stroke();
        b.strokeStyle = '#3d3d44'; b.lineWidth = 2.5; circle(b, p.x, p.y, 6); b.stroke();
        TORCHES.push({ x: p.x, y: p.y, seed: rnd() * 10 });
      }
    }

    // --- props inside town (decorative, low contrast, never clickable-looking)
    const barrel = (x, y) => {
      b.fillStyle = 'rgba(40,25,10,0.3)'; ellipse(b, x + 3, y + 4, 9, 5); b.fill();
      if (drawSpr(b, 'barrel', x, y, { size: 19 })) return;
      b.fillStyle = '#8a5a30'; circle(b, x, y, 8); b.fill();
      b.strokeStyle = '#4a4a50'; b.lineWidth = 1.8; circle(b, x, y, 5.5); b.stroke();
      b.strokeStyle = PAL.outline; b.lineWidth = 1.5; circle(b, x, y, 8); b.stroke();
    };
    const crate = (x, y, s) => {
      b.fillStyle = 'rgba(40,25,10,0.3)'; rr(b, x - s / 2 + 3, y - s / 2 + 4, s, s, 2); b.fill();
      if (drawSpr(b, 'crate', x, y, { size: s * 1.2 })) return;
      b.fillStyle = '#a8763f'; rr(b, x - s / 2, y - s / 2, s, s, 2); b.fill();
      b.strokeStyle = '#6b4626'; b.lineWidth = 1.6;
      b.beginPath(); b.moveTo(x - s / 2 + 2, y - s / 2 + 2); b.lineTo(x + s / 2 - 2, y + s / 2 - 2);
      b.moveTo(x + s / 2 - 2, y - s / 2 + 2); b.lineTo(x - s / 2 + 2, y + s / 2 - 2); b.stroke();
      b.strokeStyle = PAL.outline; rr(b, x - s / 2, y - s / 2, s, s, 2); b.stroke();
    };
    barrel(548, 258); barrel(563, 270); barrel(545, 276);
    crate(734, 260, 16); crate(750, 272, 13);
    crate(736, 414, 15);
    // haystack
    b.fillStyle = 'rgba(40,25,10,0.3)'; ellipse(b, 552, 418, 20, 9); b.fill();
    if (!drawSpr(b, 'haystack', 548, 418, { size: 30, ay: 0.92 })) {
      b.fillStyle = '#d9b65a'; ellipse(b, 548, 412, 18, 12); b.fill();
      b.strokeStyle = 'rgba(150,110,40,0.6)'; b.lineWidth = 1.2;
      for (let i = 0; i < 9; i++) { b.beginPath(); b.moveTo(536 + i * 3, 404 + R(0, 3)); b.lineTo(538 + i * 3, 418); b.stroke(); }
      b.strokeStyle = PAL.outline; b.lineWidth = 1.5; ellipse(b, 548, 412, 18, 12); b.stroke();
    }

    // --- tree border (trunk + shadow on bg, canopy on fg so units walk under it)
    TREES = [];
    const addTree = (x, y) => { if (!onRoad(x, y, 70)) TREES.push({ x, y, r: R(26, 40) }); };
    for (let x = -10; x <= W + 10; x += R(46, 62)) { addTree(x, R(-14, 34)); addTree(x, H - R(-14, 34)); }
    for (let y = 70; y <= H - 70; y += R(48, 64)) { addTree(R(-14, 34), y); addTree(W - R(-14, 34), y); }
    for (const [cx, cy] of [[60, 70], [W - 60, 80], [70, H - 70], [W - 70, H - 64], [110, 40], [W - 120, H - 30]]) addTree(cx + R(-10, 10), cy + R(-10, 10));
    TREES.sort((t1, t2) => t1.y - t2.y);
    for (const t of TREES) {
      b.fillStyle = 'rgba(20,35,15,0.35)'; ellipse(b, t.x + t.r * 0.35, t.y + t.r * 0.45, t.r * 1.05, t.r * 0.65); b.fill();
      b.fillStyle = '#5e3d20'; circle(b, t.x, t.y + 4, 5); b.fill();
    }
    TREES.forEach((t, ti) => {
      const blobs = [];
      const n = 4 + Math.floor(rnd() * 2);
      for (let k = 0; k < n; k++) blobs.push({ ox: R(-0.35, 0.35) * t.r, oy: R(-0.35, 0.3) * t.r, r: t.r * R(0.55, 0.72) });
      if (drawSpr(f, 'canopy' + (ti % 4 + 1), t.x, t.y, { size: t.r * 2.5 })) return;
      f.fillStyle = '#1d3a1a';
      for (const bl of blobs) { circle(f, t.x + bl.ox, t.y + bl.oy, bl.r + 2.5); f.fill(); }
      f.fillStyle = '#2f5d2a';
      for (const bl of blobs) { circle(f, t.x + bl.ox, t.y + bl.oy, bl.r); f.fill(); }
      f.fillStyle = '#41783a';
      for (const bl of blobs) { circle(f, t.x + bl.ox - bl.r * 0.15, t.y + bl.oy - bl.r * 0.2, bl.r * 0.78); f.fill(); }
      f.fillStyle = '#5f9a4c';
      for (const bl of blobs) { circle(f, t.x + bl.ox - bl.r * 0.35, t.y + bl.oy - bl.r * 0.4, bl.r * 0.35); f.fill(); }
    });

    // --- vignette + danger overlays (screen space)
    for (const cv of [vignetteCanvas, dangerCanvas]) { cv.width = W; cv.height = H; }
    const v = vignetteCanvas.getContext('2d');
    let vg = v.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(20,10,0,0)');
    vg.addColorStop(1, 'rgba(20,10,0,0.5)');
    v.fillStyle = vg; v.fillRect(0, 0, W, H);
    const dg = dangerCanvas.getContext('2d');
    vg = dg.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
    vg.addColorStop(0, 'rgba(220,0,0,0)');
    vg.addColorStop(1, 'rgba(220,20,10,0.75)');
    dg.fillStyle = vg; dg.fillRect(0, 0, W, H);
  }

  // ===================================================================
  // Time of day: warm afternoon -> golden hour -> dusk -> night (win)
  // ===================================================================
  const TOD = [
    [0, [255, 248, 236]], [200, [255, 236, 206]], [330, [255, 210, 168]],
    [440, [228, 168, 152]], [520, [160, 138, 192]], [600, [104, 102, 168]],
  ];
  function timeOfDay(t) {
    let a = TOD[0], b = TOD[TOD.length - 1];
    for (let i = 0; i < TOD.length - 1; i++) {
      if (t >= TOD[i][0] && t <= TOD[i + 1][0]) { a = TOD[i]; b = TOD[i + 1]; break; }
    }
    const k = b[0] === a[0] ? 1 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    const c = a[1].map((v, i) => Math.round(lerp(v, b[1][i], k)));
    return { mul: `rgb(${c[0]},${c[1]},${c[2]})`, dusk: clamp((t - 380) / 200, 0, 1) };
  }

  // ===================================================================
  // Rendering
  // ===================================================================
  function render() {
    const now = performance.now() / 1000;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!G) return;

    let ox = 0, oy = 0;
    if (G.shake > 0.15) { ox = rand(-1, 1) * G.shake; oy = rand(-1, 1) * G.shake; }
    const playing = state === 'playing';
    const hovered = playing && !G.paused ? objectAt(mouse.x, mouse.y) : null;

    // ---------- world ----------
    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(bgCanvas, -BG_M, -BG_M, W + BG_M * 2, H + BG_M * 2);
    drawDecals();
    drawRangeRings(hovered);

    const objs = [...G.spots, G.core, G.forge].sort((a, b) => a.y - b.y);
    for (const o of objs) {
      if (o.kind === 'spot') drawSpot(o, hovered === o, now);
      else if (o.kind === 'core') drawCore(o, hovered === o, now);
      else drawForge(o, hovered === o, now);
    }
    drawTorches(now);
    for (const c of G.coins) drawCoin(c, now);
    for (const d of G.dying) drawDying(d);
    for (const e of G.enemies) drawEnemy(e);
    for (const b of G.bullets) drawBullet(b);
    for (const bm of G.booms) drawSpr(ctx, 'explosion', bm.x, bm.y, { size: 40, frame: Math.floor(bm.t / 0.08) });
    if (state !== 'menu') drawPlayer(G.player);
    drawParticles();
    drawSmoke();
    drawCanopies();
    drawLighting(now);
    ctx.restore();

    // ---------- screen overlays ----------
    ctx.drawImage(vignetteCanvas, 0, 0, W, H);
    const hpFrac = G.core.hp / CONFIG.core.maxHp;
    if (state !== 'menu' && hpFrac < 0.5) {
      ctx.globalAlpha = clamp((0.5 - hpFrac) * 1.3 * (0.75 + 0.25 * Math.sin(now * 6)), 0, 0.65);
      ctx.drawImage(dangerCanvas, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (G.ending && !G.ending.won || state === 'lost') {
      const k = state === 'lost' ? 0.85 : clamp(G.ending.t / 1.4, 0, 0.85);
      ctx.globalCompositeOperation = 'saturation';
      ctx.globalAlpha = k;
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    // ---------- world-space UI (not dimmed by lighting) ----------
    ctx.save();
    ctx.translate(ox, oy);
    for (const r of G.rings) {
      const k = 1 - r.life / r.maxLife;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * (1 - k) + 1;
      circle(ctx, r.x, r.y, r.maxR * (0.3 + 0.7 * k)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawObjectLabels();
    if (playing) for (const o of allObjects()) drawPriceTag(o, now);
    drawMuzzleFlash();
    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.life / t.maxLife * 1.6, 0, 1);
      const pop = t.age < 0.15 ? lerp(1.35, 1, t.age / 0.15) : 1;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      drawOutlinedText(t.text, 0, 0, fD(t.size), t.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // ---------- HUD ----------
    if (hovered) drawTooltip(hovered);
    drawHUD(now);
    drawFlyCoins();
    drawHint();
    drawCursor(hovered, now);
    if (G.paused) drawPauseOverlay();
  }

  function drawPauseOverlay() {
    ctx.fillStyle = 'rgba(12,8,4,0.55)';
    ctx.fillRect(0, 0, W, H);
    const w = 420, h = 150, x = W / 2 - w / 2, y = H / 2 - h / 2;
    pill(x, y, w, h, 18);
    drawOutlinedText('Paused', W / 2, y + 58, fD(48), PAL.gold, 'center', 5);
    ctx.font = fU(17, 800);
    ctx.fillStyle = PAL.cream;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Press Enter to resume', W / 2, y + 110);
  }

  function drawOutlinedText(text, x, y, font, color, align = 'center', ow = 4) {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = ow;
    ctx.strokeStyle = 'rgba(30,18,8,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function canAfford(o) {
    const a = getAction(o);
    return a && G.gold >= a.cost;
  }

  function shakeOffset(o) { return o.shake > 0 ? Math.sin(o.shake * 60) * 4 : 0; }

  function affordGlow(o, x, y, r, now) {
    if (state !== 'playing' || !canAfford(o)) return;
    const a = 0.45 + 0.3 * Math.sin(now * 4.5);
    ctx.strokeStyle = `rgba(255,211,77,${a * 0.3})`;
    ctx.lineWidth = 10;
    circle(ctx, x, y, r); ctx.stroke();
    ctx.strokeStyle = `rgba(255,224,120,${a})`;
    ctx.lineWidth = 2.5;
    circle(ctx, x, y, r); ctx.stroke();
  }

  function drawDecals() {
    for (const d of G.decals) {
      const a = 0.32 * clamp(d.life / d.maxLife * 1.5, 0, 1);
      ctx.fillStyle = `rgba(${d.rgb},${a})`;
      ellipse(ctx, d.x, d.y + 2, d.r, d.r * 0.7); ctx.fill();
      for (const p of d.dots) {
        circle(ctx, d.x + Math.cos(p.a) * d.r * p.d, d.y + Math.sin(p.a) * d.r * p.d * 0.7, d.r * p.s); ctx.fill();
      }
    }
  }

  function drawRangeRings(hovered) {
    for (const s of G.spots) {
      const show = (hovered === s) || s.showRange > 0;
      if (!show) continue;
      const lvl = hovered === s && s.level < 3 ? s.level + 1 : s.level;
      if (lvl === 0) continue;
      const r = CONFIG.tower.range[lvl - 1];
      const a = hovered === s ? 1 : clamp(s.showRange, 0, 1);
      ctx.fillStyle = `rgba(166,230,255,${0.08 * a})`;
      ctx.strokeStyle = `rgba(200,240,255,${0.55 * a})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      circle(ctx, s.x, s.y, r); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // ---------- buildings ----------
  function drawSlab(x, y, hover, plus) {
    ctx.fillStyle = 'rgba(40,25,10,0.3)';
    ellipse(ctx, x + 4, y + 6, 26, 19); ctx.fill();
    if (SPR.tower_spot) {
      drawSpr(ctx, 'tower_spot', x, y, { size: 58 });
      if (hover) hoverLight('tower_spot', x, y, { size: 58 });
    } else drawSlabShape(x, y, hover);
    if (plus) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(60,40,20,0.7)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
      ctx.strokeStyle = hover ? '#ffffff' : '#f3e6c4'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  // Soft highlight over a hovered sprite (additive copy at low alpha).
  function hoverLight(name, x, y, o) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.18;
    drawSpr(ctx, name, x, y, o);
    ctx.restore();
  }

  function drawSlabShape(x, y, hover) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + Math.PI / 8;
      const px = x + Math.cos(a) * 25, py = y + Math.sin(a) * 25;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(x - 25, y - 25, x + 25, y + 25);
    g.addColorStop(0, hover ? '#d8d2c6' : '#bdb6a8');
    g.addColorStop(1, hover ? '#a29b8e' : '#8a8477');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#4d463c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,50,40,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 10, y - 16); ctx.lineTo(x - 4, y - 6); ctx.lineTo(x - 9, y + 2);
    ctx.moveTo(x + 14, y + 8); ctx.lineTo(x + 7, y + 14); ctx.stroke();
    for (const [sx, sy] of [[-19, -19], [19, -19], [-19, 19], [19, 19]]) {
      ctx.fillStyle = PAL.woodDark; circle(ctx, x + sx, y + sy, 3.5); ctx.fill();
      ctx.fillStyle = PAL.woodLight; circle(ctx, x + sx - 1, y + sy - 1, 1.4); ctx.fill();
    }
  }

  function drawSpot(s, hover, now) {
    const x = s.x + shakeOffset(s), y = s.y;
    if (s.level === 0) {
      affordGlow(s, x, y, 32, now);
      drawSlab(x, y, hover, true);
      return;
    }
    affordGlow(s, x, y, 36, now);
    let dropY = 0, sx = 1, sy = 1, alpha = 1;
    if (s.build < 1) {
      const b = s.build;
      if (b < 0.6) { const k = b / 0.6; dropY = -(1 - k * k) * 80; alpha = Math.min(1, k * 3); }
      else { const k = (b - 0.6) / 0.4; const sq = Math.sin(k * Math.PI) * (1 - k); sy = 1 - 0.25 * sq; sx = 1 + 0.18 * sq; }
    }
    drawSlab(x, y, hover, false);
    const pulse = 1 + s.pulse * 0.1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + dropY);
    ctx.scale(sx * pulse, sy * pulse);
    if (SPR['tower_lv' + s.level] && SPR['turret_lv' + s.level]) drawTowerSprite(s, hover);
    else if (s.level === 1) drawTowerLv1(s, hover);
    else if (s.level === 2) drawTowerLv2(s, hover);
    else drawTowerLv3(s, hover, now);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // base sizes and where the turret sits on top of each base (logical px)
  const TOWER_SPR = [
    { base: 54, turret: 40, top: -2 },
    { base: 60, turret: 46, top: -12 },
    { base: 82, turret: 50, top: -18 },
  ];
  function drawTowerSprite(s, hover) {
    const T = TOWER_SPR[s.level - 1];
    towerShadow(T.base * 0.42);
    const name = 'tower_lv' + s.level;
    drawSpr(ctx, name, 0, 0, { size: T.base, ay: 0.62 });
    if (hover) hoverLight(name, 0, 0, { size: T.base, ay: 0.62 });
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle), k = s.recoil * (2 + s.level);
    drawSpr(ctx, 'turret_lv' + s.level, -ca * k, T.top - sa * k, { size: T.turret, rot: s.angle });
  }

  function towerShadow(r) {
    ctx.fillStyle = 'rgba(40,25,10,0.32)';
    ellipse(ctx, 5, 7, r, r * 0.85); ctx.fill();
  }

  function drawTowerLv1(s, hover) {
    towerShadow(20);
    const g = ctx.createLinearGradient(-19, -19, 19, 19);
    g.addColorStop(0, hover ? '#d09a62' : PAL.woodLight);
    g.addColorStop(1, '#7c5430');
    ctx.fillStyle = g;
    rr(ctx, -19, -19, 38, 38, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(60,35,15,0.5)'; ctx.lineWidth = 1.3;
    for (const py of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(-17, py); ctx.lineTo(17, py); ctx.stroke(); }
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5;
    rr(ctx, -19, -19, 38, 38, 5); ctx.stroke();
    for (const [px, py] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
      ctx.fillStyle = PAL.woodDark; circle(ctx, px, py, 4.5); ctx.fill();
      ctx.fillStyle = '#8a6038'; circle(ctx, px - 1.2, py - 1.2, 1.8); ctx.fill();
    }
    // archer helmet + crossbow
    ctx.fillStyle = '#7a7f88'; circle(ctx, 0, 0, 6.5); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    ctx.rotate(s.angle);
    ctx.translate(-s.recoil * 3, 0);
    ctx.fillStyle = '#6b4423'; rr(ctx, -4, -3, 24, 6, 2); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(8, 0, 13, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(8 + Math.cos(-1.1) * 13, Math.sin(-1.1) * 13); ctx.lineTo(4, 0); ctx.lineTo(8 + Math.cos(1.1) * 13, Math.sin(1.1) * 13); ctx.stroke();
    ctx.restore();
  }

  function merlons(n, r, fill) {
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate(i / n * TAU);
      ctx.translate(r, 0);
      ctx.fillStyle = fill;
      rr(ctx, -4, -5, 8, 10, 2); ctx.fill();
      ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
  }

  function drawTowerLv2(s, hover) {
    const r = 24;
    towerShadow(r + 2);
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, hover ? '#ddd7cb' : PAL.stoneLight);
    g.addColorStop(1, '#827c70');
    ctx.fillStyle = g;
    circle(ctx, 0, 0, r); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5; ctx.stroke();
    merlons(8, r - 3, PAL.stoneLight);
    ctx.fillStyle = '#8b857b'; circle(ctx, 0, 0, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(50,40,30,0.35)'; ctx.lineWidth = 1.2;
    circle(ctx, 0, 0, 10); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); ctx.stroke();
    }
    ctx.save();
    ctx.rotate(s.angle);
    ctx.translate(-s.recoil * 4, 0);
    ctx.fillStyle = '#6b4423'; circle(ctx, 0, 0, 8); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(4, 0, 18, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(4 + Math.cos(-1.2) * 18, Math.sin(-1.2) * 18); ctx.lineTo(-2, 0); ctx.lineTo(4 + Math.cos(1.2) * 18, Math.sin(1.2) * 18); ctx.stroke();
    ctx.fillStyle = '#d8ccb0'; rr(ctx, -4, -1.8, 28, 3.6, 1.5); ctx.fill();
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath(); ctx.moveTo(24, -4); ctx.lineTo(31, 0); ctx.lineTo(24, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawTowerLv3(s, hover, now) {
    const r = 28;
    towerShadow(r + 3);
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, hover ? '#ece6da' : '#ddd6c9');
    g.addColorStop(1, '#988f81');
    ctx.fillStyle = g;
    circle(ctx, 0, 0, r); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.8; ctx.stroke();
    merlons(10, r - 3, '#e6dfd2');
    ctx.strokeStyle = '#e2b13c'; ctx.lineWidth = 3;
    circle(ctx, 0, 0, 20); ctx.stroke();
    ctx.fillStyle = '#9d968a'; circle(ctx, 0, 0, 18.5); ctx.fill();
    // banner on the rim
    ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-20, -20); ctx.lineTo(-20, -40); ctx.stroke();
    const wv = Math.sin(now * 5 + s.x) * 3;
    ctx.fillStyle = '#3f8fe0';
    ctx.beginPath(); ctx.moveTo(-20, -40); ctx.lineTo(-4, -36 + wv); ctx.lineTo(-20, -31); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PAL.gold; circle(ctx, -20, -41, 2); ctx.fill();
    // cannon
    ctx.save();
    ctx.rotate(s.angle);
    ctx.translate(-s.recoil * 5, 0);
    ctx.fillStyle = '#4a3a2a'; rr(ctx, -10, -10, 20, 20, 5); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.stroke();
    const bg = ctx.createLinearGradient(0, -6, 0, 6);
    bg.addColorStop(0, '#6a6f7c'); bg.addColorStop(1, '#2c2f38');
    ctx.fillStyle = bg; rr(ctx, -2, -6, 34, 12, 4); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.stroke();
    ctx.fillStyle = PAL.gold; ctx.fillRect(22, -6.5, 3.5, 13);
    ctx.fillStyle = '#1a1b20'; circle(ctx, 32, 0, 3.5); ctx.fill();
    // crystal
    const cr = 6 + Math.sin(now * 3) * 0.6;
    ctx.fillStyle = '#8ff5ff';
    ctx.beginPath(); ctx.moveTo(-6, -cr); ctx.lineTo(-6 + cr * 0.75, 0); ctx.lineTo(-6, cr); ctx.lineTo(-6 - cr * 0.75, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1f6f7d'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; circle(ctx, -7.5, -2, 1.5); ctx.fill();
    ctx.restore();
  }

  function drawCore(c, hover, now) {
    const x = c.x + shakeOffset(c), y = c.y;
    const hpFrac = Math.max(0, c.hp) / CONFIG.core.maxHp;
    const collapse = G.ending && !G.ending.won ? clamp(G.ending.t / 1.6, 0, 1) : (state === 'lost' ? 1 : 0);
    affordGlow(c, x, y - 6, 74, now);
    ctx.fillStyle = 'rgba(40,25,10,0.32)';
    ellipse(ctx, x + 8, y + 46, 66, 14); ctx.fill();

    const s = 1 + c.pulse * 0.06;
    ctx.save();
    ctx.translate(x + (collapse ? rand(-2, 2) * (1 - collapse) : 0), y + collapse * 20);
    ctx.scale(s, s * (1 - collapse * 0.4));
    if (collapse) ctx.rotate(collapse * 0.06);

    const coreSpr = collapse > 0.5 ? 'core_ruined'
      : hpFrac > 0.66 ? 'core_intact' : hpFrac > 0.33 ? 'core_cracked' : 'core_damaged';
    if (SPR[coreSpr]) {
      const o = { size: 166, ay: 0.97 };   // sprite ground line sits on the stone base
      if (collapse > 0.5) ctx.scale(1, 1 / (1 - collapse * 0.4));
      drawSpr(ctx, coreSpr, 0, 46, o);
      if (hover) hoverLight(coreSpr, 0, 46, o);
      if (c.flash > 0) { ctx.globalAlpha = Math.min(1, c.flash * 3) * 0.6; drawSpr(ctx, coreSpr, 0, 46, { ...o, tint: '#ff3a28' }); ctx.globalAlpha = 1; }
      ctx.restore();
      return;
    }

    // stone base
    let g = ctx.createLinearGradient(-52, 0, 52, 0);
    g.addColorStop(0, '#b3ada1'); g.addColorStop(1, '#7c766b');
    ctx.fillStyle = g;
    rr(ctx, -54, 22, 108, 24, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(50,40,30,0.45)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-50 + i * 16 + (i % 2) * 6, 23); ctx.lineTo(-50 + i * 16 + (i % 2) * 6, 34); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-53, 34); ctx.lineTo(53, 34); ctx.stroke();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5;
    rr(ctx, -54, 22, 108, 24, 4); ctx.stroke();

    // timber-framed walls (light left face, shaded right face)
    ctx.fillStyle = hover ? '#f8e8c4' : PAL.plaster;
    ctx.fillRect(-48, -16, 96, 40);
    ctx.fillStyle = 'rgba(150,115,60,0.22)';
    ctx.fillRect(16, -16, 32, 40);
    ctx.fillStyle = '#6b4626';
    for (const bx of [-48, -16, 14, 44]) ctx.fillRect(bx, -16, 4, 40);
    ctx.fillRect(-48, 2, 96, 3);
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5;
    ctx.strokeRect(-48, -16, 96, 40);
    // windows
    const lit = 0.75 + 0.25 * Math.sin(now * 2.3);
    for (const wx of [-36, 22]) {
      ctx.fillStyle = `rgba(255,${Math.round(205 + 30 * lit)},120,1)`;
      rr(ctx, wx, -10, 14, 11, 2); ctx.fill();
      ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(wx + 7, -10); ctx.lineTo(wx + 7, 1); ctx.stroke();
    }
    // door
    ctx.fillStyle = '#5a3a1c';
    ctx.beginPath(); ctx.moveTo(-10, 24); ctx.lineTo(-10, 10); ctx.arc(0, 10, 10, Math.PI, 0); ctx.lineTo(10, 24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PAL.gold; circle(ctx, 5, 15, 1.5); ctx.fill();

    // roof: two-tone with tile rows
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-62, -12); ctx.lineTo(0, -60); ctx.lineTo(62, -12); ctx.closePath();
    ctx.clip();
    ctx.fillStyle = PAL.roof; ctx.fillRect(-62, -60, 62, 50);
    ctx.fillStyle = PAL.roofDark; ctx.fillRect(0, -60, 62, 50);
    ctx.strokeStyle = 'rgba(70,20,10,0.4)'; ctx.lineWidth = 1.5;
    for (let ty = -50; ty < -12; ty += 9) { ctx.beginPath(); ctx.moveTo(-62, ty); ctx.lineTo(62, ty); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,220,190,0.18)';
    ctx.beginPath(); ctx.moveTo(-62, -12); ctx.lineTo(0, -60); ctx.lineTo(-10, -60); ctx.lineTo(-70, -12); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-62, -12); ctx.lineTo(0, -60); ctx.lineTo(62, -12); ctx.closePath(); ctx.stroke();

    // damage states
    if (hpFrac < 0.66) {
      ctx.strokeStyle = 'rgba(60,35,20,0.85)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-30, -16); ctx.lineTo(-25, -6); ctx.lineTo(-29, 2); ctx.lineTo(-24, 12);
      ctx.moveTo(30, 5); ctx.lineTo(36, 12); ctx.lineTo(33, 20); ctx.stroke();
    }
    if (hpFrac < 0.4) {
      ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(-1, -9); ctx.lineTo(-6, -2);
      ctx.moveTo(40, -14); ctx.lineTo(34, -6); ctx.stroke();
      ctx.fillStyle = 'rgba(40,20,15,0.8)';
      ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(30, -30); ctx.lineTo(26, -22); ctx.lineTo(16, -25); ctx.closePath(); ctx.fill();
    }
    if (c.flash > 0) {
      ctx.fillStyle = `rgba(255,50,40,${c.flash * 3})`;
      ctx.fillRect(-48, -16, 96, 40);
      ctx.beginPath(); ctx.moveTo(-62, -12); ctx.lineTo(0, -60); ctx.lineTo(62, -12); ctx.closePath(); ctx.fill();
    }

    // banner
    ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(0, -88); ctx.stroke();
    const wave = Math.sin(now * 5) * 3;
    ctx.fillStyle = '#3f8fe0';
    ctx.beginPath(); ctx.moveTo(0, -88); ctx.quadraticCurveTo(12, -86 + wave, 24, -82 + wave); ctx.lineTo(0, -76); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1d4f86'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = PAL.gold; circle(ctx, 0, -89, 2.4); ctx.fill();
    ctx.restore();

  }

  function drawForge(f, hover, now) {
    const x = f.x + shakeOffset(f), y = f.y;
    affordGlow(f, x, y - 6, 58, now);
    ctx.fillStyle = 'rgba(40,25,10,0.32)';
    ellipse(ctx, x + 6, y + 32, 54, 11); ctx.fill();
    const s = 1 + f.pulse * 0.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (SPR.forge) {
      const o = { size: 100, ay: 0.94 };
      drawSpr(ctx, 'forge', 0, 32, o);
      if (hover) hoverLight('forge', 0, 32, o);
      ctx.restore();
      return;
    }
    // chimney (behind roof)
    ctx.fillStyle = '#7a4a36'; rr(ctx, 18, -52, 16, 30, 2); ctx.fill();
    ctx.fillStyle = '#5e3828'; ctx.fillRect(26, -52, 8, 30);
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; rr(ctx, 18, -52, 16, 30, 2); ctx.stroke();
    ctx.fillStyle = '#3d2a20'; rr(ctx, 16, -56, 20, 6, 2); ctx.fill(); ctx.stroke();
    // stone walls
    const g = ctx.createLinearGradient(-44, 0, 44, 0);
    g.addColorStop(0, hover ? '#a39d93' : '#8d877d'); g.addColorStop(1, '#5f5a52');
    ctx.fillStyle = g;
    rr(ctx, -44, -16, 88, 46, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(30,25,20,0.35)'; ctx.lineWidth = 1.2;
    for (let row = 0; row < 4; row++) {
      const yy = -16 + row * 11.5;
      ctx.beginPath(); ctx.moveTo(-44, yy); ctx.lineTo(44, yy); ctx.stroke();
      for (let col = 0; col < 6; col++) {
        const xx = -44 + col * 16 + (row % 2) * 8;
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 11.5); ctx.stroke();
      }
    }
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5;
    rr(ctx, -44, -16, 88, 46, 3); ctx.stroke();
    // slate roof
    ctx.beginPath(); ctx.moveTo(-50, -14); ctx.lineTo(-40, -34); ctx.lineTo(40, -34); ctx.lineTo(50, -14); ctx.closePath();
    const rg = ctx.createLinearGradient(-50, 0, 50, 0);
    rg.addColorStop(0, '#6a7080'); rg.addColorStop(1, '#3f4350');
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(20,20,30,0.35)'; ctx.lineWidth = 1.2;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 12, -33); ctx.lineTo(i * 14, -15); ctx.stroke(); }
    // furnace opening with flickering fire
    const fl = 0.8 + 0.2 * Math.sin(now * 17) * Math.sin(now * 7.3);
    ctx.fillStyle = '#24160e';
    ctx.beginPath(); ctx.moveTo(-34, 26); ctx.lineTo(-34, 6); ctx.arc(-21, 6, 13, Math.PI, 0); ctx.lineTo(-8, 26); ctx.closePath(); ctx.fill();
    const fg = ctx.createRadialGradient(-21, 20, 1, -21, 18, 14);
    fg.addColorStop(0, `rgba(255,240,170,${fl})`);
    fg.addColorStop(0.5, `rgba(255,140,40,${0.9 * fl})`);
    fg.addColorStop(1, 'rgba(160,40,10,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-34, 26); ctx.lineTo(-34, 6); ctx.arc(-21, 6, 13, Math.PI, 0); ctx.lineTo(-8, 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    // anvil
    ctx.fillStyle = '#2c2c32';
    ctx.beginPath();
    ctx.moveTo(4, 2); ctx.lineTo(36, 2); ctx.lineTo(30, 9); ctx.lineTo(24, 9); ctx.lineTo(26, 20);
    ctx.lineTo(10, 20); ctx.lineTo(12, 9); ctx.lineTo(8, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(200,205,220,0.5)'; ctx.fillRect(8, 2, 24, 2);
    ctx.restore();
  }

  // Labels, bars and level marks: drawn after lighting so they stay readable at night.
  function drawObjectLabels() {
    for (const s of G.spots) {
      if (s.level === 0 || s.build < 1) continue;
      const x = s.x + shakeOffset(s);
      for (let i = 0; i < s.level; i++) {
        const px = x - (s.level - 1) * 7 + i * 14, py = s.y + 34 + (s.level === 3 ? 3 : 0);
        ctx.fillStyle = PAL.outline; circle(ctx, px, py, 4.5); ctx.fill();
        ctx.fillStyle = PAL.gold; circle(ctx, px, py, 3.2); ctx.fill();
      }
    }
    // town core: hp bar with its name inside
    const c = G.core;
    const hpFrac = clamp(c.hp / CONFIG.core.maxHp, 0, 1);
    const bw = 116, bh = 16, bx = c.x + shakeOffset(c) - bw / 2, by = c.y + 51;
    ctx.fillStyle = 'rgba(30,18,8,0.85)';
    rr(ctx, bx - 2.5, by - 2.5, bw + 5, bh + 5, (bh + 5) / 2); ctx.fill();
    if (hpFrac > 0) {
      ctx.fillStyle = hpFrac > 0.5 ? PAL.hp : hpFrac > 0.25 ? PAL.hpMid : PAL.hpLow;
      rr(ctx, bx, by, Math.max(bh, bw * hpFrac), bh, bh / 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      rr(ctx, bx + 4, by + 2, Math.max(8, bw * hpFrac - 8), 4, 2); ctx.fill();
    }
    drawOutlinedText('Town core', c.x + shakeOffset(c), by + bh / 2 + 1, fU(11, 900), '#ffffff', 'center', 3);
    // forge: name + weapon level stars
    const f = G.forge, fx = f.x + shakeOffset(f);
    drawOutlinedText('Forge', fx, f.y + 44, fD(15), '#ffc58a', 'center', 3.5);
    const max = CONFIG.forgeCosts.length + 1;
    for (let i = 0; i < max; i++) {
      drawStar(fx - (max - 1) * 7.5 + i * 15, f.y + 61, 6, i < f.level ? PAL.gold : 'rgba(60,44,28,0.9)');
    }
  }

  function drawStar(x, y, r, fill) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 ? r * 0.45 : r;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = 'rgba(30,18,8,0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
  }

  function drawTorches(now) {
    for (const t of TORCHES) {
      if (drawSpr(ctx, 'torch', t.x, t.y - 2, { size: 20, ay: 1, frame: Math.floor(now * 10 + t.seed * 3) })) continue;
      const fl = Math.sin(now * 13 + t.seed) * 0.5 + Math.sin(now * 7 + t.seed * 2) * 0.5;
      ctx.fillStyle = '#ff8a30';
      ellipse(ctx, t.x, t.y - 9 - fl, 4, 6 + fl); ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ellipse(ctx, t.x, t.y - 7.5 - fl * 0.5, 2, 3.5); ctx.fill();
    }
  }

  // ---------- units ----------
  function drawCoinShape(x, y, r, dim = false) {
    if (!dim && drawSpr(ctx, 'coin', x, y, { size: r * 2.3 })) return;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, dim ? '#d8d0b8' : '#fff2a8');
    g.addColorStop(0.55, dim ? '#a89c7c' : '#f0b52a');
    g.addColorStop(1, dim ? '#7a6f55' : '#b97b0a');
    ctx.fillStyle = g;
    circle(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = PAL.goldDark; ctx.lineWidth = Math.max(1.2, r * 0.22); ctx.stroke();
    ctx.strokeStyle = 'rgba(122,78,0,0.45)'; ctx.lineWidth = 1;
    circle(ctx, x, y, r * 0.6); ctx.stroke();
  }

  function drawCoin(c, now) {
    if (c.life < CONFIG.coin.blinkTime && Math.floor(c.life * 8) % 2 === 0) return;
    const y = c.y + Math.sin(c.bob) * 2;
    ctx.fillStyle = 'rgba(30,20,5,0.3)';
    ellipse(ctx, c.x + 1, c.y + 8, 6, 2.6); ctx.fill();
    if (!drawSpr(ctx, 'coin_spin', c.x, y, { size: 15, frame: Math.floor(now * 9 + c.bob) })) drawCoinShape(c.x, y, 6.5);
    const tw = (now * 0.8 + c.bob * 0.3) % 1;
    if (tw < 0.12) {
      const k = (1 - Math.abs(tw - 0.06) / 0.06) * 6;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(c.x + 3 - k, y - 3); ctx.lineTo(c.x + 3 + k, y - 3);
      ctx.moveTo(c.x + 3, y - 3 - k); ctx.lineTo(c.x + 3, y - 3 + k); ctx.stroke();
    }
  }

  function drawEnemy(e) {
    const brute = e.type === 'brute';
    const cols = brute ? PAL.brute : PAL.runner;
    const r = e.r;
    const ang = Math.atan2(G.core.y - e.y, G.core.x - e.x);
    const walk = Math.sin(e.wobble);
    const sq = brute ? 0.05 : 0.09;
    const lx = e.lunge > 0 ? Math.cos(ang) * 7 : 0, ly = e.lunge > 0 ? Math.sin(ang) * 7 : 0;
    const x = e.x + lx, y = e.y + ly;
    ctx.fillStyle = 'rgba(20,12,5,0.32)';
    ellipse(ctx, e.x + 3, e.y + r * 0.75, r * 1.05, r * 0.45); ctx.fill();

    if (SPR[e.type]) {
      const size = r * (brute ? 3.6 : 4);
      const o = { size, ay: 0.94, frame: Math.floor(e.wobble / Math.PI * 2), flip: Math.cos(ang) < 0 };
      const by = y + r * 0.85 - Math.abs(walk) * (brute ? 1 : 2);
      drawSpr(ctx, e.type, x, by, o);
      if (e.flash > 0) {
        ctx.globalAlpha = clamp(e.flash / 0.08, 0, 1) * 0.85;
        drawSpr(ctx, e.type, x, by, { ...o, tint: '#ffffff' });
        ctx.globalAlpha = 1;
      }
      drawEnemyHp(e, by - size * 0.9 - 4);
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(1 + walk * sq, 1 - walk * sq);
    ctx.lineJoin = 'round';
    if (!brute) {
      ctx.fillStyle = cols[0]; ctx.strokeStyle = cols[2]; ctx.lineWidth = 2;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2, sd * r * 0.55); ctx.lineTo(-11, sd * (r + 7)); ctx.lineTo(-4, sd * r * 0.25);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#efe3c6'; ctx.strokeStyle = '#5a4a30'; ctx.lineWidth = 2;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2, sd * (r - 4)); ctx.quadraticCurveTo(r + 2, sd * (r + 6), r + 8, sd * (r - 2)); ctx.lineTo(10, sd * (r - 11));
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    // body with a fixed top-left highlight (counter-rotated)
    const hx = Math.cos(-ang) * (-0.35 * r) - Math.sin(-ang) * (-0.4 * r);
    const hy = Math.sin(-ang) * (-0.35 * r) + Math.cos(-ang) * (-0.4 * r);
    const g = ctx.createRadialGradient(hx, hy, r * 0.1, 0, 0, r);
    g.addColorStop(0, cols[1]); g.addColorStop(1, cols[0]);
    ctx.fillStyle = g;
    circle(ctx, 0, 0, r); ctx.fill();
    ctx.strokeStyle = cols[2]; ctx.lineWidth = brute ? 3 : 2.2; ctx.stroke();
    // eyes + angry brows
    for (const sd of [-1, 1]) {
      ctx.fillStyle = '#ffffff'; circle(ctx, r * 0.38, sd * r * 0.34, r * 0.24); ctx.fill();
      ctx.fillStyle = '#1a0d08'; circle(ctx, r * 0.47, sd * r * 0.32, r * 0.12); ctx.fill();
      ctx.strokeStyle = cols[2]; ctx.lineWidth = brute ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(r * 0.12, sd * r * 0.62); ctx.lineTo(r * 0.58, sd * r * 0.2); ctx.stroke();
    }
    if (brute) {
      ctx.fillStyle = '#fff6e0';
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(r * 0.78, sd * r * 0.12); ctx.lineTo(r * 1.05, sd * r * 0.3); ctx.lineTo(r * 0.8, sd * r * 0.38); ctx.closePath(); ctx.fill();
      }
    }
    if (e.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(e.flash / 0.08, 0, 1) * 0.85})`;
      circle(ctx, 0, 0, r + 1); ctx.fill();
    }
    ctx.restore();

    drawEnemyHp(e, e.y - r - 12);
  }

  function drawEnemyHp(e, top) {
    if (e.hp >= e.maxHp) return;
    const bw = e.r * 2 + 4, frac = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(30,18,8,0.8)';
    rr(ctx, e.x - bw / 2 - 1, top, bw + 2, 6, 3); ctx.fill();
    ctx.fillStyle = e.type === 'brute' ? '#d58cff' : '#ff7a5a';
    rr(ctx, e.x - bw / 2, top + 1, bw * frac, 4, 2); ctx.fill();
  }

  function drawDying(d) {
    const k = d.t / 0.18;
    const cols = d.type === 'brute' ? PAL.brute : PAL.runner;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = k < 0.4 ? '#ffffff' : cols[1];
    circle(ctx, d.x, d.y, d.r * (1 + k * 0.6)); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * (1 - k);
    circle(ctx, d.x, d.y, d.r * (1.2 + k * 1.4)); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const BULLET_SPR = ['proj_arrow', 'proj_bolt', 'proj_cannonball'];
  function drawBullet(b) {
    const rot = Math.atan2(b.vy, b.vx);
    if (b.fromPlayer && drawSpr(ctx, 'proj_player', b.x, b.y, { size: 14, rot })) return;
    if (!b.fromPlayer && b.level && drawSpr(ctx, BULLET_SPR[b.level - 1], b.x, b.y, { size: b.level === 3 ? 13 : 15, rot })) return;
    const len = 0.028;
    ctx.lineCap = 'round';
    ctx.strokeStyle = b.fromPlayer ? 'rgba(255,220,140,0.45)' : 'rgba(200,240,255,0.4)';
    ctx.lineWidth = b.r * 1.5;
    ctx.beginPath(); ctx.moveTo(b.x - b.vx * len, b.y - b.vy * len); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = b.color;
    circle(ctx, b.x, b.y, b.r); ctx.fill();
    ctx.fillStyle = '#ffffff';
    circle(ctx, b.x, b.y, b.r * 0.5); ctx.fill();
  }

  function drawPlayer(p) {
    const r = CONFIG.player.radius;
    const cols = PAL.player;
    ctx.strokeStyle = 'rgba(255,211,77,0.10)';
    ctx.lineWidth = 1;
    circle(ctx, p.x, p.y, CONFIG.coin.magnetRadius); ctx.stroke();
    ctx.fillStyle = 'rgba(20,12,5,0.32)';
    ellipse(ctx, p.x + 2, p.y + r * 0.8, r + 2, r * 0.5); ctx.fill();
    ctx.strokeStyle = 'rgba(150,215,255,0.75)';
    ctx.lineWidth = 2.2;
    ellipse(ctx, p.x, p.y + r * 0.55, r + 7, (r + 7) * 0.48); ctx.stroke();

    if (SPR.player) {
      const lvl = G.forge.level;
      const wpn = lvl >= 5 ? 'weapon_lv5' : lvl >= 3 ? 'weapon_lv3' : 'weapon_lv1';
      drawSpr(ctx, 'player', p.x, p.y, { size: 46, rot: p.angle, ax: 0.42 });
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      drawSpr(ctx, wpn, 22 - p.recoil * 3, 6, { size: 12 });
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.lineJoin = 'round';
    // cape
    ctx.fillStyle = '#1f477d';
    ellipse(ctx, -8, 0, 9, 15); ctx.fill();
    ctx.strokeStyle = cols[2]; ctx.lineWidth = 2; ctx.stroke();
    // weapon
    const lvl = G.forge.level;
    ctx.fillStyle = '#34343c';
    rr(ctx, 6 - p.recoil * 3, -3.5, 25, 7, 2); ctx.fill();
    ctx.strokeStyle = '#121216'; ctx.lineWidth = 1.5; ctx.stroke();
    if (lvl >= 3) { ctx.fillStyle = PAL.gold; ctx.fillRect(20 - p.recoil * 3, -4, 3, 8); }
    if (lvl >= 5) { ctx.fillStyle = '#ffb347'; ctx.fillRect(27 - p.recoil * 3, -3, 4, 6); }
    ctx.fillStyle = PAL.skin; circle(ctx, 14 - p.recoil * 2, 5, 3.5); ctx.fill();
    // body
    const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, r);
    g.addColorStop(0, cols[1]); g.addColorStop(1, cols[0]);
    ctx.fillStyle = g;
    circle(ctx, 0, 0, r - 1); ctx.fill();
    ctx.strokeStyle = cols[2]; ctx.lineWidth = 2.5; ctx.stroke();
    for (const sd of [-1, 1]) {
      ctx.fillStyle = '#2c6bb0'; circle(ctx, -1, sd * 11, 5); ctx.fill();
      ctx.strokeStyle = cols[2]; ctx.lineWidth = 1.8; ctx.stroke();
    }
    // head + hair
    ctx.fillStyle = PAL.skin; circle(ctx, 2, 0, 7); ctx.fill();
    ctx.fillStyle = PAL.hair;
    ctx.beginPath(); ctx.arc(2, 0, 7, Math.PI * 0.5, Math.PI * 1.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a2a12'; ctx.lineWidth = 1.6; circle(ctx, 2, 0, 7); ctx.stroke();
    ctx.restore();
  }

  function drawMuzzleFlash() {
    const p = G.player;
    if (p.flash <= 0 || state !== 'playing') return;
    const tx = p.x + Math.cos(p.angle) * 33, ty = p.y + Math.sin(p.angle) * 33;
    const s = 5 + p.flash * 60;
    if (drawSpr(ctx, 'muzzle', tx + Math.cos(p.angle) * s * 0.4, ty + Math.sin(p.angle) * s * 0.4, { size: s * 0.9, rot: p.angle, ax: 0.3 })) return;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#fff3c0';
    ctx.beginPath();
    ctx.moveTo(s * 1.4, 0); ctx.lineTo(0, s * 0.45); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(0, -s * 0.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; circle(ctx, 0, 0, s * 0.35); ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const pt of G.particles) {
      const k = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = Math.min(1, k * 1.5);
      if (pt.shape === 'plus') {
        ctx.strokeStyle = pt.color; ctx.lineWidth = 2.5;
        const s = pt.size;
        ctx.beginPath(); ctx.moveTo(pt.x - s, pt.y); ctx.lineTo(pt.x + s, pt.y); ctx.moveTo(pt.x, pt.y - s); ctx.lineTo(pt.x, pt.y + s); ctx.stroke();
      } else if (pt.shape === 'spark') {
        ctx.strokeStyle = pt.color; ctx.lineWidth = pt.size;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03); ctx.stroke();
        ctx.lineCap = 'butt';
      } else {
        ctx.fillStyle = pt.color;
        circle(ctx, pt.x, pt.y, pt.size * (0.4 + 0.6 * k)); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSmoke() {
    for (const s of G.smoke) {
      const k = clamp(s.life / s.maxLife, 0, 1);
      const a = s.alpha * k * Math.min(1, (1 - k) * 6);
      if (SPR.smoke) {
        ctx.globalAlpha = a * 1.6;
        drawSpr(ctx, 'smoke', s.x, s.y, { size: s.size * 2.6, tint: s.rgb === '150,145,140' ? null : `rgb(${s.rgb})` });
        continue;
      }
      ctx.fillStyle = `rgba(${s.rgb},${a})`;
      circle(ctx, s.x, s.y, s.size); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCanopies() {
    const p = G.player;
    let under = false;
    for (const t of TREES) {
      if (dist2(p.x, p.y, t.x, t.y) < (t.r + 12) ** 2) { under = true; break; }
    }
    ctx.globalAlpha = under ? 0.55 : 1;
    ctx.drawImage(fgCanvas, -BG_M, -BG_M, W + BG_M * 2, H + BG_M * 2);
    ctx.globalAlpha = 1;
  }

  function drawLighting(now) {
    const tod = timeOfDay(G.t);
    const d = tod.dusk;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tod.mul;
    ctx.fillRect(-BG_M, -BG_M, W + BG_M * 2, H + BG_M * 2);
    ctx.globalCompositeOperation = 'lighter';
    const c = G.core, f = G.forge, p = G.player;
    const fl = 0.85 + 0.15 * Math.sin(now * 17) * Math.sin(now * 7.3);
    glow(c.x, c.y + 10, 230, '255,170,80', 0.06 + d * 0.22);
    if (c.hp > 0) {
      glow(c.x - 29, c.y - 4, 26, '255,200,110', 0.15 + d * 0.55);
      glow(c.x + 29, c.y - 4, 26, '255,200,110', 0.15 + d * 0.55);
    }
    glow(f.x - 21, f.y + 16, 48 * fl, '255,130,40', (0.3 + d * 0.45) * fl);
    for (const t of TORCHES) {
      const tf = 0.85 + 0.15 * Math.sin(now * 11 + t.seed);
      glow(t.x, t.y - 9, 38 * tf, '255,150,60', (0.18 + d * 0.6) * tf);
    }
    for (const s of G.spots) if (s.level === 3) glow(s.x, s.y, 30, '120,240,255', 0.3 + d * 0.3);
    for (const b of G.bullets) glow(b.x, b.y, b.r * 4.5, b.glow, 0.55);
    for (const cn of G.coins) glow(cn.x, cn.y, 16, '255,210,80', 0.3 + d * 0.2);
    for (const pt of G.particles) if (pt.glow) glow(pt.x, pt.y, pt.size * 4, pt.glow, clamp(pt.life / pt.maxLife, 0, 1) * 0.7);
    if (p.flash > 0) glow(p.x + Math.cos(p.angle) * 33, p.y + Math.sin(p.angle) * 33, 34, '255,230,150', 0.9);
    if (state !== 'menu') glow(p.x, p.y, 80, '150,200,255', d * 0.2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // ---------- UI ----------
  function pill(x, y, w, h, r = h / 2) {
    rr(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(52,36,21,0.9)');
    g.addColorStop(1, 'rgba(28,19,10,0.9)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,140,0.38)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(1, r - 2.5)); ctx.stroke();
  }

  function drawPriceTag(o, now) {
    const a = getAction(o);
    if (!a && o.kind === 'core') return;
    const afford = a && G.gold >= a.cost;
    const keyHint = o.kind === 'spot' && o === nearestEmptySpot() ? 'T · ' : '';
    const label = a ? `${keyHint}${a.tag} ${a.cost}` : 'Max';
    ctx.font = fD(15);
    const tw = ctx.measureText(label).width + (a ? 18 : 16);
    const x = o.x + shakeOffset(o);
    const y = objectTop(o) - 6 - (afford ? Math.abs(Math.sin(now * 4 + o.x)) * 3 : 0);
    const w = tw + 16, h = 24;
    ctx.fillStyle = 'rgba(30,18,8,0.35)';
    rr(ctx, x - w / 2 + 2, y - h / 2 + 3, w, h, 6); ctx.fill();
    const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    if (!a) { g.addColorStop(0, '#f2c443'); g.addColorStop(1, '#c08a17'); }
    else if (afford) { g.addColorStop(0, '#8a5d34'); g.addColorStop(1, '#5c3b1f'); }
    else { g.addColorStop(0, '#5a4636'); g.addColorStop(1, '#3d2f24'); }
    ctx.fillStyle = g;
    rr(ctx, x - w / 2, y - h / 2, w, h, 6); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,230,180,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 5, y - h / 2 + 2.5); ctx.lineTo(x + w / 2 - 5, y - h / 2 + 2.5); ctx.stroke();
    let tx = x - tw / 2;
    if (a) { drawCoinShape(tx + 6, y, 6.5, false); tx += 18; }
    else { drawStar(tx + 6, y, 6.5, '#fff6d0'); tx += 16; }
    ctx.globalAlpha = 1;
    ctx.font = fD(15);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !a ? '#3a2306' : afford ? PAL.gold : '#a89a86';
    ctx.fillText(label, tx, y + 1);
  }

  function tooltipData(o) {
    const T = CONFIG.tower;
    const M = PAL.muted, C = PAL.cream, N = PAL.heal;
    const cmp = (name, a, b, unit = '') => [[`${name} `, M], [`${a}${unit}`, C], ['  →  ', M], [`${b}${unit}`, N]];
    if (o.kind === 'spot') {
      if (o.level === 0) return { title: 'Tower spot', rows: [[['Click to build a tower', C], [`  ${T.buildCost} gold`, PAL.gold]], [['T builds on the empty spot nearest to you', M]], [['Towers shoot nearby enemies by themselves', M]]] };
      const i = o.level - 1;
      if (o.level < 3) {
        return { title: `Tower  ·  level ${o.level}`, rows: [
          [['Click to upgrade', C], [`  ${T.upgradeCosts[i]} gold`, PAL.gold]],
          cmp('Damage', T.damage[i], T.damage[i + 1]), cmp('Range', T.range[i], T.range[i + 1]), cmp('Fire rate', T.rate[i], T.rate[i + 1], '/s')] };
      }
      return { title: 'Tower  ·  max level', rows: [[[`Damage ${T.damage[i]}   Range ${T.range[i]}   ${T.rate[i]}/s`, C]]] };
    }
    if (o.kind === 'core') {
      const hp = [[`HP ${Math.ceil(o.hp)} / ${CONFIG.core.maxHp}`, C]];
      if (o.hp >= CONFIG.core.maxHp) return { title: 'Town core', rows: [hp, [['Fully repaired. Protect it!', M]]] };
      return { title: 'Town core', rows: [hp, [[`Press R or click to repair +${CONFIG.core.repairAmount} HP`, C], [`  ${CONFIG.core.repairCost} gold`, PAL.gold]]] };
    }
    const cur = weaponStats(o.level);
    if (o.level - 1 >= CONFIG.forgeCosts.length) {
      return { title: `Forge  ·  weapon max level`, rows: [[[`Damage ${cur.dmg.toFixed(1)}   Fire rate ${cur.rate.toFixed(1)}/s`, C]]] };
    }
    const nxt = weaponStats(o.level + 1);
    return { title: `Forge  ·  weapon level ${o.level}`, rows: [
      [['Press F or click to upgrade your weapon', C], [`  ${CONFIG.forgeCosts[o.level - 1]} gold`, PAL.gold]],
      cmp('Damage', cur.dmg.toFixed(1), nxt.dmg.toFixed(1)), cmp('Fire rate', cur.rate.toFixed(1), nxt.rate.toFixed(1), '/s')] };
  }

  function drawTooltip(o) {
    const d = tooltipData(o);
    ctx.font = fD(18);
    let w = ctx.measureText(d.title).width;
    ctx.font = fU(14, 700);
    for (const row of d.rows) {
      let rw = 0;
      for (const [t] of row) rw += ctx.measureText(t).width;
      w = Math.max(w, rw);
    }
    w += 28;
    const lh = 21, h = 38 + d.rows.length * lh;
    let x = mouse.x + 22, y = mouse.y + 22;
    if (x + w > W - 8) x = mouse.x - w - 16;
    if (y + h > H - 8) y = mouse.y - h - 16;
    pill(x, y, w, h, 12);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = fD(18);
    ctx.fillStyle = PAL.gold;
    ctx.fillText(d.title, x + 14, y + 20);
    ctx.fillStyle = 'rgba(255,214,140,0.22)';
    ctx.fillRect(x + 14, y + 33, w - 28, 1);
    ctx.font = fU(14, 700);
    d.rows.forEach((row, i) => {
      let tx = x + 14;
      for (const [t, c] of row) {
        ctx.fillStyle = c;
        ctx.fillText(t, tx, y + 48 + i * lh);
        tx += ctx.measureText(t).width;
      }
    });
  }

  function iconSkull(x, y, s) {
    if (drawSpr(ctx, 'icon_skull', x, y, { size: s * 2.4 })) return;
    ctx.fillStyle = '#efe6d2';
    circle(ctx, x, y - 1, s); ctx.fill();
    rr(ctx, x - s * 0.55, y + s * 0.4, s * 1.1, s * 0.7, 2); ctx.fill();
    ctx.fillStyle = '#2a1a0c';
    circle(ctx, x - s * 0.38, y - 1, s * 0.28); ctx.fill();
    circle(ctx, x + s * 0.38, y - 1, s * 0.28); ctx.fill();
    ctx.fillRect(x - 1, y + s * 0.45, 2, s * 0.5);
  }
  function iconHouse(x, y, s) {
    if (drawSpr(ctx, 'icon_house', x, y - s * 0.2, { size: s * 2.4 })) return;
    ctx.fillStyle = PAL.plaster;
    ctx.fillRect(x - s * 0.7, y - s * 0.1, s * 1.4, s);
    ctx.fillStyle = PAL.roof;
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3a1c'; ctx.fillRect(x - s * 0.2, y + s * 0.35, s * 0.4, s * 0.55);
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y); ctx.stroke();
  }
  function iconHammer(x, y, s) {
    if (drawSpr(ctx, 'icon_hammer', x, y, { size: s * 2.2 })) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    ctx.fillStyle = '#9a6a3c'; rr(ctx, -s * 0.15, -s * 0.3, s * 0.3, s * 1.3, 2); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; rr(ctx, -s * 0.7, -s * 0.75, s * 1.4, s * 0.55, 2); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }

  function drawHUD(now) {
    if (state === 'menu') return;
    // left: gold + kills
    const gt = `${G.gold}`, kt = `${G.kills}`;
    ctx.font = fD(26); const gw = ctx.measureText(gt).width;
    ctx.font = fD(18); const kw = ctx.measureText(kt).width;
    const lw = 46 + gw + 32 + 22 + kw + 18;
    pill(14, 12, lw, 44);
    drawCoinShape(38, 34, 11);
    const bump = 1 + G.goldBump * 0.22;
    ctx.save();
    ctx.translate(56, 35);
    ctx.scale(bump, bump);
    drawOutlinedText(gt, 0, 0, fD(26), G.goldBump > 0.1 ? '#fff0a0' : PAL.gold, 'left', 4);
    ctx.restore();
    let x = 56 + gw + 16;
    ctx.fillStyle = 'rgba(255,214,140,0.25)';
    ctx.fillRect(x, 22, 1.5, 24);
    x += 16;
    iconSkull(x + 8, 33, 8);
    drawOutlinedText(kt, x + 22, 35, fD(18), '#efe6d2', 'left', 3);

    // center: timer with day progress ring
    const rem = Math.max(0, CONFIG.gameDuration - G.t);
    const f = clamp(G.t / CONFIG.gameDuration, 0, 1);
    const cw = 214, cx = W / 2 - cw / 2, cy = 10;
    pill(cx, cy, cw, 50);
    const rx = cx + 30, ry = cy + 25;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 5;
    circle(ctx, rx, ry, 15); ctx.stroke();
    const ringCol = f < 0.6 ? PAL.gold : f < 0.85 ? '#ff9a6a' : '#b9a6ff';
    ctx.strokeStyle = ringCol; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(rx, ry, 15, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.01, f)); ctx.stroke();
    ctx.lineCap = 'butt';
    if (drawSpr(ctx, f < 0.85 ? 'icon_sun' : 'icon_moon', rx, ry, { size: 18 })) {
      // sprite icon drawn
    } else if (f < 0.85) {
      ctx.fillStyle = f < 0.6 ? '#ffe27a' : '#ffb07a'; circle(ctx, rx, ry, 6); ctx.fill();
    } else {
      ctx.fillStyle = '#e8e2ff'; circle(ctx, rx, ry, 6.5); ctx.fill();
      ctx.fillStyle = 'rgba(40,28,15,1)'; circle(ctx, rx + 3, ry - 2, 5.5); ctx.fill();
    }
    const mm = Math.floor(rem / 60), ss = Math.floor(rem % 60);
    const last = rem < 60;
    const tp = last ? 1 + 0.06 * Math.max(0, Math.sin(now * 6)) : 1;
    ctx.save();
    ctx.translate(cx + 124, cy + 21);
    ctx.scale(tp, tp);
    drawOutlinedText(`${mm}:${ss.toString().padStart(2, '0')}`, 0, 0, fD(28), last ? '#a8ff9a' : '#ffffff', 'center', 4);
    ctx.restore();
    ctx.font = fU(11, 800);
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = 'center';
    ctx.fillText('until nightfall', cx + 124, cy + 41);

    // right: town hp + weapon
    const rw = 372, px = W - 14 - rw, py = 12;
    pill(px, py, rw, 44);
    iconHouse(px + 26, 37, 10);
    const bx = px + 46, bw = 210, byy = 25;
    const frac = clamp(G.core.hp / CONFIG.core.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, bx, byy, bw, 18, 9); ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = frac > 0.5 ? PAL.hp : frac > 0.25 ? PAL.hpMid : PAL.hpLow;
      rr(ctx, bx, byy, Math.max(18, bw * frac), 18, 9); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      rr(ctx, bx + 4, byy + 2, Math.max(10, bw * frac - 8), 5, 2.5); ctx.fill();
      if (G.core.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.45)'; rr(ctx, bx, byy, Math.max(18, bw * frac), 18, 9); ctx.fill(); }
    }
    ctx.strokeStyle = frac < 0.3 ? `rgba(255,90,70,${0.6 + 0.4 * Math.sin(now * 8)})` : 'rgba(30,18,8,0.9)';
    ctx.lineWidth = 2;
    rr(ctx, bx, byy, bw, 18, 9); ctx.stroke();
    drawOutlinedText(`${Math.ceil(Math.max(0, G.core.hp))} / ${CONFIG.core.maxHp}`, bx + bw / 2, byy + 10, fU(12, 900), '#ffffff', 'center', 3);
    const hx = bx + bw + 16;
    ctx.fillStyle = 'rgba(255,214,140,0.25)';
    ctx.fillRect(hx - 6, 22, 1.5, 24);
    iconHammer(hx + 14, 34, 11);
    drawOutlinedText(`Lv ${G.forge.level}`, hx + 30, 35, fD(20), '#ffb36b', 'left', 3.5);
  }

  function drawFlyCoins() {
    for (const f of G.flyCoins) {
      const t = f.t, e = t * t;
      const tx = 38, ty = 34;
      const mx = (f.x0 + tx) / 2, my = Math.max(20, Math.min(f.y0, 220) - 90);
      const x = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * mx + e * e * tx;
      const y = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * my + e * e * ty;
      drawCoinShape(x, y, lerp(7, 10, t));
    }
  }

  function currentHint() {
    if (G.banner) return { text: G.banner.text, color: '#ffb0a0' };
    if (state !== 'playing') return null;
    if (G.t < 8) return { text: 'Arrow keys to move  ·  you always face the town core  ·  hold Space or left click to shoot', color: '#ffffff' };
    if (G.towersBuilt === 0 && G.gold >= CONFIG.tower.buildCost) return { text: 'You have gold! Press T (or click a tower spot) to build a tower', color: PAL.gold };
    if (G.core.hp < CONFIG.core.maxHp * 0.5 && G.gold >= CONFIG.core.repairCost) return { text: 'The town is damaged! Press R to repair it', color: PAL.heal };
    if (G.forge.level === 1 && G.gold >= CONFIG.forgeCosts[0] && G.t > 30) return { text: 'Press F (or click the forge) to upgrade your weapon', color: '#ffb36b' };
    if (G.t < 25 && G.coins.length) return { text: 'Walk near gold coins to collect them', color: PAL.gold };
    return null;
  }

  function drawHint() {
    if (state !== 'playing' && state !== 'ending') return;
    const h = G.hint;
    if (h.a <= 0.01 || !h.text) return;
    const e = 1 - (1 - h.a) * (1 - h.a);
    ctx.font = fU(17, 800);
    const w = ctx.measureText(h.text).width + 44;
    const y = H - 58 + (1 - e) * 24;
    ctx.globalAlpha = e;
    pill(W / 2 - w / 2, y, w, 40);
    ctx.fillStyle = h.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(h.text, W / 2, y + 21);
    ctx.globalAlpha = 1;
  }

  function drawCursor(hovered, now) {
    if (!(state === 'playing' || state === 'ending') || !mouse.inside || G.paused) return;
    const x = mouse.x, y = mouse.y;
    ctx.lineCap = 'round';
    if (hovered) {
      const r = 13 + Math.sin(now * 6) * 1.5;
      ctx.strokeStyle = 'rgba(30,18,8,0.8)'; ctx.lineWidth = 5;
      circle(ctx, x, y, r); ctx.stroke();
      ctx.strokeStyle = PAL.gold; ctx.lineWidth = 2.5;
      circle(ctx, x, y, r); ctx.stroke();
      ctx.fillStyle = PAL.gold; circle(ctx, x, y, 3); ctx.fill();
    } else {
      // the mouse only clicks objects now (the hero aims at the core): plain pointer dot
      ctx.fillStyle = 'rgba(30,18,8,0.75)'; circle(ctx, x, y, 5); ctx.fill();
      ctx.fillStyle = '#ffffff'; circle(ctx, x, y, 3); ctx.fill();
    }
    ctx.lineCap = 'butt';
  }

  // ===================================================================
  // Game flow / overlay
  // ===================================================================
  const overlay = document.getElementById('overlay');
  const panelStart = document.getElementById('panel-start');
  const panelEnd = document.getElementById('panel-end');

  function startGame() {
    newGame();
    state = 'playing';
    mouse.down = false;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    overlay.classList.add('hidden');
    wrap.classList.remove('blurred');
    wrap.classList.add('playing');
  }

  function finishEnding() {
    const won = G.ending.won;
    state = won ? 'won' : 'lost';
    const t = Math.min(G.t, CONFIG.gameDuration);
    const mm = Math.floor(t / 60), ss = Math.floor(t % 60).toString().padStart(2, '0');
    document.getElementById('end-ribbon').textContent = won ? 'Victory' : 'Defeat';
    document.getElementById('end-title').textContent = won ? 'The village survived!' : 'The village has fallen';
    document.getElementById('end-sub').textContent = won
      ? 'Night falls and the monsters retreat. You held the line for 10 minutes.'
      : `The town core was destroyed after ${mm}:${ss}.`;
    const builtTowers = G.spots.filter((s) => s.level > 0).length;
    const stats = [
      ['time', `${mm}:${ss}`, 'Time survived'],
      ['skull', `${G.kills}`, 'Enemies defeated'],
      ['coin', `${G.goldEarned}`, 'Gold earned'],
      ['tower', `${builtTowers} / 4`, 'Towers built'],
      ['hammer', `Lv ${G.forge.level}`, 'Weapon'],
    ];
    document.getElementById('end-stats').innerHTML = stats.map(([ico, v, l]) =>
      `<div class="stat"><span class="ico ico-${ico}"></span><b>${v}</b><small>${l}</small></div>`).join('');
    panelEnd.classList.toggle('win', won);
    panelEnd.classList.toggle('lose', !won);
    panelStart.classList.add('hidden');
    panelEnd.classList.remove('hidden');
    overlay.classList.remove('hidden');
    wrap.classList.add('blurred');
    wrap.classList.remove('playing');
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-again').addEventListener('click', startGame);

  // ===================================================================
  // Main loop
  // ===================================================================
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if ((state === 'playing' || state === 'ending') && !G.paused) {
      if (G.hitStop > 0) {
        G.hitStop -= dt;
      } else if (state === 'playing') {
        const steps = Math.ceil(TIME_SCALE);
        const sdt = dt * TIME_SCALE / steps;
        for (let i = 0; i < steps && state === 'playing'; i++) update(sdt);
      } else {
        updateEnding(dt);
      }
      updateHint(dt);
    }
    render();
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); });

  buildWorld();
  loadSprites(buildWorld);   // redraw the scenery once the textures are in
  newGame();
  wrap.classList.add('blurred');
  requestAnimationFrame(frame);
})();
