import { expect, test, type Frame, type Page } from '@playwright/test';
import {
  clickCanvasTarget,
  clickThreeTarget,
  allowCursivePractice,
  completeOnboarding,
  dragCanvasTarget,
  drawCanvasStroke,
  drawCanvasStrokeInTarget,
  getGameState,
  openGame,
  waitForGameInput,
} from '../../e2e/helpers';

type Evidence = { id: string; gameId: string; result: string };
type Reward = { id: string; gameId: string; evidenceId?: string };

async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const read = <T>(store: string) =>
        new Promise<T[]>((resolve, reject) => {
          const request = db.transaction(store, 'readonly').objectStore(store).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      return { evidence: await read<Evidence>('evidence'), rewards: await read<Reward>('rewards') };
    } finally {
      db.close();
    }
  });
}

async function solve(page: Page, frame: Frame, gameId: string) {
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  if (gameId === 'aprincar.fruit-basket') {
    const targets = state.targets.filter((target) => target.kind === 'toggle');
    const answer = Number(state.challenge.answer);
    expect(targets.length).toBeGreaterThanOrEqual(answer);
    for (const target of targets.slice(0, answer)) await clickCanvasTarget(page, frame, target);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(answer);
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!,
    );
  } else if (gameId === 'aprincar.block-tower') {
    const answer = Number(state.challenge.answer);
    for (let index = 1; index <= answer; index++) {
      await frame.getByRole('button', { name: `Adicionar bloco ${index} à torre` }).focus();
      await page.keyboard.press('Enter');
    }
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(answer);
    await frame.getByRole('button', { name: 'Conferir torre' }).focus();
    await page.keyboard.press('Enter');
  } else if (gameId === 'aprincar.color-match') {
    const source = state.targets.find((target) => target.kind === 'drag-source')!;
    const destination = state.targets.find(
      (target) => target.kind === 'drop-zone' && target.value === state.challenge.answer,
    )!;
    expect(source).toBeTruthy();
    expect(destination).toBeTruthy();
    await dragCanvasTarget(page, frame, source, destination);
  } else if (gameId === 'aprincar.write-a') {
    expect(state.challenge.answer).toBe('A');
    const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
    for (const stroke of [
      [
        { x: 0.25, y: 0.78 },
        { x: 0.5, y: 0.22 },
      ],
      [
        { x: 0.5, y: 0.22 },
        { x: 0.75, y: 0.78 },
      ],
      [
        { x: 0.36, y: 0.56 },
        { x: 0.64, y: 0.56 },
      ],
    ])
      await drawCanvasStrokeInTarget(page, frame, zone, stroke);
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!,
    );
  } else if (
    ['aprincar.prewriting-trails', 'aprincar.print-letters', 'aprincar.cursive-letters'].includes(gameId)
  ) {
    const guides = await frame.evaluate(
      () =>
        (
          window.__APRINCAR_GAME_STATE__ as unknown as {
            guidePoints: Array<Array<{ x: number; y: number }>>;
          }
        ).guidePoints,
    );
    expect(guides.length).toBeGreaterThan(0);
    for (const path of guides) await drawCanvasStroke(page, frame, path);
    const current = await getGameState(frame);
    expect(current.strokeCount).toBeGreaterThan(0);
    await clickCanvasTarget(
      page,
      frame,
      current.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!,
    );
  } else if (gameId === 'aprincar.space-shapes-3d') {
    const correct = state.targets.find((target) => target.value === state.challenge.answer)!;
    expect(correct?.normalized).toBeTruthy();
    await clickThreeTarget(page, frame, correct);
  } else if (gameId === 'aprincar.guided-painting') {
    const requirements = await frame.evaluate(
      () =>
        (
          window.__APRINCAR_GAME_STATE__ as unknown as {
            regionRequirements: Array<{ color: string; id: string }>;
          }
        ).regionRequirements,
    );
    expect(requirements).toHaveLength(3);
    for (const item of requirements) {
      const current = await getGameState(frame);
      await clickCanvasTarget(
        page,
        frame,
        current.targets.find((target) => target.kind === 'palette-choice' && target.value === item.color)!,
      );
      await clickCanvasTarget(
        page,
        frame,
        current.targets.find((target) => target.kind === 'paint-region' && target.value === item.id)!,
      );
    }
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir pintura')!,
    );
  } else if (gameId === 'aprincar.memory-animals') {
    const cards = state.challenge.cards!;
    expect(cards).toHaveLength(4);
    const pairs = new Map<string, string[]>();
    for (const card of cards) pairs.set(card.pairId, [...(pairs.get(card.pairId) ?? []), card.id]);
    expect(pairs.size).toBe(2);
    for (const ids of pairs.values()) {
      for (const id of ids) {
        const target = state.targets.find((item) => item.kind === 'memory-card' && item.value === id)!;
        await clickCanvasTarget(page, frame, target);
        await page.waitForTimeout(250);
      }
      await waitForGameInput(frame);
    }
  } else {
    const choice = state.targets.find(
      (target) => target.kind === 'choice' && target.value === state.challenge.answer,
    )!;
    expect(choice).toBeTruthy();
    await clickCanvasTarget(page, frame, choice);
  }
  await expect
    .poll(async () => (await getGameState(frame)).level, { timeout: 20000 })
    .toBeGreaterThan(state.level);
}

for (const [gameId, title] of [
  ['aprincar.counting-animals', 'Conte os Bichos'],
  ['aprincar.fruit-basket', 'Cesta de Frutas'],
  ['aprincar.memory-animals', 'Memória dos Bichos'],
  ['aprincar.block-tower', 'Torre de Blocos'],
  ['aprincar.color-match', 'Mundo das Cores'],
  ['aprincar.pattern-play', 'Trem dos Padrões'],
  ['aprincar.letter-hunt', 'Caça às Letras'],
  ['aprincar.space-shapes-3d', 'Formas no Espaço 3D'],
  ['aprincar.guided-painting', 'Pintura por Cores'],
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
  ['aprincar.print-letters', 'Letras de Forma'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva'],
  ['aprincar.write-a', 'Ateliê de Letras'],
] as const) {
  test(`${gameId}: complete a round offline and retain evidence, reward and progress after reload`, async ({
    page,
    context,
  }) => {
    test.setTimeout(120000);
    await completeOnboarding(page, 'Offline', gameId === 'aprincar.cursive-letters' ? 6 : 5);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    if (gameId === 'aprincar.cursive-letters') await allowCursivePractice(page);
    else await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    const card = page.locator(`[data-game-id="${gameId}"]`);
    await card.getByRole('button', { name: 'Biblioteca' }).click();
    await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
    await expect(card.getByText('Offline pronto')).toBeVisible();
    await context.setOffline(true);
    try {
      await page.reload();
      const { frame } = await openGame(page, gameId, title);
      await solve(page, frame, gameId);
      const before = await stored(page);
      const expectedResult = gameId === 'aprincar.prewriting-trails' ? 'observed' : 'success';
      const evidence = before.evidence.filter(
        (row) => row.gameId === gameId && row.result === expectedResult,
      );
      expect(evidence).toHaveLength(1);
      const rewards = before.rewards.filter((row) => row.gameId === gameId);
      expect(rewards).toHaveLength(1);
      expect(rewards[0]!.evidenceId).toBe(evidence[0]!.id);
      await page.reload();
      const after = await stored(page);
      expect(after.evidence.filter((row) => row.gameId === gameId)).toEqual(
        before.evidence.filter((row) => row.gameId === gameId),
      );
      expect(after.rewards.filter((row) => row.gameId === gameId)).toEqual(rewards);
      const iframe = page.locator(`iframe[title="${title}"]`);
      await expect(iframe).toBeVisible();
      const restored = await (await iframe.elementHandle())!.contentFrame();
      expect(restored).toBeTruthy();
      await expect
        .poll(async () => restored!.evaluate(() => window.__APRINCAR_GAME_STATE__?.level ?? 0), {
          timeout: 20000,
        })
        .toBeGreaterThan(1);
    } finally {
      await context.setOffline(false);
    }
  });
}
