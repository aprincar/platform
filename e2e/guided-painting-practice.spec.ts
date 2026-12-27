import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput, type GameState } from './helpers';

type Requirement = { id: string; color?: string; symbol: string };
type Painting = GameState & {
  regionRequirements: Requirement[];
  painted: Record<string, string>;
  rewardStatus?: string;
  canvasBounds: { left: number; top: number; width: number; height: number };
};
type EventRecord = {
  gameId: string;
  skillId: string;
  result: string;
  independent: boolean;
  assistance: string;
  metadata: Record<string, unknown>;
};
const read = async (frame: Frame) => (await getGameState(frame)) as Painting;
async function evidence(page: Page) {
  return page.evaluate(
    () =>
      new Promise<EventRecord[]>((resolve, reject) => {
        const req = indexedDB.open('aprincar');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction('evidence').objectStore('evidence').getAll();
          all.onerror = () => {
            db.close();
            reject(all.error);
          };
          all.onsuccess = () => {
            db.close();
            resolve(all.result.filter((e: EventRecord) => e.gameId === 'aprincar.guided-painting'));
          };
        };
      }),
  );
}
async function start(page: Page) {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  return frame;
}
async function paint(page: Page, frame: Frame, items: Requirement[]) {
  const s = await read(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  const tap = async (kind: string, value: string) => {
    const target = s.targets.find((t) => t.kind === kind && t.value === value)!;
    expect(target, kind + ' ' + value).toBeDefined();
    await page.touchscreen.tap(
      box.x + (target.x! * box.width) / s.viewport!.width,
      box.y + (target.y! * box.height) / s.viewport!.height,
    );
  };
  for (const item of items) {
    await tap('palette-choice', item.color ?? item.symbol);
    await tap('paint-region', item.id);
  }
}
const check = async (frame: Frame) => frame.getByRole('button', { name: 'Conferir pintura' }).press('Enter');
test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });
test('two correct regions never finish, local feedback clears on repaint and outside touches are neutral', async ({
  page,
}, info) => {
  const frame = await start(page);
  const initial = await read(frame);
  const items = initial.regionRequirements;
  const target = items[2]!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    canvas.x + initial.canvasBounds.left + 12,
    canvas.y + initial.canvasBounds.top + 12,
  );
  expect(await read(frame)).toEqual(initial);
  await paint(page, frame, items.slice(0, 2));
  await check(frame);
  await expect
    .poll(() => read(frame))
    .toMatchObject({ level: 1, lastResult: 'failure', attempts: 1, inputReady: true });
  expect((await read(frame)).rewardStatus).toBeUndefined();
  await page.screenshot({ path: info.outputPath('two-of-three.png'), scale: 'css' });
  expect(await evidence(page)).toEqual([
    expect.objectContaining({
      result: 'failure',
      skillId: 'perception.colors.match',
      metadata: expect.objectContaining({ correctRegions: 2, paintedRegions: 2, totalRegions: 3 }),
    }),
  ]);
  const flagged = frame.getByRole('button', { name: /confira esta região/ });
  await expect(flagged).toHaveCount(1);
  await expect(flagged).toHaveAccessibleName(/Região jardim/);
  await paint(page, frame, [{ ...target, color: items[0]!.color }]);
  await expect(flagged).toHaveCount(0);
  await check(frame);
  await expect
    .poll(() => read(frame))
    .toMatchObject({
      level: 1,
      lastResult: 'failure',
      attempts: 2,
      inputReady: true,
      assistance: 'visual-cue',
    });
  // The host normalizes the SDK's visual-cue to hint at the persistence boundary.
  expect((await read(frame)).rewardStatus).toBeUndefined();
  await expect(flagged).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('wrong-region.png'), scale: 'css' });
  await paint(page, frame, [target]);
  await expect(flagged).toHaveCount(0);
  expect((await evidence(page)).length).toBe(2);
  await check(frame);
  await expect.poll(async () => (await read(frame)).level).toBe(2);
  const events = await evidence(page);
  expect(events).toHaveLength(3);
  expect(events.filter((e) => e.result === 'success')).toEqual([
    expect.objectContaining({
      skillId: 'perception.colors.match',
      independent: false,
      assistance: 'hint',
      metadata: expect.objectContaining({
        correctRegions: 3,
        paintedRegions: 3,
        retry: true,
        visualCueShown: true,
      }),
    }),
  ]);
  expect(
    events.some(
      (e) => e.result === 'failure' && e.metadata.paintedRegions === 3 && e.metadata.correctRegions === 2,
    ),
  ).toBe(true);
});

test('symbol-only painting evaluates shapes separately after two guided color rounds', async ({
  page,
}, info) => {
  const frame = await start(page);
  // Three complete rounds and four viewport changes in the same session.
  test.setTimeout(120_000);
  for (const level of [1, 2]) {
    const round = await read(frame);
    await page.screenshot({ path: info.outputPath('colors-' + level + '.png'), scale: 'css' });
    await paint(page, frame, round.regionRequirements);
    await check(frame);
    await expect.poll(async () => (await read(frame)).level).toBe(level + 1);
  }
  const symbols = await read(frame);
  await page.screenshot({ path: info.outputPath('third-round.png'), scale: 'css' });
  expect(symbols.challenge.criterion).toBe('symbol');
  expect(symbols.regionRequirements).toHaveLength(3);
  expect(symbols.regionRequirements.every((item) => !('color' in item))).toBe(true);
  await expect(frame.getByRole('button', { name: /^Tinta/ })).toHaveCount(0);
  await expect(frame.getByRole('button', { name: /^Símbolo/ })).toHaveCount(4);
  await expect(frame.locator('.aprincar-game-prompt')).toHaveText(
    'Escolha o símbolo igual ao da pista e marque o desenho',
  );
  await paint(page, frame, symbols.regionRequirements.slice(0, 2));
  await check(frame);
  await expect
    .poll(() => read(frame))
    .toMatchObject({ level: 3, lastResult: 'failure', attempts: 1, inputReady: true });
  const flagged = frame.getByRole('button', { name: /confira esta região/ });
  await expect(flagged).toHaveCount(1);
  for (const [width, height] of [
    [568, 320],
    [820, 1180],
    [1280, 800],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => {
        const current = await read(frame);
        const box = (await frame.locator('canvas').boundingBox())!;
        return (
          Math.abs(box.width - current.viewport!.width) < 2 &&
          Math.abs(box.height - current.viewport!.height) < 2 &&
          Math.abs(width - box.width) < 32
        );
      })
      .toBe(true);
    await expect(flagged).toHaveCount(1);
    expect((await read(frame)).painted).toEqual(
      Object.fromEntries(symbols.regionRequirements.slice(0, 2).map((item) => [item.id, item.symbol])),
    );
    await page.screenshot({
      path: info.outputPath('symbols-' + width + 'x' + height + '.png'),
      scale: 'css',
    });
  }
  await paint(page, frame, symbols.regionRequirements.slice(2));
  await expect(flagged).toHaveCount(0);
  await check(frame);
  await expect(frame.getByRole('dialog')).toBeVisible();
  expect(await read(frame)).toMatchObject({ assistance: 'visual-cue', independent: false });
  const rows = await evidence(page);
  expect(rows).toHaveLength(4);
  expect(
    rows.filter(
      (e) =>
        e.skillId === 'perception.colors.match' &&
        e.result === 'success' &&
        !e.independent &&
        e.assistance === 'guided',
    ),
  ).toHaveLength(2);
  const shapes = rows.filter((e) => e.skillId === 'perception.shapes.match');
  expect(shapes.map((e) => e.result).sort()).toEqual(['failure', 'success']);
  expect(shapes.find((e) => e.result === 'success')).toMatchObject({
    independent: false,
    assistance: 'hint',
    metadata: { level: 3, correctRegions: 3, paintedRegions: 3, totalRegions: 3, retry: true },
  });
});
