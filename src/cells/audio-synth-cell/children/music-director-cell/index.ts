import type { SubCell } from '../../../../contracts/kernel';
import type { MasterMixer } from '../../engine/AudioEngineCore';
import { type MusicDynamicState, SynthwaveSequencer } from '../../music/SynthwaveSequencer';
import manifest from './cell.manifest.json';

export class MusicDirectorChildCell implements SubCell {
  readonly manifest = manifest;
  private sequencer: SynthwaveSequencer | null = null;

  attachMixer(mixer: MasterMixer): void {
    this.sequencer = new SynthwaveSequencer(mixer);
  }

  start(): void {
    this.sequencer?.start();
  }

  stop(): void {
    this.sequencer?.stop();
  }

  resetRun(): void {
    this.sequencer?.resetSequence();
  }

  updateDynamics(state: MusicDynamicState): { activeVoices: number; transports: number } | null {
    if (!this.sequencer) return null;
    this.sequencer.updateDynamics(state);
    return this.sequencer.stats;
  }

  dispose(): void {
    this.sequencer?.stop();
    this.sequencer = null;
  }
}
