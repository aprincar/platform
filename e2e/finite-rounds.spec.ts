import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
  clickCanvasTarget,
  clickThreeTarget,
} from './helpers';

for (const game of [
  { id: 'aprincar.counting-animals', title: 'Conte os Bichos', kind: 'choice' },
  { id: 'aprincar.space-shapes-3d', title: 'Formas no Espaço 3D', kind: 'shape' },
]) {
  test(`${game.title} offers a stop and resumes at the next level`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, game.id, game.title);
    for (let level = 1; level <= 3; level++) {
      await waitForGameInput(frame);
      const state = await getGameState(frame);
      expect(state.level).toBe(level);
      const target = state.targets!.find(
        (item) => item.kind === game.kind && item.value === state.challenge!.answer,
      );
      expect(target).toBeTruthy();
      if (game.kind === 'shape') await clickThreeTarget(page, frame, target!);
      else await clickCanvasTarget(page, frame, target!);
      if (level < 3) await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
    }
    const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Continuar', exact: true })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Sair da brincadeira', exact: true })).toBeVisible();
    const counts = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const read = (name: string): Promise<any[]> =>
        new Promise((resolve, reject) => {
          const request = db.transaction(name).objectStore(name).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const [evidence, rewards, state] = await Promise.all(['evidence', 'rewards', 'gameState'].map(read));
      db.close();
      return {
        evidence: evidence.length,
        rewards: rewards.length,
        levels: state.filter((row) => row.key === 'round-progress:v1').map((row) => row.value.nextLevel),
      };
    });
    expect(counts).toEqual({ evidence: 3, rewards: 3, levels: [4] });
    await dialog.getByRole('button', { name: 'Sair da brincadeira', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sair e voltar' })).toBeVisible();
    await page.getByRole('button', { name: 'Sair e voltar' }).click();
    const reopened = await openGame(page, game.id, game.title);
    await waitForGameInput(reopened.frame);
    expect((await getGameState(reopened.frame)).level).toBe(4);
  });
}

test('a failed progress checkpoint does not overwrite previously saved level', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profile = await new Promise<any>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result[0]);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gameState', 'readwrite');
      const extensionId = 'aprincar.counting-animals',
        key = 'round-progress:v1';
      tx.objectStore('gameState').put({
        id: `${profile.id}:${extensionId}:${key}`,
        profileId: profile.id,
        extensionId,
        key,
        value: { nextLevel: 1 },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'gameState') throw new DOMException('fixture quota', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
  });
  const state = await getGameState(frame);
  const correct = state.targets!.find(
    (item) => item.kind === 'choice' && item.value === state.challenge!.answer,
  );
  await clickCanvasTarget(page, frame, correct!);
  await expect(
    page.getByText(
      'Não foi possível guardar a brincadeira. Peça a um adulto para liberar espaço e tente novamente.',
    ),
  ).toBeVisible();
  const saved = await page.evaluate(
    () =>
      new Promise<any[]>((resolve, reject) => {
        const open = indexedDB.open('aprincar');
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('gameState').objectStore('gameState').getAll();
          request.onsuccess = () => {
            resolve(request.result);
            db.close();
          };
          request.onerror = () => reject(request.error);
        };
        open.onerror = () => reject(open.error);
      }),
  );
  expect(saved.find((row) => row.key === 'round-progress:v1').value.nextLevel).toBe(1);
});

test('corrupt checkpoint is preserved and reported instead of being overwritten', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profile = await new Promise<any>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result[0]);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gameState', 'readwrite');
      const extensionId = 'aprincar.counting-animals',
        key = 'round-progress:v1';
      tx.objectStore('gameState').put({
        id: `${profile.id}:${extensionId}:${key}`,
        profileId: profile.id,
        extensionId,
        key,
        value: { nextLevel: -4 },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
  await expect(
    dialog.getByText('Não foi possível recuperar sua fase. Nesta visita, a fase não será guardada.'),
  ).toBeVisible();
  expect((await getGameState(frame)).inputReady).toBe(false);
  await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const correct = state.targets!.find(
    (item) => item.kind === 'choice' && item.value === state.challenge!.answer,
  );
  await clickCanvasTarget(page, frame, correct!);
  await expect(frame.getByText('Não foi possível guardar sua fase. Peça ajuda a um adulto.')).toBeVisible();
  const level = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('aprincar');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('gameState').objectStore('gameState').getAll();
          request.onsuccess = () => {
            resolve(request.result.find((row) => row.key === 'round-progress:v1').value.nextLevel);
            db.close();
          };
          request.onerror = () => reject(request.error);
        };
      }),
  );
  expect(level).toBe(-4);
});

test('levels beyond 100000 can still be completed and saved', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profile = await new Promise<any>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result[0]);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gameState', 'readwrite');
      const extensionId = 'aprincar.counting-animals',
        key = 'round-progress:v1';
      tx.objectStore('gameState').put({
        id: `${profile.id}:${extensionId}:${key}`,
        profileId: profile.id,
        extensionId,
        key,
        value: { nextLevel: 100000 },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  expect(state.level).toBe(100000);
  const target = state.targets!.find(
    (item) => item.kind === 'choice' && item.value === state.challenge!.answer,
  );
  await clickCanvasTarget(page, frame, target!);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(100001);
  const saved = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('aprincar');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('gameState').objectStore('gameState').getAll();
          request.onsuccess = () => {
            resolve(request.result.find((row) => row.key === 'round-progress:v1').value.nextLevel);
            db.close();
          };
          request.onerror = () => reject(request.error);
        };
      }),
  );
  expect(saved).toBe(100001);
});
