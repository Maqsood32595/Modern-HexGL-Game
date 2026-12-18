import { chromium,expect } from '@playwright/test';
import { gzipSync } from 'node:zlib';
import { memoryTwin } from './pietMemory.mjs';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';

const twin=await memoryTwin();
let browser;
try{
  browser=await chromium.launch({channel:'chrome'});
  for(const [width,height] of [[1366,768],[390,844]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<500});
    const page=await context.newPage(),requests=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{requests.push((async()=>{
      const path=new URL(r.url()).pathname;
      const b=await r.body();
      return {path,raw:b.length,gzip:Math.min(b.length,gzipSync(Buffer.from(b),{level:9}).length)};
    })());});
    await page.goto(twin.url);
    await page.getByTestId('btn-race-now').waitFor();
    await page.waitForTimeout(1300);
    await page.getByTestId('btn-race-now').click();
    await expect(page.locator('#hud-root')).toHaveAttribute('data-phase','RACING',{timeout:25000});
    await page.waitForTimeout(1200);
    const rows=await Promise.all(requests);
    const raw=rows.reduce((n,r)=>n+r.raw,0);
    const gzip=rows.reduce((n,r)=>n+r.gzip,0);
    const frames=await page.evaluate(async()=>{
      const times=[];
      for(let i=0;i<61;i++)times.push(await new Promise(r=>globalThis.requestAnimationFrame(r)));
      const elapsed=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
      return {medianFrameMs:elapsed[30].toFixed(1),p95FrameMs:elapsed[56].toFixed(1)};
    });
    console.log({width,raw,gzip,assets:rows.length,...frames,meshes:rows.filter(r=>r.path.endsWith('.glb'))});
    expect(errors).toEqual([]);
    expect(gzip).toBeLessThan(2_000_000);
    expect(rows.some(r=>r.path.includes('webgpu'))).toBe(false);
    await context.close();
  }
}finally{await browser?.close();twin.dispose();}
