import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('comparison teaches one-to-one matching after two errors and records assisted attempts', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  const badges = frame.locator('[data-comparison-pair]');
  for (let level = 1; level <= 9; level++) {
    await waitForGameInput(frame);
    const s = await getGameState(frame);
    expect(s.level).toBe(level);
    await expect(badges).toHaveCount(0);
    if (level <= 6) {
      await frame.getByRole('button', { name: 'Resposta: ' + s.challenge.answer, exact: true }).focus();
      await page.keyboard.press('Enter');
    } else {
      const groups = s.challenge.groups as { count: number }[];
      const buttons = frame.getByRole('group', { name: /Compare os grupos/ }).getByRole('button');
      const answer = ['left', 'right', 'equal'].indexOf(String(s.challenge.answer));
      const wrong = (answer + 1) % 3;
      if (level !== 8) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          // Native keyboard and pointer activate the same semantic choice.
          await buttons.nth(wrong).focus();
          await page.keyboard.press('Space');
          await expect.poll(async () => (await getGameState(frame)).attempts).toBe(attempt);
          await waitForGameInput(frame);
          if (attempt === 1) {
            await expect(badges).toHaveCount(0);
            await expect(frame.locator('.aprincar-game-feedback')).toContainText('Conte os bichos');
          }
        }
        const pairs = Math.min(groups[0]!.count, groups[1]!.count);
        const extra = Math.abs(groups[0]!.count - groups[1]!.count);
        await expect(badges).toHaveCount(groups[0]!.count + groups[1]!.count);
        for (let n = 1; n <= pairs; n++) {
          await expect(frame.locator('[data-comparison-pair="' + n + '"]')).toHaveCount(2);
        }
        await expect(frame.locator('[data-comparison-pair="extra"]')).toHaveCount(extra);
        // Rendered badges sit inside their corresponding group, not over other choices.
        const positions = await frame.evaluate(() => {
          const buttons = [
            ...document.querySelectorAll<HTMLButtonElement>(
              '[role=group][aria-label*="Compare os grupos"] button',
            ),
          ];
          return [...document.querySelectorAll<HTMLElement>('[data-comparison-pair]')].map((el) => {
            const b = el.getBoundingClientRect();
            const g = buttons[Number(el.dataset.comparisonGroup)]!.getBoundingClientRect();
            return (
              b.width >= 14 &&
              b.height >= 14 &&
              b.left >= g.left &&
              b.right <= g.right &&
              b.top >= g.top &&
              b.bottom <= g.bottom &&
              getComputedStyle(el).pointerEvents === 'none'
            );
          });
        });
        expect(positions.every(Boolean)).toBe(true);
        await expect(frame.locator('.aprincar-game-feedback')).toContainText('pares');
        await page.screenshot({ path: test.info().outputPath('pares-' + level + '.png'), scale: 'css' });
      }
      if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await buttons.nth(answer).tap();
      else {
        await buttons.nth(answer).focus();
        await page.keyboard.press('Enter');
      }
      await expect(frame.locator('.aprincar-game-feedback')).toContainText(
        level === 9 ? 'iguais' : s.challenge.relation === 'more' ? 'mais que' : 'menos que',
      );
    }
    if (level % 3 === 0) {
      const choice = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(choice).toBeVisible();
      expect((await getGameState(frame)).level).toBe(level);
      await choice.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(level);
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
          metadata?: { scaffold?: boolean; retry?: boolean; visualCueShown?: boolean };
        }>
      >((resolve, reject) => {
        const q = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        q.onsuccess = () => resolve(q.result);
        q.onerror = () => reject(q.error);
      });
    } finally {
      db.close();
    }
  });
  const compared = rows.filter((row) => row.skillId === 'math.compare.quantities');
  expect(compared.every((r) => r.metadata?.retry === r.attempts > 1)).toBe(true);
  expect(compared.every((r) => r.metadata?.visualCueShown === (r.assistance === 'hint'))).toBe(true);
  expect(
    compared.filter((r) => r.result === 'failure' && r.assistance === 'none' && r.independent),
  ).toHaveLength(2);
  expect(
    compared.filter((r) => r.result === 'failure' && r.assistance === 'guided' && !r.independent),
  ).toHaveLength(2);
  expect(
    compared.filter(
      (r) =>
        r.result === 'success' &&
        r.assistance === 'hint' &&
        !r.independent &&
        r.attempts === 3 &&
        r.metadata?.scaffold === true,
    ),
  ).toHaveLength(2);
  expect(
    compared.filter(
      (r) => r.result === 'success' && r.assistance === 'none' && r.independent && r.attempts === 1,
    ),
  ).toHaveLength(1);
});
