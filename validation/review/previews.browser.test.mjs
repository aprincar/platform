import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { drafts, renderPreview } from './previews.mjs';

for (const [name, engine] of Object.entries({ chromium, webkit })) {
  test(name + ' opens every adult preview without network or a local server', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'aprincar-kit-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const browser = await engine.launch(
      engine === chromium
        ? { chromiumSandbox: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
        : {
            env: {
              ...process.env,
              LD_LIBRARY_PATH: process.env.WEBKIT_LIBRARY_PATH ?? process.env.LD_LIBRARY_PATH ?? '',
              LD_PRELOAD: process.env.WEBKIT_PRELOAD ?? process.env.LD_PRELOAD ?? '',
            },
          },
    );
    t.after(() => browser.close());
    assert.equal(drafts.length, 7);
    // WebKit's Playwright screenshot sync inserts a temporary 'body {}'
    // rule. Always run the full interaction without instrumentation first.
    for (const capture of process.env.APRINCAR_REVIEW_CAPTURES ? [false, true] : [false])
      for (const id of drafts) {
        const file = join(root, id + '.html');
        if (!capture) writeFileSync(file, renderPreview(id), { flag: 'wx' });
        const url = pathToFileURL(file).href;
        const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('request', (r) => {
          if (r.url() !== url && !r.url().startsWith('data:')) errors.push(r.url().slice(0, 120));
        });
        await page.addInitScript(() => {
          window.violations = [];
          document.addEventListener('securitypolicyviolation', (e) =>
            window.violations.push(e.violatedDirective),
          );
        });
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        assert.deepEqual(errors, [], id);
        assert.deepEqual(await page.evaluate(() => window.violations), [], id);
        assert.equal(await page.evaluate(() => navigator.onLine), false);
        for (const [width, height] of [
          [390, 844],
          [820, 1180],
          [1280, 800],
        ]) {
          await page.setViewportSize({ width, height });
          if (id === 'brincar-juntos') {
            if (width === 390) await page.locator('details.card summary').first().click();
            const input = page.locator('.observation input').first();
            await input.focus();
            await page.keyboard.press('Space');
            assert.equal(await input.isChecked(), true);
            await input.uncheck();
          } else if (id === 'exploracoes') {
            for (const key of ['color', 'story', 'sound']) {
              const group = page.locator('[data-' + key + ']');
              const option = group.first();
              const output = page.locator('#' + key + '-result');
              const start = await output.innerText();
              await option.focus();
              await page.keyboard.press('Enter');
              assert.equal(await option.getAttribute('aria-pressed'), 'true');
              assert.notEqual(await output.innerText(), start);
              await page.locator('#' + key + '-clear').click();
              assert.equal(await option.getAttribute('aria-pressed'), 'false');
              assert.equal(await output.innerText(), start);
            }
          } else {
            const field = page.locator('select').first();
            assert.ok(await field.isEnabled(), id);
            assert.ok((await field.locator('option').count()) >= 2, id);
            const before = await page.locator('main').innerText();
            await field.selectOption({
              index: (await field.evaluate((el) => el.selectedIndex)) === 0 ? 1 : 0,
            });
            assert.notEqual(await page.locator('main').innerText(), before, id);
          }
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
            id,
          );
          if (capture)
            await page.screenshot({
              path: join(process.env.APRINCAR_REVIEW_CAPTURES, name + '-' + id + '-' + width + '.png'),
            });
        }
        assert.deepEqual(errors, [], id);
        const expected = capture && engine === webkit ? Array(3).fill('style-src-elem') : [];
        assert.deepEqual(await page.evaluate(() => window.violations), expected, id);
        await page.close();
      }
  });
}
