import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

const symbols: Record<string, string> = {
  circle: 'círculo',
  triangle: 'triângulo',
  square: 'quadrado',
  diamond: 'losango',
  star: 'estrela',
};
for (const [width, height] of [
  [320, 720],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
]) {
  test(`symbol matching remains distinct and operable at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await waitForGameInput(frame);
    await expect(frame.getByText(/Leve a peça até o /)).toBeVisible();
    const toggle = frame.getByRole('button', { name: 'Usar formas' });
    await expect(toggle).toBeVisible();
    const bb = (await toggle.boundingBox())!;
    expect(bb.width).toBeGreaterThanOrEqual(48);
    expect(bb.height).toBeGreaterThanOrEqual(48);
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(frame.getByText('Encontre a mesma forma')).toBeVisible();
    await expect(frame.getByRole('button', { name: 'Usar formas' })).toBeFocused();
    await expect(frame.getByRole('button', { name: 'Usar formas' })).toHaveAttribute('aria-pressed', 'true');
    const state = await getGameState(frame);
    const answer = String(state.challenge.answer);
    const piece = frame.getByRole('button', { name: `Selecionar peça, ${symbols[answer]}` });
    const correct = frame.getByRole('button', { name: `Destino ${symbols[answer]}` });
    const wrong = state.challenge.options!.find((x) => x !== answer)!;
    await page.screenshot({ path: info.outputPath(`symbol-${width}x${height}.png`) });
    await piece.focus();
    await page.keyboard.press('Space');
    await frame.getByRole('button', { name: `Destino ${symbols[String(wrong)]}` }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await piece.focus();
    await page.keyboard.press('Enter');
    await correct.focus();
    await page.keyboard.press('Space');
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
    const evidence = await page.evaluate(async () => {
      const d = await new Promise<IDBDatabase>((r, j) => {
        const q = indexedDB.open('aprincar');
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const rows = await new Promise<any[]>((r, j) => {
        const q = d.transaction('evidence').objectStore('evidence').getAll();
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      d.close();
      return rows;
    });
    const rows = evidence.filter((e: any) => e.gameId === 'aprincar.color-match');
    expect(rows.map((r: any) => r.result).sort()).toEqual(['failure', 'success']);
    expect(rows.every((r: any) => r.skillId === 'perception.shapes.match')).toBe(true);
  });
}

test('switching modes retains focus and ignores repeated activation while restoring', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    const session = (window as any).AprincarRoundSession;
    const restore = session.restore;
    session.restore = (...args: unknown[]) =>
      new Promise((resolve, reject) => {
        (window as any).__finishRestore = () => restore(...args).then(resolve, reject);
      });
  });
  const toggle = frame.getByRole('button', { name: 'Usar formas' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-disabled', 'true');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await frame.evaluate(() => (window as any).__finishRestore());
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  await expect(toggle).not.toHaveAttribute('aria-disabled');
  await expect(toggle).toBeFocused();
});

test.describe('touch and switching', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('canceled source and destination remain neutral; the original colors mode returns', async ({
    page,
  }) => {
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await waitForGameInput(frame);
    const toggle = frame.getByRole('button', { name: 'Usar formas' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const state = await getGameState(frame);
    const piece = state.targets.find((t) => t.kind === 'drag-source')!;
    const wrong = state.targets.find((t) => t.kind === 'drop-zone' && t.value !== state.challenge.answer)!;
    const correct = state.targets.find((t) => t.kind === 'drop-zone' && t.value === state.challenge.answer)!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const pos = (target: typeof piece) => ({
      x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
      y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
    });
    const cdp = await page.context().newCDPSession(page);
    const cancel = async (target: typeof piece) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pos(target)] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    };
    await cancel(piece);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await page.touchscreen.tap(pos(piece).x, pos(piece).y);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await cancel(wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(0);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.touchscreen.tap(pos(correct).x, pos(correct).y);
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
    await expect(toggle).toBeEnabled();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(frame.getByText(/Leve a peça até o /)).toBeVisible();
    const originalPiece = frame.getByRole('button', { name: 'Selecionar peça', exact: true });
    await expect(originalPiece).toBeVisible();
    const original = await getGameState(frame);
    const index = original.challenge.options!.indexOf(original.challenge.answer!);
    await originalPiece.focus();
    await page.keyboard.press('Enter');
    await frame.getByRole('group', { name: 'Destinos da peça' }).getByRole('button').nth(index).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(original.level);
    const skills = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((r, j) => {
        const q = indexedDB.open('aprincar');
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const rows = await new Promise<any[]>((r, j) => {
        const q = db.transaction('evidence').objectStore('evidence').getAll();
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      db.close();
      return rows
        .filter((row: any) => row.gameId === 'aprincar.color-match')
        .map((row: any) => row.skillId)
        .sort();
    });
    expect(skills).toEqual(['perception.colors.match', 'perception.shapes.match']);
    await cdp.detach();
  });
});

test('symbol matching accepts a touch drag, with canceled drag neutral', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const source = state.targets.find((t) => t.kind === 'drag-source')!;
  const target = state.targets.find((t) => t.kind === 'drop-zone' && t.value === state.challenge.answer)!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const pos = (t: typeof source) => ({
    x: canvas.x + (t.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (t.y! * canvas.height) / state.viewport!.height,
  });
  const a = pos(source),
    b = pos(target);
  const cdp = await page.context().newCDPSession(page);
  const begin = async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
    for (let i = 1; i <= 12; i++)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 12, y: a.y + ((b.y - a.y) * i) / 12 }],
      });
  };
  await begin();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(0);
  await begin();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
  await cdp.detach();
});

test('legacy color progress and symbol progress remain separate across switches and reload', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profiles = await new Promise<Array<{ id: string }>>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gameState', 'readwrite');
      const profileId = profiles[0]!.id;
      const extensionId = 'aprincar.color-match';
      tx.objectStore('gameState').put({
        id: `${profileId}:${extensionId}:round-progress:v1`,
        profileId,
        extensionId,
        key: 'round-progress:v1',
        value: { nextLevel: 7 },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  let { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  expect((await getGameState(frame)).level).toBe(7);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  let state = await getGameState(frame);
  expect(state.level).toBe(1);
  const answer = String(state.challenge.answer);
  await frame.getByRole('button', { name: `Selecionar peça, ${symbols[answer]}` }).focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('button', { name: `Destino ${symbols[answer]}` }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('colors');
  expect((await getGameState(frame)).level).toBe(7);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gameState', 'readwrite');
      const store = tx.objectStore('gameState');
      const request = store.getAll();
      request.onsuccess = () => {
        const row = request.result.find(
          (r: any) => r.extensionId === 'aprincar.color-match' && r.key === 'round-progress:v1',
        );
        row.value.nextLevel = 9;
        store.put(row);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).level).toBe(9);
  await page.reload();
  const handle = await page.locator('iframe[title="Mundo das Cores"]').elementHandle();
  frame = (await handle?.contentFrame())!;
  await expect
    .poll(async () => Boolean(await frame.evaluate(() => window.__APRINCAR_GAME_STATE__)))
    .toBe(true);
  await waitForGameInput(frame);
  expect((await getGameState(frame)).level).toBe(9);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  state = await getGameState(frame);
  expect(state.level).toBe(2);
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<any[]>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows
      .filter((row) => row.extensionId === 'aprincar.color-match')
      .map((row) => [row.key, row.value.nextLevel])
      .sort();
  });
  expect(stored).toEqual([
    ['round-progress:symbols:v1', 2],
    ['round-progress:v1', 9],
  ]);
});

test('a legacy host rejecting symbol checkpoints warns and does not claim a saved level', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    const sdk = (window as any).aprincar;
    const original = sdk.storage.advanceLevel;
    sdk.storage.advanceLevel = (level: number, key: string) =>
      key === 'round-progress:symbols:v1'
        ? Promise.reject(new Error('legacy host rejects key'))
        : original(level, key);
  });
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  const state = await getGameState(frame);
  const answer = String(state.challenge.answer);
  await frame.getByRole('button', { name: `Selecionar peça, ${symbols[answer]}` }).focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('button', { name: `Destino ${symbols[answer]}` }).focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByText('Não foi possível guardar sua fase. Peça ajuda a um adulto.')).toBeVisible();
  const count = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<any[]>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows.filter(
      (row) => row.extensionId === 'aprincar.color-match' && row.key === 'round-progress:symbols:v1',
    ).length;
  });
  expect(count).toBe(0);
});
