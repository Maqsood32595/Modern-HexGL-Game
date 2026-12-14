# HexGL Fractal — Architecture & Phase 0/1 Migration Plan

## 1. Phase 0 Verified Legacy Audit Summary (`D:\Games\HexGL-Fractal`)

From static audit output (`D:\Games\HexGL-AI-Audit\AUDIT_REPORT.md`):
- **Total legacy files:** 207 files (78 source files, 99 textures, 5 OGG audio files, 3 models, 35.78 MB total).
- **Package manager:** None (`package.json` absent); script tags loaded in `index.html`.
- **Legacy Three.js APIs detected:** `THREE.` global (`4,588` matches across legacy Three `r50dev`/`r53` + scripts), `THREE.Geometry` (93), `THREE.Face3` (81), `THREE.Face4` (71), `THREE.ParticleSystem` (29), `MeshFaceMaterial` (21), `gammaInput` (22), `THREE.JSONLoader` (17).
- **Monolith candidates:** `bkcore/hexgl/HexGL.js` (446 lines), `bkcore/hexgl/ShipControls.js` (806 lines), `bkcore/hexgl/tracks/Cityscape.js` (521 lines), `bkcore/threejs/Shaders.js` (950 lines).

## 2. Target Architecture: Fractal Kernel Cells

Strictly decoupled TypeScript ES modules built with Vite + Three.js (`r172+`), deterministic **120 Hz** spline-relative physics, procedural **138 BPM F#m** synthwave Web Audio engine, HTML/CSS HUD, and portal adapters (`Local`, `Playgama`, `CrazyGames`, `itch.io`):

1. `track-physics-cell` — Closed `TrackSpline`, arc-length lookup, parallel-transport track frames, wall collision + shield depletion, ordered checkpoints, 3-lap timer, boost pad triggers.
2. `ship-controller-cell` — Keyboard + Pointer capture mobile controls, 120 Hz integrator, progressive steering, banking roll, hover spring, boost reservoir, near-miss + combo tracker.
3. `renderer-vfx-cell` — Three.js `WebGLRenderer`, ACES Filmic + sRGB, adaptive pixel ratio/quality, procedural Cityscape Reborn track + instanced fractal towers + start/finish arch, GLB `HexMKI-F` ship visual + golden dawn skybox (`dawnclouds_equirect.jpg`), selective half-res bloom, dynamic FOV, boost speed lines shader, GPU particle pools, chase camera + micro-shake.
4. `audio-synth-cell` — Unlocked Web Audio `AudioContext`, 138 BPM lookahead sequencer (kick, snare, hats, bass, sub, arpeggio, pads, lead, stereo delay, reverb), adaptive intensity states, turbine/boost/scrape/impact/chimes procedural SFX.
5. `hud-flow-cell` — State machine (`BOOT -> LOADING -> MENU -> COUNTDOWN -> RACING -> PAUSED / CRASHED / FINISHED -> RESULTS -> RESTART`), instant zero-reload restart, responsive desktop + mobile pointer-capture touch layout.
6. `portal-sdk-cell` — Capability-detected adapters (`LocalAdapter`, `PlaygamaAdapter`, `CrazyGamesAdapter`, `ItchAdapter`), versioned storage, interstitial/rewarded ad lifecycle + single-grant reward ledger, independent pause reason coordinator.

## 3. Dependency Rule Enforced at Build Time

Cells never import across cell implementations (`tools/validateDependencies.mjs`). All inter-cell coordination flows through `FractalKernel` services (`EventBus`, `CommandBus`, `SnapshotBuffer`, `SessionStore`, `PauseCoordinator`, `ResourceScope`).
