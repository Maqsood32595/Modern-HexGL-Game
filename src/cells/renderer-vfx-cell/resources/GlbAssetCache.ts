import { letteredTexture } from './HullLettering';
import * as THREE from 'three';
import { CRAFT_CATALOG } from '../../../config/gameConfig';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Optional props can be registered when packaged. Ships come from one catalog.
const VERIFIED_PACKAGED_GLBS = new Set(CRAFT_CATALOG.map(c => c.glbUrl));

export function registerPackagedGlb(url: string): void {
  VERIFIED_PACKAGED_GLBS.add(url);
}

export function hasPackagedGlb(url: string): boolean {
  return VERIFIED_PACKAGED_GLBS.has(url);
}

let sharedLoader: GLTFLoader | null = null;
const cachedTemplates = new Map<string, Promise<THREE.Object3D | null>>();

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

export async function loadNormalizedGlbClone(
  url: string,
  targetMaxDim = 6.4,
): Promise<THREE.Object3D | null> {
  if (!hasPackagedGlb(url)) return null;

  let pending = cachedTemplates.get(url);
  if (!pending) {
    pending = getLoader()
      .loadAsync(url)
      .then((gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        // Normalize the shared template to one unit. Each instance sets its own length.
        const scale = 1 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              if (!mat.map && child.geometry.attributes.color) {
                mat.vertexColors = true;
                mat.metalness = 0.62;
                mat.roughness = 0.28;
              }
              if (url.endsWith('/feisar.glb')&&mat.map) {
                const original=mat.map, normal=mat.normalMap;
                mat.map=letteredTexture(original,true);
                if(normal)mat.normalMap=letteredTexture(normal,true,undefined,true);
                original.dispose();normal?.dispose();
              }
              if (mat.name === 'Circuit paint' && mat.map) {
                mat.map.anisotropy=8;
                mat.envMapIntensity=.8;
              } else mat.envMapIntensity = 1.42;
              mat.needsUpdate = true;
            }
          }
        });
        return model;
      })
      .catch(() => null);
    cachedTemplates.set(url, pending);
  }

  const template = await pending;
  if (!template) return null;

  // Clone hierarchy while sharing loaded textures/geometries safely across player & rivals
  const wrapper = new THREE.Group();
  wrapper.scale.setScalar(targetMaxDim);
  wrapper.add(template.clone(true));
  return wrapper;
}
