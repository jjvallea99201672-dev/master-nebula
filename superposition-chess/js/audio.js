// Superposition Chess v4 - procedural sound effects + ambient music (Web Audio API, no samples).
// Everything is synthesized, so there are no copyrighted sounds and no extra downloads.
(function () {
  'use strict';
  const LS = 'scAudioV4';
  const S = { sound: true, music: true, sfxVol: 0.7, musicVol: 0.3 };
  try { Object.assign(S, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} };
  const A = { ctx: null, ok: false, started: false, log: [], music: null, settings: S, failed: false };
  window.SCAudio = A;
  const AC = window.AudioContext || window.webkitAudioContext;

  function note(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function logCall(name, vol) { A.log.push({ name, vol: +(vol == null ? 1 : vol).toFixed(2), t: Math.round(performance.now()) }); if (A.log.length > 400) A.log.shift(); }

  // ---------- graph ----------
  function setupGraph(ctx) {
    const master = ctx.createGain(); master.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ctx.destination);
    const sfx = ctx.createGain(); sfx.connect(master);
    const music = ctx.createGain(); music.connect(master);
    // a touch of space on the effects
    const send = ctx.createGain(); send.gain.value = 0.22;
    const delay = ctx.createDelay(1.0); delay.delayTime.value = 0.19;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 3200;
    sfx.connect(send); send.connect(delay); delay.connect(damp); damp.connect(fb); fb.connect(delay); damp.connect(master);
    return { master, comp, sfx, music };
  }
  function applyLevels(now) {
    if (!A.g) return;
    const hidden = document.hidden;
    const t = A.ctx.currentTime;
    A.g.sfx.gain.setTargetAtTime(S.sound && !hidden ? S.sfxVol * 2.6 : 0, t, 0.03);
    A.g.music.gain.setTargetAtTime(S.music && !hidden ? S.musicVol * 1.1 : 0, t, 0.15);
  }

  function init() {
    if (A.ctx || A.failed) return;
    try {
      if (!AC) { A.failed = true; return; }
      const ctx = A.ctx = new AC();
      A.g = setupGraph(ctx);
      A.noiseBuf = makeNoise(ctx, 2.0);
      applyLevels();
      A.ok = true;
      startMusic();
    } catch (e) { A.failed = true; A.ctx = null; }
  }
  function unlock() {
    init();
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    A.started = !!A.ctx;
  }
  A.unlock = unlock;
  const gesture = () => { unlock(); };
  ['pointerdown', 'keydown', 'touchstart', 'mousedown'].forEach(ev => addEventListener(ev, gesture, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!A.ctx) return;
    applyLevels();
    try { if (document.hidden) A.ctx.suspend().catch(() => {}); else if (A.started) A.ctx.resume().catch(() => {}); } catch (e) {}
  });

  function makeNoise(ctx, sec) {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // ---------- synth helpers (work on any BaseAudioContext) ----------
  function env(g, t, a, d, peak, sus, rel) {
    const p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(0.0001, t);
    p.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    if (sus != null) { p.exponentialRampToValueAtTime(Math.max(sus, 0.0002), t + a + d); p.setValueAtTime(Math.max(sus, 0.0002), t + a + d + rel * 0.0); }
    else p.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(ctx, out, o) {
    const t = o.t, dur = o.dur || 0.3;
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    const g = ctx.createGain();
    const a = o.a == null ? 0.005 : o.a;
    env(g, t, a, dur, o.gain == null ? 0.2 : o.gain);
    let node = osc;
    if (o.filter) { const f = ctx.createBiquadFilter(); f.type = o.filter; f.frequency.setValueAtTime(o.fc || 1200, t); if (o.fc2) f.frequency.exponentialRampToValueAtTime(o.fc2, t + dur); f.Q.value = o.q || 1; osc.connect(f); node = f; }
    if (o.vib) { const l = ctx.createOscillator(); l.frequency.value = o.vib; const lg = ctx.createGain(); lg.gain.value = o.vibDepth || 6; l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(t + a + dur + 0.1); }
    node.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + a + dur + 0.1);
    return osc;
  }
  function noise(ctx, out, buf, o) {
    const t = o.t, dur = o.dur || 0.3;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.fc || 1000, t);
    if (o.fc2) f.frequency.exponentialRampToValueAtTime(o.fc2, t + dur);
    f.Q.value = o.q || 1;
    const g = ctx.createGain(); env(g, t, o.a == null ? 0.01 : o.a, dur, o.gain == null ? 0.2 : o.gain);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t); src.stop(t + dur + 0.2);
  }
  function bell(ctx, out, t, f, gain, dur) {
    // FM bell
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 2.76; mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
    mod.connect(mg); mg.connect(car.frequency);
    env(g, t, 0.004, dur, gain);
    car.connect(g); g.connect(out);
    car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
  }

  // ---------- sound effects ----------
  const SFX = {
    select(ctx, out, nb, t) {
      tone(ctx, out, { t, f: 1760, type: 'sine', dur: 0.16, gain: 0.16 });
      tone(ctx, out, { t, f: 2637, type: 'sine', dur: 0.10, gain: 0.06 });
      tone(ctx, out, { t: t + 0.012, f: 3520, type: 'triangle', dur: 0.06, gain: 0.025 });
    },
    move(ctx, out, nb, t) {
      noise(ctx, out, nb, { t, dur: 0.38, fc: 500, fc2: 2600, q: 1.4, a: 0.08, gain: 0.16 });
      tone(ctx, out, { t, f: 330, f2: 660, type: 'sine', dur: 0.34, glide: 0.3, gain: 0.07, a: 0.05 });
    },
    illegal(ctx, out, nb, t) {
      tone(ctx, out, { t, f: 150, f2: 110, type: 'triangle', dur: 0.16, gain: 0.16, filter: 'lowpass', fc: 500 });
      noise(ctx, out, nb, { t, dur: 0.06, fc: 300, filter: 'lowpass', gain: 0.05 });
    },
    split(ctx, out, nb, t) {
      const ch = [72, 76, 79, 83];
      ch.forEach((n, i) => tone(ctx, out, { t: t + i * 0.045, f: note(n), type: 'triangle', dur: 0.22, gain: 0.07, a: 0.01 }));
      // divides into two detuned voices
      [84, 88].forEach(n => {
        tone(ctx, out, { t: t + 0.22, f: note(n), detune: -14, type: 'sine', dur: 0.55, gain: 0.07, a: 0.03, vib: 5, vibDepth: 8 });
        tone(ctx, out, { t: t + 0.22, f: note(n), detune: +14, type: 'sine', dur: 0.55, gain: 0.07, a: 0.03, vib: 5.6, vibDepth: 8 });
      });
      noise(ctx, out, nb, { t: t + 0.18, dur: 0.5, fc: 4000, fc2: 8000, q: 0.8, a: 0.05, gain: 0.035 });
    },
    measure(ctx, out, nb, t) { // rising dice-roll ticks only
      for (let i = 0; i < 9; i++) {
        const tt = t + i * (0.075 - i * 0.003);
        noise(ctx, out, nb, { t: tt, dur: 0.035, fc: 1800 + i * 260, q: 3, a: 0.002, gain: 0.10 });
        tone(ctx, out, { t: tt, f: 900 + i * 130, type: 'square', dur: 0.025, gain: 0.025, filter: 'lowpass', fc: 3000 });
      }
    },
    collapseReal(ctx, out, nb, t) {
      SFX.measure(ctx, out, nb, t);
      const t2 = t + 0.66;
      [72, 76, 79, 84].forEach((n, i) => tone(ctx, out, { t: t2 + i * 0.02, f: note(n), type: 'triangle', dur: 0.7 - i * 0.05, gain: 0.09, a: 0.01 }));
      bell(ctx, out, t2, note(96), 0.05, 0.6);
    },
    collapseEmpty(ctx, out, nb, t) {
      SFX.measure(ctx, out, nb, t);
      const t2 = t + 0.66;
      tone(ctx, out, { t: t2, f: note(69), f2: note(64), type: 'sine', dur: 0.7, gain: 0.11, a: 0.02, filter: 'bandpass', fc: 700, q: 4 });
      tone(ctx, out, { t: t2, f: note(69) * 2.01, f2: note(64) * 2.01, type: 'sine', dur: 0.6, gain: 0.03, a: 0.02 });
      noise(ctx, out, nb, { t: t2, dur: 0.5, fc: 900, fc2: 300, q: 2, a: 0.05, gain: 0.05 });
    },
    capture(ctx, out, nb, t) {
      tone(ctx, out, { t, f: 160, f2: 45, type: 'sine', dur: 0.35, gain: 0.38 });
      noise(ctx, out, nb, { t, dur: 0.18, fc: 2500, fc2: 400, filter: 'lowpass', a: 0.002, gain: 0.22 });
      [88, 91, 95, 98].forEach((n, i) => bell(ctx, out, t + 0.08 + i * 0.05, note(n), 0.045, 0.35));
    },
    whiff(ctx, out, nb, t) {
      noise(ctx, out, nb, { t, dur: 0.32, fc: 3000, fc2: 500, q: 1.2, a: 0.03, gain: 0.16 });
      tone(ctx, out, { t: t + 0.05, f: 700, f2: 260, type: 'sine', dur: 0.28, gain: 0.05 });
    },
    entangle(ctx, out, nb, t) {
      tone(ctx, out, { t, f: note(69) * 0.955, f2: note(69), type: 'sine', dur: 0.9, glide: 0.55, gain: 0.10, a: 0.04 });
      tone(ctx, out, { t, f: note(69) * 1.045, f2: note(69), type: 'sine', dur: 0.9, glide: 0.55, gain: 0.10, a: 0.04 });
      tone(ctx, out, { t: t + 0.55, f: note(81), type: 'triangle', dur: 0.5, gain: 0.05, a: 0.03, vib: 6, vibDepth: 20 });
      tone(ctx, out, { t: t + 0.75, f: note(69), type: 'sine', dur: 0.35, gain: 0.06, a: 0.02, vib: 6, vibDepth: 25 });
    },
    warn(ctx, out, nb, t) {
      for (let i = 0; i < 2; i++) {
        tone(ctx, out, { t: t + i * 0.26, f: note(57), type: 'triangle', dur: 0.2, gain: 0.09, a: 0.03, filter: 'lowpass', fc: 900 });
        tone(ctx, out, { t: t + i * 0.26, f: note(60), type: 'sine', dur: 0.2, gain: 0.04, a: 0.03 });
      }
    },
    chain(ctx, out, nb, t) {
      noise(ctx, out, nb, { t, dur: 1.6, fc: 300, fc2: 6000, q: 0.7, a: 0.4, gain: 0.12 });
      tone(ctx, out, { t: t + 0.3, f: 90, f2: 35, type: 'sine', dur: 1.2, gain: 0.35 });
      const seq = [60, 64, 67, 71, 72, 76, 79, 83, 84, 88, 91];
      seq.forEach((n, i) => { const tt = t + 0.25 + i * 0.07; tone(ctx, out, { t: tt, f: note(n), type: 'triangle', dur: 0.45, gain: 0.07 }); bell(ctx, out, tt, note(n + 12), 0.03, 0.5); });
      [60, 67, 72, 76].forEach(n => tone(ctx, out, { t: t + 1.05, f: note(n), type: 'sine', dur: 1.1, gain: 0.07, a: 0.05 }));
    },
    win(ctx, out, nb, t) {
      [72, 76, 79, 84].forEach((n, i) => { tone(ctx, out, { t: t + i * 0.12, f: note(n), type: 'triangle', dur: 0.5, gain: 0.10 }); });
      [72, 79, 84, 88].forEach(n => tone(ctx, out, { t: t + 0.5, f: note(n), type: 'sine', dur: 1.2, gain: 0.06, a: 0.04 }));
      bell(ctx, out, t + 0.5, note(96), 0.05, 1.0);
    },
    lose(ctx, out, nb, t) {
      [69, 65, 62, 57].forEach((n, i) => { tone(ctx, out, { t: t + i * 0.17, f: note(n), type: 'triangle', dur: 0.55, gain: 0.10, filter: 'lowpass', fc: 1800 }); });
      tone(ctx, out, { t: t + 0.68, f: note(45), type: 'sine', dur: 1.1, gain: 0.12, a: 0.05 });
    },
    promote(ctx, out, nb, t) {
      [67, 72, 76, 79, 84].forEach((n, i) => tone(ctx, out, { t: t + i * 0.08, f: note(n), type: 'square', dur: 0.22, gain: 0.035, filter: 'lowpass', fc: 3500 }));
      [79, 84, 88].forEach(n => tone(ctx, out, { t: t + 0.42, f: note(n), type: 'triangle', dur: 0.8, gain: 0.06, a: 0.02 }));
      bell(ctx, out, t + 0.42, note(91), 0.05, 0.8);
    },
    newgame(ctx, out, nb, t) {
      noise(ctx, out, nb, { t, dur: 0.7, fc: 400, fc2: 3000, q: 1, a: 0.3, gain: 0.07 });
      [60, 67, 74].forEach((n, i) => tone(ctx, out, { t: t + 0.15 + i * 0.09, f: note(n), type: 'sine', dur: 0.8, gain: 0.08, a: 0.05 }));
      bell(ctx, out, t + 0.5, note(86), 0.035, 0.7);
    },
  };
  A.names = Object.keys(SFX);

  A.play = function (name, opts) {
    opts = opts || {};
    const vol = opts.vol == null ? 1 : opts.vol;
    logCall(name, vol);
    try {
      if (!S.sound || !A.ok || !A.ctx || document.hidden || !SFX[name]) return false;
      if (A.ctx.state !== 'running') return false;
      const g = A.ctx.createGain(); g.gain.value = vol; g.connect(A.g.sfx);
      SFX[name](A.ctx, g, A.noiseBuf, A.ctx.currentTime + 0.01 + (opts.delay || 0));
      return true;
    } catch (e) { return false; }
  };

  // ---------- ambient music ----------
  // Slow evolving pads over a gentle progression, a sparse slow arpeggio, a soft sub,
  // occasional bell sparkles, and an optional subtle pulse layer (tension).
  function Music(ctx, out, nb) {
    this.ctx = ctx; this.out = out; this.nb = nb;
    this.bus = ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(out);
    this.pulseBus = ctx.createGain(); this.pulseBus.gain.value = 0; this.pulseBus.connect(this.bus);
    // reverb-ish: two delays
    const dl = ctx.createDelay(2); dl.delayTime.value = 0.37; const dg = ctx.createGain(); dg.gain.value = 0.28;
    const d2 = ctx.createDelay(2); d2.delayTime.value = 0.53; const d2g = ctx.createGain(); d2g.gain.value = 0.2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800;
    this.bus.connect(dl); dl.connect(lp); lp.connect(dg); dg.connect(out);
    this.bus.connect(d2); d2.connect(d2g); d2g.connect(out);
    this.step = 0; this.next = 0; this.timer = null; this.tension = false;
    // progression in A minor / lydian colours: Am9, Fmaj7#11, Cmaj9, Em7, Dm9, Bbmaj7 ... long chords (8 s each)
    this.prog = [
      [45, 57, 60, 64, 71], [41, 57, 60, 64, 69], [48, 55, 59, 62, 67], [40, 55, 59, 62, 66],
      [38, 53, 57, 60, 65], [46, 53, 57, 60, 65], [43, 55, 59, 62, 65], [40, 52, 55, 59, 62],
    ];
    this.chordLen = 8.0;
  }
  Music.prototype.pad = function (t, notes, len) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1400, t + len * 0.5); f.frequency.linearRampToValueAtTime(600, t + len + 2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 2.5);
    g.gain.setValueAtTime(0.07, t + len - 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 2.5);
    f.connect(g); g.connect(this.bus);
    notes.slice(1).forEach((n, i) => {
      [-7, 6].forEach(dt => {
        const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sawtooth'; o.frequency.value = note(n); o.detune.value = dt;
        const og = ctx.createGain(); og.gain.value = 0.25;
        o.connect(og); og.connect(f); o.start(t); o.stop(t + len + 2.7);
      });
    });
    // sub
    const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = note(notes[0] - 12);
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.10, t + 2); sg.gain.setValueAtTime(0.10, t + len); sg.gain.exponentialRampToValueAtTime(0.0001, t + len + 2);
    s.connect(sg); sg.connect(this.bus); s.start(t); s.stop(t + len + 2.2);
  };
  Music.prototype.arp = function (t, chord, k) {
    const ctx = this.ctx;
    const pool = chord.slice(1).map(n => n + 12);
    const n = pool[(k * 3 + Math.floor(k / 2)) % pool.length] + (k % 5 === 4 ? 12 : 0);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = note(n);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = note(n); o2.detune.value = 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); o2.connect(g); g.connect(this.bus); o.start(t); o2.start(t); o.stop(t + 2.4); o2.stop(t + 2.4);
  };
  Music.prototype.sparkle = function (t, chord) {
    const n = chord[1 + Math.floor(Math.random() * (chord.length - 1))] + 24;
    bell(this.ctx, this.bus, t, note(n), 0.035, 2.2);
  };
  Music.prototype.pulse = function (t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(this.pulseBus); o.start(t); o.stop(t + 0.4);
  };
  Music.prototype.scheduleChord = function (t) {
    const chord = this.prog[this.step % this.prog.length];
    // vary voicing slightly every cycle so loops don't sound identical
    const cyc = Math.floor(this.step / this.prog.length);
    const ch = chord.map((n, i) => i > 1 && (cyc + i) % 3 === 0 ? n + 12 : n);
    this.pad(t, ch, this.chordLen);
    for (let k = 0; k < 4; k++) if ((this.step + k) % 3 !== 1) this.arp(t + 0.5 + k * 2.0, ch, this.step * 4 + k);
    if ((this.step * 7) % 3 !== 0) this.sparkle(t + 2.0 + ((this.step * 1.7) % 4), ch);
    for (let k = 0; k < 8; k++) this.pulse(t + k * 1.0);
    this.step++;
  };
  Music.prototype.start = function () {
    if (this.timer) return;
    this.next = this.ctx.currentTime + 0.1;
    const tick = () => {
      try { while (this.next < this.ctx.currentTime + 1.5) { this.scheduleChord(this.next); this.next += this.chordLen; } } catch (e) {}
    };
    tick(); this.timer = setInterval(tick, 500);
  };
  Music.prototype.setTension = function (on) {
    this.tension = !!on;
    try { this.pulseBus.gain.setTargetAtTime(on ? 1.3 : 0, this.ctx.currentTime, 1.5); } catch (e) {}
  };
  Music.prototype.renderOffline = function (seconds) {
    for (let t = 0; t < seconds; t += this.chordLen) this.scheduleChord(t);
  };

  function startMusic() {
    try { A.music = new Music(A.ctx, A.g.music, A.noiseBuf); A.music.start(); } catch (e) { A.music = null; }
  }
  A.setTension = function (on) { if (A.music) A.music.setTension(on); A.tension = !!on; };

  // ---------- settings ----------
  A.set = function (patch) { Object.assign(S, patch); save(); applyLevels(); updateUI(); };
  A.get = () => Object.assign({}, S);

  // offline rendering for previews
  A.renderSfx = async function (name, seconds) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, Math.ceil(44100 * seconds), 44100);
    const g = setupGraph(ctx); g.sfx.gain.value = S.sfxVol * 2.6;
    const nb = makeNoise(ctx, 2.0);
    SFX[name](ctx, g.sfx, nb, 0.02);
    return ctx.startRendering();
  };
  A.renderMusic = async function (seconds, tensionAt) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, Math.ceil(44100 * seconds), 44100);
    const g = setupGraph(ctx); g.music.gain.value = S.musicVol * 1.1; // preview a bit louder so it is easy to hear
    const m = new Music(ctx, g.music, makeNoise(ctx, 2.0));
    if (tensionAt != null) { m.pulseBus.gain.setValueAtTime(0, 0); m.pulseBus.gain.setValueAtTime(0, tensionAt); m.pulseBus.gain.linearRampToValueAtTime(1.3, tensionAt + 2); }
    m.renderOffline(seconds + 1);
    return ctx.startRendering();
  };

  // ---------- UI ----------
  function updateUI() {
    const q = id => document.getElementById(id);
    if (q('sndBtn')) { q('sndBtn').textContent = S.sound ? 'Sound: On' : 'Sound: Off'; q('sndBtn').setAttribute('aria-pressed', String(S.sound)); }
    if (q('musBtn')) { q('musBtn').textContent = S.music ? 'Music: On' : 'Music: Off'; q('musBtn').setAttribute('aria-pressed', String(S.music)); }
    if (q('sfxVol')) q('sfxVol').value = Math.round(S.sfxVol * 100);
    if (q('musVol')) q('musVol').value = Math.round(S.musicVol * 100);
    if (q('spkBtn')) { const off = !S.sound && !S.music; q('spkBtn').textContent = off ? '🔇' : '🔊'; q('spkBtn').title = off ? 'Sound & music off (click to turn on)' : 'Sound & music on (click to mute all)'; q('spkBtn').setAttribute('aria-pressed', String(!off)); }
  }
  A.updateUI = updateUI;
  function bindUI() {
    const q = id => document.getElementById(id);
    if (q('sndBtn')) q('sndBtn').onclick = () => { A.set({ sound: !S.sound }); if (S.sound) A.play('select'); };
    if (q('musBtn')) q('musBtn').onclick = () => A.set({ music: !S.music });
    if (q('sfxVol')) q('sfxVol').oninput = e => A.set({ sfxVol: (+e.target.value) / 100 });
    if (q('sfxVol')) q('sfxVol').onchange = () => A.play('select');
    if (q('musVol')) q('musVol').oninput = e => A.set({ musicVol: (+e.target.value) / 100 });
    if (q('spkBtn')) q('spkBtn').onclick = () => { const off = !S.sound && !S.music; A.set({ sound: off, music: off }); };
    updateUI();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindUI); else bindUI();
})();
