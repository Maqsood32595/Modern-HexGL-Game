export const SpeedLinesShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBoost: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uBoost;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      if (uBoost > 0.02) {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);
        float angle = atan(centered.y, centered.x);
        float streak = sin(angle * 36.0 + uTime * 20.0) * 0.5 + 0.5;
        float mask = smoothstep(0.42, 0.78, dist) * pow(streak, 8.0) * uBoost;
        col.rgb += vec3(0.14, 0.72, 1.0) * mask * 0.34;
      }
      gl_FragColor = col;
    }
  `,
};
