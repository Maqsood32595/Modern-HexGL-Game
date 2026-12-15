import { expect } from '@playwright/test';

// The URL belongs to the volatile Vite twin. No user's Chrome profile is used.
export async function featureChecks(browser, url, test) {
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
    await expect(root).toHaveAttribute('data-garage-model','phantom-x1');
    await expect(byId('garage-credits')).toHaveText('500');
    await click('garage-action');
    await expect(byId('garage-credits')).toHaveText('250');
    await expect(byId('garage-action')).toHaveText('EQUIP SHIP');
    await expect(byId('menu-craft-name')).toContainText('HEX MKI-F');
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
    await expect(byId('garage-name')).toHaveText('PHANTOM X1');
    await expect(byId('garage-sheet')).toContainText('STARTER STATS');
    await expect(byId('garage-action')).toContainText('EQUIPPED');
    await expect(page.locator('.still-ship')).toBeVisible();
    await click('craft-btn-feisar');
    await expect(byId('garage-action')).toBeDisabled();
    await click('btn-close-garage');
    await features();
    await click('opt-garage3d');
    await expect(byId('opt-parkedFleet')).toBeChecked();
    await expect(byId('opt-parkedFleet')).toBeEnabled();
    await click('btn-close-settings');
    await click('btn-open-garage');
    await expect(root).toHaveAttribute('data-garage-renderer','webgl2');
    await expect(root).toHaveAttribute('data-garage-model','phantom-x1');
    expect(errors).toEqual([]);
  });

  await test('Portrait feature switches, unavailable WebGPU fallback and touch layout', async () => {
    const {page, byId, click, features, errors, root} = await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.addInitScript(() => Object.defineProperty(globalThis.navigator,'gpu',{value:undefined}));
    await page.goto(url);
    await features();
    await click('opt-webgpu');
    await click('opt-pickupHud');
    await click('opt-endless');
    await expect(byId('opt-endlessRanks')).toBeDisabled();
    await click('btn-close-settings');
    await expect(byId('btn-endless')).toBeHidden();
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
    for (const name of ['FRACTAL WARP CANYON','ORBITAL RING','EDGE OVERDRIVE','CITYSCAPE REBORN']) {
      await expect(byId('hud-pos')).toHaveText(name,{timeout:60000});
      await expect(root).toHaveAttribute('data-phase','RACING');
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
    await expect(page.locator('.endless-entry .lb-meta')).toContainText('4 laps');
    expect(errors).toEqual([]);
  });
}
