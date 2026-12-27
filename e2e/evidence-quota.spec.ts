import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  waitForGameInput,
  getGameState,
  clickCanvasTarget,
  drawCanvasStrokeInTarget,
} from './helpers';

test('failed evidence persistence displays a safe recovery and a later real attempt can be saved', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste');
  const gameId = 'aprincar.counting-animals';
  const title = 'Conte os Bichos';
  const { frame } = await openGame(page, gameId, title);
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    Object.defineProperty(window, '__restoreAprincarEvidenceFixture', {
      configurable: true,
      value: () => {
        IDBObjectStore.prototype.add = add;
      },
    });
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'evidence')
        throw new DOMException('Fixture: evidence quota full', 'QuotaExceededError');
      return Reflect.apply(add, this, args);
    };
  });

  const answer = initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer);
  expect(answer).toBeTruthy();
  await clickCanvasTarget(page, frame, answer!);
  await expect(
    page.getByText(
      'Não foi possível guardar a brincadeira. Peça a um adulto para liberar espaço e tente novamente.',
    ),
  ).toBeVisible({ timeout: 10000 });
  await expect(page.locator('iframe')).toHaveCount(0);

  const readCount = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('aprincar');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        return await new Promise<number>((resolve, reject) => {
          const r = db.transaction('evidence', 'readonly').objectStore('evidence').count();
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      } finally {
        db.close();
      }
    });
  expect(await readCount()).toBe(0);
  await page.evaluate(() => {
    (
      window as unknown as { __restoreAprincarEvidenceFixture: () => void }
    ).__restoreAprincarEvidenceFixture();
  });
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  const retryIframe = page.locator('iframe[title="Conte os Bichos"]');
  await expect(retryIframe).toBeVisible();
  const retryFrame = await (await retryIframe.elementHandle())?.contentFrame();
  if (!retryFrame) throw Error('retry iframe missing');
  await expect
    .poll(async () => (await retryFrame.evaluate(() => window.__APRINCAR_GAME_STATE__))?.inputReady, {
      timeout: 15000,
    })
    .toBe(true);
  const retried = await getGameState(retryFrame);
  const retryAnswer = retried.targets.find(
    (t) => t.kind === 'choice' && t.value === retried.challenge.answer,
  );
  expect(retryAnswer).toBeTruthy();
  await clickCanvasTarget(page, retryFrame, retryAnswer!);
  await expect.poll(readCount, { timeout: 10000 }).toBe(1);
  await expect.poll(async () => (await getGameState(retryFrame)).level).toBeGreaterThan(retried.level);
});

const recoveryMessage =
  'Não foi possível guardar a brincadeira. Peça a um adulto para liberar espaço e tente novamente.';

async function failWritesTo(page: import('@playwright/test').Page, store: string) {
  await page.evaluate((name) => {
    const original = IDBObjectStore.prototype.put;
    Object.defineProperty(window, '__restoreAprincarPutFixture', {
      configurable: true,
      value: () => {
        IDBObjectStore.prototype.put = original;
      },
    });
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === name) throw new DOMException('Fixture: quota full', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
  }, store);
}

async function restoreWrites(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    (window as unknown as { __restoreAprincarPutFixture: () => void }).__restoreAprincarPutFixture();
  });
}

async function countStore(page: import('@playwright/test').Page, store: string) {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<number>((resolve, reject) => {
        const r = db.transaction(name, 'readonly').objectStore(name).count();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  }, store);
}

async function sessionRows(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<{ source?: string; durationSeconds?: number }>>((resolve, reject) => {
        const request = db.transaction('sessions', 'readonly').objectStore('sessions').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  });
}

async function failSessionAdds(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    Object.defineProperty(window, '__restoreAprincarAddFixture', {
      configurable: true,
      value: () => {
        IDBObjectStore.prototype.add = original;
      },
    });
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'sessions') throw new DOMException('Fixture: quota full', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
  });
}

test('failed session creation exits safely and retries after space is freed', async ({ page }) => {
  await completeOnboarding(page, 'Teste sessão');
  await failWritesTo(page, 'sessions');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.counting-animals"]')
    .getByRole('link', { name: 'Jogar Conte os Bichos' })
    .click();
  await expect(page.getByText(recoveryMessage)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('iframe')).toHaveCount(0);
  const failedRows = await sessionRows(page);
  expect(failedRows.filter((row) => row.source === 'sdk')).toHaveLength(0);
  expect(failedRows.filter((row) => row.source === 'host')).toHaveLength(1);
  expect(failedRows[0].durationSeconds).toBe(1);
  expect(await countStore(page, 'evidence')).toBe(0);
  await restoreWrites(page);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  const iframe = page.locator('iframe[title="Conte os Bichos"]');
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw Error('retry iframe missing');
  await expect
    .poll(async () => (await frame.evaluate(() => window.__APRINCAR_GAME_STATE__))?.inputReady, {
      timeout: 15000,
    })
    .toBe(true);
  await expect
    .poll(async () => (await sessionRows(page)).filter((row) => row.source === 'sdk').length)
    .toBe(1);
  expect((await sessionRows(page)).filter((row) => row.source === 'host').length).toBeGreaterThanOrEqual(2);
});

test('failed host time reservation prevents game exposure and can be retried', async ({ page }) => {
  await completeOnboarding(page, 'Teste reserva');
  await failSessionAdds(page);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.counting-animals"]')
    .getByRole('link', { name: 'Jogar Conte os Bichos' })
    .click();
  await expect(page.getByText('Não foi possível conferir o tempo de brincadeira.')).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await countStore(page, 'sessions')).toBe(0);
  expect(await countStore(page, 'evidence')).toBe(0);
  await page.evaluate(() => {
    (window as unknown as { __restoreAprincarAddFixture: () => void }).__restoreAprincarAddFixture();
  });
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  const iframe = page.locator('iframe[title="Conte os Bichos"]');
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw Error('retry iframe missing');
  await expect
    .poll(async () => (await frame.evaluate(() => window.__APRINCAR_GAME_STATE__))?.inputReady, {
      timeout: 15000,
    })
    .toBe(true);
  await expect
    .poll(async () => (await sessionRows(page)).filter((row) => row.source === 'sdk').length)
    .toBe(1);
  expect((await sessionRows(page)).filter((row) => row.source === 'host').length).toBeGreaterThanOrEqual(1);
});

test('failed drawing persistence exits without claiming the drawing was saved', async ({ page }) => {
  await completeOnboarding(page, 'Teste desenho');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const drawZone = (await getGameState(frame)).targets.find(
    (t) => t.kind === 'draw-zone' && t.value === 'paint-zone',
  );
  expect(drawZone).toBeTruthy();
  await drawCanvasStrokeInTarget(page, frame, drawZone!, [
    { x: 0.18, y: 0.3 },
    { x: 0.36, y: 0.58 },
    { x: 0.55, y: 0.28 },
  ]);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount ?? 0).toBeGreaterThan(0);
  await failWritesTo(page, 'gameState');
  const save = (await getGameState(frame)).targets.find(
    (t) => t.kind === 'action' && t.value === 'Guardar desenho',
  );
  expect(save).toBeTruthy();
  await clickCanvasTarget(page, frame, save!);
  await expect(page.getByText(recoveryMessage)).toBeVisible({ timeout: 10000 });
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await countStore(page, 'gameState')).toBe(0);
  expect(await countStore(page, 'evidence')).toBe(0);
  await restoreWrites(page);
});

test('quota on an active host heartbeat keeps the storage recovery action', async ({ page }) => {
  await completeOnboarding(page, 'Teste cronômetro');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.counting-animals"]')
    .getByRole('link', { name: 'Jogar Conte os Bichos' })
    .click();
  await expect
    .poll(async () => (await sessionRows(page)).filter((row) => row.source === 'sdk').length, {
      timeout: 15000,
    })
    .toBe(1);
  const initial = await sessionRows(page);
  await failWritesTo(page, 'sessions');
  await expect(page.getByText(recoveryMessage)).toBeVisible({ timeout: 10000 });
  await expect(page.locator('iframe')).toHaveCount(0);
  expect((await sessionRows(page)).length).toBe(initial.length);
  expect(await countStore(page, 'evidence')).toBe(0);
  await restoreWrites(page);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect
    .poll(async () => (await sessionRows(page)).filter((row) => row.source === 'sdk').length, {
      timeout: 15000,
    })
    .toBe(2);
  await expect(page.locator('iframe')).toBeVisible();
});
