import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';
import { mergeChildCatalog } from '../packages/extension-registry/src/index';
import { isAgeEligible } from '../packages/learning-engine/src/index';

test('all eligible games and actions remain reachable after catalog navigation and filtering', async ({
  page,
  request,
}, info) => {
  const registry = await (await request.get('/registry.json')).json();
  const expected = mergeChildCatalog(registry, [])
    .filter((entry) => isAgeEligible(entry, 5))
    .map((entry) => entry.id);
  expect(expected.length).toBeGreaterThan(4);
  await completeOnboarding(page, 'Teste', 5);
  const catalogLog = await page.evaluateHandle(() => {
    const phases: Array<{ busy: string | null; ids: (string | null)[] }> = [];
    const watch = new MutationObserver(() => {
      const region = document.querySelector('.approved-game-list');
      if (!region) return;
      const busy = region.getAttribute('aria-busy');
      const ids = [...region.querySelectorAll('[data-game-id]')].map((el) => el.getAttribute('data-game-id'));
      if (phases.at(-1)?.ids.length !== ids.length) phases.push({ busy, ids });
      if (ids.length && busy !== 'true') watch.disconnect();
    });
    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-busy'],
    });
    return phases;
  });
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const region = page.getByRole('region', { name: 'Jogos encontrados' });
  const cards = region.locator('[data-game-id]');
  await expect(cards).toHaveCount(expected.length);
  const ids = () => cards.evaluateAll((elements) => elements.map((el) => el.getAttribute('data-game-id')));
  expect(await ids()).toEqual(expected);
  for (const action of ['Jogar', 'Abrir'])
    await expect(region.getByRole('link', { name: new RegExp('^' + action + ' ') })).toHaveCount(
      expected.length,
    );
  for (const name of [/^Guardar /, 'Disponibilizar offline'])
    await expect(region.getByRole('button', { name, exact: true })).toHaveCount(expected.length);
  await page.screenshot({ path: info.outputPath('catalog.png') });
  const phases = await catalogLog.jsonValue();
  await catalogLog.dispose();
  await info.attach('catalog-phases', { body: JSON.stringify(phases), contentType: 'application/json' });
  expect(phases[0]?.busy).toBe('true');
  expect(phases.at(-1)?.ids).toEqual(expected);
  for (const state of phases) {
    expect(state.ids).toEqual(expected.slice(0, state.ids.length));
    expect(state.busy).toBe(state.ids.length < expected.length ? 'true' : 'false');
  }
  await page.setViewportSize({ width: 320, height: 720 });
  const search = page.getByRole('textbox', { name: 'Buscar jogos' });
  const filters = page.getByRole('group', { name: 'Filtrar jogos por categoria' }).getByRole('button');
  await expect(filters.first()).toHaveAttribute('aria-pressed', 'true');
  expect((await search.boundingBox())?.height).toBeGreaterThanOrEqual(52);
  const sizes = await filters.evaluateAll((buttons) =>
    buttons.map((el) => {
      const { width, height } = el.getBoundingClientRect();
      return { target: Math.min(width, height), overflow: el.scrollWidth - el.clientWidth };
    }),
  );
  for (const { target, overflow } of sizes) {
    expect(target).toBeGreaterThanOrEqual(48);
    expect(overflow).toBe(0);
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await search.focus();
  for (let index = 0; index < sizes.length; index++) {
    await page.keyboard.press('Tab');
    const filter = filters.nth(index);
    await expect(filter).toBeFocused();
    const padding = await filter.evaluate((el) => {
      const row = el.parentElement!.getBoundingClientRect();
      const button = el.getBoundingClientRect();
      return Math.min(button.left - row.left, row.right - button.right);
    });
    // Include the 3px focus ring and its offset, allowing subpixel rounding.
    expect(padding).toBeGreaterThanOrEqual(5);
  }
  await page.getByRole('button', { name: 'Memória', exact: true }).click();
  expect(await ids()).toEqual(expected.filter((id) => id.includes('memory')));
  await page.getByRole('button', { name: 'Todos', exact: true }).click();
  expect(await ids()).toEqual(expected);
  await search.fill(expected.at(-1)!);
  expect(await ids()).toEqual([expected.at(-1)]);
  await search.clear();
  expect(await ids()).toEqual(expected);
  await cards
    .last()
    .getByRole('button', { name: /^Guardar / })
    .focus();
  await expect(cards.last().getByRole('button', { name: /^Guardar / })).toBeFocused();
});
