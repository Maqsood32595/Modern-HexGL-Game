import * as THREE from 'three';
import type { TrackTheme } from '../../../contracts/simulation';

export interface FractalShaderSet {
  buildingMat: THREE.MeshStandardMaterial;
  floorMat: THREE.ShaderMaterial;
  barrierMat: THREE.ShaderMaterial;
  setTime: (t: number) => void;
}

export function createFractalWorldMaterials(
  accentHex: number,
  fogHex: number,
  barrierHex: number,
  theme: TrackTheme,
): FractalShaderSet {
  const timeUniform = { value: 0 };
  const accentColor = new THREE.Color(accentHex);

  // 1. Obsidian Titanium Arcology Skyscrapers with True Corner Edge Fins & Crisp Lit Window Grid
  const buildingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.85,
    envMapIntensity: 1.15,
  });

  buildingMat.onBeforeCompile = (shader) => {
    shader.uniforms['uAccent'] = { value: accentColor };
    shader.uniforms['uTime'] = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vWorldPosCustom;
        varying vec3 vLocalPosCustom;
        varying vec3 vLocalNormCustom;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vLocalPosCustom = position;
        vLocalNormCustom = normal;
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWorldPosCustom = (modelMatrix * wp).xyz;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uAccent;
        uniform float uTime;
        varying vec3 vWorldPosCustom;
        varying vec3 vLocalPosCustom;
        varying vec3 vLocalNormCustom;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        float wallMask = 1.0 - abs(vLocalNormCustom.y);

        // Pinpoint architectural glass floor grid
        vec2 winGrid = vec2(vWorldPosCustom.x + vWorldPosCustom.z, vWorldPosCustom.y);
        vec2 cell = floor(winGrid * vec2(0.24, 0.34));
        vec2 cellUv = fract(winGrid * vec2(0.24, 0.34));
        float isWin = step(0.26, cellUv.x) * step(cellUv.x, 0.74) * step(0.34, cellUv.y) * step(cellUv.y, 0.68);
        float litSeed = hash21(cell);
        float lit = step(0.69, litSeed) * isWin * wallMask;
        float level = fract(vWorldPosCustom.y * .085);
        float facade = step(.18,level) * step(level,.96);
        float bevel = smoothstep(.34,.48,max(abs(vLocalPosCustom.x * vLocalNormCustom.z),
                                                 abs(vLocalPosCustom.z * vLocalNormCustom.x)));
        float bands = step(.85, fract(winGrid.x * .225));
        totalEmissiveRadiance += wallMask * vec3(.06,.1,.19) *
          (0.24*facade + .4*bevel + .22*bands + .36*step(.92, level));

        // Vertical corner light fins ONLY where BOTH X and Z approach 0.5 (min, not max!)
        float ax = abs(vLocalPosCustom.x);
        float az = abs(vLocalPosCustom.z);
        float trueCorner = smoothstep(0.468, 0.496, min(ax, az)) * wallMask;
        float crownLine = smoothstep(0.482, 0.498, vLocalPosCustom.y) * wallMask;

        float warmOrCool = step(0.82, litSeed);
        vec3 winCol = mix(uAccent * 0.75, vec3(1.0, 0.72, 0.32), warmOrCool);
        float pulse = 0.86 + 0.14 * sin(uTime * 1.8 + vWorldPosCustom.x * 0.025);

        totalEmissiveRadiance += winCol * lit * 0.62;
        totalEmissiveRadiance += uAccent * (trueCorner * 0.65 + crownLine * 1.95) * pulse;
        `,
      );
  };

  // 2. Floor Shader: Golden Dawn Cloud Sea (dawn/orbital) OR Obsidian Hex Cyber-Canyon Floor (warp)
  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uFogColor: { value: new THREE.Color(fogHex) },
      uSunColor: { value: new THREE.Color(theme === 'orbital' ? 0x6b47b8 : 0xffb563) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uIsWarp: { value: theme === 'warp' ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform vec3 uSunColor;
      uniform vec3 uAccentColor;
      uniform float uIsWarp;
      varying vec3 vWorld;

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float distFade = smoothstep(200.0, 960.0, length(vWorld.xz - vec2(100.0, 0.0)));
        if (uIsWarp > 0.5) {
          vec2 g = abs(fract(vWorld.xz * 0.035 - 0.5) - 0.5) / 0.04;
          float line = 1.0 - smoothstep(0.0, 1.0, min(g.x, g.y));
          vec3 col = mix(vec3(0.02, 0.04, 0.09), uAccentColor * 0.55, line * 0.45);
          gl_FragColor = vec4(mix(col, uFogColor, distFade), 1.0);
          return;
        }
        vec2 uv = vWorld.xz * 0.0045 + vec2(uTime * 0.012, uTime * 0.006);
        float n = noise(uv) * 0.65 + noise(uv * 2.3 - vec2(uTime * 0.008)) * 0.35;
        vec3 base = mix(uFogColor * 0.65, mix(uSunColor * 0.58, uAccentColor * 0.3, 0.3), smoothstep(0.28, 0.88, n));
        gl_FragColor = vec4(mix(base, uFogColor, distFade), 1.0);
      }
    `,
  });

  // 3. Scanning Energy Barrier Shader
  const barrierMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uColor: { value: new THREE.Color(barrierHex) },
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
        float alpha = clamp(0.12 + topEdge * 0.58 + botEdge * 0.25 + scan * 0.07, 0.0, 0.78);
        gl_FragColor = vec4(uColor * (0.95 + topEdge * 0.55), alpha);
      }
    `,
  });

  return {
    buildingMat,
    floorMat,
    barrierMat,
    setTime: (t: number) => {
      timeUniform.value = t;
    },
  };
}
