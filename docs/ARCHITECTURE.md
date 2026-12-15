# Evolution architecture

## Starting point

The supplied HexGL-Fractal-Kernel directory was a TypeScript source snapshot without Git metadata. Its imported baseline is `aad9da0`. The separate [original HexGL checkout](https://github.com/BKcore/HexGL/tree/6addc95) had 58 commits through `6addc95`, including the audio conversion and licensing updates. Its older camera and controls informed the handling review. The panorama is from the supplied checkout's local assets folder. Three GLBs come from the modern snapshot. The fleet builder converts the original Feisar mesh and creates Halo GT. Run `node tools/buildFleet.mjs ../HexGL-Fractal` to rebuild both GLBs with the supplied checkout.

The game uses the manifest and feature isolation approach of [Maqsood32595/fractal-kernel](https://github.com/Maqsood32595/fractal-kernel/tree/a2fd32e). The browser implementation has a typed bootstrap and an explicit pipeline. The separate Node/Express server is not a runtime dependency.

## Feature boundaries

[fractal.manifest.json](../fractal.manifest.json) describes six parents. Each cell has a manifest and a public entry. ChildKernel registers 21 children and 10 grandchildren. The build checks ownership, parent links and imports. Cross-cell work uses typed events, commands, shared contracts and snapshots.

1. The kernel advances the simulation at 120 Hz. It limits catch-up to 30 steps after a stalled frame.
2. The controller samples input. The track cell samples the spline and provides the collision resolver. The controller predicts motion, resolves it through that service during commit and writes the constrained result.
3. The track cell advances rivals, pads, lap times and progression. Its race director owns the countdown and transitions on pause, crash, repair and finish. It runs without a HUD.
4. The renderer interpolates between ship snapshots. The HUD renders telemetry and submits commands. The mixer updates engine, wind and music parameters.
5. The portal cell loads and saves progression. The leaderboard child records circuit finishes. PIET's headless race twin omits the portal, HUD, renderer and audio, so tests exercise the real simulation without browser saves.

## Player switches and continuous play

Each entry under `slices` in the root manifest names a registered owner, default, UI copy and optional prerequisite. Validation checks ownership and dependency cycles. The typed `app.setSlice` command only accepts menu changes. Dependencies preserve suspended preferences, and `slice.changed` triggers a save. The runtime switches control optional behavior inside cells. The core simulation and save services remain mounted.

The [feature host](../src/kernel/FeatureHost.ts) discovers optional folders through Vite globs. Each manifest declares the Settings group, label, default, optional Setup B preference and optional prerequisite. A menu change disposes existing feature instances and subscriptions and builds the selected set again. Only the active setup supplies race rules. On each physics tick, features can prepare pilot plans before track progression and resolve contact afterward. Frame callbacks only draw effects and update the HUD.

The three labels Easy, Medium and Hard retain the stored IDs `normal`, `hard` and `expert`. Competitive pilots set bounded acceleration, lane and speed targets. Physical interaction separates the hulls and applies a relative-speed penalty. Traffic counts a clean pass once the player is six metres ahead. A touched ship is ineligible for a point even when physical nudges are off. The first hit marks the traffic object for its entire lifetime. The score penalty deducts one point down to zero, independently of shield damage. The raw clean-pass count and live score are separate. The saved `dodges` field keeps the peak score for each attempt, preserving old records. The live Dodge row and pickup row use separate tables.

The pickup counter listens to real pad events and deduplicates by pad ID until the lap changes. The Endless loop cell carries the current and previous distance across the line into the next spline. The track cell emits one `track.ready` to select the scene and refresh the map. Smooth scene changes caches one spline and scene per track and prepares the next circuits during the countdown. A quality change invalidates the old scene set. Returning to the menu releases inactive scenes. Distance is rebased for interpolation at the line and the chase camera retains its field of view. The optional transfer tunnel builds one indexed mesh along the banked track at each crossing. No new race starts at a crossing. The rankings cell updates the current attempt on pickup or circuit change. The portal writes snapshots in order. The leaderboard compares speed pickups first, then health. Normal races display lap counts with a denominator, while Endless displays cumulative counts.

The wall sparks renderer uses a pool of 192 instanced quads. The circuit frame places particles on the rail that was struck. Their world velocities inherit forward motion, point away from that wall and fall under gravity. A shader projects the streaks relative to the moving camera and fades the embers as they cool. Ship impacts use the same pool with a separate switch and place the burst at the midpoint of the colliding hulls. A track change clears the pool.

## Pickup models and progression

Rebuild the original coin with the following commands from the project root. The optimizer is a development tool. The game uses the same Meshopt decoder as the ships.

```sh
node src/features/coin-detail/build.mjs
npx --yes @gltf-transform/cli@4.5.1 meshopt .local/coin.gltf src/features/coin-detail/coin.glb
```

The reward slice creates one instanced batch for its trails. The detail slice can replace its mesh data and material once the GLB is decoded. The original geometry stays available on failure. Changes to visuals never award coins. The Challenge economy switch supplies the optional per-difficulty rates used by the track, pad, streak and trail logic. If that folder is absent the original payouts apply.

## PIET

[The replay matrix](../tests/integration/piet.test.ts) runs 4 circuits × 5 craft × 3 difficulty tiers twice. A feedback controller steers against measured curvature. Tests compare sampled distance, shields, boost and position, plus the finish tick, score, credits and time. They also exercise repeated interrupted countdowns. This verifies repeatability under the same inputs. Human playtesting is still needed to judge difficulty.

The [permanent PIET suite](../tests/piet/README.md) also drives two complete tours from each starting circuit, checks the switches, and exercises purchases and Endless mode in Chrome.

[The browser twin](../tools/pietMemory.mjs) asks Vite to build with writes disabled. An ephemeral loopback HTTP server serves only the generated bundle and packaged assets from a map. Each Chrome check uses a fresh browser context. Test runners and Chrome may still create temporary files. The separate Playwright end-to-end suite uses the production build on disk and writes ignored screenshots.
