import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: route announces the current landmark`, async () => {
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
      await action('8–10 anos').press('Enter');
      await action('Caminho até a biblioteca').press('Enter');
      const current = page.locator('.board + [aria-live=polite]');
      const initial = await current.textContent();
      await action('Leste').press('Enter');
      await action('Norte').press('Enter');
      assert.match(await current.textContent(), /Jardim/);
      assert.match(initial, /Início/);
      await action('Norte').press('Enter');
      assert.doesNotMatch(await current.textContent(), /Jardim/);
      await action('Desfazer').press('Enter');
      assert.match(await current.textContent(), /Jardim/);
      for (const name of ['Norte', 'Norte', 'Leste', 'Leste']) await action(name).press('Enter');
      assert.match(await current.textContent(), /Biblioteca/);
      await action('Conferir').press('Enter');
      assert.match(
        await page.locator('[role=status]').last().textContent(),
        /passa pelo jardim e chega à biblioteca/,
      );
      await action('Voltar à jornada').press('Enter');
      await action('Caminho até a biblioteca').press('Enter');
      await action('Norte').press('Enter');
      await action('Norte').press('Enter');
      assert.match(await page.locator('[role=status]').last().textContent(), /Passagem bloqueada/);
      assert.match(await current.textContent(), /Linha 3, coluna 1/);
      await action('Voltar à jornada').press('Enter');
      await action('Caminho até a biblioteca').press('Enter');
      for (const name of ['Leste', 'Leste', 'Leste', 'Norte', 'Norte', 'Norte'])
        await action(name).press('Enter');
      assert.match(await current.textContent(), /Biblioteca/);
      await action('Conferir').press('Enter');
      assert.match(await page.locator('[role=status]').last().textContent(), /precisa passar pelo jardim/);
    } finally {
      await browser.close();
    }
  });
}
