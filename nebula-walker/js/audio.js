/* Nebula Walker — original WebAudio synth music and sound effects. No samples, no external files. */
(function () {
  "use strict";

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // Each track: original composition. Chords are MIDI note lists.
  const TRACKS = {
    title: {
      bpm: 104, swing: 0.08, wave: "sawtooth",
      chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]],
      bass: [0, null, 0, 12, null, 7, 0, null, 10, null, 0, 12, 7, null, 3, null],
      kick: "x.....x...x.....x.....x...x..x..",
      snare: "....x.......x.......x.......x...",
      hat: "x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx",
      lead: [76, null, 79, null, 81, 79, null, 76, 74, null, 76, null, 72, null, null, null,
             74, null, 77, null, 79, 77, null, 74, 72, null, 71, 72, null, null, null, null],
      padGain: 0.05, leadGain: 0.035,
    },
    city: {
      bpm: 116, swing: 0.12, wave: "sawtooth",
      chords: [[52, 55, 59, 62], [57, 60, 64, 67], [50, 54, 57, 61], [55, 59, 62, 64]],
      bass: [0, null, 12, 0, null, 10, null, 7, 0, null, 12, null, 3, null, 5, 7],
      kick: "x.....x...x.x...x.....x...x.....",
      snare: "....x.......x.......x.......x..x",
      hat: "x.x.xxx.x.x.xxx.x.x.xxx.x.x.xxxx",
      lead: [null, null, 71, 74, null, 76, null, 74, 71, null, null, 67, null, 69, null, null,
             null, 72, null, 76, 79, null, 76, null, 74, null, 72, null, 71, null, null, null],
      padGain: 0.04, leadGain: 0.04,
    },
    cavern: {
      bpm: 96, swing: 0.0, wave: "triangle",
      chords: [[50, 53, 57, 60], [46, 50, 53, 57], [53, 57, 60, 64], [48, 52, 55, 58]],
      bass: [0, null, null, 0, 7, null, null, null, 0, null, 3, null, null, 7, null, 5],
      kick: "x.......x.......x.......x....x..",
      snare: "........x...............x.......",
      hat: "..x...x...x...x...x...x...x...x.",
      lead: [74, null, null, 77, null, null, 81, null, 79, null, null, null, 77, null, 74, null,
             72, null, null, 76, null, null, 79, null, 77, null, 76, null, 74, null, null, null],
      padGain: 0.07, leadGain: 0.045, echo: true,
    },
    station: {
      bpm: 124, swing: 0.0, wave: "square",
      chords: [[45, 52, 57, 60], [45, 52, 55, 59], [41, 48, 53, 57], [43, 50, 55, 59]],
      bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 7, 0, 10, 12],
      kick: "x...x...x...x...x...x...x...x...",
      snare: "....x.......x.......x.......x...",
      hat: "x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xxx",
      lead: [69, null, 72, 76, null, 72, 69, null, 67, null, 69, null, 64, null, null, null,
             65, null, 69, 72, null, 74, 72, null, 71, null, 67, null, 69, null, null, null],
      padGain: 0.035, leadGain: 0.028,
    },
    sanctuary: {
      bpm: 90, swing: 0.06, wave: "sine",
      chords: [[48, 55, 59, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 62]],
      bass: [0, null, null, 7, null, null, 12, null, 0, null, null, 5, null, 7, null, null],
      kick: "x.......x.......x.......x.......",
      snare: "........x...............x.......",
      hat: "....x.......x.......x.......x...",
      lead: [79, null, null, null, 76, null, 74, null, 72, null, null, 76, null, null, null, null,
             77, null, null, null, 81, null, 79, null, 76, null, 74, null, 72, null, null, null],
      padGain: 0.08, leadGain: 0.05, echo: true,
    },
    boss: {
      bpm: 138, swing: 0.0, wave: "sawtooth",
      chords: [[40, 43, 47], [40, 43, 46], [38, 41, 45], [39, 43, 46]],
      bass: [0, 0, 0, 12, 0, 0, 10, 0, 0, 0, 0, 12, 0, 7, 6, 5],
      kick: "x...x...x...x...x...x...x..xx..x",
      snare: "....x.......x.......x.......x...",
      hat: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
      lead: [64, 64, null, 67, 66, null, 64, null, 62, null, 64, null, 59, null, 60, null,
             64, 64, null, 67, 70, null, 67, null, 66, null, 64, 62, null, null, null, null],
      padGain: 0.035, leadGain: 0.035,
    },
  };

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.track = null;
      this.trackName = null;
      this.step = 0;
      this.nextTime = 0;
      this.timer = null;
      this.intensity = 1;
      this.beatListeners = [];
      try { this.muted = localStorage.getItem("nebulaWalker.muted") === "1"; } catch (e) {}
    }

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.8;
      this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);

      // echo for spacious levels
      this.delay = ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.31;
      this.fb = ctx.createGain(); this.fb.gain.value = 0.32;
      this.delaySend = ctx.createGain(); this.delaySend.gain.value = 0;
      this.delaySend.connect(this.delay);
      this.delay.connect(this.fb).connect(this.delay);
      const wet = ctx.createGain(); wet.gain.value = 0.5;
      this.delay.connect(wet).connect(this.musicBus);

      // noise buffer
      const len = ctx.sampleRate * 1.0;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    }

    setMuted(m) {
      this.muted = !!m;
      try { localStorage.setItem("nebulaWalker.muted", this.muted ? "1" : "0"); } catch (e) {}
      if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
    toggleMute() { this.setMuted(!this.muted); return this.muted; }

    // ---------- music ----------
    playMusic(name) {
      if (!this.ensure()) return;
      if (this.trackName === name) return;
      this.stopMusic();
      const tr = TRACKS[name];
      if (!tr) return;
      this.track = tr; this.trackName = name;
      this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.08;
      this.delaySend.gain.setTargetAtTime(tr.echo ? 0.35 : 0.12, this.ctx.currentTime, 0.1);
      this.timer = setInterval(() => this.schedule(), 25);
    }
    stopMusic() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null; this.track = null; this.trackName = null;
    }
    schedule() {
      if (!this.track) return;
      const tr = this.track;
      const spb = 60 / tr.bpm / 4; // 16th
      while (this.nextTime < this.ctx.currentTime + 0.15) {
        let t = this.nextTime;
        if (this.step % 2 === 1) t += spb * tr.swing;
        this.playStep(this.step, t, spb);
        if (this.step % 4 === 0) {
          const beatIndex = this.step / 4;
          const delayMs = Math.max(0, (t - this.ctx.currentTime) * 1000);
          setTimeout(() => { for (const fn of this.beatListeners) fn(beatIndex); }, delayMs);
        }
        this.nextTime += spb;
        this.step = (this.step + 1) % 32;
      }
    }
    playStep(s, t, spb) {
      const tr = this.track;
      const bar = Math.floor(s / 8) % 4; // chord changes every half bar (8 sixteenths)? use 8
      const chord = tr.chords[Math.floor(s / 8) % tr.chords.length];
      const root = chord[0] - 12;
      if (tr.kick[s] === "x") this.kick(t);
      if (tr.snare[s] === "x") this.snare(t);
      if (tr.hat[s] === "x") this.hat(t, s % 4 === 2 ? 0.5 : 0.3);
      const b = tr.bass[s % 16];
      if (b !== null && b !== undefined) this.bass(t, mtof(root + b), spb * 1.6, tr.wave === "square" ? "sawtooth" : "square");
      if (s % 8 === 0) this.pad(t, chord, spb * 8);
      const l = tr.lead[s];
      if (l !== null && l !== undefined) this.lead(t, mtof(l), spb * 1.8, tr);
      // funky chord stab on offbeats
      if ((s % 8 === 3 || s % 8 === 6) && tr.swing >= 0) this.stab(t, chord, spb * 0.9);
    }
    env(g, t, a, d, peak) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    }
    kick(t) {
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      this.env(g, t, 0.004, 0.28, 0.9);
      o.connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + 0.32);
    }
    noise(t, dur, type, freq, peak, dest) {
      const ctx = this.ctx, s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = ctx.createGain();
      this.env(g, t, 0.003, dur, peak);
      s.connect(f).connect(g).connect(dest || this.musicBus);
      s.start(t); s.stop(t + dur + 0.05);
    }
    snare(t) {
      this.noise(t, 0.16, "bandpass", 1800, 0.35);
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(190, t);
      this.env(g, t, 0.003, 0.09, 0.25);
      o.connect(g).connect(this.musicBus); o.start(t); o.stop(t + 0.12);
    }
    hat(t, v) { this.noise(t, 0.045, "highpass", 7500, 0.16 * v * 2); }
    bass(t, f, dur, wave) {
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = wave; o.frequency.value = f;
      fl.type = "lowpass"; fl.Q.value = 6;
      fl.frequency.setValueAtTime(1400, t);
      fl.frequency.exponentialRampToValueAtTime(220, t + dur);
      this.env(g, t, 0.006, dur, 0.28);
      o.connect(fl).connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + dur + 0.05);
    }
    pad(t, chord, dur) {
      const ctx = this.ctx;
      for (const n of chord) {
        for (const det of [-6, 6]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = det;
          const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 1100;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(this.track.padGain / 2, t + dur * 0.3);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.05);
          o.connect(fl).connect(g).connect(this.musicBus);
          g.connect(this.delaySend);
          o.start(t); o.stop(t + dur * 1.1);
        }
      }
    }
    stab(t, chord, dur) {
      const ctx = this.ctx;
      for (const n of chord.slice(1)) {
        const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
        o.type = "square"; o.frequency.value = mtof(n + 12);
        fl.type = "bandpass"; fl.frequency.value = 1600; fl.Q.value = 1.2;
        this.env(g, t, 0.005, dur, 0.022);
        o.connect(fl).connect(g).connect(this.musicBus);
        o.start(t); o.stop(t + dur + 0.05);
      }
    }
    lead(t, f, dur, tr) {
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = tr.wave === "square" ? "square" : "triangle";
      o.frequency.value = f;
      const vib = ctx.createOscillator(), vg = ctx.createGain();
      vib.frequency.value = 5.5; vg.gain.value = 4;
      vib.connect(vg).connect(o.detune);
      this.env(g, t, 0.01, dur, tr.leadGain);
      o.connect(g).connect(this.musicBus);
      g.connect(this.delaySend);
      o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    }

    // ---------- sfx ----------
    tone(opts) {
      if (!this.ensure()) return;
      const ctx = this.ctx, t = ctx.currentTime + (opts.delay || 0);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = opts.type || "sine";
      o.frequency.setValueAtTime(opts.f0, t);
      if (opts.f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t + opts.dur);
      this.env(g, t, opts.a || 0.005, opts.dur, opts.gain || 0.2);
      o.connect(g).connect(this.sfxBus);
      o.start(t); o.stop(t + opts.dur + 0.05);
    }
    sfx(name) {
      if (!this.ensure()) return;
      const t = this.ctx.currentTime;
      switch (name) {
        case "jump": this.tone({ type: "square", f0: 320, f1: 680, dur: 0.14, gain: 0.08 }); break;
        case "dash": this.tone({ type: "sawtooth", f0: 900, f1: 200, dur: 0.18, gain: 0.07 }); this.noise(t, 0.15, "bandpass", 2400, 0.12, this.sfxBus); break;
        case "kick": this.tone({ type: "triangle", f0: 180, f1: 60, dur: 0.12, gain: 0.25 }); break;
        case "spin": this.tone({ type: "sawtooth", f0: 500, f1: 1500, dur: 0.25, gain: 0.06 }); break;
        case "star": this.tone({ type: "sine", f0: 1400, f1: 2200, dur: 0.1, gain: 0.05 }); break;
        case "hit": this.tone({ type: "square", f0: 220, f1: 80, dur: 0.1, gain: 0.12 }); this.noise(t, 0.08, "bandpass", 1200, 0.2, this.sfxBus); break;
        case "hurt": this.tone({ type: "sawtooth", f0: 300, f1: 90, dur: 0.3, gain: 0.16 }); break;
        case "pop": [0, 0.06, 0.12].forEach((d, i) => this.tone({ type: "sine", f0: 700 + i * 350, f1: 1200 + i * 400, dur: 0.18, gain: 0.12, delay: d })); break;
        case "rescue": [72, 76, 79, 84, 88].forEach((n, i) => this.tone({ type: "triangle", f0: mtof(n), dur: 0.35, gain: 0.12, delay: i * 0.07 })); break;
        case "open": this.tone({ type: "square", f0: 140, f1: 90, dur: 0.12, gain: 0.1 }); break;
        case "ready": [84, 91].forEach((n, i) => this.tone({ type: "sine", f0: mtof(n), dur: 0.25, gain: 0.1, delay: i * 0.1 })); break;
        case "dance": {
          // rising shimmer + chord hit
          for (let i = 0; i < 10; i++) this.tone({ type: "triangle", f0: mtof(60 + i * 3), dur: 0.3, gain: 0.07, delay: i * 0.04 });
          [60, 64, 67, 71, 74].forEach((n) => this.tone({ type: "sawtooth", f0: mtof(n), dur: 1.2, gain: 0.05, delay: 0.4 }));
          break;
        }
        case "burst": this.noise(t, 0.5, "lowpass", 3000, 0.5, this.sfxBus); [79, 83, 86, 91].forEach((n, i) => this.tone({ type: "sine", f0: mtof(n), dur: 0.6, gain: 0.1, delay: i * 0.03 })); break;
        case "dog": [0, 0.12].forEach((d) => this.tone({ type: "square", f0: 520, f1: 380, dur: 0.09, gain: 0.08, delay: d })); break;
        case "mech": this.tone({ type: "sawtooth", f0: 80, f1: 420, dur: 0.9, gain: 0.14 }); [48, 55, 60, 64].forEach((n, i) => this.tone({ type: "square", f0: mtof(n), dur: 0.8, gain: 0.05, delay: 0.5 + i * 0.05 })); break;
        case "beam": this.tone({ type: "sawtooth", f0: 1200, f1: 300, dur: 0.22, gain: 0.06 }); break;
        case "bosshit": this.tone({ type: "square", f0: 120, f1: 50, dur: 0.2, gain: 0.2 }); break;
        case "select": this.tone({ type: "sine", f0: 880, f1: 1320, dur: 0.1, gain: 0.1 }); break;
        case "move": this.tone({ type: "sine", f0: 660, dur: 0.06, gain: 0.06 }); break;
        case "clear": [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => this.tone({ type: "triangle", f0: mtof(n), dur: 0.5, gain: 0.12, delay: i * 0.1 })); break;
        case "gameover": [64, 62, 59, 55].forEach((n, i) => this.tone({ type: "triangle", f0: mtof(n), dur: 0.6, gain: 0.14, delay: i * 0.25 })); break;
        case "enemyfire": this.tone({ type: "square", f0: 700, f1: 300, dur: 0.12, gain: 0.05 }); break;
      }
    }
  }

  window.NWAudio = new AudioEngine();
  window.NWTracks = TRACKS;
})();
