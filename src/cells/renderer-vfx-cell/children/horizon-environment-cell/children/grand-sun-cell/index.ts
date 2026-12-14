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

    // Camera-centred sky keeps the apparent distance to the sun infinite.
    const palettes = {
      dawn: [0xffae83, 0x81589a, 0x162859, 0xfff8d9],
      warp: [0x1be3f4, 0x124370, 0x040c26, 0xb9ffff],
      orbital: [0xff9bed, 0x6651bb, 0x120c38, 0xefffff],
      edge: [0xff623b, 0xa42d5d, 0x2a153f, 0xffde92],
    } as const;
    const [haze, dusk, zenith, disc] = palettes[trackCfg.theme];
    const sky = new THREE.SphereGeometry(1, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        haze: { value: new THREE.Color(haze) },
        dusk: { value: new THREE.Color(dusk) },
        zenith: { value: new THREE.Color(zenith) },
        disc: { value: new THREE.Color(disc) },
        time: timeUniform,
        orbital: { value: trackCfg.theme === 'orbital' ? 1 : 0 },
      },
      vertexShader: `
        varying vec3 ray;
        void main(){
          ray = position;
          vec4 projected = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.);
          gl_Position = projected.xyww;
        }`,
      fragmentShader: `
        varying vec3 ray;
        uniform float time, orbital;
        uniform vec3 haze, dusk, zenith, disc;
        float hash(vec2 p) {
          p = fract(p * vec2(.1031, .1733));
          p += dot(p,p.yx + 33.33);
          return fract(p.x*p.y);
        }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                     mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
        }
        void main(){
          vec3 dir = normalize(ray);
          vec3 sun = normalize(vec3(-.42,.135,1.));
          float d = distance(dir, sun);
          float alt = max(0., dir.y);
          vec3 col = mix(haze, dusk, smoothstep(.01,.28,alt));
          col = mix(col, zenith, smoothstep(.2,.49,alt));
          col += haze * (.36*exp(-4.*d) + .36*exp(-9.*alt));
          vec2 q=dir.xz / (alt+.07) * vec2(3.,5.) + time*.014;
          float clouds = noise(q)*.55 + noise(q*2.2)*.27 + noise(q*5.9)*.13 + noise(q*14.)*.05;
          float wisps = smoothstep(.47,.83,clouds)*smoothstep(.04,.16,alt);
          col = mix(col, mix(dusk, haze, .7), wisps*.58);
          float corona = exp(-max(0.,d-.067)*16.);
          col += disc * (corona*.58 + .07*exp(-abs(dir.y-sun.y)*150.)*exp(-d*3.));
          col += disc * (1.-smoothstep(.071,.073,d)) * 3.4;
          float ring = abs(length(vec2(dir.x-sun.x, (dir.y-sun.y + (dir.x-sun.x)*.28)*3.5))-.18);
          col += orbital * disc * (1.-smoothstep(.002,.009,ring));
          gl_FragColor = vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(sky, skyMat);
    dome.frustumCulled = false;
    dome.renderOrder = 10;
    group.add(dome);
    disposables.push(() => { sky.dispose(); skyMat.dispose(); });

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
