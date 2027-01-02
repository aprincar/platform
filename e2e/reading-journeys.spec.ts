import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, openGame } from './helpers';
import { journeyEvidence, journeyProgress, simulateApproval, withoutApproval } from './journeys';

test.use({ serviceWorkers: 'block' });

const workshop = { id: 'aprincar.reading-workshop', title: 'Oficina de Leitura e Espaço' };
const lab = { id: 'aprincar.reading-lab', title: 'Laboratório de Leitura e Mídia' };
const press = (frame: Frame, name: string) => frame.getByRole('button', { name, exact: true }).click();
const walk = async (frame: Frame, steps: string) => {
  for (const step of steps.split(' ')) await press(frame, step);
};

for (const { id, title, age, outside } of [
  { ...workshop, age: 9, outside: [7, 11] },
  { ...lab, age: 12, outside: [10] },
]) {
  test(`${title} is absent without an approval and opens only for its ages`, async ({
    page,
    request,
  }, testInfo) => {
    await withoutApproval(id, page, request);
    await completeOnboarding(page, 'Fechado', age);
    const absent = async (target: Page, released: boolean) => {
      await target.goto('/discover');
      await expect(target.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(target.locator(`[data-game-id="${id}"]`)).toHaveCount(0);
      await target.goto('/play/' + id);
      await expect(target.locator('iframe')).toHaveCount(0);
      if (released) await expect(target.getByText('não está disponível para este perfil')).toBeVisible();
      else await expect(target.getByText(title)).toHaveCount(0);
    };
    await absent(page, false);
    for (const other of outside) {
      const context = await page.context().browser()!.newContext({ serviceWorkers: 'block' });
      const visitor = await context.newPage();
      await simulateApproval(id, visitor, request, testInfo);
      await completeOnboarding(visitor, 'Outra idade', other);
      await absent(visitor, true);
      await context.close();
    }
  });
}

test('a text answer is recorded, pointing at the sentence is not, and the mark returns later', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  await simulateApproval(workshop.id, page, request, testInfo);
  await completeOnboarding(page, 'Nove', 9);
  const { frame } = await openGame(page, workshop.id, workshop.title);
  await press(frame, 'As gotas da manhã');
  const status = frame.getByRole('status');
  await press(frame, 'Conferir');
  await expect(status).toHaveText('Escolha uma das respostas.');
  expect(await journeyEvidence(page, workshop.id)).toEqual([]);

  await press(frame, 'Com chuva forte');
  await press(frame, 'Conferir');
  await expect(status).toContainText('Procure a frase');
  // Checking the same answer twice is one attempt.
  await press(frame, 'Conferir');
  await press(frame, 'Sem nuvens e com pouco vento');
  await press(frame, 'Conferir');
  await expect(frame.getByRole('heading', { name: 'Que frase ajudou você?' })).toBeFocused();
  const row = { skillId: 'language.text.locate', metadata: { target: 'orvalho-noite' } };
  const expected = [
    { ...row, result: 'failure', attempts: 1, independent: true, assistance: 'none' },
    { ...row, result: 'success', attempts: 2, independent: false, assistance: 'hint' },
  ];
  await expect.poll(() => journeyEvidence(page, workshop.id)).toEqual(expected);
  const sentences = frame.getByRole('group', { name: 'Frases do texto' });
  await sentences.getByRole('button', { name: /^O ar tem vapor/ }).click();
  await expect(frame.getByText('Essa parte fala de outra coisa.', { exact: false })).toBeVisible();
  await sentences.getByRole('button', { name: /^Em noites sem nuvens/ }).click();
  await expect(frame.getByRole('heading', { name: 'Conte como pensou' })).toBeFocused();
  expect(await journeyEvidence(page, workshop.id)).toEqual(expected);

  // The last option left is reached by elimination: two misses, no success record.
  await press(frame, 'Próxima pergunta');
  await expect(frame.getByRole('heading', { name: 'De onde vem a água do orvalho?' })).toBeFocused();
  for (const answer of ['De uma chuva fraca', 'De dentro das folhas', 'Do vapor que está no ar']) {
    await press(frame, answer);
    await press(frame, 'Conferir');
  }
  await expect(frame.getByRole('heading', { name: 'Que frase ajudou você?' })).toBeVisible();
  await expect
    .poll(() => journeyProgress(page, workshop.id))
    .toEqual([
      { key: 'workshop-progress:v1', value: { version: 1, solved: ['orvalho-noite', 'orvalho-origem'] } },
    ]);
  const rows = await journeyEvidence(page, workshop.id);
  expect(rows.slice(2).map((item) => [item.result, item.attempts])).toEqual([
    ['failure', 1],
    ['failure', 2],
  ]);

  await page.goto('/discover');
  const again = await openGame(page, workshop.id, workshop.title);
  await expect(again.frame.getByRole('button', { name: /^As gotas da manhã/ })).toContainText(
    '2 de 3 respondidas',
  );
  await expect(again.frame.locator('.card small')).toHaveCount(1);
});

test('maps, notes, nets and a story work offline and with the keyboard', async ({
  page,
  request,
  context,
}, testInfo) => {
  test.setTimeout(120_000);
  await simulateApproval(workshop.id, page, request, testInfo);
  await completeOnboarding(page, 'Oito', 8);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator(`[data-game-id="${workshop.id}"]`);
  await card.getByRole('button', { name: /^Guardar / }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline', exact: true }).click();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
  await context.setOffline(true);
  try {
    const { frame } = await openGame(page, workshop.id, workshop.title);
    const status = frame.locator('.status').first();
    await press(frame, 'O recado do pátio');
    await walk(frame, 'Norte Norte Leste');
    await press(frame, 'Conferir');
    await expect(status).toContainText('ainda não acabou');
    await walk(frame, 'Leste Norte');
    await press(frame, 'Conferir');
    await expect(status).toContainText('Até o passo 4');
    await press(frame, 'Desfazer');
    await press(frame, 'Leste');
    await press(frame, 'Conferir');
    await expect(status).toContainText('do começo ao fim');

    await press(frame, 'Escolher outra atividade');
    await expect(frame.getByRole('button', { name: /^O recado do pátio/ })).toBeFocused();
    await press(frame, 'Até a biblioteca');
    const north = frame.getByRole('button', { name: 'Norte', exact: true });
    await north.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(frame.getByText('O mapa termina aqui.', { exact: false })).toBeVisible();
    // Around the south of the map, without the garden.
    for (const key of ['Right', 'Right', 'Right', 'Up', 'Up', 'Up']) await page.keyboard.press('Arrow' + key);
    await press(frame, 'Conferir');
    await expect(status).toContainText('precisa passar pelo jardim');
    await press(frame, 'Recomeçar');
    await expect(north).toBeFocused();
    for (const key of ['Right', 'Up', 'Right', 'Right', 'Up', 'Up']) await page.keyboard.press('Arrow' + key);
    await press(frame, 'Conferir');
    await expect(frame.getByRole('heading', { name: 'Seu caminho em passos' })).toBeVisible();
    await expect(frame.getByRole('listitem')).toHaveText([
      'Vá 1 casa para o leste.',
      'Vá 1 casa para o norte.',
      'Vá 2 casas para o leste.',
      'Vá 2 casas para o norte.',
    ]);
    await press(frame, 'Lugares');
    await expect(frame.getByText('Testem as três pistas', { exact: false })).toBeVisible();

    await press(frame, 'Todas as atividades');
    await press(frame, 'Complete a malha');
    // Given: C, G, H, I and M. R closes the cube; B leaves two faces on the same side.
    const face = (letter: string) =>
      frame.getByRole('button', { name: new RegExp('^' + letter + ', linha') });
    await face('H').click();
    await expect(frame.getByText('já faz parte da malha', { exact: false })).toBeVisible();
    await face('R').click();
    await press(frame, 'Conferir');
    const faces = frame.getByRole('group', { name: 'Faces da malha' });
    await faces.getByRole('button', { name: 'H', exact: true }).click();
    await expect(frame.getByText('C e H ficam lado a lado', { exact: false })).toBeVisible();
    await faces.getByRole('button', { name: 'M', exact: true }).click();
    await expect(frame.getByRole('heading', { name: 'Conte como pensou' })).toBeFocused();

    await press(frame, 'Todas as atividades');
    await press(frame, 'Uma história com um achado');
    await press(frame, 'Uma chave');
    await expect(frame.getByText('Lia encontrou uma chave', { exact: false })).toBeVisible();
    await expect(frame.locator('textarea, input')).toHaveCount(0);

    await expect
      .poll(async () =>
        (await journeyEvidence(page, workshop.id)).map(({ metadata, result, attempts }) => [
          (metadata as { target: string }).target,
          result,
          attempts,
        ]),
      )
      .toEqual([
        ['bilhete-patio', 'failure', 1],
        ['bilhete-patio', 'success', 2],
        ['trajeto-jardim', 'failure', 1],
        ['trajeto-jardim', 'success', 2],
        ['malha-cinco', 'success', 1],
      ]);
  } finally {
    await context.setOffline(false);
  }
});

test('the lab records the choice and never the explanation', async ({ page, request }, testInfo) => {
  await simulateApproval(lab.id, page, request, testInfo);
  await completeOnboarding(page, 'Treze', 13);
  const { frame } = await openGame(page, lab.id, lab.title);
  await press(frame, 'Ler dados, Nível 3');
  await expect(frame.getByRole('table', { name: 'Empréstimos por semana' })).toBeVisible();
  await press(frame, 'Subiu de quatro para seis empréstimos por dia aberto.');
  await press(frame, 'Conferir');
  await expect(frame.getByRole('heading', { name: 'Conte como pensou' })).toBeFocused();
  const expected = [
    {
      skillId: 'math.statistics.read-data',
      metadata: { target: 'dados-biblioteca-8' },
      result: 'success',
      attempts: 1,
      independent: true,
      assistance: 'none',
    },
  ];
  await expect.poll(() => journeyEvidence(page, lab.id)).toEqual(expected);
  const mark = frame.getByRole('button', { name: 'Calcula 20 ÷ 5 e 12 ÷ 2.' });
  await mark.click();
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  expect(await journeyEvidence(page, lab.id)).toEqual(expected);
  expect(JSON.stringify(await journeyProgress(page, lab.id))).not.toContain('Calcula');
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
] as const) {
  test(`both reading journeys fit ${width}x${height}`, async ({ page, request }, testInfo) => {
    test.setTimeout(120_000);
    for (const { id, title, age, screens } of [
      {
        ...workshop,
        age: 10,
        screens: [
          ['text', 'Biblioteca abre sala para ler em voz alta'],
          ['map', 'Até o farol'],
          ['net', 'Complete a escada'],
          ['story', 'Uma história com um achado'],
        ],
      },
      {
        ...lab,
        age: 14,
        screens: [
          ['sources', 'Comparar relatos, Nível 4'],
          ['data', 'Ler dados, Nível 4'],
        ],
      },
    ]) {
      const context = await page.context().browser()!.newContext({ serviceWorkers: 'block' });
      const own = await context.newPage();
      await simulateApproval(id, own, request, testInfo);
      await completeOnboarding(own, 'Tamanho', age);
      await own.setViewportSize({ width, height });
      const { frame } = await openGame(own, id, title);
      const fits = async (name: string) => {
        expect(
          await frame.evaluate(() => ({
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            small: [...document.querySelectorAll<HTMLElement>('button')]
              .filter((node) => {
                const box = node.getBoundingClientRect();
                return box.height < 48 || box.width < 44;
              })
              .map((node) => node.textContent),
            cut: [...document.querySelectorAll<HTMLElement>('button, .map small')]
              .filter((node) => node.scrollWidth > node.clientWidth + 1)
              .map((node) => node.textContent),
          })),
          name,
        ).toEqual({ overflow: 0, small: [], cut: [] });
        await own.screenshot({ path: testInfo.outputPath(name + '.png') });
      };
      await fits(age + '-home');
      for (const [name, card] of screens) {
        await press(frame, card!);
        await fits(name!);
        if (name === 'map') await walk(frame, 'Oeste Oeste Norte Norte Leste Oeste Norte');
        if (name === 'map') await fits('map-walk');
        if (name === 'sources') {
          await press(frame, 'O mural fez 18 pessoas novas visitarem a sala.');
          await press(frame, 'Conferir');
          await expect(frame.getByRole('status')).toBeInViewport();
          await fits('hint');
          await press(frame, 'Houve seis entradas por dia aberto em média nos dois meses.');
          await press(frame, 'Conferir');
          await expect(frame.getByRole('heading', { name: 'Conte como pensou' })).toBeInViewport();
          await fits('talk');
        }
        await press(frame, 'Todas as atividades');
      }
      await context.close();
    }
  });
}
