// Baked once in Chrome. Each strip covers a continuous surface on the hull.
// The race only needs one small embedded texture for all painted parts.
export function paint({name,number,base,ink,edge,trim,line}){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=1280;
  const ctx=canvas.getContext('2d');
  const white='#f1f7fc', black='#0b1828';
  function box(fill,x,y,w,h){
    ctx.fillStyle=fill;
    ctx.fillRect(x,y,w,h);
  }
  function poly(fill,...points){
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function label(text,fill,x,y,w,h){
    ctx.save();ctx.translate(x,y);
    ctx.font='900 100px Arial';ctx.textBaseline='middle';
    ctx.scale(w/ctx.measureText(text).width,h/74);
    ctx.transform(1,0,-.19,1,0,0);
    ctx.fillStyle=fill;ctx.fillText(text,0,4);
    ctx.restore();
  }
  function studs(x,y){
    for(const a of [x,x+9]){
      box('#041322aa',a,y,5,5);
      box('#fff8',a+1,y+3,5,2);
    }
  }
  function vents(x,y,n){
    for(let i=0;i<n;i++){
      box(black,x+i*13,y,7,22);
      box('#cff7ff',x+i*13,y,2,22);
    }
  }
  function slash(x,w,c){
    poly(c,[x,0],[x+w,0],[x+w-86,160],[x-86,160]);
  }
  function numberPlate(x,y,w,h){
    box(black,x-4,y-4,w+8,h+8);box(white,x,y,w,h);
    box(edge,x,y,9,h);
    label(number,black,x+w*.18,y+h*.52,w*.7,h*.69);
  }
  for(let i=0;i<8;i++){
    ctx.save();
    ctx.translate(0,i*160);
    box(base,0,0,1024,160);
    if(i===0){ // central spine
      box(ink,0,0,1024,160);
      poly(base,[0,0],[635,0],[522,48],[100,67]);
      poly(base,[0,160],[635,160],[522,112],[100,93]);
      box(edge,5,73,960,14);
      box(trim,10,77,960,6);
      for(const x of [128,150,674,688])box(white,x,0,5,160);
      if(name!=='TALON'){
        numberPlate(94,24,105,110);
      }
      vents(731,26,12);vents(731,112,12);
    }else if(i===1){ // long shoulder markings
      box(ink,0,0,1024,160);
      slash(255,699,base);slash(234,19,edge);
      slash(938,19,trim);
      box(trim,96,137,820,10);
      box(edge,60,21,224,6);
      box('#10253b',279,31,356,94);
      box('#74e6ff',279,31,8,94);
      label('SLIPVOLT',white,309,65,296,43);
      label('RACING','#82eaff',372,105,168,20);
      label(name,line,644,70,117,27);
      box(edge,652,94,121,5);
      vents(89,72,5);
      vents(937,75,4);
    }else if(i===2){ // wing number
      box(ink,0,0,1024,160);
      poly(base,[0,0],[527,0],[775,160],[0,160]);
      poly(edge,[232,0],[315,0],[583,160],[499,160]);
      poly(trim,[331,0],[348,0],[615,160],[598,160]);
      box(trim,33,134,922,10);
      numberPlate(521,62,204,81);
      label(name,white,762,88,178,34);
      box(edge,755,117,179,6);
      vents(86,73,6);
    }else if(i===3){ // outside cheek
      box(ink,0,0,1024,160);
      box(edge,0,117,1024,15);
      slash(43,305,base);slash(350,19,trim);
      label('SLIPVOLT',white,396,73,337,58);
      numberPlate(760,22,115,88);
      vents(906,53,5);
    }else if(i===4){
      box(ink,0,0,1024,160);
      slash(532,520,base);slash(503,23,edge);
      box(trim,0,8,1024,13);box(edge,0,27,1024,6);
      numberPlate(196,46,206,88);
      label(name,line,530,89,341,54);
      vents(310,75,7);
    }else if(i===5){
      box(ink,0,0,1024,160);box(edge,0,29,1024,71);box(trim,0,112,1024,12);
      slash(768,58,white);slash(848,35,white);
    }else if(i===6){
      box(black,0,0,1024,160);
      for(let k=0;k<12;k++){box('#293951',k*84,21,76,110);box('#677889',k*84,21,3,110);}
      box(trim,0,118,1024,5);
    }else{
      box(base,0,0,1024,160);
      slash(188,64,ink);slash(283,17,edge);
      slash(839,83,ink);slash(942,12,trim);
      box(ink,135,109,678,14);box(edge,136,126,748,6);
      label('SV / '+number,line,382,73,197,42);
      vents(621,62,7);
    }
    for(const x of [40,221,819,984]){
      box('#12233660',x,1,2,158);
      box('#ffffff66',x+2,1,2,158);
      studs(x+6,12);studs(x+6,140);
    }
    for(const y of [5,150]){box('#08162599',0,y,1024,3);box('#ffffff77',0,y+3,1024,2);}
    const g=ctx.createLinearGradient(0,0,0,160);
    g.addColorStop(0,'#06102255');g.addColorStop(.07,'#fff1');
    g.addColorStop(.47,'#fff0');g.addColorStop(1,'#0712263c');box(g,0,0,1024,160);
    ctx.restore();
  }
  return canvas.toDataURL('image/webp',.78).split(',')[1];
}
