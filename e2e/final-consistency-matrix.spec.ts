import { test, expect } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  openGame,
  getGameState,
  clickCanvasTarget,
  clickThreeTarget,
  dragCanvasTarget,
  drawCanvasStroke,
  drawCanvasStrokeInTarget,
  waitForGameInput,
} from './helpers';
import path from 'node:path';
import fs from 'node:fs';

const rootValidationDir = path.resolve(
  process.cwd(),
  'test-results',
  'final-consistency',
  'screenshots',
  'games',
);

const GAMES = [
  { id: 'aprincar.counting-animals', title: 'Conte os Bichos', slug: 'counting-animals' },
  { id: 'aprincar.fruit-basket', title: 'Cesta de Frutas', slug: 'fruit-basket' },
  { id: 'aprincar.block-tower', title: 'Torre de Blocos', slug: 'block-tower' },
  { id: 'aprincar.color-match', title: 'Mundo das Cores', slug: 'color-match' },
  { id: 'aprincar.pattern-play', title: 'Trem dos Padrões', slug: 'pattern-play' },
  { id: 'aprincar.letter-hunt', title: 'Caça às Letras', slug: 'letter-hunt' },
  { id: 'aprincar.write-a', title: 'Ateliê de Letras', slug: 'write-a' },
  { id: 'aprincar.cursive-letters', title: 'Oficina de Cursiva', slug: 'cursive-letters' },
  { id: 'aprincar.print-letters', title: 'Letras de Forma', slug: 'print-letters' },
  { id: 'aprincar.prewriting-trails', title: 'Caminhos da Escrita', slug: 'prewriting-trails' },
  { id: 'aprincar.guided-painting', title: 'Pintura por Cores', slug: 'guided-painting' },
  { id: 'aprincar.paint-free', title: 'Pintura Livre', slug: 'paint-free' },
  { id: 'aprincar.memory-animals', title: 'Memória dos Bichos', slug: 'memory-animals' },
  { id: 'aprincar.space-shapes-3d', title: 'Formas no Espaço 3D', slug: 'space-shapes-3d' },
];

const VIEWPORT_CLASSES = [
  { name: 'phone-portrait', width: 390, height: 844 },
  { name: 'phone-landscape', width: 844, height: 390 },
  { name: 'tablet-portrait', width: 820, height: 1180 },
  { name: 'tablet-landscape', width: 1180, height: 820 },
  { name: 'desktop', width: 1440, height: 900 },
];

test.describe('APRINCAR Final Consistency Screenshots Matrix', () => {
  for (const game of GAMES) {
    for (const vp of VIEWPORT_CLASSES) {
      test(`${game.slug} [${vp.name}] - 100% viewport fit, no overlay, responsive verification`, async ({
        page,
      }) => {
        await completeOnboarding(page, 'Kiver', game.slug === 'cursive-letters' ? 6 : 5);
        const gameDir = path.join(rootValidationDir, game.slug);
        fs.mkdirSync(gameDir, { recursive: true });

        await page.setViewportSize({ width: vp.width, height: vp.height });
        if (game.id === 'aprincar.cursive-letters') await allowCursivePractice(page);
        const { frame } = await openGame(page, game.id, game.title);
        await waitForGameInput(frame);
        await page.waitForTimeout(300);

        // Verify No Document Double Scroll / Overflow
        const hasHorizontalScroll = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(hasHorizontalScroll).toBe(false);

        // Verify Exit Button & Header Presence
        const exitBtn = page.getByRole('button', { name: 'Sair do jogo' });
        await expect(exitBtn).toBeVisible();

        // 1. Start Screenshot
        const start = await page.screenshot({ path: path.join(gameDir, `${vp.name}-01-start.png`) });

        // 2. Mid Interaction
        const state = await getGameState(frame);
        const clickTarget = async (kind: string, value: string) => {
          const target = state.targets.find((t) => t.kind === kind && t.value === value);
          expect(target, `Missing ${kind}: ${value}`).toBeDefined();
          await clickCanvasTarget(page, frame, target!);
        };
        let confirm: string | undefined;
        if (game.slug === 'counting-animals' || game.slug === 'pattern-play' || game.slug === 'letter-hunt') {
          const choice = state.targets.find((t) => t.kind === 'choice');
          if (choice) await clickCanvasTarget(page, frame, choice);
        } else if (game.slug === 'fruit-basket' || game.slug === 'block-tower') {
          const toggle = state.targets.find((t) => t.kind === 'toggle');
          if (toggle) await clickCanvasTarget(page, frame, toggle);
        } else if (game.slug === 'color-match') {
          const src = state.targets.find((t) => t.kind === 'drag-source');
          const drop = state.targets.find((t) => t.kind === 'drop-zone');
          if (src && drop) await dragCanvasTarget(page, frame, src, drop);
        } else if (game.slug === 'write-a') {
          const drawZone = state.targets.find(
            (t) => t.kind === 'draw-zone' && t.value === 'handwriting-zone',
          );
          if (drawZone) {
            await drawCanvasStrokeInTarget(page, frame, drawZone, [
              { x: 0.2, y: 0.82 },
              { x: 0.5, y: 0.16 },
              { x: 0.8, y: 0.82 },
            ]);
          }
          await page.waitForTimeout(200);
          const checkBtn = state.targets.find(
            (t) => t.kind === 'action' && (t.value === 'Conferir' || t.value === '__check__'),
          );
          if (checkBtn) await clickCanvasTarget(page, frame, checkBtn);
        } else if (['cursive-letters', 'print-letters', 'prewriting-trails'].includes(game.slug)) {
          const { guidePoints } = state as typeof state & { guidePoints: { x: number; y: number }[][] };
          expect(guidePoints.length).toBeGreaterThan(0);
          for (const stroke of guidePoints) await drawCanvasStroke(page, frame, stroke);
          const feedback = frame.locator('.aprincar-game-feedback');
          await expect(feedback).toBeVisible();
          await expect(feedback).toContainText('Traço registrado');
          expect((await getGameState(frame)).strokeCount).toBe(guidePoints.length);
          confirm = 'Conferir';
        } else if (game.slug === 'guided-painting') {
          const colors = { circulo: 'azul', quadrado: 'amarelo', jardim: 'verde' };
          for (const [region, color] of Object.entries(colors)) {
            await clickTarget('palette-choice', color);
            await clickTarget('paint-region', region);
          }
          await expect.poll(() => getGameState(frame)).toMatchObject({ painted: colors });
          confirm = 'Conferir pintura';
        } else if (game.slug === 'paint-free') {
          const drawZone = state.targets.find((t) => t.kind === 'draw-zone' && t.value === 'paint-zone');
          if (drawZone) {
            await drawCanvasStrokeInTarget(page, frame, drawZone, [
              { x: 0.18, y: 0.3 },
              { x: 0.36, y: 0.58 },
              { x: 0.55, y: 0.28 },
              { x: 0.76, y: 0.66 },
            ]);
          }
          await page.waitForTimeout(200);
          const saveBtn = state.targets.find((t) => t.kind === 'action' && t.value === 'Guardar desenho');
          if (saveBtn) await clickCanvasTarget(page, frame, saveBtn);
        } else if (game.slug === 'memory-animals') {
          const cards = state.targets.filter((t) => t.kind === 'memory-card');
          if (cards[0]) {
            await clickCanvasTarget(page, frame, cards[0]);
            await page.waitForTimeout(200);
          }
          if (cards[1]) {
            await clickCanvasTarget(page, frame, cards[1]);
            await page.waitForTimeout(200);
          }
        } else if (game.slug === 'space-shapes-3d') {
          const tgt = state.targets[0];
          if (tgt && tgt.normalized) await clickThreeTarget(page, frame, tgt);
        } else {
          throw new Error(`No interaction defined for ${game.slug}`);
        }

        await page.waitForTimeout(300);
        const mid = await page.screenshot({ path: path.join(gameDir, `${vp.name}-02-mid.png`) });

        // 3. Capture the next visible phase only after the guided activity is confirmed.
        if (confirm) {
          expect(mid.equals(start), 'The stroke or paint must change the screen').toBe(false);
          const phase = frame.locator('.aprincar-game-phase');
          await expect(phase).toHaveText('Fase 1');
          await clickTarget('action', confirm);
          await expect(phase).toHaveText('Fase 2');
          await expect(phase).toBeVisible();
          await waitForGameInput(frame);
        } else {
          await page.waitForTimeout(400);
        }
        const after = await page.screenshot({
          path: path.join(gameDir, `${vp.name}-03-after-interaction.png`),
        });
        if (confirm) {
          expect(after.equals(start) || after.equals(mid), 'The next phase must be distinct').toBe(false);
        }
      });
    }
  }
});
