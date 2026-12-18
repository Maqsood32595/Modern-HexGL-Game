import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import {engineLayout} from '../../shared/engineLayout';
import type {CraftId} from '../../contracts/simulation';

// Both engines share geometry. The outer case stays fixed while the two
// rotors counterrotate around their own thrust axes.
export function turbine(id:CraftId){
  const {offsets,y,z}=engineLayout(id);
  const casing=new T.Group(), rotors:T.Group[]=[];
  const metal=new T.MeshStandardMaterial({metalness:.82,roughness:.29});
  const light=new T.MeshBasicMaterial({toneMapped:false});
  const block=new T.BoxGeometry();
  const batch=(n:number,mat:T.Material,parent:T.Group)=>{
    const m=new T.InstancedMesh(block,mat,n);
    parent.add(m);
    return m;
  };
  const n=offsets.length;
  const wake=batch(n*30,light,casing);
  wake.frustumCulled=false;
  const shell=batch(n*40,metal,casing);
  const lamps=batch(n*40,light,casing);
  const r=n===1?(id==='halo-gt'?.69:.59):id==='hex-mk1f'?.38:id==='ray'?.47:id==='talon'?.44:.4;
  const matrix=new T.Matrix4(),scale=new T.Vector3(),color=new T.Color();
  const place=(m:T.InstancedMesh,i:number,a:number,x:number,cy:number,cz:number,radius:number,w:number,h:number,d:number,c:number,tilt=0)=>{
    const t=matrix.makeRotationZ(a+tilt).scale(scale.set(w,h,d));
    m.setMatrixAt(i,t.setPosition(x-Math.sin(a)*radius,cy+Math.cos(a)*radius,cz));
    if(m!==wake||!wake.instanceColor?.version)m.setColorAt(i,color.setHex(c));
  };
  offsets.forEach((x,k)=>{
    for(let i=0;i<40;i++){
      const a=i*Math.PI/20;
      place(shell,k*40+i,a,x,y,z+.07,r,.164*r,.18*r,i%5===0?.34:.23,i%5===0?0xff974d:i%2?0x688099:0x334462);
      place(lamps,k*40+i,a,x,y,z-.11,r*.92,.146*r,.065*r,.032,i%5?0x27ebff:0x18284c);
    }
    const rotor=new T.Group();
    casing.add(rotor);rotors.push(rotor);rotor.position.set(x,y,z-.08);
    const fan=batch(14,metal,rotor);
    for(let j=0;j<14;j++)place(fan,j,j*Math.PI/7,0,0,0,.62*r,.12*r,.46*r,.055,0x8eaec1,.43);
  });
  function energize(t:number){
    offsets.forEach((x,k)=>{
      for(let i=0;i<30;i++){
        const band=Math.floor(i/10), j=i%10;
        const a=(k?1:-1)*(band*2.094+j*.08+t*1.7);
        place(wake,k*30+i,a,x,y,z-.17-j*.073,r*(.74-j*.048),.021,.015,.077,
          j<3?0xb9ffff:j<7?0x39cfff:0x4283ef);
      }
    });
    if(wake.instanceColor&&!wake.instanceColor.version)wake.instanceColor.needsUpdate=true;
    wake.instanceMatrix.needsUpdate=true;
  }
  energize(0);
  return {casing,rotors,energize,dispose(){
    casing.removeFromParent();
    casing.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose();});
    metal.dispose();light.dispose();block.dispose();
  }};
}

export default {
  configure(rules,enabled){rules.showcase=enabled;},
  mount({scene,snap,reducedMotion}){
    const ship=scene?.getObjectByName('player-hull');
    if(!ship)return;
    let time=0;
    let last:CraftId|undefined;
    let parts:ReturnType<typeof turbine>|undefined;
    return {
      frame(dt){
        if(snap.phase!=='MENU'){if(parts)parts.casing.visible=false;return;}
        if(!parts||last!==snap.craftId){
          parts?.dispose();last=snap.craftId;parts=turbine(last);
          ship.add(parts.casing);
        }
        parts.casing.visible=true;
        if(!reducedMotion()){
          time+=dt;
          parts.energize(time);
          parts.rotors.forEach((r,i)=>{r.rotation.z=(i?1:-1)*time*1.4;});
        }
      },
      dispose(){parts?.dispose();},
    };
  },
} satisfies GameFeature;
