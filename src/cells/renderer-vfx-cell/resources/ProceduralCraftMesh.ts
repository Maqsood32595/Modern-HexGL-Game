import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CraftSpec } from '../../../contracts/simulation';

function extrudedWingPanel(
  pts: readonly (readonly [number, number])[],
  mat: THREE.Material,
  depth: number,
  y: number,
  disposables: (() => void)[],
): THREE.Mesh {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], idx) => (idx === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.06,
    bevelSegments: 1,
    steps: 1,
  });
  disposables.push(() => geo.dispose());
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/**
 * Multi-part beveled anti-gravity hull factory (replaces basic cones/boxes cleanly).
 * Tail faces -Z, nose points +Z, wing tips along +/-X.
 */
export function buildBeveledCraftHull(
  spec: CraftSpec,
  disposables: (() => void)[],
): THREE.Group {
  const g = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: spec.primaryHex,
    metalness: 0.68,
    roughness: 0.28,
    envMapIntensity: 1.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: new THREE.Color(spec.accentHex),
    emissiveIntensity: 0.35,
    metalness: 0.55,
    roughness: 0.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x101828,
    metalness: 0.82,
    roughness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x071f2e,
    metalness: 0.92,
    roughness: 0.08,
    emissive: new THREE.Color(spec.accentHex),
    emissiveIntensity: 0.18,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: spec.accentHex });

  disposables.push(() => {
    hullMat.dispose();
    trimMat.dispose();
    darkMat.dispose();
    glassMat.dispose();
    neonMat.dispose();
  });

  // Main needle fuselage (flipped Z so +Z is forward nose!)
  if (spec.id === 'vortex-s2') {
    // Catamaran split twin prongs + center bridge
    for (const s of [-1, 1]) {
      g.add(
        extrudedWingPanel(
          [
            [s * 0.45, -2.5],
            [s * 1.15, -2.2],
            [s * 1.45, 2.2],
            [s * 0.72, 2.7],
            [s * 0.42, 0.3],
          ],
          hullMat,
          0.32,
          0.22,
          disposables,
        ),
      );
      g.add(
        extrudedWingPanel(
          [
            [s * 0.6, -2.1],
            [s * 2.25, -1.2],
            [s * 2.05, -0.4],
            [s * 0.75, -0.7],
          ],
          trimMat,
          0.1,
          0.16,
          disposables,
        ),
      );
    }
    g.add(
      extrudedWingPanel(
        [
          [-0.65, -2.0],
          [0.65, -2.0],
          [0.7, 0.65],
          [-0.7, 0.65],
        ],
        darkMat,
        0.28,
        0.25,
        disposables,
      ),
    );
  } else {
    const noseZ = spec.id === 'phantom-x1' ? 3.1 : 2.7;
    const wingSpan = spec.id === 'spectre-r3' ? 2.15 : 2.45;
    g.add(
      extrudedWingPanel(
        [
          [0, noseZ],
          [0.72, 0.8],
          [0.88, -1.9],
          [0.45, -2.4],
          [-0.45, -2.4],
          [-0.88, -1.9],
          [-0.72, 0.8],
        ],
        hullMat,
        0.38,
        0.24,
        disposables,
      ),
    );
    g.add(
      extrudedWingPanel(
        [
          [0, noseZ - 0.15],
          [0.24, 1.3],
          [0.28, -1.6],
          [-0.28, -1.6],
          [-0.24, 1.3],
        ],
        trimMat,
        0.08,
        0.33,
        disposables,
      ),
    );
    for (const s of [-1, 1]) {
      g.add(
        extrudedWingPanel(
          [
            [s * 0.68, 0.45],
            [s * wingSpan, -1.35],
            [s * (wingSpan - 0.2), -2.05],
            [s * 0.78, -1.7],
          ],
          hullMat,
          0.14,
          0.08,
          disposables,
        ),
      );
      const wingStripGeo = new THREE.BoxGeometry(0.14, 0.24, 1.15);
      disposables.push(() => wingStripGeo.dispose());
      const strip = new THREE.Mesh(wingStripGeo, neonMat);
      strip.position.set(s * (wingSpan - 0.25), 0.16, -1.6);
      strip.rotation.z = s * -0.35;
      g.add(strip);
    }
  }

  // Canopy dome
  const canopyGeo = new THREE.SphereGeometry(0.55, 10, 8);
  disposables.push(() => canopyGeo.dispose());
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.scale.set(0.72, 0.48, 1.85);
  canopy.position.set(0, 0.38, 0.25);
  g.add(canopy);

  // Twin engine nacelles + glowing exhaust rings at -Z
  const engGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.9, 12);
  engGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.24, 0.045, 8, 16);
  disposables.push(() => {
    engGeo.dispose();
    ringGeo.dispose();
  });

  for (const s of [-1, 1]) {
    const eng = new THREE.Mesh(engGeo, darkMat);
    eng.position.set(s * 0.58, 0.08, -2.05);
    g.add(eng);
    const ring = new THREE.Mesh(ringGeo, neonMat);
    ring.position.set(s * 0.58, 0.08, -2.52);
    g.add(ring);
  }

  // Bake static transforms once, batching by material (especially the Spectre).
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const child of g.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    child.updateMatrix();
    const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geometry.applyMatrix4(child.matrix);
    const batch = batches.get(child.material) ?? [];
    batch.push(geometry);
    batches.set(child.material, batch);
  }
  g.clear();
  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    disposables.push(() => geometry.dispose());
    g.add(new THREE.Mesh(geometry, material));
  }
  return g;
}
