/* Nebula Walker — procedural vector art (Canvas 2D). All original. */
(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const CYAN = "#4fe3ff", GOLD = "#ffd36a";

  function glowSprite(color, size) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const r = size / 2;
    const grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, color);
    grd.addColorStop(0.25, color.replace(/[\d.]+\)$/, "0.55)"));
    grd.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const sprites = {};
  function glow(ctx, x, y, r, sprite, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  function init() {
    sprites.cyan = glowSprite("rgba(90,230,255,1)", 128);
    sprites.gold = glowSprite("rgba(255,211,106,1)", 128);
    sprites.white = glowSprite("rgba(255,255,255,1)", 128);
    sprites.pink = glowSprite("rgba(255,110,220,1)", 128);
    sprites.violet = glowSprite("rgba(170,120,255,1)", 128);
    sprites.red = glowSprite("rgba(255,80,90,1)", 128);
    sprites.green = glowSprite("rgba(120,255,190,1)", 128);
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function limb(ctx, x1, y1, x2, y2, w, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // two-bone limb: returns end point
  function bone(ctx, x, y, a1, l1, a2, l2, w, color) {
    const kx = x + Math.cos(a1) * l1, ky = y + Math.sin(a1) * l1;
    const ex = kx + Math.cos(a2) * l2, ey = ky + Math.sin(a2) * l2;
    limb(ctx, x, y, kx, ky, w, color);
    limb(ctx, kx, ky, ex, ey, w * 0.85, color);
    return [ex, ey, kx, ky];
  }

  /* ---------------- HERO ----------------
     p: { state, anim, facing, vx, vy, t (time), dancePhase, flash }
     Drawn with feet at (0,0), facing +x. Height ~ 92px.
  */
  function drawHero(ctx, p, time) {
    const st = p.state;
    const t = time;
    ctx.save();
    ctx.scale(p.facing, 1);

    let bob = 0, lean = 0, crouch = 0;
    const walkPh = p.anim;
    if (st === "idle") bob = Math.sin(t * 2.4) * 1.6;
    if (st === "walk") bob = Math.abs(Math.sin(walkPh)) * -2.2;
    if (st === "glide") { bob = Math.sin(t * 6) * 1.2; lean = -0.12; }
    if (st === "dash") lean = 0.38;
    if (st === "kick") lean = -0.08;

    // shadow
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.ellipse(0, 2, 26, 6, 0, 0, TAU); ctx.fill();
    ctx.restore();

    // aura
    glow(ctx, 0, -48, 62, sprites.cyan, st === "spin" ? 0.55 : 0.28);

    const hipY = -40 + bob + crouch;
    const shY = -70 + bob + crouch;
    const headY = -84 + bob + crouch;

    // ---- cape (behind) ----
    drawCape(ctx, p, time, shY, lean);

    const suit = "#101a36", suitHi = "#1d2f5c";
    const legC = "#0d1530";

    // ---- legs ----
    let legs;
    if (st === "jump" || st === "fall") {
      legs = [
        { a1: Math.PI / 2 + 0.55, a2: Math.PI / 2 + 1.2 },
        { a1: Math.PI / 2 - 0.35, a2: Math.PI / 2 + 0.5 },
      ];
    } else if (st === "walk") {
      const s = Math.sin(walkPh), c = Math.cos(walkPh);
      legs = [
        { a1: Math.PI / 2 + s * 0.55, a2: Math.PI / 2 + s * 0.55 + Math.max(0, -c) * 0.7 },
        { a1: Math.PI / 2 - s * 0.55, a2: Math.PI / 2 - s * 0.55 + Math.max(0, c) * 0.7 },
      ];
    } else if (st === "glide") {
      // signature backward glide: the back foot slides flat while the front foot rises on its toe
      const s = Math.sin(t * 7);
      legs = [
        { a1: Math.PI / 2 + 0.45 + s * 0.12, a2: Math.PI / 2 + 0.1, slide: true },
        { a1: Math.PI / 2 - 0.25 - s * 0.12, a2: Math.PI / 2 + 0.55 },
      ];
    } else if (st === "dash") {
      legs = [
        { a1: Math.PI / 2 + 0.9, a2: Math.PI / 2 + 1.3 },
        { a1: Math.PI / 2 - 0.6, a2: Math.PI / 2 - 0.2 },
      ];
    } else if (st === "kick") {
      legs = [
        { a1: Math.PI / 2 + 0.1, a2: Math.PI / 2 },
        { a1: 0.05, a2: -0.05, kick: true },
      ];
    } else if (st === "dance") {
      const s = Math.sin(p.dancePhase * 2);
      legs = [
        { a1: Math.PI / 2 + 0.35 + s * 0.3, a2: Math.PI / 2 + 0.2 },
        { a1: Math.PI / 2 - 0.35 + s * 0.3, a2: Math.PI / 2 - 0.1 },
      ];
    } else if (st === "spin") {
      legs = [
        { a1: Math.PI / 2 + 0.5, a2: Math.PI / 2 + 0.9 },
        { a1: Math.PI / 2 - 0.5, a2: Math.PI / 2 - 0.2 },
      ];
    } else {
      legs = [
        { a1: Math.PI / 2 + 0.08, a2: Math.PI / 2 },
        { a1: Math.PI / 2 - 0.08, a2: Math.PI / 2 },
      ];
    }

    // back leg first
    const order = [0, 1];
    for (const i of order) {
      const L = legs[i];
      const shade = i === 0 ? "#0a1026" : legC;
      const hipX = i === 0 ? -4 : 4;
      const res = bone(ctx, hipX, hipY, L.a1, 19, L.a2, 19, 9, shade);
      // boot
      ctx.save();
      ctx.translate(res[0], res[1]);
      if (L.kick) ctx.rotate(-0.1);
      ctx.fillStyle = i === 0 ? "#18244a" : "#22315f";
      rr(ctx, -5, -4, 17, 8, 3); ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.fillRect(-4, 2.5, 15, 1.8);
      glow(ctx, 8, 0, 9, sprites.gold, 0.35);
      ctx.restore();
      // knee light
      ctx.fillStyle = "rgba(79,227,255,0.8)";
      ctx.beginPath(); ctx.arc(res[2], res[3], 1.8, 0, TAU); ctx.fill();
    }

    // ---- torso ----
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(lean);
    ctx.translate(0, -hipY);
    const tg = ctx.createLinearGradient(-12, 0, 12, 0);
    tg.addColorStop(0, "#0b1230");
    tg.addColorStop(0.5, suitHi);
    tg.addColorStop(1, "#0e1736");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-10, hipY + 3);
    ctx.lineTo(-13, shY + 2);
    ctx.quadraticCurveTo(0, shY - 5, 13, shY + 2);
    ctx.lineTo(10, hipY + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(79,227,255,0.75)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // chest star emblem
    glow(ctx, 1, shY + 12, 12, sprites.gold, 0.6);
    drawStar(ctx, 1, shY + 12, 5.5, 2.4, 5, GOLD);
    // energy lines
    ctx.strokeStyle = "rgba(79,227,255,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-7, shY + 20); ctx.lineTo(-5, hipY); ctx.moveTo(8, shY + 20); ctx.lineTo(6, hipY); ctx.stroke();
    // belt
    ctx.fillStyle = GOLD;
    rr(ctx, -10.5, hipY - 2, 21, 4.5, 2); ctx.fill();
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath(); ctx.arc(0, hipY + 0.2, 2, 0, TAU); ctx.fill();

    // ---- arms ----
    const shX = 0;
    let arms;
    if (st === "walk") {
      const s = Math.sin(walkPh);
      arms = [
        { a1: Math.PI / 2 - s * 0.6, a2: Math.PI / 2 - s * 0.6 - 0.5 },
        { a1: Math.PI / 2 + s * 0.6, a2: Math.PI / 2 + s * 0.6 - 0.5 },
      ];
    } else if (st === "glide") {
      arms = [
        { a1: Math.PI / 2 + 0.9, a2: Math.PI / 2 + 1.4 },
        { a1: Math.PI / 2 - 1.2, a2: -0.2 },
      ];
    } else if (st === "dash") {
      arms = [
        { a1: Math.PI / 2 + 1.1, a2: Math.PI / 2 + 1.5 },
        { a1: Math.PI / 2 - 0.9, a2: Math.PI / 2 - 1.6 },
      ];
    } else if (st === "jump" || st === "fall") {
      arms = [
        { a1: Math.PI + 0.9, a2: Math.PI + 0.4 },
        { a1: -0.9, a2: -0.3 },
      ];
    } else if (st === "spin") {
      arms = [
        { a1: Math.PI, a2: Math.PI },
        { a1: 0, a2: 0 },
      ];
    } else if (st === "kick") {
      arms = [
        { a1: Math.PI / 2 + 1.0, a2: Math.PI / 2 + 1.8 },
        { a1: Math.PI / 2 - 1.1, a2: -0.4 },
      ];
    } else if (st === "dance") {
      const s = Math.sin(p.dancePhase * 2);
      arms = [
        { a1: Math.PI + 0.4 + s * 0.5, a2: Math.PI - 0.6 + s * 0.6 },
        { a1: -0.4 - s * 0.5, a2: 0.6 - s * 0.6 },
      ];
    } else {
      const s = Math.sin(t * 2.4) * 0.05;
      arms = [
        { a1: Math.PI / 2 + 0.18 + s, a2: Math.PI / 2 - 0.25 },
        { a1: Math.PI / 2 - 0.18 - s, a2: Math.PI / 2 - 0.55 },
      ];
    }
    for (let i = 0; i < 2; i++) {
      const A = arms[i];
      const sx = i === 0 ? -9 : 9;
      const col = i === 0 ? "#0c1430" : suit;
      const res = bone(ctx, sx, shY + 5, A.a1, 15, A.a2, 14, 7, col);
      // gauntlet glow (cyan energy bracer, not a glove)
      ctx.fillStyle = i === 0 ? "#16234c" : "#1d2e5e";
      ctx.beginPath(); ctx.arc(res[0], res[1], 4.2, 0, TAU); ctx.fill();
      glow(ctx, res[0], res[1], 9, sprites.cyan, 0.55);
      ctx.fillStyle = "#d8fbff";
      ctx.beginPath(); ctx.arc(res[0], res[1], 1.8, 0, TAU); ctx.fill();
    }
    // shoulder pads
    ctx.fillStyle = "#24376e";
    ctx.beginPath(); ctx.ellipse(-11, shY + 4, 5.5, 4, -0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11, shY + 4, 5.5, 4, 0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(11, shY + 4, 5.5, 4, 0.3, 0.2, Math.PI - 0.2); ctx.stroke();

    // ---- head: sleek cosmic helm with crest of light ----
    ctx.fillStyle = "#0c1430";
    ctx.fillRect(-3.5, shY - 4, 7, 6);
    const hg = ctx.createLinearGradient(-9, headY - 10, 9, headY + 10);
    hg.addColorStop(0, "#2a3d78");
    hg.addColorStop(1, "#0d1533");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(-9, headY + 2);
    ctx.quadraticCurveTo(-10, headY - 13, 1, headY - 13);
    ctx.quadraticCurveTo(11, headY - 12, 10.5, headY - 1);
    ctx.quadraticCurveTo(10, headY + 8, 2, headY + 9);
    ctx.quadraticCurveTo(-7, headY + 9, -9, headY + 2);
    ctx.fill();
    // crest fin
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-6, headY - 10);
    ctx.quadraticCurveTo(-2, headY - 22 - Math.sin(t * 5) * 1.5, 7, headY - 12);
    ctx.quadraticCurveTo(0, headY - 14, -6, headY - 10);
    ctx.fill();
    glow(ctx, 0, headY - 15, 12, sprites.gold, 0.5);
    // visor
    ctx.save();
    ctx.shadowColor = CYAN; ctx.shadowBlur = 10;
    const vg = ctx.createLinearGradient(0, headY - 5, 0, headY + 3);
    vg.addColorStop(0, "#d6fbff");
    vg.addColorStop(1, "#2fb8e6");
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.moveTo(-3, headY - 5);
    ctx.lineTo(10, headY - 4);
    ctx.quadraticCurveTo(11, headY + 1, 8, headY + 3);
    ctx.lineTo(-2, headY + 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore(); // torso lean

    if (st === "spin") {
      // spin ring
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255,220,130,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -45, 46, 14, 0, t * 20, t * 20 + 4.5);
      ctx.stroke();
      ctx.strokeStyle = "rgba(90,230,255,0.8)";
      ctx.beginPath();
      ctx.ellipse(0, -50, 40, 12, 0, -t * 20, -t * 20 + 4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCape(ctx, p, time, shY, lean) {
    const st = p.state;
    const speed = Math.min(1, Math.abs(p.vx || 0) / 300);
    let flow = 18 + speed * 26;
    if (st === "dash") flow = 60;
    if (st === "jump") flow = 30;
    if (st === "fall") flow = 10;
    const wave = Math.sin(time * 7) * 6;
    const wave2 = Math.cos(time * 5.3) * 5;
    let lift = 0;
    if (st === "fall") lift = -26;
    if (st === "jump") lift = 8;
    const top = shY + 3;
    ctx.save();
    ctx.translate(lean * -10, 0);
    const g = ctx.createLinearGradient(0, top, -flow, 0);
    g.addColorStop(0, "#1b2f66");
    g.addColorStop(0.6, "#123a6e");
    g.addColorStop(1, "#0a6a8c");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-4, top);
    ctx.quadraticCurveTo(-flow * 0.6, top + 8 + lift * 0.5 + wave * 0.4, -flow - 6, top + 34 + lift + wave);
    ctx.quadraticCurveTo(-flow - 14, top + 50 + lift + wave2, -flow + 4, top + 62 + lift * 0.6 + wave2);
    ctx.quadraticCurveTo(-flow * 0.4, top + 50, 6, top + 30);
    ctx.closePath();
    ctx.fill();
    // gold trim edge
    ctx.strokeStyle = "rgba(255,211,106,0.85)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, top);
    ctx.quadraticCurveTo(-flow * 0.6, top + 8 + lift * 0.5 + wave * 0.4, -flow - 6, top + 34 + lift + wave);
    ctx.quadraticCurveTo(-flow - 14, top + 50 + lift + wave2, -flow + 4, top + 62 + lift * 0.6 + wave2);
    ctx.stroke();
    // inner star speckles
    ctx.fillStyle = "rgba(200,245,255,0.8)";
    for (let i = 0; i < 5; i++) {
      const fx = -8 - ((i * 13 + time * 20) % Math.max(10, flow));
      const fy = top + 14 + i * 8 + Math.sin(time * 3 + i) * 3 + lift * 0.5;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4 + i * 2);
      ctx.fillRect(fx, fy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // collar
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-8, top - 2); ctx.lineTo(-2, top - 7); ctx.lineTo(4, top - 2); ctx.lineTo(-2, top + 3);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawStar(ctx, x, y, R, r, n, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rad = i % 2 === 0 ? R : r;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- MECH ---------------- */
  function drawMech(ctx, p, time) {
    ctx.save();
    ctx.scale(p.facing, 1);
    const bob = p.state === "walk" ? Math.abs(Math.sin(p.anim)) * -3 : Math.sin(time * 2) * 2;
    ctx.save();
    ctx.globalAlpha = 0.4; ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.ellipse(0, 3, 52, 10, 0, 0, TAU); ctx.fill();
    ctx.restore();
    glow(ctx, 0, -80, 130, sprites.cyan, 0.35);
    glow(ctx, 0, -90, 80, sprites.gold, 0.2);

    const hipY = -70 + bob, shY = -125 + bob;
    const ph = p.anim;
    const moving = p.state === "walk";
    // legs
    for (let i = 0; i < 2; i++) {
      const s = moving ? Math.sin(ph + i * Math.PI) : 0;
      const hx = i === 0 ? -16 : 16;
      const col = i === 0 ? "#1a2448" : "#26345f";
      const res = bone(ctx, hx, hipY, Math.PI / 2 + s * 0.4, 34, Math.PI / 2 + s * 0.4 + Math.max(0, -Math.cos(ph + i * Math.PI)) * 0.4 * (moving ? 1 : 0), 34, 20, col);
      ctx.fillStyle = i === 0 ? "#2b3a6b" : "#34467e";
      rr(ctx, res[0] - 16, res[1] - 8, 40, 14, 5); ctx.fill();
      ctx.fillStyle = GOLD; ctx.fillRect(res[0] - 14, res[1] + 3, 36, 2.5);
      // knee plate
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(res[2], res[3], 6, 0, TAU); ctx.fill();
      glow(ctx, res[2], res[3], 14, sprites.gold, 0.5);
    }
    // pelvis
    ctx.fillStyle = "#1b2750";
    rr(ctx, -26, hipY - 12, 52, 24, 6); ctx.fill();
    // torso
    const tg = ctx.createLinearGradient(-40, 0, 40, 0);
    tg.addColorStop(0, "#14204a"); tg.addColorStop(0.5, "#2d427f"); tg.addColorStop(1, "#14204a");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-24, hipY - 8);
    ctx.lineTo(-42, shY + 8);
    ctx.lineTo(-30, shY - 10);
    ctx.lineTo(30, shY - 10);
    ctx.lineTo(42, shY + 8);
    ctx.lineTo(24, hipY - 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
    // core
    const pulse = 0.7 + Math.sin(time * 6) * 0.3;
    glow(ctx, 0, shY + 26, 34, sprites.cyan, pulse);
    ctx.fillStyle = "#e8fdff";
    ctx.beginPath(); ctx.arc(0, shY + 26, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = CYAN; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, shY + 26, 15, 0, TAU); ctx.stroke();

    // back thruster wings
    ctx.fillStyle = "#1a2752";
    ctx.beginPath();
    ctx.moveTo(-30, shY - 4); ctx.lineTo(-70, shY - 40 + Math.sin(time * 3) * 3); ctx.lineTo(-62, shY + 10); ctx.lineTo(-34, shY + 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(79,227,255,0.8)"; ctx.lineWidth = 2; ctx.stroke();
    glow(ctx, -66, shY + 14, 16, sprites.cyan, 0.7);

    // arms
    const firing = p.fireT > 0;
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -40 : 40;
      const col = i === 0 ? "#18234a" : "#22315f";
      let res;
      if (i === 1 && firing) res = bone(ctx, sx, shY + 6, 0.05, 30, 0, 30, 18, col);
      else {
        const s = moving ? Math.sin(ph + i * Math.PI + Math.PI) * 0.35 : Math.sin(time * 2) * 0.05;
        res = bone(ctx, sx, shY + 6, Math.PI / 2 + s + (i === 0 ? 0.15 : -0.15), 30, Math.PI / 2 + s - 0.3, 28, 18, col);
      }
      // cannon forearm
      ctx.save();
      ctx.translate(res[0], res[1]);
      ctx.fillStyle = "#2c3d72";
      rr(ctx, -8, -11, 30, 22, 6); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, -8, -11, 30, 22, 6); ctx.stroke();
      ctx.fillStyle = "#9ff3ff";
      ctx.fillRect(18, -5, 6, 10);
      glow(ctx, 22, 0, 14, sprites.cyan, firing && i === 1 ? 1 : 0.5);
      ctx.restore();
      // shoulder armor
      ctx.fillStyle = "#31447f";
      ctx.beginPath(); ctx.ellipse(sx, shY + 2, 18, 13, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, shY + 2, 18, 13, 0, Math.PI, TAU); ctx.stroke();
    }
    // head
    const headY = shY - 26;
    ctx.fillStyle = "#1b2750";
    rr(ctx, -15, headY - 14, 32, 28, 8); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, -15, headY - 14, 32, 28, 8); ctx.stroke();
    ctx.save();
    ctx.shadowColor = CYAN; ctx.shadowBlur = 14;
    ctx.fillStyle = "#d6fbff";
    rr(ctx, -6, headY - 5, 24, 7, 3); ctx.fill();
    ctx.restore();
    // V crest
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, headY - 14); ctx.lineTo(-20, headY - 30); ctx.moveTo(12, headY - 14); ctx.lineTo(22, headY - 30); ctx.stroke();
    glow(ctx, 0, headY - 22, 22, sprites.gold, 0.4);

    // shield bubble
    if (p.shield !== false) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const a = 0.18 + Math.sin(time * 4) * 0.06 + (p.shieldHit > 0 ? 0.4 : 0);
      ctx.strokeStyle = "rgba(120,235,255," + (a + 0.3) + ")";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(0, -85, 78, 100, 0, 0, TAU); ctx.stroke();
      const sg = ctx.createRadialGradient(0, -85, 50, 0, -85, 100);
      sg.addColorStop(0, "rgba(80,220,255,0)");
      sg.addColorStop(1, "rgba(80,220,255," + a + ")");
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(0, -85, 78, 100, 0, 0, TAU); ctx.fill();
      // hex hint
      ctx.strokeStyle = "rgba(255,220,140,0.18)";
      ctx.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        const ang = time * 0.5 + k * TAU / 6;
        ctx.beginPath(); ctx.arc(Math.cos(ang) * 60, -85 + Math.sin(ang) * 80, 10, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------------- COSMIC DOG ---------------- */
  function drawDog(ctx, d, time) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.facing || 1, 1);
    const s = d.scale || 1;
    ctx.scale(s, s);
    const run = d.moving ? 1 : 0;
    const ph = d.anim || time * 10;
    const bob = run ? Math.abs(Math.sin(ph)) * -3 : Math.sin(time * 3) * 1;
    glow(ctx, 0, -22 + bob, 46, d.dark ? sprites.violet : sprites.gold, 0.45);
    const body = d.dark ? "#2a2350" : "#d9a441";
    const bodyHi = d.dark ? "#4a3f86" : "#ffd77a";
    const line = d.dark ? "#b9a6ff" : "#fff1c2";
    // tail
    const wag = Math.sin(time * (run ? 14 : 7)) * 0.5;
    ctx.strokeStyle = bodyHi; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, -28 + bob);
    ctx.quadraticCurveTo(-38, -36 + bob - wag * 10, -40, -50 + bob - wag * 8);
    ctx.stroke();
    // legs
    for (let i = 0; i < 4; i++) {
      const lx = [-16, -10, 12, 18][i];
      const sw = run ? Math.sin(ph + (i % 2) * Math.PI + (i > 1 ? 0.6 : 0)) * 0.6 : 0;
      limb(ctx, lx, -18 + bob, lx + Math.sin(sw) * 14, -Math.abs(Math.cos(sw)) * 0 + 0, 5, i % 2 ? body : bodyHi);
    }
    // body
    const bg = ctx.createLinearGradient(0, -40, 0, -10);
    bg.addColorStop(0, bodyHi); bg.addColorStop(1, body);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(-2, -26 + bob, 26, 13, 0, 0, TAU); ctx.fill();
    // chest
    ctx.beginPath(); ctx.ellipse(16, -28 + bob, 11, 13, 0.2, 0, TAU); ctx.fill();
    // head
    const hy = -42 + bob;
    ctx.beginPath(); ctx.ellipse(26, hy, 12, 10, 0, 0, TAU); ctx.fill();
    // snout
    ctx.beginPath(); ctx.ellipse(38, hy + 3, 8, 5, 0.1, 0, TAU); ctx.fill();
    ctx.fillStyle = "#1a1030";
    ctx.beginPath(); ctx.ellipse(45, hy + 2, 2.6, 2, 0, 0, TAU); ctx.fill();
    // ears
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(20, hy - 7); ctx.lineTo(17, hy - 22); ctx.lineTo(27, hy - 9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(29, hy - 8); ctx.lineTo(31, hy - 22); ctx.lineTo(36, hy - 7); ctx.closePath(); ctx.fill();
    // eye
    ctx.fillStyle = d.dark ? "#7df9ff" : "#3a2a10";
    ctx.beginPath(); ctx.arc(30, hy - 2, 2.2, 0, TAU); ctx.fill();
    if (d.dark) glow(ctx, 30, hy - 2, 7, sprites.cyan, 0.8);
    // collar with star
    ctx.strokeStyle = d.dark ? GOLD : CYAN; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(15, -36 + bob); ctx.lineTo(22, -30 + bob); ctx.stroke();
    drawStar(ctx, 19, -30 + bob, 4, 1.8, 5, "#fff");
    // constellation spots
    ctx.fillStyle = line;
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 3 + i);
      ctx.beginPath(); ctx.arc(-14 + i * 8, -30 + bob + (i % 2) * 5, 1.3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------------- KEEPER ---------------- */
  function drawKeeper(ctx, k, time) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.scale(k.facing || 1, 1);
    const bob = Math.sin(time * 1.8) * 1.5;
    glow(ctx, 0, -50, 70, sprites.violet, 0.25);
    // robe
    const g = ctx.createLinearGradient(-20, 0, 20, 0);
    g.addColorStop(0, "#0b0a1c"); g.addColorStop(0.5, "#241d45"); g.addColorStop(1, "#0b0a1c");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-10, -78 + bob);
    ctx.quadraticCurveTo(-22, -40, -26, 0);
    ctx.quadraticCurveTo(-10, -4 + Math.sin(time * 2) * 2, 0, 0);
    ctx.quadraticCurveTo(14, -3, 24, 0);
    ctx.quadraticCurveTo(20, -40, 10, -78 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,211,106,0.6)"; ctx.lineWidth = 1.4; ctx.stroke();
    // hood
    ctx.fillStyle = "#15112b";
    ctx.beginPath();
    ctx.moveTo(-13, -76 + bob);
    ctx.quadraticCurveTo(-16, -100 + bob, 0, -102 + bob);
    ctx.quadraticCurveTo(16, -100 + bob, 13, -76 + bob);
    ctx.quadraticCurveTo(0, -70 + bob, -13, -76 + bob);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,211,106,0.7)"; ctx.stroke();
    // face shadow with two faint star eyes
    ctx.fillStyle = "#04030a";
    ctx.beginPath(); ctx.ellipse(1, -86 + bob, 8, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(160,235,255,0.9)";
    ctx.fillRect(-2, -87 + bob, 1.8, 1.8); ctx.fillRect(4, -87 + bob, 1.8, 1.8);
    // arm holding lantern forward
    ctx.strokeStyle = "#1c1736"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(8, -62 + bob); ctx.lineTo(26, -56 + bob); ctx.stroke();
    // lantern
    const lx = 30, ly = -44 + bob + Math.sin(time * 2.2) * 2;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(26, -56 + bob); ctx.quadraticCurveTo(30, -58 + bob, lx, ly - 12); ctx.stroke();
    glow(ctx, lx, ly, 46, sprites.gold, 0.85);
    ctx.fillStyle = "#3a2a10";
    rr(ctx, lx - 7, ly - 11, 14, 20, 3); ctx.fill();
    ctx.fillStyle = "#fff1b8";
    rr(ctx, lx - 4.5, ly - 8, 9, 14, 2); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(lx - 8, ly - 13, 16, 3);
    ctx.fillRect(lx - 8, ly + 8, 16, 3);
    ctx.restore();
  }

  /* ---------------- STAR-LIGHT ---------------- */
  function drawStarLight(ctx, x, y, time, scale, happy) {
    scale = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const fl = Math.sin(time * 8) * 0.3;
    glow(ctx, 0, 0, 26, sprites.gold, 0.8);
    glow(ctx, 0, 0, 14, sprites.white, 0.8);
    // wings
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "rgba(190,245,255,0.8)";
    const wf = Math.sin(time * 20) * 0.5;
    ctx.beginPath(); ctx.ellipse(-9, -2, 8, 4, -0.6 + wf, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, -2, 8, 4, 0.6 - wf, 0, TAU); ctx.fill();
    ctx.restore();
    drawStar(ctx, 0, 0, 9 + fl, 4, 5, "#fff4cc");
    // face
    ctx.fillStyle = "#5a3a00";
    ctx.fillRect(-3, -1.5, 1.6, 2.2); ctx.fillRect(1.5, -1.5, 1.6, 2.2);
    ctx.strokeStyle = "#5a3a00"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(0, 1, 2, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- ENEMIES ---------------- */
  function drawDrone(ctx, e, time) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing || 1, 1);
    const bob = Math.sin(time * 4 + e.x * 0.01) * 3;
    ctx.translate(0, bob);
    glow(ctx, 0, -20, 36, e.dance ? sprites.pink : sprites.red, 0.4);
    // rotor arms
    ctx.strokeStyle = "#3a4468"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-26, -30); ctx.lineTo(26, -30); ctx.stroke();
    for (const rx of [-26, 26]) {
      ctx.save();
      ctx.translate(rx, -32);
      ctx.fillStyle = "rgba(160,230,255,0.35)";
      const w = 12 * Math.abs(Math.cos(time * 40));
      ctx.beginPath(); ctx.ellipse(0, 0, 4 + w, 2.5, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // body
    const g = ctx.createLinearGradient(0, -30, 0, -8);
    g.addColorStop(0, "#4a557e"); g.addColorStop(1, "#1b2240");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, -20, 18, 13, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255,120,120,0.7)"; ctx.lineWidth = 1.5; ctx.stroke();
    // eye
    ctx.fillStyle = "#ff4d5e";
    ctx.save(); ctx.shadowColor = "#ff4d5e"; ctx.shadowBlur = 10;
    rr(ctx, 0, -24, 13, 6, 3); ctx.fill();
    ctx.restore();
    // underside gun
    ctx.fillStyle = "#2a3152";
    ctx.fillRect(4, -10, 5, 8);
    ctx.restore();
  }

  function drawAgent(ctx, e, time) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing || 1, 1);
    const ph = e.anim || 0;
    const moving = Math.abs(e.vx) > 5;
    glow(ctx, 0, -36, 44, e.dance ? sprites.pink : sprites.violet, 0.3);
    // legs
    for (let i = 0; i < 2; i++) {
      const s = moving ? Math.sin(ph + i * Math.PI) : 0;
      const res = bone(ctx, i === 0 ? -3 : 3, -30, Math.PI / 2 + s * 0.6, 15, Math.PI / 2 + s * 0.3 + 0.2, 15, 7, i === 0 ? "#0a0816" : "#15112a");
      ctx.fillStyle = "#1a1530";
      rr(ctx, res[0] - 4, res[1] - 3, 13, 6, 2); ctx.fill();
    }
    // coat
    ctx.fillStyle = "#120f24";
    ctx.beginPath();
    ctx.moveTo(-9, -62);
    ctx.lineTo(-14 - (moving ? 4 : 0), -22);
    ctx.lineTo(12, -22);
    ctx.lineTo(10, -62);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(170,120,255,0.6)"; ctx.lineWidth = 1.2; ctx.stroke();
    // arms
    const sw = moving ? Math.sin(ph) * 0.5 : 0;
    bone(ctx, 6, -56, Math.PI / 2 - 0.6 - sw, 13, 0.2, 12, 6, "#1a1530");
    // head with hood
    ctx.fillStyle = "#0d0a1c";
    ctx.beginPath(); ctx.arc(0, -70, 10, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, -68); ctx.lineTo(0, -84); ctx.lineTo(11, -68); ctx.closePath(); ctx.fill();
    // visor slit
    ctx.save(); ctx.shadowColor = "#c08cff"; ctx.shadowBlur = 8;
    ctx.fillStyle = "#d9b8ff";
    ctx.fillRect(0, -72, 9, 2.5);
    ctx.restore();
    // energy baton
    ctx.strokeStyle = "rgba(200,140,255,0.9)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(18, -50); ctx.lineTo(30, -40); ctx.stroke();
    ctx.restore();
  }

  function drawHover(ctx, e, time) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing || 1, 1);
    const bob = Math.sin(time * 3 + e.x * 0.02) * 4;
    ctx.translate(0, bob);
    glow(ctx, 0, -30, 46, e.dance ? sprites.pink : sprites.cyan, 0.35);
    // thruster glow
    glow(ctx, -4, -8, 18, sprites.cyan, 0.7);
    // body
    const g = ctx.createLinearGradient(0, -50, 0, -12);
    g.addColorStop(0, "#3b4a7a"); g.addColorStop(1, "#161d3a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-26, -30);
    ctx.quadraticCurveTo(-20, -50, 0, -50);
    ctx.quadraticCurveTo(26, -48, 30, -30);
    ctx.quadraticCurveTo(20, -14, 0, -14);
    ctx.quadraticCurveTo(-22, -14, -26, -30);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,211,106,0.7)"; ctx.lineWidth = 1.5; ctx.stroke();
    // side fins
    ctx.fillStyle = "#26325a";
    ctx.beginPath(); ctx.moveTo(-22, -32); ctx.lineTo(-40, -40); ctx.lineTo(-36, -26); ctx.closePath(); ctx.fill();
    // eye band
    ctx.save(); ctx.shadowColor = "#ff5a6a"; ctx.shadowBlur = 10;
    ctx.fillStyle = e.charge > 0 ? "#fff" : "#ff5a6a";
    rr(ctx, 4, -38, 20, 6, 3); ctx.fill();
    ctx.restore();
    // gold ring
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -28, 27, 6, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.restore();
  }

  window.NWArt = {
    init, glow, sprites, rr, limb, bone, drawStar,
    drawHero, drawMech, drawDog, drawKeeper, drawStarLight,
    drawDrone, drawAgent, drawHover,
    CYAN, GOLD,
  };
})();
