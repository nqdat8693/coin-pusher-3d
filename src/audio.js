// Realistic multi-harmonic metallic coin audio synthesizer for Coin Pusher 365
class CoinAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastClink = 0;
  }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = m;
  }

  // Authentic metallic ring using inharmonic bell/coin partial ratios (1 : 2.32 : 3.85)
  _metalRing(baseFreq, dur, vol, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const partials = [
      { ratio: 1.0,  amp: 1.0,  decay: dur },
      { ratio: 2.32, amp: 0.55, decay: dur * 0.72 },
      { ratio: 3.85, amp: 0.28, decay: dur * 0.45 }
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol * p.amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + p.decay + 0.02);
    }
  }

  playInsert() {
    this._metalRing(1950, 0.14, 0.11, 0);
    this._metalRing(2680, 0.11, 0.08, 0.045);
  }

  playClink(intensity = 0.6) {
    const now = performance.now();
    if (now - this.lastClink < 42) return;
    this.lastClink = now;
    const base = 2400 + Math.random() * 850;
    const vol = Math.min(0.12, 0.035 + intensity * 0.085);
    this._metalRing(base, 0.09 + intensity * 0.06, vol);
  }

  playPinPing() {
    const f = 1750 + Math.random() * 650;
    this._metalRing(f, 0.13, 0.095);
  }

  playPayout() {
    // Crisp cascade of heavy coins hitting the stainless steel tray!
    this._metalRing(1680, 0.22, 0.13, 0);
    this._metalRing(2240, 0.24, 0.12, 0.055);
    this._metalRing(2980, 0.28, 0.10, 0.11);
  }

  playWin() {
    [1046, 1318, 1568, 2093, 2637].forEach((f, i) => {
      this._metalRing(f, 0.36, 0.13, i * 0.085);
    });
  }

  playLose() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.38);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }
}

export const sound = new CoinAudio();
