import { chromium } from '@playwright/test';
import { paint } from './fleet/paint.mjs';
import { Buffer } from 'node:buffer';
import * as T from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { writeFileSync } from 'node:fs';

function pack(name, parts, images = []) {
  const json = {
    asset: { version: '2.0', generator: 'Slipvolt Racing' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0,scale:[4,4,4] }],
    meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [],
  };
  const buffers = [];
  let length = 0;
  function append(bytes) {
    const id = json.bufferViews.length;
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    const pad = (4 - bytes.length % 4) % 4;
    buffers.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return id;
  }
  if (images.length) {
    json.extensionsUsed=['KHR_mesh_quantization','EXT_texture_webp'];
    json.extensionsRequired=json.extensionsUsed;
    json.images=images.map(bytes=>({bufferView:append(bytes),mimeType:'image/webp'}));
    json.textures=images.map((_,source)=>({extensions:{EXT_texture_webp:{source}}}));
  }
  parts.forEach(({ geo, material }, i) => {
    geo=mergeVertices(geo,1e-5);
    const indices=json.accessors.push({
      bufferView:append(Buffer.from(geo.index.array.buffer,geo.index.array.byteOffset,geo.index.array.byteLength)),
      componentType:geo.index.array.BYTES_PER_ELEMENT===2?5123:5125,
      type:'SCALAR',count:geo.index.count,
    })-1;
    const attributes = {};
    for (const [key, semantic] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0']]) {
      const attr = geo.getAttribute(key);
      if (!attr) continue;
      const pos=key==='position',norm=key==='normal';
      const data=pos?new Int16Array(attr.count*4):norm?new Int8Array(attr.count*4):new Uint16Array(attr.count*2);
      for(let j=0;j<attr.count;j++){
        for(let k=0;k<attr.itemSize;k++){
          const value=attr.array[j*attr.itemSize+k];
          if(!Number.isFinite(value)||Math.abs(value)>(pos?4:1.001))throw Error('Invalid '+key);
          data[j*(pos||norm?4:2)+k]=Math.round(value*(pos?32767/4:norm?127:65535));
        }
      }
      const bufferView=append(Buffer.from(data.buffer));
      json.bufferViews[bufferView].byteStride=pos?8:4;
      const accessor={bufferView,count:attr.count,normalized:true,
        componentType:pos?5122:norm?5120:5123,type:'VEC'+attr.itemSize};
      if(pos){
        geo.computeBoundingBox();
        const q=v=>Math.round(v*32767/4);
        accessor.min=geo.boundingBox.min.toArray().map(q);
        accessor.max=geo.boundingBox.max.toArray().map(q);
      }
      attributes[semantic] = json.accessors.push(accessor) - 1;
    }
    json.materials.push(material);
    json.meshes[0].primitives.push({ attributes,indices, material: i });
  });
  json.buffers = [{ byteLength: length }];
  const body = Buffer.from(JSON.stringify(json));
  const header = Buffer.alloc(20);
  const padding = Buffer.alloc((4 - body.length % 4) % 4, 32);
  const chunk = Buffer.alloc(8);
  const dataSize = body.length + padding.length;
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + dataSize + length, 8);
  header.writeUInt32LE(dataSize, 12);
  header.write('JSON', 16);
  chunk.writeUInt32LE(length);
  chunk.write('BIN', 4);
  writeFileSync('public/assets/ships/' + name + '.glb', Buffer.concat([header, body, padding, chunk, ...buffers]));
}


// Each station is [longitudinal position, lateral centre, half beam, height, half depth].
// Nose +Z, dorsal face +Y. One UV strip per panel all the way from bow to stern.
function hull(paintwork){
  const layers=Array.from({length:5},()=>({position:[],uv:[]}));
  const frame=[[-.76,1],[.76,1],[1,.32],[.96,-.49],[.65,-1],[-.65,-1],[-.96,-.49],[-1,.32]];
  function face(mat,a,b,c,d,strip,u=0,v=1,reverse=false,flip=false){
    const l=layers[mat];
    const points=[a,b,c,d];
    const order=reverse?[0,3,1,1,3,2]:[0,1,3,1,2,3];
    for(const i of order){
      l.position.push(...points[i]);
      if(mat===0){
        const across=(i===1||i===2)!==flip;
        l.uv.push(.012+.976*(i<2?u:v),(strip+(across?.98:.02))/8);
      }
    }
  }
  function body(stations,top,side=1,{flank=top===2?6:3,chamfer=5,roll=0,material=0}={}){
    const start=stations[0][0],len=start-stations.at(-1)[0];
    const rows=stations.map(([z,x,w,y,h])=>frame.map(([a,b])=>[
      side*(x+a*w*Math.cos(roll)-b*h*Math.sin(roll)),y+b*h*Math.cos(roll)+a*w*Math.sin(roll),z,
    ]));
    for(let j=0;j<rows.length-1;j++){
      const u=(start-stations[j][0])/len,v=(start-stations[j+1][0])/len;
      const f=rows[j],r=rows[j+1];
      for(let i=0;i<8;i++){
        const strip=[top,chamfer,flank,6,6,6,flank,chamfer][i];
        const n=(i+1)%8;
        const fin=top===4;
        const back=fin&&i===4;
        const mat=material||(((i===4&&!fin)||i===5||i===3)?1:strip===-1?2:0);
        const mirror=(side<0)!==(i===6||(fin&&i===0));
        face(mat,f[i],f[n],r[n],r[i],back?4:strip,mirror?1-u:u,mirror?1-v:v,side<0,i===6||(fin&&i===0));
      }
    }
    for(const row of [rows[0],rows.at(-1)]){
      for(let i=0;i<3;i++)
        face(material||1,row[i],row[i+1],row[6-i],row[7-i],6,0,1,(side>0)===(row===rows[0]));
    }
  }
  function plate(mat,x,y,z,w,h,d,angle=0){
    const g=new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z).toNonIndexed();
    layers[mat].position.push(...g.attributes.position.array);
  }
  function drum(mat,x,y,z0,z1,r0,r1,segments=16){
    const p=(i,z,r)=>[x+Math.cos(i*Math.PI*2/segments)*r,y+Math.sin(i*Math.PI*2/segments)*r,z];
    for(let i=0;i<segments;i++)
      face(mat,p(i,z0,r0),p(i,z1,r1),p(i+1,z1,r1),p(i+1,z0,r0),0);
  }
  function jet(x,y,r){
    drum(1,x,y,-1.37,-2.36,r*.83,r);
    drum(2,x,y,-2.36,-2.48,r,r*1.04);
    drum(4,x,y,-2.48,-2.54,r*1.04,r*1.04);
    drum(2,x,y,-2.54,-2.89,r*1.04,r*.9);
    drum(1,x,y,-2.89,-3.12,r*.9,r*.95);
    drum(2,x,y,-3.12,-3.13,r*.95,r*.79);
    drum(4,x,y,-3.13,-3.14,r*.79,r*.66);
    drum(1,x,y,-3.14,-2.84,r*.66,r*.31);
    drum(4,x,y,-2.84,-2.85,r*.31,.001);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      const g=new T.BoxGeometry(.084*r,.13*r,.53).translate(0,r,-2.56).rotateZ(a).translate(x,y,0).toNonIndexed();
      layers[1].position.push(...g.attributes.position.array);
    }
  }
  function canopy(start,end,width,deck,rise){
    const stations=[[0,.15,.03],[.19,.61,.48],[.42,.91,.88],[.62,1,1],[.83,.95,.84],[1,.735,.13]];
    const glass=(delta=0)=>stations.map(([t,w,h])=>[start+(end-start)*t,0,width*w+delta,deck+h*rise*.52-delta*2.4,h*rise*.49+.025]);
    body(glass(.048).map(([z,x,w,y,h])=>[z,x,w,y-h*.32,h*.56]),0,1,{material:2});
    // Set glass between the titanium longerons with a curved upper surface.
    const shell=glass().map(([z,x,w,y,h])=>Array.from({length:9},(_,i)=>{
      const a=i*Math.PI/8;
      return [x-w*Math.cos(a),y-h*.63+h*1.75*Math.sin(a),z];
    }));
    for(let j=1;j<shell.length;j++)
      for(let k=0;k<8;k++)face(3,shell[j-1][k],shell[j-1][k+1],shell[j][k+1],shell[j][k],0);
    for(const row of [shell[0],shell.at(-1)]){
      for(let j=0;j<3;j++)face(3,row[j],row[j+1],row[7-j],row[8-j],0,0,1,row===shell[0]);
      const middle=row[3].map((value,i)=>(value+row[5][i])/2);
      middle[1]-=.01;
      face(3,row[3],row[4],row[5],middle,0,0,1,row===shell[0]);
    }
    for(const i of [2,4]){
      const [z,x,w,y,h]=glass()[i];
      const arc=dz=>Array.from({length:9},(_,k)=>[x-(w+.013)*Math.cos(k*Math.PI/8),y-h*.63+(h*1.75+.015)*Math.sin(k*Math.PI/8),z+dz]);
      const f=arc(.023),r=arc(-.025);
      for(let j=0;j<8;j++)face(1,f[j],f[j+1],r[j+1],r[j],0);
    }
  }
  function inlet(x,y,z,w,depth){
    plate(1,x,y,z,w,.055,depth);
    for(let i=0;i<6;i++)
      plate(2,x,y+.035,z+depth*(.42-i*.164),w*.88,.034,depth*.06,.37);
    plate(4,x,y+.025,z+depth*.5,w*.74,.025,.024);
  }
  function tail(side,x,y,z,h,sweep){
    body([[z+.54,x,.04,y,.038],[z+.12,x,.24,y+.09,.048],
      [z-.6,x,.44*h,y+.25,.045],[z-sweep,x,.34*h,y+.35,.038]],4,side,{roll:1.03,chamfer:5});
  }

  const {name}=paintwork;
  if(name==='HALO'){
    // Low monocoque and a large single annular drive between twin swept stabilisers.
    body([[3.24,0,.24,-.09,.09],[2.35,0,.46,-.04,.17],[.88,0,.83,.02,.3],[-.48,0,.9,.04,.38],[-1.92,0,.8,.05,.41],[-2.35,0,.58,.06,.29]],0);
    canopy(1.51,-.92,.47,.3,.46);
    for(const s of [-1,1]){
      body([[1.42,.54,.08,.04,.067],[.05,1.12,.63,.035,.134],[-1.31,1.85,1.02,-.035,.139],[-2.13,2.04,.71,-.105,.095],[-2.43,2.34,.22,-.135,.056]],2,s);
      body([[2.35,.42,.055,.012,.05],[1.04,.71,.26,.134,.13],[-.7,1.02,.475,.246,.232],[-1.57,1.08,.4,.21,.24],[-2.11,1.17,.25,.17,.18]],1,s);
      inlet(s*1.04,.449,-1.39,.38,.46);
      tail(s,1.41,.16,-1.18,1.25,1.14);
      plate(4,s*2.78,-.02,-1.27,.048,.05,.37);
    }
    jet(0,.115,.667);
  }else if(name==='TALON'){
    // Two long separated prows, exposed central bridge and a short raised cockpit.
    body([[1.34,0,.26,-.036,.14],[.44,0,.71,.064,.25],[-.97,0,.83,.09,.35],[-2.24,0,.62,.02,.26],[-2.59,0,.38,-.04,.11]],0);
    canopy(1.16,-1.32,.486,.312,.46);
    inlet(0,.391,-1.76,.59,.49);
    for(const s of [-1,1]){
      body([[3.22,.84,.101,-.113,.082],[2.33,.98,.26,-.069,.12],[1,1.11,.404,.01,.23],[-.78,1.22,.55,.115,.314],[-1.69,1.22,.52,.067,.35],[-2.41,1.18,.383,.064,.26]],1,s);
      body([[1.28,.73,.058,-.12,.05],[.71,.83,.815,-.082,.089],[-.54,1.26,1.154,-.054,.13],[-1.11,1.47,1.096,-.064,.12],[-1.6,1.75,.46,-.093,.07]],2,s);
      body([[-.74,1.23,.31,.31,.124],[-1.38,1.23,.405,.365,.167],[-2.38,1.2,.33,.32,.12]],7,s);
      inlet(s*1.225,.526,-1.69,.36,.56);
      body([[2.52,.73,.02,-.13,.045],[1.84,.755,.083,-.115,.086],[.53,.71,.107,-.098,.085]],5,s);
      jet(s*1.18,.009,.46);
    }
  }else if(name==='DART'){
    // A needle nose, a central vertical stabiliser and negative-dihedral aft wings.
    body([[3.25,0,.063,-.081,.044],[2.83,0,.213,-.05,.097],[1.17,0,.519,.05,.205],[-.86,0,.768,.073,.388],[-2.01,0,.727,.061,.31],[-2.62,0,.295,.08,.192]],0);
    canopy(1.67,-.75,.397,.263,.443);
    body([[-.55,0,.052,.44,.028],[-1.31,0,.385,.667,.043],[-2.24,0,.54,.903,.031],[-2.63,0,.139,1.256,.025]],4,1,{roll:Math.PI/2});
    for(const s of [-1,1]){
      body([[1.038,.33,.042,.062,.048],[-.31,.91,.603,-.008,.14],[-1.82,1.521,1.009,-.202,.134],[-2.54,1.89,.92,-.29,.077],[-2.87,2.58,.231,-.34,.039]],2,s,{roll:-.128});
      body([[1.381,.529,.051,.037,.054],[.416,.799,.36,.109,.181],[-.676,.93,.459,.127,.276],[-1.74,.944,.401,.069,.27],[-2.33,.917,.337,.033,.24]],1,s);
      jet(s*.92,-.054,.393);
      inlet(s*.937,.354,-1.528,.337,.403);
      body([[2.12,.168,.048,-.049,.032],[1.81,.56,.453,-.055,.057],[1.29,.89,.497,-.055,.053],[1.14,1.234,.14,-.064,.028]],5,s);
    }
  }else{
    // Wide manta planform with forward swept tips and underslung thrusters.
    body([[3.08,0,.245,-.034,.085],[2.41,0,.696,.012,.177],[.86,0,1.002,.028,.295],[-.65,0,1.27,.06,.38],[-1.74,0,1.002,.046,.32],[-2.836,0,.169,.023,.112]],0);
    canopy(1.753,-.97,.57,.33,.461);
    inlet(0,.39,-1.535,.659,.477);
    for(const s of [-1,1]){
      body([[2.075,2.856,.065,.119,.056],[1.171,2.59,.403,.064,.084],[.338,1.999,1.001,-.024,.127],[-.448,1.716,1.255,-.117,.141],[-1.44,1.575,.974,-.151,.1],[-2.115,1.331,.549,-.144,.081]],2,s);
      body([[2.035,.57,.051,.085,.051],[1.101,.818,.275,.109,.163],[.075,1.21,.505,.153,.172],[-1.65,1.456,.517,.159,.215],[-2.47,1.45,.361,.101,.164]],1,s);
      inlet(s*1.418,.38,-1.318,.542,.577);
      body([[2.253,2.914,.039,.173,.032],[1.052,2.923,.178,.122,.146],[.058,2.844,.143,-.008,.103],[-.36,2.857,.049,-.074,.056]],5,s);
      tail(s,.752,.253,-1.26,.653,.908);
      jet(s*1.45,-.154,.471);
    }
  }
  const colors=[0xffffff,0x172436,0x88949e,0x0c2336,paintwork.glow];
  const names=['Circuit paint','Carbon','Titanium','Canopy','Ion'];
  return layers.map((l,i)=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(l.position,3));
    if(!i)geo.setAttribute('uv',new T.Float32BufferAttribute(l.uv,2));
    geo.computeVertexNormals();
    const material={name:names[i],pbrMetallicRoughness:{
      baseColorFactor:[...new T.Color(colors[i]).toArray(),1],
      metallicFactor:[.31,.63,.79,.54,.06][i],roughnessFactor:[.4,.37,.33,.12,.2][i],
      ...(!i?{baseColorTexture:{index:0}}:{}),
    },...(i===4?{emissiveFactor:new T.Color(colors[i]).toArray()}:{})};
    return {geo,material};
  });
}

// Preserve the first four supplied assets. Build the four custom racers offline.
const series=[
  {file:'halo_gt',name:'HALO',number:'05',base:'#ffb329',ink:'#17263c',trim:'#fff0cc',edge:'#ff5935',line:'#142034',glow:0x41cdff},
  {file:'talon',name:'TALON',number:'06',base:'#2bd7c0',ink:'#10253d',trim:'#ffeb87',edge:'#f4ffff',line:'#062732',glow:0x65ffcd},
  {file:'dart',name:'DART',number:'07',base:'#e7343c',ink:'#171b32',trim:'#c5e9fa',edge:'#ffbe47',line:'#fff6ee',glow:0xff8d41},
  {file:'ray',name:'RAY',number:'08',base:'#dbe7ff',ink:'#523ca4',trim:'#70fffd',edge:'#9968ff',line:'#2b1658',glow:0x66efff},
];
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  for(const spec of series){
    const webp=Buffer.from(await page.evaluate(paint,spec),'base64');
    pack(spec.file,hull(spec),[webp]);
    console.log(spec.name,'paint bytes',webp.length);
  }
}finally{await browser.close();}
