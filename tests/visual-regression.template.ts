import { expect, test, type Page } from '@playwright/test';

// Copy this file to tests/visual-regression.spec.ts when the game is stable
// enough for screenshot baselines.

async function prepareDeterministicScreenshot(page: Page, stateName: string) {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);

  const acknowledgement = await page.evaluate(async (name) => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__;
    if (!hooks) throw new Error('__THREE_GAME_TEST_HOOKS__ is required for visual baselines');
    for (const key of ['seed', 'setState', 'setPausedForScreenshot', 'setReducedMotion', 'hideDebugUi'] as const) {
      if (typeof hooks[key] !== 'function') throw new Error(`Visual baselines require the ${key} hook`);
    }
    await hooks.setPausedForScreenshot(false);
    await hooks.seed(12345);
    const applied = await hooks.setState(name);
    if (!applied || applied.state !== name) throw new Error(`setState must acknowledge {state: ${JSON.stringify(name)}}`);
    await hooks.setPausedForScreenshot(true);
    await hooks.setReducedMotion(true);
    await hooks.hideDebugUi(true);
    await document.fonts.ready;
    const renderFrames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await renderFrames();
    return applied;
  }, stateName);
  expect(acknowledgement.state, 'requested visual state must be applied').toBe(stateName);
}

test('active play visual baseline', async ({ page }, testInfo) => {
  await prepareDeterministicScreenshot(page, 'active-play');
  await expect(page).toHaveScreenshot(`active-play-${testInfo.project.name}.png`, {
    fullPage: true,
    maxDiffPixelRatio: 0.015,
  });
});

test('complete state visual baseline', async ({ page }, testInfo) => {
  await prepareDeterministicScreenshot(page, 'complete');
  await expect(page).toHaveScreenshot(`complete-${testInfo.project.name}.png`, {
    fullPage: true,
    maxDiffPixelRatio: 0.015,
  });
});
