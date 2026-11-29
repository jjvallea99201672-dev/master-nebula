/**
 * Stereo-linked lookahead true-peak limiter.
 * Runs on the audio thread. Delay equals the lookahead so gain can
 * react to upcoming peaks (~6 ms).
 */
class TruePeakLimiterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: "threshold",
        defaultValue: -1,
        minValue: -12,
        maxValue: 0,
        automationRate: "k-rate",
      },
      {
        name: "enabled",
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: "k-rate",
      },
    ];
  }

  constructor() {
    super();
    this.ready = false;
    this.wasEnabled = false;
    this.write = 0;
    this.env = 1;
    this.grPeak = 1;
    this.reportFrames = 0;
    this.hL = [0, 0, 0, 0];
    this.hR = [0, 0, 0, 0];
  }

  setup() {
    const sr = sampleRate;
    this.delayLen = Math.max(64, Math.round(0.006 * sr));
    this.delayL = new Float32Array(this.delayLen);
    this.delayR = new Float32Array(this.delayLen);
    this.needed = new Float32Array(this.delayLen);
    this.needed.fill(1);
    this.attack = Math.exp(-1 / (0.0003 * sr));
    this.release = Math.exp(-1 / (0.07 * sr));
    this.ready = true;
  }

  reset() {
    this.delayL.fill(0);
    this.delayR.fill(0);
    this.needed.fill(1);
    this.env = 1;
    this.write = 0;
    this.hL = [0, 0, 0, 0];
    this.hR = [0, 0, 0, 0];
    this.grPeak = 1;
  }

  process(inputs, outputs, parameters) {
    if (!this.ready) this.setup();

    const input = inputs[0];
    const output = outputs[0];
    if (!output || !output[0]) return true;

    const ol = output[0];
    const or = output[1] || output[0];
    const frames = ol.length;
    const enabledArr = parameters.enabled;
    const threshArr = parameters.threshold;
    const enabledConst = enabledArr.length === 1;
    const threshConst = threshArr.length === 1;

    const hasInput = Boolean(input && input[0] && input[0].length);
    const il = hasInput ? input[0] : null;
    const ir = hasInput && input[1] && input[1].length ? input[1] : il;
    const len = this.delayLen;

    for (let i = 0; i < frames; i++) {
      const enabled = (enabledConst ? enabledArr[0] : enabledArr[i]) >= 0.5;
      const xL = il ? il[i] : 0;
      const xR = ir ? ir[i] : 0;

      if (!enabled) {
        ol[i] = xL;
        or[i] = xR;
        if (this.wasEnabled) {
          this.reset();
          this.wasEnabled = false;
        }
        continue;
      }

      if (!this.wasEnabled) {
        this.reset();
        this.wasEnabled = true;
      }

      const threshDb = threshConst ? threshArr[0] : threshArr[i];
      const w = this.write;
      const yL = this.delayL[w];
      const yR = this.delayR[w];
      this.delayL[w] = xL;
      this.delayR[w] = xR;

      const hL = this.hL;
      const hR = this.hR;
      hL[0] = hL[1];
      hL[1] = hL[2];
      hL[2] = hL[3];
      hL[3] = xL;
      hR[0] = hR[1];
      hR[1] = hR[2];
      hR[2] = hR[3];
      hR[3] = xR;

      let tp = Math.max(Math.abs(xL), Math.abs(xR));
      tp = Math.max(tp, cubicAbsMax(hL), cubicAbsMax(hR));

      const work = Math.pow(10, (threshDb - 0.4) / 20);
      this.needed[w] = tp > work ? work / tp : 1;

      let minG = 1;
      const needed = this.needed;
      for (let k = 0; k < len; k++) {
        if (needed[k] < minG) minG = needed[k];
      }

      let env = this.env;
      if (minG < env) env = minG + (env - minG) * this.attack;
      else env = minG + (env - minG) * this.release;
      this.env = env;
      if (env < this.grPeak) this.grPeak = env;

      const clip = Math.pow(10, threshDb / 20) * 0.99;
      ol[i] = clamp(yL * env, clip);
      or[i] = clamp(yR * env, clip);
      this.write = (w + 1) % len;
    }

    this.reportFrames += frames;
    if (this.reportFrames >= 1024) {
      const grDb = this.grPeak < 0.999 ? 20 * Math.log10(Math.max(1e-6, this.grPeak)) : 0;
      this.port.postMessage({ type: "gr", grDb: grDb });
      this.grPeak = 1;
      this.reportFrames = 0;
    }

    return true;
  }
}

function cubicAbsMax(h) {
  const y0 = h[0];
  const y1 = h[1];
  const y2 = h[2];
  const y3 = h[3];
  const a0 = y3 - y2 - y0 + y1;
  const a1 = y0 - y1 - a0;
  const a2 = y2 - y0;
  let peak = 0;
  for (let t = 0.25; t < 1; t += 0.25) {
    const s = Math.abs(((a0 * t + a1) * t + a2) * t + y1);
    if (s > peak) peak = s;
  }
  return peak;
}

function clamp(x, clip) {
  if (x > clip) return clip;
  if (x < -clip) return -clip;
  return x;
}

registerProcessor("true-peak-limiter", TruePeakLimiterProcessor);
