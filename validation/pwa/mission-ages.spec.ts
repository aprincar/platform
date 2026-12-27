import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding } from '../../e2e/helpers';

// Technical availability is independent of curricular review. A family
// marking a physical activity must not create game or learning evidence.
async function offlineRecords(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const names = ['profiles', 'missionHistory', 'sessions', 'evidence', 'rewards', 'skillStates'];
      const tx = db.transaction(names, 'readonly');
      const [profiles, history, ...progress] = await Promise.all(
        names.map(
          (name) =>
            new Promise<any[]>((resolve, reject) => {
              const request = tx.objectStore(name).getAll();
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            }),
        ),
      );
      return {
        offline: !navigator.onLine,
        controlled: Boolean(navigator.serviceWorker.controller),
        profiles: profiles!.map(({ id, age }) => ({ id, age })),
        history,
        progressRows: progress.flat().length,
      };
    } finally {
      db.close();
    }
  });
}

for (let age = 2; age <= 14; age++) {
  test(`physical mission age ${age}: offline entry, persistence and undo without game progress`, async ({
    page,
    context,
  }) => {
    await completeOnboarding(page, 'Missões', age);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await context.setOffline(true);
    try {
      // Open this path for the first time with networking already disabled.
      await page.goto('/missions');
      const card = page.locator('[data-mission-id]').first();
      await expect(card.getByRole('heading')).toHaveText(/\S/);
      await expect(card.locator('p')).toHaveText(/\S/);
      await expect(page.getByText(/Não é uma avaliação de aprendizagem/)).toBeVisible();
      const missionId = await card.getAttribute('data-mission-id');
      expect(missionId).toBeTruthy();
      const target = page.locator(`[data-mission-id="${missionId}"]`);
      const mark = target.getByRole('button', { name: /Fizemos/, pressed: false });
      await expect(mark).toBeEnabled();
      const initial = await offlineRecords(page);
      expect(initial).toEqual({
        offline: true,
        controlled: true,
        profiles: [{ id: expect.any(String), age }],
        history: [],
        progressRows: 0,
      });
      await mark.click();
      const undo = target.getByRole('button', { name: /Missão concluída/, pressed: true });
      await expect(undo).toBeEnabled();
      await page.reload();
      await expect(undo).toBeEnabled();
      expect(await offlineRecords(page)).toEqual({
        ...initial,
        history: [expect.objectContaining({ profileId: initial.profiles[0]!.id, missionId, skills: [] })],
      });
      await undo.click();
      await expect(mark).toBeEnabled();
      await page.reload();
      await expect(mark).toBeEnabled();
      expect(await offlineRecords(page)).toEqual(initial);
    } finally {
      await context.setOffline(false);
    }
  });
}
