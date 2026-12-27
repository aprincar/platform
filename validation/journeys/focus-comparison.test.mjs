import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const screenshots = process.env.FOCUS_REPORT || 'test-results/journey-focus';
mkdirSync(screenshots, { recursive: true });
for (const engine of [chromium, webkit])
  for (const { width, height, scale } of [
    { width: 320, height: 720, scale: 1 },
    { width: 568, height: 320, scale: 1 },
    { width: 820, height: 1180, scale: 1 },
    { width: 1280, height: 800, scale: 1 },
    { width: 320, height: 720, scale: 3 },
    { width: 568, height: 320, scale: 3 },
  ]) {
    const viewport = { width, height };
    test(`${engine.name()} ${viewport.width}x${viewport.height}: focused comparison stays visible at ${scale * 100}% text size`, async () => {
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
        const page = await browser.newPage({ viewport, offline: true });
        await page.goto(pathToFileURL('dist/journeys/index.html').href);
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = `${size * 100}%`;
        }, scale);
        for (const name of ['8–10 anos', 'A fita de medição'])
          await page.getByRole('button', { name, exact: true }).click();
        const field = page.getByRole('textbox').first();
        await field.fill('130');
        await page.getByRole('button', { name: 'Continuar', exact: true }).press('Enter');
        const answer = page.getByRole('textbox');
        await answer.fill('1,35');
        await answer.press('Enter');
        const title = page.getByRole('heading', { name: 'Compare os caminhos', exact: true });
        assert.equal(await title.evaluate((el) => document.activeElement === el), true);
        await page.screenshot({
          path: `${screenshots}/${engine.name()}-${viewport.width}-${scale * 100}.png`,
        });
        const bounds = await title.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, height: innerHeight };
        });
        assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.height, JSON.stringify(bounds));
        assert.match(
          await page.locator('[role=status]').last().textContent(),
          /estratégia e o resultado combinam/i,
        );
        await page.getByRole('button', { name: 'Rever a estratégia', exact: true }).press('Enter');
        assert.equal(await page.getByRole('textbox').first().inputValue(), '130');
        await page.getByRole('button', { name: 'Continuar', exact: true }).press('Enter');
        await page.getByRole('textbox').fill('1,34');
        await page.getByRole('textbox').press('Enter');
        assert.equal(
          await page.getByRole('heading', { name: 'Compare os caminhos', exact: true }).count(),
          0,
        );
        assert.match(
          await page.locator('[role=status]').last().textContent(),
          /intervalo equivale a um centímetro/i,
        );
      } finally {
        await browser.close();
      }
    });
  }
