import type { GameFeature, FeatureContext } from '../../contracts/feature';
import type { TrackId, TrackSample } from '../../contracts/simulation';
import { getTrackConfig } from '../../config/trackLayoutConfig';
import * as T from 'three';

const navy=0x0a1222, steel=0x405471, pearl=0xe9f6ff, gold=0xffc443;
const finish = [
  ['1111','1000','1110','1000','1000'], ['111','010','010','010','111'],
  ['10001','11001','10101','10011','10001'], ['111','010','010','010','111'],
  ['1111','1000','1111','0001','1111'], ['1001','1001','1111','1001','1001'],
];

const lapText = [
  ['100','100','100','100','111'], ['010','101','111','101','101'], ['110','101','110','100','100'],
];
const digits = [
  ['010','110','010','010','111'], ['111','001','111','100','111'], ['111','001','111','001','111'],
];
const slash = ['001','001','010','100','100'];

// One draw call for both stands, the start line, the crowd and the overhead board.
// All offsets follow the local road bank, including on the approach to a curved grid.
export function makeGrandstand(id:TrackId, sample: FeatureContext['sample']) {
  const {barrierHex:light, boostHex:accent}=getTrackConfig(id);
  const geo=new T.BoxGeometry();
  const normals=geo.getAttribute('normal');
  const shades=new T.BufferAttribute(new Float32Array(normals.count*3),3);
  for(let i=0;i<normals.count;i++){
    const value=normals.getY(i)>0 ? 1 : normals.getY(i)<0 ? .45 : Math.abs(normals.getX(i))>.5 ? .74 : .94;
    shades.setXYZ(i,value,value,value);
  }
  geo.setAttribute('color',shades);
  const mesh = new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true}),2400);
  mesh.name='Finish grandstands';
  const frame=new T.Matrix4(), local=new T.Matrix4(), scale=new T.Vector3(), color=new T.Color();
  const v=(p:TrackSample['position'])=>new T.Vector3(p.x,p.y,p.z);
  let n=0;
  function orient(s:TrackSample) {
    frame.makeBasis(v(s.binormal),v(s.normal),v(s.tangent).negate()).setPosition(v(s.position));
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,angle=0) {
    local.makeRotationZ(angle).scale(scale.set(w,h,d)).setPosition(x,y,z).premultiply(frame);
    mesh.setMatrixAt(n,local);
    mesh.setColorAt(n++,color.setHex(c));
  }

  const jackets=[pearl,accent,light,0xff395e,0x7461ff,gold,0x52e4b2,0xa9b8c8];
  for (let section=-4;section<4;section++){
    const s=sample((section+.5)*12);
    orient(s);
    for (const side of [-1,1]){
      const front=s.halfWidth+3.2;
      const wall=(offset:number,y:number,w:number,h:number,d:number,c:number,z=0,tilt=0)=>
        box(side*(front+offset),y,z,w,h,d,c,side*tilt);
      wall(4.6,-1,9.5,5.5,11.85,navy);
      wall(.15,1.6,.5,1.65,11.82,steel);
      wall(-.14,2.27,.12,.28,11.85,section%2?light:pearl);
      wall(-.14,1.15,.12,.1,11.85,light);
      // Cantilever canopy, braces and a row of track lights along its leading edge.
      wall(8.9,5.3,.7,13.9,11.7,steel);
      wall(6.8,10,.55,7,.65,pearl,4.9,.69);
      wall(4.1,12.2,11.8,.64,11.88,steel,0,-.095);
      wall(-1.68,12.78,.35,.7,11.9,pearl);
      wall(-1.55,12.32,.45,.27,11.7,light);
      for(const z of [-4,0,4]) wall(-1.05,12,.65,.25,1.9,pearl,z);
      wall(.15,3.95,.1,3,.1,pearl,5.7);
      wall(.15,6,.15,4,.15,pearl,5.7);
      wall(.15,7.4,.12,1.35,2.4,section%2?accent:light,4.47);
      wall(.15,7.1,.16,.27,2.4,pearl,4.47);
      for(let row=0;row<5;row++){
        const x=1+1.55*row,y=2.1+1.03*row;
        wall(x,y-.7,1.6,1.35,11.7,row%2?steel:0x263453);
        for(let j=0;j<10;j++){
          const k=(section+4)*131+row*19+j*37+(side+1)*11;
          if(k%17===0)continue;
          const z=(j-4.5)*1.1, height=.82+.11*(k%5);
          wall(x,y+height*.5,.5,height,.66,jackets[(k^(k>>>3))%jackets.length]!,z);
          wall(x,y+height+.22,.43,.46,.45,k%4?navy:pearl,z);
          if(k%3===0)wall(x-.1,y+height+.13,.18,.74,.18,pearl,z+.37,.32);
        }
      }
    }
  }

  const start=sample(0), width=start.halfWidth*2;
  orient(start);
  for(let i=0;i<24;i++)for(let row=-1;row<=1;row++)
    box((i-11.5)*width/24,.075,row*1.04,width/24,.09,1.04,(i+row)%2?pearl:navy);
  // The sign hangs below the existing steel gantry, clear of the ship and pad beacons.
  box(0,11.1,1.4,23.8,3.7,.65,navy);
  for (const sign of [-1,1]) {
    box(0,11.1+sign*1.86,1.45,23.8,.16,.75,sign===1?light:gold);
    for(let row=-1;row<=1;row++) for(let j=0;j<4;j++)
      if((row+j)%2)box(sign*(8.38+j*.89),11.1+row*.89,1.8,.89,.89,.09,pearl);
  }
  const baseCount=n;
  function display(letters:string[][],tint:number){
    n=baseCount;
    let column=1-letters.reduce((sum,l)=>sum+l[0]!.length+1,0)*.5;
    for(const letter of letters){
      letter.forEach((row,r)=>[...row].forEach((pixel,x)=>{
        if(pixel==='1')box((column+x)*.5,11.1+(2-r)*.51,1.86,.51,.52,.12,tint);
      }));
      column+=letter[0]!.length+1;
    }
    mesh.count=n;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor!.needsUpdate=true;
  }
  let previousLap=0, previousTotal=0;
  function setBoard(lap:number,laps:number){
    if(lap===previousLap && laps===previousTotal)return;
    previousLap=lap;
    previousTotal=laps;
    const here=digits[lap-1], total=digits[laps-1];
    if(lap===laps || !here || !total) display(finish,gold);
    else display([...lapText,['0'],here,slash,total],pearl);
  }
  setBoard(1,1);
  mesh.computeBoundingSphere();
  return {mesh,baseCount,setBoard};
}

export default {
  mount({snap,sample,scene}){
    if (!scene) return;
    let venue: ReturnType<typeof makeGrandstand> | undefined;
    let circuit: TrackId | undefined;
    function dispose(){
      if(!venue)return;
      const {mesh}=venue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
      venue=undefined;
    }
    return {
      reset(){ if (venue) venue.mesh.visible=false; },
      frame(){
        if(snap.endless || snap.trackLength<=0 || (snap.phase!=='COUNTDOWN' && snap.phase!=='RACING' &&
           snap.phase!=='PAUSED' && snap.phase!=='RESULTS' && snap.phase!=='FINISHED')){
          if(venue)venue.mesh.visible=false;
          return;
        }
        if(!venue || circuit!==snap.trackId){
          dispose();
          circuit=snap.trackId;
          venue=makeGrandstand(circuit,sample);
          scene.add(venue.mesh);
        }
        const fromLine=snap.ship.distance%snap.trackLength;
        venue.mesh.visible=fromLine<115 || snap.trackLength-fromLine<360;
        if(venue.mesh.visible) venue.setBoard(snap.lap,snap.totalLaps);
      },
      dispose,
    };
  },
} satisfies GameFeature;
