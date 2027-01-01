import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Frame, type Page, type TestInfo } from '@playwright/test';
import { completeOnboarding, openGame } from './helpers';

test.use({ serviceWorkers: 'block' });

const id = 'aprincar.math-workshop';
const title = 'Oficina de Matemática';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

// Serves the exact candidate as if its review had been approved. Nothing is
// written to the repository catalog, and the host still checks every hash.
async function simulateApproval(page: Page, request: APIRequestContext, testInfo: TestInfo) {
  const { buildJourney } = await import('../games/official/scripts/build-journeys.mjs');
  const { journeyGames } = await import('../games/official/src/config/journey-games.mjs');
  const game = journeyGames.find((item: { id: string }) => item.id === id)!;
  const directory = await buildJourney(game, testInfo.outputPath('candidate'));
  const html = readFileSync(join(directory, 'game.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  const base = '/extensions/' + game.slug;
  const registry = await (await request.get('/registry.json')).json();
  expect(registry.some((entry: { id: string }) => entry.id === id)).toBe(false);
  registry.push({
    id,
    version: manifest.version,
    trust: 'official',
    publisher: manifest.publisher,
    name: manifest.name,
    description: manifest.description,
    objective: { 'pt-BR': game.objective },
    skills: manifest.contributes.skills,
    secondarySkills: manifest.contributes.secondarySkills,
    ageGuidance: manifest.contributes.ageGuidance,
    manifestUrl: base + '/manifest.json',
    entryUrl: base + '/game.html',
    integrity: sha(html),
    manifestIntegrity: sha(JSON.stringify(manifest)),
    tags: manifest.contributes.interests,
    experience: manifest.experience,
  });
  await page.route('**/registry.json', (route) => route.fulfill({ json: registry }));
  await page.route('**' + base + '/game.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.route('**' + base + '/manifest.json', (route) => route.fulfill({ json: manifest }));
}

const evidence = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
      const request = db.transaction('evidence').objectStore('evidence').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows
      .filter((row) => row.gameId === 'aprincar.math-workshop')
      .sort((a, b) => String(a.occurredAt).localeCompare(String(b.occurredAt)))
      .map(({ skillId, result, attempts, independent, assistance, metadata }) => ({
        skillId,
        result,
        attempts,
        independent,
        assistance,
        metadata,
      }));
  });

test('without an approval the workshop is absent from discovery and from a direct link', async ({ page }) => {
  await completeOnboarding(page, 'Nove', 9);
  await page.goto('/discover');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator(`[data-game-id="${id}"]`)).toHaveCount(0);
  await page.goto('/play/' + id);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.getByText(title)).toHaveCount(0);
});

for (const age of [7, 11]) {
  test(`an approved workshop stays closed at age ${age}`, async ({ page, request }, testInfo) => {
    await simulateApproval(page, request, testInfo);
    await completeOnboarding(page, 'Perfil', age);
    await page.goto('/discover');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator(`[data-game-id="${id}"]`)).toHaveCount(0);
    await page.goto('/play/' + id);
    await expect(page.locator('iframe')).toHaveCount(0);
  });
}

test('a child corrects the path, solves it by keyboard and records each decision once', async ({
  page,
  request,
}, testInfo) => {
  await simulateApproval(page, request, testInfo);
  await completeOnboarding(page, 'Nove', 9);
  const { frame } = await openGame(page, id, title);

  await frame.getByRole('button', { name: 'Mudas na feira de ciências' }).click();
  await expect(frame.getByRole('heading', { level: 1 })).toBeFocused();
  const total = frame.getByLabel('Quantas mudas chegaram à feira?');
  await frame.getByRole('button', { name: 'Continuar' }).click();
  await expect(frame.getByRole('status')).toContainText('Preencha cada quantidade');
  expect(await evidence(page)).toEqual([]);

  await total.fill('72');
  await total.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Some as duas entregas');
  await total.fill('73');
  await expect(frame.getByRole('status')).toBeEmpty();
  await total.press('Enter');
  const answer = frame.getByLabel('Quantas mudas das duas turmas ficaram na feira?');
  await expect(answer).toBeFocused();
  await answer.fill('55');
  await answer.press('Enter');
  await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeFocused();

  const skillId = 'math.problem-solving.two-step';
  const row = { skillId, independent: false, assistance: 'hint', metadata: { target: 'mudas-1' } };
  const expected = [
    { ...row, result: 'failure', attempts: 1, independent: true, assistance: 'none' },
    { ...row, result: 'success', attempts: 2 },
  ];
  await expect.poll(() => evidence(page)).toEqual(expected);

  // The other path is for comparison and cannot inflate the record.
  await frame.getByRole('button', { name: 'Tentar outro caminho' }).click();
  const remaining = frame.getByLabel('Quantas mudas da primeira turma ficaram na feira?');
  await expect(remaining).toBeFocused();
  await remaining.fill('28');
  await remaining.press('Enter');
  await answer.fill('55');
  await frame.getByRole('button', { name: 'Conferir' }).click();
  await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeVisible();
  await frame.getByRole('button', { name: 'Escolher outra situação' }).click();
  const card = frame.getByRole('button', { name: /Mudas na feira de ciências/ });
  await expect(card).toBeFocused();
  await expect(card).toContainText('1 de 2 resolvidas');
  expect(await evidence(page)).toEqual(expected);
});

test('solved situations are remembered after leaving, only for that profile', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  await simulateApproval(page, request, testInfo);
  await completeOnboarding(page, 'Nove', 9);
  const solve = async (frame: Frame) => {
    await frame.getByRole('button', { name: 'Mudas na feira de ciências' }).click();
    await frame.getByLabel('Quantas mudas chegaram à feira?').fill('73');
    await frame.getByRole('button', { name: 'Continuar' }).click();
    await frame.getByLabel('Quantas mudas das duas turmas ficaram na feira?').fill('55');
    await frame.getByRole('button', { name: 'Conferir' }).click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeVisible();
  };
  const stored = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('aprincar');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const rows = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const all = db.transaction('gameState').objectStore('gameState').getAll();
        all.onsuccess = () => resolve(all.result);
        all.onerror = () => reject(all.error);
      });
      db.close();
      return rows
        .filter((row) => row.extensionId === 'aprincar.math-workshop')
        .map(({ key, value }) => ({ key, value }));
    });
  const saved = [{ key: 'workshop-progress:v1', value: { version: 1, solved: ['mudas-1'] } }];

  const first = await openGame(page, id, title);
  await solve(first.frame);
  await expect.poll(stored).toEqual(saved);

  await page.goto('/discover');
  const second = await openGame(page, id, title);
  const card = second.frame.getByRole('button', { name: /Mudas na feira de ciências/ });
  await expect(card).toContainText('1 de 2 resolvidas');
  await expect(second.frame.locator('.card small')).toHaveCount(1);
  // Solving it again on another visit is new practice, not a duplicate mark.
  await solve(second.frame);
  await expect.poll(async () => (await evidence(page)).length).toBe(2);
  expect(await stored()).toEqual(saved);

  // A sibling starts from zero.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open('aprincar');
      open.onsuccess = () => resolve(open.result);
    });
    await new Promise<void>((resolve, reject) => {
      const change = db.transaction('gameState', 'readwrite');
      const store = change.objectStore('gameState');
      const all = store.getAll();
      all.onsuccess = () => {
        for (const row of all.result) {
          if (row.extensionId !== 'aprincar.math-workshop') continue;
          store.delete(row.id);
          store.put({ ...row, id: row.id.replace(row.profileId, 'outro-perfil'), profileId: 'outro-perfil' });
        }
      };
      change.oncomplete = () => resolve();
      change.onerror = () => reject(change.error);
    });
    db.close();
  });
  await page.goto('/discover');
  const other = await openGame(page, id, title);
  await expect(other.frame.getByRole('button', { name: 'Fita de um metro' })).toBeVisible();
  await expect(other.frame.locator('.card small')).toHaveCount(0);
});

test('a prepared workshop opens and records practice offline', async ({
  page,
  request,
  context,
}, testInfo) => {
  await simulateApproval(page, request, testInfo);
  await completeOnboarding(page, 'Dez', 10);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator(`[data-game-id="${id}"]`);
  await card.getByRole('button', { name: 'Biblioteca', exact: true }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline', exact: true }).click();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
  await context.setOffline(true);
  try {
    const { frame } = await openGame(page, id, title);
    await frame.getByRole('button', { name: 'Fita de um metro' }).click();
    await frame.getByRole('button', { name: 'Usar uma fração equivalente' }).click();
    for (const [label, value] of [
      ['Numerador de partida', '3'],
      ['Denominador de partida', '4'],
      ['Numerador final', '6'],
      ['Denominador final', '8'],
    ] as const)
      await frame.getByLabel(label).fill(value);
    await frame.getByRole('button', { name: 'Conferir' }).click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeVisible();
    await expect
      .poll(() => evidence(page))
      .toEqual([
        {
          skillId: 'math.fractions.number-line',
          result: 'success',
          attempts: 1,
          independent: true,
          assistance: 'none',
          metadata: { target: 'reta-fracao' },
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
  test(`the workshop fits ${width}x${height} with reachable controls`, async ({
    page,
    request,
  }, testInfo) => {
    await simulateApproval(page, request, testInfo);
    await completeOnboarding(page, 'Nove', 9);
    await page.setViewportSize({ width, height });
    const { frame } = await openGame(page, id, title);
    const measure = () =>
      frame.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll<HTMLElement>('button, input, summary')]
          .filter((node) => node.getBoundingClientRect().height < 48)
          .map((node) => node.textContent),
      }));
    expect(await measure()).toEqual({ overflow: 0, small: [] });
    await page.screenshot({ path: testInfo.outputPath('home.png') });

    await frame.getByRole('button', { name: 'Marcas na ciclovia' }).click();
    await expect(frame.getByRole('img', { name: /^Reta de/ })).toBeVisible();
    const sets = (
      await frame.getByRole('group', { name: 'Números da situação' }).getByRole('button').all()
    ).map((button) => button.boundingBox());
    const [left, right] = await Promise.all(sets);
    expect(right!.y).toBe(left!.y);
    expect(right!.x).toBeGreaterThanOrEqual(left!.x + left!.width);
    expect(await measure()).toEqual({ overflow: 0, small: [] });
    await page.screenshot({ path: testInfo.outputPath('activity.png') });

    await frame
      .getByRole('button', { name: 'Todas as situações' })
      .or(frame.locator('.back'))
      .first()
      .click();
    await frame.getByRole('button', { name: 'Cartões na feira' }).click();
    await frame.getByRole('button', { name: 'Somar os grupos' }).click();
    await frame.getByLabel('Cartões na cesta 1').fill('3');
    for (let i = 2; i <= 7; i++) await frame.getByLabel('Cartões na cesta ' + i).fill('4');
    await frame.getByLabel('Resultado final').fill('31');
    await frame.getByRole('button', { name: 'Conferir' }).click();
    await expect(frame.getByRole('status')).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('hint.png') });
    await frame.getByLabel('Cartões na cesta 1').fill('4');
    await frame.getByRole('button', { name: 'Conferir' }).click();
    await expect(frame.getByRole('heading', { name: 'Compare os caminhos' })).toBeInViewport({ ratio: 1 });
    await expect(frame.getByRole('status')).toBeInViewport({ ratio: 1 });
    expect(await measure()).toEqual({ overflow: 0, small: [] });
    await page.screenshot({ path: testInfo.outputPath('compare.png') });
  });
}
