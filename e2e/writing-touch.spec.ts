import { expect, test, type Page, type Frame } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
  clickCanvasTarget,
  strokeSteps,
} from './helpers';
type Point = { x: number; y: number };
test.use({ hasTouch: true });
async function draw(page: Page, frame: Frame, points: Point[], touch: boolean) {
  const state = await getGameState(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  const x = (p: Point) => box.x + (p.x * box.width) / state.viewport!.width;
  const y = (p: Point) => box.y + (p.y * box.height) / state.viewport!.height;
  if (!touch) {
    await page.mouse.move(x(points[0]!), y(points[0]!));
    await page.mouse.down();
    for (let i = 1; i < points.length; i++)
      await page.mouse.move(x(points[i]!), y(points[i]!), { steps: strokeSteps(points[i - 1]!, points[i]!) });
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: x(points[0]!), y: y(points[0]!) }],
    });
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!;
      const steps = strokeSteps(a, b);
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: x({ x: a.x + (b.x - a.x) * t, y: 0 }), y: y({ x: 0, y: a.y + (b.y - a.y) * t }) },
          ],
        });
      }
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}
async function tap(page: Page, frame: Frame, value: string, touch: boolean) {
  const s = await getGameState(frame);
  const a = s.targets.find((t) => t.kind === 'action' && t.value === value)!;
  expect(a).toBeTruthy();
  if (!touch) return clickCanvasTarget(page, frame, a);
  const box = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    box.x + (a.x! * box.width) / s.viewport!.width,
    box.y + (a.y! * box.height) / s.viewport!.height,
  );
}

async function continueAfterNaturalPause(frame: Frame, phase: number) {
  if (phase % 3 !== 0) return;
  const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Sair da brincadeira' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
}

test('a child can write A in three separate strokes and retry without carrying old ink', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120000);
  const touch = browserName === 'chromium';
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const s = await getGameState(frame),
    z = s.targets.find((t) => t.kind === 'draw-zone')!;
  const pts = (arr: number[][]) =>
    arr.map(([x, y]) => ({ x: z.x! - z.w! / 2 + x! * z.w!, y: z.y! - z.h! / 2 + y! * z.h! }));
  await draw(
    page,
    frame,
    pts([
      [0.15, 0.2],
      [0.8, 0.8],
    ]),
    touch,
  );
  await tap(page, frame, 'Conferir', touch);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  await waitForGameInput(frame);
  await tap(page, frame, 'Limpar', touch);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
  // A common natural construction: left leg, right leg, crossbar.
  for (const line of [
    [
      [0.25, 0.78],
      [0.5, 0.22],
    ],
    [
      [0.5, 0.22],
      [0.75, 0.78],
    ],
    [
      [0.36, 0.56],
      [0.64, 0.56],
    ],
  ])
    await draw(page, frame, pts(line), touch);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Traço registrado');
  await tap(page, frame, 'Conferir', touch);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  const remaining: Record<string, number[][][]> = {
    B: [
      [
        [0.3, 0.78],
        [0.3, 0.22],
      ],
      [
        [0.3, 0.22],
        [0.57, 0.22],
        [0.71, 0.33],
        [0.57, 0.48],
        [0.3, 0.5],
      ],
      [
        [0.3, 0.5],
        [0.58, 0.5],
        [0.74, 0.63],
        [0.6, 0.78],
        [0.3, 0.78],
      ],
    ],
    V: [
      [
        [0.74, 0.25],
        [0.5, 0.75],
        [0.26, 0.25],
      ],
    ],
    R: [
      [
        [0.3, 0.22],
        [0.3, 0.78],
      ],
      [
        [0.3, 0.22],
        [0.57, 0.22],
        [0.71, 0.35],
        [0.56, 0.5],
        [0.3, 0.5],
      ],
      [
        [0.48, 0.5],
        [0.74, 0.78],
      ],
    ],
    T: [
      [
        [0.26, 0.28],
        [0.74, 0.28],
      ],
      [
        [0.5, 0.28],
        [0.5, 0.73],
      ],
    ],
  };
  for (let phase = 2; phase <= 5; phase++) {
    await waitForGameInput(frame);
    const next = await getGameState(frame),
      zone = next.targets.find((t) => t.kind === 'draw-zone')!;
    expect(next.level).toBe(phase);
    for (const line of remaining[String(next.challenge.answer)]!)
      await draw(
        page,
        frame,
        line.map(([x, y]) => ({
          x: zone.x! - zone.w! / 2 + x! * zone.w!,
          y: zone.y! - zone.h! / 2 + y! * zone.h!,
        })),
        touch,
      );
    await tap(page, frame, 'Conferir', touch);
    await continueAfterNaturalPause(frame, phase);
    await expect.poll(async () => (await getGameState(frame)).level).toBe(phase + 1);
  }
});

for (const game of [
  ['aprincar.prewriting-trails', 'Caminhos da Escrita', 6],
  ['aprincar.print-letters', 'Letras de Forma', 6],
  ['aprincar.cursive-letters', 'Oficina de Cursiva', 8],
] as const) {
  test(
    game[1] + ' follows the visible guide on the small and horizontal screen',
    async ({ page, browserName }) => {
      const touch = browserName === 'chromium';
      await completeOnboarding(page, 'Teste', game[0] === 'aprincar.cursive-letters' ? 6 : 5);
      if (game[0] === 'aprincar.cursive-letters') await allowCursivePractice(page);
      const { frame } = await openGame(page, game[0]!, game[1]!);
      test.setTimeout(300_000);
      for (let phase = 1; phase <= Number(game[2]); phase++) {
        await waitForGameInput(frame);
        const s = await getGameState(frame);
        expect(s.level).toBe(phase);
        const zone = s.targets.find((t) => t.kind === 'draw-zone')!,
          check = s.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
        expect(
          Math.abs(zone.y! - check.y!) >= (zone.h! + check.h!) / 2 ||
            Math.abs(zone.x! - check.x!) >= (zone.w! + check.w!) / 2,
        ).toBe(true);
        const footer = await frame.locator('.aprincar-game-feedback-area').boundingBox();
        const canvas = (await frame.locator('canvas').boundingBox())!;
        expect(canvas.y + ((zone.y! + zone.h! / 2) * canvas.height) / s.viewport!.height).toBeLessThanOrEqual(
          footer!.y + 1,
        );
        const guide = await frame.evaluate(
          () => (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: Point[][] }).guidePoints,
        );
        for (const path of guide) await draw(page, frame, path, touch);
        await expect.poll(async () => (await getGameState(frame)).strokeCount).toBeGreaterThanOrEqual(1);
        await expect(frame.locator('.aprincar-game-feedback')).toContainText('Traço registrado');
        if (phase === 1) await page.screenshot({ path: test.info().outputPath('trace.png'), scale: 'css' });
        await tap(page, frame, 'Conferir', touch);
        await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
        await continueAfterNaturalPause(frame, phase);
        await expect.poll(async () => (await getGameState(frame)).level).toBe(phase + 1);
      }
    },
  );
}

test('writing keeps the round locked when persisted evidence acknowledgement is lost', async ({
  page,
  browserName,
}) => {
  test.setTimeout(90000);
  // Start in portrait even under the desktop-default CI project.
  // Retain smaller mobile emulations when they are already portrait.
  const initial = page.viewportSize();
  if (!initial || initial.width > initial.height) await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    // Both the first reply and the idempotent replay must be lost.
    let droppedId: string | undefined;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const m = message as {
        type?: string;
        requestId?: string;
        ok?: boolean;
        payload?: { accepted?: boolean };
      };
      if (m?.type === 'host.response' && m.ok && m.payload?.accepted === true && m.requestId) {
        droppedId ??= m.requestId;
        if (m.requestId === droppedId) return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const touch = browserName === 'chromium';
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  const writeA = async (f: Frame) => {
    await waitForGameInput(f);
    const s = await getGameState(f);
    const z = s.targets.find((t) => t.kind === 'draw-zone')!;
    for (const line of [
      [
        [0.25, 0.78],
        [0.5, 0.22],
      ],
      [
        [0.5, 0.22],
        [0.75, 0.78],
      ],
      [
        [0.36, 0.56],
        [0.64, 0.56],
      ],
    ])
      await draw(
        page,
        f,
        line.map(([x, y]) => ({ x: z.x! - z.w! / 2 + x! * z.w!, y: z.y! - z.h! / 2 + y! * z.h! })),
        touch,
      );
    await tap(page, f, 'Conferir', touch);
  };
  await writeA(frame);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Guardando resposta...');
  const pending = await getGameState(frame);
  await expect(frame.locator('.aprincar-writing-mode')).toBeDisabled();
  expect(pending.lastResult).not.toBe('success');
  expect(pending.inputReady).toBe(false);
  const portrait = page.viewportSize()!;
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  const landscape = await getGameState(frame);
  expect(landscape.challenge).toEqual(pending.challenge);
  expect(landscape.inputReady).toBe(false);
  expect(landscape.strokeCount).toBe(3);
  await tap(page, frame, 'Conferir', touch);
  await page.setViewportSize(portrait);
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(true);
  expect((await getGameState(frame)).inputReady).toBe(false);
  expect((await getGameState(frame)).strokeCount).toBe(3);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Registro não confirmado', {
    timeout: 20000,
  });
  expect((await getGameState(frame)).inputReady).toBe(false);
  expect((await getGameState(frame)).level).toBe(1);
  expect((await getGameState(frame)).lastResult).toBe('error');
  await tap(page, frame, 'Conferir', touch);
  const counts = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('aprincar');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        const result: Record<string, number> = {};
        for (const name of ['evidence', 'rewards'])
          result[name] = await new Promise<number>((resolve, reject) => {
            const r = db.transaction(name).objectStore(name).count();
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
          });
        return result;
      } finally {
        db.close();
      }
    });
  await expect.poll(counts).toEqual({ evidence: 1, rewards: 0 });
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar', exact: true }).click();
  const next = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await writeA(next.frame);
  await expect.poll(async () => (await getGameState(next.frame)).level).toBe(2);
  await expect.poll(counts).toEqual({ evidence: 2, rewards: 1 });
  expect(errors).toEqual([]);
});

test('rotation preserves completed ink and cancels the unfinished stroke', async ({ page, browserName }) => {
  test.setTimeout(120000);
  await page.setViewportSize(
    browserName === 'chromium' ? { width: 390, height: 844 } : { width: 320, height: 568 },
  );
  await completeOnboarding(page, 'Rotação');
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const touch = browserName === 'chromium';
  const original = await getGameState(frame);
  expect(original.attempts).toBe(0);
  const evidenceCount = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise<number>((resolve, reject) => {
          const request = db.transaction('evidence').objectStore('evidence').count();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    });
  const initialEvidence = await evidenceCount();
  const points = async (arr: number[][]) => {
    const z = (await getGameState(frame)).targets.find((t) => t.kind === 'draw-zone')!;
    return arr.map(([x, y]) => ({ x: z.x! - z.w! / 2 + x * z.w!, y: z.y! - z.h! / 2 + y * z.h! }));
  };
  await draw(
    page,
    frame,
    await points([
      [0.25, 0.78],
      [0.5, 0.22],
    ]),
    touch,
  );
  const [start, end] = await points([
    [0.5, 0.22],
    [0.62, 0.5],
  ]);
  const box = (await frame.locator('canvas').boundingBox())!;
  const xy = (p: Point) => ({
    x: box.x + (p.x * box.width) / original.viewport!.width,
    y: box.y + (p.y * box.height) / original.viewport!.height,
  });
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [xy(start!)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [xy(end!)] });
  } else {
    await page.mouse.move(xy(start!).x, xy(start!).y);
    await page.mouse.down();
    await page.mouse.move(xy(end!).x, xy(end!).y, { steps: 4 });
  }
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else await page.mouse.up();
  const rotated = await getGameState(frame);
  expect(rotated.challenge).toEqual(original.challenge);
  expect(rotated.strokeCount).toBe(1);
  expect(rotated.level).toBe(original.level);
  expect(rotated.attempts).toBe(original.attempts);
  expect(rotated.inputReady).toBe(true);
  expect(await evidenceCount()).toBe(initialEvidence);
  const portrait = browserName === 'chromium' ? { width: 390, height: 844 } : { width: 320, height: 568 };
  await page.setViewportSize(portrait);
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(true);
  expect((await getGameState(frame)).strokeCount).toBe(1);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  expect((await getGameState(frame)).strokeCount).toBe(1);
  expect(await evidenceCount()).toBe(initialEvidence);
  await draw(
    page,
    frame,
    await points([
      [0.5, 0.22],
      [0.75, 0.78],
    ]),
    touch,
  );
  await draw(
    page,
    frame,
    await points([
      [0.36, 0.56],
      [0.64, 0.56],
    ]),
    touch,
  );
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await tap(page, frame, 'Conferir', touch);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(await evidenceCount()).toBe(initialEvidence + 1);
});

async function observeMouseCancellations(page: Page) {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const send = MessagePort.prototype.postMessage;
    const signals: unknown[] = [];
    Object.defineProperty(window, '__mouseSignals', { value: signals });
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      if ((message as { type?: string })?.type === 'host.mouseCancel') signals.push(message);
      return Reflect.apply(send, this, [message, ...args]);
    } as typeof send;
  });
  return () => page.evaluate(() => (window as unknown as { __mouseSignals: unknown[] }).__mouseSignals);
}

test('outside release or canceled touch abandons only the active stroke', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch cancellation plus real mouse release');
  test.setTimeout(120_000);
  const cancellations = await observeMouseCancellations(page);
  await completeOnboarding(page, 'Cancelamento');
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const s = await getGameState(frame);
  const z = s.targets.find((t) => t.kind === 'draw-zone')!;
  const points = (arr: number[][]) =>
    arr.map(([x, y]) => ({ x: z.x! - z.w! / 2 + x * z.w!, y: z.y! - z.h! / 2 + y * z.h! }));
  await draw(
    page,
    frame,
    points([
      [0.25, 0.78],
      [0.5, 0.22],
    ]),
    true,
  );
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const xy = (p: Point) => ({
    x: canvas.x + (p.x * canvas.width) / s.viewport!.width,
    y: canvas.y + (p.y * canvas.height) / s.viewport!.height,
  });
  const [start, middle] = points([
    [0.5, 0.22],
    [0.58, 0.44],
  ]);
  // Some Chromium builds keep the drag in the game, which then sees the release itself.
  await frame.evaluate(() => {
    window.addEventListener(
      'pointerup',
      (event) => {
        if (event.pointerType === 'mouse') document.documentElement.dataset.mouseReleased = 'true';
      },
      { capture: true, once: true },
    );
  });
  // Release the real mouse outside the game canvas.
  await page.mouse.move(xy(start!).x, xy(start!).y);
  await page.mouse.down();
  await page.mouse.move(xy(middle!).x, xy(middle!).y, { steps: 4 });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  // A window message, even from the page, is not a host-channel notification.
  await page.locator('iframe').evaluate((element: HTMLIFrameElement) => {
    element.contentWindow?.postMessage({ type: 'host.mouseCancel' }, '*');
  });
  await frame.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect((await getGameState(frame)).strokeCount).toBe(2);
  expect(await cancellations()).toEqual([]);
  await page.mouse.move(canvas.x + canvas.width / 2, Math.max(0, canvas.y - 5), { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  // The host must relay the release exactly when the game could not see it.
  const seenByGame = await frame.evaluate(() => document.documentElement.dataset.mouseReleased === 'true');
  const relayed = seenByGame ? [] : [{ type: 'host.mouseCancel' }];
  expect(await cancellations()).toEqual(relayed);
  // A native touchcancel should equally discard the partial gesture.
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [xy(start!)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [xy(middle!)] });
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  } finally {
    await cdp.detach();
  }
  await draw(
    page,
    frame,
    points([
      [0.5, 0.22],
      [0.75, 0.78],
    ]),
    true,
  );
  await draw(
    page,
    frame,
    points([
      [0.36, 0.56],
      [0.64, 0.56],
    ]),
    true,
  );
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await tap(page, frame, 'Conferir', true);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  expect(await cancellations()).toEqual(relayed);
});

test('mouse cancellation stays scoped to Ateliê', async ({ page }) => {
  const cancellations = await observeMouseCancellations(page);
  await completeOnboarding(page, 'Escopo', 6);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const area = state.targets.find((t) => t.kind === 'draw-zone')!;
  const box = (await frame.locator('canvas').boundingBox())!;
  const x = box.x + (area.x! * box.width) / state.viewport!.width;
  await page.mouse.move(x, box.y + (area.y! * box.height) / state.viewport!.height);
  await page.mouse.down();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await page.mouse.move(x, box.y - 5, { steps: 4 });
  await page.mouse.up();
  const clear = state.targets.find((t) => t.kind === 'action' && t.value === 'Limpar')!;
  await clickCanvasTarget(page, frame, clear);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
  expect(await cancellations()).toEqual([]);
});

test('a missed mouse release cannot keep the next writing action locked', async ({ page }) => {
  const cancellations = await observeMouseCancellations(page);
  await completeOnboarding(page, 'Retomar', 6);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const zone = state.targets.find((t) => t.kind === 'draw-zone')!;
  const box = (await frame.locator('canvas').boundingBox())!;
  const x = box.x + (zone.x! * box.width) / state.viewport!.width;
  const y = box.y + (zone.y! * box.height) / state.viewport!.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 4 });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  // Reproduce an iframe losing mouseup when the pointer is released outside.
  await frame.evaluate(() => {
    window.addEventListener('mouseup', (event) => event.stopImmediatePropagation(), {
      capture: true,
      once: true,
    });
  });
  await page.mouse.up();
  await tap(page, frame, 'Limpar', false);
  await expect.poll(async () => (await getGameState(frame)).lastGesture).toBe('clear');
  expect((await getGameState(frame)).strokeCount).toBe(0);
  expect(await cancellations()).toEqual([]);
});

test('a secondary touch cannot add ink or finish the owning gesture', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP multi-touch');
  await completeOnboarding(page, 'Multitoque');
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const s = await getGameState(frame);
  const z = s.targets.find((t) => t.kind === 'draw-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const points = (arr: number[][]) =>
    arr.map(([x, y]) => ({ x: z.x! - z.w! / 2 + x * z.w!, y: z.y! - z.h! / 2 + y * z.h! }));
  const xy = (p: Point, id: number) => ({
    x: canvas.x + (p.x * canvas.width) / s.viewport!.width,
    y: canvas.y + (p.y * canvas.height) / s.viewport!.height,
    id,
  });
  const [start, middle, end, stray, strayEnd] = points([
    [0.25, 0.78],
    [0.35, 0.55],
    [0.5, 0.22],
    [0.83, 0.18],
    [0.12, 0.18],
  ]);
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [xy(start!, 1)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [xy(middle!, 1)] });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [xy(middle!, 1), xy(stray!, 2)],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [xy(middle!, 1), xy(strayEnd!, 2)],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [xy(strayEnd!, 2)] });
    // Releasing finger 2 must not finish finger 1.
    await expect(frame.locator('.aprincar-game-feedback')).not.toContainText('Traço registrado');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [xy(end!, 1)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Traço registrado');
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await draw(
    page,
    frame,
    points([
      [0.5, 0.22],
      [0.75, 0.78],
    ]),
    true,
  );
  await draw(
    page,
    frame,
    points([
      [0.36, 0.56],
      [0.64, 0.56],
    ]),
    true,
  );
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await tap(page, frame, 'Conferir', true);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});

for (const game of [
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
  ['aprincar.print-letters', 'Letras de Forma'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva'],
] as const) {
  test(
    game[1] + ' gives actionable feedback for distinct drawing attempts',
    async ({ page, browserName }) => {
      test.setTimeout(120000);
      const touch = browserName === 'chromium';
      await completeOnboarding(page, 'Traçado', game[0] === 'aprincar.cursive-letters' ? 6 : 5);
      if (game[0] === 'aprincar.cursive-letters') await allowCursivePractice(page);
      const { frame } = await openGame(page, game[0], game[1]);
      await waitForGameInput(frame);
      const status = frame.getByRole('status');
      const initial = await getGameState(frame);
      const zone = initial.targets.find((t) => t.kind === 'draw-zone')!;
      const readCounts = () =>
        page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('aprincar');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          try {
            const count = (name: string) =>
              new Promise<number>((resolve, reject) => {
                const req = db.transaction(name, 'readonly').objectStore(name).count();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
              });
            return { evidence: await count('evidence'), rewards: await count('rewards') };
          } finally {
            db.close();
          }
        });
      const original = await readCounts();
      const attempt = async (message: string, attempts: number, expected: 'inconclusive' | 'failure') => {
        await tap(page, frame, 'Conferir', touch);
        await expect(status).toContainText(message);
        await expect(status).toBeVisible();
        expect(
          await status.evaluate(
            (el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
          ),
        ).toBe(true);
        await expect.poll(async () => (await getGameState(frame)).lastResult).toBe(expected);
        await waitForGameInput(frame);
        expect((await getGameState(frame)).level).toBe(initial.level);
        await expect
          .poll(readCounts)
          .toEqual({ evidence: original.evidence + attempts, rewards: original.rewards });
      };
      const guide = await frame.evaluate(
        () => (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: Point[][] }).guidePoints,
      );
      await attempt('Faça um traço no caminho.', 1, 'inconclusive');
      const a = guide[0]![0]!,
        // The trail is a curve of six points per drawn segment; the letters here start with a straight one.
        b = guide[0]![game[0] === 'aprincar.prewriting-trails' ? 6 : 1]!;
      await draw(page, frame, [a, { x: a.x + (b.x - a.x) * 0.2, y: a.y + (b.y - a.y) * 0.2 }], touch);
      // The first fifth of the initial cursive segment is less than
      // five percent of the full model. Keep the original gesture fixture.
      const tooShort = game[0] === 'aprincar.cursive-letters';
      await attempt('Tente completar o caminho.', 2, tooShort ? 'inconclusive' : 'failure');
      expect((await getGameState(frame)).strokeCount).toBe(1);
      await tap(page, frame, 'Limpar', touch);
      await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
      await draw(
        page,
        frame,
        [
          { x: zone.x! - zone.w! * 0.45, y: zone.y! - zone.h! * 0.48 },
          { x: zone.x! + zone.w! * 0.45, y: zone.y! - zone.h! * 0.48 },
        ],
        touch,
      );
      await attempt('Trace mais perto da linha.', 3, 'failure');
      await tap(page, frame, 'Limpar', touch);
      await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
      for (const path of guide) await draw(page, frame, path, touch);
      await tap(page, frame, 'Conferir', touch);
      await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
      await expect
        .poll(readCounts)
        .toEqual({ evidence: original.evidence + 4, rewards: original.rewards + 1 });
      const outcomes = await page.evaluate(async (gameId) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('aprincar');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          const records = await new Promise<
            {
              gameId: string;
              attempts: number;
              result: string;
              assistance: string;
              independent: boolean;
              metadata?: { assessment?: string; retry?: boolean; visualCueShown?: boolean };
            }[]
          >((resolve, reject) => {
            const req = db.transaction('evidence').objectStore('evidence').getAll();
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          return records
            .filter((record) => record.gameId === gameId)
            .sort((a, b) => a.attempts - b.attempts)
            .map(({ attempts, result, assistance, independent, metadata }) => ({
              attempts,
              result,
              assistance,
              independent,
              assessment: metadata?.assessment,
              retry: metadata?.retry,
              visualCueShown: metadata?.visualCueShown,
            }));
        } finally {
          db.close();
        }
      }, game[0]);
      expect(outcomes).toEqual([
        {
          attempts: 1,
          assessment: 'inconclusive',
          result: 'observed',
          assistance: 'guided',
          independent: false,
          retry: false,
          visualCueShown: false,
        },
        {
          attempts: 2,
          assessment: tooShort ? 'inconclusive' : 'retry',
          result: tooShort || game[0] === 'aprincar.prewriting-trails' ? 'observed' : 'failure',
          assistance: 'guided',
          independent: false,
          retry: false,
          visualCueShown: false,
        },
        {
          attempts: 3,
          assessment: 'retry',
          result: game[0] === 'aprincar.prewriting-trails' ? 'observed' : 'failure',
          assistance: 'guided',
          independent: false,
          retry: !tooShort,
          visualCueShown: false,
        },
        {
          attempts: 4,
          assessment: 'matched',
          result: game[0] === 'aprincar.prewriting-trails' ? 'observed' : 'success',
          assistance: 'guided',
          independent: false,
          retry: true,
          visualCueShown: false,
        },
      ]);
    },
  );
}

test('Ateliê keeps free exploration separate from a guided retry through rotation', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120000);
  const touch = browserName === 'chromium';
  await page.setViewportSize({ width: 320, height: 568 });
  // Observe method names only. A free drawing must never reach assessment or storage.
  await page.addInitScript(() => {
    if (window === window.top) return;
    const requests: string[] = [];
    Object.assign(window, { writingRequests: requests });
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const type = (message as { type?: string })?.type;
      if (type && /^(capability|evidence|reward|storage)\./.test(type)) requests.push(type);
      return Reflect.apply(send, this, [message, ...args]);
    } as typeof send;
  });
  await completeOnboarding(page, 'Teste', 6);
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  const requests = () =>
    frame.evaluate(() => (window as Window & { writingRequests?: string[] }).writingRequests);
  const mode = frame.locator('.aprincar-writing-mode');
  const feedback = frame.locator('.aprincar-game-feedback');
  const stroke = async () => {
    const zone = (await getGameState(frame)).targets.find((t) => t.kind === 'draw-zone')!;
    expect(zone.h).toBeGreaterThanOrEqual(80);
    const points = [-0.3, 0.3].map((n) => ({ x: zone.x! + zone.w! * n, y: zone.y! + zone.h! * n }));
    await draw(page, frame, points, touch);
  };

  await waitForGameInput(frame);
  await expect(mode).toHaveAccessibleName('Explorar');
  await stroke();
  await tap(page, frame, 'Conferir', touch);
  await expect(feedback).toHaveAttribute('data-result', 'retry');
  const guided = await getGameState(frame);
  const guidance = await feedback.innerText();
  expect(guidance).toBe('Veja os lados e a barra do A.');
  await page.screenshot({ path: test.info().outputPath('guided-retry.png'), scale: 'css' });
  const before = await requests();
  expect(before).toContain('capability.request');
  expect(before).toContain('evidence.submit');

  await mode.focus();
  await page.keyboard.press('Enter');
  await expect(mode).toHaveAccessibleName('Com guia');
  await expect(frame.locator('.aprincar-game-prompt')).toHaveText('Desenhe como quiser.');
  await expect(feedback).toBeEmpty();
  expect((await getGameState(frame)).strokeCount).toBe(0);
  expect((await getGameState(frame)).targets.map((t) => t.value)).not.toContain('Conferir');
  await stroke();
  await expect(feedback).not.toContainText('Conferir');
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  expect((await getGameState(frame)).strokeCount).toBe(1);
  await stroke();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  await page.screenshot({ path: test.info().outputPath('explore-rotated.png'), scale: 'css' });
  await tap(page, frame, 'Desfazer', touch);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await tap(page, frame, 'Limpar', touch);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
  await mode.tap();
  await expect(mode).toHaveAccessibleName('Explorar');
  await expect(feedback).toHaveText(guidance);
  await expect(feedback).toHaveAttribute('data-result', 'retry');
  const resumed = await getGameState(frame);
  expect(resumed.challenge).toEqual(guided.challenge);
  expect(resumed.attempts).toBe(1);
  expect(resumed.strokeCount).toBe(1);
  expect(resumed.targets.find((t) => t.kind === 'draw-zone')?.h).toBeGreaterThanOrEqual(80);
  expect(await requests()).toEqual(before);

  await tap(page, frame, 'Conferir', touch);
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(2);
  await waitForGameInput(frame);
  expect((await getGameState(frame)).lastResult).toBe('failure');

  await tap(page, frame, 'Limpar', touch);
  await tap(page, frame, 'Conferir', touch);
  await expect(feedback).toHaveAttribute('data-result', 'inconclusive');
  await expect(feedback).toHaveText('Continue o traço e confira.');
  await page.screenshot({ path: test.info().outputPath('inconclusive.png'), scale: 'css' });
  expect(await requests()).not.toContain('reward.request');
});
