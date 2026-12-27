import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('tower controls expose the pending save, preserve focus and re-enable after a retry', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    const evidence = (window as any).aprincar.evidence;
    const original = evidence.submit;
    (window as any).__towerCalls = 0;
    evidence.submit = function (...args: unknown[]) {
      (window as any).__towerCalls++;
      return new Promise((resolve, reject) => {
        (window as any).__releaseTower = () => original.call(this, ...args).then(resolve, reject);
      });
    };
  });
  const check = frame.getByRole('button', { name: 'Conferir torre' });
  const block = frame.getByRole('button', { name: 'Adicionar bloco 1 à torre' });
  const undo = frame.getByRole('button', { name: 'Remover último bloco' });
  await check.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(false);
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await expect(block).toHaveAttribute('aria-disabled', 'true');
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  expect(await frame.evaluate(() => (window as any).__towerCalls)).toBe(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(check).toBeFocused();
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await page.screenshot({ path: info.outputPath('tower-pending-focus.png') });
  await frame.evaluate(() => (window as any).__releaseTower());
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  await expect(check).not.toHaveAttribute('aria-disabled', 'true');
  await expect(block).not.toHaveAttribute('aria-disabled', 'true');
  await expect(check).toBeFocused();
  await block.focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
});

test('tower controls remain unavailable if the acknowledgement is lost', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    (window as any).__towerLostCalls = 0;
    (window as any).aprincar.evidence.submit = async () => {
      (window as any).__towerLostCalls++;
      throw new Error('Lost acknowledgement');
    };
  });
  const check = frame.getByRole('button', { name: 'Conferir torre' });
  await check.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).evidenceStatus).toBe('unconfirmed');
  await expect(check).toBeFocused();
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await expect(frame.getByRole('button', { name: 'Adicionar bloco 1 à torre' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.keyboard.press('Enter');
  expect(await frame.evaluate(() => (window as any).__towerLostCalls)).toBe(1);
});
