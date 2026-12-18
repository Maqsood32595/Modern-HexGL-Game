// Render team colours for slots four to eight. Leave the supplied first three untouched.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,open:false}});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/tools/fleet/preview.html');
  await page.waitForFunction(()=>globalThis.previews);
  const assets=await page.evaluate(()=>globalThis.previews);
  for(const id of ['feisar','halo-gt','talon','dart','ray']){
    writeFileSync('public/assets/ships/'+id+'.webp',Buffer.from(assets[id],'base64'));
  }
}finally{await browser?.close();await server.close();}
