export class AudioSystem {
  private readonly rng: () => number;
  private context: AudioContext | null = null;
  private unlocked = false;
  private noiseBuffer: AudioBuffer | null = null;
  private scrubSource: AudioBufferSourceNode | null = null;
  private scrubGain: GainNode | null = null;
  private muted = false;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    const unlock = () => {
      void this.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  async unlock(): Promise<void> {
    if (this.unlocked) return;
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    this.context = new AudioContextClass();
    await this.context.resume();
    this.unlocked = true;
    this.noiseBuffer = this.makeNoiseBuffer();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopScrub();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setScrub(intensity: number): void {
    if (!this.context || this.context.state !== 'running' || this.muted) {
      this.stopScrub();
      return;
    }
    if (intensity <= 0.01) {
      this.stopScrub();
      return;
    }
    if (!this.scrubSource || !this.scrubGain) {
      const source = this.context.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = this.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.8;
      const gain = this.context.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.context.destination);
      source.start();
      this.scrubSource = source;
      this.scrubGain = gain;
    }
    const target = Math.min(0.16, intensity * 0.16);
    this.scrubGain.gain.setTargetAtTime(target, this.context.currentTime, 0.04);
  }

  stopScrub(): void {
    if (!this.scrubSource || !this.context) return;
    const source = this.scrubSource;
    const gain = this.scrubGain;
    if (gain) {
      gain.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
    }
    window.setTimeout(() => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }, 200);
    this.scrubSource = null;
    this.scrubGain = null;
  }

  oink(pitch = 1): void {
    if (!this.ready()) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(140 * pitch, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(260 * pitch, now + 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  splash(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(3000, now + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now);
    source.stop(now + 0.4);
  }

  soapPop(): void {
    if (!this.ready()) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + this.rng() * 200, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.08);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  win(): void {
    if (!this.ready()) return;
    const ctx = this.context!;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  fail(): void {
    if (!this.ready()) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.55);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  uiClick(): void {
    if (!this.ready()) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(660, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  dispose(): void {
    this.stopScrub();
    void this.context?.close();
    this.context = null;
  }

  private ready(): boolean {
    return !!this.context && this.context.state === 'running' && !this.muted;
  }

  private makeNoiseBuffer(): AudioBuffer {
    const ctx = this.context!;
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = this.rng() * 2 - 1;
    }
    return buffer;
  }
}
