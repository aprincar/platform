import { test, expect, type Frame } from '@playwright/test';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import {
  completeOnboarding,
  confirmAdult,
  openGame,
  getGameState,
  clickCanvasTarget,
  drawCanvasStrokeInTarget,
  waitForGameInput,
} from './helpers';

type PaintState = Awaited<ReturnType<typeof getGameState>> & {
  paintId?: string;
  paintCount?: number;
  drawingBounds: { width: number; height: number };
};
const getPaintState = async (frame: Frame) => (await getGameState(frame)) as PaintState;

test('pintura guarda cores e todos os pontos, e restaura após recarga', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const zone = initial.targets.find((t) => t.kind === 'draw-zone' && t.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.1, y: 0.3 },
    { x: 0.8, y: 0.3 },
  ]);
  const palette =
    initial.targets.find((t) => t.kind === 'palette-choice' && t.value === 'color-1') ??
    initial.targets.filter((t) => t.kind === 'palette-choice')[1]!;
  await clickCanvasTarget(page, frame, palette);
  const canvas = frame.locator('canvas');
  const box = (await canvas.boundingBox())!;
  const dims = await canvas.evaluate((element: HTMLCanvasElement) => ({
    width: element.width,
    height: element.height,
  }));
  const left = zone.x! - zone.w! / 2;
  const top = zone.y! - zone.h! / 2;
  await page.mouse.move(
    box.x + ((left + zone.w! * 0.1) * box.width) / dims.width,
    box.y + ((top + zone.h! * 0.5) * box.height) / dims.height,
  );
  await page.mouse.down();
  await page.mouse.move(
    box.x + ((left + zone.w! * 0.8) * box.width) / dims.width,
    box.y + ((top + zone.h! * 0.6) * box.height) / dims.height,
    { steps: 520 },
  );
  await page.mouse.up();

  await clickCanvasTarget(
    page,
    frame,
    initial.targets.find((t) => t.kind === 'action' && t.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return await new Promise<any>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => {
        const index = request.result.find((row: any) => row.key === 'paint:index')?.value;
        resolve(request.result.find((row: any) => row.key === `paint:${index?.ids?.[0]}`)?.value);
      };
      request.onerror = () => reject(request.error);
    });
  });
  expect(saved.strokes).toHaveLength(2);
  expect(saved.strokes[0].color).not.toBe(saved.strokes[1].color);
  expect(saved.strokes[1].points.length).toBeGreaterThan(500);
  expect(saved.strokes[1].width).toBeGreaterThan(0);
  await page.reload();
  const game = page.frameLocator('iframe');
  await expect.poll(async () => game.locator('canvas').count()).toBeGreaterThan(0);
  const restored = page.frames().find((f) => f !== page.mainFrame())!;
  await expect.poll(async () => (await getGameState(restored)).paintStrokeCount).toBe(2);
});

test('três criações permanecem separadas, permitem desfazer, borracha e exclusão', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const clickAction = async (label: string) => {
    const state = await getGameState(frame);
    const target = state.targets.find((item) => item.kind === 'action' && item.value === label);
    expect(target, `ação ${label}`).toBeTruthy();
    await clickCanvasTarget(page, frame, target!);
  };
  const draw = async (y: number) => {
    const state = await getGameState(frame);
    const zone = state.targets.find((item) => item.kind === 'draw-zone' && item.value === 'paint-zone')!;
    await drawCanvasStrokeInTarget(page, frame, zone, [
      { x: 0.2, y },
      { x: 0.7, y },
    ]);
  };
  const save = async (count: number) => {
    await clickAction('Guardar desenho');
    await expect.poll(async () => (await getPaintState(frame)).paintCount, { timeout: 15000 }).toBe(count);
  };
  await draw(0.2);
  await save(1);
  await clickAction('Novo');
  await draw(0.4);
  await clickAction('Borracha');
  await draw(0.4);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await clickAction('Desfazer');
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  await clickAction('Borracha');
  await draw(0.4);
  await save(2);
  const savedSecond = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<any[]>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
  const secondId = savedSecond.find((row) => row.key === 'paint:index').value.ids[1];
  const second = savedSecond.find((row) => row.key === `paint:${secondId}`).value;
  expect(second.strokes).toHaveLength(2);
  expect(second.strokes[1].color).toBe(0xffffff);
  await clickAction('Novo');
  await draw(0.6);
  await save(3);
  const last = await getPaintState(frame);
  const originalRatio = last.drawingBounds.width / last.drawingBounds.height;
  await page.screenshot({
    path: process.env.APRINCAR_PAINT_EVIDENCE_DIR
      ? path.join(process.env.APRINCAR_PAINT_EVIDENCE_DIR, 'antes-girar.png')
      : testInfo.outputPath('antes-girar.png'),
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getPaintState(frame)).viewport!.width).toBeGreaterThan(600);
  const rotated = await getPaintState(frame);
  expect(rotated.drawingBounds.width / rotated.drawingBounds.height).toBeCloseTo(originalRatio, 2);
  await page.screenshot({
    path: process.env.APRINCAR_PAINT_EVIDENCE_DIR
      ? path.join(process.env.APRINCAR_PAINT_EVIDENCE_DIR, 'depois-girar.png')
      : testInfo.outputPath('depois-girar.png'),
  });
  await clickAction('Galeria');
  await expect
    .poll(async () =>
      (await getGameState(frame)).targets.some(
        (target) => target.kind === 'action' && target.value === 'Anterior',
      ),
    )
    .toBe(true);
  await clickAction('Anterior');
  await expect.poll(async () => (await getPaintState(frame)).paintId).not.toBe(last.paintId);
  await clickAction('Excluir');
  await clickAction('Excluir');
  await expect.poll(async () => (await getPaintState(frame)).paintCount).toBe(2);
  await page.reload();
  await expect.poll(async () => page.frameLocator('iframe').locator('canvas').count()).toBeGreaterThan(0);
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await expect.poll(async () => (await getPaintState(restored)).paintCount).toBe(2);
  await page.goto('/settings');
  await confirmAdult(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar cópia dos dados' }).click();
  const filename = await (await download).path();
  expect(filename).toBeTruthy();
  const backup = JSON.parse(await readFile(filename!, 'utf8'));
  const drawings = backup.gameState.filter(
    (row: { key: string }) => row.key.startsWith('paint:') && row.key !== 'paint:index',
  );
  expect(drawings).toHaveLength(2);
});

test('restaura desenho legado e mantém acesso após primeiro salvamento', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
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
      tx.objectStore('gameState').put({
        id: `${profile.id}:aprincar.paint-free:paint:last`,
        profileId: profile.id,
        extensionId: 'aprincar.paint-free',
        key: 'paint:last',
        value: {
          strokes: [
            [
              { x: 0.2, y: 0.3 },
              { x: 0.7, y: 0.3 },
            ],
          ],
        },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  });
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  await expect.poll(async () => (await getPaintState(frame)).paintStrokeCount).toBe(1);
  const state = await getPaintState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getPaintState(frame)).paintSaved).toBe(true);
  await page.reload();
  await expect.poll(async () => page.frameLocator('iframe').locator('canvas').count()).toBeGreaterThan(0);
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await restored.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.inputReady === true);
  await expect.poll(async () => (await getPaintState(restored)).paintStrokeCount).toBe(1);
});

test('desenho vazio pode ser guardado sem criar evidência de exploração', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const state = await getPaintState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getPaintState(frame)).paintSaved).toBe(true);
  expect((await getPaintState(frame)).lastResult).toBe('saved');
  const events = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<any[]>((resolve, reject) => {
      const request = db.transaction('evidence').objectStore('evidence').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
  expect(events.filter((event) => event.gameId === 'aprincar.paint-free')).toHaveLength(0);
});

test('retoma exclusão interrompida antes de apresentar a galeria', async ({ page }) => {
  await completeOnboarding(page, 'Lia');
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
      for (const [key, value] of [
        ['paint:index', { version: 1, ids: ['removed', 'retained'], pendingDelete: 'removed' }],
        [
          'paint:removed',
          {
            strokes: [
              [
                { x: 0.2, y: 0.3 },
                { x: 0.7, y: 0.3 },
              ],
            ],
          },
        ],
        [
          'paint:retained',
          {
            strokes: [
              [
                { x: 0.3, y: 0.4 },
                { x: 0.8, y: 0.4 },
              ],
            ],
          },
        ],
      ] as const) {
        tx.objectStore('gameState').put({
          id: `${profile.id}:aprincar.paint-free:${key}`,
          profileId: profile.id,
          extensionId: 'aprincar.paint-free',
          key,
          value,
          updatedAt: new Date().toISOString(),
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  });
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  expect((await getPaintState(frame)).paintCount).toBe(1);
  const keys = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<string[]>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result.map((row: any) => row.key));
      request.onerror = () => reject(request.error);
    });
  });
  expect(keys).not.toContain('paint:removed');
  expect(keys).toContain('paint:retained');
});

test('iniciar outro desenho confirma descarte e preserva o salvo anterior', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const action = async (name: string) => {
    const find = async () => (await getPaintState(frame)).targets.find((target) => target.value === name);
    // The gallery lists its controls only after the saved drawings load.
    await expect.poll(async () => Boolean(await find())).toBe(true);
    await clickCanvasTarget(page, frame, (await find())!);
  };
  const draw = async (y: number) => {
    const current = await getPaintState(frame);
    await drawCanvasStrokeInTarget(
      page,
      frame,
      current.targets.find((target) => target.value === 'paint-zone')!,
      [
        { x: 0.2, y },
        { x: 0.7, y },
      ],
    );
  };
  await draw(0.2);
  await action('Guardar desenho');
  await expect.poll(async () => (await getPaintState(frame)).paintSaved).toBe(true);
  await draw(0.4);
  await action('Novo');
  expect((await getPaintState(frame)).paintStrokeCount).toBe(2);
  await expect(frame.getByRole('status')).toContainText('Novo novamente para descartar.');
  await action('Novo');
  expect((await getPaintState(frame)).paintStrokeCount).toBe(0);
  await action('Galeria');
  await action('Anterior');
  await expect.poll(async () => (await getPaintState(frame)).paintStrokeCount).toBe(1);
});
