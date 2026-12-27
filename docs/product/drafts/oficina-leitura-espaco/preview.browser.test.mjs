import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const base = '/docs/product/drafts/oficina-leitura-espaco/';
const allowed = new Map([
  ...['preview.html', 'preview.css', 'preview.mjs', 'atividades.mjs'].map((name) => [
    base + name,
    name.endsWith('.html') ? 'text/html' : name.endsWith('.css') ? 'text/css' : 'text/javascript',
  ]),
  ['/docs/product/drafts/oficina-matematica/preview.css', 'text/css'],
]);
for (const weight of [400, 700])
  for (const subset of ['latin', 'latin-ext'])
    allowed.set(`/apps/app/src/assets/fonts/poppins-${weight}-${subset}.woff2`, 'font/woff2');
const server = createServer(async (req, res) => {
  if (!allowed.has(req.url)) return res.writeHead(404).end();
  try {
    res
      .writeHead(200, { 'content-type': allowed.get(req.url) })
      .end(await readFile(resolve(root, `.${req.url}`)));
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}${base}preview.html`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
test.after(async () => {
  await browser.close();
  await new Promise((done) => server.close(done));
});

test('reading, two routes, blocked path and cube variants retain neutral feedback', async () => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await page.getByRole('button', { name: 'Conferir escolhas' }).click();
  assert.match(await page.locator('#leitura-status').innerText(), /Escolha uma/);
  await page.getByLabel('biblioteca', { exact: true }).check();
  await page.getByLabel('sexta-feira', { exact: true }).check();
  await page.getByRole('button', { name: 'Conferir escolhas' }).click();
  assert.equal((await page.locator('#leitura-status').innerText()).match(/informação aparece/g)?.length, 2);
  await page.locator('#atividade').selectOption('mapa');
  for (const name of ['Leste →', 'Norte ↑', 'Norte ↑', 'Norte ↑', 'Leste →', 'Leste →'])
    await page.getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Conferir trajeto' }).click();
  assert.match(await page.locator('#mapa-status').innerText(), /passa pelo jardim e chega/);
  await page.getByRole('button', { name: 'Limpar trajeto' }).click();
  for (const name of ['Norte ↑', 'Leste →', 'Leste →', 'Leste →', 'Norte ↑', 'Norte ↑'])
    await page.getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Conferir trajeto' }).click();
  assert.match(await page.locator('#mapa-status').innerText(), /passa pelo jardim e chega/);
  await page.getByRole('button', { name: 'Limpar trajeto' }).click();
  await page.getByRole('button', { name: 'Norte ↑' }).click();
  await page.getByRole('button', { name: 'Norte ↑' }).click();
  await page.getByRole('button', { name: 'Conferir trajeto' }).click();
  assert.match(await page.locator('#mapa-status').innerText(), /bloqueado/);
  await page.getByRole('button', { name: 'Desfazer último' }).click();
  assert.doesNotMatch(await page.locator('#passos').innerText(), /norte, norte/);
  await page.locator('#atividade').selectOption('cubo');
  await page.getByRole('button', { name: 'Conferir malha' }).click();
  assert.match(await page.locator('#cubo-status').innerText(), /seis posições/);
  for (const [row, col] of [
    [1, 2],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 2],
    [4, 2],
  ])
    await page.getByRole('button', { name: `Linha ${row}, coluna ${col}` }).click();
  await page.getByRole('button', { name: 'Conferir malha' }).click();
  assert.match(await page.locator('#cubo-status').innerText(), /formar as seis faces/);
  await page.getByRole('button', { name: 'Limpar malha' }).click();
  for (const [row, col] of [
    [1, 1],
    [1, 2],
    [1, 3],
    [2, 1],
    [2, 2],
    [2, 3],
  ])
    await page.getByRole('button', { name: `Linha ${row}, coluna ${col}` }).click();
  await page.getByRole('button', { name: 'Conferir malha' }).click();
  assert.match(await page.locator('#cubo-status').innerText(), /sobrepõem|mesmo lado/);
  await page.locator('#atividade').selectOption('bilhete');
  await page.getByRole('button', { name: 'Como conferir?' }).click();
  assert.match(await page.locator('#bilhete-status').innerText(), /pessoa/);
  assert.equal(await page.locator('textarea').count(), 0);
  await page.reload();
  assert.equal(await page.locator('#atividade').inputValue(), 'historia');
  assert.deepEqual(errors, []);
  await page.close();
});

test('keyboard, emulated touch, geometry and screenshots in five viewports', async () => {
  const screenshots = process.env.APRINCAR_PREVIEW_SCREENSHOTS;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto(url);
    for (const id of ['historia', 'mapa', 'cubo', 'bilhete']) {
      await page.locator('#atividade').selectOption(id);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `${id} overflows at ${width}`,
      );
      for (const element of await page.locator(`#${id} button`).all()) {
        const box = await element.boundingBox();
        assert.ok(box && box.width >= 48 && box.height >= 48, `${id} target at ${width}`);
      }
      if (screenshots && ['historia', 'mapa', 'cubo'].includes(id))
        await page.screenshot({ path: `${screenshots}/${id}-${width}x${height}.png`, fullPage: true });
    }
    await page.locator('#atividade').selectOption('cubo');
    const cell = page.getByRole('button', { name: 'Linha 1, coluna 2' });
    await cell.focus();
    await page.keyboard.press('Space');
    assert.equal(await cell.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Linha 2, coluna 2' }).tap();
    assert.equal(await page.locator('#cubo-contagem').innerText(), '2 de 6 quadrados escolhidos.');
    await page.close();
  }
});

test('reading choices vary by position while preserving the correct answer', async () => {
  const orders = [];
  for (const random of [0, 0.999]) {
    const page = await browser.newPage();
    await page.addInitScript((value) => {
      Math.random = () => value;
    }, random);
    await page.goto(url);
    orders.push(
      await page.locator('input[name=objeto]').evaluateAll((inputs) => inputs.map((input) => input.value)),
    );
    await page.getByLabel('biblioteca', { exact: true }).check();
    await page.getByLabel('sexta-feira', { exact: true }).check();
    await page.getByRole('button', { name: 'Conferir escolhas' }).click();
    assert.equal((await page.locator('#leitura-status').innerText()).match(/informação aparece/g)?.length, 2);
    await page.close();
  }
  assert.notEqual(orders[0].indexOf('biblioteca'), orders[1].indexOf('biblioteca'));
  assert.deepEqual([...orders[0]].sort(), [...orders[1]].sort());
});
