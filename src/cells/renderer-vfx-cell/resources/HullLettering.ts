import * as T from 'three';
import { deckMark } from './DeckMark';
import type { CraftId } from '../../../contracts/simulation';

export function letteredTexture(source:T.Texture,heritage:boolean,name?:string,normal=false){
  const canvas=document.createElement('canvas');
  canvas.width=source.image.width;
  canvas.height=source.image.height;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(source.image,0,0);
  ctx.scale(canvas.width/1024,canvas.height/(heritage?1024:1280));
  const mark=(x:number,y:number,angle:number,w:number,h:number)=>{
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.scale(w/360,h/94);
    ctx.fillStyle=normal?'#8080ff':'#10253b';
    ctx.fillRect(-180,-47,360,94);
    if(!normal){
      ctx.fillStyle=heritage?'#ff8a3d':'#74e6ff';
      ctx.fillRect(-180,-47,8,94);
      ctx.fillStyle='#f4fbff';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.font='italic 900 '+(name?68:50)+'px Arial, sans-serif';
      ctx.fillText(name||'SLIPVOLT',3,name?4:-11,318);
      if(!name){
        ctx.font='bold 25px Arial, sans-serif';
        ctx.fillStyle='#82eaff';
        ctx.fillText('R A C I N G',3,28);
      }
    }
    ctx.restore();
  };
  if(heritage){
    // The two original shoulder panels run in opposite directions in the UV atlas.
    mark(222.6,634,1.702,99,30);
    mark(381.2,634,-1.702,99,30);
  }else mark(457,238,0,356,94);
  const tex=new T.CanvasTexture(canvas);
  tex.flipY=false;
  tex.colorSpace=source.colorSpace;
  tex.anisotropy=8;
  return tex;
}

// Shared templates and rival ships keep the team paint. Only a selected
// player or showroom model owns a temporary personalised material.
export class HullLettering{
  private deck?:ReturnType<typeof deckMark>;
  private mesh?:T.Mesh;
  private base?:T.MeshStandardMaterial;
  private paint?:T.MeshStandardMaterial;
  private heritage=false;
  private name?:string;
  attach(root:T.Object3D,id:CraftId){
    this.release();
    this.deck=deckMark(id);
    if(this.deck){
      this.deck.print();
      root.add(this.deck.mesh);
      if(id!=='feisar')return;
    }
    this.heritage=id==='feisar';
    root.traverse(node=>{
      if(node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial &&
        (this.heritage||node.material.name==='Circuit paint') && node.material.map){
        this.mesh=node;
        this.base=node.material;
      }
    });
  }
  update(name?:string){
    if(this.name===name)return;
    this.deck?.print(name);
    this.clear();
    this.name=name;
    if(name&&this.mesh&&this.base?.map){
      this.paint=this.base.clone();
      this.paint.map=letteredTexture(this.base.map,this.heritage,name);
      this.mesh.material=this.paint;
    }
  }
  private clear(){
    if(this.mesh&&this.base)this.mesh.material=this.base;
    this.paint?.map?.dispose();
    this.paint?.dispose();
    this.paint=undefined;this.name=undefined;
  }
  release(){
    this.deck?.dispose();
    this.deck=undefined;
    this.clear();
    this.mesh=undefined;
    this.base=undefined;
  }
}
