import { expect, test, type Frame, type Page } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

async function loseContext(frame: Frame) {
  const extensionAvailable = await frame.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#three-canvas')!;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    (window as any).__contextLossTest = ext;
    ext.loseContext();
    return true;
  });
  expect(extensionAvailable).toBe(true);
  await expect(frame.getByRole('alert')).toContainText('Imagem indisponível');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(false);
}

test('context loss pauses choices until WebGL restores', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const before = await getGameState(frame);
  await loseContext(frame);
  for (const size of [
    { width: 320, height: 720 },
    { width: 844, height: 390 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.screenshot({ path: test.info().outputPath(`context-loss-${size.width}.png`) });
  }
  await expect(frame.getByRole('group', { name: 'Formas para escolher' })).toHaveAttribute('inert', '');
  await frame.getByRole('button', { name: 'Forma 1', includeHidden: true }).dispatchEvent('click');
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.evaluate(() => (window as any).__contextLossTest.restoreContext());
  await expect(frame.getByRole('alert')).toHaveCount(0);
  await waitForGameInput(frame);
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#three-canvas')!;
    const target = window.__APRINCAR_GAME_STATE__!.targets[0]!;
    const rect = canvas.getBoundingClientRect();
    const options = {
      bubbles: true,
      pointerId: 1,
      clientX: rect.left + target.x!,
      clientY: rect.top + target.y!,
    };
    canvas.dispatchEvent(new PointerEvent('pointercancel', options));
    canvas.dispatchEvent(new PointerEvent('pointerup', options));
  });
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.getByRole('button', { name: 'Forma 1' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(before.attempts! + 1);
});

async function counts(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = (store: string) =>
      new Promise<number>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    try {
      const [evidence, rewards, sessions] = await Promise.all(['evidence', 'rewards', 'sessions'].map(count));
      return { evidence, rewards, sessions };
    } finally {
      db.close();
    }
  });
}

test('switching to 2D preserves the rotated challenge, hint and attempts across a late WebGL recovery', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const wrong = initial.targets.find((t) => t.value !== initial.challenge.answer)!;
  for (let i = 1; i <= 2; i++) {
    await clickCanvasTarget(page, frame, wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(i);
    await waitForGameInput(frame);
  }
  await expect(frame.getByRole('status')).toContainText('Dica');
  const focus = frame.getByRole('button', { name: 'Forma 2' });
  await focus.press('ArrowLeft');
  const before = await getGameState(frame);
  const inactive = await counts(page);
  expect(inactive).toMatchObject({ evidence: 2, rewards: 0 });
  await page.screenshot({ path: test.info().outputPath('before-loss.png') });
  await loseContext(frame);
  const activate = frame.getByRole('button', { name: 'Explorar em 2D' });
  await expect(activate).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForGameInput(frame);
  await expect(focus).toBeFocused();
  await expect(frame.getByRole('status')).toContainText('Dica');
  await frame.evaluate(() => (window as any).__contextLossTest.restoreContext());
  await expect
    .poll(async () =>
      frame
        .locator('#three-canvas')
        .evaluate((canvas: HTMLCanvasElement) => Boolean(canvas.getContext('2d'))),
    )
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath('after-loss.png') });
  expect(await getGameState(frame)).toMatchObject({
    challenge: before.challenge,
    level: before.level,
    targets: before.targets,
    attempts: 2,
    inputReady: true,
  });
  expect(await counts(page)).toEqual(inactive);
  await clickCanvasTarget(
    page,
    frame,
    initial.targets.find((t) => t.value === initial.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(await counts(page)).toEqual({ ...inactive, evidence: 3, rewards: 1 });
});

test('switching to 2D cannot confirm or resubmit a pending answer', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const m = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (m?.type === 'host.response' && m.ok && m.payload?.accepted === true) {
        (window as any).__releaseAnswer ??= () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const before = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    before.targets.find((t) => t.value === before.challenge.answer)!,
  );
  await page.waitForFunction(() => !!(window as any).__releaseAnswer);
  const pending = await counts(page);
  expect(pending).toMatchObject({ evidence: 1, rewards: 0 });
  await loseContext(frame);
  await frame.getByRole('button', { name: 'Explorar em 2D' }).click();
  await expect(frame.getByRole('status')).toContainText('Guardando');
  await frame.getByRole('button', { name: 'Forma 1' }).dispatchEvent('click');
  expect(await getGameState(frame)).toMatchObject({
    level: 1,
    attempts: 1,
    inputReady: false,
    evidenceStatus: 'pending',
  });
  expect(await counts(page)).toEqual(pending);
  await page.evaluate(() => (window as any).__releaseAnswer());
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(await counts(page)).toEqual({ ...pending, rewards: 1 });
});
