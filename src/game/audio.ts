/** Petits sons de petanque synthetises, aucun fichier externe. */
export class PetanqueAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rollSource: AudioBufferSourceNode | null = null;
  private rollGain: GainNode | null = null;
  enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.5 : 0, this.ctx.currentTime, 0.03);
    }
    if (!enabled && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType = "sine", gain = 0.12, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(duration: number, gain = 0.08, filterFreq = 800) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  click() {
    this.tone(440, 0.07, "triangle", 0.08);
  }

  throwBoule() {
    this.noise(0.28, 0.11, 900);
    this.tone(180, 0.12, "sine", 0.05);
  }

  /** Roulement continu des boules : le gain suit l'intensite du mouvement. */
  private ensureRoll(): GainNode | null {
    const ctx = this.ensure();
    if (!ctx || !this.master) return null;
    if (this.rollGain) return this.rollGain;
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 480;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    this.rollSource = source;
    this.rollGain = gain;
    return gain;
  }

  setRoll(intensity: number) {
    if (!this.enabled) return;
    const gain = this.ensureRoll();
    if (!gain || !this.ctx) return;
    const level = Math.min(1, Math.max(0, intensity));
    gain.gain.setTargetAtTime(level * 0.055, this.ctx.currentTime, 0.05);
  }

  stopRoll() {
    if (this.rollGain && this.ctx) this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
  }

  clackWall() {
    this.noise(0.12, 0.07, 320);
    this.tone(120, 0.1, "sine", 0.045);
  }

  clackWood() {
    this.tone(320, 0.1, "triangle", 0.075);
    this.tone(180, 0.14, "sine", 0.05, 0.01);
    this.noise(0.07, 0.05, 700);
  }

  clack(strength = 0.5) {
    const s = Math.min(1, Math.max(0, strength));
    this.tone(600 + s * 340, 0.07 + s * 0.05, "square", 0.03 + s * 0.03);
    this.noise(0.05 + s * 0.04, 0.05 + s * 0.05, 1600 + s * 1200);
  }

  score() {
    this.tone(523, 0.14, "triangle", 0.1);
    this.tone(659, 0.14, "triangle", 0.09, 0.1);
    this.tone(784, 0.2, "triangle", 0.1, 0.2);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.11, i * 0.12));
  }

  lose() {
    [392, 330, 262].forEach((f, i) => this.tone(f, 0.26, "sine", 0.1, i * 0.14));
  }

  dispose() {
    try {
      this.rollSource?.stop();
    } catch {
      /* deja arrete */
    }
    this.rollSource = null;
    this.rollGain = null;
    try {
      void this.ctx?.close();
    } catch {
      /* deja ferme */
    }
    this.ctx = null;
    this.master = null;
  }
}
