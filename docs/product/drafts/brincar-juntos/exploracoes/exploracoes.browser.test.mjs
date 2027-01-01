import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const root = resolve(process.cwd());
const base = '/docs/product/drafts/brincar-juntos/exploracoes/';
const allowed = new Map([
  [base + 'index.html', 'text/html'],
  [base + 'exploracoes.css', 'text/css'],
  [base + 'exploracoes.mjs', 'text/javascript'],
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
    response.writeHead(200, { 'content-type': type }).end(await readFile(resolve(root, '.' + path)));
  } catch {
    response.writeHead(500).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browserType = process.env.APRINCAR_PREVIEW_ENGINE === 'webkit' ? webkit : chromium;
const browser = await browserType.launch(
  browserType === chromium
    ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, chromiumSandbox: true }
    : {},
);
test.after(async () => {
  await browser.close();
  await new Promise((done) => server.close(done));
});

test('adult can explore, change and clear all three activities without saving or external requests', async () => {
  const page = await browser.newPage();
  const external = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin + '/')) external.push(request.url());
  });
  await page.goto(origin + base + 'index.html');
  assert.match(await page.locator('.notice').innerText(), /não disponível no aplicativo/i);
  const blue = page.getByRole('button', { name: 'Azul', exact: true });
  const green = page.getByRole('button', { name: 'Verde', exact: true });
  await blue.focus();
  await page.keyboard.press('Enter');
  assert.equal(await blue.getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#color-result').innerText(), /azul/i);
  await green.focus();
  await page.keyboard.press('Space');
  assert.equal(await blue.getAttribute('aria-pressed'), 'false');
  assert.equal(await green.getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#color-result').innerText(), /verde/i);
  await page.getByRole('button', { name: 'Limpar escolha' }).click();
  assert.equal(await green.getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Passear pelo jardim' }).click();
  assert.match(await page.locator('#story-result').innerText(), /passearam/i);
  await page.getByRole('button', { name: 'Descansar juntas' }).click();
  assert.match(await page.locator('#story-result').innerText(), /descansaram/i);
  const sound = page.locator('#sound-result');
  const swap = page.locator('#sound-swap');
  const soundStart = await sound.innerText();
  assert(await swap.isHidden());
  for (const [label, word] of [
    ['Mãos', /esfregue/i],
    ['Chuva', /gotas/i],
    ['Sem som', /silêncio/i],
  ]) {
    const choice = page.getByRole('button', { name: label, exact: true });
    await choice.focus();
    await page.keyboard.press('Space');
    assert.match(await sound.innerText(), word);
    assert.equal(await page.locator('[data-sound][aria-pressed=true]').count(), 1);
    assert(await swap.isVisible());
    await swap.click();
    assert.match(await sound.innerText(), /criança/i);
    assert.equal(await swap.innerText(), 'Voltar à proposta');
    await swap.click();
    assert.match(await sound.innerText(), word);
  }
  await page.locator('#sound-clear').click();
  assert.equal(await sound.innerText(), soundStart);
  assert(await swap.isHidden());
  await page.getByRole('button', { name: 'Chuva', exact: true }).click();
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.equal(await page.locator('audio, video, input').count(), 0);
  await page.reload();
  assert.equal(await sound.innerText(), soundStart);
  assert(await swap.isHidden());
  assert.match(await page.locator('#story-result').innerText(), /inventar outra ideia/i);
  assert.equal(
    await page.getByRole('button', { name: 'Descansar juntas' }).getAttribute('aria-pressed'),
    'false',
  );
  assert.deepEqual(external, []);
  await page.close();
});

test('touch and keyboard controls remain visible and usable at five viewports', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto(origin + base + 'index.html');
    await page.getByRole('button', { name: 'Amarelo', exact: true }).tap();
    assert.equal(
      await page.getByRole('button', { name: 'Amarelo', exact: true }).getAttribute('aria-pressed'),
      'true',
    );
    await page.getByRole('button', { name: 'Chuva', exact: true }).tap();
    assert.match(await page.locator('#sound-result').innerText(), /gotas/i);
    await page.locator('#sound-swap').tap();
    assert.match(await page.locator('#sound-result').innerText(), /criança/i);
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    assert.ok(dimensions.scroll <= dimensions.width, `${width}x${height}: horizontal overflow`);
    for (const button of await page.locator('button').all()) {
      const box = await button.boundingBox();
      assert.ok(
        box && box.height >= 48 && box.width >= 48 && box.x >= 0 && box.x + box.width <= width + 1,
        `${width}x${height}: control size/position`,
      );
    }
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS) {
      await mkdir(process.env.APRINCAR_PREVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({
        path: `${process.env.APRINCAR_PREVIEW_SCREENSHOTS}/exploracoes-${width}x${height}.png`,
        fullPage: true,
      });
    }
    await page.close();
  }
});
