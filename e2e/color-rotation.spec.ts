import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('rotating color matching preserves the challenge and selection while relaying out targets', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  const initial = await getGameState(frame);
  const piece = frame.getByRole('button', { name: /Selecionar peça,/ });
  await piece.focus();
  await page.keyboard.press('Enter');
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  const rotated = await getGameState(frame);
  expect(rotated.challenge).toEqual(initial.challenge);
  expect(rotated.level).toBe(initial.level);
  const bounds = await frame.evaluate(() => ({
    footer: document.querySelector('.aprincar-game-feedback-area')!.getBoundingClientRect().top,
    canvas: document.querySelector('canvas')!.getBoundingClientRect().top,
    scale:
      document.querySelector('canvas')!.getBoundingClientRect().height /
      window.__APRINCAR_GAME_STATE__!.viewport!.height,
  }));
  for (const target of rotated.targets.filter(
    (target) => target.kind === 'drop-zone' || target.kind === 'drag-source',
  )) {
    expect(target.x! - target.w! / 2).toBeGreaterThanOrEqual(0);
    expect(target.x! + target.w! / 2).toBeLessThanOrEqual(rotated.viewport!.width + 1);
    expect(bounds.canvas + (target.y! + target.h! / 2) * bounds.scale).toBeLessThanOrEqual(bounds.footer + 1);
  }
  await frame.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await page.screenshot({ path: test.info().outputPath('color-landscape.png') });
  await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toBeFocused();
  const answer = String(rotated.challenge.answer);
  const labels: Record<string, string> = {
    circle: 'círculo',
    triangle: 'triângulo',
    square: 'quadrado',
    diamond: 'losango',
    star: 'estrela',
  };
  await frame.getByRole('button', { name: `Destino ${labels[answer]}` }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
  expect(errors).toEqual([]);
});

test('rotating during a drag cancels it without recording an attempt', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const source = initial.targets.find((target) => target.kind === 'drag-source')!;
  const box = (await frame.locator('canvas').boundingBox())!;
  const x = box.x + (source.x! * box.width) / initial.viewport!.width;
  const y = box.y + (source.y! * box.height) / initial.viewport!.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 20, { steps: 5 });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await page.mouse.up();
  const rotated = await getGameState(frame);
  expect(rotated.challenge).toEqual(initial.challenge);
  expect(rotated.attempts).toBe(initial.attempts);
  await expect(frame.getByRole('button', { name: 'Selecionar peça', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('rotation keeps an in-flight answer locked until its evidence is acknowledged', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let held = false;
    MessagePort.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      const response = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (!held && response?.type === 'host.response' && response.ok && response.payload?.accepted === true) {
        held = true;
        (window as any).__releaseColorEvidence = () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  await frame.getByRole('button', { name: 'Selecionar peça', exact: true }).focus();
  await page.keyboard.press('Enter');
  const option = initial.challenge.options!.indexOf(initial.challenge.answer!);
  await frame.getByRole('button', { name: `Destino ${option + 1}`, exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__releaseColorEvidence))).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  expect((await getGameState(frame)).inputReady).toBe(false);
  await frame.getByRole('button', { name: 'Selecionar peça', exact: true }).focus();
  await page.keyboard.press('Enter');
  expect((await getGameState(frame)).inputReady).toBe(false);
  await page.evaluate(() => (window as any).__releaseColorEvidence());
  await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
  const evidenceCount = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<any[]>((resolve, reject) => {
      const request = db.transaction('evidence').objectStore('evidence').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows.filter((row) => row.gameId === 'aprincar.color-match').length;
  });
  expect(evidenceCount).toBe(1);
});
