// Native modal focus and Escape work on keyboard, touch and game embeds.
export function drivePanel(hud:HTMLElement|undefined,id:string,title:string,draw:(panel:HTMLDialogElement)=>void){
  if(!hud)return;
  const doc=hud.ownerDocument,panel=doc.createElement('dialog'),button=doc.createElement('button');
  panel.className='drive-panel';
  panel.dataset.testid=id+'-panel';
  panel.setAttribute('aria-label',title);
  button.type='button';button.textContent=title;button.dataset.testid='btn-'+id;
  hud.querySelector('.extras')?.append(button);hud.append(panel);
  button.onclick=()=>{draw(panel);panel.showModal();};
  return {button,panel,dispose(){panel.close();panel.remove();button.remove();}};
}
export function heading(title:string){
  return '<form method="dialog"><button class="back">Back</button></form><h2>'+title+'</h2>';
}
