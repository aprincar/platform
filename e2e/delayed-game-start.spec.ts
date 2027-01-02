import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('a delayed host opens the real session before counting can submit evidence', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.parent === window) return;
    let delayed = false;
    window.addEventListener(
      'message',
      (event) => {
        if (delayed || event.source !== window.parent || event.data?.type !== 'APRINCAR_CONNECT') return;
        delayed = true;
        event.stopImmediatePropagation();
        const message = new MessageEvent('message', {
          source: event.source,
          origin: event.origin,
          data: event.data,
          ports: [...event.ports],
        });
        setTimeout(() => window.dispatchEvent(message), 1500);
      },
      true,
    );
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const events = await frame.evaluate(() =>
    (window as unknown as { aprincar: { demoEvents: { type: string }[] } }).aprincar.demoEvents.map(
      (e) => e.type,
    ),
  );
  expect(events).toEqual([]);
  const correct = initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer)!;
  const box = (await frame.locator('canvas').boundingBox())!;
  await page.mouse.click(
    box.x + (correct.x! * box.width) / initial.viewport!.width,
    box.y + (correct.y! * box.height) / initial.viewport!.height,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(initial.level);
});
