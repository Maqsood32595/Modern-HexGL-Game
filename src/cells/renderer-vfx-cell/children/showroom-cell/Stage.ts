import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function deckTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.translate(512, 512);
  const steel = c.createRadialGradient(0, 0, 0, 0, 0, 512);
  steel.addColorStop(0, '#101726');
  steel.addColorStop(0.77, '#42516a');
  steel.addColorStop(1, '#101827');
  c.fillStyle = steel;
  c.fillRect(-512,-512,1024,1024);
  for (let i=0; i<96; i++) {
    c.rotate(Math.PI/48);
    c.fillStyle = i % 4 === 0 ? '#f5fcff' : '#7c91a9';
    c.fillRect(-1.5,440,3,i % 4 === 0 ? 18 : 8);
    if (i % 8 === 0) {
      c.fillStyle = '#172333';
      c.fillRect(-2,175,4,262);
      c.fillRect(-14,391,28,8);
      c.fillStyle = '#111825';
      c.fillRect(-30,477,60,20);
      c.fillStyle = '#ff6928';
      c.fillRect(-28,482,56,6);
    }
  }
  for (const r of [163,173,349,352,408,432,467,506]) {
    c.strokeStyle = r === 432 ? '#9cecff' : '#121d2e';
    c.lineWidth = r === 432 ? 3 : 4;
    c.beginPath();
    c.arc(0,0,r,0,2*Math.PI);
    c.stroke();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function radialTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const grad = c.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0, 'white');
  grad.addColorStop(.45, '#ffffffbb');
  grad.addColorStop(1, '#ffffff00');
  c.fillStyle = grad;
  c.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

// Geometry is static and batched by surface. All moving ships live outside
// this group, so closing the garage never disposes a shared GLB material.
export function buildStage() {
  const group = new T.Group();
  const hull = new T.MeshStandardMaterial({color:0x26344e,roughness:.48,metalness:.66});
  const dark = new T.MeshStandardMaterial({color:0x0c182c,roughness:.62,metalness:.36});
  const metal = new T.MeshStandardMaterial({color:0x748299,roughness:.38,metalness:.74});
  const strip = (color: number) => new T.MeshBasicMaterial({color,toneMapped:false});
  const cold = strip(0x8edfff);
  const white = strip(0xeafaff);
  const hot = strip(0xff562d);
  const batches = new Map<T.Material,T.BufferGeometry[]>();
  function add(geo:T.BufferGeometry, mat:T.Material, x:number,y:number,z:number) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x,y,z);
    const list = batches.get(mat) ?? [];
    list.push(g);
    batches.set(mat,list);
  }
  function box(m:T.Material, x:number,y:number,z:number,w:number,h:number,d:number, angle=0) {
    add(new T.BoxGeometry(w,h,d).rotateZ(angle),m,x,y,z);
  }
  function rim(m:T.Material, r:number, tube:number,y:number, x=0,z=0) {
    add(new T.TorusGeometry(r,tube,6,100).rotateX(Math.PI/2),m,x,y,z);
  }
  box(dark,0,-1.92,0,72,.22,52);
  box(hull,0,4,-12.3,68,14,.45);
  for (let i=-6;i<=6;i++) {
    const x = 4.8*i;
    box(dark,x,3,-11.95,4.62,9,.4);
    for(let j=0;j<12;j++) box(hull,x,-.68+j*.56,-11.7,4.25,.52,.24);
    for(const side of [-1,1]) {
      box(metal,x+side*2.2,2.3,-11.1,.16,8.5,.46);
      box(cold,x+side*2.07,2.7,-10.81,.045,6,.06);
      box(dark,x+side*1.6,3.98,-10.4,.56,4.2,1,-side*.47);
      box(white,x+side*1.55,3.98,-9.87,.11,3.42,.1,-side*.47);
      box(hot,x+side*1.84,-.11,-10.8,.14,1.4,.12);
    }
    for(let j=0;j<3;j++) box(cold,x-.4+j*.4,1.82,-11.35,.18,.08,.08);
    box(metal,x,5.4,-9,4.65,.4,6);
    box(white,x,5.14,-8,3.8,.08,1.4);
    box(hull,x,-1.61,-7,4.3,.53,4.5);
    box(cold,x,-1.28,-4.9,3.3,.04,.08);
    for (const z of [-4,4]) {
      box(hull,x,-1.81,z,4.65,.16,7.92);
      box(metal,x+2.37,-1.748,z,.03,.04,7.9);
    }
  }
  for (const x of [-10.6,-9.2,9.2,10.6]) {
    box(dark,x,2,-5,.46,10,.65);
    box(cold,x,2,-4.65,.065,9,.08);
    box(hot,x,-1.7,0,.07,.035,14);
  }
  for(const x of [-5.5,5.5]) {
    add(new T.CylinderGeometry(2.8,3,.42,56),dark,x,-1.36,-6.7);
    rim(cold,2.78,.024,-1.14,x,-6.7);
  }
  // Raised inspection turntable, with alternating hazard markings.
  add(new T.CylinderGeometry(4.35,4.65,.6,96),dark,0,-1.49,0);
  rim(metal,4.34,.075,-1.20);
  rim(cold,4.31,.032,-1.12);
  rim(hot,4.48,.045,-1.49);
  for(let i=0;i<32;i++) {
    const a = i*Math.PI/16;
    const g = new T.BoxGeometry(.36,.21,.09).rotateY(a);
    add(g, i%4 === 0 ? hot : metal,Math.sin(a)*4.44,-1.35,Math.cos(a)*4.44);
  }
  const deck = deckTexture();
  const cover = new T.MeshStandardMaterial({map:deck,roughness:.5,metalness:.46});
  add(new T.CircleGeometry(4.33,96).rotateX(-Math.PI/2),cover,0,-1.16,0);
  for (const [mat,list] of batches) {
    group.add(new T.Mesh(mergeGeometries(list),mat));
    for(const g of list) g.dispose();
  }
  const radial = radialTexture();
  const shadow = new T.Mesh(new T.PlaneGeometry(5.8,7.9).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x00020b,map:radial,opacity:.91,transparent:true,depthWrite:false}));
  shadow.position.y = -1.14;
  group.add(shadow);
  const glow = new T.SpriteMaterial({map:radial,blending:T.AdditiveBlending,color:0x47b8ff,depthWrite:false,opacity:.29});
  for(const x of [-6.4,-2.05,2.05,6.4]){
    const lamp = new T.Sprite(glow);
    lamp.position.set(x,1,-9.2);
    lamp.scale.set(5.7,6.8,1);
    group.add(lamp);
  }
  const key = new T.DirectionalLight(0xfff1e3,3.8);
  const rimLight = new T.DirectionalLight(0x72cfff,4);
  key.position.set(-3,7,4);
  rimLight.position.set(2,4,-6);
  const under = new T.PointLight(0x66bfff,12,6);
  under.position.set(0,-.72,1.6);
  group.add(key,rimLight,under,new T.HemisphereLight(0xc1ddff,0x556281,1.36));
  const engineGlow = new T.SpriteMaterial({
    map: radial, blending: T.AdditiveBlending, color: 0x59c6ff, depthWrite: false, opacity: .65,
  });
  return { group, shadow, engineGlow, dispose() {
    engineGlow.dispose();
    group.traverse(m => { if (m instanceof T.Mesh) m.geometry.dispose(); });
    for(const mat of batches.keys()) mat.dispose();
    glow.dispose();
    shadow.material.dispose();
    deck.dispose();
    radial.dispose();
  }};
}
