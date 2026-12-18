import type { CraftSpec } from '../../contracts/simulation';
export default [
  {id:'talon',name:'TALON',className:'INTERCEPTOR',glbUrl:'./assets/ships/talon.glb',primaryHex:0x15dba7,accentHex:0xbaff39,unlockCost:2300,speedMult:1.28,accelMult:1.39,steerMult:1.4,shieldCapacity:166,description:'Twin forward blades turn quickly through tight bends.'},
  {id:'dart',name:'DART',className:'SPRINT CLASS',glbUrl:'./assets/ships/dart.glb',primaryHex:0xe23b56,accentHex:0xffb440,unlockCost:2950,speedMult:1.32,accelMult:1.45,steerMult:1.43,shieldCapacity:174,description:'A narrow nose and twin engines help you accelerate out of bends.'},
  {id:'ray',name:'RAY',className:'FLAGSHIP',glbUrl:'./assets/ships/ray.glb',primaryHex:0xad82ff,accentHex:0x48fffa,unlockCost:3750,speedMult:1.36,accelMult:1.49,steerMult:1.47,shieldCapacity:185,description:'Forward swept wings and wide twin drives give you the most speed and shield.'},
] satisfies CraftSpec[];
