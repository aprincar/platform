import { expect, test } from '@playwright/test';
import { completeOnboarding, openGame } from './helpers';
import { journeyEvidence, journeyProgress, simulateApproval, withoutApproval } from './journeys';

test.use({ serviceWorkers: 'block' });

const id = 'aprincar.math-lab';
const title = 'Laboratório de Matemática e Lógica';

test('without an approval the lab is absent from discovery and from a direct link', async ({
  page,
  request,
}) => {
  await withoutApproval(id, page, request);
  await completeOnboarding(page, 'Doze', 12);
  await page.goto('/discover');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator(`[data-game-id="${id}"]`)).toHaveCount(0);
  await page.goto('/play/' + id);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.getByText(title)).toHaveCount(0);
});

test('an approved lab stays closed at age 10', async ({ page, request }, testInfo) => {
  await simulateApproval(id, page, request, testInfo);
  await completeOnboarding(page, 'Dez', 10);
  await page.goto('/discover');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator(`[data-game-id="${id}"]`)).toHaveCount(0);
  await page.goto('/play/' + id);
  await expect(page.locator('iframe')).toHaveCount(0);
});

for (const age of [11, 14]) {
  test(`at age ${age} a method is corrected, recorded once and remembered`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    await simulateApproval(id, page, request, testInfo);
    await completeOnboarding(page, 'Perfil', age);
    const { frame } = await openGame(page, id, title);
    await frame.getByRole('button', { name: 'Equação, Nível 2' }).click();
    await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Equação, nível 2');
    await expect(frame.getByText('3 × x + 5 = 38')).toBeVisible();

    const check = frame.getByRole('button', { name: 'Conferir', exact: true });
    await check.click();
    await expect(frame.getByRole('status')).toContainText('Confira os campos numéricos');
    expect(await journeyEvidence(page, id)).toEqual([]);

    await frame.getByLabel('Qual é o resultado após retirar o termo adicionado?').fill('33');
    const x = frame.getByLabel('Qual valor de x você encontrou?');
    await x.fill('12');
    await x.press('Enter');
    await expect(frame.getByRole('status')).toContainText('Retire o termo adicionado');
    await x.fill('11');
    await x.press('Enter');
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeFocused();

    const row = { skillId: 'math.algebra.linear-equation', metadata: { target: 'igualdade-7' } };
    const expected = [
      { ...row, result: 'failure', attempts: 1, independent: true, assistance: 'none' },
      { ...row, result: 'success', attempts: 2, independent: false, assistance: 'hint' },
    ];
    await expect.poll(() => journeyEvidence(page, id)).toEqual(expected);
    // The other method compares and cannot inflate the record.
    await frame.getByRole('button', { name: 'Tentar outro caminho' }).click();
    await frame.getByLabel('Qual valor de x você quer conferir?').fill('11');
    await frame.getByLabel('Quanto vale o lado esquerdo ao substituir x?').fill('38');
    await check.click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeVisible();
    expect(await journeyEvidence(page, id)).toEqual(expected);
    await expect
      .poll(() => journeyProgress(page, id))
      .toEqual([{ key: 'workshop-progress:v1', value: { version: 1, solved: ['igualdade-7'] } }]);

    await page.goto('/discover');
    const again = await openGame(page, id, title);
    await expect(again.frame.getByRole('button', { name: /Equação, Nível 2/ })).toContainText(
      '1 de 3 resolvidas',
    );
    await expect(again.frame.locator('.card small')).toHaveCount(1);
  });
}

test('a prepared lab opens and records practice offline', async ({ page, request, context }, testInfo) => {
  await simulateApproval(id, page, request, testInfo);
  await completeOnboarding(page, 'Treze', 13);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator(`[data-game-id="${id}"]`);
  await card.getByRole('button', { name: /^Guardar / }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline', exact: true }).click();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
  await context.setOffline(true);
  try {
    const { frame } = await openGame(page, id, title);
    await frame.getByRole('button', { name: 'Programa no papel, Nível 1' }).click();
    await frame.getByLabel('Quantas casas você ganha por repetição?').fill('3');
    await frame.getByLabel('Quantas casas ganha no total?').fill('9');
    await frame.getByLabel('Resultado final').fill('11');
    await frame.getByRole('button', { name: 'Conferir', exact: true }).click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeVisible();
    await expect
      .poll(() => journeyEvidence(page, id))
      .toEqual([
        {
          skillId: 'computing.loops.trace',
          result: 'success',
          attempts: 1,
          independent: true,
          assistance: 'none',
          metadata: { target: 'programa-6' },
        },
      ]);
  } finally {
    await context.setOffline(false);
  }
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
] as const) {
  test(`the lab fits ${width}x${height} with reachable controls`, async ({ page, request }, testInfo) => {
    await simulateApproval(id, page, request, testInfo);
    await completeOnboarding(page, 'Onze', 11);
    await page.setViewportSize({ width, height });
    const { frame } = await openGame(page, id, title);
    const fits = async () =>
      expect(
        await frame.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          small: [...document.querySelectorAll<HTMLElement>('button, input, summary')]
            .filter((node) => node.getBoundingClientRect().height < 48)
            .map((node) => node.textContent),
        })),
      ).toEqual({ overflow: 0, small: [] });
    await fits();
    await page.screenshot({ path: testInfo.outputPath('home.png') });

    await frame.getByRole('button', { name: 'Estruturas em malha, Nível 4' }).click();
    await expect(frame.getByRole('img', { name: /^Painel com 5 linhas e 6 colunas/ })).toBeVisible();
    const sets = frame.getByRole('group', { name: 'Números da situação' }).getByRole('button');
    await expect(sets).toHaveCount(3);
    const boxes = await Promise.all((await sets.all()).map((button) => button.boundingBox()));
    expect(new Set(boxes.map((box) => box!.y)).size).toBe(1);
    await fits();
    await page.screenshot({ path: testInfo.outputPath('activity.png') });

    await frame.getByRole('button', { name: 'Unir quadrados' }).click();
    await frame.getByLabel('Quantas peças em quadrados separados?').fill('120');
    await frame.getByLabel(/^Quantas peças deixam de ser necessárias/).fill('48');
    await frame.getByLabel('Resultado final').fill('71');
    await frame.getByRole('button', { name: 'Conferir', exact: true }).click();
    await expect(frame.getByRole('status')).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('hint.png') });
    // 6 × 6 horizontal and 7 × 5 vertical pieces.
    await frame.getByLabel(/^Quantas peças deixam de ser necessárias/).fill('49');
    await frame.getByLabel('Resultado final').fill('71');
    await frame.getByRole('button', { name: 'Conferir', exact: true }).click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeInViewport({ ratio: 1 });
    await fits();
    await page.screenshot({ path: testInfo.outputPath('compare.png') });
  });
}
