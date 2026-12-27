import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const directory = dirname(fileURLToPath(import.meta.url));
const allowed = {
  '/': ['preview.html', 'text/html'],
  '/preview.css': ['preview.css', 'text/css'],
  '/preview.mjs': ['preview.mjs', 'text/javascript'],
  '/desafios.mjs': ['desafios.mjs', 'text/javascript'],
};
for (const weight of [400, 700]) {
  for (const subset of ['latin', 'latin-ext']) {
    const name = `poppins-${weight}-${subset}.woff2`;
    allowed[`/apps/app/src/assets/fonts/${name}`] = [
      `../../../../apps/app/src/assets/fonts/${name}`,
      'font/woff2',
    ];
  }
}
const server = createServer(async (request, response) => {
  const resource = allowed[request.url];
  if (!resource) {
    response.writeHead(404).end();
    return;
  }
  try {
    response.writeHead(200, { 'content-type': resource[1] });
    response.end(await readFile(join(directory, resource[0])));
  } catch {
    response.writeHead(500).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(async () => {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
});

test('etapas verificam processo e resposta sem tratar campos vazios como zero', async () => {
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('button', { name: 'Continuar' }).click();
  assert.match(await page.getByRole('status').innerText(), /Preencha/);
  assert.equal(await page.locator('#answer').isVisible(), false);
  await page.getByLabel('Quantos cartões há nas sete cestas?').fill('29');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel(/Quantos cartões há ao todo/).fill('31');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /Confira quantos cartões/);
  await page.getByRole('button', { name: 'Voltar à estratégia' }).click();
  await page.getByLabel('Quantos cartões há nas sete cestas?').fill('28');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel(/Quantos cartões há ao todo/).fill('30');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /junte os três/);
  await page.getByLabel(/Quantos cartões há ao todo/).fill('31');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /estratégia e o resultado combinam/);
  await page.getByRole('button', { name: 'Começar novamente' }).click();
  await page.getByLabel('Somar a quantidade de cada cesta').check();
  for (let i = 1; i <= 7; i++) await page.getByLabel(`Cesta ${i}`, { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel(/Quantos cartões há ao todo/).fill('31');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /estratégia e o resultado combinam/);
  await page.close();
});

test('telas compactas e amplas mantêm controles visíveis e foco por teclado', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `${width}x${height}`);
    const button = page.getByRole('button', { name: 'Continuar' });
    const bounds = await button.boundingBox();
    assert.ok(bounds.width >= 48 && bounds.height >= 48);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'strategy');
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.APRINCAR_PREVIEW_SCREENSHOTS, `preview-${width}x${height}.png`),
        fullPage: true,
      });
    await page.close();
  }
});

test('toque emulado permite escolher a estratégia de somar', async () => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 720 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(url);
  await page.getByText('Somar a quantidade de cada cesta').tap();
  assert.equal(await page.getByLabel('Cesta 1', { exact: true }).isVisible(), true);
  await page.close();
});
