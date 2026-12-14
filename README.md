# HexGL Evolution

A three-lap anti-gravity racer for Chrome, built with Three.js, WebGL 2, TypeScript and the Fractal Kernel architecture. Choose one of four circuits, race three rivals and earn credits to unlock faster or more agile craft.

![The Evolution launch grid in Chrome](docs/screens/launch.png)

## Play locally

Use Node.js 22 and a recent Chrome with WebGL 2 enabled. From the project directory, run the following commands.

```sh
npm ci
npm run play
```

Open the local URL in Chrome if your default browser is different. Use `npm run build` followed by `npm run preview` to play the production build. The game uses a separate browser save key, `hexgl_evolution_save_v1`. Records are local to the browser and origin.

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

## Branches

`main` contains the integrated game. Each top-level cell has a development branch that records its changes. Branches include the shared game as it stood when that work was integrated. Nested features belong to their parent branch.

| Branch | Scope |
| --- | --- |
| `slice/track-physics-cell` | Race director, spline sampling, checkpoints, damage and rivals |
| `slice/ship-controller-cell` | Steering, braking, drafting, boost and drift |
| `slice/renderer-vfx-cell` | Camera, environments, ships, effects and adaptive graphics |
| `slice/hud-flow-cell` | Launch grid, telemetry, garage, rankings and touch |
| `slice/audio-synth-cell` | Synthwave music, turbine, wind and handling audio |
| `slice/portal-sdk-cell` | Storage, progression persistence and portal recovery |
| `slice/piet` | In-memory testing and Chrome benchmarking |

[Architecture and source history](docs/ARCHITECTURE.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Verification

| Command | Coverage |
| --- | --- |
| `npm run validate` | Manifest hierarchy, ownership, pipeline references and import boundaries |
| `npm run typecheck` and `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit and integration tests |
| `npm run test:piet:ram` | Headless 120 Hz simulations, including 96 races and 1,000 interrupted launches |
| `npm run test:piet` | RAM tests plus isolated Chrome checks against an in-memory production bundle |
| `npm run build` then `npm run test:e2e` | Chrome gameplay, touch, settings, crash recovery and 30 restart cycles |
| `npm run budget` | Compressed transfer sizes for the existing production build |
| `npm run benchmark` | Two six-second 1280×720 Chrome samples at High and Low |

Chrome tests use the installed Chrome channel. Set `$env:PIET_SOFTWARE = '1'` in PowerShell for the optional SwiftShader path. Software rendering can be substantially slower. The High preset can bypass post-processing during a race when sustained frame times exceed 21 ms. The benchmark reports observed frame rates and does not guarantee performance on other hardware.
