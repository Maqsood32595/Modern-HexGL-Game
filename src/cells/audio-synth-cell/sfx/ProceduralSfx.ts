import { clamp } from '../../../shared/math/mathUtils';
import type { MasterMixer } from '../engine/AudioEngineCore';

export class ProceduralSfx {
  private wind: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private turbineFilter: BiquadFilterNode | null = null;

  constructor(private readonly mixer: MasterMixer) {}

  updateEngine(active: boolean, speedRatio: number, boosting: boolean, drift = false, draft = false): void {
    const ctx = this.mixer.ctx;
    const now = ctx.currentTime;
    if (!active) {
      this.wind?.gain.gain.setTargetAtTime(0, now, 0.06);
      if (this.turbineGain) {
        this.turbineGain.gain.setTargetAtTime(0.0001, now, 0.04);
      }
      return;
    }

    if (!this.turbineOsc || !this.turbineGain || !this.turbineFilter) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 95;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.4;
      filter.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.mixer.sfxBus);
      osc.start(now);
      this.turbineOsc = osc;
      this.turbineFilter = filter;
      this.turbineGain = g;
    }

    // A single looping noise source models the air passing the cockpit.
    // Shift the resonant band with speed and raise it when the fins slide.
    if (!this.wind) {
      const source = ctx.createBufferSource();
      source.buffer = this.mixer.noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.mixer.sfxBus);
      source.start(now);
      this.wind = { source, filter, gain };
    }
    const air = clamp(speedRatio, 0, 1.6);
    this.wind.filter.Q.setTargetAtTime(drift ? 3.2 : 0.8, now, 0.06);
    this.wind.filter.frequency.setTargetAtTime(190 + air * 400 + (drift ? 1250 : 0), now, 0.08);
    this.wind.gain.gain.setTargetAtTime(air * (drift ? 0.26 : draft ? 0.025 : 0.09), now, 0.08);

    const freq = 85 + clamp(speedRatio, 0, 1.5) * 145 + (boosting ? 55 : 0);
    this.turbineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.turbineFilter.frequency.setTargetAtTime(240 + speedRatio * 540, now, 0.06);
    this.turbineGain.gain.setTargetAtTime(0.045 + clamp(speedRatio, 0, 1.3) * 0.04, now, 0.05);
  }

  playBoostWhoosh(): void {
    const ctx = this.mixer.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.mixer.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(2800, now + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.mixer.sfxBus);
    src.start(now);
    src.stop(now + 0.38);
  }

  playImpact(impulse: number): void {
    const ctx = this.mixer.ctx;
    const now = ctx.currentTime;
    const strength = clamp(impulse / 18, 0.25, 1.0);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28 * strength, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.mixer.sfxBus);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playCountdownChime(isGo: boolean): void {
    this.playTone(isGo ? 880 : 523.25, isGo ? 0.36 : 0.18, isGo ? 0.22 : 0.16, 'triangle');
  }

  playLapChime(): void {
    this.playTone(659.25, 0.14, 0.16, 'sine');
    this.playTone(987.77, 0.28, 0.16, 'sine', 0.09);
  }

  playFinishChime(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.28, 0.14, 'triangle', idx * 0.08);
    });
  }

  playExplosion(): void {
    const ctx = this.mixer.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.mixer.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.mixer.sfxBus);
    src.start(now);
    src.stop(now + 0.74);
  }

  playNearMissPing(): void {
    this.playTone(1174.66, 0.12, 0.13, 'sine');
  }

  playRepairChime(): void {
    this.playTone(587.33, 0.14, 0.15, 'triangle', 0);
    this.playTone(880.0, 0.22, 0.15, 'sine', 0.07);
  }

  private playTone(freq: number, dur: number, level: number, type: OscillatorType, delaySec = 0): void {
    const ctx = this.mixer.ctx;
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(level, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.mixer.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  dispose(): void {
    if (this.wind) {
      this.wind.source.stop();
      this.wind.source.disconnect();
      this.wind.filter.disconnect();
      this.wind.gain.disconnect();
      this.wind = null;
    }
    if (this.turbineOsc) {
      try {
        this.turbineOsc.stop();
        this.turbineOsc.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.turbineOsc = null;
    }
    this.turbineGain = null;
    this.turbineFilter = null;
  }
}
