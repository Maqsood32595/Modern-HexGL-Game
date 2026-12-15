import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import type { RaceSnapshot, TrackSample } from '../../contracts/simulation';

// A single indexed shell follows the bank and heading of each actual track.
// The same rib pattern and local coordinates meet at distance zero.
export function buildTunnel() {
  const rows=44, sides=24;
  const positions=new T.BufferAttribute(new Float32Array((rows+1)*(sides+1)*3),3);
  const uv=new T.BufferAttribute(new Float32Array((rows+1)*(sides+1)*2),2);
  const indices:number[]=[];
  for (let row=0;row<=rows;row++) {
    for (let j=0;j<=sides;j++) {
      const i=row*(sides+1)+j;
      uv.setXY(i,j/sides,row*4-88);
      if (row<rows && j<sides) indices.push(i,i+1,i+sides+1,i+1,i+sides+2,i+sides+1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',positions);
  geo.setAttribute('uv',uv);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{visibility:{value:1}},
    transparent:true,
    vertexShader:`
      varying vec2 surface;
      void main() {
        surface=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 surface;
      uniform float visibility;
      void main() {
        float across=abs(surface.x-.5)*2.;
        float seam=abs(fract(surface.y/16.+.5)-.5)*16.;
        float strip=abs(across-.54);
        float groove=abs(fract(across*10.+.5)-.5);
        vec3 base=mix(vec3(.013,.028,.076),vec3(.037,.088,.18),across);
        base*=.63+.37*smoothstep(.01,.06,groove);
        vec3 ice=vec3(.07,.68,1.);
        vec3 line=mix(ice,vec3(1.,.23,.065),smoothstep(.78,.81,across));
        base+=line*.27*exp(-seam*1.2);
        base+=line*.13*exp(-strip*14.);
        base+=line*(1.-smoothstep(.075,.22,seam))*(.28+.64*step(.19,across));
        base+=ice*(1.-smoothstep(.009,.019,strip));
        base+=vec3(.7,.97,1.)*(1.-smoothstep(.005,.013,abs(across-.15)));
        base+=vec3(.06,.18,.31)*smoothstep(79.,88.,abs(surface.y));
        gl_FragColor=vec4(base,visibility);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geo,material);
  mesh.name='Circuit transfer tunnel';
  mesh.frustumCulled=false;
  mesh.visible=false;
  // Draw before other transparent effects, including hull sparks.
  mesh.renderOrder=-1;
  function shape(sample:(d:number)=>TrackSample) {
    for (let row=0;row<=rows;row++) {
      const {position:p,binormal:b,normal:n,halfWidth}=sample(row*4-88);
      for (let j=0;j<=sides;j++) {
        const a=Math.PI*j/sides;
        const x=Math.cos(a)*(halfWidth+1.5), y=Math.sin(a)*14-.25;
        positions.setXYZ(row*(sides+1)+j,p.x+b.x*x+n.x*y,p.y+b.y*x+n.y*y,p.z+b.z*x+n.z*y);
      }
    }
    positions.needsUpdate=true;
  }
  function draw(snap:RaceSnapshot) {
    const d=snap.ship.distance;
    const remaining=snap.trackLength-d;
    const inRun=snap.endless && (snap.phase==='RACING'||snap.phase==='PAUSED');
    mesh.visible=inRun && (remaining<440 || (snap.lap>1 && d<118));
    material.uniforms.visibility!.value=1-T.MathUtils.smoothstep(remaining,300,440)*
      (snap.lap>1?T.MathUtils.smoothstep(d,118,150):1);
  }
  return {mesh,shape,draw,dispose(){mesh.removeFromParent();geo.dispose();material.dispose();}};
}

export default {
  mount({snap,scene,sample,on}) {
    if (!scene) return;
    const tunnel=buildTunnel();
    scene.add(tunnel.mesh);
    on('endless.advanced',()=>tunnel.shape(sample));
    return {
      reset(){ if(snap.endless) tunnel.shape(sample); },
      frame(){ tunnel.draw(snap); },
      dispose(){ tunnel.dispose(); },
    };
  },
} satisfies GameFeature;
