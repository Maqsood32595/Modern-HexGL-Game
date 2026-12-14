export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function createWhiteNoiseBuffer(ctx: BaseAudioContext, durationSec = 1.5): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic linear-congruential noise avoids allocation jitter
  let s = 0x12345678;
  for (let i = 0; i < length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    data[i] = (s / 4294967295) * 2 - 1;
  }
  return buffer;
}

export function createSpaceImpulseBuffer(ctx: BaseAudioContext, seconds = 1.15, decay = 3.2): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 0x9e3779b9;
  for (let ch = 0; ch < 2; ch++) {
    const channel = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967295) * 2 - 1;
      channel[i] = white * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

export class MasterMixer {
  readonly musicBus: GainNode;
  readonly sfxBus: GainNode;
  readonly delaySend: DelayNode;
  readonly delayFeedback: GainNode;
  readonly reverbSend: ConvolverNode | null;
  readonly compressor: DynamicsCompressorNode;
  readonly masterGain: GainNode;
  readonly noiseBuffer: AudioBuffer;

  constructor(readonly ctx: BaseAudioContext) {
    this.noiseBuffer = createWhiteNoiseBuffer(ctx, 1.5);

    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.masterGain = ctx.createGain();

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    // Dotted-eighth stereo delay for arps & leads (138 BPM -> ~0.326s)
    this.delaySend = ctx.createDelay(1.0);
    this.delaySend.delayTime.value = (60 / 138) * 0.75;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;
    this.delaySend.connect(delayFilter);
    delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delaySend);
    delayFilter.connect(this.musicBus);

    // Subtle spatial reverb bus
    let reverb: ConvolverNode | null = null;
    try {
      reverb = ctx.createConvolver();
      reverb.buffer = createSpaceImpulseBuffer(ctx, 1.1, 3.0);
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.22;
      reverb.connect(reverbGain);
      reverbGain.connect(this.musicBus);
    } catch {
      reverb = null;
    }
    this.reverbSend = reverb;

    this.musicBus.connect(this.compressor);
    this.sfxBus.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }

  applyVolumes(musicVol: number, sfxVol: number, muted: boolean, now: number): void {
    const masterTarget = muted ? 0 : 0.92;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.02);
    this.musicBus.gain.setTargetAtTime(muted ? 0 : musicVol, now, 0.03);
    this.sfxBus.gain.setTargetAtTime(muted ? 0 : sfxVol, now, 0.02);
  }
}
