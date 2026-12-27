import { expect, test } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
  clickCanvasTarget,
  dragCanvasTarget,
} from './helpers';
test('pattern explains the repeating unit after errors', async ({ page }) => {
  test.setTimeout(120000);
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  for (let level = 1; level <= 9; level++) {
    await waitForGameInput(frame);
    const s = await getGameState(frame);
    expect(s.level).toBe(level);
    const geometry = await frame.evaluate(
      () =>
        (
          window.__APRINCAR_GAME_STATE__ as unknown as {
            patternGeometry: {
              startX: number;
              carWidth: number;
              gap: number;
              sequenceLength: number;
              positions: number[];
              missingIndex: number;
            };
          }
        ).patternGeometry,
    );
    const slot = s.targets.find((t) => t.kind === 'drop-zone')!;
    for (let index = 0; index < geometry.positions.length; index++) {
      if (index === geometry.missingIndex) continue;
      const center = geometry.positions[index]!;
      const wagonLeft = center - geometry.carWidth / 2;
      const wagonRight = center + geometry.carWidth / 2;
      expect(wagonRight <= slot.x! - slot.w! / 2 + 0.01 || wagonLeft >= slot.x! + slot.w! / 2 - 0.01).toBe(
        true,
      );
    }
    expect(slot.x! - slot.w! / 2).toBeGreaterThanOrEqual(0);
    expect(slot.x! + slot.w! / 2).toBeLessThanOrEqual(s.viewport!.width + 1);
    const hud = await frame.evaluate(() => ({
      footer: document.querySelector('.aprincar-game-feedback-area')!.getBoundingClientRect().top,
      canvas: document.querySelector('canvas')!.getBoundingClientRect().top,
      scale:
        document.querySelector('canvas')!.getBoundingClientRect().height /
        window.__APRINCAR_GAME_STATE__!.viewport!.height,
    }));
    for (const choice of s.targets.filter((t) => t.kind === 'choice')) {
      expect(hud.canvas + (choice.y! + choice.h! / 2) * hud.scale).toBeLessThanOrEqual(hud.footer + 1);
      expect(choice.x! - choice.w! / 2).toBeGreaterThanOrEqual(0);
      expect(choice.x! + choice.w! / 2).toBeLessThanOrEqual(s.viewport!.width + 1);
    }
    const correct = s.targets.find((t) => t.kind === 'choice' && t.value === s.challenge.answer)!;
    const wrong = s.targets.find((t) => t.kind === 'choice' && t.value !== s.challenge.answer)!;
    if (level === 1 || level === 5 || level === 9) {
      await expect(frame.locator('[data-pattern-unit]')).toHaveCount(0);
      for (let a = 1; a <= 2; a++) {
        await clickCanvasTarget(page, frame, wrong);
        await expect.poll(async () => (await getGameState(frame)).attempts).toBe(a);
        await waitForGameInput(frame);
        if (a === 1) await expect(frame.locator('[data-pattern-unit]')).toHaveCount(0);
      }
      const motif = s.challenge.motif as string[],
        sequence = s.challenge.sequence as string[];
      const bars = frame.locator('[data-pattern-unit]');
      await expect(bars).toHaveCount(Math.ceil(sequence.length / motif.length));
      await expect(frame.locator('[data-pattern-unit][data-complete="true"]')).toHaveCount(
        Math.floor(sequence.length / motif.length),
      );
      const bounds = await bars.evaluateAll((nodes) =>
        nodes.map((n) => ({
          x: n.getBoundingClientRect().left,
          right: n.getBoundingClientRect().right,
          w: n.getBoundingClientRect().width,
          style: getComputedStyle(n).borderTopStyle,
          pointer: getComputedStyle(n).pointerEvents,
        })),
      );
      expect(
        bounds.every((b) => b.w > 18 && b.pointer === 'none' && ['solid', 'dashed'].includes(b.style)),
      ).toBe(true);
      for (let i = 1; i < bounds.length; i++)
        expect(bounds[i]!.x).toBeGreaterThanOrEqual(bounds[i - 1]!.right);

      await expect(frame.locator('.aprincar-game-feedback')).toContainText('repete');
      await page.screenshot({ path: test.info().outputPath('motif-' + level + '.png'), scale: 'css' });
    }
    if (level === 5) await dragCanvasTarget(page, frame, correct, slot);
    else await clickCanvasTarget(page, frame, correct);
    if (level % 3 === 0) {
      const pause = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(pause).toBeVisible();
      await pause.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<
        Array<{
          skillId: string;
          result: string;
          assistance: string;
          independent: boolean;
          attempts: number;
          metadata?: { scaffold?: boolean };
        }>
      >((resolve, reject) => {
        const r = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  });
  const assisted = rows.filter(
    (r) =>
      r.result === 'success' &&
      r.assistance === 'hint' &&
      !r.independent &&
      r.attempts === 3 &&
      r.metadata?.scaffold,
  );
  expect(assisted.filter((r) => r.skillId === 'logic.patterns.ab')).toHaveLength(1);
  expect(assisted.filter((r) => r.skillId === 'logic.patterns.abc')).toHaveLength(2);
  expect(rows.filter((r) => r.result === 'success' && r.assistance === 'none' && r.independent)).toHaveLength(
    6,
  );
});
