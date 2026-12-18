import { GAMEPLAY_CONFIG, PHYSICS_CONFIG } from '../config/gameConfig';
import type { CraftSpec } from '../contracts/simulation';

// Display the installed level separately from the hull's own performance.
export const upgradePercent=(level:number)=>Math.round(30+70*Math.min(3,Math.max(0,level))/3);
export const thrustFactor=(level=0)=>1+level*.04;
export const speedFactor=(level=0)=>1+level*.018;
export const steeringFactor=(level=0)=>1+level*.045;
const tenths=(v:number)=>Math.round(v*10)/10;

export function upgradeValue(c:CraftSpec,slot:number,level:number){
  switch(slot){
    case 0:return tenths(c.accelMult*PHYSICS_CONFIG.normalAcceleration*thrustFactor(level));
    case 1:return Math.round(c.speedMult*PHYSICS_CONFIG.normalMaxSpeed*3.6*speedFactor(level));
    case 2:return tenths(c.steerMult*PHYSICS_CONFIG.maxLateralSpeed*steeringFactor(level));
    case 3:return tenths(1.1+level*.1);
    case 4:return tenths(PHYSICS_CONFIG.boostConsumptionPerSec*(1-level*.05));
    case 5:return 13+level*2;
    case 6:return level*6;
    case 7:return GAMEPLAY_CONFIG.repairPadRestoreAmount+level*3;
    default:throw Error('Unknown ship upgrade');
  }
}
