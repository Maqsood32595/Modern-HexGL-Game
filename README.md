# HexGL Evolution

An anti-gravity racer for Chrome, built with Three.js, WebGL 2, TypeScript and the Fractal Kernel architecture. Race three rivals for coins or fly solo through every circuit in Endless mode.

![The Evolution launch grid in Chrome](docs/screens/launch.png)

## Play locally

Use Node.js 22 and a recent Chrome with WebGL 2 enabled. From the project directory, run the following commands.

```sh
npm ci
npm run play
```

Open the local URL in Chrome if your default browser is different. Use `npm run build` followed by `npm run preview` to play the production build. For local play, the game uses a separate browser save key, `hexgl_evolution_save_v1`. Records are local to the browser and origin.

| Control | Action |
| --- | --- |
| Left / Right arrows | Choose a circuit before starting |
| Enter | Start from the menu |
| A / D or Left / Right | Steer. The ship accelerates automatically. |
| S or Down | Brake. Steer while braking above 162 km/h to drift and recharge boost. |
| Space | Spend boost |
| Esc or P | Pause or resume |
| M | Toggle sound |
| R | Restart while paused, after a crash or from results |

On touchscreens, hold a steering button and **Drift** or **Boost** together. Follow a rival closely to recharge in its slipstream. Watch for boost arrows and green repair pads. On sharper bends, steer into the curve to counter outward slip.

![Racing through Cityscape Reborn](docs/screens/racing.png)

## Race and Endless

**Start Race** runs three laps. Everyone uses the HEX MKI-F on a new save until the first finish. Finishing earns at least 300 coins with the default settings. Spend coins in **Garage** to unlock better ships. Preview them with the arrow keys or thumbnails, drag to rotate and scroll or pinch to zoom. Unlock and equip are separate actions.

| Ship | Coins | Normal top speed | Shield |
| --- | ---: | ---: | ---: |
| HEX MKI-F | Free | 360 km/h | 100 |
| Phantom X1 | 250 | 378 km/h | 110 |
| Vortex S2 | 500 | 400 km/h | 122 |
| Feisar | 850 | 421 km/h | 140 |
| Halo GT | 1,800 | 450 km/h | 160 |

Acceleration and steering response also improve at each tier. Earlier Spectre R3 purchases transfer to Feisar.

![The 3D garage and five unlockable tiers](docs/screens/garage.jpg)

**Endless** starts on the selected circuit. Fly one lap each of Cityscape Reborn, Fractal Warp Canyon, Orbital Ring and Edge Overdrive in that order, wrapping back to the first. The next scene loads at the line with no countdown. Zero shield never ends a run. Pause to return to the menu at any time.

In a regular race the top counters show the pads hit out of the pads available on each lap. In Endless the numbers keep climbing across all circuits. **Speed** counts speed pads, **Health** counts repair pads even at full shield and **Best** shows the highest speed pickup count. Each pad can count once per lap.

**Rankings → Endless** keeps one live row per attempt and the best eight runs, ranked by speed pickups with health pickups breaking ties. Regular race coins, best times and circuit rankings stay separate.

![Pickup counters during an Endless run](docs/screens/endless.jpg)

## Game features

Use **Settings → Game Features** from the main menu. Each switch is stored separately. Disabling the 3D garage restores still previews and suspends the other garage effects. Disabling race coins freezes earning and spending without affecting owned ships. Disabling upgrades gives all ships starter performance. A run keeps its rules through pauses.

**Wall sparks** controls the bursts and trails on rail contact. **Race particles** controls engine and repair effects independently. WebGL 2 is the default. **WebGPU preview** applies to the garage only, with automatic fallback to WebGL 2. Racing always uses WebGL 2.

## Branches

`main` contains the integrated game. Each top-level cell has a development branch that records its changes. Branches include the shared game as it stood when that work was integrated. New independently switchable cells also have dedicated branches.

| Branch | Scope |
| --- | --- |
| `slice/track-physics-cell` | Race director, spline sampling, checkpoints, damage and rivals |
| `slice/ship-controller-cell` | Steering, braking, drafting, boost and drift |
| `slice/renderer-vfx-cell` | Camera, environments, ships, effects and adaptive graphics |
| `slice/hud-flow-cell` | Launch grid, telemetry, garage, rankings and touch |
| `slice/audio-synth-cell` | Synthwave music, turbine, wind and handling audio |
| `slice/portal-sdk-cell` | Storage, progression persistence and portal recovery |
| `slice/kernel-switches` | Manifest switch definitions, dependencies and commands |
| `slice/slice-controls-cell` | Player settings panel |
| `slice/wall-sparks-cell` | Impact bursts and rail scrapes |
| `slice/pickup-counter-cell` | Per-lap and rolling pickup counts |
| `slice/endless-loop-cell` | Solo play and circuit transitions |
| `slice/endless-rankings-cell` | Live Endless rankings |
| `slice/piet` | In-memory testing and Chrome benchmarking |

[Architecture and source history](docs/ARCHITECTURE.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Verification

| Command | Coverage |
| --- | --- |
| `npm run validate` | Manifest hierarchy, ownership, pipeline references and import boundaries |
| `npm run typecheck` and `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit and integration tests |
| `npm run test:piet:ram` | Headless 120 Hz simulations, including 120 race replays, 32 Endless transitions and 1,000 interrupted launches |
| `npm run test:piet` | RAM tests plus isolated Chrome checks against an in-memory production bundle |
| `npm run build` then `npm run test:e2e` | Chrome gameplay, touch, settings, crash recovery and 30 restart cycles |
| `npm run budget` | Compressed transfer sizes for the existing production build |
| `npm run benchmark` | Two six-second 1280×720 Chrome samples at High and Low |

The [PIET test folder](tests/piet/README.md) lists simulation and browser coverage. Chrome tests use the installed Chrome channel. Set `$env:PIET_SOFTWARE = '1'` in PowerShell for the optional SwiftShader path. Software rendering can be substantially slower. The High preset can bypass post-processing during a race when sustained frame times exceed 21 ms. The benchmark reports observed frame rates and does not guarantee performance on other hardware.
