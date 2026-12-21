import {it,expect} from 'vitest';
import * as T from 'three';
import {makeHeadlessKernel} from '../../../tests/integration/memoryTwin';
import {circuits} from '../../config/trackLayoutConfig';
import stand,{makeGrandstand} from './index';

it('fits the grid on every track with one bounded instance buffer and no random input',async()=>{
  const {kernel}=makeHeadlessKernel();
  try {
    await kernel.boot();
    for(const {id} of circuits(kernel.snapshots.current.rules)){
      const c=kernel.snapshots.course!(id);
      const {mesh,baseCount,setBoard}=makeGrandstand(id,d=>c.sample(d));
      for(const lap of [1,2,3]){
        setBoard(lap,3);
        expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
        expect(mesh.count).toBeGreaterThan(baseCount);
      }
      expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      expect(mesh.boundingSphere!.radius).toBeLessThan(95);
      mesh.material.dispose();mesh.geometry.dispose();mesh.dispose();
    }
  }finally{kernel.dispose();}
});

it('shows the finish sign on the final lap, skips continuous modes and frees the scene',async()=>{
  const {kernel}=makeHeadlessKernel();
  try {
    await kernel.boot();
    const {commands,session,snapshots,events}=kernel;
    const snap=snapshots.current,scene=new T.Scene();
    const active=stand.mount({snap,scene,commands,session,sample:d=>snapshots.getTrackSampler()!(d),
      on:(k,f)=>events.on(k,f),emit:(k,m)=>events.emit(k,m),reducedMotion:()=>false,award:()=>{throw Error();}})!;
    commands.dispatch('app.startRace',{});
    active.frame();
    const mesh=scene.children[0] as T.InstancedMesh;
    expect(mesh.visible).toBe(true);
    const first=mesh.count;
    snap.ship.distance=500;active.frame();expect(mesh.visible).toBe(false);
    snap.lap=snap.totalLaps;snap.ship.distance=snap.trackLength*snap.totalLaps-32;
    active.frame();expect(mesh.visible).toBe(true);expect(mesh.count).not.toBe(first);
    snap.endless=true;active.frame();expect(mesh.visible).toBe(false);
    active.dispose();expect(scene.children).toHaveLength(0);
  }finally{kernel.dispose();}
});
