import { expect } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { extname } from 'node:path';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { bridgeUrl, checkFiles, portals } from '../../../tools/portalArchive.mjs';

const types={'.css':'text/css','.html':'text/html','.js':'application/javascript',
  '.json':'application/json','.glb':'model/gltf-binary','.svg':'image/svg+xml','.webp':'image/webp',
  '.jpg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff'};

// Run from the actual ZIP contents. Fulfill the SDK locally so no portal
// receives a test session, gameplay event, save, ad request or identifier.
export async function portalChecks(browser,twin,test) {
  await test('Package guard rejects invalid roots, filenames and size',async ()=>{
    const root={'index.html':new Uint8Array(1)};
    expect(()=>checkFiles({'nested/index.html':root['index.html']})).toThrow(/root/);
    expect(()=>checkFiles({...root,'é.glb':new Uint8Array()})).toThrow(/Unexpected/);
    expect(()=>checkFiles({...root,'big.glb':new Uint8Array(20_000_000)})).toThrow(/exceed/);
  });
  for(const portal of portals) await test('Launch '+portal+' from a memory archive',async ()=>{
    const {bytes,size,count}=twin.archive(portal);
    const files=unzipSync(bytes);
    expect(size).toBeLessThanOrEqual(20_000_000);
    expect(count).toBeLessThanOrEqual(1500);
    const playgama=portal==='playgama';
    expect(strFromU8(files['index.html']).includes(bridgeUrl)).toBe(playgama);
    expect(!!files['playgama-bridge-config.json']).toBe(playgama);
    const errors=[];
    const page=await browser.newPage({viewport:{width:920,height:530}});
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(playgama && url.href===bridgeUrl) {
        return route.fulfill({contentType:'application/javascript',body:`
          window.calls=[];
          window.bridge={
            async initialize(){
              const config=await (await fetch('./playgama-bridge-config.json')).json();
              if(config.device.supportedOrientations.length===2) calls.push('init');
            },
            platform:{sendMessage(msg){calls.push(msg)}},
            storage:{async get(){return [null]}, async set(){calls.push('save')}}
          };`});
      }
      const name=url.pathname.slice(1)||'index.html';
      if(url.origin+'/'!==twin.url || !files[name]) {
        errors.push(url.href);
        return route.abort();
      }
      return route.fulfill({body:Buffer.from(files[name]),contentType:types[extname(name)]??'application/octet-stream'});
    });
    await page.goto(twin.url);
    await expect(page.getByTestId('btn-race-now')).toBeVisible();
    if (playgama) {
      await page.getByTestId('btn-race-now').click();
      await expect(page.locator('#hud-root')).toHaveAttribute('data-phase','RACING',{timeout:20000});
      await page.getByTestId('btn-pause').click();
      await page.getByTestId('btn-pause-menu').click();
      const events=await page.evaluate(()=>globalThis.calls);
      expect(events.filter(x=>x!=='save').slice(0,4)).toEqual(['init','game_ready','gameplay_started','gameplay_stopped']);
    } else await expect(page.getByTestId('btn-menu-full-boost')).toBeHidden();
    expect(errors).toEqual([]);
  });
}
