import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import type { TrackId,TrackSample } from '../../contracts/simulation';
import { getTrackConfig } from '../../config/trackLayoutConfig';

export function landmarks(id:TrackId,samples:TrackSample[]){
  const cfg=getTrackConfig(id), matrices:T.Matrix4[]=[], colors:number[]=[];
  const vec=(v:TrackSample['position'])=>new T.Vector3(v.x,v.y,v.z);
  const frame=new T.Matrix4();
  const beam=(x:number,y:number,w:number,h:number,d:number,angle:number,color:number)=>{
    const local=new T.Matrix4().makeRotationZ(angle).scale(new T.Vector3(w,h,d));
    matrices.push(local.setPosition(x,y,0).premultiply(frame));
    colors.push(color);
  };
  const light=cfg.barrierHex, shell=0xc7d9ec, dark=0x263453;
  for(let i=7;i<samples.length-6;i+=3){
    const s=samples[i]!;
    frame.makeBasis(vec(s.binormal),vec(s.normal),vec(s.tangent).negate()).setPosition(vec(s.position));
    const edge=s.halfWidth+3;
    const j=(i-7)/3;
    const section=(j+26)%39;
    // Corner markers sit outside the rails. The centre of every gate is open.
    if(Math.abs(s.curvature)>.004){
      const side=Math.sign(s.curvature);
      beam(-side*edge,2.2,1.1,6,.9,-side*.18,dark);
      beam(-side*(edge-.38),4.65,1.17,1.3,1,-side*.18,light);
    }
    if(section>7 || (section%2 && id!=='solar-forge')) continue;
    for(const k of [-1,1]){
      if(id==='ion-glacier'){
        const h=18+14*(1+Math.sin(j*3+k));
        beam(k*(edge+9),h*.32,5,h,5,-k*.22,0x6584ca);
        beam(k*(edge+6),h*.36,1,h*.94,5,-k*.22,light);
      }else if(id==='tideway'){
        const h=section===0?37:7+2*section;
        beam(k*edge,h/2-3,2,h+8,2,0,shell);
        beam(k*edge,h+.6,2.3,1,2.3,0,light);
        if(section===0)beam(k*edge*.5,24,edge+1,1.2,2,0,shell);
      }else if(id==='solar-forge'){
        beam(k*(edge+4),8,3,27,4,-k*.32,dark);
        beam(k*(edge+3),8,1,23,4.2,-k*.32,light);
      }else if(section===0||id==='zenith-spire'){
        const r=edge+2;
        for(let n=0;n<5;n++){
          const a=(n+.5)*Math.PI/10;
          beam(k*r*Math.cos(a),r*Math.sin(a),r*.33,1.35,1.5,k*a+Math.PI/2,n%2?dark:shell);
          beam(k*(r-.8)*Math.cos(a),(r-.8)*Math.sin(a),r*.285,.32,1.6,k*a+Math.PI/2,light);
        }
      }
    }
  }
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.46,metalness:.36}),matrices.length);
  matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(colors[i]!));});
  return mesh;
}
export default {
  configure(rules,enabled){if(enabled) rules.landmarks=landmarks;},
} satisfies GameFeature;
