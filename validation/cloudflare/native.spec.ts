import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, getGameState } from '../../e2e/helpers';

test('native App and Hub deep links and offline games', async ({ page, context }) => {
  await completeOnboarding(page, 'Validação');
  await expect(page).toHaveURL(/\/app\//);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.goto('/hub/');
  await expect(page.getByRole('heading', { name: 'Jogos são peças do ecossistema.' })).toBeVisible();
  const registryResponse = await page.request.get('/registry.json');
  expect(registryResponse.ok()).toBe(true);
  const publishedRegistry = (await registryResponse.json()) as { id: string }[];
  await expect(page.locator('.hub-card')).toHaveCount(publishedRegistry.length);
  const game = page.locator('.hub-card').filter({ hasText: 'Conte os Bichos' });
  await game.getByRole('link', { name: 'Abrir no Aprincar' }).click();
  await expect(page).toHaveURL(/\/app\/play\/aprincar\.counting-animals/);
  await expect(page.locator('iframe[title="Conte os Bichos"]')).toBeVisible();
  await page.goto('/app/discover');
  const card = page.locator('[data-game-id="aprincar.color-match"]');
  await expect(card.getByRole('button', { name: 'Disponibilizar offline' })).toBeVisible();
  await card.getByRole('button', { name: 'Biblioteca' }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(card.getByText('Offline pronto')).toBeVisible();
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  } finally {
    await context.setOffline(false);
  }
});

test('draft literacy works offline and blocks unapproved audio', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/__validation/literacy.html');
  await expect(page.getByRole('heading', { name: 'Explore os sons' })).toBeVisible();
  await context.setOffline(true);
  try {
    await page.getByLabel('Família de sílabas').selectOption('P');
    await expect(page.getByRole('button', { name: 'PA', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ouvir e encontrar' }).click();
    await page.getByRole('button', { name: 'Ouvir som' }).click();
    await expect(page.getByRole('status')).toContainText('Gravação ainda não aprovada');
    for (const option of await page.locator('#choices button').all()) await expect(option).toBeDisabled();
    const optionsBeforeMute = await page.locator('#choices button').allTextContents();
    await page.getByRole('button', { name: 'Silenciar áudio' }).click();
    expect(await page.locator('#choices button').allTextContents()).toEqual(optionsBeforeMute);
    await page.getByRole('button', { name: 'Ouvir som' }).click();
    await expect(page.getByRole('status')).toContainText('silenciado');
    await page.getByRole('button', { name: 'Montar palavras' }).click();
    await expect(page.getByText('Encontre as sílabas de PIPA.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'PIPA' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('value', '1');
    await page.locator('#choices').getByRole('button', { name: 'PA', exact: true }).click();
    await page.locator('#choices').getByRole('button', { name: 'PI', exact: true }).click();
    await page.getByRole('button', { name: 'Conferir' }).click();
    await expect(page.getByRole('status')).toContainText('Experimente outra ordem');
    await expect(page.getByRole('button', { name: 'Conferir' })).toBeDisabled();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.locator('#choices button:focus')).toBeVisible();
    await page.locator('#choices').getByRole('button', { name: 'PI', exact: true }).click();
    await page.locator('#choices').getByRole('button', { name: 'PA', exact: true }).click();
    await page.getByRole('button', { name: 'Conferir' }).click();
    await expect(page.getByRole('status')).toContainText('Muito bem');
    await page.getByRole('button', { name: 'Próxima palavra' }).click();
    await expect(page.getByText('Encontre as sílabas de PATO.')).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('value', '2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});

test('draft extension uses SDK channel and respects host mute without evidence', async ({ page }) => {
  await page.goto('/hub/');
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.id = 'draft-extension';
    frame.sandbox.add('allow-scripts');
    frame.src = '/__validation/syllable-listening/game.html';
    frame.addEventListener('load', () => {
      const channel = new MessageChannel();
      const calls: string[] = [];
      document.body.dataset.sdkCalls = JSON.stringify(calls);
      channel.port1.onmessage = (event) => {
        const message = event.data;
        calls.push(message.type);
        document.body.dataset.sdkCalls = JSON.stringify(calls);
        if (message.requestId) {
          channel.port1.postMessage({
            type: 'host.response',
            requestId: message.requestId,
            ok: true,
            payload: { sessionId: 'test-session' },
          });
        }
      };
      frame.contentWindow?.postMessage({ type: 'APRINCAR_CONNECT', protocolVersion: 1, muted: true }, '*', [
        channel.port2,
      ]);
    });
    document.body.append(frame);
  });
  const frame = page.frameLocator('#draft-extension');
  await expect(frame.getByRole('heading', { name: 'Ouça e encontre' })).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Áudio silenciado pelo aplicativo' })).toBeDisabled();
  await frame.getByRole('button', { name: 'Ouvir som' }).click();
  await expect(frame.getByRole('status')).toContainText('silenciado');
  await expect
    .poll(() => page.locator('body').getAttribute('data-sdk-calls'))
    .toContain('session.start');
  const calls = JSON.parse((await page.locator('body').getAttribute('data-sdk-calls')) ?? '[]');
  expect(calls).toEqual(['game.ready', 'session.start']);
});
