import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../../../config/trackLayoutConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { TrackSample } from '../../../../../../contracts/simulation';
import manifest from './cell.manifest.json';

export class GrandGlowRailsCell implements SubCell {
  readonly manifest = manifest;

  build(
    trackCfg: TrackConfigEntry,
    samples: readonly TrackSample[],
  ): { group: THREE.Group; setTime: (t: number) => void; dispose: () => void } {
    const group = new THREE.Group();
    const disposables: (() => void)[] = [];
    const timeUniform = { value: 0 };

    const barrierVerts: number[] = [];
    const barrierUvs: number[] = [];
    const barrierNorms: number[] = [];
    const barrierIdx: number[] = [];
    const leftPts: THREE.Vector3[] = [];
    const rightPts: THREE.Vector3[] = [];

    const segs = samples.length - 1;
    const wallH = 1.45;
    for (let i = 0; i <= segs; i++) {
      const s = samples[i]!;
      const uFrac = i / segs;
      const hw = s.halfWidth;
      const lx = s.position.x - s.binormal.x * hw;
      const ly = s.position.y - s.binormal.y * hw;
      const lz = s.position.z - s.binormal.z * hw;
      const rx = s.position.x + s.binormal.x * hw;
      const ry = s.position.y + s.binormal.y * hw;
      const rz = s.position.z + s.binormal.z * hw;

      barrierVerts.push(
        lx, ly, lz,
        lx + s.normal.x * wallH, ly + s.normal.y * wallH, lz + s.normal.z * wallH,
        rx, ry, rz,
        rx + s.normal.x * wallH, ry + s.normal.y * wallH, rz + s.normal.z * wallH,
      );
      barrierUvs.push(uFrac, 0, uFrac, 1, uFrac, 0, uFrac, 1);
      barrierNorms.push(
        s.binormal.x, s.binormal.y, s.binormal.z,
        s.binormal.x, s.binormal.y, s.binormal.z,
        -s.binormal.x, -s.binormal.y, -s.binormal.z,
        -s.binormal.x, -s.binormal.y, -s.binormal.z,
      );
      if (i < segs) {
        const b = i * 4;
        barrierIdx.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
        barrierIdx.push(b + 2, b + 6, b + 3, b + 3, b + 6, b + 7);
        leftPts.push(new THREE.Vector3(lx + s.normal.x * (wallH + 0.08), ly + s.normal.y * (wallH + 0.08), lz + s.normal.z * (wallH + 0.08)));
        rightPts.push(new THREE.Vector3(rx + s.normal.x * (wallH + 0.08), ry + s.normal.y * (wallH + 0.08), rz + s.normal.z * (wallH + 0.08)));
      }
    }

    const barrierGeo = new THREE.BufferGeometry();
    barrierGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierVerts, 3));
    barrierGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barrierNorms, 3));
    barrierGeo.setAttribute('uv', new THREE.Float32BufferAttribute(barrierUvs, 2));
    barrierGeo.setIndex(barrierIdx);

    const barrierMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uColor: { value: new THREE.Color(trackCfg.barrierHex) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float topEdge = smoothstep(0.86, 0.995, vUv.y);
          float botEdge = smoothstep(0.16, 0.02, vUv.y);
          float scan = 0.5 + 0.5 * sin(vUv.x * 240.0 - uTime * 5.0);
          float alpha = clamp(0.12 + topEdge * 0.52 + botEdge * 0.24 + scan * 0.07, 0.0, 0.72);
          gl_FragColor = vec4(uColor * (0.9 + topEdge * 0.45), alpha);
        }
      `,
    });
    barrierMat.forceSinglePass = true;
    group.add(new THREE.Mesh(barrierGeo, barrierMat));

    // Sleek neon TubeGeometry top rails along both barriers (left cyan/accent, right theme highlight)
    const leftRailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts, true), 280, 0.12, 5, true);
    const rightRailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts, true), 280, 0.12, 5, true);
    const leftRailMat = new THREE.MeshBasicMaterial({ color: trackCfg.barrierHex });
    const rightRailMat = new THREE.MeshBasicMaterial({ color: trackCfg.boostHex });
    group.add(new THREE.Mesh(leftRailGeo, leftRailMat), new THREE.Mesh(rightRailGeo, rightRailMat));

    disposables.push(
      () => barrierGeo.dispose(),
      () => barrierMat.dispose(),
      () => leftRailGeo.dispose(),
      () => rightRailGeo.dispose(),
      () => leftRailMat.dispose(),
      () => rightRailMat.dispose(),
    );

    return {
      group,
      setTime: (t: number) => {
        timeUniform.value = t;
      },
      dispose: () => {
        for (const fn of disposables) fn();
      },
    };
  }
}
