import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState, clickCanvasTarget } from './helpers';
test('unavailable instruction voice gives visual feedback without erasing the memory hint', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { getVoices: () => [], cancel: () => {} },
    }),
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const s = await getGameState(frame);
  const card = s.targets[0]!;
  await clickCanvasTarget(page, frame, card);
  const feedback = frame.locator('.aprincar-game-feedback');
  await expect(feedback).toHaveText('Procure o par!');
  const button = frame.getByRole('button', { name: 'Ouvir desafio' });
  await button.click();
  await expect(button).toContainText('Sem voz');
  await expect(button).toHaveAttribute('aria-description', /Voz em português do Brasil indisponível/);
  await expect(feedback).toHaveText('Procure o par!');
  await page.getByRole('button', { name: 'Silenciar jogo' }).click();
  await button.click();
  await expect(button).toContainText('Sem som');
  await expect(feedback).toHaveText('Procure o par!');
  await page.getByRole('button', { name: 'Ativar som do jogo' }).click();
  await expect(button).toContainText('Ouvir');
});
