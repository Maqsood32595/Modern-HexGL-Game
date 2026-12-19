import * as THREE from 'three';
import { getCraftSpec } from '../../../../../../config/gameConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { CraftId } from '../../../../../../contracts/simulation';
import { FittedParts } from '../../../../../../shared/FittedParts';
import { HullLettering } from '../../../../resources/HullLettering';
import { engineLayout } from '../../../../../../shared/engineLayout';
import { loadNormalizedGlbClone } from '../../../../resources/GlbAssetCache';
import { buildBeveledCraftHull } from '../../../../resources/ProceduralCraftMesh';
import manifest from './cell.manifest.json';

export class GrandPlayerCraftCell implements SubCell {
  readonly manifest = manifest;
  readonly root = new THREE.Group();

  readonly fittings=new FittedParts();
  readonly letters=new HullLettering();
  private readonly hullSlot = new THREE.Group();
  private readonly exhaust = new THREE.Group();
  private readonly plumeGeo = new THREE.CylinderGeometry(0.06, 0.3, 1, 16, 1, true);
  private readonly plumeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying float life;
      void main() {
        life = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying float life;
      void main(){
        float heat = 1. - life;
        gl_FragColor = vec4(mix(vec3(.01,.4,1.),vec3(.68,.96,1.),heat*heat),heat);
      }`,
  });
  private readonly flares: THREE.Sprite[] = [];
  private readonly flames: THREE.Mesh[] = [];
  private readonly glow = new THREE.SpriteMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  private activeCraftId: CraftId | null = null;
  private proceduralCleanup: (() => void)[] = [];
  private disposed = false;
  private loadGeneration = 0;

  constructor() {
    // Move the nozzle to the local origin so that thrust extends aft only.
    this.plumeGeo.translate(0, 0.5, 0);
    this.plumeGeo.rotateX(-Math.PI / 2);
    const pixels = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < 4096; i++) {
      const r = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32;
      const core = Math.exp(-r * r * 45);
      pixels.set([255 * core, 132 + 123 * core, 255, 255 * Math.exp(-r * r * 5)], i * 4);
    }
    this.glow.map = new THREE.DataTexture(pixels, 64, 64);
    this.glow.map.magFilter = THREE.LinearFilter;
    this.glow.map.needsUpdate = true;
    for (let i = 0; i < 2; i++) {
      const flame = new THREE.Mesh(this.plumeGeo, this.plumeMat);
      const flare = new THREE.Sprite(this.glow);
      this.flares.push(flare);
      this.flames.push(flame);
      this.exhaust.add(flame, flare);
    }
    this.hullSlot.name="pilot-model";
    this.root.name="player-hull";
    this.root.add(this.hullSlot, this.exhaust);
  }

  selectCraft(craftId: CraftId): void {
    if (this.activeCraftId === craftId) return;
    this.activeCraftId = craftId;
    const { offsets, y, z } = engineLayout(craftId);
    this.flames.forEach((flame, i) => {
      const flare = this.flares[i]!;
      const x = offsets[i];
      flame.visible = flare.visible = x !== undefined;
      if (x === undefined) return;
      flame.position.set(x, y, z);
      flare.position.set(x, y, z - .12);
    });
    const gen = ++this.loadGeneration;

    this.clearCurrentHull();
    const spec = getCraftSpec(craftId);
    const fallbackHull = buildBeveledCraftHull(spec, this.proceduralCleanup);
    this.hullSlot.add(fallbackHull);

    void loadNormalizedGlbClone(spec.glbUrl, 6.4).then((glbModel) => {
      if (this.disposed || gen !== this.loadGeneration || !glbModel) return;
      fallbackHull.visible = false;
      this.letters.attach(glbModel,craftId);
      this.hullSlot.add(glbModel);
    });
  }

  private clearCurrentHull(): void {
    this.fittings.release();
    this.letters.release();
    this.hullSlot.clear();
    for (const fn of this.proceduralCleanup) fn();
    this.proceduralCleanup = [];
  }

  updateEffects(speed: number, boosting: boolean, showcase=false): void {
    this.glow.opacity=showcase?.37:1;
    const length = showcase?.49:(0.94 + speed / 85 + (boosting ? 1.7 : 0)) * (0.96 + Math.random() * 0.08);
    for (const flare of this.flares) flare.scale.setScalar(showcase?1.17:boosting ? 3 : 2.05);
    for (const flame of this.flames) flame.scale.set(showcase?.62:1,showcase?.62:1,length);
  }

  dispose(): void {
    this.disposed = true;
    this.clearCurrentHull();
    this.plumeGeo.dispose();
    this.plumeMat.dispose();
    this.glow.map?.dispose();
    this.glow.dispose();
  }
}
