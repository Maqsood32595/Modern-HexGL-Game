import { expect, test } from '@playwright/test';

test('maintains stability across 30 instant restarts without leaking errors or DOM nodes', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.click('[data-testid="btn-race-now"]');

  const baselineNodes = await page.evaluate(() => document.querySelectorAll('*').length);

  for (let i = 0; i < 30; i++) {
    await page.click('[data-testid="btn-pause"]');
    await page.click('[data-testid="btn-pause-restart"]');
  }

  const finalNodes = await page.evaluate(() => document.querySelectorAll('*').length);
  expect(finalNodes - baselineNodes).toBeLessThanOrEqual(5);
  expect(errors).toEqual([]);
});
