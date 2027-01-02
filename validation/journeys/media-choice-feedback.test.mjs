import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { investigations } from './investigations.mjs';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: citing sources retains the provisional choice feedback`, async () => {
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
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, offline: true });
      await page.goto(pathToFileURL('dist/journeys/index.html').href);
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      await click('11–14 anos');
      await click('Hipótese e investigação');
      const task = investigations.find((entry) => entry.tema === 'hipotese-investigacao' && entry.ano === 6);
      const option = page.getByRole('button', { name: task.opcoes[0].texto, exact: true });
      await option.press('Enter');
      const status = page.locator('[role=status]').last();
      const expected = await status.textContent();
      assert.match(expected, /gabarito provisório/);
      assert.match(expected, /Justificativa não avaliada.*Avaliação final pendente/);
      const source = page.getByRole('button', { name: 'Usar fonte A', exact: true });
      await source.scrollIntoViewIfNeeded();
      const scroll = await page.evaluate(() => scrollY);
      await source.press('Enter');
      assert.equal(await source.getAttribute('aria-pressed'), 'true');
      assert.equal(await status.textContent(), expected);
      assert.ok(
        Math.abs((await page.evaluate(() => scrollY)) - scroll) < 2,
        'selecting a source must not jump to feedback',
      );
      await source.press('Enter');
      assert.equal(await status.textContent(), expected);
      await click('Preparar revisão');
      assert.match(await status.textContent(), /Marque ao menos uma fonte/);
      await source.scrollIntoViewIfNeeded();
      const scrollAfterWarning = await page.evaluate(() => scrollY);
      await source.press('Enter');
      assert.equal(await status.textContent(), expected);
      assert.ok(Math.abs((await page.evaluate(() => scrollY)) - scrollAfterWarning) < 2);
      await click('Preparar revisão');
      assert.equal(await page.getByRole('heading', { name: 'Revisão em dupla', exact: true }).count(), 1);
      assert.match(await page.locator('.investigation').textContent(), /avaliação final continua pendente/i);
      await click('Rever a escolha');
      assert.equal(await option.evaluate((el) => document.activeElement === el), true);
      assert.equal(await status.textContent(), expected);
      await page.getByRole('combobox', { name: 'Ano proposto' }).selectOption('7º ano');
      await click('Preparar revisão');
      assert.match(await status.textContent(), /Escolha uma das alternativas/);
      await source.press('Enter');
      assert.equal(await status.textContent(), '');
    } finally {
      await browser.close();
    }
  });
}
