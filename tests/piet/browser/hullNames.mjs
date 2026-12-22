// Exercise the live production bundle with throwaway saves, including a
// purchase of every locked hull. No edits to the user's real garage.
import { chromium,expect } from '@playwright/test';
import { memoryTwin } from '../../../tools/pietMemory.mjs';
import { argv } from 'node:process';
import console from 'node:console';
import { mkdirSync } from 'node:fs';

const twin=await memoryTwin();
globalThis.gc?.();
const browser=await chromium.launch({channel:'chrome',args:['--disable-crashpad-for-testing','--renderer-process-limit=1']});
const capture=argv.includes('--screens');
const errors=[];
const out='.local/hull-view';
if(capture)mkdirSync(out,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  page.setDefaultTimeout(55000);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  const by=id=>page.getByTestId(id);
  const click=id=>by(id).click();
  const shot=async name=>{
    if(!capture)return;
    await page.waitForTimeout(275);
    await page.screenshot({path:out+'/'+name+'.jpg',quality:95});
  };
  await page.addInitScript(()=>{
    const key='hexgl_evolution_save_v1';
    if(!globalThis.localStorage.getItem(key))globalThis.localStorage.setItem(key,JSON.stringify({
      credits:14000,slices:{autoRotate:false,parkedFleet:false},settings:{reducedMotion:true,qualityTier:'low'}
    }));
    // Follow the painted canvas all the way into the GPU upload.
    const marks=new WeakMap();
    const fill=globalThis.CanvasRenderingContext2D.prototype.fillText;
    globalThis.CanvasRenderingContext2D.prototype.fillText=function(...args){
      const label=String(args[0]).replaceAll(' ','');
      if(['MAQSOOD','SLIPVOLT','RACING'].includes(label))marks.set(this.canvas,label);
      return fill.apply(this,args);
    };
    globalThis.uploads=[];
    for(const method of ['texImage2D','texSubImage2D']){
      const orig=globalThis.WebGL2RenderingContext.prototype[method];
      globalThis.WebGL2RenderingContext.prototype[method]=function(...args){
        const mark=marks.get(args.at(-1));
        if(mark)globalThis.uploads.push(mark);
        return orig.apply(this,args);
      };
    }
  });
  const wait=()=>page.waitForFunction(()=>globalThis.uploads.includes('MAQSOOD'));
  const reset=()=>page.evaluate(()=>{globalThis.uploads=[];});
  const root=page.locator('#hud-root');
  page.on('crash',()=>console.error('Renderer process crashed'));
  await page.goto(twin.url);
  console.log('Loaded the in-memory build');
  await click('btn-open-garage');
  await expect(root).toHaveAttribute('data-garage-model','feisar',{timeout:25000});
  const name=by('garage-pilot-name');
  await name.fill('Maqsood');await name.press('Enter');
  await wait();
  const ids=await page.locator('.craft-card').evaluateAll(cards=>cards.map(c=>c.dataset.testid.slice(10)));
  expect(ids).toEqual(['feisar','halo-gt','talon','dart','ray','vortex-s2','phantom-x1','hex-mk1f']);
  for(const id of ids){
    console.log('Checking',id);
    await reset();
    await click('craft-btn-'+id);
    await expect(root).toHaveAttribute('data-garage-model',id,{timeout:25000});
    await wait();
    await shot('garage-'+id);
    console.log('Garage',id);
    if(id!=='feisar'){
      await expect(by('garage-action')).toContainText('UNLOCK');
      await click('garage-action');
      await expect(by('garage-action')).toContainText('EQUIP SHIP');
      await click('garage-action');
    }
    await expect(by('garage-action')).toContainText('EQUIPPED');
    await reset();
    await click('btn-close-garage');
    await click('btn-race-now');
    await expect(root).toHaveAttribute('data-phase','RACING',{timeout:32000});
    await wait();
    await shot('race-'+id);
    await click('btn-pause');await click('btn-pause-menu');
    await click('btn-open-garage');
    await expect(name).toHaveValue('MAQSOOD');
    console.log('PASS: preview, equipment and race paint',id);
  }
  await page.reload();
  await click('btn-open-garage');
  await expect(name).toHaveValue('MAQSOOD');
  await expect(root).toHaveAttribute('data-garage-model','hex-mk1f',{timeout:25000});
  for(const [width,height] of [[390,844],[320,568],[844,390]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(280);
    const rect=await name.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x+rect.width).toBeLessThanOrEqual(width);
    await expect(by('craft-btn-hex-mk1f')).toBeInViewport({ratio:.95});
    await shot('size-'+width);
  }
  await reset();
  await name.fill('');await name.press('Enter');
  await page.waitForFunction(()=>globalThis.uploads.includes('RACING'));
  await shot('cleared');
  await click('btn-close-garage');
  await page.reload();
  await click('btn-open-settings');
  await expect(by('pilot-name')).toHaveValue('');
  expect(errors).toEqual([]);
  console.log('PASS: persistence, mobile layouts, clearing and team paint');
}finally{
  await browser.close();
  twin.dispose();
}
