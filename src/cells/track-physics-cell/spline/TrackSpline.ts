import type { TrackSample, Vec3Like } from '../../../contracts/simulation';

export interface TrackControlPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width?: number;
}

export interface BoostPadDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly speedBoost: number;
  readonly reserveGain: number;
}

export interface RepairPadDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly shieldGain: number;
}

export interface TrackDefinition {
  readonly id: string;
  readonly name: string;
  readonly halfWidth: number;
  readonly controlPoints: readonly TrackControlPoint[];
  readonly boostPadFractions: readonly { fraction: number; offset: number }[];
  readonly repairPadFractions?: readonly { fraction: number; offset: number }[];
  readonly checkpointsCount: number;
}

interface FrameNode {
  s: number;
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  ny: number;
  nz: number;
  bx: number;
  by: number;
  bz: number;
  curvature: number;
  halfWidth: number;
  bankAngle: number;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function normalizeVec(x: number, y: number, z: number): Vec3Like {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

export class TrackSpline {
  readonly length: number;
  readonly halfWidth: number;
  private readonly nodes: FrameNode[] = [];

  constructor(def: TrackDefinition, samplesPerSegment = 32) {
    this.halfWidth = def.halfWidth;
    const pts = def.controlPoints;
    const segCount = pts.length;
    const rawCount = segCount * samplesPerSegment;

    const rawPos: Vec3Like[] = [];
    const rawWidth: number[] = [];
    const rawArc: number[] = [0];

    for (let i = 0; i < rawCount; i++) {
      const seg = Math.floor(i / samplesPerSegment);
      const t = (i % samplesPerSegment) / samplesPerSegment;
      const p0 = pts[(seg - 1 + segCount) % segCount]!;
      const p1 = pts[seg % segCount]!;
      const p2 = pts[(seg + 1) % segCount]!;
      const p3 = pts[(seg + 2) % segCount]!;
      const pos = {
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
      };
      rawPos.push(pos);
      const w1 = p1.width ?? def.halfWidth;
      const w2 = p2.width ?? def.halfWidth;
      rawWidth.push(w1 + (w2 - w1) * t);

      if (i > 0) {
        const prev = rawPos[i - 1]!;
        rawArc.push(rawArc[i - 1]! + Math.hypot(pos.x - prev.x, pos.y - prev.y, pos.z - prev.z));
      }
    }

    const closeSeg = Math.hypot(
      rawPos[0]!.x - rawPos[rawCount - 1]!.x,
      rawPos[0]!.y - rawPos[rawCount - 1]!.y,
      rawPos[0]!.z - rawPos[rawCount - 1]!.z,
    );
    const totalLength = rawArc[rawCount - 1]! + closeSeg;
    this.length = totalLength;

    // Resample uniformly by arc length for O(log N) binary lookup + exact periodic loop
    const uniformCount = 480;
    const stepLen = totalLength / uniformCount;
    const uniformPts: Vec3Like[] = [];
    const uniformWidths: number[] = [];

    let rawIdx = 0;
    for (let k = 0; k < uniformCount; k++) {
      const targetS = k * stepLen;
      while (rawIdx < rawCount - 1 && rawArc[rawIdx + 1]! < targetS) {
        rawIdx++;
      }
      const nextIdx = (rawIdx + 1) % rawCount;
      const s0 = rawArc[rawIdx]!;
      const s1 = nextIdx === 0 ? totalLength : rawArc[nextIdx]!;
      const alpha = s1 > s0 ? (targetS - s0) / (s1 - s0) : 0;
      const a = rawPos[rawIdx]!;
      const b = rawPos[nextIdx]!;
      uniformPts.push({
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        z: a.z + (b.z - a.z) * alpha,
      });
      uniformWidths.push(rawWidth[rawIdx]! + (rawWidth[nextIdx]! - rawWidth[rawIdx]!) * alpha);
    }

    for (let k = 0; k < uniformCount; k++) {
      const prev = uniformPts[(k - 1 + uniformCount) % uniformCount]!;
      const curr = uniformPts[k]!;
      const next = uniformPts[(k + 1) % uniformCount]!;
      const tan = normalizeVec(next.x - prev.x, next.y - prev.y, next.z - prev.z);

      // Compute horizontal signed curvature to bank outer edge up on turns
      const tPrev = normalizeVec(curr.x - prev.x, 0, curr.z - prev.z);
      const tNext = normalizeVec(next.x - curr.x, 0, next.z - curr.z);
      const crossY = tPrev.x * tNext.z - tPrev.z * tNext.x;
      const signedCurv = crossY / Math.max(0.5, stepLen);
      const bankAngle = Math.max(-0.26, Math.min(0.26, -signedCurv * 6.0));

      // Right-handed track frame: binormal = tangent x worldUp points SCREEN RIGHT
      const worldUp = { x: 0, y: 1, z: 0 };
      const flatBinorm = normalizeVec(
        tan.y * worldUp.z - tan.z * worldUp.y,
        tan.z * worldUp.x - tan.x * worldUp.z,
        tan.x * worldUp.y - tan.y * worldUp.x,
      );
      const flatNorm = normalizeVec(
        flatBinorm.y * tan.z - flatBinorm.z * tan.y,
        flatBinorm.z * tan.x - flatBinorm.x * tan.z,
        flatBinorm.x * tan.y - flatBinorm.y * tan.x,
      );

      const cosB = Math.cos(bankAngle);
      const sinB = Math.sin(bankAngle);
      const bx = flatBinorm.x * cosB + flatNorm.x * sinB;
      const by = flatBinorm.y * cosB + flatNorm.y * sinB;
      const bz = flatBinorm.z * cosB + flatNorm.z * sinB;
      const nx = flatNorm.x * cosB - flatBinorm.x * sinB;
      const ny = flatNorm.y * cosB - flatBinorm.y * sinB;
      const nz = flatNorm.z * cosB - flatBinorm.z * sinB;

      this.nodes.push({
        s: k * stepLen,
        px: curr.x,
        py: curr.y,
        pz: curr.z,
        tx: tan.x,
        ty: tan.y,
        tz: tan.z,
        nx,
        ny,
        nz,
        bx,
        by,
        bz,
        curvature: signedCurv,
        halfWidth: uniformWidths[k] ?? this.halfWidth,
        bankAngle,
      });
    }
  }

  sample(distance: number, out?: TrackSample): TrackSample {
    const wrapped = ((distance % this.length) + this.length) % this.length;
    const count = this.nodes.length;
    const fIdx = (wrapped / this.length) * count;
    const i0 = Math.floor(fIdx) % count;
    const i1 = (i0 + 1) % count;
    const alpha = fIdx - Math.floor(fIdx);

    const a = this.nodes[i0]!;
    const b = this.nodes[i1]!;
    const lerp = (u: number, v: number) => u + (v - u) * alpha;

    const tan = normalizeVec(lerp(a.tx, b.tx), lerp(a.ty, b.ty), lerp(a.tz, b.tz));
    const norm = normalizeVec(lerp(a.nx, b.nx), lerp(a.ny, b.ny), lerp(a.nz, b.nz));
    const bin = normalizeVec(lerp(a.bx, b.bx), lerp(a.by, b.by), lerp(a.bz, b.bz));

    const target = out ?? {
      distance: wrapped,
      position: { x: 0, y: 0, z: 0 },
      tangent: { x: 0, y: 0, z: 1 },
      normal: { x: 0, y: 1, z: 0 },
      binormal: { x: 1, y: 0, z: 0 },
      curvature: 0,
      halfWidth: this.halfWidth,
      bankAngle: 0,
    };

    target.distance = wrapped;
    target.position.x = lerp(a.px, b.px);
    target.position.y = lerp(a.py, b.py);
    target.position.z = lerp(a.pz, b.pz);
    target.tangent.x = tan.x;
    target.tangent.y = tan.y;
    target.tangent.z = tan.z;
    target.normal.x = norm.x;
    target.normal.y = norm.y;
    target.normal.z = norm.z;
    target.binormal.x = bin.x;
    target.binormal.y = bin.y;
    target.binormal.z = bin.z;
    target.curvature = lerp(a.curvature, b.curvature);
    target.halfWidth = lerp(a.halfWidth, b.halfWidth);
    target.bankAngle = lerp(a.bankAngle, b.bankAngle);
    return target;
  }
}
