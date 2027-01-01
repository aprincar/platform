import { chromium, webkit, expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

type Game = { id: string; name: { 'pt-BR': string }; ageGuidance: { min: number; max: number } };
const registry: Game[] = JSON.parse(readFileSync('apps/app/dist/registry.json', 'utf8'));

async function play(page: Page, frame: Frame, id: string) {
  const state = await getGameState(frame);
  const find = (kind: string, value?: string | number) => {
    const item = state.targets.find((t) => t.kind === kind && (value === undefined || t.value === value));
    expect(item, id + ' ' + kind + ' ' + value).toBeDefined();
    return item!;
  };
  const click = (kind: string, value?: string | number) => clickCanvasTarget(page, frame, find(kind, value));
  const answer = state.challenge?.answer;
  switch (id) {
    case 'aprincar.counting-animals':
    case 'aprincar.letter-hunt':
    case 'aprincar.pattern-play':
      expect(answer).toBeDefined();
      await click('choice', answer);
      break;
    case 'aprincar.block-tower':
    case 'aprincar.fruit-basket':
      expect(Number(answer)).toBeGreaterThan(0);
      for (const target of state.targets.filter((t) => t.kind === 'toggle').slice(0, Number(answer)))
        await clickCanvasTarget(page, frame, target);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(Number(answer));
      await click('action', 'Conferir');
      break;
    case 'aprincar.memory-animals': {
      const cards = state.challenge.cards!;
      const pairs = Array.from(new Set(cards.map((c) => c.pairId)));
      expect(pairs.length).toBeGreaterThan(1);
      for (const [index, pair] of pairs.entries()) {
        for (const card of cards.filter((c) => c.pairId === pair)) await click('memory-card', card.id);
        if (index + 1 < pairs.length)
          await expect
            .poll(async () => await getGameState(frame))
            .toMatchObject({ matchedPairs: index + 1, inputReady: true });
      }
      break;
    }
    case 'aprincar.color-match':
      await dragCanvasTarget(page, frame, find('drag-source'), find('drop-zone', answer));
      break;
    case 'aprincar.guided-painting':
      for (const [region, color] of Object.entries({
        circulo: 'azul',
        quadrado: 'amarelo',
        jardim: 'verde',
      })) {
        await click('palette-choice', color);
        await click('paint-region', region);
      }
      await click('action', 'Conferir pintura');
      break;
    case 'aprincar.paint-free':
      await drawCanvasStrokeInTarget(page, frame, find('draw-zone', 'paint-zone'), [
        { x: 0.2, y: 0.3 },
        { x: 0.8, y: 0.7 },
      ]);
      await click('action', 'Guardar desenho');
      await expect(frame.locator('.aprincar-game-feedback')).toContainText('Desenho guardado');
      return;
    case 'aprincar.space-shapes-3d':
      await clickThreeTarget(
        page,
        frame,
        state.targets.find((t) => t.value === answer)!,
      );
      break;
    case 'aprincar.write-a': {
      const zone = find('draw-zone', 'handwriting-zone');
      for (const points of [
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
      ]) {
        await drawCanvasStrokeInTarget(
          page,
          frame,
          zone,
          points.map(([x, y]) => ({ x: x!, y: y! })),
        );
      }
      await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
      await click('action', 'Conferir');
      break;
    }
    case 'aprincar.cursive-letters':
    case 'aprincar.prewriting-trails':
    case 'aprincar.print-letters': {
      const strokes = (state as typeof state & { guidePoints: { x: number; y: number }[][] }).guidePoints;
      expect(strokes.length).toBeGreaterThan(0);
      for (const points of strokes) await drawCanvasStroke(page, frame, points);
      await expect(frame.locator('.aprincar-game-feedback')).toContainText('Traço registrado');
      await click('action', 'Conferir');
      break;
    }
    default:
      throw Error('No action for ' + id);
  }
  await expect(frame.locator('.aprincar-game-phase, #three-level')).toHaveText('Fase 2', { timeout: 15000 });
}

async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const read = <T>(r: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const db = await read(indexedDB.open('aprincar'));
    try {
      const names = ['profiles', 'evidence', 'rewards', 'gameState'];
      const tx = db.transaction(names);
      const [profiles, events, rewards, state] = await Promise.all(
        names.map((name) => read(tx.objectStore(name).getAll())),
      );
      return {
        profiles: profiles!.map((p) => p.id),
        events: events!.map((e) => [e.id, e.profileId, e.gameId, e.result]),
        rewards: rewards!.map((r) => [r.id, r.profileId, r.evidenceId]),
        state: state!,
      };
    } finally {
      db.close();
    }
  });
}

for (const age of [5, 6]) {
  const entries = registry.filter((g) => Math.max(g.ageGuidance.min, 5) === age);
  test(
    'prepared games persist across offline browser restarts for synthetic age ' + age,
    async ({ baseURL, browserName }, info) => {
      expect(registry.length).toBeGreaterThanOrEqual(14);
      expect(entries.length).toBe(age === 5 ? 13 : 1);
      expect(entries.every((g) => g.ageGuidance.max >= age)).toBe(true);
      const dir = mkdtempSync(join(tmpdir(), 'aprincar-restart-'));
      let context: BrowserContext | undefined;
      const launch = async (offline: boolean) => {
        await context?.close();
        const engine = browserName === 'chromium' ? chromium : webkit;
        context = await engine.launchPersistentContext(dir, {
          baseURL,
          offline,
          ...(engine === chromium
            ? { chromiumSandbox: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
            : {
                env: {
                  ...process.env,
                  LD_LIBRARY_PATH: process.env.WEBKIT_LIBRARY_PATH ?? process.env.LD_LIBRARY_PATH ?? '',
                  LD_PRELOAD: process.env.WEBKIT_PRELOAD ?? process.env.LD_PRELOAD ?? '',
                },
              }),
          viewport: { width: 820, height: 1180 },
        });
        const page = context.pages()[0] ?? (await context.newPage());
        if (offline) {
          await page.goto('/discover');
          expect(await page.evaluate(() => navigator.onLine)).toBe(false);
          expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        }
        return page;
      };
      try {
        let page = await launch(false);
        await completeOnboarding(page, 'Teste', age);
        await page.evaluate(async () => {
          await navigator.serviceWorker.ready;
        });
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        if (entries.some((entry) => entry.id === 'aprincar.cursive-letters'))
          await allowCursivePractice(page);
        else await page.getByRole('link', { name: 'Jogos', exact: true }).click();
        const card = (id: string) => page.locator('[data-game-id="' + id + '"]');
        for (const { id } of entries) {
          await card(id)
            .getByRole('button', { name: /^Guardar / })
            .click();
          await card(id).getByRole('button', { name: 'Disponibilizar offline' }).click();
          await expect(card(id).getByText('Offline pronto')).toBeVisible();
        }
        const before = await snapshot(page);
        expect(before.profiles).toHaveLength(1);
        expect(before.events).toHaveLength(0);
        page = await launch(true);
        const failures: string[] = [];
        for (const { id, name } of entries) {
          try {
            await test.step(id, async () => {
              await expect(card(id).getByText('Offline pronto')).toBeVisible();
              const { frame, iframe } = await openGame(page, id, name['pt-BR']);
              await waitForGameInput(frame);
              await play(page, frame, id);
              await page.screenshot({ path: info.outputPath(id + '.png') });
              await page.getByRole('button', { name: 'Sair do jogo' }).click();
              await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar' }).click();
              await expect(iframe).toHaveCount(0);
              await page.getByRole('link', { name: 'Jogos', exact: true }).click();
              const records = await snapshot(page);
              const events = records.events.filter((e) => e[2] === id);
              expect(events.length).toBeGreaterThan(0);
              expect(
                events.every((e) => e[1] === before.profiles[0] && ['observed', 'success'].includes(e[3])),
              ).toBe(true);
              const awarded = records.rewards.filter(
                (r) => r[1] === before.profiles[0] && events.some((e) => e[0] === r[2]),
              );
              expect(awarded).toHaveLength(id === 'aprincar.paint-free' ? 0 : 1);
              console.log('offline', id, events.length, awarded.length);
            });
          } catch (error) {
            failures.push(id + ': ' + String(error));
            console.error(failures.at(-1));
            await page.screenshot({ path: info.outputPath(id + '-error.png') });
            await page.goto('/discover');
          }
        }
        const completed = await snapshot(page);
        page = await launch(true);
        await expect(card(entries[0]!.id).getByText('Offline pronto')).toBeVisible();
        expect(await snapshot(page)).toEqual(completed);
        expect(completed.profiles).toEqual(before.profiles);
        expect(failures).toEqual([]);
      } finally {
        await context?.close();
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
}
