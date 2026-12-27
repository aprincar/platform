import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult, openGame, waitForGameInput } from './helpers';
import { exportData } from './profile-backup';

test('the first game connection survives the StrictMode effect replay', async ({ page }) => {
  await completeOnboarding(page, 'Ana', 5);

  // WebKit can load srcdoc between the first layout setup and React's replay.
  // Check the listener lifetime even on engines that deliver load much later.
  await page.evaluate(() => {
    const proto = HTMLIFrameElement.prototype;
    const remove = proto.removeEventListener;
    proto.removeEventListener = function (this: HTMLIFrameElement, ...args: Parameters<typeof remove>) {
      if (args[0] === 'load' && this.isConnected && this.sandbox.contains('allow-scripts')) {
        this.dataset.loadListenerRemoved = 'true';
      }
      return Reflect.apply(remove, this, args);
    };
  });

  const { frame, iframe } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  expect(await iframe.getAttribute('data-load-listener-removed')).toBeNull();
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(iframe).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Configurações' }).click();
  await confirmAdult(page);
  const { sessions } = await exportData(page);
  const sdk = sessions.filter((segment: { source: string }) => segment.source === 'sdk');
  expect(sdk).toHaveLength(1);
  expect(sdk[0].endedAt).toBeTruthy();
});
