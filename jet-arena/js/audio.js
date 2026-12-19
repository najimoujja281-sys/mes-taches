'use strict';
// Jet Arena : sons fabriqués à la volée (aucun fichier audio).

const Sfx = {
  ctx: null, out: null, noise: null, on: true, live: 0, jetGain: null,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.out.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // souffle du jetpack en continu, volume réglé selon l'usage
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.7;
      this.jetGain = this.ctx.createGain();
      this.jetGain.gain.value = 0;
      src.connect(f).connect(this.jetGain).connect(this.out);
      src.start();
    } catch (e) { this.ctx = null; }
  },

  burst(dur, type, freq, q, gain, to) {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5, dur + 0.05);
    this.track(s);
  },

  tone(type, f0, f1, dur, gain, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.02);
    this.track(o);
  },

  track(n) {
    this.live++;
    n.onended = () => this.live--;
  },

  play(kind, vol = 1) {
    if (!this.on || !this.ctx || vol <= 0.02 || this.live > 28) return;
    const v = Math.min(1, vol);
    switch (kind) {
      case 'pistol': this.burst(0.09, 'bandpass', 1900, 0.9, 0.9 * v); this.tone('square', 260, 90, 0.05, 0.12 * v); break;
      case 'smg': this.burst(0.06, 'bandpass', 2600, 1, 0.7 * v); break;
      case 'rifle': this.burst(0.1, 'bandpass', 1400, 0.8, 0.9 * v); this.tone('sine', 140, 60, 0.08, 0.3 * v); break;
      case 'shotgun': this.burst(0.28, 'lowpass', 1500, 0.5, 1.2 * v, 300); this.tone('sine', 110, 45, 0.18, 0.5 * v); break;
      case 'sniper': this.burst(0.4, 'bandpass', 950, 0.6, 1.2 * v, 250); this.tone('sine', 120, 40, 0.25, 0.6 * v); break;
      case 'rocket': this.burst(0.45, 'lowpass', 500, 1, 0.9 * v, 1800); break;
      case 'boom': this.burst(1.0, 'lowpass', 900, 0.7, 1.5 * v, 80); this.tone('sine', 70, 30, 0.6, 0.9 * v); break;
      case 'hit': this.tone('sine', 1200, 900, 0.06, 0.25 * v); break;
      case 'kill': this.tone('triangle', 660, 660, 0.09, 0.3 * v); this.tone('triangle', 990, 990, 0.14, 0.3 * v, 0.08); break;
      case 'hurt': this.tone('square', 200, 120, 0.09, 0.15 * v); break;
      case 'die': this.tone('sawtooth', 320, 70, 0.4, 0.25 * v); break;
      case 'pick': this.tone('sine', 700, 700, 0.07, 0.3 * v); this.tone('sine', 1050, 1050, 0.1, 0.3 * v, 0.07); break;
      case 'nade': this.tone('triangle', 1600, 1400, 0.04, 0.2 * v); break;
      case 'empty': this.tone('square', 900, 900, 0.03, 0.1 * v); break;
      case 'reload': this.tone('square', 500, 500, 0.03, 0.1 * v); this.tone('square', 750, 750, 0.03, 0.1 * v, 0.12); break;
      case 'melee': this.burst(0.08, 'lowpass', 600, 1, 0.8 * v); break;
      case 'spawn': this.tone('sine', 400, 800, 0.2, 0.2 * v); break;
      case 'click': this.tone('sine', 800, 800, 0.03, 0.15 * v); break;
    }
  },

  jet(level) {
    if (!this.jetGain) return;
    const target = this.on ? level * 0.35 : 0;
    this.jetGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  },
};
