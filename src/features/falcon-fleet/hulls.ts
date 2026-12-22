import type { CraftSpec } from '../../contracts/simulation';
export default [
  {id:'talon',name:'TALON',className:'INTERCEPTOR',glbUrl:'./assets/ships/talon.glb',primaryHex:0x15dba7,accentHex:0xbaff39,unlockCost:500,speedMult:1.11,accelMult:1.18,steerMult:1.18,shieldCapacity:122,description:'Twin forward blades turn quickly through tight bends.'},
  {id:'dart',name:'DART',className:'SPRINT CLASS',glbUrl:'./assets/ships/dart.glb',primaryHex:0xe23b56,accentHex:0xffb440,unlockCost:850,speedMult:1.17,accelMult:1.26,steerMult:1.25,shieldCapacity:140,description:'A narrow nose and twin engines help you accelerate out of bends.'},
  {id:'ray',name:'RAY',className:'APEX CLASS',glbUrl:'./assets/ships/ray.glb',primaryHex:0xad82ff,accentHex:0x48fffa,unlockCost:1800,speedMult:1.25,accelMult:1.35,steerMult:1.35,shieldCapacity:160,description:'Forward swept wings and wide twin drives give you extra speed and protection.'},
] satisfies CraftSpec[];
