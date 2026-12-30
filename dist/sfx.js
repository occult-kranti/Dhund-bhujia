// Short, synthesized foley. Call unlock() on the first pointer or key press.
export class SnackAudio {
  constructor() {
    this.enabled = true;
    this.active = new Set();
    this.last = new Map();
    this.swipes = 0;
    this.nextSwipe = 0;
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return;
        const c = new Audio({latencyHint: 'interactive'});
        const bus = c.createGain();
        bus.gain.value = 0.6;
        bus.connect(c.destination);
        const noise = c.createBuffer(1, Math.ceil(c.sampleRate * 0.6), c.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        Object.assign(this, {ctx: c, bus, noise});
        this.last.clear();
        this.nextSwipe = 0;
      }
      if (this.ctx.state !== 'running') this.ctx.resume()?.catch(() => {});
    } catch { /* The game also works in silent or restricted browsers. */ }
  }

  setEnabled(value) {
    this.enabled = !!value;
    if (this.enabled) this.unlock();
    if (!this.ctx || this.ctx.state === 'closed') return;
    const t = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(this.enabled ? 0.6 : 0, t, 0.003);
    if (!this.enabled) {
      for (const source of this.active) source.stop(t + 0.015);
      this.last.clear();
      this.nextSwipe = 0;
    }
  }

  // Each short burst is mixed into one mono source, even in a fast drag.
  rustle(strength) {
    if (!this.enabled || !Number.isFinite(strength) || strength <= 0) return;
    if (this.ctx?.state !== 'running') this.unlock();
    const c = this.ctx;
    if (!c || c.state !== 'running' || c.currentTime < this.nextSwipe ||
        this.swipes >= 4 || this.active.size >= 64) return;
    const v = Math.min(1, strength);
    const rand = Math.random;
    this.nextSwipe = c.currentTime + 0.069 - 0.028 * v + 0.015 * rand();
    const rate = Math.min(48000, c.sampleRate);
    const n = Math.ceil(rate * 0.122);
    const buffer = c.createBuffer(1, n, rate);
    const out = buffer.getChannelData(0);
    const noise = this.noise.getChannelData(0);
    const offset = Math.floor(rand() * (noise.length - n));
    const level = Math.sqrt(v);

    // A soft scrape under the individual snaps, brighter with hand speed.
    let hi = 0, lo = 0;
    const cutoff = 1 - Math.exp(-6.283 * (2200 + 2200 * v) / rate);
    const bass = 1 - Math.exp(-6.283 * 740 / rate);
    for (let i = 0; i < n; i++) {
      hi += cutoff * (noise[offset + i] - hi);
      lo += bass * (hi - lo);
      const p = i / (n - 1);
      out[i] = (hi - lo) * level * 0.057 * Math.min(1, p * 6) * (1 - p) ** 2;
    }
    // Scatter tiny damped impacts. Occasionally one reaches the brass rim.
    const grains = 3 + Math.floor(v * 9 + rand() * 3);
    for (let g = 0; g < grains; g++) {
      const brass = g === 0 && rand() < 0.2 * v;
      const start = Math.floor(rand() * rate * (brass ? 0.025 : 0.081));
      const size = Math.ceil(rate * (brass ? 0.086 : 0.005 + 0.019 * rand()));
      const f = brass ? 794 + rand() * 20 : 1560 + rand() * (2530 + 1580 * v);
      const w = 2 * Math.PI * f / rate;
      const gain = level * (brass ? 0.012 : 0.029 + 0.049 * rand());
      const decay = Math.exp(-5.5 / size);
      let amp = gain;
      for (let i = 0; i < size; i++) {
        const tone = brass ? Math.sin(w * i) + 0.32 * Math.sin(2.61 * w * i)
          : 0.54 * Math.sin(w * i) + noise[offset + start + i];
        out[start + i] += tone * amp * Math.min(1, i * 16 / size, (size - i - 1) * 8 / size);
        amp *= decay;
      }
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(this.bus);
    this.active.add(src);
    this.swipes++;
    src.onended = () => {
      this.active.delete(src);
      this.swipes--;
      src.disconnect();
    };
    src.start();
  }

  play(name) {
    if (!this.enabled) return;
    if (this.ctx?.state !== 'running') this.unlock();
    const c = this.ctx;
    if (!c || c.state === 'closed') return;
    const now = c.currentTime;
    const cooldown = name === 'pour' ? 0.36 : name === 'zoom' ? 0.12 : 0.045;
    if (now - this.last.get(name) < cooldown || this.active.size > 72) return;
    this.last.set(name, now);
    const rand = (x, y) => x + Math.random() * (y - x);

    // One envelope per impact. Noise runs through a moving bandpass.
    const sound = (delay, hz, endHz, length, level, grain = false, attack = 0.002) => {
      const t = now + delay;
      const src = grain ? c.createBufferSource() : c.createOscillator();
      const body = grain ? c.createBiquadFilter() : src;
      if (grain) {
        src.buffer = this.noise;
        body.type = 'bandpass';
        body.Q.value = 0.9;
        src.connect(body);
      }
      body.frequency.setValueAtTime(hz, t);
      body.frequency.exponentialRampToValueAtTime(endHz, t + length);
      const env = c.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + length);
      body.connect(env);
      env.connect(this.bus);
      this.active.add(src);
      src.onended = () => {
        this.active.delete(src);
        src.disconnect();
        if (grain) body.disconnect();
        env.disconnect();
      };
      if (grain) src.start(t, rand(0, 0.24));
      else src.start(t);
      src.stop(t + length + 0.004);
    };
    const crackle = (count, span, volume) => {
      for (let i = 0; i < count; i++) {
        const p = i / count;
        const t = p * span + rand(0, span / count * 0.7);
        const f = rand(1900, 6700);
        sound(t, f, f * 0.52, rand(0.019, 0.069), volume * (1 - p * 0.65), true, 0.0007);
      }
    };
    // Slightly inharmonic resonances of the rim of a small brass bowl.
    const clink = (t, f, v) => {
      sound(t, f, f * 0.996, 0.37, v);
      sound(t, f * 2.61, f * 2.6, 0.16, v * 0.33);
      sound(t, 5100, 2200, 0.033, v * 0.8, true);
    };
    switch (name) {
      case 'tap':
        sound(0, rand(670, 770), 235, 0.065, 0.116);
        sound(0, 3300, 1500, 0.038, 0.105, true);
        break;
      case 'hit':
        crackle(10, 0.106, 0.265);
        sound(0, 470, 165, 0.082, 0.12);
        clink(0.044, rand(1060, 1130), 0.101);
        break;
      case 'miss':
        sound(0, 229, 86, 0.165, 0.275);
        sound(0, 1450, 395, 0.111, 0.188, true);
        break;
      case 'hint':
        sound(0, 650, 2850, 0.186, 0.095, true, 0.052);
        clink(0.096, 1507, 0.086);
        break;
      case 'win':
        crackle(19, 0.24, 0.164);
        sound(0, 260, 132, 0.263, 0.194);
        sound(0.015, 620, 3200, 0.317, 0.127, true, 0.119);
        clink(0.108, 892, 0.106);
        clink(0.149, 1322, 0.075);
        clink(0.227, 1847, 0.046);
        break;
      case 'lose':
        sound(0, 338, 104, 0.345, 0.178);
        sound(0.037, 1380, 275, 0.33, 0.145, true, 0.049);
        sound(0.214, 178, 79, 0.16, 0.148);
        break;
      case 'pour':
        sound(0, 1400, 3350, 0.34, 0.118, true, 0.074);
        crackle(29, 0.406, 0.172);
        clink(0.091, 761, 0.037);
        break;
      case 'zoom':
        sound(0, 420, 2430, 0.187, 0.159, true, 0.043);
        sound(0.012, 288, 591, 0.116, 0.059, false, 0.021);
        break;
    }
  }
}
