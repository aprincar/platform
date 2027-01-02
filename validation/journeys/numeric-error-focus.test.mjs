import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const screenshots = process.env.NUMERIC_FOCUS_REPORT || 'test-results/numeric-error-focus';
mkdirSync(screenshots, { recursive: true });
for (const engine of [chromium, webkit])
  for (const scale of [1, 3])
    for (const activity of ['Cartões na feira', 'Orçamento • 6º ano', 'Projeto de mural']) {
      test(`${engine.name()} ${scale * 100}%: ${activity} validation keeps focus visible`, async () => {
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
          const page = await browser.newPage({ viewport: { width: 568, height: 320 }, offline: true });
          await page.goto(pathToFileURL('dist/journeys/index.html').href);
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = `${size * 100}%`;
          }, scale);
          const click = (name) => page.getByRole('button', { name, exact: true }).click();
          await click(activity === 'Cartões na feira' ? '8–10 anos' : '11–14 anos');
          await click(activity);
          const input = page.getByLabel(
            activity === 'Projeto de mural' ? 'Perímetro em metros' : 'Resultado final',
          );
          await input.fill('1');
          await input.press('Enter');
          const status = page.locator('[role=status]').last();
          assert.ok((await status.textContent()).length > 0);
          await page.screenshot({
            path: `${screenshots}/${engine.name()}-${scale}-${activity.replaceAll(' ', '-')}.png`,
          });
          const focused = await page.evaluate(() => {
            const el = document.activeElement;
            const r = el.getBoundingClientRect();
            return {
              tag: el.tagName,
              role: el.getAttribute('role'),
              top: r.top,
              bottom: r.bottom,
              height: r.height,
              viewport: innerHeight,
            };
          });
          assert.ok(
            focused.top >= 0 &&
              focused.top < focused.viewport &&
              (focused.height > focused.viewport || focused.bottom <= focused.viewport),
            JSON.stringify(focused),
          );
          if (scale === 1) assert.equal(focused.tag, 'INPUT');
          else assert.equal(focused.role, 'status');
          for (let i = 0; i < 5 && !(await input.evaluate((el) => document.activeElement === el)); i++)
            await page.keyboard.press('Shift+Tab');
          assert.equal(await input.evaluate((el) => document.activeElement === el), true);
          if (activity === 'Cartões na feira') {
            await page.getByLabel('Cartões dentro das cestas').fill('28');
            await input.fill('31');
          } else if (activity === 'Orçamento • 6º ano') {
            await page.getByLabel('Valor de 1%').fill('4');
            await page.getByLabel('Valor da parte reservada').fill('60');
            await input.fill('60');
          } else {
            await page.getByRole('combobox', { name: /Colunas/ }).selectOption('3');
            await page.getByLabel('Área em metros quadrados').fill('6');
            await input.fill('10');
          }
          await input.press('Enter');
          assert.match(await status.textContent(), /combinam|coerentes|atende às condições/);
        } finally {
          await browser.close();
        }
      });
    }
