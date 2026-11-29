import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type CanvasSample = {
  ok: boolean;
  reason: string;
  variance?: number;
  colorBuckets?: number;
};

async function sampleCanvas(page: import('@playwright/test').Page): Promise<CanvasSample> {
  const canvas = page.locator('#game-canvas');
  const box = await canvas.boundingBox();
  if (!box || box.width < 32 || box.height < 32) {
    return { ok: false, reason: 'canvas-too-small' };
  }

  const buffer = await canvas.screenshot();
  const png = PNG.sync.read(buffer);
  let min = 255;
  let max = 0;
  let alphaPixels = 0;
  const buckets = new Set<string>();

  const stride = Math.max(1, Math.floor((png.width * png.height) / 4096));
  for (let pixel = 0; pixel < png.width * png.height; pixel += stride) {
    const offset = pixel * 4;
    const r = png.data[offset];
    const g = png.data[offset + 1];
    const b = png.data[offset + 2];
    const a = png.data[offset + 3];
    min = Math.min(min, r, g, b);
    max = Math.max(max, r, g, b);
    if (a > 0) alphaPixels += 1;
    buckets.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 6}`);
  }

  const variance = max - min;
  return {
    ok: alphaPixels > 256 && (variance > 8 || buckets.size > 3),
    reason: 'sampled',
    variance,
    colorBuckets: buckets.size,
  };
}

test('renders a nonblank canvas and scrubbing cleans the pig', async ({ page }, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#game-canvas')).toBeVisible();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);

  const sample = await sampleCanvas(page);
  expect(sample, JSON.stringify(sample)).toMatchObject({ ok: true });

  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setState('active-play'));
  await page.waitForTimeout(200);
  const pig = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.pigScreen);
  expect(pig.x).toBeGreaterThan(0);
  expect(pig.y).toBeGreaterThan(0);

  const dirtBefore = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.dirt);

  await page.click('[data-tool="sponge"]');
  await page.mouse.move(pig.x, pig.y);
  await page.mouse.down();
  for (let i = 0; i < 14; i += 1) {
    const dx = i % 2 === 0 ? 70 : -70;
    const dy = i % 3 === 0 ? 30 : -20;
    await page.mouse.move(pig.x + dx, pig.y + dy, { steps: 4 });
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
  await page.waitForTimeout(300);

  const dirtAfter = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.dirt);
  expect(dirtAfter).toBeLessThan(dirtBefore);

  await page.click('[data-tool="soap"]');
  const tool = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.tool);
  expect(tool).toBe('soap');

  const screenshot = await page.screenshot({ fullPage: true });
  await testInfo.attach(`${testInfo.project.name}-game`, {
    body: screenshot,
    contentType: 'image/png',
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
