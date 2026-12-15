import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import url from './coin.glb?url';

export const coinLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// Keep the original instanced batch, including its transforms and draw count.
export async function dressCoins(batch:T.InstancedMesh, load:()=>Promise<GLTF>, alive:()=>boolean) {
  const model=await load();
  const coin=model.scene.children[0];
  if (!(coin instanceof T.Mesh) || !(coin.material instanceof T.MeshStandardMaterial)) {
    throw Error('Expected a single metallic coin');
  }
  const release=()=>{coin.geometry.dispose();coin.material.dispose();};
  if (!alive()) { release(); return; }
  const {geometry,material}=batch;
  // Keep the gold readable even when the track is in shadow.
  coin.material.onBeforeCompile = (shader:T.WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.55;');
  };
  coin.material.customProgramCacheKey=()=>'minted-gold';
  coin.material.fog=false;
  batch.geometry=coin.geometry;
  batch.material=coin.material;
  return ()=>{
    batch.geometry=geometry;
    batch.material=material;
    release();
  };
}

export default {
  mount({scene,hud}) {
    if (!scene) return;
    let active=true;
    let restore:(()=>void)|undefined;
    // Resolve after every slice has mounted. No download without a coin trail.
    queueMicrotask(async ()=>{
      if (!active) return;
      const batch=scene.getObjectByName('Flying coins');
      if (!(batch instanceof T.InstancedMesh)) return;
      try {
        restore=await dressCoins(batch,()=>coinLoader().loadAsync(url),()=>active);
        if (!active) {restore?.(); return;}
        if (hud) hud.dataset.coinModel='minted';
      } catch {
        if (active && hud) hud.dataset.coinModel='classic';
      }
    });
    return {
      dispose() { active=false; restore?.(); if(hud) delete hud.dataset.coinModel; },
    };
  },
} satisfies GameFeature;
