import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { TypedEventBus } from '../../../../contracts/kernel';
import type { SubCell } from '../../../../contracts/kernel';
import { SpeedLinesShader } from '../../shaders/SpeedLinesShader';
import manifest from './cell.manifest.json';

export class PostFxWatchdogChildCell implements SubCell {
  readonly manifest = manifest;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private speedLinesPass: ShaderPass | null = null;

  private sampledFrames = 0;
  private frameMsSum = 0;
  private autoDisabled = false;

  setup(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, bloomEnabled: boolean): void {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
      0.24,
      0.25,
      0.92,
    );
    bloom.enabled = bloomEnabled;
    composer.addPass(bloom);

    const speedPass = new ShaderPass(SpeedLinesShader);
    composer.addPass(speedPass);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bloomPass = bloom;
    this.speedLinesPass = speedPass;
  }

  resize(width: number, height: number, dpr: number, bloomDesired: boolean): void {
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.ceil(width * dpr * 0.5), Math.ceil(height * dpr * 0.5));
      this.bloomPass.enabled = bloomDesired;
    }
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    useComposer: boolean,
    speedLinesWeight: number,
    elapsedVisual: number,
    dtSec: number,
    isRacing: boolean,
    events: TypedEventBus,
  ): void {
    if (this.speedLinesPass?.uniforms) {
      if (this.speedLinesPass.uniforms['uBoost']) this.speedLinesPass.uniforms['uBoost'].value = speedLinesWeight;
      if (this.speedLinesPass.uniforms['uTime']) this.speedLinesPass.uniforms['uTime'].value = elapsedVisual;
    }

    // Sample all frames, including fast ones. A single stall during shader
    // compilation should not disable effects for the rest of the session.
    if (useComposer && isRacing && !this.autoDisabled) {
      this.frameMsSum += Math.min(60, dtSec * 1000);
      if (++this.sampledFrames === 48) {
        const avg = this.frameMsSum / this.sampledFrames;
        this.resetRun();
        if (avg > 21) {
          this.autoDisabled = true;
          events.emit('renderer.bloomAutoDisabled', { avgFrameMs: Math.round(avg) });
        }
      }
    }

    if (this.speedLinesPass) this.speedLinesPass.enabled = speedLinesWeight > 0.001;
    if (useComposer && this.composer && !(isRacing && this.autoDisabled)) {
      this.composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  retryQuality(): void {
    this.autoDisabled = false;
    this.resetRun();
  }

  resetRun(): void {
    this.sampledFrames = 0;
    this.frameMsSum = 0;
  }

  dispose(): void {
    for (const pass of this.composer?.passes ?? []) pass.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.speedLinesPass = null;
  }
}
