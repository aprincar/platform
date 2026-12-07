import { expect, test, type Page } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, waitForGameInput } from '../../e2e/helpers';

async function workerRevision(page: Page, useActive = false) {
  return page.evaluate(async (active) => {
    const registration = await navigator.serviceWorker.getRegistration('/app/');
    const worker = active ? registration?.active : navigator.serviceWorker.controller;
    if (!worker || worker.state !== 'activated') return null;
    return new Promise<string | null>((resolve) => {
      const channel = new MessageChannel();
      const finish = (value: string | null) => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(null), 2000);
      channel.port1.onmessage = (event) => finish(String(event.data));
      worker.postMessage('APRINCAR_VALIDATION_REVISION', [channel.port2]);
    });
  }, useActive);
}

test('service worker update and rollback preserve local practice and prepared game', async ({
  page,
  context,
  request,
}) => {
  let app = page;
  const switchRevision = async (revision: string) => {
    const response = await request.post('/__validation/revision?value=' + revision);
    expect(response.status()).toBe(204);
  };
  await switchRevision('baseline');
  const neutral = await context.newPage();
  try {
    await completeOnboarding(app, 'Continuidade');
    await expect.poll(() => workerRevision(app)).toBe('baseline');
    await app.goto('/app/world/quantities');
    const trail = app.getByRole('region', { name: 'Vamos contar' });
    await trail.getByRole('link', { name: 'Continuar' }).click();
    const iframe = app.locator('iframe[title="Conte os Bichos"]');
    await expect(iframe).toBeVisible();
    const frame = await (await iframe.elementHandle())?.contentFrame();
    expect(frame).toBeTruthy();
    await expect.poll(() => frame!.evaluate(() => Boolean(window.__APRINCAR_GAME_STATE__))).toBe(true);
    await waitForGameInput(frame!);
    const initial = await getGameState(frame!);
    const answer = initial.targets.find(
      (target) => target.kind === 'choice' && target.value === initial.challenge.answer,
    );
    expect(answer).toBeTruthy();
    await clickCanvasTarget(app, frame!, answer!);
    await expect.poll(async () => (await getGameState(frame!)).level).toBeGreaterThan(initial.level);
    await app.getByRole('button', { name: 'Sair do jogo' }).click();
    await app.getByRole('button', { name: 'Sair e voltar' }).click();
    await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();

    // Keep an out-of-scope tab alive to observe activation without a controlled client.
    await neutral.goto('/hub/');
    await expect(neutral.getByRole('heading', { name: 'Jogos são peças do ecossistema.' })).toBeVisible();

    for (const revision of ['candidate', 'baseline']) {
      await switchRevision(revision);
      await app.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration('/app/');
        if (!registration) throw new Error('Missing App service worker');
        await registration.update();
      });
      await expect
        .poll(() =>
          app.evaluate(async () => {
            const registration = await navigator.serviceWorker.getRegistration('/app/');
            return registration?.waiting?.state;
          }),
        )
        .toBe('installed');
      // The old worker remains in control while the existing client is open.
      expect(await workerRevision(app)).toBe(revision === 'candidate' ? 'baseline' : 'candidate');
      // Observe the installed replacement without sending events to the old
      // active worker while the browser is waiting for it to release its clients.
      const replacement = await neutral.waitForFunction(async () => {
        const registration = await navigator.serviceWorker.getRegistration('/app/');
        return registration?.waiting?.state === 'installed' ? registration.waiting : false;
      });
      try {
        await app.close();
        await expect
          .poll(() => replacement.evaluate((worker) => (worker ? worker.state : null)), {
            timeout: 15_000,
          })
          .toBe('activated');
      } finally {
        await replacement.dispose();
      }
      await expect.poll(() => workerRevision(neutral, true)).toBe(revision);
      app = await context.newPage();
      await app.goto('/app/world/quantities');
      await expect.poll(() => workerRevision(app)).toBe(revision);
      const currentTrail = app.getByRole('region', { name: 'Vamos contar' });
      await expect(currentTrail.getByText('1 de 3 atividades praticadas')).toBeVisible();
      await context.setOffline(true);
      try {
        await app.reload();
        await expect(currentTrail.getByText('1 de 3 atividades praticadas')).toBeVisible();
        await app.getByRole('link', { name: 'Jogos', exact: true }).click();
        const card = app.locator('[data-game-id="aprincar.counting-animals"]');
        await expect(card.getByText('Offline pronto')).toBeVisible();
        await card.getByRole('link', { name: 'Jogar Conte os Bichos' }).click();
        const offlineIframe = app.locator('iframe[title="Conte os Bichos"]');
        await expect(offlineIframe).toBeVisible();
        const offlineFrame = await (await offlineIframe.elementHandle())?.contentFrame();
        expect(offlineFrame).toBeTruthy();
        await expect
          .poll(() => offlineFrame!.evaluate(() => Boolean(window.__APRINCAR_GAME_STATE__)))
          .toBe(true);
        await waitForGameInput(offlineFrame!);
        await app.getByRole('button', { name: 'Sair do jogo' }).click();
        await app.getByRole('button', { name: 'Sair e voltar' }).click();
      } finally {
        await context.setOffline(false);
      }
      await app.goto('/app/world/quantities');
    }
  } finally {
    await context.setOffline(false);
    await switchRevision('baseline');
    if (!app.isClosed()) await app.close();
    await neutral.close();
  }
});
