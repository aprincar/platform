import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: equivalent integer spellings work in the mural`, async () => {
    const browser = await engine.launch(
      engine === chromium
        ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, chromiumSandbox: true }
        : {
            env: {
              ...process.env,
              LD_LIBRARY_PATH: process.env.WEBKIT_LIBRARY_PATH || '',
              LD_PRELOAD: process.env.WEBKIT_PRELOAD || '',
            },
          },
    );
    try {
      const page = await browser.newPage({ offline: true });
      await page.goto(pathToFileURL('dist/journeys/index.html').href);
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      const feedback = page.locator('[role=status]').last();
      await click('11–14 anos');
      await click('Projeto de mural');
      await page.getByRole('combobox', { name: /Colunas/ }).selectOption('3');
      await page.getByLabel('Área em metros quadrados').fill('06');
      await page.getByLabel('Perímetro em metros').fill('010');
      await page.getByLabel('Perímetro em metros').press('Enter');
      assert.match(await feedback.textContent(), /atende às condições/);
      await click('Representar uma parte');
      await page.getByLabel('Numerador', { exact: true }).fill('01');
      await page.getByLabel('Denominador', { exact: true }).fill('02');
      await page.getByLabel('Representação decimal').fill('0,5');
      await page.getByLabel('Representação decimal').press('Enter');
      assert.match(await feedback.textContent(), /atende às condições/);
    } finally {
      await browser.close();
    }
  });
}
