import { expect, test } from '@playwright/test';

// Copy this file to tests/bot-playtest.spec.ts to enable automated playtests.
type BotSnapshot = {
  frame: number;
  dirt: number;
  foam: number;
  complete: boolean;
  pigX: number;
  pigY: number;
};

test('bot playtest: scripted scrubbing cleans the pig without errors', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chrome',
    'The bot uses mouse scrubbing; mobile touch input is exercised by visual.spec.ts.',
  );
  test.setTimeout(120_000);

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  const acknowledgement = await page.evaluate(async () => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__;
    if (!hooks || typeof hooks.seed !== 'function' || typeof hooks.setState !== 'function') {
      throw new Error('Bot playtests require seed and setState test hooks');
    }
    await hooks.seed(12345);
    const applied = await hooks.setState('active-play');
    if (!applied || applied.state !== 'active-play') throw new Error('setState must acknowledge active-play');
    return applied;
  });
  expect(acknowledgement.state, 'bot must start in the requested state').toBe('active-play');

  const sample = (): Promise<BotSnapshot | null> =>
    page.evaluate(() => {
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      if (!d) return null;
      return {
        frame: d.frame,
        dirt: d.dirt,
        foam: d.foam,
        complete: d.complete,
        pigX: d.pigScreen.x,
        pigY: d.pigScreen.y,
      };
    });

  const before = await sample();
  expect(before, 'diagnostics must be published before the bot can play').not.toBeNull();

  const scrub = async (durationMs: number) => {
    const pig = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.pigScreen);
    await page.mouse.move(pig.x, pig.y);
    await page.mouse.down();
    const steps = Math.max(4, Math.floor(durationMs / 80));
    for (let i = 0; i < steps; i += 1) {
      const dx = i % 2 === 0 ? 60 : -60;
      const dy = i % 3 === 0 ? 25 : -18;
      await page.mouse.move(pig.x + dx, pig.y + dy, { steps: 3 });
      await page.waitForTimeout(70);
    }
    await page.mouse.up();
  };

  await page.click('[data-tool="soap"]');
  await scrub(2500);
  const afterSoap = await sample();
  expect(afterSoap!.foam, 'soap must raise foam').toBeGreaterThan(0.1);

  await page.click('[data-tool="sponge"]');
  for (let round = 0; round < 6 && (afterSoap?.dirt ?? 1) > 0.05; round += 1) {
    await scrub(3000);
  }
  const afterScrub = await sample();
  expect(afterScrub!.dirt, 'scrubbing must reduce dirt').toBeLessThan(before!.dirt);

  await page.click('[data-tool="rinse"]');
  for (let round = 0; round < 8; round += 1) {
    const snap = await sample();
    if (snap?.complete) break;
    await scrub(2000);
  }

  const after = await sample();
  const report = {
    framesAdvanced: after!.frame - before!.frame,
    dirtBefore: Number(before!.dirt.toFixed(3)),
    dirtAfter: Number(after!.dirt.toFixed(3)),
    foamBefore: Number(before!.foam.toFixed(3)),
    foamAfter: Number(after!.foam.toFixed(3)),
    complete: after!.complete,
    consoleErrors,
    pageErrors,
  };
  await testInfo.attach('bot-playtest-report', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  console.log(`bot playtest: ${JSON.stringify(report)}`);

  expect(pageErrors, 'page errors during bot play').toEqual([]);
  expect(consoleErrors, 'console errors during bot play').toEqual([]);
  expect(report.framesAdvanced, 'game loop must keep running').toBeGreaterThan(100);
  expect(report.dirtAfter, 'scripted scrubbing must progress the objective').toBeLessThan(report.dirtBefore);
});
