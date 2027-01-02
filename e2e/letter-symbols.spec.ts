import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true });

async function seedAdvancedLetters(page: Page) {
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
        const extensionId = 'aprincar.letter-hunt';
        transaction.objectStore('gameState').put({
          id: `${profileId}:${extensionId}:round-progress:v1`,
          profileId,
          extensionId,
          key: 'round-progress:v1',
          value: { nextLevel: 6 },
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

test('letters and symbols keep their positions, meaning and attempt on rotation', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAdvancedLetters(page);
  const { frame } = await openGame(page, 'aprincar.letter-hunt', 'Caça às Letras');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  expect(initial.level).toBe(6);
  const group = frame.getByRole('group', { name: 'Opções de letras e símbolos' });
  const choices = group.getByRole('button');
  await expect(choices).toHaveCount(6);
  const symbol = group.getByRole('button', { name: /^Escolher símbolo / });
  await page.screenshot({ path: info.outputPath('initial.png') });
  await expect(symbol).toHaveCount(1);
  await symbol.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  await waitForGameInput(frame);
  for (const [width, height] of [
    [320, 720],
    [568, 320],
    [844, 390],
    [820, 1180],
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => (await getGameState(frame)).viewport?.width)
      .toBe(await frame.evaluate(() => innerWidth));
    const after = await getGameState(frame);
    expect(after.challenge).toEqual(initial.challenge);
    expect(after.attempts).toBe(1);
    expect(after.level).toBe(6);
    await expect(symbol).toBeFocused();
    await page.screenshot({ path: info.outputPath('choices-' + width + '.png') });
    const bounds = await choices.evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
          right: r.right,
          bottom: r.bottom,
          width: innerWidth,
          height: innerHeight,
        };
      }),
    );
    expect(bounds).toHaveLength(6);
    for (const [i, r] of bounds.entries()) {
      expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(48);
      expect(Math.min(r.x, r.y, r.width - r.right, r.height - r.bottom)).toBeGreaterThanOrEqual(0);
      for (const b of bounds.slice(0, i))
        expect(r.x >= b.right || b.x >= r.right || r.y >= b.bottom || b.y >= r.bottom).toBe(true);
    }
  }
  await group
    .getByRole('button', { name: 'Escolher ' + initial.challenge.answer, exact: true })
    .press('Space');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(7);
});
