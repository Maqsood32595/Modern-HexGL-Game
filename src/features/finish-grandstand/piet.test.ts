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
      const mesh=makeGrandstand(id,d=>c.sample(d));
      expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
      expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      expect(mesh.boundingSphere!.radius).toBeLessThan(95);
      mesh.material.dispose();mesh.geometry.dispose();mesh.dispose();
    }
  }finally{kernel.dispose();}
});

it.each([1,2,3])('shows the full venue exactly once, on the last approach of a %i-lap race',async laps=>{
  const {kernel}=makeHeadlessKernel();
  try {
    await kernel.boot();
    const {commands,session,snapshots,events}=kernel;
    const snap=snapshots.current,scene=new T.Scene();
    const active=stand.mount({snap,scene,commands,session,sample:d=>snapshots.getTrackSampler()!(d),
      on:(k,f)=>events.on(k,f),emit:(k,m)=>events.emit(k,m),reducedMotion:()=>false,award:()=>{throw Error();}})!;
    commands.dispatch('app.startRace',{});
    snap.totalLaps=laps;
    active.frame();
    const mesh=scene.children[0] as T.InstancedMesh;
    expect(mesh.visible).toBe(false);
    snap.phase='RACING';
    const length=snap.trackLength;
    for(let lap=1;lap<=laps;lap++){
      snap.lap=lap;
      for(const before of [length,length-20,500,361,360,100,1]){
        snap.ship.distance=length*lap-before;
        active.frame();
        expect(mesh.visible).toBe(lap===laps && before<=360);
      }
    }
    snap.phase='PAUSED';active.frame();expect(mesh.visible).toBe(true);
    snap.ship.distance=length*laps+.2;
    snap.phase='RESULTS';active.frame();expect(mesh.visible).toBe(true);
    commands.dispatch('app.restartRace',{});
    active.frame();expect(mesh.visible).toBe(false);
    snap.endless=true;snap.phase='RACING';snap.lap=laps;snap.ship.distance=length*laps-10;
    for(const dodge of [false,true]){
      snap.rules.dodgeMode=dodge;
      active.frame();expect(mesh.visible).toBe(false);
    }
    active.dispose();expect(scene.children).toHaveLength(0);
  }finally{kernel.dispose();}
});
