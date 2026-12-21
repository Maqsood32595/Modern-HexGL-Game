import { chromium, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import process from 'node:process';
import { memoryTwin } from '../../../tools/pietMemory.mjs';

// Sample the wall time spent in the game's animation callback on the crossing
// frame. Accelerated timestamps exercise catch-up at 120 Hz. This is not FPS
// or a measurement of how long a GPU takes to present a frame.
const available=id=>existsSync('src/features/'+id+'/feature.manifest.json');
const smooth=!process.argv.includes('--stock') && available('smooth-transitions');
const expected=['FRACTAL WARP CANYON','ORBITAL RING','EDGE OVERDRIVE',available('frontier-circuits')?'TIDEWAY':'CITYSCAPE REBORN'];
const twin=await memoryTwin();
let browser;
try {
  browser=await chromium.launch({channel:'chrome'});
  for(const dodge of available('dodge-traffic')?[false,true]:[false]) {
    const page=await browser.newPage({viewport:{width:860,height:484}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({dodge,smooth})=>{
      globalThis.localStorage.setItem('hexgl_evolution_save_v1',JSON.stringify({
        slices:{'dodge-traffic':dodge,'smooth-transitions':smooth,'transition-gate':smooth,'smooth-contacts':smooth},
        settings:{qualityTier:'low'},
      }));
      const next=globalThis.requestAnimationFrame.bind(globalThis);
      const crossings=globalThis.crossings=[];
      let previous='';
      globalThis.requestAnimationFrame=fn=>next(t=>{
        const start=globalThis.performance.now();
        fn(t*25);
        const elapsed=globalThis.performance.now()-start;
        const root=globalThis.document.querySelector('#hud-root');
        if(root?.dataset.phase!=='RACING') return;
        const label=globalThis.document.querySelector('[data-testid=hud-pos]')?.textContent;
        if(label && previous && label!==previous) {
          crossings.push({label,ms:Number(elapsed.toFixed(2)),cache:Number(root.dataset.sceneCache)});
        }
        previous=label;
      });
    },{dodge,smooth});
    await page.goto(twin.url);
    await page.getByTestId(dodge?'btn-dodge':'btn-endless').click();
    await page.waitForFunction(()=>globalThis.crossings.length>=4,null,{timeout:220000});
    const rows=await page.evaluate(()=>globalThis.crossings.slice(0,4));
    expect(errors).toEqual([]);
    expect(rows.map(r=>r.label)).toEqual(expected);
    if(smooth) expect(rows.every(r=>r.cache===2)).toBe(true);
    globalThis.console.log(dodge?'Dodge':'Collection',smooth?'smooth':'stock',rows);
    await page.close();
  }
} finally {
  await browser?.close();
  twin.dispose();
}
