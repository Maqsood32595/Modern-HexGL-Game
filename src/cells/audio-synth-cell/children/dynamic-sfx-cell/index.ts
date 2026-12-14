import type { SubCell } from '../../../../contracts/kernel';
import type { MasterMixer } from '../../engine/AudioEngineCore';
import { ProceduralSfx } from '../../sfx/ProceduralSfx';
import manifest from './cell.manifest.json';

export class DynamicSfxChildCell implements SubCell {
  readonly manifest = manifest;
  private sfx: ProceduralSfx | null = null;

  attachMixer(mixer: MasterMixer): void {
    this.sfx = new ProceduralSfx(mixer);
  }

  updateEngine(active: boolean, speedRatio: number, boosting: boolean, drift = false, draft = false): void {
    this.sfx?.updateEngine(active, speedRatio, boosting, drift, draft);
  }

  playCountdownChime(isGo: boolean): void {
    this.sfx?.playCountdownChime(isGo);
  }

  playBoostWhoosh(): void {
    this.sfx?.playBoostWhoosh();
  }

  playImpact(impulse: number): void {
    this.sfx?.playImpact(impulse);
  }

  playLapChime(): void {
    this.sfx?.playLapChime();
  }

  playFinishChime(): void {
    this.sfx?.playFinishChime();
  }

  playExplosion(): void {
    this.sfx?.playExplosion();
  }

  playNearMissPing(): void {
    this.sfx?.playNearMissPing();
  }

  playRepairChime(): void {
    this.sfx?.playRepairChime();
  }

  resetRun(): void {
    this.sfx?.updateEngine(false, 0, false);
  }

  dispose(): void {
    this.sfx?.dispose();
    this.sfx = null;
  }
}
