import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { situacoes } from './desafios.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const files = {
  '/': ['preview.html', 'text/html'],
  '/preview.css': ['preview.css', 'text/css'],
  '/preview.mjs': ['preview.mjs', 'text/javascript'],
  '/desafios.mjs': ['desafios.mjs', 'text/javascript'],
};
for (const weight of [400, 700])
  for (const subset of ['latin', 'latin-ext']) {
    const name = `poppins-${weight}-${subset}.woff2`;
    files[`/apps/app/src/assets/fonts/${name}`] = [
      `../../../../apps/app/src/assets/fonts/${name}`,
      'font/woff2',
    ];
  }
const server = createServer(async (req, res) => {
  if (!files[req.url]) return res.writeHead(404).end();
  try {
    res.writeHead(200, { 'content-type': files[req.url][1] });
    res.end(await readFile(join(dir, files[req.url][0])));
  } catch {
    res.writeHead(500).end();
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
function solutions(t) {
  const d = t.dados;
  if (t.tipo === 'percentual') {
    const parte = (d.total * d.percentual) / 100;
    return [
      { umPorCento: d.total / 100, parte, answer: parte },
      { dezPorCento: d.total / 10, cincoPorCento: d.total / 20, parte, answer: parte },
    ];
  }
  if (t.tipo === 'proporcao') {
    const total = (d.itens / d.grupos) * d.alvo;
    return [
      { porModulo: d.itens / d.grupos, total, answer: total },
      { produto: d.itens * d.alvo, divisor: d.grupos, total, answer: total },
    ];
  }
  if (t.tipo === 'fracao') {
    const inicial = (100 * d.numerador) / d.denominador,
      answer = inicial - d.corte;
    return [
      { unidade: 100 / d.denominador, inicial, answer },
      { inicial, retirada: d.corte, answer },
    ];
  }
  if (t.tipo === 'programa') {
    const ida = d.avanco * d.vezes,
      recuo = d.volta * d.vezes,
      deslocamento = ida - recuo,
      answer = d.inicio + deslocamento;
    return [
      { saldo: d.avanco - d.volta, deslocamento, answer },
      { ida, recuo, answer },
    ];
  }
  if (t.tipo === 'malha') {
    const { linhas: l, colunas: c } = d,
      compartilhadas = (l - 1) * c + (c - 1) * l,
      isoladas = 4 * l * c,
      answer = isoladas - compartilhadas;
    return [
      { horizontais: c * (l + 1), verticais: l * (c + 1), answer },
      { isoladas, compartilhadas, answer },
    ];
  }
  const valorX = (d.igualdade - d.termo) / d.coeficiente;
  return [
    { subtracao: d.igualdade - d.termo, valorX, answer: valorX },
    { valorX, ladoEsquerdo: d.igualdade, answer: valorX },
  ];
}

test('as 48 estratégias das situações iniciais aceitam passos válidos, distinguem erros e não aceitam campos vazios', async () => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url);
  for (const task of situacoes) {
    await page.locator('#situation').selectOption(task.id);
    for (const [index, values] of solutions(task).entries()) {
      await page.locator('input[name=estrategia]').nth(index).check();
      await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
      assert.match(await page.locator('#feedback').innerText(), /Confira os campos/);
      for (const [key, value] of Object.entries(values))
        await page.locator(key === 'answer' ? '#answer' : `[name="${key}"]`).fill(String(value));
      await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
      assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'concluida');
      await page.locator('#answer').fill(String(values.answer + 1));
      await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
      assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'resultado');
      await page.getByRole('button', { name: 'Limpar respostas' }).click();
    }
  }
  await page.locator('#situation').selectOption('orcamento-6');
  await page.locator('[name=umPorCento]').fill('5');
  await page.locator('[name=parte]').fill('60');
  await page.locator('#answer').fill('60');
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'processo');
  await page.locator('#answer').fill('-1');
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'entrada');
  assert.deepEqual(errors, []);
  await page.close();
});

test('teclado, alternativa não modelada e layout em dispositivos emulados', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 600,
      isMobile: width < 600,
    });
    await page.goto(url);
    await page.locator('#situation').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('details').getAttribute('open'), '');
    assert.match(await page.locator('details').innerText(), /não a verifica automaticamente/);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `overflow ${width}`,
    );
    await page.locator('#situation').selectOption('malha-9');
    assert.equal(await page.locator('svg rect').count(), 30);
    await page.locator('#answer').fill('8');
    await page.locator('#variant').selectOption('3');
    assert.equal(await page.locator('svg rect').count(), 40);
    assert.equal(await page.locator('#answer').inputValue(), '');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const sizes = await page
      .locator('button, select, input[type=text]')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    assert.ok(
      sizes.every((h) => h >= 48),
      `alvo pequeno ${width}: ${sizes}`,
    );
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
      await page.screenshot({
        path: `${process.env.APRINCAR_PREVIEW_SCREENSHOTS}/preview-${width}x${height}.png`,
        fullPage: true,
      });
    await page.close();
  }
});

test('editing a checked response clears stale feedback and result state', async () => {
  const page = await browser.newPage();
  await page.goto(url);
  const values = solutions(situacoes[0])[0];
  for (const [key, value] of Object.entries(values))
    await page.locator(key === 'answer' ? '#answer' : `[name="${key}"]`).fill(String(value));
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'concluida');
  await page.locator('#answer').fill(String(values.answer + 1));
  assert.equal(await page.locator('#feedback').innerText(), '');
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), null);
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), 'resultado');
  await page.locator('[name=umPorCento]').fill('9');
  assert.equal(await page.locator('#feedback').innerText(), '');
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), null);
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  await page.locator('input[name=estrategia]').nth(1).check();
  assert.equal(await page.locator('#feedback').innerText(), '');
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), null);
  await page.getByRole('button', { name: 'Conferir passos e resposta' }).click();
  await page.getByRole('button', { name: 'Limpar respostas' }).click();
  assert.equal(await page.locator('#feedback').innerText(), '');
  assert.equal(await page.locator('#feedback').getAttribute('data-result'), null);
  await page.close();
});
