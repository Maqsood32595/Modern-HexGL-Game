import type { Scene } from 'three';
import type { TypedEventBus } from './kernel';
import type { DifficultyTier, RaceSnapshot, TrackSample } from './simulation';

export interface CoinRates {
  finish: number;
  podium: readonly [number,number,number];
  clean: number;
  coinsPer20Pads: number;
  streak: number;
}

// Removing a switch restores the stock rule.
export const baseRules = () => ({
  pilot: undefined as undefined | ((track: RaceSnapshot['trackId'], slot:number)=>{
    name:string;lane:number;brake:number;bias:number;timing:number;reach:number;sprint:number;turnIn:number;
  }),
  landmarks: undefined as undefined | ((id:RaceSnapshot['trackId'],samples:TrackSample[])=>import('three').InstancedMesh),
  event: undefined as undefined | ((n:number,save:Readonly<import('./simulation').SaveData>,rules:{frontier:boolean})=>{trackId:RaceSnapshot['trackId'];laps:number;description?:string;place?:number}|undefined),
  parts:[] as readonly number[],
  ghostHull:undefined as undefined|((source:import('three').Object3D,material:import('three').Material)=>import('three').Object3D),
  fittings: undefined as undefined | ((id:RaceSnapshot['craftId'],levels:readonly number[],preview?:number)=>import('three').Mesh<import('three').BufferGeometry,import('three').MeshStandardMaterial>|undefined),
  hullName:undefined as string|undefined,
  solo:false,
  showcase:false,
  expandedFleet:false,
  frontier: false,
  damageLoss: undefined as undefined | ((s:RaceSnapshot,capacity:number)=>number),
  overdrive: 0,
  widen: undefined as undefined | ((cfg: import('../config/trackLayoutConfig').TrackConfigEntry) => import('../config/trackLayoutConfig').TrackConfigEntry['controlPoints']),
  coinRates: undefined as Readonly<Record<DifficultyTier,CoinRates>> | undefined,
  drift: true, drafting: true, steeringAssist: true, boostRegen: true,
  wallDamage: true, nearMiss: true, padBoost: true, padRepair: true, pace: 1,
  smoothContact: false, smoothTransitions: false,
  shipContact: false, shipSparks: false, dodgeMode: false, trafficDamage: 0, dodgePenalty: 0,
});
export type RaceRules = ReturnType<typeof baseRules>;
export interface FeatureContext {
  readonly session: import('./kernel').SessionService;
  readonly commands: import('./kernel').TypedCommandBus;
  readonly snap: RaceSnapshot;
  readonly scene?: Scene;
  readonly hud?: HTMLElement;
  readonly emit: TypedEventBus['emit'];
  readonly on: TypedEventBus['on'];
  readonly reducedMotion: () => boolean;
  readonly sample: (distance: number) => TrackSample;
  readonly award: (amount: number) => void;
}
export interface ActiveFeature {
  step?(dt: number): void;
  afterStep?(dt:number): void;
  resultsStep?(dt:number): void;
  frame?(dt: number): void;
  reset?(): void;
  dispose?(): void;
}
export interface GameFeature {
  configure?(rules: RaceRules, enabled: boolean): void;
  mount?(context: FeatureContext): ActiveFeature | void;
}
