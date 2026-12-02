type AudioContextCtor = new () => AudioContext;

const getContextCtor = (): AudioContextCtor | null => {
  const global = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
    wx?: { createWebAudioContext?: () => AudioContext };
  };
  if (global.AudioContext) return global.AudioContext;
  if (global.webkitAudioContext) return global.webkitAudioContext;
  if (global.wx?.createWebAudioContext) {
    return function WxAudioContext(this: AudioContext) {
      return global.wx!.createWebAudioContext!();
    } as unknown as AudioContextCtor;
  }
  return null;
};

/**
 * An entirely procedural score: warm pads, wind, water and small bells.
 * No external audio assets; starts only after a user gesture.
 */
export class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private started = false;
  private enabled = true;
  private nextChord = 0;
  private chordIndex = 0;
  private nextBell = 0;
  private night = 0;
  private lfo: OscillatorNode | null = null;

  get isStarted(): boolean {
    return this.started;
  }

  async start(): Promise<void> {
    if (this.started) {
      if (this.context?.state === 'suspended') await this.context.resume();
      return;
    }
    const Ctor = getContextCtor();
    if (!Ctor) return;
    try {
      this.context = new Ctor();
      const ctx = this.context;
      this.master = ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(ctx.destination);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.makeImpulse(3.6, 2.4);
      const wet = ctx.createGain();
      wet.gain.value = 0.46;
      this.reverb.connect(wet).connect(this.master);
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0.26;
      this.musicGain.connect(this.master);
      this.musicGain.connect(this.reverb);
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.36;
      this.sfxGain.connect(this.master);
      this.sfxGain.connect(this.reverb);
      this.startWind();
      this.nextChord = ctx.currentTime + 0.1;
      this.nextBell = ctx.currentTime + 8;
      this.started = true;
      if (ctx.state === 'suspended') await ctx.resume();
      this.setEnabled(this.enabled);
    } catch {
      this.started = false;
    }
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.context!;
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - t * 0.2);
      }
    }
    return buffer;
  }

  private startWind(): void {
    const ctx = this.context!;
    const length = Math.floor(ctx.sampleRate * 3);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      data[i] = last * 2.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.42;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.12;
    source.connect(this.windFilter).connect(this.windGain).connect(this.master!);
    source.start();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!this.master || !this.context) return;
    const target = enabled ? 0.32 : 0;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.linearRampToValueAtTime(target, this.context.currentTime + 0.6);
  }

  setNight(night: number): void {
    this.night += (night - this.night) * 0.05;
  }

  update(dt: number, night: number): void {
    if (!this.started || !this.context || !this.enabled) return;
    this.night += (night - this.night) * Math.min(1, dt * 0.4);
    const ctx = this.context;
    if (this.windGain && this.windFilter) {
      this.windGain.gain.value = 0.09 + this.night * 0.06;
      this.windFilter.frequency.value = 360 + Math.sin(ctx.currentTime * 0.08) * 100 + this.night * 190;
    }
    if (ctx.currentTime >= this.nextChord) {
      this.playChord(ctx.currentTime);
      this.nextChord = ctx.currentTime + 8.4;
    }
    if (ctx.currentTime >= this.nextBell) {
      const scale = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];
      const freq = scale[Math.floor(Math.random() * scale.length)];
      this.chime(freq, 0.055 + this.night * 0.03, 3.8);
      this.nextBell = ctx.currentTime + 4.5 + Math.random() * 5;
    }
  }

  private playChord(now: number): void {
    const ctx = this.context!;
    if (!this.musicGain) return;
    const roots = [146.83, 174.61, 130.81, 196.0];
    const chords: number[][] = [
      [146.83, 220.0, 293.66, 369.99],
      [130.81, 196.0, 261.63, 329.63],
      [174.61, 261.63, 329.63, 440.0],
      [146.83, 220.0, 293.66, 440.0],
    ];
    const chord = chords[this.chordIndex % chords.length];
    this.chordIndex++;
    const root = roots[this.chordIndex % roots.length];
    chord.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      osc.type = index === 3 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (index - 1.5) * 3.4;
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520 + this.night * 260;
      filter.Q.value = 0.4;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.028 / (1 + index * 0.4), now + 3.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 8.8);
      osc.connect(filter).connect(gain).connect(this.musicGain!);
      osc.start(now);
      osc.stop(now + 9);
    });
    // low, barely-there root pulse
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = root / 2;
    const dg = ctx.createGain();
    dg.gain.setValueAtTime(0.0001, now);
    dg.gain.exponentialRampToValueAtTime(0.022, now + 2.4);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 8.8);
    drone.connect(dg).connect(this.musicGain);
    drone.start(now);
    drone.stop(now + 9);
  }

  chime(freq = 880, volume = 0.08, decay = 2.6): void {
    if (!this.context || !this.sfxGain || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + decay + 0.1);
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.value = freq * 2.01;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(volume * 0.22, now + 0.04);
    og.gain.exponentialRampToValueAtTime(0.0001, now + decay * 0.6);
    overtone.connect(og).connect(this.sfxGain);
    overtone.start(now);
    overtone.stop(now + decay);
  }

  water(): void {
    if (!this.context || !this.sfxGain) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(1330, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.3);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  step(): void {
    if (!this.context || !this.sfxGain || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / data.length * 5);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    const gain = ctx.createGain();
    gain.gain.value = 0.018;
    source.connect(filter).connect(gain).connect(this.sfxGain);
    source.start(now);
  }

  success(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      window.setTimeout(() => this.chime(f, 0.05, 3.4), i * 150);
    });
  }

  ui(): void {
    this.chime(740, 0.022, 0.45);
  }

  ending(): void {
    const notes = [293.66, 369.99, 440, 587.33, 739.99, 880];
    notes.forEach((f, i) => {
      window.setTimeout(() => this.chime(f, 0.055, 4.6), i * 480);
    });
  }

  suspend(): void {
    if (this.context?.state === 'running') void this.context.suspend();
  }

  resume(): void {
    if (this.context?.state === 'suspended' && this.enabled) void this.context.resume();
  }
}
