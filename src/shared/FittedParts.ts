import type { Object3D } from 'three';
import type { RaceRules } from '../contracts/feature';
import type { CraftId } from '../contracts/simulation';

// One owned mesh, separate from shared GLBs, parked ships and rival templates.
export class FittedParts {
  private mesh?:ReturnType<NonNullable<RaceRules['fittings']>>;
  private factory?:RaceRules['fittings'];
  private id?:CraftId;
  private code=-1;
  private pulse=0;

  sync(parent:Object3D,id:CraftId,build:RaceRules['fittings'],levels:readonly number[],preview=-1){
    let code=preview+1;
    for(let i=0;i<8;i++)code=code*4+(levels[i]??0);
    if(this.factory===build&&id===this.id&&code===this.code)return;
    this.release();
    this.factory=build;
    this.id=id;
    this.code=code;
    if(build)this.mesh=build(id,levels,preview);
    if(this.mesh)parent.add(this.mesh);
  }
  highlight(){this.pulse=.52;}
  frame(dt:number){
    if(!this.mesh||this.pulse<=0)return;
    this.pulse=Math.max(0,this.pulse-dt);
    this.mesh.material.emissive.setHex(0x31ffe2).multiplyScalar(this.pulse**2*2.4);
  }
  release(){
    this.pulse=0;
    if(this.mesh){
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.mesh=undefined;
    }
    this.factory=undefined;
    this.id=undefined;
    this.code=-1;
  }
}
