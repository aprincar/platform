import { expect, test, type Frame, type Page } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  strokeSteps,
} from './helpers';

type Point = { x: number; y: number };
const portrait = { width: 320, height: 568 };
const landscape = { width: 568, height: 320 };
test.use({ hasTouch: true, viewport: portrait });

async function counts(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await Promise.all(
        ['evidence', 'rewards'].map(
          (store) =>
            new Promise<number>((resolve, reject) => {
              const request = db.transaction(store).objectStore(store).count();
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            }),
        ),
      );
    } finally {
      db.close();
    }
  });
}

async function board(frame: Frame) {
  const state = await getGameState(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  const path = await frame.evaluate(
    () => (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: Point[][] }).guidePoints[0]!,
  );
  const map = ({ x, y }: Point) => ({
    x: box.x + (x * box.width) / state.viewport!.width,
    y: box.y + (y * box.height) / state.viewport!.height,
  });
  const check = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
  return { state, path: path.map(map), box, check: map({ x: check.x!, y: check.y! }) };
}

for (const [id, title] of [
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
  ['aprincar.print-letters', 'Letras de Forma'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva'],
] as const) {
  test(
    title + ' keeps finished ink and the current attempt across rotation',
    async ({ page, browserName }) => {
      test.setTimeout(120000);
      await completeOnboarding(page, 'Rotação', 6);
      if (id === 'aprincar.cursive-letters') await allowCursivePractice(page);
      const { frame } = await openGame(page, id, title);
      await waitForGameInput(frame);
      const touch = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
      const start = async (p: Point) => {
        if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
        else {
          await page.mouse.move(p.x, p.y);
          await page.mouse.down();
        }
      };
      const move = async (p: Point) => {
        if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
        else await page.mouse.move(p.x, p.y);
      };
      const end = async () => {
        if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.mouse.up();
      };
      const confirm = async () => {
        const { check } = await board(frame);
        if (touch) await page.touchscreen.tap(check.x, check.y);
        else await page.mouse.click(check.x, check.y);
      };
      const capture = async (name: string) =>
        page.screenshot({ path: test.info().outputPath(name + '.png'), scale: 'css' });
      try {
        await confirm();
        await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('inconclusive');
        const { path, state } = await board(frame);
        expect(state.attempts).toBe(1);
        expect(await counts(page)).toEqual([1, 0]);
        await start(path[0]!);
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1]!,
            b = path[i]!;
          const steps = strokeSteps(a, b);
          for (let j = 1; j <= steps; j++)
            await move({ x: a.x + ((b.x - a.x) * j) / steps, y: a.y + ((b.y - a.y) * j) / steps });
        }
        await end();
        await expect(frame.getByRole('status')).toContainText('Traço registrado');
        await capture('portrait');
        const rotate = async (size: typeof portrait, name: string) => {
          await page.setViewportSize(size);
          const horizontal = size.width > size.height;
          await expect.poll(async () => frame.evaluate(() => innerWidth > innerHeight)).toBe(horizontal);
          await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(!horizontal);
          const { state: current, box, path: reprojected } = await board(frame);
          await expect(frame.getByRole('status')).toContainText(
            name === 'landscape' ? 'Traço registrado' : 'Continue o desenho.',
          );
          const screenshot = await capture(name);
          // Inspect the actual ink halfway along the guide, clear of the start marker.
          // A retained logical stroke with a blank or stale canvas must fail.
          const middle = Math.floor(reprojected.length / 2);
          const blueInk = await page.evaluate(
            async ({ data, x, y }) => {
              const image = new Image();
              image.src = 'data:image/png;base64,' + data;
              await image.decode();
              const canvas = document.createElement('canvas');
              canvas.width = canvas.height = 5;
              const ctx = canvas.getContext('2d')!;
              ctx.drawImage(image, Math.round(x) - 2, Math.round(y) - 2, 5, 5, 0, 0, 5, 5);
              const rgba = ctx.getImageData(0, 0, 5, 5).data;
              for (let i = 0; i < rgba.length; i += 4) {
                if (rgba[i]! < 110 && rgba[i + 1]! > rgba[i]! + 25 && rgba[i + 2]! > rgba[i + 1]! + 55)
                  return true;
              }
              return false;
            },
            {
              data: screenshot.toString('base64'),
              x: (reprojected[middle - 1]!.x + reprojected[middle]!.x) / 2,
              y: (reprojected[middle - 1]!.y + reprojected[middle]!.y) / 2,
            },
          );
          expect(blueInk).toBe(true);
          expect(current).toMatchObject({
            challenge: state.challenge,
            attempts: 1,
            level: state.level,
            lastResult: 'inconclusive',
            strokeCount: 1,
            inputReady: true,
          });
          expect(current.viewport!.width).toBeCloseTo(box.width, 0);
          expect(current.viewport!.height).toBeCloseTo(box.height, 0);
          const footer = (await frame.locator('.aprincar-game-feedback-area').boundingBox())!;
          const prompt = (await frame.locator('.aprincar-game-prompt').boundingBox())!;
          for (const target of current.targets.filter((t) => t.kind === 'action' || t.kind === 'draw-zone')) {
            expect(box.y + target.y! - target.h! / 2).toBeGreaterThanOrEqual(prompt.y + prompt.height - 1);
            expect(box.y + target.y! + target.h! / 2).toBeLessThanOrEqual(footer.y + 1);
            expect(target.x! - target.w! / 2).toBeGreaterThanOrEqual(0);
            expect(target.x! + target.w! / 2).toBeLessThanOrEqual(box.width);
            expect(target.h!).toBeGreaterThanOrEqual(44);
            if (target.kind === 'draw-zone' && id !== 'aprincar.prewriting-trails') {
              expect(target.w! / target.h!).toBeLessThanOrEqual(2.4);
            }
          }
          expect(await counts(page)).toEqual([1, 0]);
        };
        await rotate(landscape, 'landscape');
        const rotated = await board(frame);
        await start(rotated.path[0]!);
        await move(rotated.path[1]!);
        await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
        await rotate(portrait, 'cancelled');
        await end();
        await rotate(landscape, 'restored');
        await confirm();
        await expect.poll(async () => (await getGameState(frame)).level).toBe(state.level + 1);
        expect(await counts(page)).toEqual([2, 1]);
      } finally {
        await touch?.detach();
      }
    },
  );
}
