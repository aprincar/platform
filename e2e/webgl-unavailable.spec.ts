import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test.use({
  browserName: 'chromium',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  launchOptions: {
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : {}),
    chromiumSandbox: true,
    args: ['--disable-webgl', '--disable-webgl2'],
  },
});

test('3D game gracefully explains no WebGL without inventing activity', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Teste');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.space-shapes-3d"]')
    .getByRole('link', { name: 'Jogar Formas no Espaço 3D' })
    .click();
  const iframe = page.locator('iframe[title="Formas no Espaço 3D"]');
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw Error('iframe missing');
  await expect(frame.getByRole('heading', { name: 'Este jogo 3D não está disponível' })).toBeVisible({
    timeout: 5000,
  });
  await expect(frame.getByRole('status')).toHaveText(
    'Toque na seta para voltar e escolha outra brincadeira.',
  );
  await expect(frame.locator('canvas')).toHaveCount(0);
  expect(await frame.evaluate(() => window.__APRINCAR_GAME_STATE__?.inputReady ?? false)).toBe(false);
  const beforeExit = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      const sessions = await new Promise<Array<{ source?: string; durationSeconds?: number }>>(
        (resolve, reject) => {
          const q = db.transaction('sessions', 'readonly').objectStore('sessions').getAll();
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => reject(q.error);
        },
      );
      const evidence = await new Promise<number>((resolve, reject) => {
        const q = db.transaction('evidence', 'readonly').objectStore('evidence').count();
        q.onsuccess = () => resolve(q.result);
        q.onerror = () => reject(q.error);
      });
      return { sessions, evidence };
    } finally {
      db.close();
    }
  });
  // The host reserves screen time independently of the game's learning session.
  // An unavailable game must never create an SDK session or evidence.
  expect(beforeExit.evidence).toBe(0);
  expect(beforeExit.sessions).toHaveLength(1);
  expect(beforeExit.sessions[0]).toMatchObject({ source: 'host', durationSeconds: expect.any(Number) });
  expect(beforeExit.sessions[0]!.durationSeconds!).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar', exact: true }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(errors).toEqual([]);
});
