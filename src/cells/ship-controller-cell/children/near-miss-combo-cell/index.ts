import { GAMEPLAY_CONFIG } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

export class NearMissComboChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private nearMissCooldown = 0;
  private nearMissLatch = false;

  stepCooldown(dt: number): void {
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
  }

  evaluate(
    contact: boolean,
    wallDistance: number,
    snap: RaceSnapshot,
    events: CellContext['events'],
  ): void {
    const ship = snap.ship;
    const isNearWall =
      !contact &&
      wallDistance <= GAMEPLAY_CONFIG.nearMissThresholdDist &&
      ship.speed > 75;

    ship.nearMissActive = isNearWall;
    if (isNearWall && !this.nearMissLatch && this.nearMissCooldown <= 0) {
      this.nearMissLatch = true;
      this.nearMissCooldown = GAMEPLAY_CONFIG.nearMissCooldownSec;
      ship.combo++;
      snap.nearMissCount++;
      const points = GAMEPLAY_CONFIG.nearMissBasePoints * ship.combo;
      snap.score += points;
      events.emit('combo.changed', { combo: ship.combo });
      events.emit('ship.nearMiss', {
        combo: ship.combo,
        points,
        wallDistance,
      });
    } else if (!isNearWall && wallDistance > GAMEPLAY_CONFIG.nearMissThresholdDist + 0.6) {
      this.nearMissLatch = false;
    }

    if (contact && ship.combo > 0) {
      ship.combo = 0;
      events.emit('combo.changed', { combo: 0 });
    }
  }

  resetRun(): void {
    this.nearMissCooldown = 0;
    this.nearMissLatch = false;
  }
}
