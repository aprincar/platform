import { expect, test, type Frame, type Page } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
  clickCanvasTarget,
  dragCanvasTarget,
} from './helpers';

async function resize(page: Page, frame: Frame, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(height >= width);
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const bounds = await frame.evaluate(() => ({
    footer: document.querySelector('.aprincar-game-feedback-area')!.getBoundingClientRect().top,
    canvas: document.querySelector('canvas')!.getBoundingClientRect().top,
    scale:
      document.querySelector('canvas')!.getBoundingClientRect().height /
      window.__APRINCAR_GAME_STATE__!.viewport!.height,
  }));
  for (const target of state.targets.filter((t) => t.kind === 'choice' || t.kind === 'drop-zone')) {
    expect(target.x! - target.w! / 2).toBeGreaterThanOrEqual(0);
    expect(target.x! + target.w! / 2).toBeLessThanOrEqual(state.viewport!.width + 1);
    expect(bounds.canvas + (target.y! + target.h! / 2) * bounds.scale).toBeLessThanOrEqual(bounds.footer + 1);
  }
  return state;
}

test('rotating the train preserves the challenge, attempts, hint and evidence', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  for (let level = 1; level <= 9; level++) {
    await waitForGameInput(frame);
    const start = await getGameState(frame);
    expect(start.level).toBe(level);
    let s = start;
    if (level === 1 || level === 5 || level === 9) {
      const wrong = () => s.targets.find((t) => t.kind === 'choice' && t.value !== s.challenge.answer)!;
      await clickCanvasTarget(page, frame, wrong());
      await expect.poll(async () => (await getGameState(frame)).attempts).toBe(1);
      await waitForGameInput(frame);
      s = await resize(page, frame, 844, 390);
      expect(s.challenge).toEqual(start.challenge);
      expect(s.level).toBe(level);
      expect(s.attempts).toBe(1);
      await expect(frame.locator('[data-pattern-unit]')).toHaveCount(0);
      await expect(frame.locator('.aprincar-game-feedback')).toContainText('Olhe o começo');
      await clickCanvasTarget(page, frame, wrong());
      await expect.poll(async () => (await getGameState(frame)).attempts).toBe(2);
      await waitForGameInput(frame);
      s = await resize(page, frame, 320, 568);
      expect(s.challenge).toEqual(start.challenge);
      expect(s.level).toBe(level);
      expect(s.attempts).toBe(2);
      const count = Math.ceil(
        (s.challenge.sequence as string[]).length / (s.challenge.motif as string[]).length,
      );
      await expect(frame.locator('[data-pattern-unit]')).toHaveCount(count);
      await expect(frame.locator('.aprincar-game-feedback')).toContainText('Veja o grupo');
      s = await resize(page, frame, 844, 390);
      expect(s.challenge).toEqual(start.challenge);
      expect(s.attempts).toBe(2);
      await expect(frame.locator('[data-pattern-unit]')).toHaveCount(count);
      await page.screenshot({ path: test.info().outputPath('rotation-' + level + '.png'), scale: 'css' });
    }
    const correct = s.targets.find((t) => t.kind === 'choice' && t.value === s.challenge.answer)!;
    if (level === 5)
      await dragCanvasTarget(
        page,
        frame,
        correct,
        s.targets.find((t) => t.kind === 'drop-zone')!,
      );
    else await clickCanvasTarget(page, frame, correct);
    if (level % 3 === 0) {
      const pause = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(pause).toBeVisible();
      await pause.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
    if (level === 1 || level === 5 || level === 9) await resize(page, frame, 320, 568);
  }
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    try {
      return await new Promise<
        Array<{
          result: string;
          assistance: string;
          independent: boolean;
          attempts: number;
          metadata?: { scaffold?: boolean; retry?: boolean; visualCueShown?: boolean };
        }>
      >((res, rej) => {
        const r = db.transaction('evidence').objectStore('evidence').getAll();
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    } finally {
      db.close();
    }
  });
  expect(rows.filter((r) => r.result === 'failure')).toHaveLength(6);
  expect(rows.every((r) => r.metadata?.retry === r.attempts > 1)).toBe(true);
  expect(rows.every((r) => r.metadata?.visualCueShown === (r.assistance === 'hint'))).toBe(true);
  expect(
    rows.filter(
      (r) =>
        r.result === 'success' &&
        r.assistance === 'hint' &&
        !r.independent &&
        r.attempts === 3 &&
        r.metadata?.scaffold,
    ),
  ).toHaveLength(3);
  expect(rows.filter((r) => r.result === 'success' && r.independent && r.attempts === 1)).toHaveLength(6);
});

test('rotation cancels an unfinished drag and keeps the pending evidence lock', async ({ page }) => {
  test.setTimeout(60000);
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let held = false;
    const w = window as unknown as { releasePatternEvidence?: () => void };
    MessagePort.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      const m = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (!held && m?.type === 'host.response' && m.ok && m.payload?.accepted === true) {
        held = true;
        w.releasePatternEvidence = () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const option = initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer)!;
  const box = (await frame.locator('canvas').boundingBox())!;
  const x = box.x + (option.x! * box.width) / initial.viewport!.width;
  const y = box.y + (option.y! * box.height) / initial.viewport!.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 25, { steps: 5 });
  let s = await resize(page, frame, 844, 390);
  await page.mouse.up();
  expect(s.challenge).toEqual(initial.challenge);
  expect((await getGameState(frame)).attempts).toBe(0);
  await clickCanvasTarget(
    page,
    frame,
    s.targets.find((t) => t.kind === 'choice' && t.value === s.challenge.answer)!,
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as { releasePatternEvidence?: () => void }).releasePatternEvidence),
      ),
    )
    .toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(true);
  s = await getGameState(frame);
  expect(s.challenge).toEqual(initial.challenge);
  expect(s.inputReady).toBe(false);
  await clickCanvasTarget(
    page,
    frame,
    s.targets.find((t) => t.kind === 'choice' && t.value === s.challenge.answer)!,
  );
  expect((await getGameState(frame)).inputReady).toBe(false);
  await page.evaluate(() =>
    (window as unknown as { releasePatternEvidence: () => void }).releasePatternEvidence(),
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await waitForGameInput(frame);
  const counts = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('aprincar');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      try {
        const result: Record<string, number> = {};
        for (const name of ['evidence', 'rewards']) {
          result[name] = await new Promise<number>((res, rej) => {
            const r = db.transaction(name).objectStore(name).count();
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          });
        }
        return result;
      } finally {
        db.close();
      }
    });
  await expect.poll(counts).toEqual({ evidence: 1, rewards: 1 });
  expect(errors).toEqual([]);
});
