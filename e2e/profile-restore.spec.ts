import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, confirmAdult, getGameState, openGame, waitForGameInput } from './helpers';
import { exportData } from './profile-backup';

test.use({ serviceWorkers: 'block' });

const choose = async (page: Page, content: string) =>
  page.getByLabel('Arquivo da cópia dos dados').setInputFiles({
    name: 'copia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content),
  });

test('a family moves real progress to another browser without touching who is there', async ({
  page,
  browser,
}) => {
  await completeOnboarding(page, 'Sofia', 5);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const { challenge, level } = await getGameState(frame);
  await frame
    .getByRole('button', { name: new RegExp(`(^|\\D)${challenge.answer}(\\D|$)`) })
    .last()
    .press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByLabel('Limite diário (minutos)').fill('45');
  await page.getByRole('button', { name: 'Salvar limite' }).click();
  await expect(page.getByText('Limite salvo.')).toBeVisible();
  await page.goto('/settings');
  await confirmAdult(page);
  const original = await exportData(page);
  expect(original.evidence.length).toBeGreaterThan(0);
  expect(original.dailyLimits).toHaveLength(1);

  const context = await browser.newContext({ serviceWorkers: 'block' });
  const other = await context.newPage();
  await completeOnboarding(other, 'Davi', 6);
  await other.goto('/settings');
  await confirmAdult(other);
  const before = await exportData(other);

  await choose(other, '{"schemaVersion":1,"profiles":[');
  await expect(other.getByRole('alert')).toContainText('Nada foi alterado');
  const altered = structuredClone(original);
  altered.evidence.at(-1).result = 'mastered';
  await choose(other, JSON.stringify(altered));
  await expect(other.getByRole('alert')).toContainText('Nada foi alterado');
  const strip = ({ exportedAt, ...data }: Record<string, unknown>) => data;
  expect(strip(await exportData(other))).toEqual(strip(before));

  await choose(other, JSON.stringify(original));
  await expect(other.getByText('Restaurado: Sofia.')).toBeVisible();
  const merged = await exportData(other);
  const sofia = original.profiles[0].id;
  for (const table of [
    'library',
    'evidence',
    'skillStates',
    'rewards',
    'gameState',
    'sessions',
    'missionHistory',
  ])
    expect(merged[table].filter((row: { profileId: string }) => row.profileId === sofia)).toEqual(
      original[table],
    );
  expect(merged.dailyLimits).toEqual(expect.arrayContaining(original.dailyLimits));
  expect(merged.profiles).toEqual(expect.arrayContaining([...original.profiles, ...before.profiles]));

  // Restoring again changes nothing and the restored child can play.
  await choose(other, JSON.stringify(original));
  await expect(other.getByText('Já estava neste navegador e não mudou: Sofia.')).toBeVisible();
  expect(strip(await exportData(other))).toEqual(strip(merged));
  await other.goto('/');
  await other.getByRole('button', { name: /Menu de perfis/ }).click();
  await other.getByRole('menuitem', { name: 'Sofia' }).click();
  await confirmAdult(other);
  await other.getByRole('button', { name: 'Confirmar troca' }).click();
  // Leaving the page before the switch is saved would keep the other child.
  await expect(other.getByRole('button', { name: /Menu de perfis/ })).toContainText('Sofia');
  await other.goto('/progress');
  await expect(
    other.locator('.approved-progress-row').filter({ hasText: 'Números e Quantidades' }),
  ).toContainText('1 tentativa');
  await context.close();
});

test('choosing the file on a phone, which hides the page, does not lock the adult out', async ({ page }) => {
  await completeOnboarding(page, 'Davi', 6);
  await page.goto('/settings');
  await confirmAdult(page);
  const copy = await exportData(page);
  copy.profiles[0] = { ...copy.profiles[0], id: 'outra-crianca', name: 'Sofia' };
  const visibility = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  const empty = Object.fromEntries(
    Object.entries(copy).map(([name, value]) => [
      name,
      Array.isArray(value) && name !== 'profiles' ? [] : value,
    ]),
  );
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Restaurar/ }).click();
  const picker = await chooser;
  await visibility('hidden');
  await visibility('visible');
  await picker.setFiles({
    name: 'copia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(empty)),
  });
  await expect(page.getByText('Restaurado: Sofia.')).toBeVisible();
  // Any other time the page is hidden, the gate still locks.
  await visibility('hidden');
  await visibility('visible');
  await expect(page.getByRole('button', { name: /Restaurar/ })).toHaveCount(0);
});
