import * as THREE from 'three';

export interface TrackPbrSet {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.Texture;
  dispose(): void;
}

// The deck relief is identical on every circuit. Reuse the immutable pixels
// while keeping per-track repeat and texture lifetimes independent.
let relief: Uint8Array<ArrayBuffer> | undefined;

export function createTrackPbrMaps(barrierHex: number, trackLength: number): TrackPbrSet {
  if (typeof document === 'undefined') {
    const fallbackTex = (rgba: [number, number, number, number]): THREE.DataTexture => {
      const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
      tex.needsUpdate = true;
      return tex;
    };
    const map = fallbackTex([20, 29, 46, 255]);
    const normalMap = fallbackTex([128, 128, 255, 255]);
    const roughnessMap = fallbackTex([80, 80, 80, 255]);
    return {
      map,
      normalMap,
      roughnessMap,
      dispose: () => {
        map.dispose();
        normalMap.dispose();
        roughnessMap.dispose();
      },
    };
  }

  const size = 512;
  const repeatT = Math.max(60, Math.round(trackLength / 26));

  // 1. Albedo Texture: smooth obsidian composite deck + bronze shoulders + crisp neon lane lines
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  actx.fillStyle = '#141d2e';
  actx.fillRect(0, 0, size, size);

  actx.fillStyle = '#182338';
  for (let y = 0; y < size; y += 64) {
    actx.fillRect(46, y + 2, size - 92, 60);
  }

  // Subtle mipmap-friendly panel lines (avoid high-contrast horizon speckles)
  actx.strokeStyle = '#101828';
  actx.lineWidth = 2;
  for (let y = 0; y < size; y += 128) {
    actx.beginPath();
    actx.moveTo(46, y);
    actx.lineTo(size - 46, y);
    actx.stroke();
  }
  for (const xPos of [128, 256, 384]) {
    actx.beginPath();
    actx.moveTo(xPos, 0);
    actx.lineTo(xPos, size);
    actx.stroke();
  }

  // Wear along the racing line and flush fasteners in the panel corners.
  for (let i = 0; i < 1850; i++) {
    actx.fillStyle = i % 2 ? '#d5e5ff10' : '#000a1826';
    actx.fillRect((i * 167.6) % size, (i * i * 2.27) % size, 0.75, 1 + i % 27);
  }
  for (const x of [52, 123, 133, 250, 262, 379, 389, 460]) {
    for (let y = 0; y < size; y += 128) {
      actx.fillStyle = '#0c1424';
      actx.fillRect(x, y + 4, 2, 4);
      actx.fillRect(x, y + 120, 2, 4);
    }
  }

  // Painted shoulder curbs
  actx.fillStyle = '#324775';
  actx.fillRect(10, 0, 26, size);
  actx.fillRect(size - 36, 0, 26, size);
  actx.fillStyle = '#97a2bf';
  for (let y = 0; y < size; y += 64) {
    actx.fillRect(10, y, 26, 3);
    actx.fillRect(size - 36, y, 26, 3);
  }

  for (let y = -24; y < size; y += 32) {
    for (const x of [10, size - 36]) {
      actx.beginPath();
      actx.moveTo(x, y); actx.lineTo(x + 26, y + 14);
      actx.lineTo(x + 26, y + 26); actx.lineTo(x, y + 12);
      actx.fill();
    }
  }

  // Neon barrier inner edge trim
  const col = new THREE.Color(barrierHex);
  const cssHex = `#${col.getHexString()}`;
  actx.fillStyle = cssHex;
  actx.fillRect(42, 0, 6, size);
  actx.fillRect(size - 48, 0, 6, size);

  // Dashed center lane guide strip
  actx.fillStyle = 'rgba(0, 240, 255, 0.72)';
  for (let y = 0; y < size; y += 64) {
    actx.fillRect(size / 2 - 4, y + 10, 8, 36);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, repeatT);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // 2. Roughness Map: glossy wet racing center + satin shoulders
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  const grad = rctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#858585');
  grad.addColorStop(0.15, '#525252');
  grad.addColorStop(0.5, '#636363');
  grad.addColorStop(0.85, '#525252');
  grad.addColorStop(1, '#858585');
  rctx.fillStyle = grad;
  rctx.fillRect(0, 0, size, size);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, repeatT);
  roughnessMap.anisotropy = 8;

  // 3. Mipmapped soft Sobel normal map (smooth slope eliminates grazing aliasing speckles)
  if (!relief) {
    const hMap = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let h = 0.75;
        if (y % 128 < 2 || x % 128 < 2) h = 0.58;
        if (x < 36 || x > size - 36) h = 0.88;
        hMap[y * size + x] = h;
      }
    }
    const normalBuf = new Uint8Array(size * size * 4);
    const strength = 0.9;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (hMap[y * size + xp]! - hMap[y * size + xm]!) * strength;
        const dy = (hMap[yp * size + x]! - hMap[ym * size + x]!) * strength;
        const len = Math.hypot(-dx, -dy, 1.0) || 1;
        const off = (y * size + x) * 4;
        normalBuf[off] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        normalBuf[off + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        normalBuf[off + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
        normalBuf[off + 3] = 255;
      }
    }
    relief = normalBuf;
  }
  const normalBuf = relief;
  const normalMap = new THREE.DataTexture(normalBuf, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(1, repeatT);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createBoostPadShaderMaterial(primaryHex: number, coreHex = 0x00f0ff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
      uCore: { value: new THREE.Color(coreHex) },
    },
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uCore;
      varying vec2 vUv;

      void main() {
        float cx = abs(vUv.x - 0.5) * 2.0;
        float chevronCoord = fract(vUv.y * 3.0 - cx * 0.85 - uTime * 3.6);
        float arrow = smoothstep(0.45, 0.58, chevronCoord) * smoothstep(0.92, 0.78, chevronCoord);
        float border = smoothstep(0.84, 0.96, cx) + smoothstep(0.92, 0.99, abs(vUv.y - 0.5) * 2.0);
        vec3 base = vec3(0.05, 0.09, 0.16);
        vec3 glow = mix(uColor, uCore, clamp(arrow, 0.0, 1.0)) * (arrow * 1.85 + border * 0.7);
        float alpha = clamp(0.65 + arrow * 0.35 + border * 0.35, 0.0, 1.0);
        gl_FragColor = vec4(base + glow, alpha);
      }
    `,
  });
}

export function createRepairPadShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x20e388) },
    },
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - 0.5;
        float ring = abs(length(p * vec2(1.0, 1.6)) - 0.28);
        float pulseRing = smoothstep(0.08, 0.015, ring) * (0.7 + 0.3 * sin(uTime * 5.0));
        float crossH = step(abs(p.y), 0.06) * step(abs(p.x), 0.18);
        float crossV = step(abs(p.x), 0.08) * step(abs(p.y), 0.14);
        float emblem = max(crossH, crossV);
        float cx = abs(p.x) * 2.0;
        float border = smoothstep(0.86, 0.97, cx) + smoothstep(0.9, 0.99, abs(p.y) * 2.0);
        vec3 col = vec3(0.04, 0.12, 0.09) + uColor * (emblem * 1.45 + pulseRing * 0.9 + border * 0.7);
        gl_FragColor = vec4(col, clamp(0.62 + emblem * 0.35 + border * 0.3, 0.0, 1.0));
      }
    `,
  });
}
