import { test, expect } from '@playwright/test';
import { instructionReviewRows } from '../games/official/scripts/instruction-inventory.mjs';
import {
  clickCanvasTarget,
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

const games = [
  'block-tower',
  'color-match',
  'counting-animals',
  'cursive-letters',
  'fruit-basket',
  'guided-painting',
  'letter-hunt',
  'memory-animals',
  'paint-free',
  'pattern-play',
  'prewriting-trails',
  'print-letters',
  'write-a',
];

test('all embedded Phaser games use a single readable instruction and progress panel', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 650 });
  await completeOnboarding(page, 'Teste');
  for (const slug of games) {
    // The synthetic profile is adjusted per game: cursive is eligible from
    // age six; the other games in this matrix admit the default age five.
    await page.evaluate(
      async (age) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('aprincar');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction('profiles', 'readwrite');
          const cursor = transaction.objectStore('profiles').openCursor();
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (row) row.update({ ...row.value, age });
          };
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
        db.close();
      },
      slug === 'cursive-letters' ? 6 : 5,
    );
    if (slug === 'cursive-letters') await allowCursivePractice(page);
    await page.goto('/play/aprincar.' + slug);
    const iframe = page.locator('iframe');
    await expect(iframe).toBeVisible();
    const frame = await (await iframe.elementHandle())!.contentFrame();
    expect(frame).toBeTruthy();
    await expect.poll(() => frame!.evaluate(() => Boolean(window.__APRINCAR_GAME_STATE__))).toBe(true);
    await waitForGameInput(frame!);
    const hud = frame!.getByRole('region', { name: 'Instruções da partida' });
    await expect(hud).toHaveCount(1);
    const replay = hud.getByRole('button', { name: 'Ouvir desafio', exact: true });
    await expect(replay).toBeVisible();
    const replayBounds = (await replay.boundingBox())!;
    const phaseBounds = (await hud.locator('.aprincar-game-phase').boundingBox())!;
    const starsBounds = (await hud.locator('.aprincar-game-stars').boundingBox())!;
    expect(replayBounds.height).toBeGreaterThanOrEqual(44);
    expect(replayBounds.x).toBeGreaterThanOrEqual(phaseBounds.x + phaseBounds.width);
    expect(replayBounds.x + replayBounds.width).toBeLessThanOrEqual(starsBounds.x);
    const prompt = hud.locator('.aprincar-game-prompt');
    await expect(prompt).not.toBeEmpty();
    const visiblePrompt = await prompt.innerText();
    expect(instructionReviewRows().some((row) => row.slug === slug && row.text === visiblePrompt)).toBe(true);
    const bounds = (await prompt.boundingBox())!;
    const view = (await iframe.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(view.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(view.x + view.width + 1);
    expect(await prompt.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    expect(await hud.locator('.aprincar-game-phase').innerText()).toMatch(/Fase 1|Estúdio Livre/);
    expect(await hud.locator('.aprincar-game-stars').innerText()).toMatch(/0/);
    if (slug === 'color-match') {
      await expect(hud.locator('.aprincar-game-feedback')).toHaveText(
        'Toque na peça e depois no destino, ou arraste.',
      );
    } else {
      await expect(hud.locator('.aprincar-game-feedback')).toBeEmpty();
    }
  }
});

test('the child sees immediate encouraging feedback for wrong and correct answers', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const wrong = state.targets.find((t) => t.kind === 'choice' && t.value !== state.challenge.answer)!;
  const right = state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!;
  const feedback = frame.locator('.aprincar-game-feedback');
  await clickCanvasTarget(page, frame, wrong);
  await expect(feedback).toHaveText('Tente outra vez!');
  await waitForGameInput(frame);
  await clickCanvasTarget(page, frame, right);
  await expect(feedback).toHaveText('Muito bem!');
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
  await expect(frame.locator('.aprincar-game-phase')).toHaveText('Fase 2');
  await expect(feedback).toBeEmpty();
});
