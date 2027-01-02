import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const allowed = new Map([
  ['/docs/product/drafts/brincar-juntos/preview.html', 'text/html'],
  ['/docs/product/drafts/brincar-juntos/preview.css', 'text/css'],
  ['/docs/product/drafts/brincar-juntos/preview.mjs', 'text/javascript'],
  ['/docs/product/drafts/oficina-matematica/preview.css', 'text/css'],
]);
for (const weight of [400, 700])
  for (const subset of ['latin', 'latin-ext'])
    allowed.set(`/apps/app/src/assets/fonts/poppins-${weight}-${subset}.woff2`, 'font/woff2');
const server = createServer(async (request, response) => {
  // The path comes from the list above, never from the request.
  const [path, type] = [...allowed].find(([name]) => name === request.url) ?? [];
  if (!path) return response.writeHead(404).end();
  try {
    const bytes = await readFile(resolve(root, '.' + path));
    response.writeHead(200, { 'content-type': type }).end(bytes);
  } catch {
    response.writeHead(500).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
const url = `http://127.0.0.1:${server.address().port}/docs/product/drafts/brincar-juntos/preview.html`;
test.after(async () => {
  await browser.close();
  await new Promise((done) => server.close(done));
});

test('an adult can open every proposed card and the optional mark is not saved', async () => {
  const page = await browser.newPage();
  const unexpected = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(`http://127.0.0.1:${server.address().port}/`))
      unexpected.push(request.url());
  });
  await page.goto(url);
  assert.match(await page.locator('.notice').innerText(), /não disponível no aplicativo/i);
  assert.match(await page.locator('#cuidado').locator('..').innerText(), /adulto.*permanece presente/i);
  const summaries = page.locator('.card summary');
  assert.equal(await summaries.count(), 12);
  for (let i = 0; i < 12; i++) {
    await summaries.nth(i).focus();
    await page.keyboard.press('Enter');
    assert.equal(
      await page
        .locator('.card')
        .nth(i)
        .evaluate((el) => el.open),
      true,
    );
    assert.equal(await page.locator('.card').nth(i).locator('h3').count(), 2);
  }
  const mark = page.locator('.observation input').first();
  await mark.focus();
  await page.keyboard.press('Space');
  assert.equal(await mark.isChecked(), true);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  await page.reload();
  await summaries.first().click();
  assert.equal(await mark.isChecked(), false);
  assert.deepEqual(unexpected, []);
  await page.close();
});

test('cards remain reachable and readable at five viewport sizes', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto(url);
    await page.locator('.card summary').first().tap();
    assert.equal(
      await page
        .locator('.card')
        .first()
        .evaluate((el) => el.open),
      true,
    );
    const sizes = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
    }));
    assert.ok(sizes.scroll <= sizes.width, `${width}x${height}: horizontal overflow`);
    for (const summary of await page.locator('.card summary').all()) {
      const box = await summary.boundingBox();
      assert.ok(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1);
    }
    const target = await page.locator('.observation').first().boundingBox();
    assert.ok(target && target.height >= 44);
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS) {
      await mkdir(process.env.APRINCAR_PREVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({
        path: `${process.env.APRINCAR_PREVIEW_SCREENSHOTS}/brincar-${width}x${height}.png`,
        fullPage: true,
      });
    }
    await page.close();
  }
});

test('each optional observation has the card title in its accessible name', async () => {
  const page = await browser.newPage();
  await page.goto(url);
  const cards = page.locator('.card');
  for (let i = 0; i < (await cards.count()); i++) {
    const card = cards.nth(i);
    const title = await card.locator('summary span').last().innerText();
    await card.locator('summary').click();
    const checkbox = card.getByRole('checkbox', {
      name: `Marcar observação de ${title} (opcional)`,
      exact: true,
    });
    assert.equal(await checkbox.count(), 1, title);
    await checkbox.focus();
    await page.keyboard.press('Space');
    assert.equal(await checkbox.isChecked(), true);
  }
  await page.close();
});
