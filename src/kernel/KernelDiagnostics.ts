import type { DiagnosticsService } from '../contracts/kernel';

export class KernelDiagnostics implements DiagnosticsService {
  readonly memoryTracker = {
    geometries: 0,
    textures: 0,
    programs: 0,
    drawCalls: 0,
    fps: 60,
    activeVoices: 0,
    transports: 0,
    timers: 0,
    rafCount: 0,
  };

  updateRendererStats(geometries: number, textures: number, programs: number, drawCalls: number): void {
    this.memoryTracker.geometries = geometries;
    this.memoryTracker.textures = textures;
    this.memoryTracker.programs = programs;
    this.memoryTracker.drawCalls = drawCalls;
  }

  updateFrameStats(fps: number): void {
    this.memoryTracker.fps = fps;
  }

  updateAudioStats(activeVoices: number, transports: number): void {
    this.memoryTracker.activeVoices = activeVoices;
    this.memoryTracker.transports = transports;
  }

  incrementTimers(delta: number): void {
    this.memoryTracker.timers = Math.max(0, this.memoryTracker.timers + delta);
  }

  incrementRaf(delta: number): void {
    this.memoryTracker.rafCount = Math.max(0, this.memoryTracker.rafCount + delta);
  }
}
