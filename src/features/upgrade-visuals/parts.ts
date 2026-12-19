import * as T from 'three';
import type { CraftId } from '../../contracts/simulation';
import { getCraftSpec } from '../../config/gameConfig';
import { engineLayout } from '../../shared/engineLayout';

// Hull coordinates on the normalised 6.4-unit models, measured from the GLBs.
// Each pair is a lateral position and deck height. Z runs from exhaust to nose.
type Seat=readonly [number,number];
type Mounts={fin:Seat;wing:Seat;pod:Seat;bow:Seat;duct:Seat;kit:Seat};
const seats:Record<CraftId,Mounts>={
  'hex-mk1f':{fin:[1.62,-.45],wing:[2.02,-.68],pod:[.74,.19],bow:[.36,.25],duct:[.27,.42],kit:[.49,.56]},
  'phantom-x1':{fin:[1.64,.15],wing:[2.34,.1],pod:[.88,.26],bow:[.37,.215],duct:[.43,.47],kit:[.59,.42]},
  'vortex-s2':{fin:[1.79,-.15],wing:[2.24,-.24],pod:[1.1,.04],bow:[.85,.04],duct:[.34,.29],kit:[.78,.07]},
  feisar:{fin:[1.55,-.16],wing:[1.81,-.26],pod:[1.17,.25],bow:[.22,.055],duct:[.37,.21],kit:[.48,.13]},
  'halo-gt':{fin:[2.02,-.12],wing:[2.57,-.12],pod:[1.2,.32],bow:[.62,.17],duct:[.38,.49],kit:[.62,.29]},
  talon:{fin:[1.92,-.16],wing:[2.34,-.16],pod:[1.33,.27],bow:[.88,.064],duct:[.29,.12],kit:[.69,.17]},
  dart:{fin:[1.59,-.58],wing:[2.27,-.73],pod:[1.08,-.12],bow:[.46,-.226],duct:[.34,-.23],kit:[.51,-.12]},
  ray:{fin:[1.65,.23],wing:[2.24,-.12],pod:[1.04,.28],bow:[.78,.24],duct:[.36,.11],kit:[.59,.29]},
};

// Follow the narrowing nose on each side without covering the name panels.
// X and Y at each end of the reinforcement strip, with its first station on Z.
const guards:Record<CraftId,[number,number,number,number,number]>={
  'hex-mk1f':[.71,-.12,.50,-.08,.30],
  'phantom-x1':[.65,.045,.46,.12,.17],
  'vortex-s2':[1.29,-.09,1.35,-.14,.52],
  feisar:[.52,-.025,.37,-.04,.86],
  'halo-gt':[.94,.115,.68,.04,.52],
  talon:[1.38,.09,1.19,-.015,.72],
  dart:[.94,-.31,.53,-.40,.56],
  ray:[1.11,.15,.88,.10,.55],
};

const graphite=0x101d30,steel=0x748ba4,ceramic=0xddebf5,ice=0x61edff;
type Point=[number,number,number];

// All eight components share one vertex-coloured mesh, including the light strips.
export function buildParts(id:CraftId,levels:readonly number[],preview=-1){
  if(!levels.some(n=>n>0)&&preview<0)return;
  const site=seats[id],ship=getCraftSpec(id);
  const pos:number[]=[],rgb:number[]=[];
  const color=new T.Color();
  let hologram=false;
  const triangle=(a:Point,b:Point,c:Point,tint:number)=>{
    pos.push(...a,...b,...c);
    color.setHex(tint);
    if(hologram)color.lerp(light,.42);
    if(tint===ice||tint===0x51ffd2)color.multiplyScalar(2.2);
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b);
  };
  const light=new T.Color(0x12caff);
  const quad=(a:Point,b:Point,c:Point,d:Point,tint:number)=>{
    triangle(a,b,c,tint);triangle(c,d,a,tint);
  };
  // Tapered, swept section from a lower footprint to a narrower upper one.
  function plate(x:number,y:number,z:number,w:number,h:number,l:number,tint:number,
    dx=0,dz=0,taper=.72){
    const ring=(x:number,y:number,z:number,w:number,l:number):Point[]=>[
      [x-w/2,y,z-l/2],[x-w/2,y,z+l/2],[x+w/2,y,z+l/2],[x+w/2,y,z-l/2],
    ];
    const low=ring(x,y,z,w,l),high=ring(x+dx,y+h,z+dz,w*taper,l*taper);
    quad(low[3]!,low[2]!,low[1]!,low[0]!,graphite);
    quad(high[0]!,high[1]!,high[2]!,high[3]!,tint);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(low[i]!,low[j]!,high[j]!,high[i]!,tint);
    }
  }
  function sleeve(x:number,y:number,z:number,z2:number,r:number,r2:number,tint:number,steps=16){
    const at=(i:number,r:number,z:number):Point=>[x+r*Math.cos(i*2*Math.PI/steps),y+r*Math.sin(i*2*Math.PI/steps),z];
    for(let i=0;i<steps;i++){
      const a=at(i,r,z),b=at(i+1,r,z);
      if(!r2)triangle(a,b,[x,y,z2],tint);
      else quad(a,b,at(i+1,r2,z2),at(i,r2,z2),tint);
    }
  }
  for(let part=0;part<8;part++){
    const base=levels[part]??0;
    hologram=preview===part&&base<3;
    const n=base+(hologram?1:0);
    if(!n)continue;
    const trim=n===3?0xffbb40:ship.accentHex;
    if(part===0){
      // Stepped afterburner collars with a recessed throat and nozzle vanes.
      const {offsets,y,z}=engineLayout(id);
      const radius=(offsets.length===1?.55:.36)+n*.023;
      const end=z-.14-n*.12;
      for(const x of offsets){
        sleeve(x,y,z+.36,end,radius*.95,radius,graphite);
        for(let i=0;i<n;i++){
          const d=end+.085+i*.105;
          sleeve(x,y,d+.062,d,radius+.015,radius+.024,i===0?trim:steel);
        }
        sleeve(x,y,end+.045,end,radius+.02,radius+.026,ceramic);
        sleeve(x,y,end,end,radius+.026,radius*.76,steel);
        sleeve(x,y,end,end+.11,radius*.76,radius*.67,ice);
        sleeve(x,y,end+.11,end+.11,radius*.67,0,graphite);
        sleeve(x,y,end+.10,end+.10,radius*.39,0,ice);
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4;
          plate(x+Math.cos(a)*radius,y+Math.sin(a)*radius-.03,end+.1,.07,.07,.21,steel);
        }
      }
      continue;
    }
    for(const sign of [-1,1]){
      if(part===1){
        // Twin intake housings with additional cooling louvres at each level.
        const [x,y]=site.duct;
        plate(sign*x,y-.21,-2.22,.47,.32,.99,graphite,0,.06,.82);
        plate(sign*x,y+.105,-2.19,.39,.072,.83,ship.primaryHex);
        for(let i=0;i<n+2;i++)plate(sign*x,y+.16,-2.5+i*.135,.33,.07,.072,i===0?ice:ceramic,0,-.042,.88);
        plate(sign*x,y-.05,-2.68,.34,.11,.1,trim);
      }else if(part===2){
        // Swept stabilisers. Each additional foil raises the tip.
        const [x,y]=site.fin;
        const h=.32+n*.19;
        plate(sign*x,y-.15,-1.72,.28,.24,1.06,graphite);
        plate(sign*x,y,-1.72,.18,h,.98,ship.primaryHex,sign*.29,-.48,.45);
        plate(sign*(x+.29),y+h-.03,-2.2,.11,.12,.47,trim,sign*.05,-.065);
        for(let i=0;i<n;i++){
          const f=(.09+i*.088)/h;
          plate(sign*(x+.09+.29*f),y+.09+i*.088,-1.74-.48*f,.035,.042,.51,ice,sign*.01,-.02,.96);
        }
      }else if(part===3){
        const [x,y]=site.bow;
        const origin=id==='feisar'?1.38:.91;
        plate(sign*x,y-.14,origin,.28,.20,.95,graphite,0,-.09);
        for(let i=0;i<n;i++)plate(sign*x,y+.054,origin-.32+i*.20,.216,.046,.13,0xffbe36,0,.05);
        plate(sign*x,y+.047,origin+.17,.17,.046,.077,ice);
      }else if(part===4){
        const [x,y]=site.pod;
        const r=.135+n*.028;
        const cx=sign*x,cz=-1.35;
        plate(cx,y-.22,cz,.43,.31,1.31,graphite);
        sleeve(cx,y+.09,cz-.59,cz+.48,r,r,steel,10);
        sleeve(cx,y+.09,cz+.48,cz+.73,r,0,ceramic,10);
        sleeve(cx,y+.09,cz-.59,cz-.67,r,0,graphite,10);
        for(let i=0;i<=n;i++){
          const z=cz-.54+i*.27;
          sleeve(cx,y+.09,z,z+.11,r+.013,r+.013,i?trim:ice,10);
        }
      }else if(part===5){
        const [x,y]=site.wing;
        const z=id==='ray'?-.6:id==='feisar'?-1.03:id==='talon'?-1.24:-1.78;
        plate(sign*x,y-.13,z,.36,.21,1.03,steel,0,-.08);
        for(let i=0;i<n;i++){
          const cx=sign*(x+i*.105);
          plate(cx,y-.01,z,.13,.16,.86,ship.primaryHex,sign*.1,-.3,.66);
          plate(cx+sign*.1,y+.14,z-.3,.081,.036,.59,ice);
        }
      }else if(part===6){
        const [sx,sy,ex,ey,z]=guards[id];
        for(let i=0;i<n;i++){
          const cz=z+i*.37, cx=sign*(sx+(ex-sx)*i*.5),cy=sy+(ey-sy)*i*.5;
          plate(cx,cy-.17,cz,.30,.19,.48,graphite,sign*.03,-.03,.78);
          plate(cx+sign*.03,cy,cz-.02,.25,.072,.414,steel,sign*.015,-.04,.8);
          plate(cx+sign*.05,cy+.064,cz-.06,.20,.025,.34,ceramic,0,-.015,.86);
          plate(cx+sign*.10,cy+.086,cz-.07,.038,.009,.27,trim);
        }
      }else if(part===7){
        const [x,y]=site.kit;
        plate(sign*x,y-.17,-1.17,.35,.204+n*.031,.60,graphite);
        const top=y+.029+n*.031;
        plate(sign*x,top,-1.17,.31,.05,.47,ceramic);
        plate(sign*x,top+.05,-1.17,.065,.017,.26,0x01987f);
        plate(sign*x,top+.05,-1.17,.21,.017,.075,0x01987f);
        for(let i=0;i<n;i++)plate(sign*x,y-.025+i*.05,-1.43,.22,.035,.055,0x51ffd2);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.48,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='installed-parts';
  return mesh;
}
