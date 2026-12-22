import * as T from 'three';
import type { CraftId } from '../../../contracts/simulation';

// Measurements in the 6.4-unit player mesh, between the canopy and the engine
// vents. The insert is wider at the front and seats inside the deck at its base.
type Seat = { width:number; z:number; rear:number; front:number; base:number; trim:string };
const seats: Partial<Record<CraftId,Seat>> = {
  // FEISAR's side lettering is hidden behind the intakes from the chase camera.
  feisar:      {width:1.46,z:-1.72,rear:.477,front:.59,base:.185,trim:'#ff8a3d'},
  'hex-mk1f':  {width:1.47,z:-1.55,rear:.655,front:.825,base:.27,trim:'#ff942c'},
  'phantom-x1':{width:1.64,z:-1.55,rear:.687,front:.731,base:.32,trim:'#ff5333'},
  'vortex-s2': {width:1.42,z:-1.58,rear:.52,front:.635,base:.19,trim:'#42edff'},
};

export function deckGeometry(id: CraftId) {
  const seat=seats[id];
  if(!seat)return;
  const {width,z,rear,front,base}=seat;
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  // Camera follows the ship from -Z. Its right side is local -X.
  const corners=[[.065,0],[.935,0],[1,.17],[1,.83],[.94,1],[.06,1],[0,.83],[0,.17]] as const;
  for(const [u,v] of corners){
    vertices.push((.5-u)*width*(.94+.06*v),rear+v*(front-rear),z+(v-.5)*.53);
    uv.push(u,v);
  }
  for(let i=1;i<7;i++)indices.push(0,i,i+1);
  // Separate vertices at the rim prevent the print wrapping onto the sides.
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    const first=vertices.length/3;
    for(const k of [i,j]){
      const x=vertices[k*3]!,y=vertices[k*3+1]!,depth=vertices[k*3+2]!;
      vertices.push(x,y,depth,x*.85,base,depth);
      uv.push(.5,.022,.5,.002);
    }
    indices.push(first,first+1,first+2,first+1,first+3,first+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function deckMark(id:CraftId){
  const geometry=deckGeometry(id);
  if(!geometry)return;
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=160;
  const brush=canvas.getContext('2d')!;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='pilot-deck-mark';
  // The glTF wrapper scales a unit hull up to the requested size.
  mesh.scale.setScalar(1/6.4);
  const trim=seats[id]!.trim;
  function print(name?:string){
    const paint=brush.createLinearGradient(0,0,0,160);
    paint.addColorStop(0,'#395271');
    paint.addColorStop(.42,'#10253b');
    paint.addColorStop(1,'#07101d');
    brush.fillStyle=paint;
    brush.fillRect(0,0,512,160);
    brush.fillStyle=trim;
    brush.fillRect(4,22,11,116);
    brush.fillRect(497,22,11,116);
    brush.fillStyle='#9cadbe';
    brush.fillRect(22,4,468,3);
    brush.fillRect(22,151,468,3);
    brush.fillStyle='#f8fcff';
    brush.textAlign='center';
    brush.textBaseline='middle';
    brush.font='italic 900 '+(name?106:78)+'px Arial, sans-serif';
    brush.fillText(name||'SLIPVOLT',254,name?85:62,446);
    if(!name){
      brush.font='bold 36px Arial, sans-serif';
      brush.fillStyle=trim;
      brush.fillText('R A C I N G',256,124);
    }
    map.needsUpdate=true;
  }
  return {mesh,print,dispose(){
    mesh.removeFromParent();
    map.dispose();
    material.dispose();
    geometry.dispose();
  }};
}
