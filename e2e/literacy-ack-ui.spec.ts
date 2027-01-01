import { test, expect } from '@playwright/test';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// Build the real draft in an isolated temporary directory. The in-memory
// candidate fixture below never approves or writes a recording or catalog.
function makeDrafts() {
  const source = path.resolve('games/official');
  const temp = mkdtempSync(path.join(os.tmpdir(), 'aprincar-literacy-ui-'));
  try {
    for (const folder of ['src', 'scripts'])
      cpSync(path.join(source, folder), path.join(temp, folder), { recursive: true });
    mkdirSync(path.join(temp, 'content', 'literacy-recordings'), { recursive: true });
    const env = {
      ...process.env,
      APRINCAR_RECORDINGS_DIR: path.join(temp, 'content', 'literacy-recordings'),
    };
    execFileSync(process.execPath, [path.join(temp, 'scripts', 'build-literacy-preview.mjs')], {
      env,
      stdio: 'pipe',
    });
    return {
      word: readFileSync(path.join(temp, 'dist/internal-preview/word-builder/game.html'), 'utf8'),
      listening: readFileSync(path.join(temp, 'dist/internal-preview/syllable-listening/game.html'), 'utf8'),
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
const drafts = makeDrafts();
const draftHtml = drafts.word;
const candidateFixture = draftHtml.replace('data-assessment="false"', 'data-assessment="true"');
if (candidateFixture === draftHtml) throw new Error('Preview fixture missing draft marker');

type FixtureMode = 'pending' | 'retry' | 'old' | 'draft' | 'accept';

async function installFixtureSdk(page: import('@playwright/test').Page, mode: FixtureMode) {
  await page.addInitScript((scenario) => {
    const state: any = { calls: [], mode: scenario, resolve: null };
    (window as any).__literacyFixture = state;
    let sdk: unknown;
    Object.defineProperty(window, 'aprincar', {
      configurable: true,
      get() {
        return sdk;
      },
      set() {
        sdk = {
          session: { start: async () => ({ sessionId: 'fixture' }), abandon: async () => ({}) },
          capability: {
            request: async () => {
              if (state.mode === 'old') throw new Error('Capability not available');
              return { supported: true, version: 1 };
            },
          },
          evidence: {
            submit: async (payload: unknown, id: string) => {
              state.calls.push({ payload: structuredClone(payload), id });
              if (state.mode === 'pending')
                return new Promise((resolve) => {
                  state.resolve = resolve;
                });
              if (state.mode === 'retry' && state.calls.length <= 2)
                throw new Error('Game host request timed out');
              return { accepted: true };
            },
          },
        };
      },
    });
  }, mode);
}

async function openFixture(page: import('@playwright/test').Page, mode: FixtureMode, labels = ['MA', 'LA']) {
  await installFixtureSdk(page, mode);
  await page.route('**/literacy-fixture.html', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: mode === 'draft' ? draftHtml : candidateFixture,
    }),
  );
  await page.goto('http://127.0.0.1:4198/literacy-fixture.html');
  for (const label of labels) await page.getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
}

for (const viewport of [
  { width: 320, height: 720 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`candidate waits for acknowledgement at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await openFixture(page, 'pending');
    await expect(page.getByRole('status')).toContainText('Guardando');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expect(page.getByRole('button', { name: 'Próxima palavra' })).toHaveCount(0);
    await expect(page.getByText('Muito bem! Você montou a palavra.')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('pending.png'), fullPage: true });
    await page.evaluate(() => (window as any).__literacyFixture.resolve({ accepted: true }));
    await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Muito bem!');
    await page.screenshot({ path: testInfo.outputPath('confirmed.png'), fullPage: true });
  });
}

test('uncertain acknowledgement offers retry with the same request', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFixture(page, 'retry');
  await expect(page.getByRole('status')).toContainText('Não foi possível guardar');
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toHaveCount(0);
  const retry = page.getByRole('button', { name: 'Tentar guardar novamente' });
  await expect(retry).toBeFocused();
  const box = await retry.boundingBox();
  expect(box && box.width >= 44 && box.height >= 44).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('unconfirmed.png'), fullPage: true });
  await page.getByRole('button', { name: 'Tentar guardar novamente' }).click();
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
  const calls = await page.evaluate(() => (window as any).__literacyFixture.calls);
  expect(calls).toHaveLength(3);
  expect(calls[0].id).toBeTruthy();
  expect(calls.every((call: any) => call.id === calls[0].id)).toBe(true);
  expect(calls.every((call: any) => JSON.stringify(call.payload) === JSON.stringify(calls[0].payload))).toBe(
    true,
  );
});

test('old host remains neutral without submitting evidence', async ({ page }) => {
  await openFixture(page, 'old');
  await expect(page.getByRole('status')).toContainText('Não foi possível guardar');
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tentar guardar novamente' }).click();
  await expect(page.getByRole('status')).toContainText('Não foi possível guardar');
  expect(await page.evaluate(() => (window as any).__literacyFixture.calls.length)).toBe(0);
});

test('draft remains exploratory without emitting evidence', async ({ page }) => {
  await openFixture(page, 'draft');
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__literacyFixture.calls.length)).toBe(0);
});

test('an incorrect attempt and later assisted success both wait for acknowledgement', async ({ page }) => {
  await openFixture(page, 'accept', ['MA', 'MI']);
  await expect(page.getByRole('status')).toContainText('Experimente outra ordem');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByRole('button', { name: 'LA', exact: true }).click();
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
  const calls = await page.evaluate(() => (window as any).__literacyFixture.calls);
  expect(calls.map((call: any) => call.payload.result)).toEqual(['failure', 'success']);
  expect(calls[1].payload.attempts).toBe(2);
  expect(calls[1].payload.independent).toBe(false);
});

// Playback and clip status below are synthetic, in-memory fixtures. They do
// not approve or generate any recording and are never written to the build.
async function openListeningFixture(page: import('@playwright/test').Page, mode: FixtureMode) {
  await installFixtureSdk(page, mode);
  const raw = drafts.listening;
  const player = 'const player = createPedagogicalAudio(catalog.clips);';
  const challenge = 'const challenge = createAuditoryChallenge(items, target.id);';
  let html = raw.replace('data-assessment="false"', 'data-assessment="true"');
  html = html.replace(
    player,
    "const player = {play: async id => { catalog.clips[id].status = 'approved'; return {status:'played',clipId:id}; },stop(){},setMuted(){}};",
  );
  html = html.replace(challenge, challenge + ' window.__syntheticAnswer = target.label;');
  if (html === raw || html.includes(player) || !html.includes('window.__syntheticAnswer'))
    throw new Error('Synthetic listening fixture is incomplete');
  await page.route('**/listening-fixture.html', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: html }),
  );
  await page.goto('http://127.0.0.1:4198/listening-fixture.html');
  await page.getByRole('button', { name: 'Ouvir som' }).click();
}

test('listening candidate does not advance before acknowledgement', async ({ page }) => {
  await openListeningFixture(page, 'pending');
  const answer = await page.evaluate(() => (window as any).__syntheticAnswer as string);
  await page.getByRole('button', { name: answer, exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Guardando');
  await expect(page.getByRole('button', { name: 'Próximo som' })).toHaveCount(0);
  await page.evaluate(() => (window as any).__literacyFixture.resolve({ accepted: true }));
  await expect(page.getByRole('button', { name: 'Próximo som' })).toBeVisible();
});

test('listening permits distinct unsuccessful attempts and keeps later success assisted', async ({
  page,
}) => {
  await openListeningFixture(page, 'accept');
  const answer = await page.evaluate(() => (window as any).__syntheticAnswer as string);
  const options = await page.locator('#choices button').allTextContents();
  const wrong = options.filter((label) => label !== answer);
  expect(wrong.length).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: wrong[0], exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Escute mais uma vez');
  await page.getByRole('button', { name: 'Ouvir som' }).click();
  await page.getByRole('button', { name: wrong[1], exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Escute mais uma vez');
  await page.getByRole('button', { name: 'Ouvir som' }).click();
  await page.getByRole('button', { name: answer, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Próximo som' })).toBeVisible();
  const calls = await page.evaluate(() => (window as any).__literacyFixture.calls);
  expect(calls.map((call: any) => [call.payload.result, call.payload.attempts])).toEqual([
    ['failure', 1],
    ['failure', 2],
    ['success', 3],
  ]);
  expect(calls[2].payload.independent).toBe(false);
});

test('repeated practice remains usable without claiming a new record', async ({ page }) => {
  await openFixture(page, 'accept');
  await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
  for (const labels of [
    ['MO', 'LA'],
    ['MI', 'MO'],
    ['MA', 'MU', 'TE'],
    ['MA', 'LA'],
  ]) {
    await page.getByRole('button', { name: 'Próxima palavra' }).click();
    for (const label of labels) await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByRole('button', { name: 'Conferir', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Próxima palavra' })).toBeVisible();
  }
  await expect(page.getByRole('status')).toContainText('já tinha registro');
  const calls = await page.evaluate(() => (window as any).__literacyFixture.calls);
  expect(calls).toHaveLength(4);
});

for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
])
  test(`mute changes cannot bypass a pending listening acknowledgement at ${viewport.width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await openListeningFixture(page, 'pending');
    const answer = await page.evaluate(() => (window as any).__syntheticAnswer as string);
    const options = await page.locator('#choices button').allTextContents();
    await page.getByRole('button', { name: options.find((label) => label !== answer)!, exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Guardando');
    await page.getByRole('button', { name: 'Silenciar áudio' }).click();
    await expect(page.getByRole('button', { name: 'Ouvir som' })).toBeDisabled();
    await expect(page.getByRole('status')).toContainText('Guardando');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('muted-pending.png'), fullPage: true });
    await page.evaluate(() => (window as any).AprincarAudio.setMuted(true));
    await page.evaluate(() => (window as any).AprincarAudio.setMuted(false));
    await expect(page.getByRole('button', { name: 'Ouvir som' })).toBeDisabled();
    await page.evaluate(() => (window as any).__literacyFixture.resolve({ accepted: true }));
    await expect(page.getByRole('button', { name: 'Ouvir som' })).toBeEnabled();
    await expect(page.getByRole('status')).toContainText('Escute mais uma vez');
  });

test('mute changes retain a failed acknowledgement and retry', async ({ page }) => {
  await openListeningFixture(page, 'retry');
  const answer = await page.evaluate(() => (window as any).__syntheticAnswer as string);
  const options = await page.locator('#choices button').allTextContents();
  await page.getByRole('button', { name: options.find((label) => label !== answer)!, exact: true }).click();
  const retry = page.getByRole('button', { name: 'Tentar guardar novamente' });
  await expect(retry).toBeFocused();
  await page.getByRole('button', { name: 'Silenciar áudio' }).click();
  await expect(page.getByRole('status')).toContainText('Não foi possível guardar');
  await expect(page.getByRole('button', { name: 'Ouvir som' })).toBeDisabled();
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Ouvir som' })).toBeEnabled();
  const calls = await page.evaluate(() => (window as any).__literacyFixture.calls);
  expect(calls).toHaveLength(3);
  expect(calls.every((call: any) => call.id === calls[0].id)).toBe(true);
});

test('context assembly is private, reversible and keeps the answer hidden until success', async ({
  page,
  context,
}, info) => {
  await context.setOffline(true);
  await page.setContent(draftHtml);
  const panel = page.locator('#panel');
  await page.getByRole('button', { name: 'Jogar sem modelo' }).click();
  await expect(panel).toHaveAttribute('data-practice', 'literacy.word.assemble-context');
  await expect(page.locator('#word-model')).toHaveText('');
  await expect(page.locator('#word-picture')).toHaveAttribute('alt', '');
  // The shuffled pieces may happen to sit in order; nothing else may spell the word.
  const shown = await panel.evaluate((element) => {
    const copy = element.cloneNode(true) as HTMLElement;
    const pieces = copy.querySelector('#choices')!;
    const labels = [...pieces.querySelectorAll('button')].map((button) => button.textContent);
    pieces.remove();
    return { labels, rest: copy.outerHTML };
  });
  expect(shown.labels).toEqual(expect.arrayContaining(['MO', 'LA']));
  expect(shown.labels).not.toContain('MOLA');
  expect(shown.rest).not.toMatch(/mola/i);
  await expect(page.locator('#instruction')).toContainText('fio enrolado');
  for (const size of [
    { width: 320, height: 720 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const button of await panel.getByRole('button').all()) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
    }
    await page.screenshot({ path: info.outputPath('context-' + size.width + '.png'), fullPage: true });
  }
  const piece = (name: string) => page.getByRole('button', { name, exact: true });
  await piece('LA').click();
  await piece('MO').click();
  await piece('Conferir').click();
  await expect(page.locator('#word-model')).toHaveText('');
  await piece('Desfazer').click();
  await piece('Desfazer').click();
  await piece('MO').click();
  await piece('LA').click();
  await piece('Conferir').click();
  await expect(page.locator('#word-model')).toHaveText('MOLA');
  await expect(page.locator('#instruction')).toContainText('no papel');
  await piece('Próxima palavra').click();
  await expect(page.locator('#word-model')).toHaveText('');
  await piece('Usar modelo').click();
  await expect(panel).toHaveAttribute('data-practice', 'literacy.word.assemble-model');
  await expect(page.locator('#word-model')).toHaveText('MIMO');
});

test('context assembly is absent in the assessed candidate', async ({ page }) => {
  await page.setContent(candidateFixture);
  await expect(page.locator('#word-model')).toHaveText('MALA');
  await expect(page.getByRole('button', { name: 'Jogar sem modelo' })).toHaveCount(0);
});
