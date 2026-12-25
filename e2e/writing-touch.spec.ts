import { expect, test, type Page, type Frame } from '@playwright/test';
import { completeOnboarding, openGame, getGameState, waitForGameInput, clickCanvasTarget } from './helpers';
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
    for (const p of points.slice(1)) await page.mouse.move(x(p), y(p), { steps: 4 });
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
      for (let step = 1; step <= 4; step++) {
        const t = step / 4;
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
      await completeOnboarding(page, 'Teste');
      const { frame } = await openGame(page, game[0]!, game[1]!);
      test.setTimeout(180000);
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
        await expect.poll(async () => (await getGameState(frame)).level).toBe(phase + 1);
      }
    },
  );
}
