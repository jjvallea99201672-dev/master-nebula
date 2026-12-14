// Superposition Chess v2 - 3D view (Three.js, same vendored build as Jay's Battle Chess).
// Rendering only: all rules live in the page script, which calls window.View3D hooks.
import * as THREE from '../three.module.min.js';

const MODEL = { O: 'observer', P: 'phaser', T: 'tunneler', D: 'drifter', E: 'entangler', Q: 'qubit' };
const SIDEF = { L: 'light', V: 'void' };
const GLOW = { L: 0x5cc8ff, V: 0xb060ff };
const params = new URLSearchParams(location.search);
const V = {
  ready: false, lowfx: false, models: {}, modelsHigh: {}, modelsLow: {}, lod: 'high', inst: new Map(), tweens: [], fx: [], labels: new Map(),
  prev: new Map(), frames: 0, lastFpsT: performance.now(), fps: 0, burst: 0,
};
window.View3D = V;

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.8)'); g.addColorStop(.6, 'rgba(255,255,255,.15)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function skyTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#03040c'); g.addColorStop(.5, '#070a1e'); g.addColorStop(1, '#02030a');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  const clouds = [[200, 180, 260, 'rgba(110,40,200,.38)'], [760, 300, 300, 'rgba(0,140,220,.30)'], [520, 120, 220, 'rgba(255,170,60,.12)'], [900, 140, 200, 'rgba(200,60,220,.22)'], [80, 380, 220, 'rgba(40,80,220,.25)']];
  for (const [cx, cy, r, col] of clouds) { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
  for (let i = 0; i < 1400; i++) { x.fillStyle = 'rgba(255,255,255,' + (Math.random() * .8 + .15) + ')'; const s = Math.random() * 1.7; x.fillRect(Math.random() * 1024, Math.random() * 512, s, s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTexture(text, color) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.85)'; x.strokeText(text, 64, 34);
  x.shadowColor = color; x.shadowBlur = 14; x.fillStyle = color; x.fillText(text, 64, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sqPos = (r, c) => new THREE.Vector3(c - 3.5, 0, r - 3.5);


// simple tube along a quadratic bezier (TubeGeometry isn't in the vendored build)
function bezierTube(A, M, B, radius, seg = 36, sides = 6) {
  const pos = [], idx = [];
  const pt = t => { const u = 1 - t; return new THREE.Vector3(u * u * A.x + 2 * u * t * M.x + t * t * B.x, u * u * A.y + 2 * u * t * M.y + t * t * B.y, u * u * A.z + 2 * u * t * M.z + t * t * B.z); };
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, P = pt(t), P2 = pt(Math.min(1, t + .01)), P0 = pt(Math.max(0, t - .01));
    const T = P2.clone().sub(P0).normalize();
    let N = new THREE.Vector3(0, 1, 0).cross(T); if (N.length() < 1e-4) N = new THREE.Vector3(1, 0, 0).cross(T); N.normalize();
    const Bn = T.clone().cross(N).normalize();
    for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2; const v = P.clone().addScaledVector(N, Math.cos(a) * radius).addScaledVector(Bn, Math.sin(a) * radius); pos.push(v.x, v.y, v.z); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = (i + 1) * sides + j, d = (i + 1) * sides + (j + 1) % sides; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

async function init() {
  const canvas = document.getElementById('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { console.warn('WebGL unavailable, using 2D board:', e && e.message); return fail(); }
  if (params.get('nowebgl') === '1') { renderer.dispose(); return fail(); }
  V.renderer = renderer;
  const small = Math.min(innerWidth, innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent);
  let saved = null; try { saved = localStorage.getItem('scFx'); } catch (e) {}
  V.lowfx = saved ? saved === 'low' : small;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, V.lowfx ? 1.25 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = !V.lowfx; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = V.scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05060f, .014);
  const camera = V.camera = new THREE.PerspectiveCamera(40, 1, .1, 300);
  const controls = V.controls = new THREE.OrbitControls(camera, canvas);
  controls.enablePan = false; controls.minDistance = 3.5; controls.maxDistance = 26;
  controls.maxPolarAngle = Math.PI * .47; controls.minPolarAngle = .15; controls.addEventListener('start', () => { V.userOrbited = true; });
  controls.enableDamping = true; controls.dampingFactor = .08;
  resetCamera();

  // environment for metals
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: 0x141c38, side: THREE.BackSide })));
  for (const [w, h, col, px, py, pz] of [[8, 4, 0xfff0d0, 0, 8, 4], [6, 3, 0x66aaff, -8, 3, -2], [6, 3, 0xaa66ff, 8, 2, -4]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); p.position.set(px, py, pz); p.lookAt(0, 0, 0); es.add(p);
  }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(es, .04).texture;
  scene.add(new THREE.HemisphereLight(0x8fb8ff, 0x140a20, .75));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(4, 11, 7); key.castShadow = !V.lowfx;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); key.shadow.bias = -.001; scene.add(key);
  const rim = new THREE.DirectionalLight(0x9a6cff, 1.0); rim.position.set(-6, 5, -8); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x66ccff, .6); fill.position.set(-3, 4, 8); scene.add(fill);

  V.GLOWTEX = glowTexture();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })));

  V.fxG = new THREE.Group(); scene.add(V.fxG);
  V.entG = new THREE.Group(); scene.add(V.entG);
  V.hlG = new THREE.Group(); scene.add(V.hlG);
  buildBoard(scene);
  V.piecesG = new THREE.Group(); scene.add(V.piecesG);

  // bloom (High effects only)
  await setupBloom();
  // models
  const L = new THREE.GLTFLoader();
  // v3 LOD: Effects High uses the detailed v3 models (./glb/), Effects Low uses the lighter v2 models (./glb/low/).
  V.loadSet = async (lod) => {
    const store = lod === 'low' ? V.modelsLow : V.modelsHigh;
    if (Object.keys(store).length === 12) return store;
    const dir = lod === 'low' ? './glb/low/' : './glb/';
    await Promise.all(Object.values(MODEL).flatMap(n => ['light', 'void'].map(s =>
      L.loadAsync(dir + n + '_' + s + '.glb').then(g => { g.scene.traverse(o => { if (o.isMesh && o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(regMat); if (o.material.emissiveIntensity > 1) o.material.emissiveIntensity *= .6; } }); store[n + '_' + s] = g.scene; }))));
    applyMats();
    return store;
  };
  V.lod = V.lowfx ? 'low' : 'high';
  try {
    V.models = await V.loadSet(V.lod);
  } catch (e) {
    console.warn('3D piece models failed to load, using 2D board:', e && e.message); return fail();
  }
  // fetch the other set in the background so the Effects toggle can swap instantly
  setTimeout(() => { V.loadSet(V.lod === 'low' ? 'high' : 'low').catch(() => {}); }, 1500);

  setupPicking(canvas);
  resize(); addEventListener('resize', resize);
  document.body.classList.add('is3d');
  V.ready = true;
  applyFx();
  if (window.SC && window.SC.rerender) window.SC.rerender();
  requestAnimationFrame(loop);
  V.resolveReady && V.resolveReady(true);
}

function fail() { document.body.classList.remove('is3d'); document.body.classList.add('is2d'); V.failed = true; V.resolveReady && V.resolveReady(false); }
V.whenReady = new Promise(r => { V.resolveReady = r; });

async function setupBloom() {
  try {
    V.composer = new THREE.EffectComposer(V.renderer);
    V.composer.addPass(new THREE.RenderPass(V.scene, V.camera));
    V.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .22, .25, 1.0);
    V.composer.addPass(V.bloom);
    V.composer.addPass(new THREE.OutputPass());
  } catch (e) { console.warn('Bloom unavailable:', e && e.message); V.composer = null; }
}

function buildBoard(scene) {
  const tiles = V.tiles = [];
  const geo = new THREE.BoxGeometry(1, .12, 1);
  const mL = new THREE.MeshStandardMaterial({ color: 0x2a3d6e, roughness: .38, metalness: .35, emissive: 0x0a1a33, emissiveIntensity: .7 });
  const mD = new THREE.MeshStandardMaterial({ color: 0x090d1f, roughness: .32, metalness: .55, emissive: 0x05081a, emissiveIntensity: .5 });
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const t = new THREE.Mesh(geo, (r + c) % 2 ? mL : mD); const p = sqPos(r, c); t.position.set(p.x, -.06, p.z); t.receiveShadow = true;
    t.userData.sq = [r, c]; scene.add(t); tiles.push(t);
  }
  // glowing grid lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x3fd8ff, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i <= 8; i++) {
    const a = i - 4;
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(.018, .006, 8), lineMat); l1.position.set(a, .003, 0); scene.add(l1);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(8, .006, .018), lineMat); l2.position.set(0, .003, a); scene.add(l2);
  }
  // frame slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(9.4, .5, 9.4), new THREE.MeshStandardMaterial({ color: 0x0b0f22, metalness: .7, roughness: .35 })); slab.position.y = -.37; slab.receiveShadow = true; scene.add(slab);
  const em = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  for (const [w, d, px, pz] of [[9.44, .05, 0, 4.7], [9.44, .05, 0, -4.7], [.05, 9.44, 4.7, 0], [.05, 9.44, -4.7, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, .05, d), em); e.position.set(px, -.1, pz); scene.add(e); }
  const gm = new THREE.MeshBasicMaterial({ color: 0xffc83d });
  for (const [px, pz] of [[4.7, 4.7], [-4.7, 4.7], [4.7, -4.7], [-4.7, -4.7]]) { const g = new THREE.Mesh(new THREE.OctahedronGeometry(.16), gm); g.position.set(px, -.05, pz); scene.add(g); }
  const under = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.8, 72), new THREE.MeshBasicMaterial({ color: 0x7a4cff, transparent: true, opacity: .28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = -.6; scene.add(under);
  // coordinates
  const coord = (txt, x, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(txt, '#9fb4ff'), transparent: true, depthWrite: false })); s.scale.set(.7, .35, 1); s.position.set(x, .02, z); scene.add(s); };
  for (let i = 0; i < 8; i++) { coord('abcdefgh'[i], i - 3.5, 4.38); coord(String(8 - i), -4.38, i - 3.5); }
  // highlight overlays
  V.hl = [];
  const hg = new THREE.PlaneGeometry(.96, .96); hg.rotateX(-Math.PI / 2);
  for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); const p = sqPos(Math.floor(i / 8), i % 8); m.position.set(p.x, .006, p.z); m.visible = false; V.hlG.add(m); V.hl.push(m); }
  V.markers = [];
}

function resetCamera() {
  const portrait = V.camera && V.camera.aspect < .9;
  const d = V.camera.aspect < 1 ? 1 / V.camera.aspect : 1;
  // v3: fit the board to the canvas (bigger play area). Distance scales with aspect so the board fills wide or tall canvases.
  const a = V.camera.aspect || 1;
  const k = a >= 1 ? 1 : 1 / a;
  const wide = a > 1.25 ? 1 + (a - 1.25) * .12 : 1; // leave a little margin on very wide canvases
  const f = .9;
  V.camera.position.set(0, 9.6 * k * f * wide, 11.1 * k * f * wide);
  V.controls.target.set(0, .1, .2); V.controls.update();
  V.fitAspect = a;
}
V.resetCamera = () => { V.userOrbited = false; resetCamera(); };

function resize() {
  const box = document.getElementById('boardBox'); const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  V.renderer.setSize(w, h, false); if (V.composer) V.composer.setSize(w, h);
  V.camera.aspect = w / h; V.camera.fov = 40; V.camera.updateProjectionMatrix();
  if (!V.userOrbited || Math.abs((V.fitAspect || 0) - w / h) > .25) resetCamera();
  V.fitAspect = w / h;
}
V.resize = resize;

function applyFx() {
  const low = V.lowfx;
  V.renderer.shadowMap.enabled = !low;
  V.scene.traverse(o => { if (o.isMesh) o.castShadow = o.castShadow && !low ? true : o.castShadow; });
  document.body.classList.toggle('lowfx', low);
  const b = document.getElementById('fxBtn'); if (b) b.textContent = 'Effects: ' + (low ? 'Low' : 'High');
}
V.setFx = (low) => {
  V.lowfx = !!low; try { localStorage.setItem('scFx', low ? 'low' : 'high'); } catch (e) {} applyFx(); resize();
  const want = low ? 'low' : 'high';
  if (want !== V.lod) {
    V.loadSet(want).then(store => {
      V.lod = want; V.models = store;
      V.clear();
      if (window.SC && window.SC.rerender) window.SC.rerender();
    }).catch(e => console.warn('Could not load ' + want + ' piece models:', e && e.message));
  }
};
V.lodInfo = () => ({ lod: V.lod, lowfx: V.lowfx, high: Object.keys(V.modelsHigh).length, low: Object.keys(V.modelsLow).length });


// ---------------- v4: army colours (ported from Battle Chess) ----------------
const PRESETS = [
  { id: 'silver', name: 'Silver/Blue', body: 0xe4eaf4, trim: 0xf5cf78, glow: 0x38b6ff, defFor: 'L' },
  { id: 'obsidian', name: 'Obsidian/Violet', body: 0x2a2534, trim: 0xc08f4c, glow: 0xaa44ff, defFor: 'V' },
  { id: 'gold', name: 'Gold', body: 0xcfa84a, trim: 0xfff1c2, glow: 0xffb21e },
  { id: 'ice', name: 'Ice', body: 0xcfe9f5, trim: 0x8fd0ff, glow: 0x7fe8ff },
  { id: 'emerald', name: 'Emerald', body: 0x1f6b4a, trim: 0xe0c36a, glow: 0x2dff9a },
  { id: 'crimson', name: 'Crimson', body: 0x7a1722, trim: 0xd8a24a, glow: 0xff3355 },
  { id: 'sunset', name: 'Sunset', body: 0xb5543a, trim: 0xffc86a, glow: 0xff7a2d },
  { id: 'jade', name: 'Jade', body: 0x8fd6b4, trim: 0xd9c97a, glow: 0x5affd0 },
];
const hx = n => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
const parseHex = v => { const n = parseInt(String(v).replace('#', ''), 16); return isFinite(n) ? n & 0xffffff : null; };
const DEFCOL = { L: { p: 'gold' }, V: { p: 'obsidian' } };
// Superposition Chess defaults: Light is gold, Void is dark metal with violet glow.
const SCDEF = { L: { body: 0xd9a441, glow: 0x3aa8ff, trim: 0xf6d98a }, V: { body: 0x2a2233, glow: 0xa23cff, trim: 0x8a6a3a } };
let COLORS = { L: { p: 'default' }, V: { p: 'default' } };
try { const c = JSON.parse(localStorage.getItem('scColorsV4') || 'null'); if (c && c.L && c.V) COLORS = c; } catch (e) {}
function palOf(side) {
  const st = COLORS[side] || {};
  if (st.p === 'default' || !st.p) return { id: 'default', ...SCDEF[side], def: true };
  if (st.p === 'custom') { const b = parseHex(st.body), g = parseHex(st.glow); return { id: 'custom', body: b == null ? SCDEF[side].body : b, glow: g == null ? SCDEF[side].glow : g, trim: SCDEF[side].trim, def: false }; }
  const p = PRESETS.find(x => x.id === st.p); if (!p) return { id: 'default', ...SCDEF[side], def: true };
  return { id: p.id, body: p.body, trim: p.trim, glow: p.glow, def: false };
}
function colorWarn() {
  const a = palOf('L'), b = palOf('V');
  const d = (x, y) => { const u = new THREE.Color(x), v = new THREE.Color(y); return Math.hypot(u.r - v.r, u.g - v.g, u.b - v.b) * 255; };
  return d(a.body, b.body) < 70 && d(a.glow, b.glow) < 110;
}
const REG = new Map(); // material -> {side, role, o:{color, emissive}}
function roleOf(name) {
  const m = String(name || '').match(/^sc_(light|void)_(.+)$/); if (!m) return null;
  const k = m[2];
  let role = null;
  if (/^(metal)$/.test(k)) role = 'body';
  else if (/^(metal2)$/.test(k)) role = 'trim';
  else if (/^(base|dark|rock)$/.test(k)) role = 'base';
  else if (/^(glow|iris|crystal|portal|planet|voidball|sclera)$/.test(k)) role = 'glow';
  else if (/^(glow2)$/.test(k)) role = 'glow2';
  return role ? { side: m[1] === 'light' ? 'L' : 'V', role } : null;
}
function regMat(m, src) {
  if (!m || REG.has(m)) return;
  const r = roleOf(m.name); if (!r) return;
  // a clone made after recolouring must remember the ORIGINAL colours of its source material
  const base = src && REG.get(src);
  const o = base ? { color: base.o.color ? base.o.color.clone() : null, emissive: base.o.emissive ? base.o.emissive.clone() : null }
                 : { color: m.color ? m.color.clone() : null, emissive: m.emissive ? m.emissive.clone() : null };
  REG.set(m, { side: r.side, role: r.role, o });
}
const _a = new THREE.Color(), _b = new THREE.Color();
const mixc = (a, b, t) => _a.set(a).lerp(_b.set(b), t).clone();
function paintMat(m, e, pal) {
  const o = e.o;
  if (pal.def) { if (o.color && m.color) m.color.copy(o.color); if (o.emissive && m.emissive) m.emissive.copy(o.emissive); return; }
  const light = e.side === 'L';
  switch (e.role) {
    case 'body': m.color.set(pal.body); break;
    case 'trim': m.color.copy(mixc(pal.body, 0xffffff, light ? .35 : .25)); if (!light) m.color.copy(mixc(pal.trim, pal.body, .35)); break;
    case 'base': m.color.copy(new THREE.Color(pal.body).multiplyScalar(.3)); break;
    case 'glow': if (m.color) m.color.copy(mixc(pal.glow, 0xffffff, .55)); if (m.emissive) m.emissive.set(pal.glow); break;
    case 'glow2': if (m.color) m.color.copy(mixc(pal.glow, 0xffffff, .85)); if (m.emissive) m.emissive.copy(mixc(pal.glow, 0xffffff, .45)); break;
  }
}
function ghostTint(side) { const p = palOf(side); return p.def ? (side === 'L' ? 0x7fe0ff : 0xd08cff) : mixc(p.glow, 0xffffff, .3).getHex(); }
function labelColor(side) { const p = palOf(side); return p.def ? (side === 'L' ? '#bfefff' : '#e6c8ff') : '#' + mixc(p.glow, 0xffffff, .6).getHexString(); }
function applyMats() {
  const pals = { L: palOf('L'), V: palOf('V') };
  REG.forEach((e, m) => paintMat(m, e, pals[e.side]));
  // ghosts + labels on live instances
  for (const h of V.inst.values()) {
    const s = h.userData.s;
    for (const gm of h.userData.ghosts || []) { regMat(gm); if (gm.userData.shader) gm.userData.shader.uniforms.uGhost.value.set(ghostTint(s)); }
    if (h.userData.label) { const old = h.userData.label.material.map; h.userData.label.material.map = labelTexture(h.userData.labelText || '', labelColor(s)); h.userData.label.material.needsUpdate = true; if (old) old.dispose(); }
  }
}
V.colors = {
  presets: PRESETS, hx, get: () => JSON.parse(JSON.stringify(COLORS)), pal: palOf, warn: colorWarn,
  set(side, patch) {
    const st = COLORS[side] || {};
    if (patch.p && patch.p !== 'custom') COLORS[side] = { p: patch.p };
    else { const cur = palOf(side); COLORS[side] = Object.assign({ p: 'custom', body: hx(cur.body), glow: hx(cur.glow) }, st.p === 'custom' ? st : {}, patch, { p: 'custom' }); }
    try { localStorage.setItem('scColorsV4', JSON.stringify(COLORS)); } catch (e) {}
    applyMats(); if (window.SC && SC.colorsChanged) SC.colorsChanged();
  },
  reset() { COLORS = { L: { p: 'default' }, V: { p: 'default' } }; try { localStorage.removeItem('scColorsV4'); } catch (e) {} applyMats(); if (window.SC && SC.colorsChanged) SC.colorsChanged(); },
  apply: applyMats,
};

// ---------------- pieces ----------------
function makeGhostMaterial(src, side) {
  const m = src.clone();
  m.transparent = true; m.depthWrite = false; m.opacity = .42;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = { value: 0 }; sh.uniforms.uGhost = { value: new THREE.Color(side === 'L' ? 0x7fe0ff : 0xd08cff) };
    m.userData.shader = sh;
    sh.vertexShader = 'varying float vGhY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGhY = position.y;');
    sh.fragmentShader = 'uniform float uTime; uniform vec3 uGhost; varying float vGhY;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      'float band = 0.5 + 0.5 * sin(vGhY * 28.0 - uTime * 5.0);\nfloat fl = 0.85 + 0.15 * sin(uTime * 9.0 + vGhY * 3.0);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uGhost, 0.35) + uGhost * band * 0.25;\ngl_FragColor.a *= (0.55 + 0.45 * band) * fl;\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey = () => 'ghost' + side;
  return m;
}
function makeInstance(key, t, s, ghost, n) {
  const src = V.models[MODEL[t] + '_' + SIDEF[s]];
  const root = src.clone(true);
  const anim = {}, mats = [], ghosts = [];
  root.traverse(o => {
    if (o.userData && o.userData.role && o.userData.role !== 'root') anim[o.userData.role] = o;
    if (o.isMesh) {
      o.castShadow = !V.lowfx; o.receiveShadow = false;
      if (ghost) { const srcM = o.material; o.material = makeGhostMaterial(o.material, s); ghosts.push(o.material); regMat(o.material, srcM); if (o.material.userData.shader) o.material.userData.shader.uniforms.uGhost.value.set(ghostTint(s)); }
      else if (o.material && o.material.emissive) { const srcE = o.material; o.material = o.material.clone(); mats.push(o.material); regMat(o.material, srcE); }
    }
  });
  root.scale.setScalar(.92);
  const holder = new THREE.Group(); holder.add(root);
  holder.userData = { key, t, s, ghost, anim, mats, ghosts, phase: Math.random() * 6.28, baseEm: mats.map(m => m.emissiveIntensity) };
  if (ghost) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(Math.round(100 / n) + '%', labelColor(s)), transparent: true, depthWrite: false, depthTest: false }));
    sp.scale.set(.62, .31, 1); sp.position.y = 2.0; sp.renderOrder = 5; holder.add(sp); holder.userData.label = sp; holder.userData.labelText = Math.round(100 / n) + '%';
  }
  V.piecesG.add(holder);
  V.inst.set(key, holder);
  return holder;
}
function disposeInstance(h) {
  h.traverse(o => { if (o.isMesh && o.material) o.material.dispose && o.material.dispose(); });
  V.piecesG.remove(h);
}

function tween(dur, fn, done) { V.tweens.push({ t0: performance.now(), dur, fn, done }); }

V.sync = function (st, sel, helpers) {
  if (!V.ready) return;
  const seen = new Set();
  for (const p of st.pieces) {
    if (p.dead) continue;
    const list = p.g ? p.g.map((q, k) => ({ key: p.id + 'g' + k, r: q[0], c: q[1], k })) : [{ key: String(p.id), r: p.r, c: p.c, k: -1 }];
    for (const it of list) {
      seen.add(it.key);
      let h = V.inst.get(it.key);
      const sig = p.t + p.s + (it.k >= 0 ? 'g' + p.g.length : 'r');
      if (h && h.userData.sig !== sig) { disposeInstance(h); V.inst.delete(it.key); h = null; }
      const target = sqPos(it.r, it.c);
      if (!h) {
        h = makeInstance(it.key, p.t, p.s, it.k >= 0, p.g ? p.g.length : 1); h.userData.sig = sig;
        const pp = V.prev.get(p.id);
        if (pp && it.k >= 0) { // split: ghosts fly out from where the piece stood
          const from = sqPos(pp[0], pp[1]); h.position.copy(from);
          const to = target.clone();
          tween(520, k => { h.position.lerpVectors(from, to, k); h.position.y = Math.sin(k * Math.PI) * .5; }, () => h.position.copy(to));
        } else h.position.copy(target);
      } else if (h.position.distanceTo(target) > .01 && !h.userData.moving) {
        const from = h.position.clone(), to = target.clone(), dist = from.distanceTo(to);
        h.userData.moving = true;
        tween(Math.min(650, 260 + dist * 60), k => { h.position.lerpVectors(from, to, k); h.position.y = Math.sin(k * Math.PI) * (.25 + dist * .06); }, () => { h.position.copy(to); h.userData.moving = false; });
      }
      h.userData.selected = !!(sel && sel.id === p.id);
      h.userData.sq = [it.r, it.c];
    }
    if (!p.g) V.prev.set(p.id, [p.r, p.c]);
  }
  for (const [k, h] of V.inst) if (!seen.has(k)) { disposeInstance(h); V.inst.delete(k); }
  syncEnt(st);
  syncHighlights(st, sel, helpers);
};

function syncEnt(st) {
  for (const c of [...V.entG.children]) { V.entG.remove(c); c.geometry.dispose(); c.material.dispose(); }
  const done = new Set();
  for (const p of st.pieces) {
    if (p.dead || !p.g) continue;
    for (const lid of p.ent) {
      const key = Math.min(p.id, lid) + '-' + Math.max(p.id, lid); if (done.has(key)) continue; done.add(key);
      const q = st.pieces.find(x => x.id === lid); if (!q || q.dead || !q.g) continue;
      let best = null, bd = 1e9;
      for (const a of p.g) for (const b of q.g) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < bd) { bd = d; best = [a, b]; } }
      const A = sqPos(best[0][0], best[0][1]).setY(.9), B = sqPos(best[1][0], best[1][1]).setY(.9);
      const mid = A.clone().add(B).multiplyScalar(.5); mid.y = 1.3 + bd * .28;
      const tube = new THREE.Mesh(bezierTube(A, mid, B, .035, 40, 6), new THREE.MeshBasicMaterial({ color: 0xff5cf0, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
      const halo = new THREE.Mesh(bezierTube(A, mid, B, .09, 40, 6), new THREE.MeshBasicMaterial({ color: 0xff5cf0, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
      V.entG.add(tube); V.entG.add(halo);
    }
  }
}

function syncHighlights(st, sel, H) {
  for (const m of V.hl) m.visible = false;
  for (const m of V.markers) { V.hlG.remove(m); m.geometry.dispose(); m.material.dispose(); }
  V.markers = [];
  const show = (r, c, color, opacity) => { const m = V.hl[r * 8 + c]; m.visible = true; m.material.color.set(color); m.material.opacity = opacity == null ? .55 : opacity; };
  const ring = (r, c, color, inner, outer) => { const g = new THREE.RingGeometry(inner, outer, 40); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); const p = sqPos(r, c); m.position.set(p.x, .012, p.z); V.hlG.add(m); V.markers.push(m); };
  if (st.last) { show(st.last.from[0], st.last.from[1], 0xffc83d, .22); if (st.last.to) show(st.last.to[0], st.last.to[1], 0xffc83d, .22); }
  for (const s of ['L', 'V']) { const o = H.attacked(st, s); if (o) { show(o.r, o.c, 0xff3050, .6); } }
  if (!sel) return;
  const p = st.pieces.find(x => x.id === sel.id); if (!p || p.dead) return;
  const m = H.occ(st);
  if (p.g) for (const [r, c] of p.g) show(r, c, 0x00e5ff, .45); else show(p.r, p.c, 0x00e5ff, .45);
  if (sel.mode === 'move' && !p.g) for (const [r, c] of H.moves(p, m)) { if (m[r * 8 + c]) ring(r, c, 0xff4d6d, .38, .47); else ring(r, c, 0x00e5ff, .12, .21); }
  if (sel.mode === 'split') for (const [r, c] of H.splits(p, m)) show(r, c, sel.picks.some(x => x[0] === r && x[1] === c) ? 0xffffff : 0xb060ff, sel.picks.some(x => x[0] === r && x[1] === c) ? .75 : .4);
  if (sel.mode === 'ent') for (const q of H.entCand(st, p)) for (const [r, c] of q.g) ring(r, c, sel.picks.includes(q.id) ? 0xffffff : 0xff5cf0, .39, .47);
}

V.clear = function () { for (const h of V.inst.values()) disposeInstance(h); V.inst.clear(); V.prev.clear(); };

// ---------------- effects ----------------
function particles(pos, color, n, spread, up) {
  n = V.lowfx ? Math.ceil(n * .4) : n;
  const arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { arr[i * 3] = pos.x + (Math.random() - .5) * .3; arr[i * 3 + 1] = pos.y + Math.random() * 1.2; arr[i * 3 + 2] = pos.z + (Math.random() - .5) * .3;
    vel.push(new THREE.Vector3((Math.random() - .5) * spread, Math.random() * up, (Math.random() - .5) * spread)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .16, map: V.GLOWTEX, color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; V.fxG.add(pts);
  V.fx.push({ o: pts, t0: performance.now(), dur: 1300, step: (k, dt) => { const P = g.attributes.position; for (let i = 0; i < n; i++) { P.array[i * 3] += vel[i].x * dt; P.array[i * 3 + 1] += vel[i].y * dt; P.array[i * 3 + 2] += vel[i].z * dt; vel[i].y -= dt * .6; } P.needsUpdate = true; pts.material.opacity = 1 - k; }, end: () => { V.fxG.remove(pts); g.dispose(); pts.material.dispose(); } });
}
function ringFx(pos, color, size, dur) {
  const g = new THREE.RingGeometry(.8, 1, 56); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.position.set(pos.x, .03, pos.z); V.fxG.add(m);
  V.fx.push({ o: m, t0: performance.now(), dur, step: k => { m.scale.setScalar(.3 + k * size); m.material.opacity = 1 - k; }, end: () => { V.fxG.remove(m); g.dispose(); m.material.dispose(); } });
}
function flash(pos, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: V.GLOWTEX, color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.set(pos.x, .8, pos.z); s.scale.setScalar(1); V.fxG.add(s);
  V.fx.push({ o: s, t0: performance.now(), dur: 800, step: k => { s.scale.setScalar(1 + k * 2.5); s.material.opacity = 1 - k; }, end: () => { V.fxG.remove(s); s.material.dispose(); } });
}
V.collapseFx = function (e) {
  if (!V.ready) return;
  const real = e.copies[e.real], rp = sqPos(real[0], real[1]);
  ringFx(rp, 0xffffff, 2.2, 900); ringFx(rp, GLOW[e.s], 3.0, 1100); flash(rp, 0xffffff);
  particles(rp, GLOW[e.s], 30, .6, 1.4);
  // flash the real copy solid: boost emissives briefly
  for (const h of V.inst.values()) { const q = h.userData.sq; if (q && q[0] === real[0] && q[1] === real[1] && !h.userData.ghost) h.userData.flashUntil = performance.now() + 900; }
  e.copies.forEach((cp, i) => {
    if (i === e.real) return;
    const fp = sqPos(cp[0], cp[1]);
    particles(fp, e.s === 'L' ? 0x9fe8ff : 0xd8a0ff, 70, 1.6, 1.2);
    // dissolving ghost copy
    const src = V.models[MODEL[e.t] + '_' + SIDEF[e.s]]; const g = src.clone(true);
    g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.depthWrite = false; o.material.opacity = .5; } });
    g.scale.setScalar(.92); g.position.copy(fp); V.fxG.add(g);
    V.fx.push({ o: g, t0: performance.now(), dur: 1100, step: k => { g.scale.setScalar(.92 * (1 + k * .35)); g.rotation.y = k * .8; g.position.y = k * .6; g.traverse(o => { if (o.isMesh) o.material.opacity = .5 * (1 - k); }); },
      end: () => { V.fxG.remove(g); g.traverse(o => { if (o.isMesh) o.material.dispose(); }); } });
  });
};
V.captureFx = function (e) { if (!V.ready) return; const p = sqPos(e.r, e.c); ringFx(p, e.type === 'miss' ? 0xc78bff : 0xff4d6d, 1.8, 800); particles(p, e.type === 'miss' ? 0xc78bff : 0xff8060, 30, 1.2, 1.5); };
V.chainFx = function () { if (!V.ready) return; V.burst = performance.now(); for (let i = 0; i < 6; i++) ringFx(new THREE.Vector3(0, 0, 0), i % 2 ? 0xff5cf0 : 0x00e5ff, 9 + i, 1800 + i * 120); particles(new THREE.Vector3(0, .5, 0), 0xffffff, 260, 7, 5); };

// ---------------- picking ----------------
function setupPicking(canvas) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 8) return; // orbit drag
    const rc = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, V.camera);
    const objs = [...V.tiles]; for (const h of V.inst.values()) objs.push(h);
    const hits = ray.intersectObjects(objs, true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !o.userData.sq) o = o.parent;
      if (o && o.userData.sq) { const [r, c] = o.userData.sq; window.SC && window.SC.click && window.SC.click(r, c); return; }
    }
  });
}
V.screenOf = function (r, c) {
  const p = sqPos(r, c); p.y = .3; p.project(V.camera);
  const rc = V.renderer.domElement.getBoundingClientRect();
  return { x: rc.left + (p.x + 1) / 2 * rc.width, y: rc.top + (1 - p.y) / 2 * rc.height };
};

// ---------------- loop ----------------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  V.controls.update();
  for (const h of V.inst.values()) {
    const u = h.userData, a = u.anim, ph = u.phase;
    if (a.eye) { a.eye.rotation.y = Math.sin(t * .45 + ph) * .55; a.eye.rotation.x = Math.sin(t * .3 + ph) * .08; }
    if (a.ribbons) a.ribbons.rotation.y = t * .7 + ph;
    if (a.vortex) a.vortex.rotation.z = -t * .9 - ph;
    if (a.rings) a.rings.rotation.y = t * .25 + ph;
    if (a.loop) { const s = 1 + Math.sin(t * 2.2 + ph) * .035; a.loop.scale.set(s, s, s); }
    if (a.cage) a.cage.rotation.y = t * .5 + ph;
    const sel = u.selected ? .35 + .25 * Math.sin(t * 6) : 0;
    const fl = u.flashUntil && now < u.flashUntil ? (u.flashUntil - now) / 900 * 2.5 : 0;
    u.mats.forEach((m, i) => { m.emissiveIntensity = u.baseEm[i] * (1 + sel + fl) + fl; });
    for (const m of u.ghosts) if (m.userData.shader) { m.userData.shader.uniforms.uTime.value = t + ph; m.userData.shader.uniforms.uGhost.value.set(ghostTint(u.s)); }
    if (u.label) u.label.position.y = 2.0 + Math.sin(t * 2 + ph) * .06;
  }
  for (const c of V.entG.children) c.material.opacity = (c.material.opacity > .5 ? .75 : .18) + .15 * Math.sin(t * 3);
  // tweens
  for (let i = V.tweens.length - 1; i >= 0; i--) { const w = V.tweens[i]; const k = Math.min(1, (now - w.t0) / w.dur); const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; w.fn(e); if (k >= 1) { V.tweens.splice(i, 1); w.done && w.done(); } }
  for (let i = V.fx.length - 1; i >= 0; i--) { const f = V.fx[i]; const k = (now - f.t0) / f.dur; if (k >= 1) { f.end(); V.fx.splice(i, 1); continue; } f.step(k, dt); }
  if (V.composer && !V.lowfx) V.composer.render(); else V.renderer.render(V.scene, V.camera);
  V.frames++;
  if (now - V.lastFpsT > 1000) { V.fps = V.frames * 1000 / (now - V.lastFpsT); V.frames = 0; V.lastFpsT = now; }
}
init().catch(e => { console.error('3D init failed', e); fail(); });
