import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

async function storedProgress(page: Page) {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = (store: string) =>
      new Promise<any[]>((resolve, reject) => {
        const request = database.transaction(store, 'readonly').objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [evidence, rewards, rows] = await Promise.all(['evidence', 'rewards', 'gameState'].map(read));
    database.close();
    return {
      evidence: evidence.length,
      rewards: rewards.length,
      levels: rows
        .filter((row) => row.extensionId === 'aprincar.memory-animals' && row.key === 'round-progress:v1')
        .map((row) => row.value.nextLevel),
    };
  });
}

async function playThreeRounds(frame: Frame) {
  for (let level = 1; level <= 3; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.level).toBe(level);
    const cards = state.challenge.cards!;
    const groups = new Map<string, number[]>();
    cards.forEach((card, index) => groups.set(card.pairId, [...(groups.get(card.pairId) ?? []), index]));
    expect(groups.size).toBe(2);
    let matched = 0;
    for (const indices of groups.values()) {
      for (const index of indices) {
        const button = frame.getByRole('button', { name: `Carta ${index + 1}, fechada` });
        await button.click();
        await expect(
          frame.getByRole('button', { name: new RegExp(`^Carta ${index + 1}, (aberta|par encontrado), `) }),
        ).toBeVisible();
      }
      matched++;
      if (matched < groups.size)
        await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(matched);
    }
    if (level < 3) await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
}

for (const action of ['continuar', 'sair'] as const) {
  test(`rotating during memory pause preserves progress after ${action}`, async ({ page }, info) => {
    test.setTimeout(150_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
    await playThreeRounds(frame);
    const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Continuar', exact: true })).toBeFocused();
    const before = await getGameState(frame);
    expect(before.roundPause).toBe(true);
    expect(before.inputReady).toBe(false);
    const counts = await storedProgress(page);
    expect(counts).toEqual({ evidence: 3, rewards: 3, levels: [4] });
    const viewports =
      action === 'continuar'
        ? [
            { width: 320, height: 720 },
            { width: 390, height: 844 },
            { width: 568, height: 320 },
            { width: 820, height: 1180 },
            { width: 1280, height: 800 },
            { width: 568, height: 320 },
          ]
        : [{ width: 568, height: 320 }];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await expect(dialog).toBeVisible();
      for (const label of ['Continuar', 'Sair da brincadeira']) {
        const button = dialog.getByRole('button', { name: label, exact: true });
        await button.scrollIntoViewIfNeeded();
        const box = (await button.boundingBox())!;
        const iframe = (await page.locator('iframe[title="Memória dos Bichos"]').boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(48);
        expect(box.height).toBeGreaterThanOrEqual(48);
        expect(box.x).toBeGreaterThanOrEqual(iframe.x - 1);
        expect(box.y).toBeGreaterThanOrEqual(iframe.y - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(iframe.x + iframe.width + 1);
        expect(box.y + box.height).toBeLessThanOrEqual(iframe.y + iframe.height + 1);
      }
      try {
        await expect
          .poll(async () => {
            const actual = await frame.evaluate(() => window.innerWidth);
            return (await getGameState(frame)).viewport?.width === actual;
          })
          .toBe(true);
      } catch (error) {
        console.log(
          'viewport-debug',
          viewport,
          await frame.evaluate(() => ({
            width: window.innerWidth,
            height: window.innerHeight,
            canvas: document.querySelector('canvas')?.getBoundingClientRect().toJSON(),
            state: window.__APRINCAR_GAME_STATE__?.viewport,
          })),
        );
        throw error;
      }
      await expect(dialog.getByRole('button', { name: 'Continuar', exact: true })).toBeFocused();
      const paused = await getGameState(frame);
      expect(paused.challenge.cards).toEqual(before.challenge.cards);
      expect(paused.roundPause).toBe(true);
      expect(await storedProgress(page)).toEqual(counts);
      await page.screenshot({ path: info.outputPath(`pause-${viewport.width}x${viewport.height}.png`) });
    }
    if (action === 'continuar') {
      await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBe(568);
      await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
      await waitForGameInput(frame);
      const next = await getGameState(frame);
      expect(next.level).toBe(4);
      expect(next.challenge.pairs).toBe(3);
      expect(next.viewport?.width).toBe(568);
      expect(next.matchedPairs).toBe(0);
      expect(await storedProgress(page)).toEqual(counts);
      await page.screenshot({ path: info.outputPath('continued-568x320.png') });
      const buttons = await frame.getByRole('button', { name: /^Carta \d+, fechada$/ }).all();
      expect(buttons.length).toBeGreaterThan(0);
      for (const button of buttons) {
        const box = (await button.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(48);
        expect(box.height).toBeGreaterThanOrEqual(48);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(569);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(321);
      }
    } else {
      await dialog.getByRole('button', { name: 'Sair da brincadeira', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Sair e voltar' })).toBeVisible();
      await page.getByRole('button', { name: 'Sair e voltar' }).click();
      expect(await storedProgress(page)).toEqual(counts);
      const reopened = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
      await waitForGameInput(reopened.frame);
      expect((await getGameState(reopened.frame)).level).toBe(4);
      expect(await storedProgress(page)).toEqual(counts);
      await page.screenshot({ path: info.outputPath('reopened-568x320.png') });
    }
    expect(pageErrors).toEqual([]);
  });
}
