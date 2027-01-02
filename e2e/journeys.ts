import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

// Serves the exact candidate as if its review had been approved. Nothing is
// written to the repository catalog, and the host still checks every hash.
export async function simulateApproval(
  id: string,
  page: Page,
  request: APIRequestContext,
  testInfo: TestInfo,
) {
  const { buildJourney } = await import('../games/official/scripts/build-journeys.mjs');
  const { journeyGames } = await import('../games/official/src/config/journey-games.mjs');
  const game = journeyGames.find((item: { id: string }) => item.id === id)!;
  const directory = await buildJourney(game, testInfo.outputPath('candidate'));
  const html = readFileSync(join(directory, 'game.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  const base = '/extensions/' + game.slug;
  // Once the real sheet is signed, the catalog already lists it. Use this candidate in its place.
  const published = (await (await request.get('/registry.json')).json()) as Array<{ id: string }>;
  const registry: Array<Record<string, unknown>> = published.filter((entry) => entry.id !== id);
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

/** The catalog before any sheet is signed, whatever has been approved since. */
export async function withoutReleases(page: Page) {
  const { games } = await import('../games/official/src/config/games.mjs');
  const ids = new Set(games.map((game: { id: string }) => game.id));
  await page.context().route('**/registry.json', async (route) => {
    const response = await route.fetch();
    const entries = (await response.json()) as Array<{ id: string }>;
    await route.fulfill({ response, json: entries.filter((entry) => ids.has(entry.id)) });
  });
  await page
    .context()
    .route('**/guided.json', (route) => route.fulfill({ json: { version: 1, collections: [] } }));
}

/** A journey is published if, and only if, its signed sheet exists. The page then receives the catalog without it. */
export async function withoutApproval(id: string, page: Page, request: APIRequestContext) {
  const sheet = `games/official/content/journey-releases/${id.replace('aprincar.', '')}.json`;
  const published = (await (await request.get('/registry.json')).json()) as Array<{ id: string }>;
  expect(published.some((entry) => entry.id === id)).toBe(existsSync(sheet));
  await withoutReleases(page);
}

export const journeyEvidence = (page: Page, id: string) =>
  page.evaluate(async (gameId) => {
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
      .filter((row) => row.gameId === gameId)
      .sort((a, b) => String(a.occurredAt).localeCompare(String(b.occurredAt)))
      .map(({ skillId, result, attempts, independent, assistance, metadata }) => ({
        skillId,
        result,
        attempts,
        independent,
        assistance,
        metadata,
      }));
  }, id);

/** What the journey saved for later visits. */
export const journeyProgress = (page: Page, id: string) =>
  page.evaluate(async (gameId) => {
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
    return rows.filter((row) => row.extensionId === gameId).map(({ key, value }) => ({ key, value }));
  }, id);
