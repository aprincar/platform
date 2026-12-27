import { expect, test, type Frame, type Page } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

async function storedProgress(page: Page, game: string) {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const read = (name: string) =>
      new Promise<any[]>((resolve, reject) => {
        const r = db.transaction(name).objectStore(name).getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const [evidence, rewards, rows] = await Promise.all(['evidence', 'rewards', 'gameState'].map(read));
    db.close();
    return {
      evidence: evidence.length,
      rewards: rewards.length,
      levels: rows
        .filter((row) => row.extensionId === id && row.key === 'round-progress:v1')
        .map((row) => row.value.nextLevel),
    };
  }, game);
}
async function completeThree(page: Page, frame: Frame, browserName: string) {
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  for (let level = 1; level <= 3; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.level).toBe(level);
    const guide = await frame.evaluate(
      () => (window as any).__APRINCAR_GAME_STATE__.guidePoints as { x: number; y: number }[][],
    );
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const toPage = (point: { x: number; y: number }) => ({
      x: canvas.x + (point.x * canvas.width) / state.viewport!.width,
      y: canvas.y + (point.y * canvas.height) / state.viewport!.height,
    });
    for (const path of guide) {
      const first = toPage(path[0]!);
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
      else {
        await page.mouse.move(first.x, first.y);
        await page.mouse.down();
      }
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!,
          b = path[i]!;
        for (let step = 1; step <= 4; step++) {
          const point = toPage({ x: a.x + ((b.x - a.x) * step) / 4, y: a.y + ((b.y - a.y) * step) / 4 });
          if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
          else await page.mouse.move(point.x, point.y);
        }
      }
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.mouse.up();
    }
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(guide.length);
    const action = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
    const x = canvas.x + (action.x! * canvas.width) / state.viewport!.width;
    const y = canvas.y + (action.y! * canvas.height) / state.viewport!.height;
    if (cdp) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
    if (level < 3) await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  await cdp?.detach();
}
for (const [id, title, kind] of [
  ['aprincar.print-letters', 'Letras de Forma', 'print'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva', 'cursive'],
] as const)
  for (const action of ['continuar', 'sair'] as const) {
    test(`rotation during ${kind} letter pause preserves ink and progress after ${action}`, async ({
      page,
      browserName,
    }, info) => {
      test.setTimeout(180000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await completeOnboarding(page, 'Teste', kind === 'cursive' ? 6 : undefined);
      if (kind === 'cursive') await allowCursivePractice(page);
      const { frame, iframe } = await openGame(page, id, title);
      await completeThree(page, frame, browserName);
      const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(dialog).toBeVisible();
      const continueButton = dialog.getByRole('button', { name: 'Continuar', exact: true });
      await expect(continueButton).toBeFocused();
      const before = await getGameState(frame);
      expect(before.roundPause).toBe(true);
      expect(before.strokeCount).toBeGreaterThan(0);
      const counts = await storedProgress(page, id);
      expect(counts).toEqual({ evidence: 3, rewards: 3, levels: [4] });
      const sizes =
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
      for (const size of sizes) {
        await page.setViewportSize(size);
        await expect(dialog).toBeVisible();
        await expect
          .poll(async () =>
            Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
          )
          .toBeLessThan(2);
        const current = await getGameState(frame);
        expect(current.level).toBe(before.level);
        expect(current.strokeCount).toBe(before.strokeCount);
        expect(current.roundPause).toBe(true);
        expect(current.inputReady).toBe(false);
        expect(current.challenge).toEqual(before.challenge);
        await expect(continueButton).toBeFocused();
        expect(await storedProgress(page, id)).toEqual(counts);
        for (const name of ['Continuar', 'Sair da brincadeira']) {
          const button = dialog.getByRole('button', { name, exact: true });
          await button.scrollIntoViewIfNeeded();
          const b = (await button.boundingBox())!,
            f = (await iframe.boundingBox())!;
          expect(b.width).toBeGreaterThanOrEqual(48);
          expect(b.height).toBeGreaterThanOrEqual(48);
          expect(b.x).toBeGreaterThanOrEqual(f.x - 1);
          expect(b.y).toBeGreaterThanOrEqual(f.y - 1);
          expect(b.x + b.width).toBeLessThanOrEqual(f.x + f.width + 1);
          expect(b.y + b.height).toBeLessThanOrEqual(f.y + f.height + 1);
        }
        await page.screenshot({ path: info.outputPath(`pause-${size.width}.png`) });
      }
      if (action === 'continuar') {
        await continueButton.click();
        await waitForGameInput(frame);
        const next = await getGameState(frame);
        expect(next.level).toBe(4);
        expect(next.strokeCount).toBe(0);
        expect(next.viewport?.width).toBeCloseTo((await iframe.boundingBox())!.width, 0);
        expect(await storedProgress(page, id)).toEqual(counts);
        await page.screenshot({ path: info.outputPath('continue-568.png') });
      } else {
        await dialog.getByRole('button', { name: 'Sair da brincadeira', exact: true }).click();
        const confirm = page.getByRole('button', { name: 'Sair e voltar' });
        await expect(confirm).toBeVisible();
        await confirm.click();
        expect(await storedProgress(page, id)).toEqual(counts);
        const reopened = await openGame(page, id, title);
        await waitForGameInput(reopened.frame);
        expect((await getGameState(reopened.frame)).level).toBe(4);
        expect(await storedProgress(page, id)).toEqual(counts);
        await page.screenshot({ path: info.outputPath('reopen-568.png') });
      }
      expect(errors).toEqual([]);
    });
  }
