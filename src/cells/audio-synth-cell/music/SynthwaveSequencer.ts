import { MUSIC_CONFIG } from '../../../config/gameConfig';
import type { GamePhase } from '../../../contracts/simulation';
import { clamp } from '../../../shared/math/mathUtils';
import { type MasterMixer, midiToHz } from '../engine/AudioEngineCore';

interface ChordBar {
  readonly bass: number;
  readonly pad: readonly number[];
  readonly arp: readonly number[];
  readonly lead: number | null;
}

// Original F# minor 8-bar harmonic progression: F#m -> Dmaj7 -> A -> E | F#m -> D -> Bm7 -> C#7
const PROGRESSION: readonly ChordBar[] = [
  { bass: 42, pad: [54, 57, 61, 66], arp: [54, 57, 61, 66, 69, 66, 61, 57], lead: 73 }, // F#m
  { bass: 38, pad: [50, 54, 57, 61], arp: [50, 54, 57, 61, 66, 61, 57, 54], lead: 74 }, // Dmaj7
  { bass: 45, pad: [57, 61, 64, 69], arp: [57, 61, 64, 69, 73, 69, 64, 61], lead: 76 }, // A
  { bass: 40, pad: [52, 56, 59, 64], arp: [52, 56, 59, 64, 68, 64, 59, 56], lead: 71 }, // E
  { bass: 42, pad: [54, 57, 61, 66], arp: [54, 57, 61, 66, 69, 66, 61, 57], lead: 78 }, // F#m
  { bass: 38, pad: [50, 54, 57, 62], arp: [50, 54, 57, 62, 66, 62, 57, 54], lead: 74 }, // D
  { bass: 47, pad: [59, 62, 66, 69], arp: [59, 62, 66, 69, 74, 69, 66, 62], lead: 71 }, // Bm7
  { bass: 49, pad: [49, 53, 56, 59], arp: [49, 53, 56, 61, 65, 61, 56, 53], lead: 73 }, // C#7
];

export interface MusicDynamicState {
  phase: GamePhase;
  speedRatio: number;
  boosting: boolean;
  shieldRatio: number;
}

export class SynthwaveSequencer {
  private readonly stepDuration = 60 / MUSIC_CONFIG.bpm / 4; // 16th note at 138 BPM
  private nextNoteTime = 0;
  private stepIndex = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private activeVoices = 0;
  private readonly maxVoices = 24;
  private transportCount = 0;

  private dynState: MusicDynamicState = {
    phase: 'MENU',
    speedRatio: 0,
    boosting: false,
    shieldRatio: 1,
  };

  constructor(private readonly mixer: MasterMixer) {}

  get stats() {
    return {
      activeVoices: this.activeVoices,
      transports: this.transportCount,
    };
  }

  updateDynamics(next: MusicDynamicState): void {
    this.dynState = next;
  }

  start(): void {
    if (this.timerId !== null) return;
    this.nextNoteTime = this.mixer.ctx.currentTime + 0.04;
    this.transportCount = 1;
    this.timerId = setInterval(() => this.schedulerTick(), MUSIC_CONFIG.lookaheadMs);
  }

  stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.transportCount = 0;
  }

  resetSequence(): void {
    this.stepIndex = 0;
    this.nextNoteTime = this.mixer.ctx.currentTime + 0.04;
  }

  /** Renders steps deterministically onto OfflineAudioContext or live scheduler window. */
  renderOfflineWindow(durationSec: number): void {
    this.nextNoteTime = 0.02;
    this.stepIndex = 0;
    while (this.nextNoteTime < durationSec) {
      this.scheduleStep(this.nextNoteTime, this.stepIndex);
      this.nextNoteTime += this.stepDuration;
      this.stepIndex++;
    }
  }

  private schedulerTick(): void {
    const horizon = this.mixer.ctx.currentTime + MUSIC_CONFIG.scheduleAheadSec;
    while (this.nextNoteTime < horizon) {
      this.scheduleStep(this.nextNoteTime, this.stepIndex);
      this.nextNoteTime += this.stepDuration;
      this.stepIndex++;
    }
  }

  private canAllocateVoice(): boolean {
    return this.activeVoices < this.maxVoices;
  }

  private trackOsc(osc: AudioScheduledSourceNode): void {
    this.activeVoices++;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  private scheduleStep(time: number, stepTotal: number): void {
    const step = stepTotal % 16;
    const bar = Math.floor(stepTotal / 16) % MUSIC_CONFIG.variationBars;
    const chord = PROGRESSION[bar % PROGRESSION.length]!;
    const { phase, speedRatio, boosting, shieldRatio } = this.dynState;

    const isRacing = phase === 'RACING';
    const isMenu = phase === 'MENU';
    const isCountdown = phase === 'COUNTDOWN';
    const isCrashed = phase === 'CRASHED';
    const isFinished = phase === 'FINISHED' || phase === 'RESULTS';
    const brightness = isMenu ? 0.35 : isCountdown ? 0.55 : clamp(0.65 + speedRatio * 0.35 + (boosting ? 0.25 : 0), 0.3, 1.2);

    // 1. Ambient atmospheric pad on bar boundaries
    if (step === 0) {
      this.playPadChord(time, chord.pad, isCrashed ? 0.05 : 0.14, brightness);
    }

    if (isCrashed) return;

    // 2. Drums (four-on-floor kick, 2 & 4 snare, driving 16th hats)
    if (isRacing || isFinished) {
      if (step % 4 === 0) {
        this.playKick(time, isFinished ? 0.38 : 0.65);
      }
      if (step === 4 || step === 12) {
        this.playSnare(time, isFinished ? 0.22 : 0.42);
      }
      if (step % 2 === 1 || (speedRatio > 0.7 && step % 2 === 0)) {
        const openHat = step === 6 || step === 14;
        this.playHiHat(time, openHat ? 0.11 : 0.06, openHat ? 0.09 : 0.03);
      }
    } else if (isCountdown && step % 4 === 0) {
      this.playKick(time, 0.32);
    }

    // 3. Analog 16th driving bass + sub reinforcement (sidechained around kick beats)
    if ((isRacing || isCountdown) && (step % 2 === 0 || (speedRatio > 0.5 && step % 4 !== 0))) {
      const accent = step === 0 ? 0.55 : step % 4 === 2 ? 1.0 : 0.75;
      const octaveLift = isRacing && step % 8 === 6 ? 12 : 0;
      this.playBass(time, chord.bass + octaveLift, accent * 0.26, brightness);
    }

    // 4. Plucked synthwave arpeggio (higher octave harmonic layer during BOOST)
    if (isMenu ? step % 4 === 0 : step % 2 === 0 || boosting) {
      const arpNote = chord.arp[step % chord.arp.length]!;
      const note = boosting ? arpNote + 12 : arpNote;
      const gain = isMenu ? 0.06 : boosting ? 0.14 : 0.1;
      this.playPluck(time, note, gain, brightness);
    }

    // 5. Melodic lead phrase in bars 8..31 (variation over 64 bars)
    if (isRacing && bar % 16 >= 8 && chord.lead !== null && (step === 0 || step === 6 || step === 12)) {
      const offset = step === 6 ? 2 : step === 12 ? -2 : 0;
      this.playLead(time, chord.lead + offset + (boosting ? 12 : 0), shieldRatio < 0.28 ? 0.09 : 0.12);
    }
  }

  private playKick(time: number, gainPeak: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.085);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainPeak, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    osc.connect(g);
    g.connect(this.mixer.musicBus);
    this.trackOsc(osc);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  private playSnare(time: number, level: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.mixer.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.mixer.musicBus);
    this.trackOsc(noise);
    noise.start(time);
    noise.stop(time + 0.16);
  }

  private playHiHat(time: number, level: number, len: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.mixer.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + len);
    noise.connect(hp);
    hp.connect(g);
    g.connect(this.mixer.musicBus);
    this.trackOsc(noise);
    noise.start(time);
    noise.stop(time + len + 0.01);
  }

  private playBass(time: number, midi: number, level: number, brightness: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const freq = midiToHz(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420 * brightness, time);
    filter.frequency.exponentialRampToValueAtTime(170, time + 0.12);
    filter.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.mixer.musicBus);
    this.trackOsc(osc);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private playPluck(time: number, midi: number, level: number, brightness: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600 * brightness, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.mixer.musicBus);
    g.connect(this.mixer.delaySend);
    this.trackOsc(osc);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playPadChord(time: number, notes: readonly number[], level: number, brightness: number): void {
    const ctx = this.mixer.ctx;
    const dur = this.stepDuration * 15;
    for (const midi of notes.slice(0, 3)) {
      if (!this.canAllocateVoice()) break;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToHz(midi), time);
      osc.detune.value = (midi % 2 === 0 ? 1 : -1) * 7;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650 * brightness;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(level * 0.35, time + 0.25);
      g.gain.setValueAtTime(level * 0.3, time + dur - 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.mixer.musicBus);
      if (this.mixer.reverbSend) g.connect(this.mixer.reverbSend);
      this.trackOsc(osc);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
  }

  private playLead(time: number, midi: number, level: number): void {
    if (!this.canAllocateVoice()) return;
    const ctx = this.mixer.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.32);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.mixer.musicBus);
    g.connect(this.mixer.delaySend);
    if (this.mixer.reverbSend) g.connect(this.mixer.reverbSend);
    this.trackOsc(osc);
    osc.start(time);
    osc.stop(time + 0.35);
  }
}
