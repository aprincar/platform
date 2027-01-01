import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const themes = [
  ['light', 'Claro'],
  ['dark', 'Escuro'],
  ['contrast', 'Alto contraste'],
] as const;
const childPages = [
  '/',
  '/discover',
  '/worlds',
  '/world/quantities',
  '/progress',
  '/profile',
  '/library',
  '/missions',
  '/endereco-que-nao-existe',
];
const adultPages = ['/settings', '/parent', '/parent/offline', '/parent/skills/math.counting.1-10'];

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: any }).axe;
    const result = await axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      resultTypes: ['violations'],
      iframes: false,
    });
    return result.violations.flatMap((rule: any) =>
      rule.nodes.map((node: any) => {
        const data = node.any[0]?.data;
        const detail = data?.contrastRatio
          ? ` ${data.contrastRatio} ${data.fgColor} em ${data.bgColor} ${data.fontSize}`
          : '';
        return `${rule.id}: ${node.target.join(' ')}${detail}`;
      }),
    ) as string[];
  });
}

/** A child's finger needs 44 px. Links inside a sentence are the only exception. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, summary, [role="menuitem"]')]
      .filter((node) => node.checkVisibility({ visibilityProperty: true }) && !node.closest('p'))
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 1 && (box.width < 43.5 || box.height < 43.5))
      .map(
        ({ node, box }) =>
          `${node.className} "${(node.ariaLabel ?? node.textContent)!.trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`,
      ),
  );

/** Ten hours played today, more than any limit. */
async function spendTheDay(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['settings', 'sessions'], 'readwrite');
      const selected = tx.objectStore('settings').get('selectedProfile');
      selected.onsuccess = () => {
        const profileId = selected.result.value;
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        tx.objectStore('settings').put({ key: `dailyLimit:${profileId}`, value: 1 });
        tx.objectStore('sessions').put({
          id: 'spent',
          profileId,
          extensionId: 'aprincar.counting-animals',
          startedAt: start.toISOString(),
          endedAt: new Date().toISOString(),
          durationSeconds: 36_000,
          source: 'host',
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

/** Saved practice, so the progress pages show real rows instead of an empty state. */
async function practise(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['settings', 'skillStates'], 'readwrite');
      const selected = tx.objectStore('settings').get('selectedProfile');
      selected.onsuccess = () => {
        for (const [skillId, state] of [
          ['math.counting.1-10', 'comfortable'],
          ['math.addition.concrete', 'exploring'],
          ['literacy.letter.recognition', 'developing'],
        ])
          tx.objectStore('skillStates').put({
            evaluationVersion: 3,
            profileId: selected.result.value,
            skillId,
            state,
            confidence: 0.6,
            evidenceCount: 4,
            independentSuccesses: 3,
            assistedSuccesses: 0,
            failures: 1,
            contextCount: 1,
            updatedAt: new Date().toISOString(),
          });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

for (const [theme, label] of themes)
  for (const [size, viewport] of [
    ['celular', { width: 390, height: 844 }],
    ['computador', { width: 1280, height: 800 }],
  ] as const)
    test(`páginas do App no tema ${label} em ${size} atendem ao WCAG AA automatizável`, async ({
      page,
    }, info) => {
      test.setTimeout(120_000);
      await page.setViewportSize(viewport);
      await completeOnboarding(page, 'Teste', 5);
      await practise(page);
      await page.goto('/settings');
      await confirmAdult(page);
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
      for (const path of [...childPages, ...adultPages]) {
        await page.goto(path);
        if (adultPages.includes(path)) await confirmAdult(page);
        // An empty page has no violations either.
        await expect(page.locator('h1').first()).toBeVisible();
        await expect(page).toHaveTitle(/.+ \| Aprincar$/);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        await page.waitForTimeout(300);
        await page.screenshot({
          path: info.outputPath(`${path.replaceAll('/', '_')}.png`),
          fullPage: true,
        });
        expect.soft(await violations(page), `${theme} ${path}`).toEqual([]);
        if (size === 'celular' && theme === 'light' && childPages.includes(path))
          expect.soft(await smallTargets(page), `alvos ${path}`).toEqual([]);
      }
      // The frame around a game, its help, and the screen shown when the time ends.
      await page.goto('/play/aprincar.counting-animals');
      await expect(page.locator('iframe')).toBeVisible({ timeout: 30_000 });
      await page.screenshot({ path: info.outputPath('jogo.png') });
      expect.soft(await violations(page), `${theme} jogo`).toEqual([]);
      await page.getByRole('button', { name: 'Como brincar' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(300);
      expect.soft(await violations(page), `${theme} ajuda`).toEqual([]);
      await spendTheDay(page);
      await page.reload();
      await expect(page.getByText('Você já brincou bastante hoje.')).toBeVisible({ timeout: 30_000 });
      await page.screenshot({ path: info.outputPath('limite.png') });
      expect.soft(await violations(page), `${theme} limite`).toEqual([]);
    });

for (const [size, viewport] of [
  ['celular', { width: 390, height: 844 }],
  ['computador', { width: 1280, height: 800 }],
] as const)
  test(`o primeiro acesso em ${size} atende ao WCAG AA automatizável`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const next = page.getByRole('button', { name: 'Continuar' });
    await page.getByLabel('Nome ou apelido').fill('Teste');
    for (let step = 1; step <= 5; step++) {
      await expect(page.locator('main')).toHaveAttribute('data-step', String(step - 1));
      if (step === 2) await page.getByRole('button', { name: '5 anos' }).click();
      if (step === 3 || step === 4) {
        const chosen = page.locator('.onboarding-choice[aria-pressed="true"]');
        const before = await chosen.count();
        await page.locator('.onboarding-choice[aria-pressed="false"]').first().click();
        await expect(chosen).toHaveCount(before + 1);
      }
      await page.screenshot({ path: info.outputPath(`passo-${step}.png`), fullPage: true });
      expect.soft(await violations(page), `passo ${step}`).toEqual([]);
      if (step < 5) await next.click();
    }
  });
