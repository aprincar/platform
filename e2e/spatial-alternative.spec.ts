import { exerciseFraming } from './spatial-framing';
import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, getGameState } from './helpers';

const withoutWebGL = {
  ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
    : {}),
  chromiumSandbox: true,
  args: ['--disable-webgl', '--disable-webgl2'],
};

async function openAlternative(page: Page) {
  // WebKit lacks Chromium's disable-webgl launch switch. Simulate only
  // the standard unavailable-context result, keeping the real 2D context.
  if (page.context().browser()?.browserType().name() === 'webkit') {
    await page.context().addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(target, canvas, args) {
          if (String(args[0]).includes('webgl')) return null;
          return Reflect.apply(target, canvas, args);
        },
      });
    });
  }
  await completeOnboarding(page, 'Teste');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page.getByRole('link', { name: 'Jogar Formas no Espaço 3D' }).click();
  const iframe = page.locator('iframe[title="Formas no Espaço 3D"]');
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw new Error('iframe missing');
  await expect(frame.getByRole('heading', { name: 'Este jogo 3D não está disponível' })).toBeVisible();
  return frame;
}

test.use({
  launchOptions: async ({ browserName, launchOptions }, use) => {
    await use(
      browserName === 'chromium'
        ? {
            ...launchOptions,
            ...withoutWebGL,
            args: [...(launchOptions.args ?? []), ...withoutWebGL.args],
          }
        : launchOptions,
    );
  },
  reducedMotion: 'reduce',
  hasTouch: true,
  viewport: { width: 390, height: 844 },
});
test('unavailable WebGL offers an explicit interactive 2D view with the same input and feedback', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const frame = await openAlternative(page);
  const start = frame.getByRole('button', { name: 'Explorar em 2D' });
  await page.screenshot({ path: test.info().outputPath('unavailable.png') });
  await expect(start).toBeVisible();
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect(start).toBeInViewport({ ratio: 1 });
    await expect(frame.getByRole('status')).toBeInViewport({ ratio: 1 });
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await page.screenshot({ path: test.info().outputPath('no-webgl-' + size.width + '.png'), scale: 'css' });
  }
  await expect(frame.locator('canvas')).toHaveCount(0);
  expect(await frame.evaluate(() => window.__APRINCAR_GAME_STATE__?.inputReady ?? false)).toBe(false);
  await start.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => frame.evaluate(() => window.__APRINCAR_GAME_STATE__?.inputReady)).toBe(true);
  const canvas = frame.locator('#three-canvas');
  expect(await canvas.evaluate((el: HTMLCanvasElement) => Boolean(el.getContext('2d')))).toBe(true);
  const initial = await getGameState(frame);
  expect(initial.targets).toHaveLength(3);
  const buttons = frame.getByRole('button', { name: /^Forma [1-4]$/ });
  await expect(buttons.first()).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('focus.png'), scale: 'css' });
  const before = await canvas.screenshot();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
  expect((await getGameState(frame)).attempts).toBe(0);
  const wrong = initial.targets.findIndex((t) => t.value !== initial.challenge.answer);
  await buttons.nth(wrong).press('Enter');
  await expect(frame.getByRole('status')).toContainText('Quase');
  expect((await getGameState(frame)).attempts).toBe(1);
  const correct = initial.targets.find((t) => t.value === initial.challenge.answer)!;
  const rect = (await canvas.boundingBox())!;
  await page.touchscreen.tap(rect.x + correct.x!, rect.y + correct.y!);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(errors).toEqual([]);
});

test('four projected solids remain visible and apart after rotation and hint', async ({ page }) => {
  test.setTimeout(120_000);
  const frame = await openAlternative(page);
  await frame.getByRole('button', { name: 'Explorar em 2D' }).click();
  await expect.poll(async () => frame.evaluate(() => window.__APRINCAR_GAME_STATE__?.inputReady)).toBe(true);
  await exerciseFraming(page, frame);
});
