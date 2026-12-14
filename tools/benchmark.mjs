import { chromium } from '@playwright/test';
import { memoryTwin } from './pietMemory.mjs';

const twin = await memoryTwin();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', err => console.error(err.message));
  await page.goto(twin.url);
  await page.getByTestId('screen-menu').waitFor();
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  console.log('Headless Chrome', browser.version(), gpu);
  for (const tier of ['high', 'low']) {
    await page.getByTestId('btn-open-settings').click();
    await page.getByTestId('opt-quality').selectOption(tier);
    await page.getByTestId('btn-close-settings').click();
    await page.getByTestId('btn-race-now').click();
    await page.locator('#hud-root[data-phase=RACING]').waitFor();
    await page.waitForTimeout(1500);
    const metrics = await page.evaluate(async () => {
      const deltas = [];
      const hud = document.querySelector('#hud-root');
      const frame = () => new Promise(resolve => globalThis.requestAnimationFrame(resolve));
      const start = await frame();
      let now = start;
      let maxCalls = 0;
      do {
        const previous = now;
        now = await frame();
        if (hud.dataset.phase !== 'RACING') throw Error('Race interrupted');
        maxCalls = Math.max(maxCalls, Number(hud.dataset.drawCalls));
        deltas.push(now - previous);
      } while (now - start < 6000);
      deltas.sort((a,b) => a-b);
      return {
        frames: deltas.length, fps: +(1000 * deltas.length / (now - start)).toFixed(1),
        p95FrameMs: +deltas[Math.floor(0.95 * deltas.length)].toFixed(1), maxCalls,
      };
    });
    console.log(tier, metrics);
    await page.keyboard.press('Escape');
    await page.getByTestId('btn-pause-menu').click();
  }
} finally {
  await browser?.close();
  twin.dispose();
}
