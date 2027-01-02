import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, confirmAdult, getGameState, openGame, waitForGameInput } from './helpers';

const game = 'aprincar.paint-free';
const paintState = async (frame: Frame) =>
  (await getGameState(frame)) as Awaited<ReturnType<typeof getGameState>> & {
    paintId: string | null;
    paintCount: number;
  };
const press = (frame: Frame, name: string) => frame.getByRole('button', { name, exact: true }).press('Enter');

async function openPainting(page: Page) {
  const { frame } = await openGame(page, game, 'Pintura Livre');
  await waitForGameInput(frame);
  return frame;
}

async function mark(frame: Frame) {
  const area = frame.getByRole('button', { name: 'Área de pintura' });
  await area.press('Space');
  await area.press('ArrowRight');
  await area.press('Space');
}

async function save(frame: Frame) {
  await press(frame, 'Guardar');
  await expect.poll(async () => (await paintState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
  return (await paintState(frame)).paintId;
}

async function snapshots(page: Page) {
  return page.evaluate(async (gameId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = (store: string) =>
      new Promise<
        Array<{ extensionId: string; gameId: string; key: string; profileId: string; value: unknown }>
      >((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    try {
      return {
        drawings: (await read('gameState')).filter(
          (row) => row.extensionId === gameId && row.key.startsWith('paint:'),
        ),
        evidence: (await read('evidence')).filter((row) => row.gameId === gameId),
      };
    } finally {
      db.close();
    }
  }, game);
}

test('quota on the gallery index never leaves a drawing outside the gallery after reload', async ({
  page,
}) => {
  test.setTimeout(120000);
  await completeOnboarding(page, 'Teste', 6);
  const frame = await openPainting(page);
  await mark(frame);
  const first = await save(frame);
  const prior = await snapshots(page);
  expect(prior.drawings).toHaveLength(2);
  await press(frame, 'Novo');
  await mark(frame);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'gameState' && args[0]?.key === 'paint:index')
        throw new DOMException('Test gallery index quota', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
  });
  await press(frame, 'Guardar');
  await expect(
    page.getByText(
      'Não foi possível guardar a brincadeira. Peça a um adulto para liberar espaço e tente novamente.',
    ),
  ).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.goto('/');
  const restored = await openPainting(page);
  expect(await paintState(restored)).toMatchObject({ paintId: first, paintCount: 1, paintStrokeCount: 1 });
  expect(await snapshots(page)).toEqual(prior);
});

test('a profile switch and an edit cannot transfer another child’s saved drawing', async ({ page }) => {
  test.setTimeout(120000);
  await completeOnboarding(page, 'Lia', 6);
  const frame = await openPainting(page);
  await mark(frame);
  const first = await save(frame);
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu de perfis' });
  await menu.click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Bia');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(menu).toContainText('Bia');
  const second = await openPainting(page);
  expect(await paintState(second)).toMatchObject({ paintId: null, paintCount: 0, paintStrokeCount: 0 });
  await mark(second);
  const other = await save(second);
  expect(other).not.toBe(first);
  await mark(second);
  expect(await save(second)).toBe(other);
  await page.goto('/');
  await menu.click();
  await page.getByRole('menuitem', { name: 'Lia' }).click();
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(menu).toContainText('Lia');
  const restored = await openPainting(page);
  expect(await paintState(restored)).toMatchObject({ paintId: first, paintCount: 1, paintStrokeCount: 1 });
  const { drawings } = await snapshots(page);
  expect(drawings).toHaveLength(4);
  const firstRow = drawings.find((item) => item.key === 'paint:' + first)!;
  const secondRow = drawings.find((item) => item.key === 'paint:' + other)!;
  expect(firstRow.profileId).not.toBe(secondRow.profileId);
  for (const [row, id, count] of [
    [firstRow, first, 1],
    [secondRow, other, 2],
  ] as const) {
    expect((row.value as { strokes: unknown[] }).strokes).toHaveLength(count);
    expect(
      drawings.find((item) => item.key === 'paint:index' && item.profileId === row.profileId)?.value,
    ).toEqual({ version: 1, ids: [id] });
  }
});

for (const way of ['button', 'device Back'] as const) {
  test(`leaving by the ${way} keeps a drawing that was not saved`, async ({ page }) => {
    await completeOnboarding(page, 'Teste', 5);
    await page.goto('/discover');
    await page.getByRole('link', { name: 'Jogar Pintura Livre' }).click();
    const iframe = page.locator('iframe[title="Pintura Livre"]');
    await expect(iframe).toBeVisible();
    const frame = (await (await iframe.elementHandle())!.contentFrame())!;
    await waitForGameInput(frame);
    await mark(frame);
    await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
    const dialog = page.getByRole('dialog');
    if (way === 'button') {
      await page.getByRole('button', { name: 'Sair do jogo' }).click();
      // Staying is possible, and the drawing goes on from where it was.
      await dialog.getByRole('button', { name: 'Continuar jogando' }).click();
      await expect.poll(async () => (await paintState(frame)).paintSaved).toBe(true);
      await mark(frame);
      await page.getByRole('button', { name: 'Sair do jogo' }).click();
    } else {
      await page.evaluate(() => history.back());
    }
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/play\//);
    if (way === 'button') await dialog.getByRole('button', { name: 'Sair e voltar' }).click();
    else {
      await expect.poll(async () => (await paintState(frame)).paintSaved).toBe(true);
      // A second Back in the same second counts as a double tap and stays.
      await page.waitForTimeout(1000);
      await page.evaluate(() => history.back());
    }
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page).toHaveURL(way === 'button' ? /\/$/ : /discover/);
    const again = await openPainting(page);
    await expect
      .poll(async () => (await getGameState(again)).paintStrokeCount)
      .toBe(way === 'button' ? 2 : 1);
    expect((await paintState(again)).paintCount).toBe(1);
  });
}

test('a painting opened by its address is kept and Back asks first', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/play/aprincar.paint-free');
  const iframe = page.locator('iframe[title="Pintura Livre"]');
  await expect(iframe).toBeVisible();
  const frame = (await (await iframe.elementHandle())!.contentFrame())!;
  await waitForGameInput(frame);
  await mark(frame);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  await page.evaluate(() => history.back());
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(async () => (await paintState(frame)).paintSaved).toBe(true);
  await expect(page).toHaveURL(/\/play\//);
  await page.waitForTimeout(1000);
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('iframe')).toHaveCount(0);
  const again = await openPainting(page);
  await expect.poll(async () => (await getGameState(again)).paintStrokeCount).toBe(1);
});

for (const gap of [0, 30, 50])
  test(`a double tap on the device Back with ${gap} ms between keeps the drawing and asks first`, async ({
    page,
  }) => {
    await completeOnboarding(page, 'Teste', 5);
    await page.goto('/discover');
    await page.getByRole('link', { name: 'Jogar Pintura Livre' }).click();
    const iframe = page.locator('iframe[title="Pintura Livre"]');
    await expect(iframe).toBeVisible();
    const frame = (await (await iframe.elementHandle())!.contentFrame())!;
    await waitForGameInput(frame);
    await mark(frame);
    await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
    await page.evaluate(async (gap) => {
      history.back();
      if (gap) await new Promise((resolve) => setTimeout(resolve, gap));
      history.back();
    }, gap);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(async () => (await paintState(frame)).paintSaved).toBe(true);
    await expect(page).toHaveURL(/\/play\//);
    // After that second, Back leaves as before.
    await page.waitForTimeout(1000);
    await page.evaluate(() => history.back());
    await expect(page).toHaveURL(/discover/);
    const again = await openPainting(page);
    await expect.poll(async () => (await getGameState(again)).paintStrokeCount).toBe(1);
  });
