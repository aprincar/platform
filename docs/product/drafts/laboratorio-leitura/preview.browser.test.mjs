import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { atividades } from './atividades.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const files = new Map([
  ['/docs/product/drafts/laboratorio-leitura/preview.html', 'text/html'],
  ['/docs/product/drafts/laboratorio-leitura/preview.css', 'text/css'],
  ['/docs/product/drafts/laboratorio-leitura/preview.mjs', 'text/javascript'],
  ['/docs/product/drafts/laboratorio-leitura/atividades.mjs', 'text/javascript'],
  ['/docs/product/drafts/oficina-matematica/preview.css', 'text/css'],
]);
for (const weight of [400, 700]) {
  for (const subset of ['latin', 'latin-ext']) {
    files.set(`/apps/app/src/assets/fonts/poppins-${weight}-${subset}.woff2`, 'font/woff2');
  }
}
const server = createServer(async (req, res) => {
  // The path comes from the list above, never from the request.
  const [path, type] = [...files].find(([name]) => name === req.url) ?? [];
  if (!path) return res.writeHead(404).end();
  try {
    const data = await readFile(resolve(root, `.${path}`));
    res.writeHead(200, { 'content-type': type }).end(data);
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((resolveServer) => server.listen(0, '127.0.0.1', resolveServer));
const url = `http://127.0.0.1:${server.address().port}/docs/product/drafts/laboratorio-leitura/preview.html`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
test.after(async () => {
  await browser.close();
  await new Promise((resolveClose) => server.close(resolveClose));
});

test('five scenarios preserve sources, neutral feedback, and uncollected reasoning', async () => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  for (const atividade of atividades) {
    await page.locator('#atividade').selectOption(atividade.id);
    assert.equal(await page.locator('#fontes article').count(), atividade.fontes.length);
    assert.equal(await page.locator('#justificativa').textContent(), atividade.justificativa);
    await page.getByRole('button', { name: 'Conferir escolha' }).click();
    assert.match(await page.getByRole('status').innerText(), /Escolha uma alternativa/);
    const errada = atividade.opcoes.find((option) => option.id !== atividade.respostaEstruturada);
    await page.locator(`input[name=escolha][value="${errada.id}"]`).check();
    assert.equal(await page.getByRole('status').innerText(), '');
    await page.getByRole('button', { name: 'Conferir escolha' }).click();
    assert.match(await page.getByRole('status').innerText(), /ainda não corresponde/);
    await page.locator(`input[name=escolha][value="${atividade.respostaEstruturada}"]`).check();
    await page.getByRole('button', { name: 'Conferir escolha' }).click();
    assert.match(await page.getByRole('status').innerText(), /pendentes de revisão humana/);
    assert.equal(await page.locator('textarea').count(), 0);
    assert.equal(await page.locator('#rubrica li').count(), atividade.rubrica.length);
  }
  await page.reload();
  assert.equal(await page.locator('#atividade').inputValue(), atividades[0].id);
  assert.equal(await page.locator('input[name=escolha]:checked').count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('keyboard and touch operate the same choices', async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(url);
  await page.locator('#atividade').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#atividade').inputValue(), atividades[1].id);
  await page.getByText(atividades[1].opcoes[0].texto, { exact: true }).tap();
  assert.equal(await page.locator('input[name=escolha]:checked').inputValue(), atividades[1].opcoes[0].id);
  await page.getByRole('button', { name: 'Conferir escolha' }).focus();
  await page.keyboard.press('Enter');
  assert.match(await page.getByRole('status').innerText(), /ainda não corresponde/);
  await page.close();
});

test('layouts and targets fit at phone, landscape, tablet and desktop sizes', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(url);
    await page.locator('#atividade').selectOption('dados-biblioteca');
    const table = page.getByRole('table', { name: 'Empréstimos por semana' });
    assert.equal(await table.count(), 1);
    assert.deepEqual(await table.locator('tbody td:first-of-type').allTextContents(), [
      '12',
      '15',
      '9',
      '15',
    ]);
    const bars = table.locator('svg rect');
    assert.deepEqual(
      await bars.evaluateAll((ns) => ns.map((n) => Number(n.getAttribute('width')))),
      [12, 15, 9, 15],
    );
    assert.equal(await table.locator('tbody th[scope=row]').count(), 4);
    const dimensions = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
      controls: [...document.querySelectorAll('select, button, label.choice, summary')].map((node) => {
        const rect = node.getBoundingClientRect();
        return { width: rect.width, height: rect.height, left: rect.left, right: rect.right };
      }),
    }));
    assert.ok(dimensions.scroll <= dimensions.width, `${width}: horizontal overflow`);
    for (const control of dimensions.controls) {
      assert.ok(control.width >= 44 && control.height >= 44, `${width}: undersized control`);
      assert.ok(control.left >= 0 && control.right <= width, `${width}: clipped control`);
    }
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS) {
      await mkdir(process.env.APRINCAR_PREVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({
        path: `${process.env.APRINCAR_PREVIEW_SCREENSHOTS}/reading-${width}x${height}.png`,
        fullPage: true,
      });
    }
    await page.close();
  }
});

test('the answer position varies without changing which option is checked', async () => {
  const orders = [];
  for (const random of [0, 0.999]) {
    const page = await browser.newPage();
    await page.addInitScript((value) => {
      Math.random = () => value;
    }, random);
    await page.goto(url);
    orders.push(
      await page.locator('input[name=escolha]').evaluateAll((inputs) => inputs.map((input) => input.value)),
    );
    await page.locator(`input[name=escolha][value="${atividades[0].respostaEstruturada}"]`).check();
    await page.getByRole('button', { name: 'Conferir escolha' }).click();
    assert.match(await page.getByRole('status').innerText(), /pendentes de revisão humana/);
    await page.close();
  }
  assert.notEqual(
    orders[0].indexOf(atividades[0].respostaEstruturada),
    orders[1].indexOf(atividades[0].respostaEstruturada),
  );
  assert.deepEqual([...orders[0]].sort(), [...orders[1]].sort());
});
