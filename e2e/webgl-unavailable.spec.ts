import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('3D game gracefully explains no WebGL without inventing activity', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind: string, ...args: unknown[]) {
      if (kind === 'webgl' || kind === 'webgl2' || kind === 'experimental-webgl') return null;
      return Reflect.apply(original, this, [kind, ...args]);
    } as typeof original;
  });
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
      const counts: Record<string, number> = {};
      for (const name of ['sessions', 'evidence']) {
        if (!db.objectStoreNames.contains(name)) throw Error('missing store ' + name);
        counts[name] = await new Promise<number>((resolve, reject) => {
          const q = db.transaction(name, 'readonly').objectStore(name).count();
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => reject(q.error);
        });
      }
      return counts;
    } finally {
      db.close();
    }
  });
  expect(beforeExit).toEqual({ sessions: 0, evidence: 0 });
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar', exact: true }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(errors).toEqual([]);
});
