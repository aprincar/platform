import { test, expect, type Frame, type Page } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  waitForGameInput,
  getGameState,
  dragCanvasTarget,
  clickCanvasTarget,
  type GameTarget,
  type GameState,
} from './helpers';

type Block = {
  id: string;
  picked: boolean;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  stackIndex: number;
};
type Tower = GameState & {
  blockStates: Block[];
  stackHeight: number;
  evidenceStatus?: string;
  rewardStatus?: string;
  independent?: boolean;
};
const read = async (frame: Frame) => (await getGameState(frame)) as Tower;
const placed = (s: Tower) =>
  s.blockStates.filter((b) => b.picked).sort((a, b) => a.stackIndex - b.stackIndex);
const sources = (s: Tower) => s.targets.filter((t) => t.kind === 'drag-source');
const action = (s: Tower, label: string) => s.targets.find((t) => t.kind === 'action' && t.value === label)!;
const zone = (s: Tower) => s.targets.find((t) => t.kind === 'stack-zone')!;
async function launch(page: Page) {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
  await waitForGameInput(frame);
  return frame;
}
async function tap(page: Page, frame: Frame, target: { x?: number; y?: number }) {
  const { viewport } = await read(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    box.x + (target.x! * box.width) / viewport!.width,
    box.y + (target.y! * box.height) / viewport!.height,
  );
}
async function redraw(frame: Frame) {
  await frame.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}
function verifyLayout(s: Tower) {
  const targets = s.targets.filter((t) => t.kind !== 'toggle');
  expect(targets).toHaveLength(13);
  for (const [i, t] of targets.entries()) {
    expect(t.w!).toBeGreaterThanOrEqual(48);
    expect(t.h!).toBeGreaterThanOrEqual(48);
    expect(t.x! - t.w! / 2).toBeGreaterThanOrEqual(0);
    expect(t.x! + t.w! / 2).toBeLessThanOrEqual(s.viewport!.width);
    expect(t.y! - t.h! / 2).toBeGreaterThanOrEqual(0);
    expect(t.y! + t.h! / 2).toBeLessThanOrEqual(s.viewport!.height);
    for (const other of targets.slice(i + 1)) {
      expect(
        Math.abs(t.x! - other.x!) >= (t.w! + other.w!) / 2 ||
          Math.abs(t.y! - other.y!) >= (t.h! + other.h!) / 2,
        t.value + ' intersects ' + other.value,
      ).toBe(true);
    }
  }
  const stack = placed(s);
  expect(new Set(stack.map((b) => b.id)).size).toBe(s.selectedCount);
  expect(s.stackHeight).toBe(s.selectedCount);
  const tower = zone(s);
  stack.forEach((b, i) => {
    expect(b.stackIndex).toBe(i);
    expect(b.x).toBeCloseTo(tower.x!, 2);
    expect(Math.abs(b.y - tower.y!)).toBeLessThan(tower.h! / 2);
    if (i > 0) expect(b.y).toBeLessThan(stack[i - 1]!.y);
  });
  for (const b of s.blockStates.filter((b) => !b.picked))
    expect([b.x, b.y, b.stackIndex]).toEqual([b.homeX, b.homeY, -1]);
}
test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });
test('releasing a block or another action over Conferir never assesses an exact tower', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const frame = await launch(page);
  const s = await read(frame);
  const bank = sources(s);
  const check = action(s, 'Conferir');
  const remove = action(s, 'Remover');
  const answer = Number(s.challenge.answer);
  for (const piece of bank.slice(0, answer)) await clickCanvasTarget(page, frame, piece);
  await expect.poll(async () => (await read(frame)).selectedCount).toBe(answer);
  for (const [from, to] of [
    [bank[9]!, check],
    [remove, check],
    [check, remove],
    [bank[9]!, remove],
  ] as [GameTarget, GameTarget][]) {
    await dragCanvasTarget(page, frame, from, to);
    await redraw(frame);
    const current = await read(frame);
    expect(current).toMatchObject({ level: s.level, selectedCount: answer, attempts: 0, inputReady: true });
    expect(current.evidenceStatus).toBeUndefined();
    expect(current.rewardStatus).toBeUndefined();
  }
  await page.screenshot({ path: info.outputPath('no-accidental-check.png') });
  await clickCanvasTarget(page, frame, check);
  await expect.poll(async () => (await read(frame)).level).toBe(s.level + 1);
});

test('rotation preserves order, challenge, focus and retry across touch, drag and keyboard', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const frame = await launch(page);
  const s = await read(frame);
  const bank = sources(s);
  const ids = [7, 2, 9, 4];
  for (const n of ids) await tap(page, frame, bank[n - 1]!);
  await expect.poll(async () => (await read(frame)).selectedCount).toBe(4);
  await clickCanvasTarget(page, frame, action(s, 'Conferir'));
  await expect.poll(async () => (await read(frame)).lastResult).toBe('failure');
  const focused = frame.getByRole('button', { name: 'Remover bloco 9 da torre' });
  await focused.focus();
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [820, 1180],
    [1280, 800],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await redraw(frame);
    await expect
      .poll(async () => {
        const box = (await frame.locator('canvas').boundingBox())!;
        const current = await read(frame);
        return (
          Math.abs(box.width - current.viewport!.width) < 2 &&
          Math.abs(box.height - current.viewport!.height) < 2 &&
          current.viewport!.portrait === height >= width
        );
      })
      .toBe(true);
    await redraw(frame);
    await page.screenshot({ path: info.outputPath('retry-' + width + 'x' + height + '.png') });
    const current = await read(frame);
    expect(current).toMatchObject({
      challenge: s.challenge,
      level: s.level,
      attempts: 1,
      selectedCount: 4,
      lastResult: 'failure',
      inputReady: true,
      evidenceStatus: 'confirmed',
    });
    expect(current.rewardStatus).toBeUndefined();
    expect(placed(current).map((b) => b.id)).toEqual(ids.map((n) => 'block-' + n));
    await expect(focused).toBeFocused();
    await expect(frame.getByRole('status')).toHaveText('Tente outra vez!');
    verifyLayout(current);
  }
  await page.keyboard.press('Space');
  await expect
    .poll(async () => placed(await read(frame)).map((b) => b.id))
    .toEqual(['block-7', 'block-2', 'block-4']);
  await tap(page, frame, placed(await read(frame))[0]!);
  await expect.poll(async () => placed(await read(frame)).map((b) => b.id)).toEqual(['block-2', 'block-4']);
  const current = await read(frame);
  await dragCanvasTarget(page, frame, sources(current)[0]!, zone(current));
  await expect
    .poll(async () => placed(await read(frame)).map((b) => b.id))
    .toEqual(['block-2', 'block-4', 'block-1']);
  for (let i = 3; i > Number(s.challenge.answer); i--) await tap(page, frame, action(current, 'Remover'));
  await expect.poll(async () => (await read(frame)).selectedCount).toBe(Number(s.challenge.answer));
  await tap(page, frame, action(current, 'Conferir'));
  await expect.poll(async () => (await read(frame)).level).toBe(s.level + 1);
});

test('ten pieces leave independent bank controls and a single stack target', async ({ page }, info) => {
  const frame = await launch(page);
  const s = await read(frame);
  for (const piece of sources(s)) await tap(page, frame, piece);
  await expect.poll(async () => (await read(frame)).selectedCount).toBe(10);
  await redraw(frame);
  await page.screenshot({ path: info.outputPath('ten-pieces.png') });
  verifyLayout(await read(frame));
  await tap(page, frame, sources(await read(frame))[3]!);
  await expect
    .poll(async () => placed(await read(frame)).map((b) => b.id))
    .toEqual(
      sources(s)
        .map((t) => t.value)
        .filter((v) => v !== 'block-4'),
    );
});
