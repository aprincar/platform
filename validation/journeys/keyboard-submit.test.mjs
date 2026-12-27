import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: Enter checks the current structured answer without navigation`, async () => {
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
      const result = page.locator('[role=status]').last();
      await click('8–10 anos');
      await click('Cartões na feira');
      await page.getByLabel('Cartões dentro das cestas').fill('28');
      const answer = page.getByLabel('Resultado final');
      await answer.fill('31');
      await answer.press('Enter');
      assert.match(await result.textContent(), /estratégia e o resultado combinam/i);
      assert.equal(await answer.inputValue(), '31');
      await answer.fill('30');
      await answer.press('Enter');
      assert.match(await result.textContent(), /junte os três separados/);
      await answer.fill('31');
      await click('Conferir');
      assert.match(await result.textContent(), /estratégia e o resultado combinam/i);
      await click('Voltar à jornada');
      await click('11–14 anos');
      await click('Orçamento • 6º ano');
      await page.getByLabel('Valor de 1%').fill('4');
      await page.getByLabel('Valor da parte reservada').fill('60');
      await page.getByLabel('Resultado final').fill('60');
      await page.getByLabel('Resultado final').press('Enter');
      assert.match(await result.textContent(), /coerentes/);
      await click('Voltar à jornada');
      await click('Projeto de mural');
      await page.getByRole('button', { name: 'Representar uma parte' }).click();
      await page.getByLabel('Numerador', { exact: true }).fill('1');
      await page.getByLabel('Denominador', { exact: true }).fill('2');
      await page.getByLabel('Representação decimal').fill('0,5');
      await page.getByLabel('Representação decimal').press('Enter');
      assert.match(await result.textContent(), /atende às condições/);
    } finally {
      await browser.close();
    }
  });
}
