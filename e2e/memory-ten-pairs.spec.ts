import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true });

async function seedTenPairs(page: Page) {
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const profiles = await new Promise<Array<{ id: string }>>((resolve, reject) => {
        const request = db.transaction('profiles').objectStore('profiles').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('gameState', 'readwrite');
        const profileId = profiles[0]!.id;
        const extensionId = 'aprincar.memory-animals';
        transaction.objectStore('gameState').put({
          id: `${profileId}:${extensionId}:round-progress:v1`,
          profileId,
          extensionId,
          key: 'round-progress:v1',
          value: { nextLevel: 25 },
          updatedAt: new Date().toISOString(),
        });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  });
}

for (const viewport of [
  { width: 568, height: 320 },
  { width: 844, height: 390 },
]) {
  test(`ten pairs can be completed across pages at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await seedTenPairs(page);
    let { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
    await waitForGameInput(frame);
    let state = await getGameState(frame);
    const crossPageIndex = () =>
      state.challenge.cards!.findIndex(
        (card, index) =>
          index < 10 && state.challenge.cards!.some((other, j) => j >= 10 && other.pairId === card.pairId),
      );
    // A random shuffle can happen to place each pair on one page. Retry a few
    // freshly generated boards so this test can exercise a cross-page pair.
    for (let retry = 0; crossPageIndex() < 0 && retry < 4; retry++) {
      await page.reload();
      const iframe = page.locator('iframe[title="Memória dos Bichos"]');
      await expect(iframe).toBeVisible();
      const candidate = await (await iframe.elementHandle())?.contentFrame();
      if (!candidate) throw new Error('Memory iframe missing');
      frame = candidate;
      await expect
        .poll(async () => Boolean(await frame.evaluate(() => window.__APRINCAR_GAME_STATE__)))
        .toBe(true);
      await waitForGameInput(frame);
      state = await getGameState(frame);
    }
    expect(state.level).toBe(25);
    expect(state.challenge.pairs).toBe(10);
    expect(state.challenge.cards).toHaveLength(20);
    await page.screenshot({ path: info.outputPath('page-1.png') });
    const next = frame.getByRole('button', { name: 'Próximas cartas' });
    const previous = frame.getByRole('button', { name: 'Cartas anteriores' });
    await expect(next).toBeVisible();
    await expect(next).toBeEnabled();
    await expect(previous).toBeDisabled();
    const checkPage = async (start: number) => {
      const cards = frame.getByRole('button', { name: /^Carta \d+, fechada$/ });
      expect(await cards.count()).toBe(10);
      const boxes = [];
      for (let index = start; index < start + 10; index++) {
        const card = frame.getByRole('button', { name: `Carta ${index + 1}, fechada` });
        const box = await card.boundingBox();
        expect(box).toBeTruthy();
        expect(box!.width).toBeGreaterThanOrEqual(48);
        expect(box!.height).toBeGreaterThanOrEqual(48);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
        boxes.push(box!);
      }
      for (const nav of [previous, next]) {
        const navBox = await nav.boundingBox();
        expect(navBox).toBeTruthy();
        expect(navBox!.width).toBeGreaterThanOrEqual(44);
        expect(navBox!.height).toBeGreaterThanOrEqual(44);
        for (const card of boxes) {
          expect(
            navBox!.x + navBox!.width <= card.x ||
              card.x + card.width <= navBox!.x ||
              navBox!.y + navBox!.height <= card.y ||
              card.y + card.height <= navBox!.y,
          ).toBe(true);
        }
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const b = boxes[j]!;
          expect(
            a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
          ).toBe(true);
        }
    };
    await checkPage(0);
    const cards = state.challenge.cards!;
    const crossFirst = crossPageIndex();
    expect(crossFirst).toBeGreaterThanOrEqual(0);
    const crossSecond = cards.findIndex(
      (card, index) => index >= 10 && card.pairId === cards[crossFirst]!.pairId,
    );
    await frame.getByRole('button', { name: `Carta ${crossFirst + 1}, fechada` }).click();
    await expect(
      frame.getByRole('button', { name: new RegExp(`^Carta ${crossFirst + 1}, aberta, `) }),
    ).toBeVisible();
    await next.focus();
    await expect(next).toBeFocused();
    await page.screenshot({ path: info.outputPath('navigation-focus.png') });
    await page.keyboard.press('Enter');
    await checkPage(10);
    await expect(next).toBeDisabled();
    await expect(previous).toBeEnabled();
    await page.screenshot({ path: info.outputPath('page-2.png') });
    await frame.getByRole('button', { name: `Carta ${crossSecond + 1}, fechada` }).click();
    await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
    await frame.getByRole('button', { name: 'Cartas anteriores' }).click();
    await expect(
      frame.getByRole('button', { name: new RegExp(`^Carta ${crossFirst + 1}, par encontrado, `) }),
    ).toBeVisible();

    const pairs = new Map<string, number[]>();
    cards.forEach((card, index) => pairs.set(card.pairId, [...(pairs.get(card.pairId) ?? []), index]));
    let currentPage = 0;
    let matched = 1;
    const tap = async (index: number) => {
      const requiredPage = index < 10 ? 0 : 1;
      if (requiredPage !== currentPage) {
        const navigation = frame.getByRole('button', {
          name: requiredPage === 0 ? 'Cartas anteriores' : 'Próximas cartas',
        });
        const box = await navigation.boundingBox();
        expect(box).toBeTruthy();
        await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
        currentPage = requiredPage;
      }
      const card = frame.getByRole('button', { name: `Carta ${index + 1}, fechada` });
      const box = await card.boundingBox();
      expect(box).toBeTruthy();
      await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
    };
    for (const [pairId, indices] of pairs) {
      if (pairId === cards[crossFirst]!.pairId) continue;
      expect(indices).toHaveLength(2);
      await tap(indices[0]!);
      await expect(
        frame.getByRole('button', { name: new RegExp(`^Carta ${indices[0]! + 1}, aberta, `) }),
      ).toBeVisible();
      await tap(indices[1]!);
      matched++;
      if (matched < 10) await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(matched);
    }
    expect(matched).toBe(10);
    await expect.poll(async () => (await getGameState(frame)).level).toBe(26);
  });
}

test('rotation keeps the active page, announcements and card identities when ten pairs reflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await seedTenPairs(page);
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const { challenge } = await getGameState(frame);
  const cards = frame.getByRole('button', { name: /^Carta [0-9]+,/ });
  const feedback = frame.locator('.aprincar-game-feedback');
  const previous = frame.getByRole('button', { name: 'Cartas anteriores' });
  const next = frame.getByRole('button', { name: 'Próximas cartas' });
  await next.press('Enter');
  await expect(feedback).toHaveText('Cartas 11 a 20 de 20');
  const eleven = frame.getByRole('button', { name: 'Carta 11, fechada' });
  await expect(eleven).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards).toHaveCount(20);
  await expect(next).toHaveCount(0);
  await expect(previous).toHaveCount(0);
  await expect(eleven).toBeFocused();
  await expect(feedback).toHaveText('Cartas 1 a 20 de 20');
  await page.screenshot({ path: test.info().outputPath('twenty-cards.png') });
  await eleven.press('Enter');
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(cards).toHaveCount(10);
  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
  await expect(frame.getByRole('button', { name: /^Carta 11, aberta,/ })).toBeFocused();
  await expect(feedback).toHaveText('Procure o par!');
  await page.screenshot({ path: test.info().outputPath('return-to-page-two.png') });
  const message = (await feedback.boundingBox())!;
  for (const card of await cards.all()) {
    const box = (await card.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(message.y);
  }
  expect(await getGameState(frame)).toMatchObject({
    challenge,
    moves: 0,
    matchedPairs: 0,
    level: 25,
    memoryPage: 2,
  });
  await previous.press('Enter');
  await expect(frame.getByRole('button', { name: 'Carta 1, fechada' })).toBeFocused();
  await expect(next).toBeEnabled();
});
