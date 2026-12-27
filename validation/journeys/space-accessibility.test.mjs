import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { mapa } from '../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';

const url = pathToFileURL('dist/journeys/index.html').href;
for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: map and net expose spatial coordinates to assistive technology`, async () => {
    const libs = process.env.WEBKIT_LIBRARY_PATH || '';
    const browser = await engine.launch(
      engine === chromium
        ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, chromiumSandbox: true }
        : { env: { ...process.env, LD_LIBRARY_PATH: libs, LD_PRELOAD: process.env.WEBKIT_PRELOAD || '' } },
    );
    try {
      const page = await browser.newPage({ offline: true });
      await page.goto(url);
      const open = (name) => page.getByRole('button', { name, exact: true }).click();
      await open('8–10 anos');
      await open('Caminho até a biblioteca');
      const map = page.getByRole('img', { name: /Mapa com 4 linhas e 4 colunas/ });
      assert.equal(await map.count(), 1);
      const label = await map.getAttribute('aria-label');
      const position = ([x, y]) => `linha ${y + 1}, coluna ${x + 1}`;
      for (const point of [mapa.inicio, mapa.jardim, mapa.destino, ...mapa.bloqueios])
        assert.ok(label.includes(position(point)));
      await open('Leste');
      assert.match(await page.locator('[aria-live=polite]').first().textContent(), /Linha 4, coluna 2/);
      await open('Voltar à jornada');
      await open('Planificação do cubo');
      for (let n = 1; n <= 20; n++) {
        const cell = page.getByRole('button', { name: `Casa ${n}`, exact: true });
        const id = await cell.getAttribute('aria-describedby');
        assert.ok(id);
        assert.equal(await page.locator(`#${id}`).isVisible(), false);
        const description = `Linha ${Math.floor((n - 1) / 4) + 1}, coluna ${((n - 1) % 4) + 1}.`;
        assert.equal(await page.locator(`#${id}`).textContent(), description);
        await expect(cell).toHaveAccessibleDescription(description);
        if (![1, 2, 4, 5, 20].includes(n)) continue;
        await cell.press('Enter');
        assert.equal(await cell.getAttribute('aria-pressed'), 'true');
        await cell.press('Enter');
        assert.equal(await cell.getAttribute('aria-pressed'), 'false');
      }
    } finally {
      await browser.close();
    }
  });
}
