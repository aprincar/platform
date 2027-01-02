import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  clickCanvasTarget,
  completeOnboarding,
  confirmAdult,
  getGameState,
  openGame,
  waitForGameInput,
} from '../../e2e/helpers';

const aDir = process.env.APRINCAR_RELEASE_A_DIR;
const bDir = process.env.APRINCAR_RELEASE_B_DIR;
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
test.use({ baseURL: 'http://127.0.0.1:4213' });

test('real A→B→A releases preserve progress and do not resurrect a removed download', async ({
  page,
  context,
}) => {
  test.skip(
    !aDir || !bDir,
    'Provide APRINCAR_RELEASE_A_DIR and APRINCAR_RELEASE_B_DIR pointing to two real App builds.',
  );
  test.setTimeout(240000);
  const roots = [resolve(aDir!), resolve(bDir!)];
  const registries = await Promise.all(
    roots.map(async (root) => JSON.parse(await readFile(join(root, 'registry.json'), 'utf8'))),
  );
  const a = registries[0].find((entry: { id: string }) => entry.id === 'aprincar.counting-animals');
  const b = registries[1].find((entry: { id: string }) => entry.id === 'aprincar.counting-animals');
  expect(a.version).not.toBe(b.version);
  for (const [root, entry] of [
    [roots[0], a],
    [roots[1], b],
  ] as const) {
    expect(hash(await readFile(join(root, entry.entryUrl)))).toBe(entry.integrity);
    const manifest = JSON.parse(await readFile(join(root, entry.manifestUrl), 'utf8'));
    expect(hash(Buffer.from(JSON.stringify(manifest)))).toBe(entry.manifestIntegrity);
  }
  const swHashes = await Promise.all(roots.map(async (root) => hash(await readFile(join(root, 'sw.js')))));
  expect(swHashes[0]).not.toBe(swHashes[1]);
  const shellHashes = await Promise.all(
    roots.map(async (root) => hash(await readFile(join(root, 'index.html')))),
  );
  expect(shellHashes[0]).not.toBe(shellHashes[1]);
  let active = 0;
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url!, 'http://127.0.0.1').pathname);
    const relative = normalize(pathname).replace(/^[/\\]+/, '');
    if (relative.startsWith('..')) {
      response.writeHead(400).end();
      return;
    }
    const filename = extname(relative) ? relative : 'index.html';
    try {
      const body = await readFile(join(roots[active]!, filename));
      response.writeHead(200, {
        'content-type': mime[extname(filename)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolveServer) => server.listen(4213, '127.0.0.1', resolveServer));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('missing local address');
  const origin = `http://127.0.0.1:${address.port}`;
  async function stored(page: Page) {
    return page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolveDb, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolveDb(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const read = (name: string) =>
          new Promise<any[]>((resolveRows, reject) => {
            const request = db.transaction(name, 'readonly').objectStore(name).getAll();
            request.onsuccess = () => resolveRows(request.result);
            request.onerror = () => reject(request.error);
          });
        return {
          evidence: await read('evidence'),
          rewards: await read('rewards'),
          cache: await read('extensionCache'),
          settings: await read('settings'),
          profiles: await read('profiles'),
          gameState: await read('gameState'),
        };
      } finally {
        db.close();
      }
    });
  }
  async function assertCachedShell(index: number) {
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const response = await caches.match('/index.html', { ignoreSearch: true });
            if (!response) return '';
            const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
            return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join(
              '',
            );
          }),
        { timeout: 30000 },
      )
      .toBe(shellHashes[index]);
  }
  let second: Page;
  async function switchTo(index: number) {
    await page.evaluate(() => {
      (window as any).__migrationController = navigator.serviceWorker.controller;
    });
    await second.evaluate(() => {
      (window as any).__migrationController = navigator.serviceWorker.controller;
    });
    active = index;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (!registration) throw new Error('service worker registration unavailable at root scope');
      await registration.update();
    });
    await expect
      .poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting)), {
        timeout: 30000,
      })
      .toBe(true);
    expect(
      await page.evaluate(() => navigator.serviceWorker.controller === (window as any).__migrationController),
    ).toBe(true);
    expect(
      await second.evaluate(
        () => navigator.serviceWorker.controller === (window as any).__migrationController,
      ),
    ).toBe(true);
    const notice = page.getByRole('region', { name: 'Atualização do Aprincar' });
    await expect(notice).toBeVisible({ timeout: 30000 });
    await Promise.all([
      page.waitForEvent('load'),
      notice.getByRole('button', { name: 'Atualizar agora' }).click(),
    ]);
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
      .toBe('activated');
    await expect
      .poll(
        () =>
          second.evaluate(() => navigator.serviceWorker.controller !== (window as any).__migrationController),
        { timeout: 30000 },
      )
      .toBe(true);
    await expect
      .poll(() => second.evaluate(() => navigator.serviceWorker.controller?.state))
      .toBe('activated');
    expect(await second.evaluate(() => (window as any).__migrationSentinel)).toBe('tab-not-reloaded');
    await assertCachedShell(index);
  }
  try {
    await page.goto(origin);
    await completeOnboarding(page, 'Migração', 5);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await assertCachedShell(0);
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    for (const id of ['aprincar.counting-animals', 'aprincar.color-match']) {
      const card = page.locator(`[data-game-id="${id}"]`);
      await card.getByRole('button', { name: /^(Biblioteca|Guardar) ?/ }).click();
      await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
      await expect(card.getByText('Offline pronto')).toBeVisible();
    }
    const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'choice' && target.value === state.challenge.answer)!,
    );
    await expect.poll(async () => (await getGameState(frame)).level, { timeout: 20000 }).toBe(2);
    await page.getByRole('button', { name: 'Sair do jogo' }).click();
    const exit = page.getByRole('dialog');
    if (await exit.isVisible())
      await exit.getByRole('button', { name: 'Sair e voltar', exact: true }).click();
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    await page.getByRole('link', { name: /Área do responsável/ }).click();
    await confirmAdult(page);
    await page.getByRole('link', { name: /Gerenciador Offline/ }).click();
    if (await page.getByLabel('PIN do responsável').isVisible()) await confirmAdult(page);
    const removedRow = page.getByRole('row').filter({ hasText: 'Mundo das Cores' });
    await removedRow.getByRole('button', { name: 'Remover download' }).click();
    await expect(removedRow.getByRole('button', { name: 'Baixar offline' })).toBeVisible();
    const initial = await stored(page);
    const events = initial.evidence.filter((row) => row.gameId === a.id);
    const rewards = initial.rewards.filter((row) => row.gameId === a.id);
    const progress = initial.gameState.filter(
      (row) => row.extensionId === a.id && row.key === 'round-progress:v1',
    );
    expect(initial.profiles).toHaveLength(1);
    expect(progress).toHaveLength(1);
    expect(progress[0].value).toEqual({ nextLevel: 2 });
    expect(events).toHaveLength(1);
    expect(rewards).toHaveLength(1);
    expect(rewards[0].evidenceId).toBe(events[0].id);
    expect(
      initial.settings.find((row) => row.key === 'offlineDownloadIntentV1:aprincar.color-match')?.value,
    ).toBe(false);
    expect(initial.cache.filter((row) => row.manifest.id === 'aprincar.color-match')).toHaveLength(0);
    expect(initial.cache.some((row) => row.manifest.id === a.id && row.manifest.version === a.version)).toBe(
      true,
    );
    // The update notice is intentionally suppressed on the protected adult route.
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    second = await context.newPage();
    await second.goto(`${origin}/discover`);
    await expect.poll(() => second.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await second.evaluate(() => {
      (window as any).__migrationSentinel = 'tab-not-reloaded';
    });
    await switchTo(1);
    await page.reload(); // The registry uses stale-while-revalidate; load after revalidation.
    await expect(page).toHaveURL(origin + '/discover');
    await expect(page.getByRole('heading', { name: 'Jogos educativos' })).toBeVisible();
    const countCard = page.locator(`[data-game-id="${a.id}"]`);
    await expect(countCard.getByText('Offline pronto')).toBeVisible({ timeout: 30000 });
    await expect
      .poll(
        async () =>
          (await stored(page)).cache.some(
            (row) => row.manifest.id === b.id && row.manifest.version === b.version,
          ),
        { timeout: 30000 },
      )
      .toBe(true);
    const afterB = await stored(page);
    expect(afterB.evidence.filter((row) => row.gameId === a.id)).toEqual(events);
    expect(afterB.rewards.filter((row) => row.gameId === a.id)).toEqual(rewards);
    expect(afterB.profiles).toEqual(initial.profiles);
    expect(
      afterB.gameState.filter((row) => row.extensionId === a.id && row.key === 'round-progress:v1'),
    ).toEqual(progress);
    const cachedB = afterB.cache.find(
      (row) => row.manifest.id === b.id && row.manifest.version === b.version,
    );
    expect(hash(Buffer.from(cachedB.html))).toBe(b.integrity);
    expect(hash(Buffer.from(JSON.stringify(cachedB.manifest)))).toBe(b.manifestIntegrity);
    expect(afterB.cache.filter((row) => row.manifest.id === 'aprincar.color-match')).toHaveLength(0);
    expect(
      afterB.settings.find((row) => row.key === 'offlineDownloadIntentV1:aprincar.color-match')?.value,
    ).toBe(false);
    await switchTo(0);
    await page.reload();
    const afterA = await stored(page);
    expect(afterA.evidence.filter((row) => row.gameId === a.id)).toEqual(events);
    expect(afterA.rewards.filter((row) => row.gameId === a.id)).toEqual(rewards);
    expect(afterA.profiles).toEqual(initial.profiles);
    expect(
      afterA.gameState.filter((row) => row.extensionId === a.id && row.key === 'round-progress:v1'),
    ).toEqual(progress);
    const cachedA = afterA.cache.find(
      (row) => row.manifest.id === a.id && row.manifest.version === a.version,
    );
    expect(hash(Buffer.from(cachedA.html))).toBe(a.integrity);
    expect(hash(Buffer.from(JSON.stringify(cachedA.manifest)))).toBe(a.manifestIntegrity);
    expect(afterA.cache.filter((row) => row.manifest.id === 'aprincar.color-match')).toHaveLength(0);
    expect(
      afterA.settings.find((row) => row.key === 'offlineDownloadIntentV1:aprincar.color-match')?.value,
    ).toBe(false);
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    await page.getByRole('link', { name: /Área do responsável/ }).click();
    await expect(
      page
        .getByLabel('PIN do responsável')
        .or(page.getByRole('link', { name: /Gerenciador Offline/ }))
        .first(),
    ).toBeVisible();
    if (await page.getByLabel('PIN do responsável').isVisible()) await confirmAdult(page);
    await page.getByRole('link', { name: /Gerenciador Offline/ }).click();
    if (await page.getByLabel('PIN do responsável').isVisible()) await confirmAdult(page);
    await expect(page.getByRole('row').filter({ hasText: 'Conte os Bichos' })).toContainText(`v${a.version}`);
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'Mundo das Cores' })
        .getByRole('button', { name: 'Baixar offline' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    await context.setOffline(true);
    await page.reload();
    const reopened = await openGame(page, a.id, 'Conte os Bichos');
    await waitForGameInput(reopened.frame);
    expect((await getGameState(reopened.frame)).level).toBe(2);
  } finally {
    await context.setOffline(false);
    await new Promise<void>((resolveServer, reject) =>
      server.close((error) => (error ? reject(error) : resolveServer())),
    );
  }
});
