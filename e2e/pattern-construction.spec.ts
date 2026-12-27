import { expect, test, type Frame, type Page } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });

async function begin(frame: Frame) {
  await waitForGameInput(frame);
  const start = frame.getByRole('button', { name: 'Criar meu padrão' });
  await expect(start).toBeVisible();
  await start.click();
  await expect(frame.getByRole('group', { name: 'Peças para criar o padrão' })).toBeVisible();
  await waitForGameInput(frame);
}

async function checkLayout(frame: Frame) {
  const layout = await frame.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('.pattern-maker')!;
    const prompt = document.querySelector<HTMLElement>('.aprincar-game-prompt')!;
    const bounds = panel.getBoundingClientRect();
    const elements = [...panel.querySelectorAll<HTMLElement>('button,[data-pattern-slot]')];
    const clipped = elements.filter((el) => {
      const b = el.getBoundingClientRect();
      return (
        b.x < bounds.left - 1 ||
        b.y < bounds.top - 1 ||
        b.right > bounds.right + 1 ||
        b.bottom > bounds.bottom + 1 ||
        (el.tagName === 'BUTTON' && (b.width < 44 || b.height < 44))
      );
    });
    return {
      clipped: clipped.map((el) => el.getAttribute('aria-label') || el.textContent),
      width: panel.scrollWidth - panel.clientWidth,
      height: panel.scrollHeight - panel.clientHeight,
      prompt: prompt ? prompt.scrollHeight - prompt.clientHeight : 0,
    };
  });
  expect(layout).toEqual({ clipped: [], width: 0, height: 0, prompt: 0 });
}

async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = <T>(store: string) =>
      new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    try {
      const evidence = await read<{
        skillId: string;
        result: string;
        attempts: number;
        independent: boolean;
        assistance: string;
        metadata: Record<string, unknown>;
      }>('evidence');
      const rewards = await read('rewards');
      return { evidence, rewards: rewards.length };
    } finally {
      db.close();
    }
  });
}

async function play(frame: Frame, sequence: number[], keyboard = false) {
  const buttons = frame.getByRole('group', { name: 'Peças para criar o padrão' }).getByRole('button');
  for (const i of sequence) {
    const button = buttons.nth(i);
    if (keyboard) await button.press('Space');
    else {
      const bounds = (await button.boundingBox())!;
      await frame.page().touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    }
  }
}

test('a self-chosen AB and ABC each yield one construction event, distinct from filling a gap', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await begin(frame);
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await expect(check).toBeDisabled();
  await expect(frame.locator('[data-pattern-slot]')).toHaveCount(6);
  await play(frame, [3, 1, 3, 1, 3], true);
  await expect(check).toBeDisabled();
  expect(await records(page)).toEqual({ evidence: [], rewards: 0 });
  await play(frame, [1], true);
  await expect(check).toBeEnabled();
  await expect(frame.getByRole('status')).toHaveText('Que grupo se repete?');
  await check.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  const first = await records(page);
  expect(first.rewards).toBe(1);
  expect(first.evidence).toHaveLength(1);
  expect(first.evidence[0]).toMatchObject({
    skillId: 'logic.patterns.ab',
    result: 'success',
    attempts: 1,
    independent: true,
    assistance: 'none',
    metadata: {
      assessment: 'pattern-construction',
      interaction: 'keyboard',
      patternLength: 2,
      retry: false,
      scaffold: false,
    },
  });
  for (const level of [2, 3, 4]) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.challenge.options).toHaveLength(3);
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!,
    );
    if (level === 3) await frame.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  await begin(frame);
  await expect(frame.locator('[data-pattern-slot]')).toHaveCount(9);
  await play(frame, [2, 0, 3, 2]);
  const partial = await getGameState(frame);
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 844, height: 390 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () => (await getGameState(frame)).viewport?.portrait)
      .toBe(size.height >= size.width);
    expect((await getGameState(frame)).challenge).toEqual(partial.challenge);
    await expect(check).toBeDisabled();
    await checkLayout(frame);
    await page.screenshot({ path: test.info().outputPath('abc-' + size.width + '.png'), scale: 'css' });
  }
  await play(frame, [0, 3, 2, 0, 3]);
  await check.tap();
  await expect.poll(async () => (await getGameState(frame)).level).toBe(6);
  const result = await records(page);
  expect(result.rewards).toBe(5);
  expect(result.evidence).toHaveLength(5);
  expect(result.evidence.filter((row) => row.metadata.assessment === 'pattern-gap')).toHaveLength(3);
  const construction = result.evidence.filter((row) => row.metadata.assessment === 'pattern-construction');
  expect(construction).toHaveLength(2);
  expect(construction.find((row) => row.skillId === 'logic.patterns.abc')).toMatchObject({
    result: 'success',
    independent: true,
    metadata: { patternLength: 3, interaction: 'tap' },
  });
  for (const row of construction) {
    expect(row.metadata).not.toHaveProperty('selected');
    expect(row.metadata).not.toHaveProperty('target');
    expect(row.metadata).not.toHaveProperty('sequence');
  }

  // Repeating ABA exactly still does not make a unit of three distinct pieces.
  await begin(frame);
  await play(frame, [0, 1, 0, 0, 1, 0, 0, 1, 0]);
  await check.tap();
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(1);
  await waitForGameInput(frame);
  expect((await getGameState(frame)).level).toBe(6);
  const repeated = await records(page);
  expect(repeated.rewards).toBe(5);
  expect(repeated.evidence).toHaveLength(6);
  expect(repeated.evidence.filter((row) => row.result === 'failure')).toEqual([
    expect.objectContaining({
      skillId: 'logic.patterns.abc',
      metadata: expect.objectContaining({ assessment: 'pattern-construction', patternLength: 3 }),
    }),
  ]);
});

test('editing a motif is free, a retry and actual assistance remain distinct across rotation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  const original = await getGameState(frame);
  await page.screenshot({ path: test.info().outputPath('gap-toggle.png'), scale: 'css' });
  await begin(frame);
  const back = frame.getByRole('button', { name: 'Completar lacuna' });
  const undo = frame.getByRole('button', { name: 'Desfazer' });
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await page.screenshot({ path: test.info().outputPath('ab-empty.png'), scale: 'css' });
  await back.press('Enter');
  await waitForGameInput(frame);
  expect((await getGameState(frame)).challenge).toEqual(original.challenge);
  await begin(frame);
  await play(frame, [0, 0], true);
  await expect(back).toBeHidden();
  await undo.press('Enter');
  expect(await records(page)).toEqual({ evidence: [], rewards: 0 });
  await play(frame, [0, 0, 0, 0, 0], true);
  await check.press('Space');
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(1);
  await waitForGameInput(frame);
  await expect(check).toBeDisabled();
  await expect(frame.locator('[data-cue]')).toHaveCount(0);
  await expect(undo).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('ab-wrong.png'), scale: 'css' });
  for (let i = 0; i < 5; i++) await undo.press('Space');
  await play(frame, [1, 0, 1, 0, 2], true);
  await check.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(2);
  await waitForGameInput(frame);
  const hinted = await getGameState(frame);
  // A retry without a visible hint is sent as none, then normalized to
  // guided by the host since it is no longer independent.
  expect(hinted).toMatchObject({ assistance: 'none', independent: false });
  await expect(frame.locator('[data-cue]')).toHaveCount(2);
  await expect(frame.getByRole('status')).toContainText('Compare');
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () => (await getGameState(frame)).viewport?.portrait)
      .toBe(size.height >= size.width);
    expect((await getGameState(frame)).challenge).toEqual(hinted.challenge);
    expect((await getGameState(frame)).attempts).toBe(2);
    await expect(frame.locator('[data-cue]')).toHaveCount(2);
    await expect(undo).toBeFocused();
    await checkLayout(frame);
    await page.screenshot({ path: test.info().outputPath('ab-hint-' + size.width + '.png'), scale: 'css' });
  }
  await undo.press('Space');
  await play(frame, [1], true);
  await check.press('Space');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  const result = await records(page);
  expect(result.rewards).toBe(1);
  expect(result.evidence).toHaveLength(3);
  const rows = result.evidence.sort((a, b) => a.attempts - b.attempts);
  expect(
    rows.map((r) => [
      r.result,
      r.attempts,
      r.independent,
      r.assistance,
      r.metadata.retry,
      r.metadata.visualCueShown,
      r.metadata.scaffold,
    ]),
  ).toEqual([
    ['failure', 1, true, 'none', false, false, false],
    ['failure', 2, false, 'guided', true, false, false],
    ['success', 3, false, 'hint', true, true, true],
  ]);
  expect(
    rows.every((r) => r.metadata.assessment === 'pattern-construction' && r.skillId === 'logic.patterns.ab'),
  ).toBe(true);
});

test('construction keeps its pending lock through rotation and confirms a complete pattern only once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    const parent = window as unknown as { releasePattern?: () => void };
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const response = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (response?.type === 'host.response' && response.ok && response.payload?.accepted === true) {
        parent.releasePattern ??= () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await begin(frame);
  await play(frame, [1, 2, 1, 2, 1, 2]);
  const check = frame.getByRole('button', { name: 'Conferir' });
  const staged = await getGameState(frame);
  await check.tap();
  await page.waitForFunction(() =>
    Boolean((window as unknown as { releasePattern?: () => void }).releasePattern),
  );
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await expect(check).toBeDisabled();
  await expect(frame.getByRole('button', { name: 'Desfazer' })).toBeDisabled();
  await check.dispatchEvent('click');
  await expect(frame.getByRole('status')).toContainText('Guardando');
  expect((await getGameState(frame)).challenge).toEqual(staged.challenge);
  expect(await getGameState(frame)).toMatchObject({ level: 1, inputReady: false, evidenceStatus: 'pending' });
  const pending = await records(page);
  expect(pending.evidence).toHaveLength(1);
  expect(pending.rewards).toBe(0);
  await page.evaluate(() => (window as unknown as { releasePattern: () => void }).releasePattern());
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(await records(page)).toEqual({ ...pending, rewards: 1 });
});

test('standalone instructions and controls fit compact portrait and landscape', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/extensions/pattern-play/game.html');
  await page.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.inputReady);
  const frame = page.mainFrame();
  await begin(frame);
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(size.width);
    await checkLayout(frame);
    await page.screenshot({
      path: test.info().outputPath('standalone-' + size.width + '.png'),
      scale: 'css',
    });
  }
});
