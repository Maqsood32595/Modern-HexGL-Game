# PIET regression suite

Run `npm run test:piet` from the repository root. The suite boots an isolated kernel for each simulation and launches installed Chrome against an in-memory Vite build on an ephemeral loopback port. It does not require the dev server or a player's browser profile.

- [Circuit replays](../integration/piet.test.ts) cover every combination of circuit, ship and class twice, plus 1,000 interrupted starts.
- [Garage](../integration/garage.test.ts) and [race lifecycle](../integration/raceLifecycle.test.ts) check coin and shield rules, the shared starter grid and subsequent races.
- [Circuit pickup accounting](circuitCounts.test.ts) checks all active circuits, timing, duplicate hits, last-edge pickup and restart. Chrome compares lap splits and race totals with the saved payout on Medium.
- [Challenge economy](../../src/features/earned-coins/piet.test.ts) drives three difficulty tiers, including contact with damage off, streaks, collection tolerances and persistence. [Coin geometry](../../src/features/coin-detail/piet.test.ts) decodes the compressed model in memory and verifies disposal after a setup change.
- [Crossing benchmark](browser/crossings.mjs) records the first four scene changes in both Endless modes. Run `npm run benchmark:crossings` and compare with `npm run benchmark:crossings -- --stock` on the same machine. Times cover the animation callback under accelerated frame timestamps. They exclude display latency and asynchronous GPU work.
- [Portal ZIPs](browser/portals.mjs) are built in memory and loaded in isolated Chrome contexts. Local responses replace the Bridge script. These checks cover startup, gameplay messages and the absence of ads on Basic Launch. Live SDK behavior requires a portal test.
- [Continuous collection](endless.test.ts) drives two full tours starting from each circuit, checks the real pad sweeps, full shields, duplicate events, zero shield, ranking order and menu recovery.
- [Switch isolation](switches.test.ts) tests each switch, its saved values, suspended dependencies, rule changes and malformed rankings.
- [Rail contact](railContact.test.ts) checks emission from each wall, direction, bounded pool reuse, expiry and disabling the effect.
- [Chrome feature tests](browser/features.mjs) use independent browser contexts. The circuit transition check accelerates frame timestamps while the kernel keeps its 120 Hz simulation step. Purchases use a private test save. The fallback test simulates a browser without WebGPU.
- [Feature tests](../../src/features) keep one `piet.test.ts` beside each removable implementation. The race tests compare center-line pressure on all three levels and a boosted all-pad route on Hard. Traffic tests exercise continuous contact, zero shield, repairs, clean passes and scene transitions. The Dodge penalty tests earn ten points, recontact the same ship, overtake it and cleanly pass the next one. They check the live score and persistent peak separately.
- [Removal checks](../../tools/checkFeatureRemoval.mjs) use a disposable copy under `.local`. Run `npm run test:removal -- ship-contact` for one feature or `npm run test:removal -- --all` for the original switch set. This check writes temporary files and is separate from the memory simulations.
- [Chrome harness](../../tools/piet_hexgl.mjs) checks asset loading, render budgets, layout in four viewports, preview controls, and the browser cases above.

Add new simulation checks as `*.test.ts` here. Add new Chrome cases under `browser/` and register them in the harness. Use `npm run test:piet:ram` for simulation checks alone. Use `npm run build` followed by `npm run test:e2e` for a second pass against the packaged files on disk.

## Slipvolt Racing

- Run `npm run test:piet` for fixed-step races and in-memory Chrome checks. Every installed hull races on every installed track at all three difficulties.
- Run `node tools/firstRace.mjs` for the first race download, the median and 95th percentile frame times and the list of downloaded models. Avoid other GPU workloads during timing.
- The mobile browser flow spends coins, unlocks a career event, reloads the game and starts a time trial against the saved ghost.
- Run `npm run test:removal -- --all` to check a disposable copy with all optional experiment folders removed.
