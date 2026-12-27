import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: drafts survive strategy changes only within the current set`, async () => {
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
      await click('11–14 anos');
      await click('Orçamento • 6º ano');
      const method = page.getByLabel('Estratégia');
      await page.getByLabel('Valor de 1%').fill('4');
      await page.getByLabel('Valor da parte reservada').fill('60');
      await page.getByLabel('Resultado final').fill('60');
      await method.focus();
      await page.keyboard.press('ArrowDown');
      assert.equal(await method.inputValue(), 'Decompor em 10% e 5%');
      await page.getByLabel('Valor de 10%').fill('40');
      await method.selectOption({ label: 'Partir de 1%' });
      assert.equal(await page.getByLabel('Valor de 1%').inputValue(), '4');
      assert.equal(await page.getByLabel('Valor da parte reservada').inputValue(), '60');
      assert.equal(await page.getByLabel('Resultado final').inputValue(), '60');
      await click('Conferir');
      assert.match(await page.locator('[role=status]').last().textContent(), /coerentes/);
      await method.selectOption({ label: 'Decompor em 10% e 5%' });
      assert.equal(await page.locator('[role=status]').last().textContent(), '');
      assert.equal(await page.getByLabel('Valor de 10%').inputValue(), '40');
      await page.getByLabel('Versão do desafio').selectOption({ index: 1 });
      assert.equal(await page.getByLabel('Valor de 1%').inputValue(), '');
      await page.getByLabel('Versão do desafio').selectOption({ index: 0 });
      assert.equal(await page.getByLabel('Valor de 1%').inputValue(), '');
      await click('Voltar à jornada');
      await click('11–14 anos');
      await click('Orçamento • 6º ano');
      assert.equal(await page.getByLabel('Valor de 1%').inputValue(), '');
      await click('Voltar à jornada');
      await click('8–10 anos');
      await click('Cartões na feira');
      const youngerMethod = page.getByLabel('Estratégia');
      await youngerMethod.selectOption({ label: 'Somar os grupos' });
      await page.getByLabel('Cartões na cesta 1').fill('4');
      await page.getByLabel('Cartões na cesta 7').fill('4');
      await youngerMethod.selectOption({ label: 'Multiplicar' });
      await youngerMethod.selectOption({ label: 'Somar os grupos' });
      assert.equal(await page.getByLabel('Cartões na cesta 1').inputValue(), '4');
      assert.equal(await page.getByLabel('Cartões na cesta 7').inputValue(), '4');
      await click('Voltar à jornada');
      await click('Fita de um metro');
      const fractionMethod = page.getByLabel('Estratégia');
      await fractionMethod.selectOption({ label: 'Fração equivalente' });
      await page.getByLabel('Numerador final').fill('2');
      await page.getByLabel('Denominador final').fill('4');
      await fractionMethod.selectOption({ label: 'Decimal' });
      await fractionMethod.selectOption({ label: 'Fração equivalente' });
      assert.equal(await page.getByLabel('Numerador final').inputValue(), '2');
      assert.equal(await page.getByLabel('Denominador final').inputValue(), '4');
    } finally {
      await browser.close();
    }
  });
}
