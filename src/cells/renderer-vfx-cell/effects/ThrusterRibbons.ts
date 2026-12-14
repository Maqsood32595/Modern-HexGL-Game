import * as THREE from 'three';

class SingleRibbon {
  readonly mesh: THREE.Mesh;
  private readonly maxSegs = 28;
  private readonly positions: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private initialized = false;

  constructor(colorHex: number) {
    this.positions = new Float32Array(this.maxSegs * 2 * 3);
    const uvs = new Float32Array(this.maxSegs * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i < this.maxSegs; i++) {
      const t = i / (this.maxSegs - 1);
      uvs[i * 4] = 0;
      uvs[i * 4 + 1] = t;
      uvs[i * 4 + 2] = 1;
      uvs[i * 4 + 3] = t;
      if (i < this.maxSegs - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geo.setIndex(indices);

    this.mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  reset(x: number, y: number, z: number): void {
    for (let i = 0; i < this.maxSegs * 2; i++) {
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
    }
    this.initialized = true;
    this.posAttr.needsUpdate = true;
  }

  pushPoint(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, halfWidth: number): void {
    if (!this.initialized) {
      this.reset(cx, cy, cz);
      return;
    }
    // Shift vertices backwards along trail (zero allocation in-place copyWithin)
    this.positions.copyWithin(6, 0, (this.maxSegs - 1) * 6);
    this.positions[0] = cx - rx * halfWidth;
    this.positions[1] = cy - ry * halfWidth;
    this.positions[2] = cz - rz * halfWidth;
    this.positions[3] = cx + rx * halfWidth;
    this.positions[4] = cy + ry * halfWidth;
    this.positions[5] = cz + rz * halfWidth;
    this.posAttr.needsUpdate = true;
  }

  setBoosting(boosting: boolean): void {
    this.mat.opacity = boosting ? 0.68 : 0.28;
    this.mat.color.setHex(boosting ? 0x00f0ff : 0x38bdf8);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class ThrusterRibbons {
  readonly group = new THREE.Group();
  private readonly left = new SingleRibbon(0x00f0ff);
  private readonly right = new SingleRibbon(0x00f0ff);

  constructor() {
    this.group.add(this.left.mesh, this.right.mesh);
  }

  reset(): void {
    this.left.reset(0, -999, 0);
    this.right.reset(0, -999, 0);
  }

  update(
    shipPos: THREE.Vector3,
    rightVec: THREE.Vector3,
    fwdVec: THREE.Vector3,
    boosting: boolean,
    visible: boolean,
  ): void {
    this.group.visible = visible;
    if (!visible) return;
    this.left.setBoosting(boosting);
    this.right.setBoosting(boosting);
    const width = boosting ? 0.24 : 0.14;
    this.left.pushPoint(
      shipPos.x - rightVec.x * 1.95 - fwdVec.x * 1.9,
      shipPos.y - rightVec.y * 1.95 - fwdVec.y * 1.9,
      shipPos.z - rightVec.z * 1.95 - fwdVec.z * 1.9,
      rightVec.x,
      rightVec.y,
      rightVec.z,
      width,
    );
    this.right.pushPoint(
      shipPos.x + rightVec.x * 1.95 - fwdVec.x * 1.9,
      shipPos.y + rightVec.y * 1.95 - fwdVec.y * 1.9,
      shipPos.z + rightVec.z * 1.95 - fwdVec.z * 1.9,
      rightVec.x,
      rightVec.y,
      rightVec.z,
      width,
    );
  }

  dispose(): void {
    this.left.dispose();
    this.right.dispose();
  }
}
