import { existsSync } from 'node:fs';
import { expect } from '@playwright/test';

// The URL belongs to the volatile Vite twin. No user's Chrome profile is used.
export async function featureChecks(browser, url, test) {
  const available = id => existsSync('src/features/' + id + '/feature.manifest.json');
  async function open(options = {}) {
    const context = await browser.newContext({ viewport:{width:1280,height:720}, ...options });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const byId = id => page.getByTestId(id);
    const click = id => byId(id).click({timeout:12000});
    const features = async () => {
      await click('btn-open-settings');
      await click('settings-features');
    };
    return {page, byId, click, features, errors, root:page.locator('#hud-root')};
  }

  if (available('championships')&&available('time-trial')&&available('workshop')) await test('Buy a part, unlock a career event and replay a saved solo ghost on mobile',async()=>{
    const {page,byId,click,root,errors}=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.addInitScript(()=>{
      const key='hexgl_evolution_save_v1';
      if(!globalThis.localStorage.getItem(key))globalThis.localStorage.setItem(key,JSON.stringify({credits:100}));
      const raf=globalThis.requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame=fn=>raf(t=>fn(t*20));
    });
    await page.goto(url);
    await click('btn-open-garage');
    await expect(byId('tune-0')).toHaveAttribute('aria-valuenow','30');
    await click('btn-workshop');
    await click('part-0');
    await expect(byId('garage-credits')).toHaveText('100');
    await click('install-part');
    await expect(byId('part-0')).toContainText('1/3');
    await expect(byId('garage-credits')).toHaveText('45');
    await page.keyboard.press('Escape');
    await expect(byId('tune-0')).toHaveAttribute('aria-valuenow','53');
    await expect(byId('tune-1')).toHaveAttribute('aria-valuenow','30');
    await page.keyboard.press('Escape');
    await expect(byId('menu-credits')).toHaveText('45');
    await click('btn-career');
    await expect(byId('event-1')).toBeDisabled();
    await click('event-0');
    await expect(root).toHaveAttribute('data-phase','RESULTS',{timeout:70000});
    await expect(byId('career-next')).toBeVisible();
    await expect(byId('btn-stay')).toHaveCount(0);
    await expect(byId('next-seconds')).toHaveCount(0);
    if (available('winner-advance') && (await byId('res-subtitle').textContent()).includes('POS 1/')) {
      await expect(byId('career-next')).toHaveAccessibleName('Next Race');
      await expect(byId('career-next')).toContainText('FRACTAL WARP CANYON');
    }
    await click('btn-finish-menu');
    await page.reload();
    await click('btn-career');
    await expect(byId('event-1')).toBeEnabled();
    await page.keyboard.press('Escape');
    await click('btn-trial');await click('trial-start');
    await expect(root).toHaveAttribute('data-phase','RESULTS',{timeout:70000});
    await expect(byId('next-seconds')).toHaveCount(0);
    await click('btn-finish-menu');
    await page.reload();await click('btn-trial');
    await expect(byId('trial-panel')).toContainText('Beat your ghost');
    await click('trial-start');
    await expect(byId('hud-pos')).toHaveText('TIME TRIAL',{timeout:18000});
    expect(errors).toEqual([]);
  });

  if(available('workshop'))await test('Preview, install, switch ships and restore only purchased upgrades',async()=>{
    const {page,byId,click,root,errors}=await open({viewport:{width:844,height:390}});
    await page.addInitScript(()=>{
      const key='hexgl_evolution_save_v1';
      if(!globalThis.localStorage.getItem(key))globalThis.localStorage.setItem(key,JSON.stringify({
        credits:505,unlockedCrafts:['feisar','phantom-x1'],
      }));
    });
    await page.goto(url);
    await click('btn-open-garage');
    for(const slot of [0,1,2,6])await expect(byId('tune-'+slot)).toHaveAttribute('aria-valuenow','30');
    await click('btn-workshop');
    await click('part-1');
    if(available('upgrade-visuals')){
      await expect(byId('part-badge')).toContainText('PREVIEW');
      await click('preview-part');
      await expect(byId('part-badge')).toBeHidden();
    }
    await expect(byId('garage-credits')).toHaveText('505');
    for(const [level,pct,coins] of [[1,53,450],[2,77,310],[3,100,0]]){
      await click('install-part');
      await expect(byId('garage-credits')).toHaveText(String(coins));
      await expect(byId('part-1')).toContainText(level+'/3');
      await expect(byId('tune-1')).toHaveAttribute('aria-valuenow',String(pct));
    }
    await expect(byId('install-part')).toBeDisabled();
    await click('craft-btn-phantom-x1');
    await expect(root).toHaveAttribute('data-garage-model','phantom-x1');
    await expect(byId('workshop-panel')).toBeHidden();
    await expect(byId('tune-1')).toHaveAttribute('aria-valuenow','30');
    await expect(byId('btn-workshop')).toBeDisabled();
    await click('garage-action');
    await click('btn-workshop');
    await expect(byId('part-1')).toContainText('0/3');
    await expect(byId('install-part')).toBeDisabled();
    await click('btn-workshop');
    await page.reload();
    await click('btn-open-garage');
    await click('craft-btn-feisar');
    await expect(byId('tune-1')).toHaveAttribute('aria-valuenow','100');
    await expect(byId('garage-credits')).toHaveText('0');
    await expect(byId('garage-sheet')).toContainText('379');
    expect(errors).toEqual([]);
  });

  if(available('pilot-name'))await test('Changing the ship name persists through reload and clears back to the team name',async()=>{
    const {page,byId,click,root,errors,features}=await open();
    await page.goto(url);
    await click('btn-open-settings');
    await expect(byId('pilot-name')).toHaveValue('');
    await byId('pilot-name').fill('Pilot 27');
    await click('btn-close-settings');
    await page.reload();
    await click('btn-open-leaderboard');
    await expect(byId('opt-callsign')).toHaveValue('PILOT 27');
    await click('btn-close-leaderboard');
    await click('btn-open-garage');
    await expect(byId('garage-pilot-name')).toHaveValue('PILOT 27');
    for(const id of ['feisar','halo-gt','talon','dart','ray','vortex-s2','phantom-x1','hex-mk1f']){
      if(!await byId('craft-btn-'+id).count())continue;
      await click('craft-btn-'+id);
      await expect(root).toHaveAttribute('data-garage-model',id);
    }
    for(const enabled of [false,true]){
      await click('btn-close-garage');
      await features();
      await click('opt-pilot-name');
      await click('opt-tierOrder');
      await click('btn-close-settings');
      await click('btn-open-garage');
      await expect(byId('garage-pilot-name')).toHaveCount(enabled?1:0);
      if(enabled)await expect(byId('garage-pilot-name')).toHaveValue('PILOT 27');
      await expect(page.locator('.craft-card').first()).toHaveAttribute('data-testid',enabled?'craft-btn-feisar':'craft-btn-hex-mk1f');
      await expect(byId('garage-name')).toHaveText('FEISAR');
    }
    await click('btn-close-garage');
    await click('btn-open-settings');
    await byId('pilot-name').fill('');
    await click('btn-close-settings');
    await page.reload();
    await click('btn-open-settings');
    await expect(byId('pilot-name')).toHaveValue('');
    expect(errors).toEqual([]);
    await page.close();
  });

  await test('Buy, equip and reload with fresh saved coins in an isolated profile', async () => {
    const {page, byId, click, features, errors, root} = await open();
    await page.addInitScript(() => {
      const key = 'hexgl_evolution_save_v1';
      if (!globalThis.localStorage.getItem(key)) globalThis.localStorage.setItem(key, JSON.stringify({
        credits:500, bestRaceSec:74, unlockedCrafts:['hex-mk1f'],
      }));
    });
    await page.goto(url);
    await features();
    await click('setup-B');
    await expect(byId('setup-B')).toHaveAttribute('aria-pressed','true');
    await click('opt-pickupHud');
    await click('setup-A');
    await expect(byId('opt-pickupHud')).toBeChecked();
    await click('setup-B');
    await expect(byId('opt-pickupHud')).not.toBeChecked();
    await click('setup-reset');
    await expect(byId('opt-pickupHud')).toBeChecked();
    await click('setup-reset');
    await expect(byId('opt-pickupHud')).not.toBeChecked();
    await click('setup-A');
    await click('btn-close-settings');
    await click('btn-open-garage');
    await page.keyboard.press('ArrowRight');
    await expect(root).toHaveAttribute('data-garage-model','halo-gt');
    await expect(byId('garage-credits')).toHaveText('500');
    await click('garage-action');
    await expect(byId('garage-credits')).toHaveText('250');
    await expect(byId('garage-action')).toHaveText('EQUIP SHIP');
    await expect(byId('menu-craft-name')).toContainText('FEISAR');
    await click('garage-action');
    await expect(byId('garage-action')).toBeDisabled();
    await page.keyboard.press('Escape');
    await features();
    await click('opt-garage3d');
    await expect(byId('opt-parkedFleet')).toBeDisabled();
    await click('opt-coinProgression');
    await click('opt-tierBonuses');
    await click('btn-close-settings');
    await page.reload();
    await click('btn-open-garage');
    await expect(root).toHaveAttribute('data-garage-renderer','static');
    await expect(byId('garage-credits')).toHaveText('250');
    await expect(byId('garage-name')).toHaveText('HALO GT');
    await expect(byId('garage-sheet')).toContainText('STARTER STATS');
    await expect(byId('garage-action')).toContainText('EQUIPPED');
    await expect(page.locator('.still-ship')).toBeVisible();
    await click('craft-btn-hex-mk1f');
    await expect(byId('garage-action')).toBeDisabled();
    await click('btn-close-garage');
    await features();
    await click('opt-garage3d');
    await expect(byId('opt-parkedFleet')).toBeChecked();
    await expect(byId('opt-parkedFleet')).toBeEnabled();
    await click('btn-close-settings');
    await click('btn-open-garage');
    await expect(root).toHaveAttribute('data-garage-renderer','webgl2');
    await expect(root).toHaveAttribute('data-garage-model','halo-gt');
    expect(errors).toEqual([]);
  });

  await test('Portrait feature switches, unavailable WebGPU fallback and touch layout', async () => {
    const {page, byId, click, features, errors, root} = await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.addInitScript(() => Object.defineProperty(globalThis.navigator,'gpu',{value:undefined}));
    await page.goto(url);
    await features();
    await click('opt-webgpu');
    await click('opt-pickupHud');
    await expect(byId('opt-endlessRanks')).toBeEnabled();
    await click('btn-close-settings');
    await expect(byId('btn-endless')).toBeInViewport({ratio:1});
    if(available('dodge-traffic')) await expect(byId('btn-dodge')).toBeInViewport({ratio:1});
    await click('btn-open-garage');
    await byId('craft-btn-halo-gt').tap();
    await expect(root).toHaveAttribute('data-garage-model','halo-gt');
    await expect(root).toHaveAttribute('data-garage-renderer','webgl2');
    await expect(byId('garage-action')).toBeInViewport();
    await click('btn-close-garage');
    await click('btn-race-now');
    await expect(byId('pickup-bar')).toBeHidden();
    await expect(root).toHaveAttribute('data-phase','RACING',{timeout:16000});
    const pause = await byId('btn-pause').boundingBox();
    const brake = await byId('touch-brake').boundingBox();
    expect(brake.y).toBeGreaterThan(pause.y + pause.height);
    expect(errors).toEqual([]);
  });

  if (available('circuit-totals')) await test('Circuit laps, misses and finish coins reconcile with the garage',async () => {
    const {page,byId,click,features,root,errors}=await open({viewport:{width:940,height:540}});
    await page.addInitScript(()=>{
      const next=globalThis.requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame=fn=>next(t=>fn(t*24));
    });
    await page.goto(url);
    await click('btn-diff-cycle');
    await expect(byId('btn-diff-cycle')).toHaveText('CLASS: MEDIUM');
    await features();
    if (available('earned-coins')) await expect(byId('opt-earned-coins')).toBeChecked();
    if (available('rail-damage')) await click('opt-rail-damage');
    await click('btn-close-settings');
    await click('btn-race-now');
    await expect(root).toHaveAttribute('data-phase','RACING',{timeout:20000});
    await expect(byId('speed-count')).toHaveText(/^\d+\/10$/);
    await expect(byId('race-speed')).toHaveText(/^\d+\/30$/);
    await expect(byId('race-health')).toHaveText(/^\d+\/6$/);
    await expect(byId('circuit-report')).toBeVisible({timeout:120000});
    for (const [kind,each] of [['speed',10],['health',2]]) {
      const cells=await byId('result-'+kind).locator('td').allTextContents();
      expect(cells).toHaveLength(5);
      const got=cells.slice(0,3).reduce((total,value)=>total+Number(value.split('/')[0]),0);
      expect(cells[3]).toBe(got+'/'+(each*3));
      expect(Number(cells[4])).toBe(each*3-got);
    }
    const coins=Number(await byId('res-credits').textContent());
    if (available('earned-coins')) {
      expect(coins).toBeGreaterThanOrEqual(16);
      expect(coins).toBeLessThanOrEqual(45);
    }
    await page.reload();
    await expect(byId('menu-credits')).toHaveText(String(coins));
    expect(errors).toEqual([]);
  });

  if (available('dodge-traffic')) await test('Dodge replaces counters, saves passes, and restores collection mode',async () => {
    const {page,byId,click,features,root,errors} = await open({viewport:{width:960,height:540}});
    await page.addInitScript(() => {
      const next = globalThis.requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame = fn => next(t => fn(t*24));
    });
    await page.goto(url);
    await expect(byId('btn-diff-cycle')).toHaveText('CLASS: EASY');
    for (const label of ['MEDIUM','HARD','EASY']) {
      await click('btn-diff-cycle');
      await expect(byId('btn-diff-cycle')).toHaveText('CLASS: ' + label);
    }
    await features();
    await byId('feature-filter').selectOption('Endless');
    const penalty = available('dodge-penalty');
    if (penalty) await expect(byId('opt-dodge-penalty')).toBeChecked();
    if (available('dodge-damage')) await expect(byId('opt-dodge-damage')).toBeChecked();
    await click('btn-close-settings');
    await expect(byId('btn-endless')).toHaveText('ENDLESS');
    await expect(byId('btn-dodge')).toHaveText('DODGE');
    await click('btn-dodge');
    await expect(root).toHaveAttribute('data-phase','RACING',{timeout:20000});
    await expect(byId('pickup-bar')).toBeHidden();
    await expect(byId('dodge-bar')).toBeVisible();
    if (available('smooth-transitions')) await expect(root).toHaveAttribute('data-scene-cache','2');
    await expect(byId('dodged-count')).toHaveText(/^[1-9]\d*$/,{timeout:30000});
    await click('btn-pause');
    const score = Number(await byId('dodged-count').textContent());
    const best = Number((await byId('dodge-best').textContent()).replace('BEST ',''));
    expect(best).toBeGreaterThanOrEqual(score);
    expect(best).toBeGreaterThan(0);
    await expect(byId('dodge-label')).toHaveText(penalty ? 'SCORE' : 'DODGED');
    await click('btn-pause-menu');
    await page.reload();
    if(available('dodge-payouts'))expect(Number(await byId('menu-credits').textContent())).toBeGreaterThanOrEqual(best);
    await click('btn-open-leaderboard');
    await click('rank-dodge');
    await expect(page.locator('.dodge-entry .lb-time')).toHaveText(best+(penalty ? ' PTS' : ' DODGED'));
    await click('rank-endless');
    await expect(page.locator('.dodge-entry')).toHaveCount(0);
    await click('btn-close-leaderboard');
    await click('btn-endless');
    await expect(byId('pickup-bar')).toBeVisible();
    await expect(byId('dodge-bar')).toBeHidden();
    await expect(byId('speed-best')).toHaveText('BEST 0');
    expect(errors).toEqual([]);
  });

  if (['endless-payouts','pickup-guide','pickup-feedback'].every(available)) {
    await test('Setup B shows the approach guide and banks real pad rewards during flight',async () => {
      const {page,byId,click,features,root,errors} = await open();
      await page.goto(url);
      await features();
      await click('setup-B');
      await expect(byId('opt-endless-payouts')).toBeChecked();
      if(available('gold-tokens')){
        await expect(byId('opt-gold-tokens')).toBeChecked();
        await click('opt-gold-tokens');
        await expect(byId('opt-endless-payouts')).toBeChecked();
        await expect(byId('opt-coinProgression')).toBeChecked();
        await click('opt-gold-tokens');
      }
      await click('btn-close-settings');
      await click('btn-endless');
      await expect(root).toHaveAttribute('data-phase','RACING',{timeout:20000});
      if (available('coin-detail') && available('gold-tokens')) {
        await expect(root).toHaveAttribute('data-coin-model','minted');
      }
      await expect(byId('pad-guide')).toContainText('CENTER');
      await expect(byId('coin-feedback')).toContainText('COIN',{timeout:15000});
      await click('btn-pause');
      await click('btn-pause-menu');
      await page.reload();
      await expect(byId('menu-credits')).toHaveText(/^[1-9]\d*$/);
      expect(errors).toEqual([]);
    });
  }

  await test('Endless crosses every scene without stopping and restores the live ranking after reload', async () => {
    const {page, byId, click, root, errors} = await open({viewport:{width:920,height:540}});
    // Only advance frame timestamps. The production clock still limits each
    // render to 30 real 120 Hz simulation steps. Use no game state hooks.
    await page.addInitScript(() => {
      const next = globalThis.requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame = fn => next(t => fn(t * 32));
    });
    await page.goto(url);
    await click('btn-endless');
    await expect(root).toHaveAttribute('data-phase','RACING',{timeout:15000});
    await expect(byId('speed-count')).toHaveText(/^[1-9]\d*$/,{timeout:15000});
    await expect(byId('health-count')).toHaveText(/^\d+$/);
    let speed = Number(await byId('speed-count').textContent());
    let health = Number(await byId('health-count').textContent());
    const firstPath = await byId('race-minimap-path').getAttribute('d');
    const tour=['FRACTAL WARP CANYON','ORBITAL RING','EDGE OVERDRIVE',
      ...(available('frontier-circuits')?['TIDEWAY','ION GLACIER','SOLAR FORGE','ZENITH SPIRE']:[]),'CITYSCAPE REBORN'];
    for (const name of tour) {
      await expect(byId('hud-pos')).toHaveText(name,{timeout:60000});
      await expect(root).toHaveAttribute('data-phase','RACING');
      if (available('smooth-transitions')) await expect(root).toHaveAttribute('data-scene-cache','2');
      expect(Number(await root.getAttribute('data-draw-calls'))).toBeLessThanOrEqual(55);
      const nextSpeed = Number(await byId('speed-count').textContent());
      const nextHealth = Number(await byId('health-count').textContent());
      expect(nextSpeed).toBeGreaterThanOrEqual(speed);
      expect(nextHealth).toBeGreaterThanOrEqual(health);
      speed = nextSpeed;
      health = nextHealth;
      if (name === 'FRACTAL WARP CANYON') await expect(byId('race-minimap-path')).not.toHaveAttribute('d',firstPath);
    }
    await click('btn-pause');
    const total = Number(await byId('speed-count').textContent());
    await expect(byId('speed-best')).toHaveText('BEST ' + total);
    await click('btn-pause-menu');
    await page.reload();
    await click('btn-open-leaderboard');
    await click('rank-endless');
    await expect(page.locator('.endless-entry')).toHaveCount(1);
    await expect(page.locator('.endless-entry .lb-time')).toHaveText(total+' SPEED');
    await expect(page.locator('.endless-entry .lb-meta')).toContainText(tour.length+' laps');
    expect(errors).toEqual([]);
  });
}
