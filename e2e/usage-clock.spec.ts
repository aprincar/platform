import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test('a wall-clock jump during a game requires adult review even after reload', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T12:00:00Z') });
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.clock.setSystemTime(new Date('2026-12-30T12:00:00Z'));
  await page.clock.fastForward(6_000);
  await expect(page.getByText(/horário.*mudou/i)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/horário.*mudou/i)).toBeVisible();
  await page.goto('/parent');
  await expect(page.getByRole('button', { name: 'Conferi o horário' })).toHaveCount(0);
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Conferi o horário' }).click();
  await expect(page.getByRole('dialog', { name: 'Confirmar horário do aparelho' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar horário', exact: true }).click();
  await expect(page.getByText('Verifique o horário deste aparelho')).toHaveCount(0);
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
});

test('repeated abrupt tab closes do not silently discard elapsed play time', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'O encerramento abrupto usa Page.crash via CDP.');
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['settings', 'sessions'], 'readwrite');
      const settings = tx.objectStore('settings');
      const selected = settings.get('selectedProfile');
      selected.onsuccess = () => {
        const profileId = selected.result.value;
        settings.put({ key: `dailyLimit:${profileId}`, value: 1 });
        tx.objectStore('sessions').put({
          id: 'usage-before',
          profileId,
          extensionId: 'aprincar.counting-animals',
          startedAt: new Date(Date.now() - 56_000).toISOString(),
          durationSeconds: 56,
          endedAt: new Date().toISOString(),
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  let stopped = false;
  for (let i = 0; i < 3; i++) {
    const tab = await context.newPage();
    await tab.goto('/play/aprincar.counting-animals');
    const outcome = await Promise.race([
      tab
        .locator('iframe')
        .waitFor({ state: 'attached' })
        .then(() => 'playing'),
      tab
        .getByRole('heading', { name: 'Você já brincou bastante hoje.' })
        .waitFor()
        .then(() => 'limited'),
    ]);
    if (outcome === 'limited') {
      expect(i).toBeGreaterThan(0);
      await expect(tab.locator('iframe')).toHaveCount(0);
      stopped = true;
      await tab.close();
      break;
    }
    await tab.waitForTimeout(1500);
    const cdp = await context.newCDPSession(tab);
    await Promise.race([
      cdp.send('Page.crash').catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]);
    await tab.close().catch(() => undefined);
  }
  if (!stopped) {
    await page.goto('/play/aprincar.counting-animals');
    await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
      timeout: 12_000,
    });
    await expect(page.locator('iframe')).toHaveCount(0);
  }
});

test('host persists a bounded reservation before exposing the game to input', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Array<{ source?: string; durationSeconds?: number }>>(
      (resolve, reject) => {
        const request = db.transaction('sessions').objectStore('sessions').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows.filter((row) => row.source === 'host');
  });
  expect(rows).toHaveLength(1);
  expect(rows[0]?.durationSeconds).toBeGreaterThan(0);
  expect(rows[0]?.durationSeconds).toBeLessThanOrEqual(1);
});

test('a rollback while the app is closed is detected before the game starts', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T12:00:00Z') });
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.clock.setSystemTime(new Date('2026-12-26T12:00:00Z'));
  await page.reload();
  await expect(page.getByText(/horário.*mudou/i)).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('small artificial date changes across midnight cannot reset the daily limit', async ({ page }) => {
  const beforeMidnight = new Date();
  beforeMidnight.setHours(23, 59, 0, 0);
  // Start early: on a slow machine, opening the game can take longer than the last seconds of the day.
  await page.clock.install({ time: new Date(beforeMidnight.getTime() - 300_000) });
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.clock.setSystemTime(beforeMidnight);
  await page.clock.fastForward(1_000);
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.clock.setSystemTime(new Date(beforeMidnight.getTime() + 90_000));
  await page.clock.fastForward(1_000);
  await expect(page.getByText(/horário.*mudou/i)).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});
