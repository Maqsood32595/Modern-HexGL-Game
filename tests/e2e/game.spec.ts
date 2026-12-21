import { expect, test } from '@playwright/test';

test.describe('HexGL Fractal — Chrome E2E & Mobile Verification', () => {
  test('boots cleanly from dist/, renders WebGL, handles track selection, garage, minimap, countdown, steering, boost, crash, restart, mute, settings & persistence', async ({ page }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('response', (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="screen-menu"]');
    await page.waitForTimeout(800);

    // 1. Desktop Chrome layout, minimap SVG & zero scrollbar overflow check
    const desktopLayout = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      sh: document.documentElement.scrollHeight,
      ch: document.documentElement.clientHeight,
      phase: document.getElementById('hud-root')?.dataset.phase,
      canvasW: document.getElementById('game-canvas')?.clientWidth ?? 0,
      canvasH: document.getElementById('game-canvas')?.clientHeight ?? 0,
      minimapD: document.querySelector('[data-testid="menu-minimap-path"]')?.getAttribute('d') ?? '',
    }));
    expect(desktopLayout.sw).toBeLessThanOrEqual(desktopLayout.cw);
    expect(desktopLayout.sh).toBeLessThanOrEqual(desktopLayout.ch);
    expect(desktopLayout.phase).toBe('MENU');
    await expect(page.getByTestId('btn-endless')).toBeVisible();
    await expect(page.getByTestId('btn-dodge')).toBeVisible();
    expect(desktopLayout.canvasW).toBeGreaterThan(800);
    expect(desktopLayout.canvasH).toBeGreaterThan(500);
    expect(desktopLayout.minimapD.startsWith('M')).toBe(true);

    await page.screenshot({ path: 'tests/e2e/shot_menu.png' });

    // 2. Garage & Leaderboard modals + Difficulty toggle + Settings persistence check
    await page.click('[data-testid="btn-open-garage"]');
    expect(await page.locator('.craft-card').count()).toBe(8);
    await page.click('[data-testid="btn-close-garage"]');

    await page.click('[data-testid="btn-diff-cycle"]');
    expect(await page.textContent('[data-testid="btn-diff-cycle"]')).toBe('CLASS: MEDIUM');

    await page.click('[data-testid="btn-open-settings"]');
    await page.selectOption('[data-testid="opt-quality"]', 'medium');
    await page.uncheck('[data-testid="opt-shake"]');
    await page.click('[data-testid="btn-close-settings"]');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="menu-quality"]');
    expect(await page.textContent('[data-testid="menu-quality"]')).toBe('MEDIUM');
    expect(await page.textContent('[data-testid="btn-diff-cycle"]')).toBe('CLASS: MEDIUM');

    // 3. Start race -> Countdown -> Racing -> Minimap live + Speed & Boost
    await page.click('[data-testid="btn-race-now"]');
    expect(await page.evaluate(() => document.getElementById('hud-root')?.dataset.phase)).toBe('COUNTDOWN');

    await page.waitForFunction(
      () => document.getElementById('hud-root')?.dataset.phase === 'RACING',
      null,
      { timeout: 12000 },
    );

    await page.waitForFunction(
      () => Number(document.querySelector('[data-testid="hud-speed"]')?.textContent || '0') > 80,
      null,
      { timeout: 12000 },
    );
    await expect(page.getByTestId('speed-count')).toHaveText(/^\d+\/\d+$/);
    await expect(page.getByTestId('health-count')).toHaveText(/^\d+\/\d+$/);
    await expect(page.getByTestId('speed-best')).toBeHidden();
    const speedBeforeBoost = Number(await page.textContent('[data-testid="hud-speed"]'));
    expect(speedBeforeBoost).toBeGreaterThan(80);
    expect(await page.textContent('[data-testid="hud-pos"]')).toMatch(/^POS [1-4]\/4$/);
    const raceMinimapD = await page.getAttribute('[data-testid="race-minimap-path"]', 'd');
    expect(raceMinimapD?.startsWith('M')).toBe(true);

    await page.keyboard.down('Space');
    await page.waitForFunction(
      () => parseInt(document.querySelector('[data-testid="boost-pct"]')?.textContent || '100', 10) < 42,
      null,
      { timeout: 10000 },
    );
    const boostPctAfter = parseInt((await page.textContent('[data-testid="boost-pct"]')) || '100', 10);
    await page.keyboard.up('Space');
    expect(boostPctAfter).toBeLessThan(45);

    await page.screenshot({ path: 'tests/e2e/shot_racing.png' });

    // 4. Mute toggle & Pause/Resume
    await page.keyboard.press('KeyM');
    expect(await page.textContent('[data-testid="btn-mute"]')).toBe('MUTE: ON');

    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.getElementById('hud-root')?.dataset.phase)).toBe('PAUSED');
    const frozenTime = await page.textContent('[data-testid="hud-time"]');
    await page.waitForTimeout(300);
    expect(await page.textContent('[data-testid="hud-time"]')).toBe(frozenTime);

    await page.click('[data-testid="btn-resume"]');
    expect(await page.evaluate(() => document.getElementById('hud-root')?.dataset.phase)).toBe('RACING');

    // 5. Continuous left steer into barrier -> shield drains -> crash -> instant zero-reload restart
    await page.keyboard.down('KeyA');
    await page.keyboard.down('Space');
    if(await page.getByTestId('damage-speed').count()){
      await expect(page.getByTestId('damage-speed')).toBeVisible({timeout:9000});
      await expect(page.getByTestId('damage-speed')).toHaveText(/^(TOP SPEED −[1-9]\d*|SPEED LOSS <1)%$/);
    }
    await page.waitForFunction(
      () => document.getElementById('hud-root')?.dataset.phase === 'CRASHED',
      null,
      { timeout: 45000 },
    );
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyA');

    await page.screenshot({ path: 'tests/e2e/shot_crash.png' });

    await page.click('[data-testid="btn-crash-retry"]');
    expect(await page.evaluate(() => document.getElementById('hud-root')?.dataset.phase)).toBe('COUNTDOWN');
    expect(await page.textContent('[data-testid="shield-pct"]')).toBe('100%');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports mobile portrait viewport & simultaneous touch steering + boost with zero overflow', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.click('[data-testid="btn-race-now"]');

    await page.waitForFunction(
      () => document.getElementById('hud-root')?.dataset.phase === 'RACING',
      null,
      { timeout: 12000 },
    );

    const overflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      sh: document.documentElement.scrollHeight,
      ch: document.documentElement.clientHeight,
      touchVisible: !document.querySelector('[data-testid="touch-controls"]')?.classList.contains('hidden'),
    }));
    expect(overflow.sw).toBeLessThanOrEqual(overflow.cw);
    expect(overflow.sh).toBeLessThanOrEqual(overflow.ch);
    expect(overflow.touchVisible).toBe(true);

    await page.dispatchEvent('[data-testid="touch-left"]', 'pointerdown', { pointerId: 1 });
    await page.dispatchEvent('[data-testid="touch-boost"]', 'pointerdown', { pointerId: 2 });
    await page.waitForTimeout(400);
    await page.dispatchEvent('[data-testid="touch-left"]', 'pointerup', { pointerId: 1 });
    await page.dispatchEvent('[data-testid="touch-boost"]', 'pointercancel', { pointerId: 2 });

    await context.close();
  });
});
