import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true });
test('the first tap on confirm returns home with no additional timed segment', async ({ page }, info) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await completeOnboarding(page, 'Teste', 5);
  const { iframe, frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  const records = () =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve, reject) => {
          const db = indexedDB.open('aprincar');
          db.onerror = () => reject(db.error);
          db.onsuccess = () => {
            const query = db.result.transaction('sessions').objectStore('sessions').getAll();
            query.onsuccess = () =>
              resolve(
                query.result
                  .filter((r) => r.source === 'host')
                  .map((r) => r.id)
                  .sort(),
              );
            query.onerror = () => reject(query.error);
            db.result.close();
          };
        }),
    );
  const before = await records();
  expect(before.length).toBeGreaterThan(0);
  const exit = page.getByRole('button', { name: 'Sair do jogo' });
  await exit.click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Sair e voltar' });
  await expect(confirm).toBeVisible();
  const moved = await confirm.evaluate(async (button) => {
    const frames: number[][] = [];
    for (let n = 0; n < 8; n++) {
      await new Promise(requestAnimationFrame);
      const { x, y, width, height } = button.getBoundingClientRect();
      frames.push([x, y, width, height]);
    }
    return frames.some((rect) => rect.some((v, i) => Math.abs(v - frames[0]![i]!) > 0.5));
  });
  for (const control of await dialog.getByRole('button').all()) {
    const box = await control.boundingBox();
    expect.soft(box?.height).toBeGreaterThanOrEqual(44);
    expect.soft(box?.width).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({ path: info.outputPath('dialog.png') });
  expect.soft(moved).toBe(false);
  await dialog.getByRole('button', { name: 'Continuar jogando' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await records()).length).toBe(before.length + 1);
  const resumed = await records();
  await exit.click();
  // The visit has cached one game. Returning to Home must not request
  // individual bundles or intent records for games never visited or requested.
  await page.evaluate(() => {
    const read = IDBObjectStore.prototype.get;
    const keys: string[] = [];
    (window as any).__homeReads = keys;
    IDBObjectStore.prototype.get = function (key) {
      if (
        this.name === 'extensionCache' ||
        (this.name === 'settings' && String(key).startsWith('offlineDownloadIntentV1:'))
      )
        keys.push(String(key));
      return read.call(this, key);
    };
  });
  await dialog.evaluate((node) => {
    const message = node.querySelector('[role="status"]')!;
    const observer = new MutationObserver(() => {
      if (!message.textContent?.includes('Saindo do jogo')) return;
      observer.disconnect();
      requestAnimationFrame(() => {
        const label = message.lastElementChild as HTMLElement;
        (window as any).__exitAnnounced =
          node.isConnected &&
          label.innerText === 'Saindo do jogo…' &&
          getComputedStyle(label).visibility === 'visible' &&
          node.querySelectorAll('button:disabled, button[aria-disabled="true"]').length === 2;
      });
    });
    observer.observe(message, { childList: true, subtree: true });
  });
  await confirm.tap();
  await expect(iframe).toHaveCount(0);
  await expect(page.locator('.approved-home')).toBeVisible();
  await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
  expect(await page.evaluate(() => (window as any).__exitAnnounced)).toBe(true);
  const reads = await page.evaluate(() => (window as any).__homeReads as string[]);
  expect(reads.some((key) => key.startsWith('aprincar.guided-painting@'))).toBeTruthy();
  expect(reads.filter((key) => !key.includes('aprincar.guided-painting'))).toEqual([]);
  expect(await records()).toEqual(resumed);
  await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Explorar jogos' })).toBeFocused();
});
