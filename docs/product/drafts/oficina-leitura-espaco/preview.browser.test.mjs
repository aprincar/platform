import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { renderPreview } from '../../../../validation/review/previews.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const base = '/docs/product/drafts/oficina-leitura-espaco/';
const allowed = new Map([
  ...['preview.html', 'preview.css', 'preview.mjs', 'atividades.mjs', 'situacoes.mjs'].map((name) => [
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
const browser =
  process.env.APRINCAR_PREVIEW_BROWSER === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({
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
  console.log(browser.browserType().name(), browser.version());
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: width < 1000,
      reducedMotion: 'reduce',
    });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const capturar = async (id) => {
      const geometry = await page
        .locator('button:visible,select:visible,.choice:visible,summary:visible')
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return {
              name: node.id || node.getAttribute('aria-label') || node.textContent,
              x,
              y,
              width,
              height,
            };
          }),
        );
      for (const [i, box] of geometry.entries()) {
        assert.ok(box.width >= 48 && box.height >= 48, JSON.stringify(box));
        assert.ok(box.x >= 0 && box.x + box.width <= width + 0.1, JSON.stringify(box));
        for (const other of geometry.slice(i + 1)) {
          assert.ok(
            box.x + box.width <= other.x ||
              other.x + other.width <= box.x ||
              box.y + box.height <= other.y ||
              other.y + other.height <= box.y,
            JSON.stringify([box, other]),
          );
        }
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${id} overflows at ${width}`,
      );
      if (screenshots)
        await page.screenshot({ path: `${screenshots}/${id}-${width}x${height}.png`, fullPage: true });
    };
    for (const id of ['historia', 'mapa', 'cubo', 'bilhete']) {
      await page.locator('#atividade').selectOption(id);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `${id} overflows at ${width}`,
      );
      await capturar(id);
      // Also measure every progressive action in its actual visible state.
      if (id === 'mapa') {
        for (const dir of ['leste', 'norte', 'norte', 'norte', 'leste', 'leste'])
          await page.locator('[data-direcao=' + dir + ']').tap();
        await page.locator('#conferir-mapa').tap();
        await capturar('percorrido');
      }
      if (id === 'cubo') {
        for (const n of [0, 5, 10, 11, 16, 21]) await page.locator('#cubo-grade button').nth(n).tap();
        await page.locator('#conferir-cubo').tap();
        await page.locator('#primeira').selectOption({ label: 'A' });
        await page.locator('#segunda').selectOption({ label: 'K' });
        await page.locator('#conferir-opostas').tap();
        await capturar('dobrado');
      }
      if (id === 'bilhete') {
        await page.locator('#dica-bilhete').tap();
        await page.locator('#parecer').selectOption('Passos');
        await capturar('revisao');
      }
      for (const element of await page.locator(`#${id} button`).all()) {
        const box = await element.boundingBox();
        assert.ok(box && box.width >= 48 && box.height >= 48, `${id} target at ${width}`);
      }
    }
    await page.locator('#genero').selectOption('conto');
    await page.locator('#achado').selectOption('um mapa rasgado');
    await page.locator('#dica-bilhete').tap();
    await page.locator('#parecer').selectOption('Final');
    await capturar('conto');
    await page.locator('#atividade').selectOption('cubo');
    await page.locator('#limpar-cubo').click();
    const cell = page.getByRole('button', { name: 'Linha 1, coluna 2' });
    await cell.focus();
    await page.keyboard.press('Space');
    assert.equal(await cell.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Linha 2, coluna 2' }).tap();
    assert.equal(await page.locator('#cubo-contagem').innerText(), '2 de 6 quadrados escolhidos.');
    await page.close();
  }
});

test('a rota é manipulável, não atravessa barreiras e vira um bilhete para revisão presencial', async () => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 720 },
    hasTouch: true,
    isMobile: true,
  });
  const select = (id) => page.locator('#atividade').selectOption(id);
  await page.goto(url);
  await select('mapa');
  const mapa = page.locator('#mapa-grade');
  assert.equal(await mapa.getByRole('button').count(), 16);
  const atual = () => mapa.locator('[aria-current="location"]').getAttribute('aria-label');
  const passo = (linha, coluna) =>
    mapa.getByRole('button', { name: new RegExp(`Linha ${linha}, coluna ${coluna}`) });
  await passo(1, 4).tap();
  assert.match(await page.locator('#mapa-status').innerText(), /vizinha/);
  assert.match(await atual(), /Início/);
  await passo(3, 1).focus();
  await page.keyboard.press('Enter');
  assert.match(await atual(), /Linha 3, coluna 1/);
  await page.keyboard.press('ArrowUp');
  assert.match(await page.locator('#mapa-status').innerText(), /bloqueado/);
  assert.match(await atual(), /Linha 3, coluna 1/);
  await page.keyboard.press('ArrowRight');
  assert.match(await atual(), /Jardim/);
  await page.locator('#desfazer').tap();
  assert.match(await atual(), /Linha 3, coluna 1/);
  for (const [r, c] of [
    [3, 2],
    [3, 3],
    [3, 4],
    [2, 4],
    [1, 4],
  ])
    await passo(r, c).tap();
  assert.match(await atual(), /Biblioteca/);
  await page.locator('#conferir-mapa').tap();
  await page.locator('#usar-rota').tap();
  assert.equal(await page.locator('#atividade').inputValue(), 'bilhete');
  assert.deepEqual(await page.locator('#roteiro li').allTextContents(), [
    'Vá 1 casa para o norte.',
    'Vá 3 casas para o leste.',
    'Vá 2 casas para o norte.',
  ]);
  await page.locator('#dica-bilhete').tap();
  await page.locator('#parecer').selectOption('Passos');
  assert.match(await page.locator('#orientacao').innerText(), /passo/);
  await select('mapa');
  await page.locator('#desfazer').tap();
  await select('bilhete');
  assert.equal(await page.locator('#roteiro li').count(), 0);
  assert.equal(await page.locator('#parecer').inputValue(), '');
  assert.equal(await page.locator('textarea,input[type=text],[contenteditable]').count(), 0);
  await page.close();
});

test('uma rede com cinco linhas permite conferir faces opostas sem revelar antes da previsão', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(url);
  await page.locator('#atividade').selectOption('cubo');
  const cells = page.locator('#cubo-grade button');
  assert.equal(await cells.count(), 25);
  for (const i of [0, 5, 10, 11, 16, 21]) await cells.nth(i).click();
  await page.locator('#conferir-cubo').click();
  assert.match(await page.locator('#cubo-status').innerText(), /formar as seis faces/);
  assert.equal(await page.locator('#opostas-status').innerText(), '');
  await page.locator('#primeira').selectOption({ label: 'A' });
  await page.locator('#segunda').selectOption({ label: 'F' });
  await page.locator('#conferir-opostas').click();
  assert.match(await page.locator('#opostas-status').innerText(), /vizinhas/);
  await page.locator('#segunda').selectOption({ label: 'K' });
  await page.locator('#conferir-opostas').click();
  assert.match(await page.locator('#opostas-status').innerText(), /A e K ficam em lados opostos/);
  await cells.first().click();
  assert.ok(await page.locator('#opostas').isHidden());
  await page.close();
});

test('prévia autocontida sem rede permite nova leitura, continuação autoral e revisão humana', async () => {
  const page = await browser.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (req) => requests.push(req.url()));
  await page.context().setOffline(true);
  await page.setContent(renderPreview('oficina-leitura-espaco'));
  assert.equal(await page.locator('#outra-leitura').count(), 1);
  await page.locator('#outra-leitura').click();
  await page.getByLabel('papel', { exact: true }).check();
  await page.getByLabel('duas caixas', { exact: true }).check();
  await page.getByRole('button', { name: 'Conferir escolhas' }).click();
  assert.equal((await page.locator('#leitura-status').innerText()).match(/informação aparece/g)?.length, 2);
  assert.match(await page.locator('#justificativa').innerText(), /Qual frase/);
  await page.locator('#atividade').selectOption('bilhete');
  await page.locator('#genero').selectOption('conto');
  await page.locator('#personagem').selectOption({ label: 'Lia' });
  await page.locator('#achado').selectOption('uma chave');
  assert.match(await page.locator('#inicio-conto').innerText(), /Lia encontrou uma chave/);
  await page.locator('#dica-bilhete').click();
  await page.locator('#parecer').selectOption('Final');
  assert.match(await page.locator('#orientacao').innerText(), /final/);
  await page.locator('#achado').selectOption('um envelope');
  assert.equal(await page.locator('#orientacao').innerText(), '');
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  await page.close();
});

test('o texto ampliado preserva os alvos e o teclado sinaliza o foco', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
  await page.goto(url);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'atividade');
  assert.equal(await page.locator('#atividade').evaluate((el) => getComputedStyle(el).outlineWidth), '3px');
  for (const id of ['historia', 'mapa', 'cubo', 'bilhete']) {
    await page.locator('#atividade').selectOption(id);
    if (id === 'bilhete') {
      await page.locator('#genero').selectOption('conto');
      await page.locator('#achado').selectOption('um mapa rasgado');
      await page.locator('#dica-bilhete').click();
      await page.locator('#parecer').selectOption('Final');
    }
    const cortadas = await page.locator('select:visible').evaluateAll((nodes) => {
      const ctx = document.createElement('canvas').getContext('2d');
      const falhas = [];
      for (const select of nodes) {
        const css = getComputedStyle(select);
        ctx.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
        const largura = select.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 22;
        for (const opcao of select.options) {
          const tamanho = ctx.measureText(opcao.label).width;
          if (tamanho > largura) falhas.push([select.id, opcao.label, largura, tamanho]);
        }
      }
      return falhas;
    });
    assert.deepEqual(cortadas, []);
    const path = process.env.APRINCAR_PREVIEW_SCREENSHOTS;
    if (path) await page.screenshot({ path: path + '/zoom-' + id + '-320x720.png', fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    assert.ok(
      await page
        .locator('button:visible')
        .evaluateAll((nodes) =>
          nodes.every(
            (node) => node.getBoundingClientRect().width >= 48 && node.getBoundingClientRect().height >= 48,
          ),
        ),
    );
  }
  await page.close();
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
