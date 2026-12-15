// Run from the project root with Node, then use glTF Transform's meshopt command.
// Only coin.glb is part of the game. All geometry is original, with no textures.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const parts=[];
function add(shape,hex) {
  const g=shape.index ? shape.toNonIndexed() : shape;
  g.deleteAttribute('uv');
  const c=new T.Color(hex);
  const colors=new Float32Array(g.getAttribute('position').count*3);
  for(let i=0;i<colors.length;i+=3) c.toArray(colors,i);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  parts.push(g);
}

const disk=(r,h)=>new T.CylinderGeometry(r,r,h,32).rotateX(Math.PI/2);
add(disk(.982,.245),0xcd6110);
for(let i=0;i<24;i++) {
  const angle=i*Math.PI/12;
  add(new T.BoxGeometry(.122,.055,.21).translate(0,.979,0).rotateZ(angle),0xffbc25);
}
function face(geometry,color,side) {
  if(side<0) geometry.rotateY(Math.PI);
  add(geometry,color);
}
for(const side of [1,-1]) {
  face(disk(.885,.027).translate(0,0,.13),0xffb518,side);
  face(disk(.75,.022).translate(0,0,.147),0xad4307,side);
  face(new T.TorusGeometry(.891,.091,6,32).translate(0,0,.118),0xffdd55,side);
  face(new T.TorusGeometry(.749,.019,4,32).translate(0,0,.16),0xffee92,side);
  for(const y of [-.32,.095]) {
    const arrow=new T.Shape();
    arrow.moveTo(-.49,y-.155);
    arrow.lineTo(0,y+.08);
    arrow.lineTo(.49,y-.155);
    arrow.lineTo(.49,y+.102);
    arrow.lineTo(0,y+.37);
    arrow.lineTo(-.49,y+.102);
    arrow.closePath();
    const embossed=new T.ExtrudeGeometry(arrow,{
      depth:.055,bevelEnabled:true,bevelThickness:.027,bevelSize:.027,bevelSegments:1,
    });
    face(embossed.translate(0,0,.176),0xfff6ab,side);
  }
}

const geo=mergeVertices(mergeGeometries(parts));
geo.computeBoundingBox();
const data=[], accessors=[], bufferViews=[];
let offset=0;
function write(attr,componentType,type) {
  const block=Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength);
  const pad=Buffer.alloc((4-block.length%4)%4);
  const bufferView=bufferViews.push({buffer:0,byteOffset:offset,byteLength:block.length})-1;
  data.push(block,pad);
  offset+=block.length+pad.length;
  return accessors.push({bufferView,componentType,count:attr.count,type})-1;
}
const POSITION=write(geo.attributes.position,5126,'VEC3');
accessors[POSITION].min=geo.boundingBox.min.toArray();
accessors[POSITION].max=geo.boundingBox.max.toArray();
const NORMAL=write(geo.attributes.normal,5126,'VEC3');
const COLOR_0=write(geo.attributes.color,5126,'VEC3');
const indices=write(geo.index,5123,'SCALAR');
const model={
  asset:{version:'2.0',generator:'HexGL Evolution'},scene:0,scenes:[{nodes:[0]}],
  nodes:[{name:'Slipstream',mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION,NORMAL,COLOR_0},indices,material:0}]}],
  materials:[{pbrMetallicRoughness:{metallicFactor:.46,roughnessFactor:.27}}],
  buffers:[{byteLength:offset,uri:'data:application/octet-stream;base64,'+Buffer.concat(data).toString('base64')}],
  accessors,bufferViews,
};
mkdirSync('.local',{recursive:true});
writeFileSync('.local/coin.gltf',JSON.stringify(model));
globalThis.console.log(geo.index.count/3,'triangles');
