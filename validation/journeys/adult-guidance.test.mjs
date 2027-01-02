import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';

const cards = readFileSync('docs/product/drafts/BRINCAR_JUNTOS_REVISAO.md', 'utf8')
  .split('\n')
  .filter((line) => /^\| BJ-/.test(line))
  .map((line) => line.split('|')[2].trim());
const guidance =
  'O adulto conduz a brincadeira e pode desligar a tela. Escolha materiais grandes e seguros, fique junto o tempo todo e pare quando a criança quiser.';

for (const engine of [chromium, webkit]) {
  test(`${engine.name()}: adult guidance stays visible in each 2–3 activity`, async () => {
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
      await action('2–3 anos').press('Enter');
      assert.equal(cards.length, 12);
      for (const name of [...cards, 'Cores compartilhadas', 'Sons da casa', 'A viagem da gotinha']) {
        await action(name).press('Enter');
        assert.equal(await page.getByText(guidance, { exact: true }).count(), 1, name);
        assert.equal(await page.getByText(guidance, { exact: true }).isVisible(), true, name);
        if (name === 'Pares de meias') {
          const mark = action('Marcar observação');
          await mark.press('Enter');
          assert.equal(await mark.getAttribute('aria-pressed'), 'true');
          assert.match(await page.locator('[role=status]').last().textContent(), /só nesta tela/);
          await mark.press('Enter');
          assert.equal(await mark.getAttribute('aria-pressed'), 'false');
          await mark.press('Enter');
          assert.equal(await mark.getAttribute('aria-pressed'), 'true');
        }
        if (name === 'Sons da casa')
          await page.getByText('Os clipes ainda aguardam revisão.', { exact: false }).waitFor();
        await action('Voltar à jornada').press('Enter');
        if (name === 'Pares de meias') {
          await action(name).press('Enter');
          assert.equal(await action('Marcar observação').getAttribute('aria-pressed'), 'false');
          await action('Voltar à jornada').press('Enter');
        }
      }
    } finally {
      await browser.close();
    }
  });
}
