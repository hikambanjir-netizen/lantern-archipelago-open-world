// Generated WebAudio: a slow plucked-string + pad loop that follows the time of day,
// plus small synthesized effects. No audio files, no network. Starts on first input.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; this.step = 0; this.nextNote = 0; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.nextNote = this.ctx.currentTime + 0.1;
  }
  tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.1, freq = 900) {
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }
  // Pentatonic courier theme; brighter by day, sparse and low at night.
  updateMusic(night) {
    if (!this.ctx || this.muted) return;
    const scale = night ? [220, 261.6, 329.6, 392, 440] : [293.7, 349.2, 440, 523.3, 587.3, 698.5];
    const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 3, 4, 2, 1, 0, -1];
    while (this.nextNote < this.ctx.currentTime + 0.35) {
      const idx = pattern[this.step % pattern.length];
      const when = Math.max(0, this.nextNote - this.ctx.currentTime);
      if (idx >= 0) this.tone(scale[idx % scale.length], night ? 1.4 : 0.9, 'triangle', night ? 0.05 : 0.065, 0, when);
      if (this.step % 8 === 0) this.tone(scale[0] / 2, 3.2, 'sine', 0.055, 0, when);
      if (this.step % 16 === 8) this.tone(scale[2] / 2, 3.2, 'sine', 0.04, 0, when);
      this.step++; this.nextNote += night ? 0.62 : 0.46;
    }
  }
  swing() { this.noise(0.14, 0.12, 1800); }
  hit() { this.tone(150, 0.16, 'square', 0.08, -70); this.noise(0.1, 0.08, 500); }
  hurt() { this.tone(210, 0.25, 'sawtooth', 0.07, -110); }
  coin() { this.tone(988, 0.12, 'sine', 0.09); this.tone(1319, 0.22, 'sine', 0.08, 0, 0.07); }
  shard() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.07, 0, i * 0.06)); }
  quest() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.09, 0, i * 0.09)); }
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.1, 0, i * 0.14)); }
  splash() { this.noise(0.25, 0.06, 700); }
  talk() { this.tone(660 + Math.random() * 160, 0.07, 'square', 0.025); }
  eat() { this.noise(0.12, 0.07, 350); this.tone(392, 0.15, 'sine', 0.05, 80, 0.08); }
  level() { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.09, 0, i * 0.1)); }
}
