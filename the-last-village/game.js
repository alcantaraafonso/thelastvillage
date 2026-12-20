/* The Last Village — top-down town defense MVP
 * Plain canvas + vanilla JS. No dependencies, runs from file://.
 */
(() => {
  'use strict';

  // ===================================================================
  // CONFIG — all balance numbers live here
  // ===================================================================
  const W = 1280, H = 720;
  const HUD_H = 44;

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
      startInterval: 1.5, endInterval: 0.35,
      doubleSpawnMax: 0.6,                  // late-game chance that a spawn brings 2 enemies
      bruteStartTime: 45, bruteChanceStart: 0.10, bruteChanceEnd: 0.45,
      hpScaleSeconds: 240,                  // hp multiplier = 1 + t / this
      packStartTime: 300, packInterval: 25, packMin: 3, packMax: 5,
    },
    coin: { pickupRadius: 28, magnetRadius: 110, magnetSpeed: 420, life: 20, blinkTime: 4 },
  };

  const SPOT_POSITIONS = [[470, 215], [810, 215], [470, 478], [810, 478]];

  // Debug: ?speed=10 speeds up the game clock.
  const params = new URLSearchParams(location.search);
  const TIME_SCALE = Math.max(0.1, Math.min(50, parseFloat(params.get('speed')) || 1));

  // ===================================================================
  // Setup / utils
  // ===================================================================
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function weaponStats(level) {
    const w = CONFIG.weapon;
    return {
      dmg: w.baseDamage * Math.pow(w.dmgGrowth, level - 1),
      rate: w.baseRate * Math.pow(w.rateGrowth, level - 1),
    };
  }

  // ===================================================================
  // Input
  // ===================================================================
  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2, down: false, consumed: false };

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && state !== 'playing') startGame();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  function updateMousePos(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * W / r.width;
    mouse.y = (e.clientY - r.top) * H / r.height;
  }
  window.addEventListener('mousemove', updateMousePos);
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    updateMousePos(e);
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
  let state = 'menu';   // menu | playing | won | lost
  let G = null;

  function newGame() {
    G = {
      t: 0,
      gold: CONFIG.startGold,
      goldEarned: 0, kills: 0, towersBuilt: 0,
      player: { x: 640, y: 610, angle: -Math.PI / 2, cooldown: 0, recoil: 0 },
      core: { kind: 'core', x: 640, y: 330, w: 104, h: 92, hp: CONFIG.core.maxHp, flash: 0, pulse: 0, shake: 0 },
      forge: { kind: 'forge', x: 640, y: 482, w: 88, h: 62, level: 1, pulse: 0, shake: 0 },
      spots: SPOT_POSITIONS.map(([x, y]) => ({
        kind: 'spot', x, y, level: 0, cooldown: 0, angle: -Math.PI / 2, pulse: 0, shake: 0, showRange: 0,
      })),
      enemies: [], bullets: [], coins: [], particles: [], texts: [], rings: [],
      spawnTimer: 1.2,
      packTimer: 0,
      banner: null,
    };
  }

  function allObjects() { return [G.core, G.forge, ...G.spots]; }

  function objectAt(x, y) {
    for (const s of G.spots) {
      if (dist2(x, y, s.x, s.y) <= 32 * 32) return s;
    }
    for (const o of [G.core, G.forge]) {
      if (Math.abs(x - o.x) <= o.w / 2 + 6 && Math.abs(y - o.y) <= o.h / 2 + 6) return o;
    }
    return null;
  }

  function objectTop(o) {
    if (o.kind === 'spot') return o.y - 30 - (o.level > 0 ? o.level * 3 : 0);
    if (o.kind === 'core') return o.y - o.h / 2 - 26;  // roof sticks out
    return o.y - o.h / 2 - 14;
  }

  // ===================================================================
  // Upgrades (in-world clicks)
  // ===================================================================
  function getAction(o) {
    if (o.kind === 'spot') {
      if (o.level === 0) return { cost: CONFIG.tower.buildCost, tag: 'BUILD' };
      if (o.level < 3) return { cost: CONFIG.tower.upgradeCosts[o.level - 1], tag: 'UP' };
      return null;
    }
    if (o.kind === 'forge') {
      if (o.level - 1 < CONFIG.forgeCosts.length) return { cost: CONFIG.forgeCosts[o.level - 1], tag: 'UP' };
      return null;
    }
    if (o.kind === 'core') {
      if (o.hp < CONFIG.core.maxHp) return { cost: CONFIG.core.repairCost, tag: 'REPAIR' };
      return null;
    }
    return null;
  }

  function interact(o) {
    const top = objectTop(o);
    const a = getAction(o);
    if (!a) {
      addText(o.x, top - 10, o.kind === 'core' ? 'Already at full HP' : 'Max level!', '#d8d8d8', 16);
      return;
    }
    if (G.gold < a.cost) {
      addText(o.x, top - 10, `Need ${a.cost - G.gold} more gold`, '#ff6b6b', 16);
      o.shake = 0.3;
      return;
    }
    G.gold -= a.cost;
    addText(o.x, top - 10, `-${a.cost}`, '#ffd34d', 20);
    o.pulse = 1;

    if (o.kind === 'spot') {
      o.level++;
      o.showRange = 2;
      if (o.level === 1) { G.towersBuilt++; addText(o.x, o.y + 40, 'Tower built!', '#9fe0ff', 18); }
      else addText(o.x, o.y + 40, `Tower Lv${o.level}!`, '#9fe0ff', 18);
      addRing(o.x, o.y, CONFIG.tower.range[o.level - 1], '#9fe0ff');
    } else if (o.kind === 'forge') {
      o.level++;
      addText(o.x, o.y + 46, `Weapon Lv${o.level}!`, '#ffb36b', 18);
      addRing(o.x, o.y, 90, '#ff9a3c');
      burst(o.x, o.y - 20, '#ffb36b', 16, 200);
    } else if (o.kind === 'core') {
      const before = o.hp;
      o.hp = Math.min(CONFIG.core.maxHp, o.hp + CONFIG.core.repairAmount);
      addText(o.x, o.y + 60, `+${Math.round(o.hp - before)} HP`, '#7dff8a', 20);
      addRing(o.x, o.y, 110, '#7dff8a');
      burst(o.x, o.y, '#7dff8a', 14, 160);
    }
  }

  // ===================================================================
  // Effects
  // ===================================================================
  function addText(x, y, text, color, size = 16) {
    G.texts.push({ x, y, text, color, size, life: 1.1, maxLife: 1.1 });
  }
  function addRing(x, y, maxR, color) {
    G.rings.push({ x, y, maxR, color, life: 0.5, maxLife: 0.5 });
  }
  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(speed * 0.3, speed);
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.25, 0.55), maxLife: 0.55, color, size: rand(2, 4) });
    }
  }

  // ===================================================================
  // Spawning — continuous, no waves
  // ===================================================================
  function edgePoint() {
    const m = 30;
    switch (randInt(0, 3)) {
      case 0: return { x: rand(0, W), y: -m };
      case 1: return { x: W + m, y: rand(HUD_H, H) };
      case 2: return { x: rand(0, W), y: H + m };
      default: return { x: -m, y: rand(HUD_H, H) };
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
      flash: 0, lunge: 0, dead: false, wobble: rand(0, Math.PI * 2),
    });
  }

  function updateSpawner(dt) {
    const S = CONFIG.spawn;
    const f = clamp(G.t / CONFIG.gameDuration, 0, 1);

    G.spawnTimer -= dt;
    while (G.spawnTimer <= 0) {
      const count = Math.random() < S.doubleSpawnMax * f * f ? 2 : 1;
      for (let i = 0; i < count; i++) {
        let type = 'runner';
        if (G.t >= S.bruteStartTime) {
          const chance = lerp(S.bruteChanceStart, S.bruteChanceEnd, f);
          if (Math.random() < chance) type = 'brute';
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
    if (G.t >= CONFIG.gameDuration) { endGame(true); return; }

    updatePlayer(dt);
    updateSpawner(dt);
    updateEnemies(dt);
    updateTowers(dt);
    updateBullets(dt);
    updateCoins(dt);
    updateFx(dt);

    if (G.core.hp <= 0) { G.core.hp = 0; endGame(false); }
  }

  function updatePlayer(dt) {
    const p = G.player, r = CONFIG.player.radius;
    let dx = 0, dy = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
    const len = Math.hypot(dx, dy);
    if (len) {
      p.x += dx / len * CONFIG.player.speed * dt;
      p.y += dy / len * CONFIG.player.speed * dt;
    }
    p.x = clamp(p.x, r, W - r);
    p.y = clamp(p.y, HUD_H + r, H - r);
    p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    p.recoil = Math.max(0, p.recoil - dt * 8);

    p.cooldown = Math.max(0, p.cooldown - dt);
    if (mouse.down && !mouse.consumed && p.cooldown <= 0) {
      const ws = weaponStats(G.forge.level);
      const W_ = CONFIG.weapon;
      const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
      G.bullets.push({
        x: p.x + ca * 20, y: p.y + sa * 20,
        vx: ca * W_.bulletSpeed, vy: sa * W_.bulletSpeed,
        r: W_.bulletRadius + Math.min(3, (G.forge.level - 1) * 0.5),
        dmg: ws.dmg, life: W_.bulletLife, target: null, speed: W_.bulletSpeed,
        color: G.forge.level >= 4 ? '#ffb347' : '#fff3a8', fromPlayer: true,
      });
      p.cooldown = 1 / ws.rate;
      p.recoil = 1;
    }
  }

  function updateEnemies(dt) {
    const core = G.core, coreR = CONFIG.core.radius;
    for (const e of G.enemies) {
      const dx = core.x - e.x, dy = core.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.wobble += dt * (e.type === 'runner' ? 14 : 6);
      e.flash = Math.max(0, e.flash - dt);
      e.lunge = Math.max(0, e.lunge - dt);
      if (d > coreR + e.r) {
        e.x += dx / d * e.speed * dt;
        e.y += dy / d * e.speed * dt;
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackInterval;
          core.hp -= e.damage;
          core.flash = 0.15;
          e.lunge = 0.15;
          burst(e.x + dx / d * e.r, e.y + dy / d * e.r, '#ff5a4a', 4, 120);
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
      if (s.level === 0) continue;
      s.cooldown = Math.max(0, s.cooldown - dt);
      const range = T.range[s.level - 1];
      let target = null, best = Infinity;
      for (const e of G.enemies) {
        if (e.dead) continue;
        const rr = range + e.r;
        if (dist2(s.x, s.y, e.x, e.y) <= rr * rr) {
          const dc = dist2(e.x, e.y, core.x, core.y);
          if (dc < best) { best = dc; target = e; }
        }
      }
      if (target) {
        s.angle = Math.atan2(target.y - s.y, target.x - s.x);
        if (s.cooldown <= 0) {
          const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
          G.bullets.push({
            x: s.x + ca * 18, y: s.y + sa * 18,
            vx: ca * T.projectileSpeed, vy: sa * T.projectileSpeed,
            r: 4 + s.level, dmg: T.damage[s.level - 1], life: 1.5,
            target, speed: T.projectileSpeed,
            color: ['#9fe0ff', '#7dffb0', '#ffe066'][s.level - 1], fromPlayer: false,
          });
          s.cooldown = 1 / T.rate[s.level - 1];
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
    burst(e.x, e.y, '#fff', 3, 140);
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      G.kills++;
      burst(e.x, e.y, e.type === 'brute' ? '#b46ad6' : '#ff6b5a', e.type === 'brute' ? 18 : 10, 220);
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
        const rr = e.r + b.r;
        if (dist2(b.x, b.y, e.x, e.y) <= rr * rr) {
          damageEnemy(e, b.dmg, b);
          b.life = 0;
          break;
        }
      }
    }
    G.bullets = G.bullets.filter((b) => b.life > 0);
    G.enemies = G.enemies.filter((e) => !e.dead);
  }

  function updateCoins(dt) {
    const C = CONFIG.coin, p = G.player;
    const fr = Math.exp(-5 * dt);
    for (const c of G.coins) {
      c.vx *= fr; c.vy *= fr;
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.x = clamp(c.x, 8, W - 8);
      c.y = clamp(c.y, HUD_H + 8, H - 8);
      c.life -= dt;
      c.bob += dt * 5;
      const d = Math.sqrt(dist2(c.x, c.y, p.x, p.y));
      if (d < C.pickupRadius) {
        c.life = 0;
        G.gold += c.value;
        G.goldEarned += c.value;
        addText(c.x, c.y - 10, `+${c.value}`, '#ffd34d', 15);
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
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.9; pt.vy *= 0.9;
      pt.life -= dt;
    }
    G.particles = G.particles.filter((pt) => pt.life > 0);
    for (const t of G.texts) { t.y -= 36 * dt; t.life -= dt; }
    G.texts = G.texts.filter((t) => t.life > 0);
    for (const r of G.rings) r.life -= dt;
    G.rings = G.rings.filter((r) => r.life > 0);
    for (const o of allObjects()) {
      o.pulse = Math.max(0, o.pulse - dt * 2.5);
      o.shake = Math.max(0, o.shake - dt);
    }
    G.core.flash = Math.max(0, G.core.flash - dt);
    if (G.banner) { G.banner.life -= dt; if (G.banner.life <= 0) G.banner = null; }
  }

  // ===================================================================
  // Rendering
  // ===================================================================
  const bg = document.createElement('canvas');
  function buildBackground() {
    bg.width = W * DPR; bg.height = H * DPR;
    const b = bg.getContext('2d');
    b.setTransform(DPR, 0, 0, DPR, 0, 0);
    b.fillStyle = '#4a7a3a';
    b.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      b.fillStyle = Math.random() < 0.5 ? 'rgba(30,60,25,0.35)' : 'rgba(120,170,80,0.25)';
      b.beginPath();
      b.ellipse(rand(0, W), rand(0, H), rand(6, 26), rand(4, 14), rand(0, Math.PI), 0, Math.PI * 2);
      b.fill();
    }
    // dirt roads from each edge toward the town
    b.strokeStyle = 'rgba(140,110,65,0.55)';
    b.lineCap = 'round';
    b.lineWidth = 46;
    for (const [x, y] of [[640, -40], [640, H + 40], [-40, 350], [W + 40, 350]]) {
      b.beginPath(); b.moveTo(x, y); b.lineTo(640, 350); b.stroke();
    }
    // town ground
    b.fillStyle = '#a58c5c';
    b.beginPath(); b.ellipse(640, 350, 300, 232, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = 'rgba(80,60,30,0.15)';
    for (let i = 0; i < 70; i++) {
      const a = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random());
      b.beginPath(); b.arc(640 + Math.cos(a) * 280 * rr, 350 + Math.sin(a) * 215 * rr, rand(2, 6), 0, Math.PI * 2); b.fill();
    }
    // palisade
    b.strokeStyle = '#5b4326';
    b.lineWidth = 7;
    b.setLineDash([16, 10]);
    b.beginPath(); b.ellipse(640, 350, 300, 232, 0, 0, Math.PI * 2); b.stroke();
    b.setLineDash([]);
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    if (!G) return;

    const hovered = state === 'playing' ? objectAt(mouse.x, mouse.y) : null;
    canvas.style.cursor = hovered ? 'pointer' : 'crosshair';

    // range rings (hovered spot/tower or just built)
    for (const s of G.spots) {
      const show = (hovered === s) || s.showRange > 0;
      if (!show) continue;
      const lvl = hovered === s && s.level < 3 ? s.level + 1 : s.level;
      if (lvl === 0) continue;
      const r = CONFIG.tower.range[lvl - 1];
      ctx.fillStyle = 'rgba(159,224,255,0.08)';
      ctx.strokeStyle = 'rgba(159,224,255,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const s of G.spots) drawSpot(s, hovered === s);
    drawCore(G.core, hovered === G.core);
    drawForge(G.forge, hovered === G.forge);

    for (const c of G.coins) drawCoin(c);
    for (const e of G.enemies) drawEnemy(e);
    for (const b of G.bullets) {
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }
    drawPlayer(G.player);

    for (const pt of G.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    for (const r of G.rings) {
      const k = 1 - r.life / r.maxLife;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.maxR * (0.3 + 0.7 * k), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const o of allObjects()) drawPriceTag(o);

    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.life / t.maxLife * 1.5, 0, 1);
      drawOutlinedText(t.text, t.x, t.y, `bold ${t.size}px system-ui, sans-serif`, t.color);
    }
    ctx.globalAlpha = 1;

    // low-HP danger vignette
    const hpFrac = G.core.hp / CONFIG.core.maxHp;
    if (state === 'playing' && hpFrac < 0.3) {
      const a = (0.3 - hpFrac) * (0.8 + 0.4 * Math.sin(performance.now() / 150));
      const grd = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9);
      grd.addColorStop(0, 'rgba(255,0,0,0)');
      grd.addColorStop(1, `rgba(200,0,0,${clamp(a, 0, 0.5)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
    }

    if (hovered) drawTooltip(hovered);
    drawHUD();
    drawHint();
  }

  function drawOutlinedText(text, x, y, font, color, align = 'center') {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function canAfford(o) {
    const a = getAction(o);
    return a && G.gold >= a.cost;
  }

  function shakeOffset(o) { return o.shake > 0 ? Math.sin(o.shake * 60) * 4 : 0; }

  function affordGlow(o, x, y, r) {
    if (state !== 'playing' || !canAfford(o)) return;
    const a = 0.35 + 0.25 * Math.sin(performance.now() / 220);
    ctx.strokeStyle = `rgba(255,211,77,${a})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }

  function drawSpot(s, hover) {
    const x = s.x + shakeOffset(s), y = s.y;
    const sc = 1 + s.pulse * 0.2;
    if (s.level === 0) {
      affordGlow(s, x, y, 30);
      ctx.fillStyle = hover ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
      ctx.strokeStyle = hover ? '#fff' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
      return;
    }
    const r = (18 + s.level * 3) * sc;
    affordGlow(s, x, y, r + 8);
    // stone base
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 5, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hover ? '#a9a39a' : '#8c867c';
    ctx.strokeStyle = '#4a463f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // turret
    const col = ['#4fa3d9', '#3cc47c', '#e8b923'][s.level - 1];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#333';
    ctx.fillRect(0, -4 - s.level, r + 6, 8 + s.level * 2);
    ctx.restore();
    ctx.fillStyle = col;
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // level pips
    for (let i = 0; i < s.level; i++) {
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(x - (s.level - 1) * 6 + i * 12, y + r + 8, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawCore(c, hover) {
    const x = c.x + shakeOffset(c), y = c.y;
    const sc = 1 + c.pulse * 0.08;
    const w = c.w * sc, h = c.h * sc;
    affordGlow(c, x, y, 72);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x - w / 2 + 6, y - h / 2 + 10, w, h);
    // walls
    ctx.fillStyle = hover ? '#e2bd85' : '#d1aa70';
    ctx.strokeStyle = '#5b4326';
    ctx.lineWidth = 3;
    ctx.fillRect(x - w / 2, y - h / 2 + 18, w, h - 18);
    ctx.strokeRect(x - w / 2, y - h / 2 + 18, w, h - 18);
    // roof
    ctx.fillStyle = '#a33b2b';
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 10, y - h / 2 + 22);
    ctx.lineTo(x, y - h / 2 - 22);
    ctx.lineTo(x + w / 2 + 10, y - h / 2 + 22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // door + windows
    ctx.fillStyle = '#5b3a1c';
    ctx.fillRect(x - 11, y + h / 2 - 30, 22, 30);
    ctx.fillStyle = '#ffe28a';
    ctx.fillRect(x - w / 2 + 14, y - 4, 16, 14);
    ctx.fillRect(x + w / 2 - 30, y - 4, 16, 14);
    // flag
    ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - h / 2 - 22); ctx.lineTo(x, y - h / 2 - 46); ctx.stroke();
    ctx.fillStyle = '#3f8fe0';
    const wave = Math.sin(performance.now() / 200) * 3;
    ctx.beginPath(); ctx.moveTo(x, y - h / 2 - 46); ctx.lineTo(x + 20, y - h / 2 - 41 + wave); ctx.lineTo(x, y - h / 2 - 35); ctx.fill();
    // hit flash
    if (c.flash > 0) {
      ctx.fillStyle = `rgba(255,40,40,${c.flash * 3})`;
      ctx.fillRect(x - w / 2, y - h / 2 + 18, w, h - 18);
    }
    // hp bar
    const frac = clamp(c.hp / CONFIG.core.maxHp, 0, 1);
    const bw = 110, by = y + h / 2 + 8;
    ctx.fillStyle = '#222';
    ctx.fillRect(x - bw / 2 - 2, by - 2, bw + 4, 12);
    ctx.fillStyle = frac > 0.5 ? '#5ad15a' : frac > 0.25 ? '#e8c23a' : '#e04a3a';
    ctx.fillRect(x - bw / 2, by, bw * frac, 8);
    drawOutlinedText('TOWN CORE', x, by + 20, 'bold 12px system-ui, sans-serif', '#fff');
  }

  function drawForge(f, hover) {
    const x = f.x + shakeOffset(f), y = f.y;
    const sc = 1 + f.pulse * 0.1;
    const w = f.w * sc, h = f.h * sc;
    affordGlow(f, x, y, 56);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x - w / 2 + 5, y - h / 2 + 7, w, h);
    ctx.fillStyle = hover ? '#7a7570' : '#5f5a55';
    ctx.strokeStyle = '#2a2724';
    ctx.lineWidth = 3;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    // chimney with glow
    ctx.fillStyle = '#3d3936';
    ctx.fillRect(x + w / 2 - 22, y - h / 2 - 16, 14, 18);
    const glow = 0.6 + 0.3 * Math.sin(performance.now() / 120);
    ctx.fillStyle = `rgba(255,140,40,${glow})`;
    ctx.fillRect(x - w / 2 + 10, y + 2, 24, 16);
    // anvil
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 12); ctx.lineTo(x + 26, y - 12); ctx.lineTo(x + 20, y - 4);
    ctx.lineTo(x + 14, y - 4); ctx.lineTo(x + 16, y + 8); ctx.lineTo(x + 2, y + 8);
    ctx.lineTo(x + 4, y - 4); ctx.lineTo(x - 2, y - 4); ctx.closePath(); ctx.fill();
    drawOutlinedText(`FORGE  Lv${f.level}`, x, y + h / 2 + 12, 'bold 12px system-ui, sans-serif', '#ffb36b');
  }

  function drawPriceTag(o) {
    if (state !== 'playing') return;
    const a = getAction(o);
    let label, color;
    if (!a) {
      if (o.kind === 'core') return;     // full HP: no tag, less clutter
      label = 'MAX'; color = '#bbb';
    } else {
      label = `${a.tag} ${a.cost}`;
      color = G.gold >= a.cost ? '#ffd34d' : '#9a9a9a';
    }
    ctx.font = 'bold 13px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + (a ? 18 : 0);
    const x = o.x + shakeOffset(o), y = objectTop(o) - 4;
    ctx.fillStyle = 'rgba(20,16,10,0.8)';
    roundRect(x - tw / 2 - 7, y - 11, tw + 14, 22, 8);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    let tx = x - tw / 2;
    if (a) { drawCoinIcon(tx + 6, y, 6, G.gold >= a.cost); tx += 18; }
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx, y + 1);
  }

  function drawCoinIcon(x, y, r, bright = true) {
    ctx.fillStyle = bright ? '#ffd34d' : '#8a8a8a';
    ctx.strokeStyle = bright ? '#9a6a00' : '#555';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function drawCoin(c) {
    if (c.life < CONFIG.coin.blinkTime && Math.floor(c.life * 8) % 2 === 0) return;
    const y = c.y + Math.sin(c.bob) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 7, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    drawCoinIcon(c.x, y, 6);
    ctx.fillStyle = '#fff6c4';
    ctx.fillRect(c.x - 2, y - 3, 2, 3);
  }

  function drawEnemy(e) {
    const bob = Math.sin(e.wobble) * (e.type === 'runner' ? 2 : 1.2);
    const x = e.x, y = e.y + bob;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.8, e.r, e.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();

    const ang = Math.atan2(G.core.y - e.y, G.core.x - e.x);
    const lx = e.lunge > 0 ? Math.cos(ang) * 6 : 0, ly = e.lunge > 0 ? Math.sin(ang) * 6 : 0;
    const flash = e.flash > 0;

    if (e.type === 'runner') {
      ctx.fillStyle = flash ? '#fff' : '#e0473c';
      ctx.strokeStyle = '#6b1410';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + lx, y + ly, e.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = flash ? '#fff' : '#8e44ad';
      ctx.strokeStyle = '#3a1050';
      ctx.lineWidth = 3;
      // horns
      ctx.save();
      ctx.translate(x + lx, y + ly); ctx.rotate(ang);
      ctx.fillStyle = flash ? '#fff' : '#e6dcc8';
      ctx.beginPath(); ctx.moveTo(4, -e.r + 2); ctx.lineTo(e.r + 4, -e.r - 4); ctx.lineTo(10, -e.r + 10); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, e.r - 2); ctx.lineTo(e.r + 4, e.r + 4); ctx.lineTo(10, e.r - 10); ctx.fill();
      ctx.restore();
      ctx.fillStyle = flash ? '#fff' : '#8e44ad';
      ctx.beginPath(); ctx.arc(x + lx, y + ly, e.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // eyes facing the core
    const ex = Math.cos(ang), ey = Math.sin(ang), px = -ey, py = ex;
    const ed = e.r * 0.45, es = e.r * 0.32;
    ctx.fillStyle = '#fff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + lx + ex * ed + px * side * es, y + ly + ey * ed + py * side * es, e.r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // hp bar
    if (e.hp < e.maxHp) {
      const bw = e.r * 2, frac = clamp(e.hp / e.maxHp, 0, 1);
      ctx.fillStyle = '#222';
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, bw, 4);
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, bw * frac, 4);
    }
  }

  function drawPlayer(p) {
    const r = CONFIG.player.radius;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.8, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    // pickup radius hint
    ctx.strokeStyle = 'rgba(255,211,77,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, CONFIG.coin.magnetRadius, 0, Math.PI * 2); ctx.stroke();
    // gun
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(4 - p.recoil * 3, -4, 22, 8);
    ctx.restore();
    // body
    ctx.fillStyle = '#3fa7ff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1d5f99';
    ctx.beginPath(); ctx.arc(p.x + Math.cos(p.angle) * 5, p.y + Math.sin(p.angle) * 5, 5, 0, Math.PI * 2); ctx.fill();
  }

  function tooltipLines(o) {
    const T = CONFIG.tower;
    if (o.kind === 'spot') {
      if (o.level === 0) return ['Tower Spot', `Click: Build tower (${T.buildCost} gold)`, 'Towers shoot nearby enemies automatically'];
      const i = o.level - 1;
      if (o.level < 3) {
        return [`Tower  Lv${o.level}`, `Click: Upgrade (${T.upgradeCosts[i]} gold)`,
          `Damage ${T.damage[i]} → ${T.damage[i + 1]}   Range ${T.range[i]} → ${T.range[i + 1]}`,
          `Fire rate ${T.rate[i]}/s → ${T.rate[i + 1]}/s`];
      }
      return [`Tower  Lv${o.level} (MAX)`, `Damage ${T.damage[i]}   Range ${T.range[i]}   ${T.rate[i]}/s`];
    }
    if (o.kind === 'core') {
      const hp = `HP ${Math.ceil(o.hp)} / ${CONFIG.core.maxHp}`;
      if (o.hp >= CONFIG.core.maxHp) return ['Town Core', hp, 'Fully repaired. Protect it!'];
      return ['Town Core', hp, `Click: Repair +${CONFIG.core.repairAmount} HP (${CONFIG.core.repairCost} gold)`];
    }
    if (o.kind === 'forge') {
      const cur = weaponStats(o.level);
      if (o.level - 1 >= CONFIG.forgeCosts.length) {
        return [`Forge  Weapon Lv${o.level} (MAX)`, `Damage ${cur.dmg.toFixed(1)}   Fire rate ${cur.rate.toFixed(1)}/s`];
      }
      const nxt = weaponStats(o.level + 1);
      return [`Forge  Weapon Lv${o.level}`, `Click: Upgrade weapon (${CONFIG.forgeCosts[o.level - 1]} gold)`,
        `Damage ${cur.dmg.toFixed(1)} → ${nxt.dmg.toFixed(1)}`,
        `Fire rate ${cur.rate.toFixed(1)}/s → ${nxt.rate.toFixed(1)}/s`];
    }
    return [];
  }

  function drawTooltip(o) {
    const lines = tooltipLines(o);
    ctx.font = '14px system-ui, sans-serif';
    let w = 0;
    for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
    w += 20;
    const lh = 19, h = lines.length * lh + 12;
    let x = mouse.x + 18, y = mouse.y + 18;
    if (x + w > W - 6) x = mouse.x - w - 12;
    if (y + h > H - 6) y = mouse.y - h - 12;
    ctx.fillStyle = 'rgba(20,16,10,0.92)';
    roundRect(x, y, w, h, 8); ctx.fill();
    ctx.strokeStyle = '#a07a3e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => {
      ctx.font = i === 0 ? 'bold 14px system-ui, sans-serif' : '14px system-ui, sans-serif';
      ctx.fillStyle = i === 0 ? '#ffd34d' : (l.startsWith('Click') ? '#fff' : '#cfc6b0');
      ctx.fillText(l, x + 10, y + 7 + i * lh);
    });
  }

  function drawHUD() {
    if (state === 'menu') return;
    ctx.fillStyle = 'rgba(15,12,8,0.7)';
    ctx.fillRect(0, 0, W, HUD_H);

    // gold
    drawCoinIcon(26, HUD_H / 2, 10);
    drawOutlinedText(`${G.gold}`, 44, HUD_H / 2 + 1, 'bold 24px system-ui, sans-serif', '#ffd34d', 'left');

    // kills
    drawOutlinedText(`Kills ${G.kills}`, 150, HUD_H / 2 + 1, 'bold 16px system-ui, sans-serif', '#ddd', 'left');

    // timer
    const rem = Math.max(0, CONFIG.gameDuration - G.t);
    const mm = Math.floor(rem / 60), ss = Math.floor(rem % 60);
    drawOutlinedText('SURVIVE', W / 2 - 78, HUD_H / 2 + 1, 'bold 13px system-ui, sans-serif', '#cfc6b0');
    drawOutlinedText(`${mm}:${ss.toString().padStart(2, '0')}`, W / 2 + 6, HUD_H / 2 + 1,
      'bold 28px system-ui, sans-serif', rem < 60 ? '#7dff8a' : '#fff');

    // core hp
    const frac = clamp(G.core.hp / CONFIG.core.maxHp, 0, 1);
    const bx = W - 470, bw = 220;
    drawOutlinedText('TOWN', bx - 10, HUD_H / 2 + 1, 'bold 14px system-ui, sans-serif', '#cfc6b0', 'right');
    ctx.fillStyle = '#222';
    ctx.fillRect(bx, 12, bw, 20);
    ctx.fillStyle = frac > 0.5 ? '#5ad15a' : frac > 0.25 ? '#e8c23a' : '#e04a3a';
    ctx.fillRect(bx, 12, bw * frac, 20);
    if (G.core.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(bx, 12, bw * frac, 20); }
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(bx, 12, bw, 20);
    drawOutlinedText(`${Math.ceil(G.core.hp)} / ${CONFIG.core.maxHp}`, bx + bw / 2, HUD_H / 2 + 1, 'bold 13px system-ui, sans-serif', '#fff');

    // weapon
    drawOutlinedText(`Weapon Lv${G.forge.level}`, W - 20, HUD_H / 2 + 1, 'bold 16px system-ui, sans-serif', '#ffb36b', 'right');
  }

  function currentHint() {
    if (G.banner) return { text: G.banner.text, color: '#ff8a7a' };
    if (G.t < 8) return { text: 'WASD to move  ·  Aim with the mouse  ·  Hold LEFT CLICK to shoot', color: '#fff' };
    if (G.towersBuilt === 0 && G.gold >= CONFIG.tower.buildCost) return { text: 'You have gold! Click a TOWER SPOT (+) to build a tower', color: '#ffd34d' };
    if (G.core.hp < CONFIG.core.maxHp * 0.5 && G.gold >= CONFIG.core.repairCost) return { text: 'The town is damaged! Click the TOWN CORE to repair it', color: '#7dff8a' };
    if (G.forge.level === 1 && G.gold >= CONFIG.forgeCosts[0] && G.t > 30) return { text: 'Click the FORGE to upgrade your weapon', color: '#ffb36b' };
    if (G.t < 25 && G.coins.length) return { text: 'Walk near gold coins to collect them', color: '#ffd34d' };
    return null;
  }

  function drawHint() {
    if (state !== 'playing') return;
    const h = currentHint();
    if (!h) return;
    ctx.font = 'bold 18px system-ui, sans-serif';
    const w = ctx.measureText(h.text).width + 36;
    ctx.fillStyle = 'rgba(15,12,8,0.72)';
    roundRect(W / 2 - w / 2, H - 52, w, 36, 10); ctx.fill();
    drawOutlinedText(h.text, W / 2, H - 34, 'bold 18px system-ui, sans-serif', h.color);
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
    overlay.classList.add('hidden');
  }

  function endGame(won) {
    state = won ? 'won' : 'lost';
    const t = Math.min(G.t, CONFIG.gameDuration);
    const mm = Math.floor(t / 60), ss = Math.floor(t % 60).toString().padStart(2, '0');
    document.getElementById('end-title').textContent = won ? 'The village survived!' : 'The village has fallen';
    document.getElementById('end-title').style.color = won ? '#7dff8a' : '#ff6b5a';
    document.getElementById('end-sub').textContent = won
      ? 'You held the line for 10 full minutes.'
      : `The town core was destroyed after ${mm}:${ss}.`;
    const builtTowers = G.spots.filter((s) => s.level > 0).length;
    document.getElementById('end-stats').innerHTML =
      `Time survived: <b>${mm}:${ss}</b><br>` +
      `Enemies defeated: <b>${G.kills}</b><br>` +
      `Gold earned: <b class="gold">${G.goldEarned}</b><br>` +
      `Towers: <b>${builtTowers}</b> &middot; Weapon: <b>Lv${G.forge.level}</b>`;
    panelStart.classList.add('hidden');
    panelEnd.classList.remove('hidden');
    overlay.classList.remove('hidden');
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
    if (state === 'playing') {
      const steps = Math.ceil(TIME_SCALE);
      const sdt = dt * TIME_SCALE / steps;
      for (let i = 0; i < steps && state === 'playing'; i++) update(sdt);
    }
    render();
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); });

  buildBackground();
  newGame();
  requestAnimationFrame(frame);
})();
