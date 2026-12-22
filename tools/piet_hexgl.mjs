/**
 * PIET — Persistent In-RAM Ephemeral Twin for HexGL Evolution
 * Verifies:
 *   Gate 1: Falsification probes (closed port check)
 *   Gate 2: Child-Grandchild Fractal Kernel manifests & optimized GLB/IBL assets
 *   Gate 3: Chrome Multi-Viewport Layout, Zero Overflow & Zero WebGL/Console Errors
 *   Gate 4: Multi-Track Shader Switch, SVG Minimap & Draw-Call Ceiling (<= 55)
 *   Gate 5: Hangar Garage, Difficulty Class Cycle, Leaderboard & Settings Interactive State
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { portalChecks } from '../tests/piet/browser/portals.mjs';
import { featureChecks } from '../tests/piet/browser/features.mjs';
import { memoryTwin } from './pietMemory.mjs';
import { chromium } from '@playwright/test';

const ROOT = resolve(process.cwd());
const results = [];
let currentGate = '';
let browser;

function gate(name) {
  currentGate = name;
}

async function t(name, fn) {
  try {
    await fn();
    results.push({ gate: currentGate, name, ok: true });
  } catch (err) {
    results.push({ gate: currentGate, name, ok: false, error: String(err?.message || err) });
  } finally {
    if (browser) await Promise.all(browser.contexts().map(ctx => ctx.close()));
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertManifestTree(relPath, expectedLevel) {
  const abs = join(ROOT, relPath);
  assert(existsSync(abs), `Missing manifest: ${relPath}`);
  const parsed = JSON.parse(readFileSync(abs, 'utf8'));
  assert((parsed.level ?? expectedLevel) === expectedLevel, `Invalid level in ${relPath}`);
  assert(existsSync(join(abs, '..', parsed.entry)), `Missing entry for ${parsed.id}`);
  const nextLevel = expectedLevel === 'parent' ? 'child' : expectedLevel === 'child' ? 'grandchild' : null;
  for (const child of parsed.children || []) {
    if (!child.enabled) continue;
    assert(nextLevel !== null, `Tree depth exceeded at ${parsed.id}`);
    assertManifestTree(child.manifest, nextLevel);
  }
}

async function runPiet() {
  console.log('\nPIET HexGL Evolution — Chrome, Child-Grandchild & Multi-Track Verification Suite\n');

  gate('Gate 1: Falsification Probe');
  await t('Harness rejects unreachable closed port', async () => {
    let failed = false;
    try {
      await fetch('http://127.0.0.1:59996/', { signal: AbortSignal.timeout(300) });
    } catch {
      failed = true;
    }
    assert(failed, 'Expected closed port probe to throw');
  });

  gate('Gate 2: Child-Grandchild Manifests & Optimized Assets');
  await t('Root manifest and full parent -> child -> grandchild tree valid', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'fractal.manifest.json'), 'utf8'));
    assert(manifest.cells.length === 6, `Expected 6 parent cells, got ${manifest.cells.length}`);
    for (const c of manifest.cells) {
      assertManifestTree(c.manifest, 'parent');
    }
  });

  await t('Compressed Meshopt HexMKI-F GLB (< 500 KB) and dawnclouds skybox exist', () => {
    const glbPath = join(ROOT, 'public/assets/ships/hexmk1f.glb');
    assert(existsSync(glbPath), 'Missing hexmk1f.glb');
    const bytes = readFileSync(glbPath).byteLength;
    assert(bytes < 500_000, `Expected compressed hexmk1f.glb < 500 KB, got ${bytes}`);
    assert(existsSync(join(ROOT, 'public/assets/textures/dawnclouds_equirect.jpg')), 'Missing dawnclouds_equirect.jpg');
  });

  const twin = await memoryTwin();
  const baseUrl = twin.url;
  try {
    await t('Rejects absent assets in the RAM twin', async () => {
      assert((await fetch(baseUrl + 'piet-missing.glb')).status === 404, 'unexpected asset fallback');
    });
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: process.env.PIET_SOFTWARE === '1' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] : [],
    });

    gate('Gate 3: Chrome Multi-Viewport Layout & WebGL Integrity');
    for (const vp of [
      { label: 'Desktop 1280x720', width: 1280, height: 720, mobile: false },
      { label: 'Desktop 1920x1080', width: 1920, height: 1080, mobile: false },
      { label: 'Mobile Portrait 390x844', width: 390, height: 844, mobile: true },
      { label: 'Mobile Landscape 844x390', width: 844, height: 390, mobile: true },
    ]) {
      await t(`${vp.label}: zero overflow, clean HUD & zero console/network errors`, async () => {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: vp.mobile,
          isMobile: vp.mobile,
        });
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', (e) => errs.push(String(e)));
        page.on('console', (m) => {
          if (m.type() === 'error') errs.push(m.text());
        });
        page.on('response', (res) => {
          if (res.status() >= 400) errs.push(`${res.status()} ${res.url()}`);
        });

        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('[data-testid="screen-menu"]');
        await page.waitForTimeout(550);

        for (const id of ['btn-prev-track', 'btn-next-track', 'btn-race-now', 'btn-endless', ...(existsSync('src/features/dodge-traffic/index.ts') ? ['btn-dodge'] : []), 'btn-open-garage', 'btn-open-leaderboard']) {
          await page.getByTestId(id).click({ trial: true, timeout: 7000 });
        }
        const m = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
          sh: document.documentElement.scrollHeight,
          ch: document.documentElement.clientHeight,
          phase: document.getElementById('hud-root')?.dataset.phase,
          drawCalls: Number(document.getElementById('hud-root')?.dataset.drawCalls || '0'),
          minimapD: document.querySelector('[data-testid="menu-minimap-path"]')?.getAttribute('d') || '',
        }));
        assert(m.sw <= m.cw, `Horizontal overflow: scrollWidth=${m.sw} > clientWidth=${m.cw}`);
        assert(m.sh <= m.ch, `Vertical overflow: scrollHeight=${m.sh} > clientHeight=${m.ch}`);
        assert(m.phase === 'MENU', `Expected MENU phase, got ${m.phase}`);
        assert(m.minimapD.startsWith('M'), `Expected valid SVG minimap path, got "${m.minimapD}"`);
        assert(m.drawCalls > 0 && m.drawCalls <= 55, `Expected drawCalls in 1..55, got ${m.drawCalls}`);
        assert(errs.length === 0, `Errors in ${vp.label}: ${errs.join('; ')}`);
        await ctx.close();
      });
    }

    gate('Gate 4: Multi-Track Shader Switch, SVG Minimap & Render Budget');
    await t('Switches cleanly across all tracks within <= 55 draw calls and zero WebGL errors', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errs.push(m.text());
      });
      page.on('response', (res) => {
        if (res.status() >= 400) errs.push(`${res.status()} ${res.url()}`);
      });

      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="menu-track-name"]');
      await page.waitForTimeout(700);
      const expectedTracks = ['FRACTAL WARP CANYON', 'ORBITAL RING', 'EDGE OVERDRIVE', ...(existsSync('src/features/frontier-circuits/circuits.ts')?['TIDEWAY','ION GLACIER','SOLAR FORGE','ZENITH SPIRE']:[]), 'CITYSCAPE REBORN'];
      for (const name of expectedTracks) {
        await page.click('[data-testid="btn-next-track"]');
        await page.waitForTimeout(450);
        const info = await page.evaluate(() => ({
          name: document.querySelector('[data-testid="menu-track-name"]')?.textContent,
          drawCalls: Number(document.getElementById('hud-root')?.dataset.drawCalls || '0'),
          minimapD: document.querySelector('[data-testid="menu-minimap-path"]')?.getAttribute('d') || '',
        }));
        assert(info.name === name, `Expected track ${name}, got ${info.name}`);
        assert(info.minimapD.startsWith('M'), `Missing minimap SVG on ${name}`);
        assert(info.drawCalls > 0 && info.drawCalls <= 55, `Draw calls exceeded ceiling (${info.drawCalls}) on ${name}`);
        console.log(name, info.drawCalls, 'draw calls');
      }
      assert(errs.length === 0, `WebGL/Console errors on track switching: ${errs.join('; ')}`);
      await ctx.close();
    });

    gate('Gate 5: Garage Hangar, Difficulty Class & Ranks Flows');
    await t('Opens every ship in the Garage, cycles Difficulty, opens Ranks & Settings without errors', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errs.push(m.text());
      });

      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="btn-open-garage"]');

      await page.click('[data-testid="btn-open-garage"]');
      const craftCount = await page.locator('.craft-card').count();
      const roster=['feisar','halo-gt'];
      if(existsSync('src/features/falcon-fleet/hulls.ts'))roster.push('talon','dart','ray');
      roster.push('vortex-s2','phantom-x1','hex-mk1f');
      const order=await page.locator('.craft-card').evaluateAll(cards=>cards.map(c=>c.dataset.testid));
      assert(order.join()===roster.map(id=>'craft-btn-'+id).join(),'Wrong tier order');
      assert(craftCount === roster.length, `Expected ${roster.length} craft cards in Garage, got ${craftCount}`);
      for (const id of roster) {
        await page.getByTestId('craft-btn-' + id).click();
        await page.waitForSelector('#hud-root[data-garage-model="' + id + '"]');
        assert(await page.getByTestId('garage-action').isDisabled(), 'Unexpected free purchase of ' + id);
      }
      await page.mouse.move(340,250);
      await page.mouse.down();
      await page.mouse.move(480,340,{steps:5});
      await page.mouse.up();
      await page.mouse.wheel(0,-180);
      await page.getByRole('button',{name:'Reset rotation and zoom'}).click();
      assert(await page.getByTestId('garage-credits').textContent() === '0', 'Preview changed the balance');
      await page.click('[data-testid="btn-close-garage"]');

      await page.click('[data-testid="btn-diff-cycle"]');
      const diffText = await page.textContent('[data-testid="btn-diff-cycle"]');
      assert(diffText === 'CLASS: MEDIUM', `Expected CLASS: MEDIUM after cycle, got ${diffText}`);

      await page.click('[data-testid="btn-open-leaderboard"]');
      await page.waitForSelector('[data-testid="leaderboard-list"]');
      await page.click('[data-testid="btn-close-leaderboard"]');

      await page.click('[data-testid="btn-open-settings"]');
      await page.selectOption('[data-testid="opt-quality"]', 'medium');
      await page.click('[data-testid="btn-close-settings"]');
      assert(await page.textContent('[data-testid="menu-quality"]') === 'MEDIUM', 'quality did not change');
      assert(errs.length === 0, `UI errors: ${errs.join('; ')}`);
      await ctx.close();
    });

    gate('Gate 6: Feature switches, saved purchases and continuous play');
    await featureChecks(browser, baseUrl, t);
    gate('Gate 7: Portal ZIP contents and offline SDK contract');
    await portalChecks(browser,twin,t);
  } finally {
    await browser?.close();
    twin.dispose();
  }

  let passed = 0;
  let lastGate = '';
  for (const r of results) {
    if (r.gate !== lastGate) {
      lastGate = r.gate;
      console.log(`\n[${lastGate}]`);
    }
    if (r.ok) {
      passed++;
      console.log(`  PASS  ${r.name}`);
    } else {
      console.log(`  FAIL  ${r.name} -> ${r.error}`);
    }
  }
  console.log(`\nPIET SUMMARY: ${passed}/${results.length} checks passed.\n`);
  if (passed !== results.length) process.exit(1);
}

await runPiet();
