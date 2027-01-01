/* Nebula Walker — Master Nebula. Original side-scrolling action game. */
(function () {
  "use strict";
  const Art = window.NWArt, Audio = window.NWAudio, LEVELS = window.NWLevels;
  const TAU = Math.PI * 2;
  const W = 1280, H = 720, GY = 640;
  const STEP = 1 / 60;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");
  const touchEl = document.getElementById("touch");

  // ---------- persistence ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("nebulaWalker." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("nebulaWalker." + k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- input ----------
  const keys = {};
  const pressed = {};   // edge-triggered, consumed per tick
  const touchState = {};
  const padPrev = {};
  const BIND = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ArrowUp: "jump", KeyW: "jump", Space: "jump", KeyZ: "jump",
    ArrowDown: "down", KeyS: "down",
    KeyX: "kick", KeyJ: "kick",
    KeyC: "spin", KeyK: "spin",
    KeyV: "dance", KeyL: "dance", ShiftLeft: "dance", ShiftRight: "dance",
    Escape: "pause", KeyP: "pause", Enter: "start",
    KeyM: "mute", NumpadEnter: "start",
  };
  function press(b) { if (!keys[b]) pressed[b] = true; keys[b] = true; }
  function release(b) { keys[b] = false; }
  window.addEventListener("keydown", (e) => {
    Audio.ensure();
    const b = BIND[e.code];
    if (b) { e.preventDefault(); if (!e.repeat) press(b); }
    if ((e.code === "Space" || e.code === "Enter") && !e.repeat) press("confirm");
    if ((e.code === "ArrowUp" || e.code === "KeyW") && !e.repeat) press("menuUp");
    if (e.code === "KeyM" && !e.repeat) { Audio.toggleMute(); }
  });
  window.addEventListener("keyup", (e) => { const b = BIND[e.code]; if (b) release(b); if (e.code === "Space" || e.code === "Enter") release("confirm"); if (e.code === "ArrowUp" || e.code === "KeyW") release("menuUp"); });
  window.addEventListener("pointerdown", () => Audio.ensure(), { passive: true });

  // touch buttons
  const touchPointers = new Map();
  function setTouch(btn, on) {
    if (btn === "pause") { if (on) press("pause"); else release("pause"); return; }
    if (on) press(btn); else release(btn);
    touchState[btn] = on;
  }
  touchEl.querySelectorAll("[data-btn]").forEach((el) => {
    const btn = el.dataset.btn;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); Audio.ensure();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      touchPointers.set(e.pointerId, btn);
      el.classList.add("held");
      setTouch(btn, true);
    });
    const end = (e) => {
      if (touchPointers.get(e.pointerId) === btn) touchPointers.delete(e.pointerId);
      el.classList.remove("held");
      setTouch(btn, false);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  // slide across d-pad
  const dpad = document.getElementById("dpad");
  dpad.addEventListener("pointermove", (e) => {
    if (!touchPointers.has(e.pointerId)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const b = el && el.dataset ? el.dataset.btn : null;
    const prev = touchPointers.get(e.pointerId);
    if (b && b !== prev && ["up", "down", "left", "right"].includes(b)) {
      const pb = prev === "up" ? "jump" : prev;
      release(pb);
      touchPointers.set(e.pointerId, b);
      press(b === "up" ? "jump" : b);
      dpad.querySelectorAll(".dbtn").forEach((x) => x.classList.toggle("held", x.dataset.btn === b));
    }
  });

  function pollGamepad() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      if (!gp) continue;
      const map = { 0: "jump", 1: "kick", 2: "spin", 3: "dance", 9: "pause", 12: "jump", 13: "down", 14: "left", 15: "right", 5: "spin", 4: "dance", 7: "kick", 2.5: "kick" };
      const st = {};
      gp.buttons.forEach((bt, i) => { const b = map[i]; if (b && bt.pressed) st[b] = true; });
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (ax < -0.4) st.left = true;
      if (ax > 0.4) st.right = true;
      if (ay > 0.6) st.down = true;
      if (ay < -0.6) st.jump = true;
      for (const b of ["left", "right", "jump", "down", "kick", "spin", "dance", "pause"]) {
        const k = "pad_" + b;
        if (st[b] && !padPrev[k]) press(b);
        if (!st[b] && padPrev[k]) release(b);
        padPrev[k] = !!st[b];
      }
      if (gp.buttons.some((b) => b.pressed)) Audio.ensure();
    }
  }

  // ---------- helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  function aabb(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
  // seeded rng for backgrounds
  function mulberry(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- state ----------
  const G = {
    mode: "title", // title, controls, playing, paused, clear, gameover, victory
    menuIdx: 0,
    pauseIdx: 0,
    level: 0,
    score: 0,
    hi: store.get("hi", 0),
    progress: store.get("progress", 1), // highest level reached (1-based)
    lives: 3,
    time: 0,
    shake: 0,
    flash: 0,
    flashColor: "255,255,255",
    camX: 0,
    beat: 0,
    beatPulse: 0,
    msg: null,
    msgT: 0,
    trans: 0,
    transTo: null,
    demoT: 0,
  };
  Audio.beatListeners.push((i) => { G.beat = i; G.beatPulse = 1; });

  let P, enemies, hides, shots, estars, parts, floats, dog, boss, level, rescued, total, companionOut, exitOpen, danceT, danceActive, levelT, keeper;

  function say(text, dur) { G.msg = text; G.msgT = dur || 2.5; }
  function addScore(n, x, y) {
    G.score += n;
    if (G.score > G.hi) { G.hi = G.score; store.set("hi", G.hi); }
    if (x != null) floats.push({ x, y, text: "+" + n, t: 1 });
  }
  function shake(n) { G.shake = Math.max(G.shake, n); }

  // particles
  function burst(x, y, n, colors, speed, life, size) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(speed * 0.3, speed);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(life * 0.5, life), max: life, color: colors[i % colors.length], size: rand(size * 0.5, size), g: 0, kind: "glow" });
    }
  }
  function sparkle(x, y, color) {
    parts.push({ x, y, vx: rand(-20, 20), vy: rand(-40, -10), life: rand(0.4, 0.9), max: 0.9, color, size: rand(1.5, 3.5), g: 0, kind: "glow" });
  }

  // ---------- level setup ----------
  function loadLevel(i, keepScore) {
    G.level = i;
    level = LEVELS[i];
    if (!keepScore) {}
    P = {
      x: 120, y: GY, vx: 0, vy: 0, facing: 1, onGround: true,
      state: "idle", anim: 0, t: 0,
      coyote: 0, jbuf: 0, dashT: 0, dashCd: 0, spinT: 0, spinCd: 0, kickT: 0, kickHit: false,
      inv: 0, hp: 3, charge: 0.35, mechT: 0, fireT: 0, fireCd: 0, shieldHit: 0,
      dancePhase: 0, lastTap: { left: -9, right: -9 }, trail: [], dead: false, deadT: 0,
      dropT: 0,
    };
    enemies = level.enemies.map((e, idx) => ({
      type: e.type, x: e.x, y: e.y, homeX: e.x, homeY: e.y, vx: 0, vy: 0, facing: -1,
      hp: e.type === "agent" ? 3 : e.type === "hover" ? 3 : 2,
      t: rand(0, 5), anim: 0, cd: rand(1, 3), state: "patrol", stun: 0, dance: false,
      dead: false, flash: 0, charge: 0, id: idx, hurtCd: 0,
    }));
    hides = level.hides.map((h) => ({ x: h.x, y: h.y, kind: h.kind, open: 0, opened: false, pop: 0 }));
    shots = []; estars = []; parts = []; floats = [];
    dog = { active: false, x: 0, y: GY, facing: 1, anim: 0, moving: false, used: false, state: "none", t: 0, scale: 1 };
    boss = null;
    rescued = 0; total = hides.length;
    companionOut = false; exitOpen = false;
    danceT = 0; danceActive = false;
    levelT = 0;
    G.camX = 0;
    keeper = level.keeper ? { x: level.width - 230, y: GY, facing: -1 } : null;
    Audio.playMusic(level.music);
    say(level.sub.toUpperCase() + " — " + level.name, 2.6);
    if (G.level + 1 > G.progress) { G.progress = G.level + 1; store.set("progress", G.progress); }
  }

  function startGame(lvl) {
    G.score = 0; G.lives = 3;
    loadLevel(lvl || 0);
    G.mode = "playing";
  }

  // ---------- player ----------
  function playerBox() {
    if (P.mechT > 0) return { x: P.x - 40, y: P.y - 170, w: 80, h: 170 };
    return { x: P.x - 16, y: P.y - 86, w: 32, h: 86 };
  }

  function solids() {
    const arr = [{ x: -200, y: GY, w: level.width + 400, h: 200, ground: true }];
    for (const p of level.plats) arr.push({ x: p[0], y: p[1], w: p[2], h: p[3] });
    return arr;
  }

  function movePlayer(dt) {
    const mech = P.mechT > 0;
    const left = keys.left, right = keys.right;
    let dir = (right ? 1 : 0) - (left ? 1 : 0);
    const speed = mech ? 250 : 310;

    // double-tap dash
    for (const d of ["left", "right"]) {
      if (pressed[d]) {
        const now = G.time;
        if (!mech && now - P.lastTap[d] < 0.26 && P.dashCd <= 0 && P.spinT <= 0) {
          P.dashT = 0.2; P.dashCd = 0.45; P.facing = d === "left" ? -1 : 1;
          Audio.sfx("dash");
          burst(P.x, P.y - 40, 10, ["#4fe3ff", "#ffd36a"], 160, 0.4, 4);
        }
        P.lastTap[d] = now;
      }
    }

    if (P.dashT > 0) {
      P.vx = P.facing * 760;
      P.dashT -= dt;
    } else if (P.kickT > 0 && P.onGround) {
      P.vx *= 0.8;
    } else {
      const target = dir * speed;
      const acc = P.onGround ? 2600 : 1800;
      if (dir !== 0) {
        P.vx += clamp(target - P.vx, -acc * dt, acc * dt);
        if (!(keys.down && !mech)) P.facing = dir;
      } else {
        const fr = P.onGround ? 3000 : 900;
        P.vx -= clamp(P.vx, -fr * dt, fr * dt);
      }
    }
    P.dashCd -= dt;

    // jump
    if (pressed.jump) P.jbuf = 0.12;
    P.jbuf -= dt;
    if (P.jbuf > 0 && (P.onGround || P.coyote > 0) && P.kickT <= 0) {
      if (keys.down && !level.plats) {}
      // drop through platform
      if (keys.down && P.onGround && !onGroundFloor()) {
        P.dropT = 0.2; P.y += 2;
      } else {
        P.vy = mech ? -760 : -830;
        P.onGround = false; P.coyote = 0; P.jbuf = 0;
        Audio.sfx("jump");
        burst(P.x, P.y, 6, ["#4fe3ff"], 120, 0.35, 3);
      }
    }
    if (!keys.jump && P.vy < -300) P.vy += 1800 * dt; // variable jump height
    P.dropT -= dt;

    P.vy += (mech ? 2100 : 2300) * dt;
    if (P.vy > 1200) P.vy = 1200;

    // integrate with platform collisions (one-way)
    const prevY = P.y;
    P.x += P.vx * dt;
    P.x = clamp(P.x, 30, level.width - 30);
    // boss arena lock
    if (boss && boss.active && !boss.dead) P.x = Math.max(P.x, boss.arenaL + 30);
    P.y += P.vy * dt;
    P.onGround = false;
    if (P.vy >= 0 && P.dropT <= 0) {
      for (const s of solids()) {
        if (P.x + 12 > s.x && P.x - 12 < s.x + s.w && prevY <= s.y + 1 && P.y >= s.y) {
          P.y = s.y; P.vy = 0; P.onGround = true;
        }
      }
    }
    if (P.onGround) P.coyote = 0.1; else P.coyote -= dt;

    // attacks
    if (!mech) {
      if (pressed.kick && P.kickT <= 0 && P.spinT <= 0) {
        P.kickT = 0.28; P.kickHit = false; Audio.sfx("kick");
      }
      if (pressed.spin && P.spinCd <= 0 && P.kickT <= 0) {
        P.spinT = 0.45; P.spinCd = 0.7; Audio.sfx("spin");
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.3;
          shots.push({ x: P.x, y: P.y - 48, vx: Math.cos(a) * 520, vy: Math.sin(a) * 380, life: 1.1, rot: 0, dmg: 1, star: true });
        }
      }
      if (pressed.dance) tryDance();
    } else {
      if ((pressed.kick || pressed.spin || keys.kick) && P.fireCd <= 0) {
        P.fireCd = 0.16; P.fireT = 0.14;
        shots.push({ x: P.x + P.facing * 70, y: P.y - 118, vx: P.facing * 1100, vy: 0, life: 1.2, rot: 0, dmg: 2, beam: true });
        Audio.sfx("beam");
      }
      if (pressed.dance) tryDance();
    }
    P.kickT -= dt; P.spinT -= dt; P.spinCd -= dt; P.fireT -= dt; P.fireCd -= dt;
    P.inv -= dt; P.shieldHit -= dt;

    // kick hit
    if (P.kickT > 0 && !P.kickHit) {
      const hb = { x: P.facing > 0 ? P.x : P.x - 70, y: P.y - 60, w: 70, h: 50 };
      if (hitEnemiesBox(hb, 2, true)) P.kickHit = true;
      hitBossBox(hb, 2, () => { P.kickHit = true; });
      for (const h of hides) {
        if (!h.opened && aabb(hb.x, hb.y, hb.w, hb.h, h.x - 30, h.y - 70, 60, 70)) openHide(h);
      }
    }
    if (P.spinT > 0) {
      const hb = { x: P.x - 60, y: P.y - 100, w: 120, h: 100 };
      hitEnemiesBox(hb, 1, false, "spin");
      hitBossBox(hb, 1, null, "spin");
    }

    // touch hides by walking into them / pressing up near? jump is up, so use proximity + kick or touch
    for (const h of hides) {
      if (!h.opened && Math.abs(P.x - h.x) < 34 && Math.abs(P.y - h.y) < 10) openHide(h);
    }

    // charge dance over time
    const before = P.charge;
    P.charge = Math.min(1, P.charge + dt / 22);
    if (before < 1 && P.charge >= 1) Audio.sfx("ready");

    // mech timer
    if (P.mechT > 0) {
      P.mechT -= dt;
      if (P.mechT <= 0) {
        P.mechT = 0;
        burst(P.x, P.y - 80, 40, ["#4fe3ff", "#ffd36a", "#ffffff"], 300, 0.8, 5);
        say("Back to the Walker", 1.4);
      }
    }

    // state for animation
    if (P.spinT > 0) P.state = "spin";
    else if (P.kickT > 0) P.state = "kick";
    else if (P.dashT > 0) P.state = "dash";
    else if (!P.onGround) P.state = P.vy < 0 ? "jump" : "fall";
    else if (Math.abs(P.vx) > 20) P.state = (keys.down && !mech) ? "glide" : "walk";
    else P.state = "idle";
    if (danceActive && P.mechT <= 0) P.state = "dance";
    P.anim += Math.abs(P.vx) * dt * 0.045 + (P.state === "walk" || P.state === "glide" ? dt * 2 : 0);
    P.dancePhase += dt * 6;

    // stardust trail
    if (Math.random() < (P.dashT > 0 ? 0.9 : 0.35)) {
      P.trail.push({ x: P.x - P.facing * 14 + rand(-4, 4), y: P.y - rand(10, 70), life: 0.6, c: Math.random() < 0.5 ? "#4fe3ff" : "#ffd36a" });
    }
    for (const tr of P.trail) tr.life -= dt;
    P.trail = P.trail.filter((tr) => tr.life > 0);
  }
  function onGroundFloor() { return P.y >= GY - 1; }

  function hurtPlayer(dmg, fromX) {
    if (P.inv > 0 || P.dead) return;
    if (P.mechT > 0) {
      P.shieldHit = 0.25; P.inv = 0.6;
      Audio.sfx("hit"); shake(4);
      return;
    }
    P.hp -= dmg;
    P.inv = 1.4;
    P.vx = (P.x < fromX ? -1 : 1) * 300;
    P.vy = -300;
    Audio.sfx("hurt"); shake(10);
    G.flash = 0.25; G.flashColor = "255,60,80";
    if (P.hp <= 0) {
      G.lives--;
      P.dead = true; P.deadT = 1.6;
      burst(P.x, P.y - 40, 30, ["#4fe3ff", "#ffd36a"], 260, 0.9, 5);
      if (G.lives < 0) {}
    }
  }

  function tryDance() {
    if (P.charge < 1 || danceActive) return;
    P.charge = 0;
    danceActive = true; danceT = 3.4;
    Audio.sfx("dance");
    shake(8);
    G.flash = 0.5; G.flashColor = "255,220,255";
    let n = 0;
    for (const e of enemies) {
      if (e.dead) continue;
      if (e.x > G.camX - 40 && e.x < G.camX + W + 40) { e.dance = true; e.danceT = 3.4; n++; }
    }
    if (boss && boss.active && !boss.dead) { boss.stun = 3.0; }
    
  }

  function openHide(h) {
    if (h.opened) return;
    h.opened = true; h.open = 0.01;
    rescued++;
    Audio.sfx("open");
    setTimeout(() => Audio.sfx("rescue"), 150);
    addScore(250, h.x, h.y - 90);
    burst(h.x, h.y - 40, 26, ["#ffd36a", "#fff4cc", "#4fe3ff"], 220, 0.9, 4);
    floats.push({ x: h.x, y: h.y - 120, text: "RESCUED!", t: 1.4, gold: true });
    if (rescued >= total) {
      companionOut = true;
      exitOpen = true;
      dog.active = true; dog.used = false; dog.state = "arrive"; dog.t = 0;
      dog.x = P.x - P.facing * 160; dog.y = P.y; dog.facing = P.facing;
      Audio.sfx("dog");
      say(level.keeper ? "All star-lights rescued! Your companion will lead you to the Keeper." : "All star-lights rescued! Your companion will lead you to the boss.", 3.4);
    }
  }

  // ---------- enemies ----------
  function enemyBox(e) {
    if (e.type === "drone") return { x: e.x - 20, y: e.y - 36, w: 40, h: 30 };
    if (e.type === "hover") return { x: e.x - 30, y: e.y - 50, w: 60, h: 38 };
    return { x: e.x - 16, y: e.y - 82, w: 32, h: 82 };
  }
  function hitEnemiesBox(hb, dmg, strong, tag) {
    let hit = false;
    for (const e of enemies) {
      if (e.dead) continue;
      const b = enemyBox(e);
      if (aabb(hb.x, hb.y, hb.w, hb.h, b.x, b.y, b.w, b.h)) {
        if (tag === "spin" && e.spinHitT > G.time) continue;
        if (tag === "spin") e.spinHitT = G.time + 0.4;
        damageEnemy(e, dmg, strong);
        hit = true;
      }
    }
    return hit;
  }
  function damageEnemy(e, dmg, strong) {
    if (e.dead) return;
    e.hp -= dmg; e.flash = 0.12;
    Audio.sfx("hit");
    burst(e.x, e.y - 30, 6, ["#ffffff", "#4fe3ff"], 160, 0.3, 3);
    if (e.hp <= 0) killEnemy(e, 100);
    else e.vx = (e.x < P.x ? -1 : 1) * 160;
  }
  function killEnemy(e, pts) {
    e.dead = true;
    addScore(pts, e.x, e.y - 60);
    burst(e.x, e.y - 30, 22, ["#ffd36a", "#4fe3ff", "#ffffff", "#ff7ae0"], 280, 0.8, 5);
    P.charge = Math.min(1, P.charge + 0.08);
    Audio.sfx("pop");
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.dead) continue;
      e.t += dt; e.flash -= dt; e.cd -= dt;
      const dx = P.x - e.x;
      const dist = Math.abs(dx);
      if (e.dance) {
        e.danceT -= dt;
        // synchronized dance: hop on the beat, sway side to side
        const bp = G.beatPulse;
        e.danceHop = Math.abs(Math.sin(G.time * Math.PI * (bpmFor() / 60))) * 26;
        e.danceSway = Math.sin(G.time * Math.PI * (bpmFor() / 60) * 0.5) * 10;
        if (Math.random() < 0.3) sparkle(e.x + rand(-20, 20), e.y - rand(0, 60), "#ff9ae8");
        if (e.danceT <= 0) {
          e.dance = false;
          killEnemy(e, 150);
          Audio.sfx("burst");
          shake(6);
        }
        continue;
      }
      const sees = dist < 520 && Math.abs(e.y - P.y) < 400;
      if (e.type === "agent") {
        const spd = sees ? 120 : 60;
        const dir = sees ? Math.sign(dx) : (Math.sin(e.t * 0.5) > 0 ? 1 : -1);
        e.vx = dir * spd;
        e.facing = dir;
        e.x += e.vx * dt;
        e.anim += dt * 9;
        // stay on ground
        e.y = GY;
      } else if (e.type === "drone") {
        if (sees) {
          e.vx = lerp(e.vx, Math.sign(dx) * 90, 0.03);
          e.y = lerp(e.y, clamp(P.y - 150, 160, 470), 0.02);
        } else {
          e.x = e.homeX + Math.sin(e.t * 0.8) * 120;
          e.y = e.homeY + Math.sin(e.t * 2) * 20;
        }
        if (sees) e.x += e.vx * dt;
        e.facing = dx > 0 ? 1 : -1;
        if (sees && e.cd <= 0 && dist < 420) {
          e.cd = rand(2.2, 3.4);
          estars.push({ x: e.x, y: e.y - 6, vx: Math.sign(dx) * 60, vy: 260, kind: "drop" });
          Audio.sfx("enemyfire");
        }
      } else if (e.type === "hover") {
        const want = sees ? (dist > 260 ? Math.sign(dx) * 110 : -Math.sign(dx) * 60) : Math.sin(e.t * 0.6) * 50;
        e.vx = lerp(e.vx, want, 0.04);
        e.x += e.vx * dt;
        e.y = e.homeY + Math.sin(e.t * 1.6) * 26;
        e.facing = dx > 0 ? 1 : -1;
        if (sees && e.cd <= 0) {
          e.cd = rand(2.4, 3.6);
          const a = Math.atan2((P.y - 40) - (e.y - 30), dx);
          estars.push({ x: e.x, y: e.y - 30, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, kind: "bolt" });
          Audio.sfx("enemyfire");
        }
      }
      // contact
      const b = enemyBox(e);
      const pb = playerBox();
      if (aabb(pb.x, pb.y, pb.w, pb.h, b.x, b.y, b.w, b.h)) {
        if (P.mechT > 0) { damageEnemy(e, 5, true); }
        else hurtPlayer(1, e.x);
      }
    }
  }
  function bpmFor() { const t = window.NWTracks[level ? level.music : "title"]; return t ? t.bpm : 110; }

  // ---------- boss ----------
  function spawnBossIfReady() {
    if (boss || !exitOpen) return;
    const b = level.boss;
    if (P.x > level.width - 1100) {
      boss = {
        type: b.type, name: b.name, x: b.x, y: ({ warden: GY - 120, sentinel: GY - 160, eclipse: GY - 230 })[b.type] || GY, hp: b.hp, max: b.hp, active: true, dead: false,
        t: 0, cd: 2, phase: 0, flash: 0, stun: 0, facing: -1, arenaL: level.width - 1280 + 200,
        vy: 0, spinHitT: -9, intro: 2.2, dying: 0,
      };
      if (b.type === "keepergate") { boss.active = false; boss.gate = true; }
      Audio.playMusic(b.type === "keepergate" ? "sanctuary" : "boss");
      say(b.type === "keepergate" ? "The Keeper waits at the gate" : "BOSS — " + b.name, 2.4);
    }
  }

  function bossBox() {
    if (!boss) return null;
    if (boss.type === "crystal") return { x: boss.x - 70, y: boss.y - 170, w: 140, h: 170 };
    if (boss.type === "eclipse") return { x: boss.x - 90, y: boss.y - 330, w: 180, h: 200 };
    if (boss.type === "sentinel") return { x: boss.x - 70, y: boss.y - 200, w: 140, h: 150 };
    return { x: boss.x - 60, y: boss.y - 150, w: 120, h: 150 };
  }
  function hitBossBox(hb, dmg, cb, tag) {
    if (!boss || !boss.active || boss.dead || boss.gate) return;
    const b = bossBox();
    if (aabb(hb.x, hb.y, hb.w, hb.h, b.x, b.y, b.w, b.h)) {
      if (tag === "spin") { if (boss.spinHitT > G.time) return; boss.spinHitT = G.time + 0.45; }
      damageBoss(dmg);
      if (cb) cb();
    }
  }
  function damageBoss(dmg) {
    if (!boss || boss.dead) return;
    boss.hp -= dmg; boss.flash = 0.12;
    Audio.sfx("bosshit");
    shake(5);
    const b = bossBox();
    burst(b.x + b.w / 2, b.y + b.h / 2, 8, ["#ffffff", "#ffd36a"], 200, 0.4, 4);
    if (boss.hp <= 0) {
      boss.dead = true; boss.dying = 2.6;
      addScore(2000 + G.level * 500, boss.x, boss.y - 220);
      Audio.sfx("burst");
    }
  }

  function updateBoss(dt) {
    if (!boss) return;
    boss.t += dt; boss.flash -= dt; boss.cd -= dt; boss.stun -= dt;
    if (boss.dead) {
      boss.dying -= dt;
      if (Math.random() < 0.6) burst(boss.x + rand(-80, 80), boss.y - rand(0, 220), 6, ["#ffd36a", "#4fe3ff", "#ffffff"], 260, 0.8, 5);
      if (boss.dying <= 0) finishLevel();
      return;
    }
    if (boss.gate) return;
    if (boss.intro > 0) { boss.intro -= dt; return; }
    if (boss.stun > 0) return;
    const dx = P.x - boss.x;
    boss.facing = dx > 0 ? 1 : -1;
    const rage = boss.hp < boss.max * 0.5 ? 0.7 : 1;
    if (boss.type === "warden") {
      boss.y = GY - 120 + Math.sin(boss.t * 1.5) * 40;
      boss.x += Math.sign(dx) * (Math.abs(dx) > 300 ? 60 : -30) * dt;
      boss.x = clamp(boss.x, boss.arenaL + 300, level.width - 120);
      if (boss.cd <= 0) {
        boss.cd = 1.8 * rage;
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2((P.y - 40) - boss.y, dx) + i * 0.25;
          estars.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, kind: "bolt" });
        }
        Audio.sfx("enemyfire");
      }
    } else if (boss.type === "crystal") {
      boss.x += Math.sign(dx) * 70 * dt;
      boss.x = clamp(boss.x, boss.arenaL + 200, level.width - 100);
      if (boss.cd <= 0) {
        boss.cd = 2.4 * rage;
        // shard rain
        for (let i = 0; i < 4; i++) estars.push({ x: P.x + rand(-300, 300), y: -20, vx: 0, vy: rand(200, 300), kind: "shard", delay: i * 0.25 });
        shake(6);
        Audio.sfx("enemyfire");
      }
    } else if (boss.type === "sentinel") {
      boss.y = GY - 160 + Math.sin(boss.t * 1.2) * 60;
      boss.x = level.width - 380 + Math.sin(boss.t * 0.5) * 120;
      if (boss.cd <= 0) {
        boss.cd = 1.5 * rage;
        const n = 5;
        for (let i = 0; i < n; i++) {
          const a = Math.PI * 0.6 + (i / (n - 1)) * Math.PI * 0.8 + boss.t;
          estars.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * 280, vy: Math.abs(Math.sin(a)) * 200 + 40, kind: "bolt" });
        }
        Audio.sfx("enemyfire");
      }
    } else if (boss.type === "eclipse") {
      boss.y = GY - 230 + Math.sin(boss.t * 1.1) * 50;
      boss.x = level.width - 420 + Math.sin(boss.t * 0.4) * 160;
      if (boss.cd <= 0) {
        boss.cd = (boss.hp < boss.max * 0.4 ? 1.0 : 1.6);
        const n = 8;
        for (let i = 0; i < n; i++) {
          const a = boss.t * 1.3 + (i / n) * TAU;
          estars.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, kind: "bolt" });
        }
        if (Math.random() < 0.5) enemies.push({ type: "drone", x: boss.x - 200, y: 300, homeX: boss.x - 200, homeY: 300, vx: 0, vy: 0, facing: -1, hp: 2, t: 0, anim: 0, cd: 2, state: "patrol", stun: 0, dance: false, dead: false, flash: 0, charge: 0, hurtCd: 0 });
        Audio.sfx("enemyfire");
      }
    }
    // contact
    const b = bossBox(), pb = playerBox();
    if (b && aabb(pb.x, pb.y, pb.w, pb.h, b.x, b.y, b.w, b.h)) {
      if (P.mechT > 0) { if (boss.touchCd == null || boss.touchCd <= 0) { damageBoss(1); boss.touchCd = 0.5; } }
      else hurtPlayer(1, boss.x);
    }
    if (boss.touchCd > 0) boss.touchCd -= dt;
  }

  function finishLevel() {
    addScore(1000);
    Audio.sfx("clear");
    if (G.level >= LEVELS.length - 1) {
      G.mode = "victory";
      Audio.playMusic("title");
    } else {
      G.mode = "clear";
      G.clearT = 0;
    }
    if (G.level + 2 > G.progress) { G.progress = Math.min(LEVELS.length, G.level + 2); store.set("progress", G.progress); }
  }

  // ---------- dog ----------
  function updateDog(dt) {
    if (!dog.active) return;
    dog.t += dt;
    const targetX = exitOpen ? level.width - 420 : P.x;
    if (dog.state === "arrive") {
      dog.x = lerp(dog.x, P.x - 70, 0.05);
      dog.moving = true;
      if (Math.abs(dog.x - (P.x - 70)) < 20) { dog.state = "offer"; dog.t = 0; }
    } else if (!dog.used) {
      // stay near player, slightly ahead toward the goal
      const tx = P.x + 80;
      dog.moving = Math.abs(tx - dog.x) > 12;
      dog.x = lerp(dog.x, tx, 0.04);
      dog.facing = tx > dog.x ? 1 : -1;
      if (Math.abs(P.x - dog.x) < 40 && Math.abs(P.y - dog.y) < 30 && P.mechT <= 0) {
        dog.used = true;
        P.mechT = 16;
        Audio.sfx("mech");
        shake(12);
        G.flash = 0.6; G.flashColor = "180,240,255";
        burst(P.x, P.y - 80, 60, ["#4fe3ff", "#ffd36a", "#ffffff"], 380, 1.0, 6);
        say("NEBULA MECH!", 2);
      }
    } else {
      // lead toward the boss / exit
      const lead = clamp(P.x + 220, 0, level.width - 300);
      dog.moving = Math.abs(lead - dog.x) > 10;
      dog.x = lerp(dog.x, lead, 0.03);
      dog.facing = 1;
    }
    dog.y = lerp(dog.y, GY, 0.1);
    dog.anim += dt * 10;
    if (Math.random() < 0.3) sparkle(dog.x + rand(-20, 20), dog.y - rand(0, 40), "#ffe6a0");
  }

  // ---------- projectiles ----------
  function updateShots(dt) {
    for (const s of shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; s.rot += dt * 14;
      const hb = { x: s.x - 10, y: s.y - 10, w: 20, h: 20 };
      for (const e of enemies) {
        if (e.dead) continue;
        const b = enemyBox(e);
        if (aabb(hb.x, hb.y, hb.w, hb.h, b.x, b.y, b.w, b.h)) { damageEnemy(e, s.dmg); if (!s.beam) s.life = 0; else s.life -= 0.0; break; }
      }
      if (s.life > 0 && boss && boss.active && !boss.dead && !boss.gate) {
        const b = bossBox();
        if (aabb(hb.x, hb.y, hb.w, hb.h, b.x, b.y, b.w, b.h)) { damageBoss(s.dmg); s.life = 0; }
      }
      for (const h of hides) {
        if (!h.opened && aabb(hb.x, hb.y, hb.w, hb.h, h.x - 28, h.y - 64, 56, 64)) { openHide(h); if (!s.beam) s.life = 0; }
      }
      if (s.y > GY + 10) s.life = 0;
    }
    shots = shots.filter((s) => s.life > 0 && s.x > G.camX - 100 && s.x < G.camX + W + 100);

    for (const s of estars) {
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.kind === "drop") s.vy += 200 * dt;
      const pb = playerBox();
      if (aabb(pb.x, pb.y, pb.w, pb.h, s.x - 8, s.y - 8, 16, 16)) {
        s.dead = true;
        hurtPlayer(1, s.x);
      }
      if (s.y > GY + 20 || s.x < G.camX - 200 || s.x > G.camX + W + 200) s.dead = true;
    }
    estars = estars.filter((s) => !s.dead);
  }

  function updateParts(dt) {
    for (const p of parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.life -= dt;
      p.vx *= 0.98; p.vy *= 0.98;
    }
    parts = parts.filter((p) => p.life > 0);
    if (parts.length > 900) parts.splice(0, parts.length - 900);
    for (const f of floats) { f.y -= 40 * dt; f.t -= dt * 0.8; }
    floats = floats.filter((f) => f.t > 0);
  }

  // ---------- update ----------
  function update(dt) {
    G.time += dt;
    G.beatPulse = Math.max(0, G.beatPulse - dt * 4);
    G.shake = Math.max(0, G.shake - dt * 30);
    G.flash = Math.max(0, G.flash - dt);
    if (G.msgT > 0) G.msgT -= dt;
    pollGamepad();

    if (G.mode === "title") { updateTitle(); clearPressed(); return; }
    if (G.mode === "controls") {
      if (pressed.pause || pressed.start || pressed.confirm || pressed.kick) { G.mode = G.controlsFrom || "title"; Audio.sfx("select"); }
      clearPressed(); return;
    }
    if (G.mode === "paused") { updatePause(); clearPressed(); return; }
    if (G.mode === "clear") {
      G.clearT += dt;
      updateParts(dt);
      if ((pressed.start || pressed.confirm || pressed.kick || pressed.jump) && G.clearT > 1) { loadLevel(G.level + 1); G.mode = "playing"; Audio.sfx("select"); }
      clearPressed(); return;
    }
    if (G.mode === "gameover" || G.mode === "victory") {
      updateParts(dt);
      if (pressed.start || pressed.confirm || pressed.jump) { G.mode = "title"; Audio.playMusic("title"); Audio.sfx("select"); }
      clearPressed(); return;
    }

    // playing
    if (pressed.pause) { G.mode = "paused"; G.pauseIdx = 0; Audio.sfx("select"); clearPressed(); return; }
    levelT += dt;

    if (P.dead) {
      P.deadT -= dt;
      updateParts(dt);
      if (P.deadT <= 0) {
        if (G.lives < 0) { G.mode = "gameover"; Audio.sfx("gameover"); Audio.playMusic("title"); }
        else {
          P.dead = false; P.hp = 3; P.inv = 2; P.x = Math.max(80, G.camX + 200); P.y = GY; P.vx = 0; P.vy = 0; P.mechT = 0;
        }
      }
      clearPressed(); return;
    }

    movePlayer(dt);
    updateEnemies(dt);
    spawnBossIfReady();
    updateBoss(dt);
    updateDog(dt);
    updateShots(dt);
    updateParts(dt);

    // keeper gate completion
    if (boss && boss.gate && Math.abs(P.x - keeper.x) < 90) { boss.dead = true; finishLevel(); }

    // camera
    const target = clamp(P.x - W * 0.4, 0, level.width - W);
    if (boss && boss.active && !boss.dead) G.camX = lerp(G.camX, Math.max(boss.arenaL, 0), 0.05);
    else G.camX = lerp(G.camX, target, 0.12);

    // dance timer
    if (danceActive) {
      danceT -= dt;
      if (Math.random() < 0.8) sparkle(G.camX + rand(0, W), rand(80, 640), Math.random() < 0.5 ? "#ff9ae8" : "#ffe08a");
      if (danceT <= 0) danceActive = false;
    }
    // ambient particles
    if (Math.random() < 0.25) sparkle(G.camX + rand(0, W), rand(0, 600), "rgba(180,230,255,0.8)");

    clearPressed();
  }
  function clearPressed() { for (const k in pressed) pressed[k] = false; }

  function updateTitle() {
    G.demoT += STEP;
    const items = menuItems();
    if (pressed.down) { G.menuIdx = (G.menuIdx + 1) % items.length; Audio.sfx("move"); }
    if (pressed.up || pressed.menuUp) { G.menuIdx = (G.menuIdx + items.length - 1) % items.length; Audio.sfx("move"); }
    if (pressed.start || pressed.confirm || pressed.kick) {
      Audio.sfx("select");
      const it = items[G.menuIdx];
      if (it.action === "start") startGame(0);
      else if (it.action === "continue") startGame(Math.min(G.progress - 1, LEVELS.length - 1));
      else if (it.action === "controls") { G.controlsFrom = "title"; G.mode = "controls"; }
      else if (it.action === "mute") Audio.toggleMute();
    }
    if (!Audio.trackName && Audio.ctx) Audio.playMusic("title");
  }
  function menuItems() {
    const items = [{ label: "START", action: "start" }];
    if (G.progress > 1) items.push({ label: "CONTINUE — LEVEL " + Math.min(G.progress, LEVELS.length), action: "continue" });
    items.push({ label: "CONTROLS", action: "controls" });
    items.push({ label: Audio.muted ? "SOUND: OFF" : "SOUND: ON", action: "mute" });
    return items;
  }
  function updatePause() {
    const items = pauseItems();
    if (pressed.down) { G.pauseIdx = (G.pauseIdx + 1) % items.length; Audio.sfx("move"); }
    if (pressed.up || pressed.menuUp) { G.pauseIdx = (G.pauseIdx + items.length - 1) % items.length; Audio.sfx("move"); }
    if (pressed.pause) { G.mode = "playing"; Audio.sfx("select"); return; }
    if (pressed.start || pressed.confirm || pressed.kick) {
      const it = items[G.pauseIdx];
      Audio.sfx("select");
      if (it === "RESUME") G.mode = "playing";
      else if (it === "CONTROLS") { G.controlsFrom = "paused"; G.mode = "controls"; }
      else if (it.startsWith("SOUND")) Audio.toggleMute();
      else if (it === "RESTART LEVEL") { loadLevel(G.level); G.mode = "playing"; }
      else if (it === "QUIT TO TITLE") { G.mode = "title"; Audio.playMusic("title"); }
    }
  }
  function pauseItems() { return ["RESUME", "CONTROLS", Audio.muted ? "SOUND: OFF" : "SOUND: ON", "RESTART LEVEL", "QUIT TO TITLE"]; }

  // ---------- backgrounds ----------
  const bgCache = {};
  function starsLayer(seed, n) {
    const r = mulberry(seed);
    const arr = [];
    for (let i = 0; i < n; i++) arr.push({ x: r() * 2400, y: r() * 560, s: r() * 1.8 + 0.4, p: r() * TAU });
    return arr;
  }
  const starsA = starsLayer(7, 160), starsB = starsLayer(11, 90);

  function drawStars(camX, time, alpha) {
    ctx.save();
    for (const s of starsA) {
      const x = ((s.x - camX * 0.05) % 2400 + 2400) % 2400 - 200;
      if (x < -5 || x > W + 5) continue;
      ctx.globalAlpha = alpha * (0.5 + 0.5 * Math.sin(time * 2 + s.p));
      ctx.fillStyle = "#dcefff";
      ctx.fillRect(x, s.y, s.s, s.s);
    }
    ctx.restore();
  }

  function drawBackground(theme, camX, time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (theme === "city") { g.addColorStop(0, "#05061a"); g.addColorStop(0.6, "#120a2e"); g.addColorStop(1, "#1a0f3a"); }
    else if (theme === "cavern") { g.addColorStop(0, "#04060f"); g.addColorStop(1, "#0a1430"); }
    else if (theme === "station") { g.addColorStop(0, "#02030a"); g.addColorStop(1, "#07122a"); }
    else if (theme === "tree") { g.addColorStop(0, "#030512"); g.addColorStop(0.7, "#0a1230"); g.addColorStop(1, "#101a3a"); }
    else { g.addColorStop(0, "#08020f"); g.addColorStop(1, "#1a0626"); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    drawStars(camX, time, 0.9);

    if (theme === "city") drawCity(camX, time);
    else if (theme === "cavern") drawCavern(camX, time);
    else if (theme === "station") drawStation(camX, time);
    else if (theme === "tree") drawTree(camX, time);
    else drawCore(camX, time);
  }

  function drawCity(camX, time) {
    // nebula glow
    Art.glow(ctx, 900 - camX * 0.02, 160, 380, Art.sprites.violet, 0.25);
    Art.glow(ctx, 300 - camX * 0.02, 260, 300, Art.sprites.cyan, 0.12);
    // far skyline
    const r = mulberry(3);
    for (let layer = 0; layer < 2; layer++) {
      const par = layer === 0 ? 0.2 : 0.45;
      const rr2 = mulberry(20 + layer);
      let x = -((camX * par) % 180) - 180;
      let i = Math.floor((camX * par) / 180);
      while (x < W + 200) {
        const rr3 = mulberry(1000 + layer * 77 + i);
        const bw = 90 + rr3() * 90, bh = (layer === 0 ? 180 : 240) + rr3() * 220;
        ctx.fillStyle = layer === 0 ? "#0d1030" : "#111540";
        ctx.fillRect(x, GY - bh, bw, bh + 80);
        // windows
        for (let wy = GY - bh + 14; wy < GY - 10; wy += 22) {
          for (let wx = x + 10; wx < x + bw - 12; wx += 18) {
            const on = rr3() > 0.45;
            if (!on) continue;
            ctx.fillStyle = rr3() > 0.5 ? "rgba(79,227,255,0.55)" : "rgba(255,211,106,0.5)";
            ctx.fillRect(wx, wy, 6, 9);
          }
        }
        // neon sign
        if (rr3() > 0.6) {
          const col = rr3() > 0.5 ? "#ff5ad0" : "#4fe3ff";
          ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.strokeStyle = col; ctx.lineWidth = 3;
          ctx.strokeRect(x + bw * 0.25, GY - bh + 30, bw * 0.5, 26);
          ctx.restore();
        }
        x += bw + 14 + rr3() * 30;
        i++;
      }
    }
  }

  function drawCavern(camX, time) {
    Art.glow(ctx, 640, 500, 500, Art.sprites.cyan, 0.08);
    for (let layer = 0; layer < 2; layer++) {
      const par = layer === 0 ? 0.25 : 0.5;
      let x = -((camX * par) % 260) - 260;
      let i = Math.floor((camX * par) / 260);
      while (x < W + 260) {
        const r = mulberry(500 + layer * 31 + i);
        const cw = 60 + r() * 80, ch = 120 + r() * 260;
        const hue = r() > 0.5 ? "79,227,255" : "190,140,255";
        ctx.fillStyle = layer === 0 ? "rgba(20,30,70,0.9)" : "rgba(" + hue + ",0.18)";
        // stalactite
        ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x + cw, -10); ctx.lineTo(x + cw * 0.5, ch); ctx.closePath(); ctx.fill();
        // crystal cluster on floor
        const bx = x + 80, bh = 60 + r() * 120;
        ctx.fillStyle = "rgba(" + hue + "," + (layer === 0 ? 0.25 : 0.45) + ")";
        ctx.beginPath(); ctx.moveTo(bx - 20, GY); ctx.lineTo(bx, GY - bh); ctx.lineTo(bx + 22, GY); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx + 10, GY); ctx.lineTo(bx + 34, GY - bh * 0.6); ctx.lineTo(bx + 52, GY); ctx.closePath(); ctx.fill();
        if (layer === 1) Art.glow(ctx, bx, GY - bh * 0.5, 60, hue.startsWith("79") ? Art.sprites.cyan : Art.sprites.violet, 0.35 + 0.1 * Math.sin(time * 2 + i));
        x += 260; i++;
      }
    }
  }

  function drawStation(camX, time) {
    // planet
    const px = 980 - camX * 0.03, py = 470;
    const pg = ctx.createRadialGradient(px - 60, py - 60, 20, px, py, 230);
    pg.addColorStop(0, "#3d7fb8"); pg.addColorStop(0.6, "#173a6e"); pg.addColorStop(1, "#050c22");
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(px, py, 230, 0, TAU); ctx.fill();
    Art.glow(ctx, px, py, 300, Art.sprites.cyan, 0.12);
    // station structure
    const par = 0.4;
    let x = -((camX * par) % 320) - 320;
    let i = Math.floor((camX * par) / 320);
    while (x < W + 320) {
      const r = mulberry(800 + i);
      ctx.fillStyle = "#0e1733";
      ctx.fillRect(x, 80, 26, GY - 80);
      ctx.fillRect(x, 120 + r() * 60, 320, 18);
      // window panel
      ctx.fillStyle = "rgba(79,227,255,0.08)";
      ctx.fillRect(x + 40, 170, 240, 200);
      ctx.strokeStyle = "rgba(255,211,106,0.35)"; ctx.lineWidth = 2;
      ctx.strokeRect(x + 40, 170, 240, 200);
      // lights
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = (Math.floor(time * 2) + k + i) % 3 === 0 ? "#ffd36a" : "#4fe3ff";
        ctx.fillRect(x + 50 + k * 40, 110, 8, 4);
      }
      x += 320; i++;
    }
  }

  function drawTree(camX, time) {
    // giant cosmic tree
    const tx = 700 - camX * 0.08;
    Art.glow(ctx, tx, 300, 420, Art.sprites.gold, 0.12);
    Art.glow(ctx, tx, 260, 300, Art.sprites.cyan, 0.1);
    ctx.save();
    ctx.strokeStyle = "#1a2348";
    ctx.lineCap = "round";
    function branch(x, y, ang, len, w, depth) {
      if (depth === 0) {
        Art.glow(ctx, x, y, 16 + Math.sin(time * 2 + x) * 4, Art.sprites.gold, 0.7);
        return;
      }
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang + 0.3) * len * 0.5, y + Math.sin(ang + 0.3) * len * 0.5, x2, y2); ctx.stroke();
      branch(x2, y2, ang - 0.45, len * 0.72, w * 0.65, depth - 1);
      branch(x2, y2, ang + 0.4, len * 0.7, w * 0.65, depth - 1);
    }
    branch(tx, GY + 10, -Math.PI / 2, 190, 46, 6);
    ctx.restore();
    // hanging lattice cubes
    const par = 0.3;
    let x = -((camX * par) % 200) - 200;
    let i = Math.floor((camX * par) / 200);
    while (x < W + 200) {
      const r = mulberry(300 + i);
      const hy = 80 + r() * 200 + Math.sin(time + i) * 6;
      ctx.strokeStyle = "rgba(255,211,106,0.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 40, 0); ctx.lineTo(x + 40, hy); ctx.stroke();
      ctx.save();
      ctx.translate(x + 40, hy + 14);
      ctx.rotate(Math.sin(time * 0.7 + i) * 0.2);
      ctx.strokeStyle = r() > 0.5 ? "rgba(79,227,255,0.8)" : "rgba(255,211,106,0.8)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-12, -12, 24, 24);
      ctx.strokeRect(-6, -18, 24, 24);
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(-6, -18); ctx.moveTo(12, -12); ctx.lineTo(18, -18); ctx.moveTo(12, 12); ctx.lineTo(18, 6); ctx.stroke();
      ctx.restore();
      x += 200; i++;
    }
  }

  function drawCore(camX, time) {
    const cx = 760 - camX * 0.05, cy = 300;
    Art.glow(ctx, cx, cy, 460, Art.sprites.violet, 0.35);
    Art.glow(ctx, cx, cy, 260, Art.sprites.pink, 0.25);
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(time * 0.1 * (k % 2 ? -1 : 1) + 0.4);
      ctx.strokeStyle = k % 2 ? "rgba(255,211,106,0.35)" : "rgba(79,227,255,0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 180 + k * 50, 50 + k * 16, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#020106";
    ctx.beginPath(); ctx.arc(cx, cy, 110, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255,220,150,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 112, 0, TAU); ctx.stroke();
  }

  function drawGround(theme, camX) {
    const top = GY;
    const g = ctx.createLinearGradient(0, top, 0, H);
    if (theme === "city") { g.addColorStop(0, "#1a1f45"); g.addColorStop(1, "#07091c"); }
    else if (theme === "cavern") { g.addColorStop(0, "#14204a"); g.addColorStop(1, "#050814"); }
    else if (theme === "station") { g.addColorStop(0, "#1c2748"); g.addColorStop(1, "#080c1c"); }
    else if (theme === "tree") { g.addColorStop(0, "#16244a"); g.addColorStop(1, "#060a1a"); }
    else { g.addColorStop(0, "#24123a"); g.addColorStop(1, "#08030f"); }
    ctx.fillStyle = g;
    ctx.fillRect(0, top, W, H - top);
    // glowing edge
    ctx.save();
    ctx.shadowColor = theme === "core" ? "#ff7ae0" : "#4fe3ff"; ctx.shadowBlur = 12;
    ctx.strokeStyle = theme === "tree" ? "rgba(255,211,106,0.9)" : "rgba(79,227,255,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
    ctx.restore();
    // floor pattern
    ctx.strokeStyle = "rgba(120,200,255,0.12)"; ctx.lineWidth = 1;
    const off = -(camX % 80);
    for (let x = off; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - 40, H); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, top + 30); ctx.lineTo(W, top + 30); ctx.stroke();
    // reflection strip
    ctx.fillStyle = "rgba(79,227,255,0.05)";
    ctx.fillRect(0, top + 3, W, 26);
  }

  function drawPlatform(p, theme) {
    const [x, y, w, h] = p;
    const sx = x - G.camX;
    if (sx > W + 50 || sx + w < -50) return;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, theme === "tree" ? "#3a3050" : "#26325e");
    g.addColorStop(1, "#0c1230");
    ctx.fillStyle = g;
    Art.rr(ctx, sx, y, w, h, 6); ctx.fill();
    ctx.save();
    ctx.shadowColor = theme === "cavern" ? "#b48cff" : "#4fe3ff"; ctx.shadowBlur = 10;
    ctx.fillStyle = theme === "tree" ? "#ffd36a" : "#7fe9ff";
    ctx.fillRect(sx + 4, y, w - 8, 3);
    ctx.restore();
    // underside glow supports
    ctx.fillStyle = "rgba(255,211,106,0.5)";
    ctx.fillRect(sx + 10, y + h - 3, 10, 2);
    ctx.fillRect(sx + w - 20, y + h - 3, 10, 2);
  }

  // ---------- hides ----------
  function drawHide(h, time) {
    const sx = h.x - G.camX;
    if (sx < -80 || sx > W + 80) return;
    const y = h.y;
    const open = h.opened;
    ctx.save();
    ctx.translate(sx, y);
    if (h.kind === "door" || h.kind === "window") {
      const ww = h.kind === "door", top = ww ? -96 : -120, hh = ww ? 96 : 64;
      ctx.fillStyle = "#0c1230";
      Art.rr(ctx, -30, top, 60, hh, 6); ctx.fill();
      ctx.strokeStyle = open ? "rgba(255,211,106,0.9)" : "rgba(79,227,255,0.7)";
      ctx.lineWidth = 3;
      Art.rr(ctx, -30, top, 60, hh, 6); ctx.stroke();
      if (!open) {
        ctx.fillStyle = ww ? "#1a2450" : "rgba(79,227,255,0.25)";
        Art.rr(ctx, -22, top + 8, 44, hh - 12, 4); ctx.fill();
        // glow from inside hint
        Art.glow(ctx, 0, top + hh / 2, 30, Art.sprites.gold, 0.25 + 0.15 * Math.sin(time * 3 + h.x));
        ctx.fillStyle = "#ffd36a";
        ctx.beginPath(); ctx.arc(16, top + hh / 2, 3, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = "#05060f";
        Art.rr(ctx, -22, top + 8, 44, hh - 12, 4); ctx.fill();
        Art.glow(ctx, 0, top + hh / 2, 40, Art.sprites.gold, 0.5);
      }
    } else if (h.kind === "crate") {
      ctx.fillStyle = open ? "#1a1f3a" : "#2a3358";
      Art.rr(ctx, -28, -54, 56, 54, 5); ctx.fill();
      ctx.strokeStyle = open ? "rgba(255,211,106,0.8)" : "rgba(120,220,255,0.7)";
      ctx.lineWidth = 2.5;
      Art.rr(ctx, -28, -54, 56, 54, 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-28, -54); ctx.lineTo(28, 0); ctx.moveTo(28, -54); ctx.lineTo(-28, 0); ctx.stroke();
      if (open) { ctx.fillStyle = "#05060f"; ctx.fillRect(-20, -50, 40, 12); Art.glow(ctx, 0, -40, 36, Art.sprites.gold, 0.6); }
      else Art.glow(ctx, 0, -27, 30, Art.sprites.cyan, 0.2 + 0.12 * Math.sin(time * 3 + h.x));
    } else {
      // alcove
      ctx.fillStyle = "#080c22";
      ctx.beginPath();
      ctx.moveTo(-32, 0); ctx.lineTo(-32, -50); ctx.arc(0, -50, 32, Math.PI, 0); ctx.lineTo(32, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = open ? "rgba(255,211,106,0.9)" : "rgba(190,150,255,0.8)";
      ctx.lineWidth = 3; ctx.stroke();
      if (!open) {
        Art.glow(ctx, 0, -40, 30, Art.sprites.gold, 0.3 + 0.15 * Math.sin(time * 3 + h.x));
        ctx.fillStyle = "rgba(10,10,30,0.6)";
        ctx.fillRect(-26, -60, 52, 60);
      } else Art.glow(ctx, 0, -40, 40, Art.sprites.gold, 0.6);
    }
    ctx.restore();
    if (open && h.pop < 1.2) {
      h.pop += STEP;
      const py = y - 60 - h.pop * 60;
      Art.drawStarLight(ctx, sx, py, time, 1, true);
    }
  }

  // ---------- bosses drawing ----------
  function drawBoss(time) {
    if (!boss || boss.gate) return;
    const sx = boss.x - G.camX;
    ctx.save();
    if (boss.dead) ctx.globalAlpha = clamp(boss.dying / 2.6, 0, 1);
    if (boss.flash > 0) { ctx.shadowColor = "#fff"; }
    ctx.translate(sx, boss.y);
    ctx.scale(boss.facing, 1);
    const fl = boss.flash > 0;
    if (boss.type === "warden") {
      Art.glow(ctx, 0, 0, 130, Art.sprites.pink, 0.35);
      ctx.fillStyle = fl ? "#ffffff" : "#2a1f4a";
      ctx.beginPath(); ctx.ellipse(0, 0, 70, 46, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ffd36a"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#15102c";
      ctx.beginPath(); ctx.ellipse(0, -30, 40, 30, 0, Math.PI, 0); ctx.fill();
      Art.glow(ctx, 20, -6, 26, Art.sprites.red, 0.9);
      ctx.fillStyle = "#ff5a6a"; ctx.beginPath(); ctx.ellipse(18, -6, 16, 8, 0, 0, TAU); ctx.fill();
      // ring
      ctx.strokeStyle = "rgba(79,227,255,0.8)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 10, 90, 18, 0, 0, TAU); ctx.stroke();
      Art.glow(ctx, 0, 40, 30, Art.sprites.cyan, 0.7);
    } else if (boss.type === "crystal") {
      Art.glow(ctx, 0, -80, 160, Art.sprites.violet, 0.4);
      const col = fl ? "#ffffff" : "#5a3fa0";
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-70, -110); ctx.lineTo(-30, -170); ctx.lineTo(30, -165); ctx.lineTo(72, -100); ctx.lineTo(60, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#c9b0ff"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "rgba(120,230,255,0.5)";
      ctx.beginPath(); ctx.moveTo(-20, -40); ctx.lineTo(0, -140); ctx.lineTo(24, -50); ctx.closePath(); ctx.fill();
      // eyes
      Art.glow(ctx, 14, -110, 18, Art.sprites.cyan, 1);
      ctx.fillStyle = "#d8fbff"; ctx.fillRect(4, -114, 10, 6); ctx.fillRect(24, -114, 10, 6);
      // arms
      ctx.fillStyle = "#3d2c78";
      ctx.fillRect(-100, -110, 34, 80); ctx.fillRect(66, -110, 34, 80);
    } else if (boss.type === "sentinel") {
      Art.glow(ctx, 0, -70, 150, Art.sprites.cyan, 0.35);
      ctx.fillStyle = fl ? "#fff" : "#1d2a55";
      Art.rr(ctx, -70, -150, 140, 130, 24); ctx.fill();
      ctx.strokeStyle = "#ffd36a"; ctx.lineWidth = 3; Art.rr(ctx, -70, -150, 140, 130, 24); ctx.stroke();
      ctx.fillStyle = "#0c1230";
      ctx.beginPath(); ctx.arc(0, -85, 40, 0, TAU); ctx.fill();
      Art.glow(ctx, 0, -85, 40, Art.sprites.red, 0.9);
      ctx.fillStyle = "#ff4d5e"; ctx.beginPath(); ctx.arc(0, -85, 18 + Math.sin(time * 5) * 3, 0, TAU); ctx.fill();
      // arms
      for (const s of [-1, 1]) {
        ctx.strokeStyle = "#2c3d72"; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(s * 66, -100); ctx.lineTo(s * 110, -60 + Math.sin(time * 2 + s) * 10); ctx.stroke();
        Art.glow(ctx, s * 112, -58, 18, Art.sprites.cyan, 0.8);
      }
    } else if (boss.type === "eclipse") {
      Art.glow(ctx, 0, -80, 220, Art.sprites.violet, 0.5);
      ctx.save();
      ctx.rotate(time * 0.6);
      ctx.strokeStyle = "rgba(255,211,106,0.7)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, -80, 130, 40, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = fl ? "#ffffff" : "#05030c";
      ctx.beginPath(); ctx.arc(0, -80, 84, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,200,120,0.95)"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, -80, 86, 0, TAU); ctx.stroke();
      // eye
      Art.glow(ctx, 0, -80, 50, Art.sprites.pink, 0.9);
      ctx.fillStyle = "#ff8ae0";
      ctx.beginPath(); ctx.ellipse(10, -80, 26, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#200020";
      ctx.beginPath(); ctx.ellipse(12, -80, 6, 11, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (boss.stun > 0 && !boss.dead) {
      // dancing boss notes
      ctx.fillStyle = "#ffd6f6";
      ctx.font = "28px 'Exo 2'";
      ctx.fillText("♪", sx + Math.sin(time * 6) * 30, boss.y - 200 + Math.sin(time * 8) * 8);
    }
  }

  // ---------- HUD ----------
  function text(str, x, y, size, color, align, font, glow) {
    ctx.save();
    ctx.font = (size || 20) + "px '" + (font || "Exo 2") + "', sans-serif";
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 16; }
    ctx.fillStyle = color || "#fff";
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function drawHUD() {
    // panel
    ctx.save();
    ctx.fillStyle = "rgba(4,6,18,0.45)";
    ctx.fillRect(0, 0, W, 64);
    ctx.restore();
    // lives / hp
    text("SCORE " + String(G.score).padStart(6, "0"), 24, 30, 20, "#ffe9b0", "left", "Exo 2", "rgba(255,200,90,0.6)");
    text("HI " + String(G.hi).padStart(6, "0"), 24, 54, 15, "#9fdcff", "left", "Exo 2");
    for (let i = 0; i < 3; i++) {
      const x = 250 + i * 26;
      ctx.save();
      ctx.globalAlpha = i < G.lives ? 1 : 0.25;
      Art.drawStar(ctx, x, 26, 10, 4.5, 5, i < P.hp || P.dead ? (i < P.hp ? "#ffd36a" : "#553") : "#553");
      ctx.restore();
    }
    // star-lights
    const label = "STAR-LIGHTS " + rescued + " / " + total;
    text(label, W / 2, 32, 24, rescued >= total ? "#ffe9b0" : "#d8fbff", "center", "Exo 2", "rgba(79,227,255,0.7)");
    for (let i = 0; i < total; i++) {
      const x = W / 2 - (total - 1) * 11 + i * 22;
      ctx.save();
      ctx.globalAlpha = i < rescued ? 1 : 0.25;
      Art.drawStar(ctx, x, 50, 7, 3, 5, "#ffd36a");
      ctx.restore();
    }
    // dance meter
    const mx = W - 250, my = 18, mw = 200, mh = 16;
    text(P.charge >= 1 ? "NEBULA DANCE READY" : "NEBULA DANCE", mx, 14, 12, P.charge >= 1 ? "#ffd6f6" : "#bcd", "left", "Orbitron");
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    Art.rr(ctx, mx, my + 4, mw, mh, 8); ctx.fill();
    const cg = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    cg.addColorStop(0, "#4fe3ff"); cg.addColorStop(1, "#ff7ae0");
    ctx.fillStyle = cg;
    Art.rr(ctx, mx, my + 4, Math.max(8, mw * P.charge), mh, 8); ctx.fill();
    if (P.charge >= 1) { ctx.save(); ctx.shadowColor = "#ff7ae0"; ctx.shadowBlur = 14 + G.beatPulse * 10; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; Art.rr(ctx, mx, my + 4, mw, mh, 8); ctx.stroke(); ctx.restore(); }
    if (P.mechT > 0) {
      text("MECH " + Math.ceil(P.mechT) + "s", mx, 58, 14, "#9ff3ff", "left", "Orbitron", "#4fe3ff");
      ctx.fillStyle = "rgba(79,227,255,0.8)";
      ctx.fillRect(mx + 90, 48, 110 * (P.mechT / 16), 6);
    } else {
      text(level.sub.toUpperCase(), W - 50, 56, 13, "#9fdcff", "right", "Orbitron");
    }
    if (Audio.muted) text("MUTED", W - 50, 80, 12, "#889", "right", "Orbitron");

    // boss bar
    if (boss && boss.active && !boss.dead && !boss.gate) {
      const bw = 520, bx = W / 2 - bw / 2, by = 80;
      text(boss.name, W / 2, by - 6, 16, "#ffd6f6", "center", "Orbitron", "#ff5ad0");
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(bx, by, bw, 12);
      ctx.fillStyle = "#ff5a8a"; ctx.fillRect(bx, by, bw * clamp(boss.hp / boss.max, 0, 1), 12);
      ctx.strokeStyle = "#ffd36a"; ctx.strokeRect(bx, by, bw, 12);
    }

    if (G.msgT > 0 && G.msg) {
      ctx.save();
      ctx.globalAlpha = clamp(G.msgT, 0, 1);
      text(G.msg, W / 2, 130, 26, "#fff4cc", "center", "Orbitron", "rgba(255,200,90,0.9)");
      ctx.restore();
    }
  }

  // ---------- world render ----------
  function drawWorld() {
    const time = G.time;
    ctx.save();
    if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
    drawBackground(level.theme, G.camX, time);
    drawGround(level.theme, G.camX);
    for (const p of level.plats) drawPlatform(p, level.theme);
    for (const h of hides) drawHide(h, time);

    // exit marker / boss gate
    drawExit(time);

    if (keeper) Art.drawKeeper(ctx, { x: keeper.x - G.camX, y: keeper.y, facing: keeper.facing }, time);

    // dog
    if (dog.active) {
      Art.drawDog(ctx, { x: dog.x - G.camX, y: dog.y - (dog.used ? 0 : Math.abs(Math.sin(time * 3)) * 0), facing: dog.facing, moving: dog.moving, anim: dog.anim, dark: false }, time);
      if (!dog.used) {
        text("TOUCH ME!", dog.x - G.camX, dog.y - 78 + Math.sin(time * 4) * 4, 14, "#fff4cc", "center", "Orbitron", "#ffd36a");
      }
    }

    // enemies
    for (const e of enemies) {
      if (e.dead) continue;
      const ex = e.x - G.camX;
      if (ex < -80 || ex > W + 80) continue;
      ctx.save();
      let ey = e.y;
      if (e.dance) {
        ey -= e.danceHop || 0;
        ctx.translate((e.danceSway || 0), 0);
        ctx.translate(ex, ey);
        ctx.rotate(Math.sin(time * 6) * 0.15);
        ctx.translate(-ex, -ey);
      }
      const obj = { x: ex, y: ey, facing: e.facing, anim: e.anim, vx: e.vx, dance: e.dance };
      if (e.flash > 0) ctx.globalAlpha = 0.6;
      if (e.type === "drone") Art.drawDrone(ctx, obj, time);
      else if (e.type === "hover") Art.drawHover(ctx, obj, time);
      else Art.drawAgent(ctx, obj, time);
      ctx.restore();
      if (e.dance) {
        ctx.fillStyle = "#ffd6f6";
        ctx.font = "22px 'Exo 2'";
        ctx.fillText("♪", ex + 16, ey - 70 - (e.danceHop || 0) + Math.sin(time * 7) * 6);
      }
    }

    drawBoss(time);

    // player
    if (!P.dead) {
      for (const tr of P.trail) {
        Art.glow(ctx, tr.x - G.camX, tr.y, 6 + tr.life * 6, tr.c === "#4fe3ff" ? Art.sprites.cyan : Art.sprites.gold, tr.life);
      }
      ctx.save();
      if (P.inv > 0 && Math.floor(G.time * 20) % 2 === 0) ctx.globalAlpha = 0.45;
      ctx.translate(P.x - G.camX, P.y);
      if (P.mechT > 0) Art.drawMech(ctx, P, time);
      else {
        if (P.dashT > 0) {
          for (let k = 1; k <= 3; k++) {
            ctx.save(); ctx.globalAlpha = 0.25 / k; ctx.translate(-P.facing * k * 22, 0);
            Art.drawHero(ctx, P, time); ctx.restore();
          }
        }
        if (P.state === "spin") { ctx.rotate(0); ctx.scale(Math.cos(time * 30) > 0 ? 1 : 1, 1); }
        Art.drawHero(ctx, P, time);
      }
      ctx.restore();
    }

    // shots
    for (const s of shots) {
      const sx = s.x - G.camX;
      if (s.beam) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const bg = ctx.createLinearGradient(sx - Math.sign(s.vx) * 60, 0, sx, 0);
        bg.addColorStop(0, "rgba(79,227,255,0)");
        bg.addColorStop(1, "rgba(220,250,255,0.95)");
        ctx.fillStyle = bg;
        ctx.fillRect(Math.min(sx, sx - Math.sign(s.vx) * 70), s.y - 7, 70, 14);
        ctx.restore();
        Art.glow(ctx, sx, s.y, 22, Art.sprites.cyan, 0.9);
      } else {
        Art.glow(ctx, sx, s.y, 16, Art.sprites.gold, 0.9);
        ctx.save(); ctx.translate(sx, s.y); ctx.rotate(s.rot);
        Art.drawStar(ctx, 0, 0, 9, 4, 5, "#fff6d0");
        ctx.restore();
      }
    }
    for (const s of estars) {
      if (s.delay > 0) continue;
      const sx = s.x - G.camX;
      Art.glow(ctx, sx, s.y, 16, Art.sprites.red, 0.9);
      ctx.fillStyle = "#ffd0d0";
      ctx.beginPath(); ctx.arc(sx, s.y, 5, 0, TAU); ctx.fill();
    }

    // particles
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of parts) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x - G.camX, p.y, p.size * (0.6 + a * 0.6), 0, TAU); ctx.fill();
    }
    ctx.restore();

    for (const f of floats) {
      ctx.save(); ctx.globalAlpha = clamp(f.t, 0, 1);
      text(f.text, f.x - G.camX, f.y, f.gold ? 22 : 18, f.gold ? "#fff4cc" : "#d8fbff", "center", "Orbitron", "#ffd36a");
      ctx.restore();
    }

    // dance overlay
    if (danceActive) {
      const k = clamp(danceT / 3.4, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const pulse = 0.12 + G.beatPulse * 0.12;
      const rg = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 800);
      rg.addColorStop(0, "rgba(255,140,230," + pulse + ")");
      rg.addColorStop(0.6, "rgba(120,200,255," + pulse * 0.6 + ")");
      rg.addColorStop(1, "rgba(255,200,90,0)");
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      // beat rings from player
      for (let r = 0; r < 3; r++) {
        const ph = ((G.time * 1.2 + r / 3) % 1);
        ctx.strokeStyle = "rgba(255,220,150," + (1 - ph) * 0.5 + ")";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(P.x - G.camX, P.y - 40, ph * 500, ph * 220, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
      if (danceT > 2.4) text("NEBULA DANCE!", W / 2, 250, 64, "#fff0fb", "center", "Orbitron", "#ff5ad0");
    }

    // guide arrow when companion leading
    if (dog.active && dog.used && !(boss && boss.active)) {
      const ax = clamp(P.x - G.camX + 140, 40, W - 60);
      ctx.save();
      ctx.globalAlpha = 0.7 + Math.sin(time * 5) * 0.3;
      ctx.fillStyle = "#ffd36a";
      ctx.beginPath(); ctx.moveTo(ax, 110); ctx.lineTo(ax + 26, 122); ctx.lineTo(ax, 134); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (G.flash > 0) {
      ctx.fillStyle = "rgba(" + G.flashColor + "," + G.flash * 0.6 + ")";
      ctx.fillRect(0, 0, W, H);
    }
    drawHUD();
  }

  function drawExit(time) {
    const x = level.width - 120 - G.camX;
    if (x < -200 || x > W + 200) return;
    if (level.boss.type === "keepergate") return;
    // portal
    ctx.save();
    ctx.globalAlpha = exitOpen ? 1 : 0.35;
    Art.glow(ctx, x, GY - 110, 120, exitOpen ? Art.sprites.gold : Art.sprites.cyan, 0.4);
    ctx.strokeStyle = exitOpen ? "#ffd36a" : "#4a6a8a";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(x, GY - 110, 50, 100, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // ---------- screens ----------
  function drawTitle() {
    const time = G.time;
    drawBackground("city", time * 30, time);
    drawGround("city", time * 30);
    // hero and dog on title
    ctx.save();
    ctx.translate(980, GY);
    Art.drawHero(ctx, { state: "idle", anim: 0, facing: -1, vx: 0, dancePhase: 0 }, time);
    ctx.restore();
    Art.drawDog(ctx, { x: 1090, y: GY, facing: -1, moving: false, anim: 0 }, time);
    Art.drawDog(ctx, { x: 860, y: GY, facing: 1, moving: false, anim: 0, dark: true }, time);

    ctx.save();
    ctx.textAlign = "center";
    const pulse = 0.8 + Math.sin(time * 2) * 0.2;
    ctx.shadowColor = "rgba(255,200,90," + pulse + ")";
    ctx.shadowBlur = 30;
    ctx.fillStyle = "#ffd77a";
    ctx.font = "900 104px 'Orbitron', sans-serif";
    ctx.fillText("NEBULA WALKER", 560, 230);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,245,210,0.8)";
    ctx.strokeText("NEBULA WALKER", 560, 230);
    ctx.restore();
    text("A MASTER NEBULA GAME", 560, 280, 22, "#9fe8ff", "center", "Orbitron", "rgba(79,227,255,0.8)");

    const items = menuItems();
    items.forEach((it, i) => {
      const y = 380 + i * 52;
      const sel = i === G.menuIdx;
      if (sel) {
        ctx.save();
        ctx.fillStyle = "rgba(255,211,106,0.12)";
        Art.rr(ctx, 380, y - 32, 360, 44, 10); ctx.fill();
        ctx.restore();
        Art.drawStar(ctx, 410, y - 10, 10, 4, 5, "#ffd36a");
      }
      text(it.label, 560, y, 26, sel ? "#fff4cc" : "#b9d8ee", "center", "Orbitron", sel ? "rgba(255,200,90,0.9)" : null);
    });
    text("HIGH SCORE " + String(G.hi).padStart(6, "0") + "    ·    LEVEL PROGRESS " + Math.min(G.progress, LEVELS.length) + " / " + LEVELS.length, 560, 640, 16, "#9fdcff", "center", "Orbitron");
    text("Master Nebula", 560, 690, 18, "#ffd36a", "center", "Exo 2", "rgba(255,200,90,0.6)");
  }

  function drawControls() {
    ctx.fillStyle = "rgba(3,5,14,0.88)";
    ctx.fillRect(0, 0, W, H);
    text("CONTROLS", W / 2, 90, 48, "#ffd77a", "center", "Orbitron", "rgba(255,200,90,0.8)");
    const rows = [
      ["Move", "Arrow keys / A D    ·    Gamepad stick / D-pad    ·    Touch D-pad"],
      ["Backward glide", "Hold Down + move"],
      ["Jump", "Up / W / Space / Z    ·    Gamepad A    ·    JUMP"],
      ["Dash", "Double-tap Left or Right"],
      ["Kick (opens crates and doors)", "X / J    ·    Gamepad B    ·    KICK"],
      ["Spin attack (star-light burst)", "C / K    ·    Gamepad X    ·    SPIN"],
      ["Nebula Dance (when charged)", "V / L / Shift    ·    Gamepad Y    ·    DANCE"],
      ["Pause", "Esc / P    ·    Gamepad Start"],
      ["Mute", "M"],
    ];
    rows.forEach((r, i) => {
      const y = 160 + i * 52;
      text(r[0], 150, y, 22, "#ffe9b0", "left", "Orbitron");
      text(r[1], 560, y, 20, "#d8fbff", "left", "Exo 2");
    });
    text("Rescue every lost star-light. Touch your cosmic dog to become the Nebula Mech.", W / 2, 650, 18, "#9fe8ff", "center", "Exo 2");
    text("Press Enter, Esc or Jump to go back", W / 2, 690, 16, "#8899bb", "center", "Exo 2");
  }

  function drawPause() {
    drawWorld();
    ctx.fillStyle = "rgba(3,5,14,0.7)";
    ctx.fillRect(0, 0, W, H);
    text("PAUSED", W / 2, 180, 56, "#ffd77a", "center", "Orbitron", "rgba(255,200,90,0.8)");
    pauseItems().forEach((it, i) => {
      const sel = i === G.pauseIdx;
      text((sel ? "› " : "") + it, W / 2, 270 + i * 56, 28, sel ? "#fff4cc" : "#b9d8ee", "center", "Orbitron", sel ? "#ffd36a" : null);
    });
  }

  function drawClear() {
    drawWorld();
    ctx.fillStyle = "rgba(3,5,14,0.65)";
    ctx.fillRect(0, 0, W, H);
    text("LEVEL CLEAR", W / 2, 260, 64, "#ffd77a", "center", "Orbitron", "rgba(255,200,90,0.9)");
    text(level.name, W / 2, 320, 26, "#9fe8ff", "center", "Orbitron");
    text("SCORE " + G.score, W / 2, 380, 28, "#fff", "center", "Orbitron");
    text("Press Enter or Jump to continue", W / 2, 460, 20, "#d8fbff", "center", "Exo 2");
  }

  function drawEnd(victory) {
    const time = G.time;
    drawBackground(victory ? "tree" : "core", time * 20, time);
    drawGround(victory ? "tree" : "city", 0);
    if (victory) {
      Art.drawKeeper(ctx, { x: 1000, y: GY, facing: -1 }, time);
      ctx.save(); ctx.translate(300, GY); Art.drawHero(ctx, { state: "idle", anim: 0, facing: 1, vx: 0 }, time); ctx.restore();
      Art.drawDog(ctx, { x: 400, y: GY, facing: 1 }, time);
      text("THE LATTICE IS SAFE", W / 2, 200, 56, "#ffd77a", "center", "Orbitron", "rgba(255,200,90,0.9)");
      text("Every lost star-light found its way home.", W / 2, 260, 24, "#d8fbff", "center", "Exo 2");
    } else {
      text("GAME OVER", W / 2, 240, 72, "#ff9ab0", "center", "Orbitron", "rgba(255,80,120,0.9)");
    }
    text("SCORE " + G.score + "    HIGH SCORE " + G.hi, W / 2, 340, 26, "#fff", "center", "Orbitron");
    text("Press Enter to return to the title", W / 2, 420, 20, "#d8fbff", "center", "Exo 2");
    text("Master Nebula", W / 2, 690, 18, "#ffd36a", "center", "Exo 2");
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (G.mode === "title") drawTitle();
    else if (G.mode === "controls") { if (G.controlsFrom === "paused") drawWorld(); else drawTitle(); drawControls(); }
    else if (G.mode === "paused") drawPause();
    else if (G.mode === "clear") drawClear();
    else if (G.mode === "gameover") drawEnd(false);
    else if (G.mode === "victory") drawEnd(true);
    else drawWorld();
  }

  // ---------- sizing ----------
  function fit() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = "translate(-50%, -50%) scale(" + s + ")";
    const touch = ("ontouchstart" in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || /[?&]touch=1/.test(location.search);
    touchEl.classList.toggle("hidden", !touch);
  }
  window.addEventListener("resize", fit);

  // ---------- loop: fixed timestep ----------
  let last = performance.now(), acc = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) { update(STEP); acc -= STEP; n++; }
    if (n === 5) acc = 0;
    render();
    requestAnimationFrame(frame);
  }

  // ---------- debug / test hook ----------
  window.NW = {
    get mode() { return G.mode; },
    state() {
      return {
        mode: G.mode, level: G.level, score: G.score, lives: G.lives,
        player: P ? { x: P.x, y: P.y, vx: P.vx, state: P.state, hp: P.hp, charge: P.charge, mechT: P.mechT, facing: P.facing } : null,
        rescued, total,
        enemies: enemies ? enemies.filter((e) => !e.dead).length : 0,
        dancing: enemies ? enemies.filter((e) => e.dance).length : 0,
        dog: dog ? { active: dog.active, used: dog.used, x: dog.x } : null,
        boss: boss ? { type: boss.type, hp: boss.hp, active: boss.active, dead: boss.dead } : null,
        shots: shots ? shots.length : 0,
        muted: Audio.muted,
      };
    },
    debug: {
      startLevel(i) { G.score = G.score || 0; loadLevel(i); G.mode = "playing"; },
      nextLevel() {
        if (G.level >= LEVELS.length - 1) { G.mode = "victory"; return G.level; }
        loadLevel(G.level + 1); G.mode = "playing"; return G.level;
      },
      fillDance() { if (P) P.charge = 1; },
      rescueAll() { if (hides) for (const h of hides) openHide(h); },
      rescueOne() { if (hides) { const h = hides.find((q) => !q.opened); if (h) { P.x = h.x; P.y = h.y; } } },
      giveDog() { if (dog) { companionOut = true; exitOpen = true; dog.active = true; dog.used = false; dog.x = P.x + 60; dog.y = P.y; } },
      spawnBoss() { if (P) { exitOpen = true; P.x = level.width - 1000; G.camX = level.width - W; spawnBossIfReady(); } },
      killBoss() { if (boss && !boss.gate) damageBoss(999); },
      setInvulnerable(v) { if (P) P.inv = v ? 9999 : 0; },
      gotoEnd() { if (P) { P.x = level.width - 900; } },
    },
    G,
  };

  // boot
  Art.init();
  fit();
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load("900 80px 'Orbitron'"), document.fonts.load("20px 'Exo 2'")]).catch(() => {});
  }
  requestAnimationFrame(frame);
})();
