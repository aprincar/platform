import { test, expect, type Locator } from '@playwright/test';
import { allowCursivePractice, completeOnboarding, openGame, waitForGameInput } from '../../e2e/helpers';
import { hubURL } from './playwright.config';

const games = [
  ['counting-animals', 'Conte os Bichos'],
  ['fruit-basket', 'Cesta de Frutas'],
  ['block-tower', 'Torre de Blocos'],
  ['color-match', 'Mundo das Cores'],
  ['pattern-play', 'Trem dos Padrões'],
  ['letter-hunt', 'Caça às Letras'],
  ['write-a', 'Ateliê de Letras'],
  ['cursive-letters', 'Oficina de Cursiva'],
  ['print-letters', 'Letras de Forma'],
  ['prewriting-trails', 'Caminhos da Escrita'],
  ['guided-painting', 'Pintura por Cores'],
  ['paint-free', 'Pintura Livre'],
  ['memory-animals', 'Memória dos Bichos'],
  ['space-shapes-3d', 'Formas no Espaço 3D'],
] as const;

const sizes = [
  [320, 568],
  [390, 844],
  [430, 932],
  [568, 320],
  [844, 390],
  [768, 1024],
  [820, 1180],
  [1280, 800],
  [1440, 900],
] as const;

for (const [width, height] of sizes) {
  test.describe(`${width}x${height}`, () => {
    const mobile = width < 1000;
    test.use({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });

    for (const [slug, title] of games) {
      test(slug, async ({ page, context, baseURL }, info) => {
        const errors: string[] = [];
        const origins = new Set([baseURL, hubURL]);
        const requests = new Map<string, number>();
        context.on('request', (request) => {
          const { origin, protocol } = new URL(request.url());
          if (protocol === 'blob:' || protocol === 'data:') return;
          requests.set(origin, (requests.get(origin) ?? 0) + 1);
          if (!origins.has(origin)) errors.push('Unexpected request origin ' + origin);
        });
        page.on('websocket', (socket) => errors.push('Unexpected socket ' + new URL(socket.url()).origin));
        page.on('pageerror', (error) => errors.push(error.message));
        const act = async (element: Locator) => {
          if (mobile) await element.tap();
          else {
            await element.focus();
            await expect(element).toBeFocused();
            await page.keyboard.press('Enter');
          }
        };
        const capture = async (name: string) => {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: info.outputPath(name + '.png') });
          expect
            .soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name)
            .toBeLessThanOrEqual(0);
        };
        const counting = slug === 'counting-animals';
        if (counting) {
          await page.goto(hubURL);
          const appLink = page.locator('.hub-actions a').first();
          await expect(appLink).toBeVisible();
          await expect(appLink).toHaveAttribute('href', /\/app\/play\//);
          await capture('hub');
          // Preview serves the sibling App on a separate local origin.
          await page.goto('/');
          await expect(page.getByLabel('Nome ou apelido')).toBeVisible();
          await capture('onboarding');
        }
        await completeOnboarding(page, 'Exemplo', slug === 'cursive-letters' ? 6 : 5);
        if (counting) {
          await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
          await capture('home');
          await act(page.getByRole('link', { name: 'Jogos', exact: true }));
          await expect(page.locator('[data-game-id="aprincar.counting-animals"]')).toBeVisible();
          await capture('catalog');
        }
        if (slug === 'cursive-letters') await allowCursivePractice(page);
        const { frame, iframe } = await openGame(page, 'aprincar.' + slug, title);
        await waitForGameInput(frame);
        const exit = page.getByRole('button', { name: 'Sair do jogo' });
        await expect(exit).toBeInViewport({ ratio: 1 });
        await expect(iframe).toBeInViewport({ ratio: 1 });
        await capture(slug);
        expect
          .soft(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth), slug)
          .toBeLessThanOrEqual(0);
        if (counting) {
          const animal = frame.getByRole('button', { name: 'Contar bicho', exact: true }).first();
          await animal.focus();
          await page.keyboard.press('Space');
          await expect(animal).toHaveAttribute('aria-pressed', 'true');
          await expect(frame.getByRole('status')).toContainText('Bichos contados: 1');
          await capture('counted');
        }
        await act(exit);
        const confirm = page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar' });
        await expect(confirm).toBeInViewport({ ratio: 1 });
        if (counting) await capture('dialog');
        await act(confirm);
        await expect(iframe).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeFocused();
        await info.attach('origins', {
          body: JSON.stringify(Object.fromEntries(requests)),
          contentType: 'application/json',
        });
        expect(requests.has(baseURL!)).toBe(true);
        if (counting) expect(requests.has(hubURL)).toBe(true);
        expect(errors).toEqual([]);
      });
    }
  });
}
