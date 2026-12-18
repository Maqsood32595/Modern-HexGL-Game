// Generate the fleet hulls locally. The legacy fourth slot keeps its save ID.
import { Buffer } from 'node:buffer';
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { writeFileSync } from 'node:fs';

function pack(name, parts, images = []) {
  const json = {
    asset: { version: '2.0', generator: 'Slipvolt Racing' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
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
    json.images = images.map(bytes => ({ bufferView: append(bytes), mimeType: 'image/jpeg' }));
    json.textures = images.map((_, source) => ({ source }));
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
      const accessor = {
        bufferView: append(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength)),
        count: attr.count, componentType: 5126, type: 'VEC' + attr.itemSize,
      };
      if (key === 'position') {
        geo.computeBoundingBox();
        accessor.min = geo.boundingBox.min.toArray();
        accessor.max = geo.boundingBox.max.toArray();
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

function buildHull(name,color,glow,span,style) {
  // Lifting body, swept delta wings, an enclosed annular drive and twin rudders.
  const layers = [
    ['Auric fairing', color, .55, .26], ['Carbon ceramic', 0x142138, .55, .39],
    ['Polar glass', 0x164366, .82, .13], ['Ion lights', glow, .12, .23],
    ['Titanium', 0x98adbe, .78, .29],
  ].map(([name, hex, metallicFactor, roughnessFactor], i) => ({
    shapes: [],
    material: { name, pbrMetallicRoughness: {
      baseColorFactor: [...new T.Color(hex).toArray(), 1], metallicFactor, roughnessFactor,
    }, ...(i === 3 ? { emissiveFactor: new T.Color(glow).toArray() } : {}) },
  }));
  function add(index, geo, x=0, y=0, z=0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    layers[index].shapes.push(g.translate(x,y,z));
  }
  function panel(index, points, y, depth, bevel=.04) {
    const shape = new T.Shape(points.map(([x,z]) => new T.Vector2(x,z)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1,
    });
    add(index, geo.rotateX(Math.PI/2), 0, y, 0);
  }
  const ring = (r,w) => new T.TorusGeometry(r,w,8,42);
  const drum = (r,s,h) => new T.CylinderGeometry(r,s,h,24).rotateX(Math.PI/2);
  if(style){
    const split=style===2, dart=style===3, ray=style===4;
    // Tapered keel with a faceted air intake, a framed bubble and a vented deck.
    const nose=split?1.75:3.22;
    const pod=(layer,x,sections)=>{
      const pos=[],idx=[];
      for(const [z,y,w,h] of sections){
        const first=pos.length/3;
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6;
          pos.push(x+w*Math.cos(a),y+h*Math.sin(a),z);
          if(first){
            const b=first+j,c=first+(j+1)%12;
            idx.push(b-12,c-12,b,b,c-12,c);
          }
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setIndex(idx);
      g.computeVertexNormals();
      add(layer,g);
    };
    pod(0,0,[[-2.4,.01,.08,.04],[-1.65,.03,.55,.42],[-.32,.05,.69,.53],[.8,.09,.61,.46],[nose-.5,.06,.28,.23],[nose+.09,.08,.02,.03]]);
    pod(1,0,[[.8,.23,.34,.31],[nose-.45,.11,.21,.22],[nose+.12,.09,.02,.06]]);
    pod(3,0,[[nose-.85,.15,.08,.28],[nose-.28,.23,.045,.08],[nose+.08,.14,.025,.04]]);
    panel(1,[[0,nose],[.64,1.06],[.68,-1.77],[0,-2.48],[-.68,-1.77],[-.64,1.06]],.16,.48,.09);
    panel(0,[[0,nose+.12],[.41,.86],[.52,-1.85],[0,-1.55],[-.52,-1.85],[-.41,.86]],.32,.2);
    const cabin=split?-.15:ray?.18:dart?.64:.4;
    const bubble=(i,scale)=>add(i,new T.SphereGeometry(.54,18,9)
      .scale((ray?.99:.8)*scale,(dart?.86:1)*scale,(split?1.76:2.26)*scale)
      .rotateX(.13),0,i===2?.4:.32,cabin);
    bubble(4,1.08);
    bubble(2,1);
    for(const z of [-.55,.33]){
      add(1,new T.TorusGeometry(z>0?.47:.43,.026,4,16).scale(ray?1.15:.9,1.14,1)
        .rotateX(.25),0,z>0?.36:.44,cabin+z);
    }
    for(let j=0;j<5;j++)add(4,new T.BoxGeometry(.6-j*.06,.06,.07).rotateX(-.18),0,.54-j*.026,-1.05-j*.15);
    const nozzle=split?1.18:dart?.77:ray?1.44:0;
    for(const s of [-1,1]){
      const wing=(i,pts,y,d,b=.03)=>panel(i,pts.map(([x,z])=>[x*s,z]),y,d,b);
      const tip=split?2.48:dart?-2.4:ray?1.26:-1.65;
      wing(1,[[.43,1.36],[span,tip],[span-.42,tip-.59],[.48,-2.05]],.04,.24,.06);
      wing(0,[[.45,1.54],[span,tip+.07],[span-.26,tip-.18],[.45,-.37]],.21,.12);
      wing(3,[[.56,1.28],[span-.23,tip+.04],[span-.32,tip-.14],[.58,.87]],.25,.04,.009);
      const x=nozzle||.86;
      wing(0,[[x,split?3.35:1.38],[x+.32,.09],[x+.37,-1.83],[x,-2.46],[x-.31,-1.7],[x-.18,.6]],.39,.41);
      wing(4,[[x,.56],[x+.19,-1.1],[x,-1.88],[x-.17,-.93]],.44,.08);
      for(let i=0;i<4;i++)add(1,new T.BoxGeometry(.29,.05,.062),s*x,.5,-.63-i*.18);
      add(3,new T.BoxGeometry(.11,.075,1.07),s*x,.42,.56);
      const high=ray?.62:split?.91:dart?1.37:1.13;
      const profile=ray?[[.45,0],[1.24,high],[2.26,high*.82],[1.92,.37],[2.31,.06]]:
        split?[[.92,0],[1.28,high],[1.63,high],[2.13,.22],[2.1,-.08]]:
        [[.35,0],[1.4,high*.84],[2.3,high],[1.88,.56],[2.28,.05]];
      const fin=new T.Shape(profile.map(v=>new T.Vector2(...v)));
      const wingTip=s*span;
      add(4,new T.BoxGeometry(.12,.15,.84).rotateY(-s*.24),wingTip-s*.1,.09,tip-.06);
      add(3,new T.BoxGeometry(.09,.09,.34).rotateY(-s*.24),wingTip-s*.18,.1,tip+.41);
      pod(1,x*s,[[-1.82,.08,.32,.37],[-.06,.08,.37,.39],[.18,.08,.39,.43]]);
      pod(4,x*s,[[.18,.08,.4,.43],[.27,.08,.39,.425],[.32,.08,.32,.34]]);
      pod(0,x*s,[[.3,.06,.32,.32],[.86,.08,.32,.37],[split?2.83:1.55,.06,.14,.16],[split?3.4:1.86,.08,.03,.02]]);
      for(const [t,j] of [[.44,1],[.52,3],[.6,1]])
        pod(j,x*s,[[t,.08,.33,.38],[t+.045,.08,.33,.38]]);
      add(0,new T.ExtrudeGeometry(fin,{depth:.09,bevelEnabled:false}).rotateY(Math.PI/2).rotateZ(-s*(ray?1:.36)),s*x,.34,0);
    }
    for(const x of nozzle?[-nozzle,nozzle]:[0]){
      const r=nozzle?.41:.59;
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        add(i%2===0?4:0,new T.BoxGeometry(.088,.08,.78).rotateZ(a),
          x-r*.93*Math.sin(a),.05+r*.93*Math.cos(a),-2.27);
      }
      add(3,new T.TorusGeometry(r,.026,4,16),x,.05,-2.6);
      add(1,drum(r*.67,r,1.42),x,.05,-1.76);
      add(4,drum(r,r*.92,.36),x,.05,-2.54);
      add(1,drum(r*.92,r*.82,.32),x,.05,-2.86);
      add(3,new T.TorusGeometry(r*.71,.05,5,16),x,.05,-3.02);
      add(3,drum(r*.35,r*.24,.21),x,.05,-3);
    }
    pack(name,layers.map(l=>({geo:mergeGeometries(l.shapes),material:l.material})));
    return;
  }
  panel(1, [[0,3.23],[.68,1.05],[.75,-1.8],[0,-2.32],[-.75,-1.8],[-.68,1.05]],.12,.44,.12);
  panel(0, [[0,3.34],[.44,1.5],[.34,-.62],[0,-1.2],[-.34,-.62],[-.44,1.5]],.27,.2);
  add(2,new T.SphereGeometry(.54,18,10).scale(.84,.83,2.35),0,.28,.52);
  for (const s of [-1,1]) {
    const wing = (i,pts,y,d,b) => panel(i,pts.map(([x,z])=>[x*s,z]),y,d,b);
    wing(1, [[.43,1.85],[2.62,-2],[2.38,-2.47],[.5,-1.96]], .03,.22,.07);
    wing(0, [[.48,1.83],[2.54,-2.13],[1.66,-1.66],[.57,-.1]],.18,.11);
    wing(4, [[1.15,-.65],[2.51,-2.28],[1.27,-1.72]],.08,.1);
    wing(0, [[.51,.82],[.95,-.04],[1.03,-1.54],[.71,-1.99],[.4,-.7]],.36,.22);
    wing(3, [[.96,-.03],[1.15,-.36],[1.37,-1.81],[1.2,-1.66]],.15,.04,.012);
    wing(3, [[1.93,-.86],[2.53,-1.99],[2.59,-2.02],[2.51,-1.69]],.13,.04,.012);
    const fin = new T.Shape([[-.9,0],[-2.32,1.04],[-2.63,1.04],[-2.24,-.1]].map(([z,y])=>new T.Vector2(-z,y)));
    add(0, new T.ExtrudeGeometry(fin,{depth:.055,bevelSegments:1,bevelThickness:.015,bevelSize:.018})
      .rotateY(Math.PI/2).rotateZ(-s*.37), s*1.38,.12,0);
    for (let i=0;i<5;i++) add(1,new T.BoxGeometry(.24,.04,.055),s*.75,.409,-.42-i*.16);
  }
  add(1,drum(.47,.76,1.54),0,.19,-1.49);
  add(0,ring(.735,.14),0,.18,-2.04);
  add(4,drum(.74,.66,.54),0,.18,-2.38);
  add(1,drum(.68,.59,.22),0,.18,-2.74);
  add(3,ring(.74,.044),0,.18,-2.28);
  add(3,ring(.48,.055),0,.18,-2.86);
  add(1,drum(.41,.25,.23),0,.18,-2.89);
  add(3,drum(.18,.12,.13),0,.18,-3.01);
  for (let j=0;j<12;j++) {
    const angle = j*Math.PI/6;
    add(4,new T.BoxGeometry(.085,.18,.61).rotateZ(angle),Math.sin(-angle)*.685,.18+Math.cos(angle)*.685,-2.39);
  }
  pack(name,layers.map(layer=>({geo:mergeGeometries(layer.shapes),material:layer.material})));
}

buildHull('halo_gt',0xffa622,0x52efff,0,0);
buildHull('feisar',0x2584ff,0xffd936,2.46,1);
buildHull('talon',0x15dba7,0xbaff39,1.97,2);
buildHull('dart',0xe23b56,0xffb440,2.08,3);
buildHull('ray',0xad82ff,0x48fffa,3.04,4);
