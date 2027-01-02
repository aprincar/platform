import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: rhyme support follows the selected context`, async () => {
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
      const action = (name) => page.getByRole('button', { name, exact: true });
      await action('4–5 anos').press('Enter');
      await action('Rimas e sons de palavras').press('Enter');
      const support = page.getByRole('combobox', { name: 'Como acompanhar a criança agora?' });
      const suggestion = page.locator('p[role=status]');
      assert.match(await suggestion.textContent(), /bola e mola/);
      await action('Outro contexto').press('Enter');
      assert.equal(await support.inputValue(), 'modelar');
      assert.match(await suggestion.textContent(), /mão e pão/);
      assert.doesNotMatch(await suggestion.textContent(), /bola e mola/);
      await support.selectOption('experimentar');
      const generic = await suggestion.textContent();
      await action('Outro contexto').press('Enter');
      assert.equal(await suggestion.textContent(), generic);
      await support.selectOption('modelar');
      assert.match(await suggestion.textContent(), /sapo e papo/);
      await action('Outro contexto').press('Enter');
      assert.match(await suggestion.textContent(), /bola e mola/);
    } finally {
      await browser.close();
    }
  });
}
