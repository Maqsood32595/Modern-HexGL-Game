import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackSample } from '../contracts/simulation';

export function colored(geometry:T.BufferGeometry, color:number): T.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geometry !== g) geometry.dispose();
  const c = new T.Color(color);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(3*count);
  for (let i=0;i<count;i++) c.toArray(colors,3*i);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  return g;
}

export function markerBatch(parts:T.BufferGeometry[], count:number) {
  const geo = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const material = new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false});
  const mesh = new T.InstancedMesh(geo,material,count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const dummy = new T.Object3D(), basis = new T.Matrix4();
  const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3();
  return {
    mesh,
    place(i:number, s:TrackSample, offset:number, height:number, scale:number, yaw=0) {
      x.copy(s.binormal).negate();
      y.copy(s.normal);
      z.copy(s.tangent);
      dummy.position.copy(s.position).addScaledVector(x,-offset).addScaledVector(y,height);
      dummy.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z));
      dummy.rotateY(yaw);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    },
    show(n:number) {
      mesh.visible = n > 0;
      mesh.count = n;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geo.dispose(); material.dispose(); },
  };
}
