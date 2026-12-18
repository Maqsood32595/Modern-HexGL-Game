import type { GameFeature } from '../../contracts/feature';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';
import type { TrackId } from '../../contracts/simulation';

const roster=[
  {name:'Kite', lane:-5.6, brake:2,bias:-1,timing:.2, reach:90,sprint:2,turnIn:3.2},
  {name:'Juno', lane:5.6, brake:5,bias:0,timing:.8, reach:65,sprint:3.2,turnIn:1.2},
  {name:'Ash', lane:0, brake:4,bias:-2,timing:.05, reach:150,sprint:1.6,turnIn:2},
  {name:'Mica', lane:-4.8, brake:1,bias:-2,timing:.55, reach:80,sprint:2.6,turnIn:4},
  {name:'Vega', lane:4.8, brake:6,bias:1,timing:1, reach:110,sprint:3.6,turnIn:.6},
  {name:'Flux', lane:0, brake:3,bias:-1,timing:.3, reach:140,sprint:2.2,turnIn:2.5},
];
const rotation=new Map(TRACK_CATALOG.map(({id},i)=>[id,2*i]));
export const pilot=(track:TrackId,i:number)=>roster[((rotation.get(track)??0)+i)%roster.length]!;
export default {
  configure(rules,enabled){ if(enabled) rules.pilot=pilot; },
} satisfies GameFeature;
