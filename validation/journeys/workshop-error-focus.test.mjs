import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const screenshots = process.env.ERROR_FOCUS_REPORT || 'test-results/workshop-error-focus';
mkdirSync(screenshots, { recursive: true });
for (const engine of [chromium, webkit])
  for (const config of [
    { width: 320, height: 720, scale: 1 },
    { width: 568, height: 320, scale: 1 },
    { width: 820, height: 1180, scale: 1 },
    { width: 1280, height: 800, scale: 1 },
    { width: 320, height: 720, scale: 3 },
    { width: 568, height: 320, scale: 3 },
  ])
    for (const stage of ['plan', 'answer']) {
      test(`${engine.name()} ${config.width} ${config.scale * 100}%: ${stage} error retains visible focus`, async () => {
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
          const page = await browser.newPage({
            viewport: { width: config.width, height: config.height },
            offline: true,
          });
          await page.goto(pathToFileURL('dist/journeys/index.html').href);
          await page.evaluate((scale) => {
            document.documentElement.style.fontSize = `${scale * 100}%`;
          }, config.scale);
          for (const name of ['8–10 anos', 'A fita de medição'])
            await page.getByRole('button', { name, exact: true }).click();
          let input = page.getByRole('textbox');
          if (stage === 'answer') {
            await input.fill('130');
            await input.press('Enter');
            input = page.getByRole('textbox');
          }
          await input.fill(stage === 'plan' ? '131' : '1,34');
          await input.press('Enter');
          const status = page.locator('[role=status]').last();
          assert.ok((await status.textContent()).length > 0);
          await page.screenshot({
            path: `${screenshots}/${engine.name()}-${config.width}-${config.scale}-${stage}.png`,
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
          if (config.scale === 1) assert.equal(focused.tag, 'INPUT');
          else assert.equal(focused.role, 'status');
          for (let i = 0; i < 4 && !(await input.evaluate((el) => document.activeElement === el)); i++)
            await page.keyboard.press('Shift+Tab');
          assert.equal(await input.evaluate((el) => document.activeElement === el), true);
          await input.fill(stage === 'plan' ? '130' : '1,35');
          await input.press('Enter');
          if (stage === 'plan')
            assert.equal(await page.getByRole('heading', { name: '2. Confira o resultado' }).count(), 1);
          else assert.equal(await page.getByRole('heading', { name: 'Compare os caminhos' }).count(), 1);
        } finally {
          await browser.close();
        }
      });
    }
