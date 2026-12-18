# Slipvolt Racing

An anti-gravity racer for Chrome, built with Three.js, WebGL 2, TypeScript and the Fractal Kernel architecture. Race three rivals for coins, collect pickups across eight circuits, or chase a clean-pass record in endless traffic.

![The opening grid in Chrome](docs/screens/launch.png)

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

**Start Race** runs three laps. Select **Class** on the launch grid to cycle through Easy, Medium and Hard. Competitive pilots react to your recent pace, look for passing lanes and spend finite boost. Their speed, acceleration and energy recovery vary by difficulty. Ship contact slows both craft and throws sparks from the impact point.

Everyone uses the HEX MKI-F on a new save until the first finish. Spend coins in **Garage** to unlock better ships. Preview them with the arrow keys or thumbnails, drag to rotate and scroll or pinch to zoom. Unlock and equip are separate actions.

| Ship | Coins | Easy cruising speed | Shield |
| --- | ---: | ---: | ---: |
| HEX MKI-F | Free | 360 km/h | 100 |
| Phantom X1 | 250 | 378 km/h | 110 |
| Vortex S2 | 500 | 400 km/h | 122 |
| Feisar | 850 | 421 km/h | 140 |
| Halo GT | 1,800 | 450 km/h | 160 |
| Talon | 2,300 | 461 km/h | 166 |
| Dart | 2,950 | 475 km/h | 174 |
| Ray | 3,750 | 490 km/h | 185 |

The speeds above use factory settings. Feisar retains its original save slot and purchases. Open **Workshop** to upgrade the equipped ship. Thrusters, engine, fins, pad amplifier, boost tank, slipstream, hull armour and repair kit each have three levels. Each part costs 55, 140 and 310 coins for successive levels. Switching off the Workshop restores factory tuning and preserves purchases.

**Career** has four cups of ten events. Finish to unlock the next race. Each event awards one star for finishing, one for placing and one for the listed driving goal. Your best result stays on the card. Shorter races pay a proportional finish bonus.

**Time trial** starts a solo lap. Your fastest run on each track and difficulty supplies a ghost for the next attempt. The ghost uses your current hull and cannot collide. Career and solo times stay separate from the three-lap rankings.

**Damage affects speed** makes rival contact drain shield once per impact. Rail scrapes still drain shield while you stay against the wall. At half shield, top speed falls by 7% on Easy, 11% on Medium and 15% on Hard. Acceleration drops by 10.5%, 16.5% and 22.5% respectively. Green repair pads restore shield and engine output. Steering remains responsive. Endless Collection and Dodge retain their existing scoring and damage rules.

**Player name** in General settings also sets your callsign in Rankings. The 3D garage and race show the name on ships four through eight. Clearing the field or switching off **Player name on hull** restores the Slipvolt Racing lettering. Rivals, parked craft and static thumbnails keep the team colours.

To rebuild the four new hulls and the five team previews with installed Chrome, run `node tools/buildFleet.mjs` and then `node tools/fleet/preview.mjs`. The original four GLBs remain unchanged.

**Overdrive** charges as you draft, drift, pass cleanly or take speed pads. A full charge gives two seconds of free boost. A wall or ship impact clears the charge.

![The 3D garage with all eight ships](docs/screens/garage.jpg)

**Endless** starts on the selected circuit. The full tour runs through Cityscape Reborn, Fractal Warp Canyon, Orbital Ring, Edge Overdrive, Tideway, Ion Glacier, Solar Forge and Zenith Spire. It then repeats. Switch off **Frontier circuits** for the original four. **Smooth scene changes** keeps the current scene and one upcoming scene in memory. Zero shield never ends a run. Pause to return to the menu at any time.

In a regular race the top counters show the pads hit out of the pads available on each lap. **Circuit pickup totals** adds a running race total and counts misses once you pass each pad. The finish report splits the results by lap. Misses cost the benefit of the pad with no score or clock penalty. In Endless the numbers keep climbing across all circuits. **Speed** counts speed pads, **Health** counts repair pads even at full shield and **Best** shows the highest speed pickup count. Each pad can count once per lap.

**Rankings → Endless** keeps one live row per attempt and the best eight runs, ranked by speed pickups with health pickups breaking ties. Regular race coins, best times and circuit rankings stay separate.

![Pickup counters during an Endless run](docs/screens/endless.jpg)

### Dodge traffic

Open **Settings → Game Features → Endless** and enable **Dodge traffic**. The Endless launch button changes to **Dodge**. **Score** and **Best** replace the pickup counts. A clean pass earns one point. **Dodge score penalty** starts enabled. The first touch of each ship costs one point, down to zero. That ship can never earn a point, even if you pull away and pass it later. Hitting a ship at 10 points leaves you at 9. Passing that same ship leaves you at 9. A clean pass of another ship returns you to 10.

Turn off **Dodge score penalty** for a simple count of clean passes. **Dodge shield damage** is independent and removes 10–20 shield points per ship depending on closing speed, capped at the shield available. Green repair pads still work and the run continues at zero shield. Neither penalty applies to regular races or Endless Collection.

Use **Rankings → Dodges** to see the top eight local attempts by the highest score reached in each run. A collision never erases a personal best. Switch Dodge traffic off to return to the pickup board. Pickup effects and enabled coin rewards still work in Dodge.

## Game features

For local playtests, turn on **Playtest counters** under **Settings → Game Features**. Open **General** to see runs by mode, first pickups, 30 seconds reached, finishes, crashes, retries and ship purchases. Counters are separate per setup on the current browser and off by default. They count runs, so they cannot tell you how many unique players returned. The game sends no playtest events to a server.

Use **Settings → Game Features** from the main menu. Each switch is stored separately. Disabling the 3D garage restores still previews and suspends the other garage effects. Disabling race coins freezes earning and spending without affecting owned ships. Disabling upgrades gives all ships starter performance. A run keeps its rules through pauses.

Use **Setup A** and **Setup B** to store two combinations. Reset affects the current setup and can be undone before the next change. The setups share your ships, credits and records. Difficulty is selected separately.

**Challenge economy** is on in both setups under **Rewards**. Finish pay and clean laps bank when a circuit race ends. Touching a ship or wall disqualifies that lap from the clean bonus even if wall damage is off. Prices and previously banked coins stay the same.

| Class | Finish | Podium bonus 1st / 2nd / 3rd | Clean lap | Speed / health pad | Five in a row | Flying coin reach |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| Easy | 12 | 15 / 8 / 4 | 4 | 1 / 1 | 2 | 2.15 m |
| Medium | 16 | 20 / 11 / 6 | 6 | 2 / 1 | 3 | 1.90 m |
| Hard | 20 | 25 / 14 / 8 | 8 | 2 / 2 | 4 | 1.65 m |

Setup A starts with finish rewards only. A perfect three-lap win pays 39, 54 or 69, so the first 250-coin upgrade takes at least seven, five or four such wins. Turning off **Challenge economy** restores the original higher rates, including a base finish of 300 on Easy.

- Setup B enables **Race pickup coins**, **Endless pickup coins**, **Five in a row** for streaks of five speed pads, and **Flying coins**. Each of the three trails per lap has three coins worth one each. These rewards bank immediately. **Minted coins** gives the flying coins a metallic finish and a raised emblem.
- **Rising speed** increases the Endless speed limit by 3% per circuit to a maximum of 18% above the initial limit.
- Both setups start with **Floating markers** and **Approach guide** on. The guide calls out a lane at 150 metres and extends the warning distance at extreme speeds. It hides during Dodge.

**Smooth impacts** limits the sideways movement per simulation tick and smooths the chase camera and rival motion. **Wall sparks** controls the bursts and trails on rail contact. **Race particles** controls engine and repair effects independently. WebGL 2 is the default. **WebGPU preview** applies to the garage only, with automatic fallback to WebGL 2. Racing always uses WebGL 2.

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
| `slice/playstyle-support` | Shared pickup geometry and PIET fixtures |
| `slice/dodge-scoring` | Current score, best per run, collision feedback and rankings |
| `slice/race-interactions` | Rival plans, collision effects and separate rankings |
| `slice/circuit-counts` | Pad boundaries, completed laps and missed pickups |
| `slice/portal-budgets` | Packaging, distribution budgets and ZIP tests |
| `slice/piet-playstyles` | Switch, browser and removal checks |
| `slice/webgl-racer` | Restore the original Feisar model in slot four |
| `slice/racing-liveries` | New hulls for ships five to eight and garage preview tools |
| `slice/pilot-name` | Share the rankings name with the active ship |
| `slice/race-damage` | Shield loss, speed penalties and repair feedback |
| `slice/<feature-id>` | One branch for each folder under [src/features](src/features) |

### Remove one experiment

Each optional feature branch adds one folder containing its manifest, implementation and PIET tests. Deleting a remote branch leaves merged code in `main`. Use the switch for a quick comparison. To test permanent removal, run `npm run test:removal -- dodge-traffic` or substitute another folder name. The command builds a disposable copy, checks the manifests and imports, runs TypeScript and the remaining tests, and builds a fresh bundle. Use `--all` to omit all optional folders together.

For permanent removal, delete only the selected folder under `src/features` on a new branch, rerun verification and merge the change. Removed switches are ignored when saves load. The original 13 switches belong to core cells and do not use the folder removal procedure.

[Architecture and source history](docs/ARCHITECTURE.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Portal test builds

Run `npm run package:portals` to build and measure the game, then generate two local ZIPs. The build checks the root entry, allowed filenames, a 1,500 file ceiling, a 5 MB compressed transfer budget and an 18 MB unpacked project budget. The game, model and font notices ship inside each archive.

- `.local/slipvolt-racing-crazygames-basic.zip` uses the [CrazyGames Basic Launch](https://docs.crazygames.com/resources/basic-launch-metrics/) path with no ads or SDK script. Its full unpacked size is checked against the [mobile homepage size target](https://docs.crazygames.com/requirements/technical/).
- `.local/slipvolt-racing-playgama.zip` loads the [Playgama Bridge](https://github.com/Playgama/bridge) CDN script before startup and includes a configuration for both orientations. See the [Playgama requirements](https://wiki.playgama.com/playgama/game-requirements/technical-requirements).

The ZIP checks run offline with a local Bridge substitute. Before publishing, verify the portal configuration, cloud storage, ads, pause and audio on the actual platform and review the redistribution terms for the supplied assets. Packaging does not submit anything.

## Verification

Run `node tools/firstRace.mjs` for a fresh Chrome launch at desktop and phone viewport sizes. It sums the response bodies requested through the first race and checks the estimated transfer using gzip against a 2,000,000-byte target. This excludes portal SDKs. The frame sample is a local measurement, so check physical phones separately.

| Command | Coverage |
| --- | --- |
| `npm run validate` | Manifest hierarchy, ownership, pipeline references and import boundaries |
| `npm run typecheck` and `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit and integration tests |
| `npm run test:piet:ram` | Headless 120 Hz simulations, including 120 race replays, 32 Endless transitions and 1,000 interrupted launches |
| `npm run test:piet` | RAM tests plus isolated Chrome checks against an in-memory production bundle |
| `npm run build` then `npm run test:e2e` | Chrome gameplay, touch, settings, crash recovery and 30 restart cycles |
| `npm run package:portals` | Generate and inspect both ZIP files |
| `npm run budget` | Compressed transfer sizes for the existing production build |
| `npm run benchmark` | Two six-second 1280×720 Chrome samples at High and Low |

The [PIET test folder](tests/piet/README.md) lists simulation and browser coverage. Chrome tests use the installed Chrome channel. Set `$env:PIET_SOFTWARE = '1'` in PowerShell for the optional SwiftShader path. Software rendering can be substantially slower. The High preset can bypass post-processing during a race when sustained frame times exceed 21 ms. The benchmark reports observed frame rates and does not guarantee performance on other hardware.
