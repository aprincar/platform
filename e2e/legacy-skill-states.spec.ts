import { test, expect } from '@playwright/test';
import path from 'node:path';
import { completeOnboarding, confirmAdult } from './helpers';

test('v2 consolidated aggregate is presented as practice without changing saved data', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const before = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { value: profileId } = await db.settings.get('selectedProfile');
    const state = {
      evaluationVersion: 2,
      profileId,
      skillId: 'math.counting.1-10',
      state: 'consolidated',
      confidence: 0.99,
      evidenceCount: 6,
      independentSuccesses: 6,
      assistedSuccesses: 0,
      failures: 0,
      contextCount: 3,
      updatedAt: new Date().toISOString(),
    };
    await db.skillStates.put(state);
    return state;
  }, process.cwd());
  await page.goto('/parent/skills/math.counting.1-10');
  await confirmAdult(page);
  await expect(page.getByText('Há registros sem detalhes suficientes para avaliação.')).toBeVisible();
  await expect(page.getByText('Indicador interno de consistência:', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Voltar ao painel' }).click();
  await expect(page.getByText('0 consolidadas · 0 praticando')).toBeVisible();
  const stored = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { value: profileId } = await db.settings.get('selectedProfile');
    return db.skillStates.get([profileId, 'math.counting.1-10']);
  }, process.cwd());
  expect(stored).toEqual(before);
});

test('legacy derived states cannot assert independent mastery and remain unchanged in IndexedDB', async ({
  page,
}, testInfo) => {
  const screenshot = (name: string) =>
    process.env.LEGACY_SHOT_DIR ? path.join(process.env.LEGACY_SHOT_DIR, name) : testInfo.outputPath(name);
  await completeOnboarding(page, 'Teste');
  const before = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { value: profileId } = await db.settings.get('selectedProfile');
    const skillId = 'math.counting.1-10';
    const now = new Date().toISOString();
    const state = {
      profileId,
      skillId,
      state: 'consolidated',
      confidence: 0.99,
      evidenceCount: 6,
      independentSuccesses: 6,
      assistedSuccesses: 0,
      failures: 0,
      contextCount: 3,
      updatedAt: now,
    };
    await db.skillStates.put(state);
    const evidence = Array.from({ length: 6 }, (_, index) => ({
      id: `old-${index}`,
      profileId,
      skillId,
      gameId: `old-game-${index % 3}`,
      sessionId: `old-session-${index}`,
      result: 'success',
      independent: true,
      assistance: 'none',
      difficulty: 0.5,
      confidence: 0.9,
      attempts: 1,
      trust: 'official',
      occurredAt: now,
    }));
    await db.evidence.bulkPut(evidence);
    return { state, evidence };
  }, process.cwd());
  await page.goto('/parent/skills/math.counting.1-10');
  await confirmAdult(page);
  await expect(page.getByText('Há registros sem detalhes suficientes para avaliação.')).toBeVisible();
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [820, 1180],
    [844, 390],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: 'Voltar ao painel' })).toBeVisible();
    await page.screenshot({
      path: screenshot(`detail-${width}.png`),
      fullPage: true,
    });
  }
  await expect(page.getByText('Acertou sem ajuda')).toHaveCount(0);
  await expect(page.getByText('Acertou com apoio')).toHaveCount(0);
  await expect(page.getByText('Acertou', { exact: true })).toHaveCount(6);
  await expect(page.getByText('Indicador interno de consistência:', { exact: false })).toHaveCount(0);
  const after = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { value: profileId } = await db.settings.get('selectedProfile');
    return {
      state: await db.skillStates.get([profileId, 'math.counting.1-10']),
      evidence: await db.evidence.where('profileId').equals(profileId).toArray(),
    };
  }, process.cwd());
  expect(after).toEqual(before);
  await page.getByRole('button', { name: 'Voltar ao painel' }).click();
  await expect(page.getByText('0 consolidadas · 0 praticando')).toBeVisible();
  for (const [width, height] of [
    [320, 720],
    [820, 1180],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: screenshot(`parent-${width}.png`), fullPage: true });
  }
  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Seu progresso' })).toBeVisible();
  await expect(page.getByText('Há registros sem detalhes suficientes para avaliação')).toBeVisible();
  for (const [width, height] of [
    [320, 720],
    [820, 1180],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: screenshot(`progress-${width}.png`), fullPage: true });
  }
});

test('one right answer shows words and counts to the adult, never a bar or a percentage', async ({
  page,
}) => {
  await completeOnboarding(page, 'Nina', 5);
  await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { value: profileId } = await db.settings.get('selectedProfile');
    await db.skillStates.put({
      profileId,
      skillId: 'math.counting.1-10',
      evaluationVersion: 3,
      state: 'exploring',
      confidence: 0.85,
      evidenceCount: 1,
      independentSuccesses: 1,
      assistedSuccesses: 0,
      failures: 0,
      contextCount: 1,
      updatedAt: new Date().toISOString(),
    });
  }, process.cwd());
  await page.goto('/parent');
  await confirmAdult(page);
  await expect(page.getByText('1 evidência · 1 contexto').first()).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByText(/\d+\s?%/)).toHaveCount(0);
  await page.goto('/parent/skills/math.counting.1-10');
  await confirmAdult(page);
  await expect(page.getByText('1 contexto observado')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByText(/\d+\s?%/)).toHaveCount(0);
});

test('a new event does not turn legacy first-attempt guesses into proficiency', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'legacy-mixed-profile';
    const gameId = 'aprincar.counting-animals';
    const skillId = 'math.counting.1-10';
    const now = new Date().toISOString();
    await db.profiles.put({ id: profileId, name: 'Teste', avatar: '⭐', age: 5, createdAt: now });
    const old = Array.from({ length: 6 }, (_, index) => ({
      id: `mixed-old-${index}`,
      profileId,
      skillId,
      gameId: `old-game-${index % 3}`,
      sessionId: `old-session-${index}`,
      result: 'success',
      independent: true,
      assistance: 'none',
      difficulty: 0.5,
      confidence: 0.9,
      attempts: 1,
      trust: 'official',
      occurredAt: now,
    }));
    await db.evidence.bulkPut(old);
    const service = createGameServices(profileId, gameId, 'official');
    const manifest = { id: gameId, contributes: { skills: [skillId] }, permissions: [] };
    await service.handle({ type: 'session.start' }, manifest);
    await service.handle(
      {
        type: 'evidence.submit',
        requestId: 'new-attempt',
        payload: {
          skillId,
          result: 'success',
          independent: true,
          assistance: 'none',
          attempts: 1,
          confidence: 0.9,
          difficulty: 0.5,
        },
      },
      manifest,
    );
    const state = await db.skillStates.get([profileId, skillId]);
    const events = await db.evidence.where('[profileId+skillId]').equals([profileId, skillId]).toArray();
    await service.finish();
    return { state, old, events };
  }, process.cwd());
  expect(result.state.state).toBe('exploring');
  expect(result.state.independentSuccesses).toBe(1);
  expect(result.state.hasUnscoredEvidence).toBe(true);
  expect(result.events.filter((event: { id: string }) => event.id.startsWith('mixed-old-'))).toEqual(
    result.old,
  );
  expect(result.events).toHaveLength(7);
});
