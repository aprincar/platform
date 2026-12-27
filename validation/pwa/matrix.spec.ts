import { test, expect } from '@playwright/test';
import { allowCursivePractice, completeOnboarding, getGameState, openGame } from '../../e2e/helpers';

// Cursive practice additionally requires the adult to opt in within the age range.
const games = [
  ['aprincar.counting-animals', 'Conte os Bichos', 5],
  ['aprincar.fruit-basket', 'Cesta de Frutas', 5],
  ['aprincar.block-tower', 'Torre de Blocos', 5],
  ['aprincar.color-match', 'Mundo das Cores', 5],
  ['aprincar.pattern-play', 'Trem dos Padrões', 5],
  ['aprincar.letter-hunt', 'Caça às Letras', 5],
  ['aprincar.write-a', 'Ateliê de Letras', 5],
  ['aprincar.paint-free', 'Pintura Livre', 5],
  ['aprincar.memory-animals', 'Memória dos Bichos', 5],
  ['aprincar.space-shapes-3d', 'Formas no Espaço 3D', 5],
  ['aprincar.prewriting-trails', 'Caminhos da Escrita', 5],
  ['aprincar.print-letters', 'Letras de Forma', 5],
  ['aprincar.cursive-letters', 'Oficina de Cursiva', 6],
  ['aprincar.guided-painting', 'Pintura por Cores', 5],
] as const;

for (const [id, title, age] of games) {
  test(`${id}: prepared game opens ready for input after offline reload`, async ({ page, context }) => {
    await completeOnboarding(page, 'Offline', age);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    if (id === 'aprincar.cursive-letters') await allowCursivePractice(page);
    else await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    const card = page.locator(`[data-game-id="${id}"]`);
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Biblioteca' }).click();
    await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
    await expect(card.getByText('Offline pronto')).toBeVisible();

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(card).toBeVisible();
      await expect(card.getByText('Offline pronto')).toBeVisible();
      const { frame } = await openGame(page, id, title);
      await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
      await page.getByRole('button', { name: 'Sair do jogo' }).click();
    } finally {
      await context.setOffline(false);
    }
  });
}
