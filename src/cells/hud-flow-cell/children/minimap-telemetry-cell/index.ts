import { getTrackConfig } from '../../../../config/trackLayoutConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { TrackId, TrackSample } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

interface MinimapProjection {
  pathD: string;
  pts: { x: number; y: number }[];
}

export class MinimapTelemetryChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private cachedTrackId: TrackId | null = null;
  private cachedProj: MinimapProjection = { pathD: '', pts: [] };
  private readonly tmpSample: TrackSample = {
    distance: 0,
    position: { x: 0, y: 0, z: 0 },
    tangent: { x: 0, y: 0, z: 1 },
    normal: { x: 0, y: 1, z: 0 },
    binormal: { x: 1, y: 0, z: 0 },
    curvature: 0,
    halfWidth: 13,
    bankAngle: 0,
  };

  init(context: CellContext): void {
    this.ctx = context;
  }

  private ensureProjection(): MinimapProjection {
    const snap = this.ctx.snapshots.current;
    if (this.cachedTrackId === snap.trackId && this.cachedProj.pts.length > 0) {
      return this.cachedProj;
    }
    const sampler = this.ctx.snapshots.getTrackSampler();
    if (!sampler || snap.trackLength <= 0) {
      return this.cachedProj;
    }

    const n = 72;
    const raw: { x: number; z: number }[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < n; i++) {
      const s = sampler((i / n) * snap.trackLength, this.tmpSample);
      raw.push({ x: s.position.x, z: s.position.z });
      if (s.position.x < minX) minX = s.position.x;
      if (s.position.x > maxX) maxX = s.position.x;
      if (s.position.z < minZ) minZ = s.position.z;
      if (s.position.z > maxZ) maxZ = s.position.z;
    }

    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min(60 / spanX, 46 / spanZ);
    const ox = (72 - spanX * scale) * 0.5;
    const oy = (56 - spanZ * scale) * 0.5;

    const pts = raw.map((p) => ({
      x: Number((ox + (p.x - minX) * scale).toFixed(1)),
      y: Number((oy + (p.z - minZ) * scale).toFixed(1)),
    }));

    const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + ' Z';
    this.cachedTrackId = snap.trackId;
    this.cachedProj = { pathD, pts };
    return this.cachedProj;
  }

  private sampleMinimapDot(distance: number, proj: MinimapProjection): { x: number; y: number } {
    const len = this.ctx.snapshots.current.trackLength || 1;
    const pts = proj.pts;
    if (pts.length === 0) return { x: 36, y: 28 };
    const frac = ((distance % len) + len) % len / len;
    const idx = Math.floor(frac * pts.length) % pts.length;
    return pts[idx]!;
  }

  syncMenuPreview(): void {
    const proj = this.ensureProjection();
    const pathEl = this.ctx.rootElement.querySelector('[data-testid="menu-minimap-path"]');
    if (pathEl && proj.pathD) {
      pathEl.setAttribute('d', proj.pathD);
      const start = proj.pts[0];
      const dotEl = this.ctx.rootElement.querySelector('[data-testid="menu-minimap-dot"]');
      if (dotEl && start) {
        dotEl.setAttribute('cx', String(start.x));
        dotEl.setAttribute('cy', String(start.y));
      }
    }
  }

  syncRaceDots(): void {
    const proj = this.ensureProjection();
    if (!proj.pathD) return;
    const snap = this.ctx.snapshots.current;

    const racePath = this.ctx.rootElement.querySelector('[data-testid="race-minimap-path"]');
    if (racePath && racePath.getAttribute('d') !== proj.pathD) {
      racePath.setAttribute('d', proj.pathD);
    }

    const playerDot = this.ctx.rootElement.querySelector('[data-testid="race-minimap-player"]');
    if (playerDot) {
      const dp = this.sampleMinimapDot(snap.ship.distance, proj);
      playerDot.setAttribute('cx', String(dp.x));
      playerDot.setAttribute('cy', String(dp.y));
    }

    for (let i = 0; i < snap.rivals.length; i++) {
      const el = this.ctx.rootElement.querySelector(`[data-testid="race-minimap-rival-${i}"]`);
      if (el) {
        const dr = this.sampleMinimapDot(snap.rivals[i]!.distance, proj);
        el.setAttribute('cx', String(dr.x));
        el.setAttribute('cy', String(dr.y));
      }
    }
  }

  syncFinishSubtitle(): void {
    const snap = this.ctx.snapshots.current;
    const cfg = getTrackConfig(snap.trackId);
    const subEl = this.ctx.rootElement.querySelector('[data-testid="res-subtitle"]');
    if (subEl) {
      subEl.textContent = snap.solo?cfg.name.toUpperCase()+' · TIME TRIAL':`${cfg.name.toUpperCase()} · ${snap.totalLaps} ${snap.totalLaps===1?'LAP':'LAPS'} · POS ${snap.position}/${snap.rivals.length + 1}`;
    }
  }
}
