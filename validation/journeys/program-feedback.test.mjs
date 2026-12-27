import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: program state is announced after advance and undo`, async () => {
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
      await action('11–14 anos').click();
      await action('Projeto de mural').click();
      await action('Programar fileiras').press('Enter');
      const summary = page.locator('.panel-model + [aria-live=polite]');
      await action('Preencher fileira').press('Enter');
      const before = await summary.textContent();
      await action('Avançar uma fileira').press('Enter');
      assert.equal(
        await action('Avançar uma fileira').evaluate((element) => document.activeElement === element),
        true,
      );
      const advanced = await summary.textContent();
      assert.notEqual(advanced, before);
      assert.match(advanced, /2 comandos.*Avançar uma fileira/);
      await action('Desfazer').press('Enter');
      assert.equal(await action('Desfazer').evaluate((element) => document.activeElement === element), true);
      assert.match(await summary.textContent(), /1 comando.*Preencher fileira/);
      await action('Desfazer').press('Enter');
      assert.match(await summary.textContent(), /Nenhum comando/);
      assert.equal(
        await page.getByRole('list', { name: 'Comandos na ordem de execução' }).locator('li').count(),
        0,
      );
    } finally {
      await browser.close();
    }
  });
}
