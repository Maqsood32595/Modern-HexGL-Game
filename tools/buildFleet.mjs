// Rebuild the two additional ships with Node. The optional argument points
// to the original local HexGL checkout. All generated buffers are standard GLB.
import { Buffer } from 'node:buffer';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function pack(name, parts, images = []) {
  const json = {
    asset: { version: '2.0', generator: 'HexGL Evolution fleet' },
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
    json.meshes[0].primitives.push({ attributes, material: i });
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

function importFeisar(root) {
  const data = JSON.parse(readFileSync(join(root, 'geometries/ships/feisar/feisar.js'), 'utf8'));
  const positions = [], normals = [], uvs = [];
  // Three.js 3.1 JSON type 42 encodes a triangle, material, vertex UVs and normals.
  for (let i = 0; i < data.faces.length; i += 11) {
    if (data.faces[i] !== 42) throw Error('Unexpected Feisar face encoding');
    for (let j = 0; j < 3; j++) {
      const v = data.faces[i + 1 + j] * 3;
      const t = data.faces[i + 5 + j] * 2;
      const n = data.faces[i + 8 + j] * 3;
      positions.push(...data.vertices.slice(v, v + 3));
      normals.push(...data.normals.slice(n, n + 3));
      uvs.push(data.uvs[0][t], 1 - data.uvs[0][t+1]);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  const material = {
    pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: .35, roughnessFactor: .39 },
    normalTexture: { index: 1, scale: .6 },
  };
  pack('feisar', [{ geo, material }], ['diffuse','normal'].map(id =>
    readFileSync(join(root, 'textures.full/ships/feisar/' + id + '.jpg'))));
}

function buildHalo() {
  // Lifting body, swept delta wings, an enclosed annular drive and twin rudders.
  const layers = [
    ['Auric fairing', 0xffa622, .55, .26], ['Carbon ceramic', 0x142138, .55, .39],
    ['Polar glass', 0x164366, .82, .13], ['Ion lights', 0x52efff, .12, .23],
    ['Titanium', 0x98adbe, .78, .29],
  ].map(([name, hex, metallicFactor, roughnessFactor], i) => ({
    shapes: [],
    material: { name, pbrMetallicRoughness: {
      baseColorFactor: [...new T.Color(hex).toArray(), 1], metallicFactor, roughnessFactor,
    }, ...(i === 3 ? { emissiveFactor: [0.08, .85, 1] } : {}) },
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
  pack('halo_gt',layers.map(layer=>({geo:mergeGeometries(layer.shapes),material:layer.material})));
}

if (process.argv[2]) importFeisar(process.argv[2]);
buildHalo();
