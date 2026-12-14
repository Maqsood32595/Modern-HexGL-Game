import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../../../config/trackLayoutConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import { createSeededRandom } from '../../../../../../shared/math/mathUtils';
import manifest from './cell.manifest.json';

export interface SunDomeBuild {
  readonly group: THREE.Group;
  setTime: (t: number) => void;
  dispose: () => void;
}

export class GrandSunCell implements SubCell {
  readonly manifest = manifest;

  build(trackCfg: TrackConfigEntry): SunDomeBuild {
    const group = new THREE.Group();
    const disposables: (() => void)[] = [];
    const timeUniform = { value: 0 };

    const sunTop =
      trackCfg.theme === 'warp'
        ? 0x00f0ff
        : trackCfg.theme === 'orbital'
          ? 0xc084fc
          : trackCfg.theme === 'edge'
            ? 0xff3b5c
            : 0xffd166;
    const sunBot =
      trackCfg.theme === 'warp'
        ? 0xff7a00
        : trackCfg.theme === 'orbital'
          ? 0x00f0ff
          : trackCfg.theme === 'edge'
            ? 0xff8a00
            : 0xff5e36;

    // Classic Synthwave Horizon Sun with scanline stripes
    const sunGeo = new THREE.PlaneGeometry(340, 340);
    const sunMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(sunTop) },
        uBot: { value: new THREE.Color(sunBot) },
        uTime: timeUniform,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uBot;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p);
          if (d > 0.44) discard;
          float stripe = step(0.22, fract(vUv.y * 22.0 - uTime * 0.12));
          float bands = mix(1.0, stripe, 1.0 - smoothstep(0.14, 0.50, vUv.y));
          if (bands < 0.5) discard;
          vec3 col = mix(uBot, uTop, smoothstep(0.12, 0.85, vUv.y));
          float halo = smoothstep(0.44, 0.37, d);
          gl_FragColor = vec4(col * 0.92, halo * 0.92);
        }
      `,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(140, 145, -760);
    sunMesh.lookAt(140, 35, 0);
    group.add(sunMesh);
    disposables.push(() => {
      sunGeo.dispose();
      sunMat.dispose();
    });

    // Crisp Starfield Points in the upper sky dome
    const starCount = 450;
    const positions = new Float32Array(starCount * 3);
    const rng = createSeededRandom(99412);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (rng() - 0.5) * 1900;
      positions[i * 3 + 1] = 160 + rng() * 520;
      positions[i * 3 + 2] = (rng() - 0.5) * 1900;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xcbe3ff,
      size: 2.0,
      transparent: true,
      opacity: trackCfg.theme === 'dawn' ? 0.42 : 0.78,
      fog: false,
    });
    group.add(new THREE.Points(starGeo, starMat));
    disposables.push(() => {
      starGeo.dispose();
      starMat.dispose();
    });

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
