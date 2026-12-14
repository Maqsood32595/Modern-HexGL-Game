# Evolution architecture

## Starting point

The supplied HexGL-Fractal-Kernel directory was a TypeScript source snapshot without Git metadata. Its imported baseline is `aad9da0`. The separate [original HexGL checkout](https://github.com/BKcore/HexGL/tree/6addc95) had 58 commits through `6addc95`, including the audio conversion and licensing updates. Its older camera and controls informed the handling review. The panorama is from the supplied checkout's local assets folder. The three packaged GLBs come from the supplied modern snapshot. Spectre R3 uses a procedural hull.

The game uses the manifest and feature isolation approach of [Maqsood32595/fractal-kernel](https://github.com/Maqsood32595/fractal-kernel/tree/a2fd32e). The browser implementation has a typed bootstrap and an explicit pipeline. The separate Node/Express server is not a runtime dependency.

## Feature boundaries

[fractal.manifest.json](../fractal.manifest.json) describes six parents. Each cell has a manifest and a public entry. ChildKernel registers 15 children and 10 grandchildren. The build checks ownership, parent links and imports. Cross-cell work uses typed events, commands, shared contracts and snapshots.

1. The kernel advances the simulation at 120 Hz. It limits catch-up to 30 steps after a stalled frame.
2. The controller samples input. The track cell samples the spline and provides the collision resolver. The controller predicts motion, resolves it through that service during commit and writes the constrained result.
3. The track cell advances rivals, pads, lap times and progression. Its race director owns the countdown and transitions on pause, crash, repair and finish. It runs without a HUD.
4. The renderer interpolates between ship snapshots. The HUD renders telemetry and submits commands. The mixer updates engine, wind and music parameters.
5. The portal cell loads and saves progression. The leaderboard child records circuit finishes. PIET's headless race twin omits the portal, HUD, renderer and audio, so tests exercise the real simulation without browser saves.

## PIET

[The replay matrix](../tests/integration/piet.test.ts) runs 4 circuits × 4 craft × 3 difficulty tiers twice. A feedback controller steers against measured curvature. Tests compare sampled distance, shields, boost and position, plus the finish tick, score, credits and time. They also exercise repeated interrupted countdowns. This verifies repeatability under the same inputs. Human playtesting is still needed to judge difficulty.

[The browser twin](../tools/pietMemory.mjs) asks Vite to build with writes disabled. An ephemeral loopback HTTP server serves only the generated bundle and packaged assets from a map. Each Chrome check uses a fresh browser context. Test runners and Chrome may still create temporary files. The separate Playwright end-to-end suite uses the production build on disk and writes ignored screenshots.
