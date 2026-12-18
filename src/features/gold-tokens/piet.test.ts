import { Scene, InstancedMesh } from 'three';
import flying from './index';
import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { sliceIds } from '../../kernel/SliceSwitches';
import { circuitPads } from '../../shared/pickups';

it.each([true,false])('visible coins=%s: no hidden trail payments or duplicate pad coins', async enabled=>{
  await trial('gold-tokens',enabled,({kernel,trackCell})=>{
    const s=kernel.snapshots.current;
    const pads=circuitPads(s.trackId);
    const mid=(pads[0]!.fraction+ pads[1]!.fraction)*s.trackLength/2;
    s.ship.distance=mid-20;
    s.ship.speed=100;
    for(let i=0;i<60;i++)kernel.stepSimulation();
    expect(s.pickupCoins).toBe(0);
    const pad=trackCell.getBoostPads()[1]!;
    Object.assign(s.ship,{distance:pad.distance-.25,lateralOffset:pad.lateralOffset,speed:100});
    kernel.stepSimulation();
    expect(s.pickups.totalSpeed).toBe(1);
    const expected=sliceIds.includes('endless-payouts')?(s.rules.coinRates?1:5):0;
    expect(s.pickupCoins).toBe(expected);
    expect(kernel.session.getSaveData().credits).toBe(expected);
  },true);
});

it('renders reward markers in memory without issuing payments',async()=>{
  await trial('gold-tokens',true,({kernel})=>{
    const scene=new Scene();
    const {session,commands,events,snapshots}=kernel;
    const snap=snapshots.current;
    const view=flying.mount({
      scene,session,snap,commands,
      on:(key,fn)=>events.on(key,fn),emit:(key,data)=>events.emit(key,data),
      sample:d=>snapshots.getTrackSampler()!(d),reducedMotion:()=>true,
      award:()=>{throw Error('A visual marker must never mint coins');},
    })!;
    const coins=scene.getObjectByName('Flying coins') as InstancedMesh;
    expect(coins).toBeInstanceOf(InstancedMesh);
    snap.lap=snap.totalLaps;
    snap.ship.distance=snap.trackLength*snap.totalLaps-40;
    view.frame();
    expect(coins.count).toBe(3);
    snap.endless=true;
    snap.lap=1;
    snap.ship.distance=circuitPads(snap.trackId)[0]!.fraction*snap.trackLength-30;
    view.frame();
    expect(coins.visible).toBe(sliceIds.includes('endless-payouts'));
    snap.rules.dodgeMode=true;
    view.frame();
    expect(coins.visible).toBe(false);
    events.emit('pickup.paid',{amount:1,source:'dodge-payouts'});
    view.frame();
    expect(coins.count).toBe(1);
    snap.elapsedTimeSec+=1;
    view.frame();
    expect(coins.visible).toBe(false);
    expect(session.getSaveData().credits).toBe(0);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
