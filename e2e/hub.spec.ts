import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';

const hubPort = Number(process.env.APRINCAR_E2E_HUB_PORT ?? 4174);

test('public Hub links to sibling App and never localhost', async ({ page }) => {
  await page.goto(`http://localhost:${hubPort}/`);
  const link = page.locator('.hub-actions a').first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toBeTruthy();
  const target = new URL(href!, 'https://aprincar.invalid');
  expect(target.hostname.replace(/^\[|\]$/g, '')).not.toMatch(/^(?:localhost|127(?:\.\d{1,3}){3}|::1)$/i);
  expect(href).toMatch(/\/app\/play\//);
});

test('the Hub speaks Portuguese, explains an empty search and passes the automatic checks', async ({
  page,
}) => {
  await page.goto(`http://localhost:${hubPort}/`);
  const cards = page.locator('.hub-card');
  await expect(cards.first()).toBeVisible();
  const text = (await cards.allInnerTexts()).join(' ').toLowerCase();
  for (const word of ['counting', 'math', 'letters', 'colors', '2–', '3–']) expect(text).not.toContain(word);
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
  const violations = await page.evaluate(async () => {
    const result = await (window as unknown as { axe: any }).axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    });
    return result.violations.flatMap((rule: any) =>
      rule.nodes.map((node: any) => `${rule.id}: ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`),
    );
  });
  expect([...new Set(violations)]).toEqual([]);
  await page.getByLabel('Buscar jogos').fill('contagem');
  await expect(cards.first()).toBeVisible();
  await page.getByLabel('Buscar jogos').fill('zzzz');
  await expect(page.getByText('Nenhum jogo encontrado.')).toBeVisible();
});
