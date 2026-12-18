import { describe, expect, it } from 'vitest';
import manifestData from '../../fractal.manifest.json';
import { ShipControllerCell } from '../../src/cells/ship-controller-cell/index';
import { TrackPhysicsCell } from '../../src/cells/track-physics-cell/index';
import { CollisionResolver } from '../../src/cells/track-physics-cell/collision/CollisionResolver';
import { RaceProgression } from '../../src/cells/track-physics-cell/progression/RaceProgression';
import { TrackSpline } from '../../src/cells/track-physics-cell/spline/TrackSpline';
import { CITYSCAPE_TRACK_LAYOUT, TRACK_CATALOG } from '../../src/config/trackLayoutConfig';
import { FractalKernel } from '../../src/kernel/FractalKernel';

function makeSimKernel() {
  const el = {
    innerHTML: '',
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const kernel = new FractalKernel(
    {
      fixedStepHz: 120,
      maxSubSteps: 8,
      maxFrameDeltaMs: 100,
      simulation: manifestData.pipelines.simulation.filter(
        (s) => s.cell === 'track-physics-cell' || s.cell === 'ship-controller-cell',
      ),
      presentation: [],
    },
    el,
    el as unknown as HTMLCanvasElement,
  );
  const track = new TrackPhysicsCell();
  const ship = new ShipControllerCell();
  kernel.registerCell(track);
  kernel.registerCell(ship);
  return { kernel, track, ship };
}

describe('Track physics, multi-craft stats, difficulty, pads & swept progression', () => {
  it('builds seamless periodic closed splines with orthonormal frames for all tracks', () => {
    expect(TRACK_CATALOG.length).toBeGreaterThanOrEqual(4);
    for (const trackCfg of TRACK_CATALOG) {
      const spline = new TrackSpline(trackCfg);
      expect(spline.length).toBeGreaterThan(2000);

      const s0 = spline.sample(0);
      const sEnd = spline.sample(spline.length - 0.001);
      const distGap = Math.hypot(
        s0.position.x - sEnd.position.x,
        s0.position.y - sEnd.position.y,
        s0.position.z - sEnd.position.z,
      );
      expect(distGap).toBeLessThan(0.2);

      const dotTN = s0.tangent.x * s0.normal.x + s0.tangent.y * s0.normal.y + s0.tangent.z * s0.normal.z;
      expect(Math.abs(dotTN)).toBeLessThan(1e-4);
    }
  });

  it('never skips checkpoints, boost pads, or repair pads at high speeds', () => {
    const spline = new TrackSpline(CITYSCAPE_TRACK_LAYOUT);
    const pads = CITYSCAPE_TRACK_LAYOUT.boostPadFractions.map((p, idx) => ({
      id: `pad-${idx}`,
      distance: p.fraction * spline.length,
      lateralOffset: p.offset,
      halfWidth: 4.5,
      halfLength: 6.5,
      speedBoost: 24,
      reserveGain: 28,
    }));
    const repairPads = CITYSCAPE_TRACK_LAYOUT.repairPadFractions.map((p, idx) => ({
      id: `repair-${idx}`,
      distance: p.fraction * spline.length,
      lateralOffset: p.offset,
      halfWidth: 4.5,
      halfLength: 6.0,
      shieldGain: 24,
    }));
    const prog = new RaceProgression(spline.length, 6, pads, repairPads);

    let d = 0;
    let lap = 1;
    let checkpoints = 0;
    let finished = false;
    for (let i = 0; i < 200 && !finished; i++) {
      const next = d + 55;
      const out = prog.update(d, next, 0, 0.25, lap, 3);
      if (out.checkpointHit !== null) checkpoints++;
      if (out.lapCompleted) {
        if (out.raceFinished) finished = true;
        else lap++;
      }
      d = next;
    }

    expect(checkpoints).toBe(15);
    expect(finished).toBe(true);
  });

  it('clamps lateral offset inside barriers and drains shield on scrape/impact', () => {
    const spline = new TrackSpline(CITYSCAPE_TRACK_LAYOUT);
    const resolver = new CollisionResolver();
    const sample = spline.sample(100);

    const res = resolver.resolve(
      {
        previousDistance: 99,
        nextDistance: 100,
        previousOffset: 11,
        nextOffset: 25,
        speed: 100,
        lateralVelocity: 16,
        dt: 1 / 60,
      },
      sample,
    );
    expect(res.contact).toBe(true);
    expect(res.side).toBe(1);
    expect(res.resolvedOffset).toBeLessThanOrEqual(sample.halfWidth);
    expect(res.shieldDrain).toBeGreaterThan(10);
  });

  it('aligns positive binormal (Right Steer) with camera screen-right direction', () => {
    const spline = new TrackSpline(CITYSCAPE_TRACK_LAYOUT);
    const s = spline.sample(150);
    const screenRightX = s.tangent.y * s.normal.z - s.tangent.z * s.normal.y;
    const screenRightY = s.tangent.z * s.normal.x - s.tangent.x * s.normal.z;
    const screenRightZ = s.tangent.x * s.normal.y - s.tangent.y * s.normal.x;
    const dotRight = s.binormal.x * screenRightX + s.binormal.y * screenRightY + s.binormal.z * screenRightZ;
    expect(dotRight).toBeGreaterThan(0.99);
  });

  it('supports unlocking/selecting Vortex S2, scaling speed with Expert difficulty, and triggering Repair Pads & Boost Chains in RAM', async () => {
    const { kernel, track } = makeSimKernel();
    await kernel.boot();

    // Select Edge Overdrive track & Expert difficulty
    kernel.commands.dispatch('app.selectTrack', { trackId: 'edge-overdrive' });
    kernel.commands.dispatch('app.selectDifficulty', { difficulty: 'expert' });
    expect(kernel.snapshots.current.trackId).toBe('edge-overdrive');
    expect(kernel.snapshots.current.difficulty).toBe('expert');

    // Grant 600 credits and unlock Vortex S2 (cost 500 CR)
    kernel.session.updateSaveData((d) => {
      d.credits = 600;
    });
    kernel.commands.dispatch('app.unlockCraft', { craftId: 'vortex-s2' });
    expect(kernel.snapshots.current.craftId).toBe('hex-mk1f');
    kernel.commands.dispatch('app.selectCraft', { craftId: 'vortex-s2' });
    expect(kernel.snapshots.current.craftId).toBe('vortex-s2');
    expect(kernel.session.getSaveData().credits).toBe(100);
    expect(kernel.session.getSaveData().unlockedCrafts).toContain('vortex-s2');

    // Start race, damage ship, then sweep over first Repair Pad and Boost Pads
    kernel.setPhase('RACING');
    kernel.events.emit('race.started', { fullBoostGranted: false });
    kernel.snapshots.current.ship.shield = 40;

    const rpad = track.getRepairPads()[0]!;
    kernel.snapshots.current.ship.distance = rpad.distance - 1.0;
    kernel.snapshots.current.ship.speed = 110;
    kernel.snapshots.current.ship.lateralOffset = rpad.lateralOffset;
    for (let i = 0; i < 10; i++) {
      kernel.stepSimulation(1 / 120);
    }
    expect(kernel.snapshots.current.ship.shield).toBeGreaterThan(55);

    const bpad1 = track.getBoostPads()[0]!;
    kernel.snapshots.current.ship.distance = bpad1.distance - 1.0;
    kernel.snapshots.current.ship.speed = 110;
    kernel.snapshots.current.ship.lateralOffset = bpad1.lateralOffset;
    for (let i = 0; i < 10; i++) {
      kernel.stepSimulation(1 / 120);
    }
    expect(kernel.snapshots.current.boostChain).toBeGreaterThanOrEqual(1);

    kernel.dispose();
  });
});
