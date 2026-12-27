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
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'situation');
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.APRINCAR_PREVIEW_SCREENSHOTS, `preview-${width}x${height}.png`),
        fullPage: true,
      });
    await page.getByLabel('Escolha uma situação').selectOption('reta-fracao');
    await page.getByLabel('Usar uma representação decimal').check();
    await page.getByLabel('Quantos centésimos representam três quartos?').fill('75');
    await page.getByRole('button', { name: 'Continuar' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const decimalBounds = await page.getByLabel('Escreva a posição em forma decimal').boundingBox();
    assert.ok(decimalBounds.height >= 48 && decimalBounds.width >= 48);
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.APRINCAR_PREVIEW_SCREENSHOTS, `fracao-${width}x${height}.png`),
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

test('outras situações aceitam estratégias estruturadas e distinguem processo de resultado', async () => {
  const cases = [
    [
      'reparticao-equipes',
      'Distribuir entre as quatro equipes',
      [
        ['Equipe 1', '9'],
        ['Equipe 2', '9'],
        ['Equipe 3', '9'],
        ['Equipe 4', '9'],
      ],
      [['Quantos marcadores cada equipe recebe?', '9']],
    ],
    [
      'reparticao-equipes',
      'Conferir com multiplicação',
      [
        ['Quantos marcadores por equipe?', '9'],
        ['Qual é o total nas quatro equipes?', '36'],
      ],
      [['Quantos marcadores cada equipe recebe?', '9']],
    ],
    [
      'reta-fracao',
      'Usar uma fração equivalente',
      [
        ['Numerador da fração de planejamento', '3'],
        ['Denominador da fração de planejamento', '4'],
      ],
      [
        ['Numerador da resposta', '6'],
        ['Denominador da resposta', '8'],
      ],
    ],
    [
      'reta-fracao',
      'Usar uma representação decimal',
      [['Quantos centésimos representam três quartos?', '75']],
      [['Escreva a posição em forma decimal', '0,75']],
    ],
    [
      'sequencia-constante',
      'Encontrar a diferença entre vizinhos',
      [['Quanto aumenta em cada passo?', '4']],
      [['Qual é o próximo número?', '21']],
    ],
    [
      'sequencia-constante',
      'Observar os três saltos',
      [
        ['Salto 1', '4'],
        ['Salto 2', '4'],
        ['Salto 3', '4'],
      ],
      [['Qual é o próximo número?', '21']],
    ],
    [
      'igualdade-parcelas',
      'Separar os grupos',
      [
        ['Quantos grupos restam?', '2'],
        ['Qual é o valor desses grupos?', '12'],
      ],
      [['Qual quantidade completa a igualdade?', '12']],
    ],
    [
      'igualdade-parcelas',
      'Comparar os dois produtos',
      [
        ['Quanto é 6 × 7?', '42'],
        ['Quanto é 6 × 5?', '30'],
      ],
      [['Qual quantidade completa a igualdade?', '12']],
    ],
  ];
  const page = await browser.newPage();
  await page.goto(url);
  for (const [id, strategy, plan, answers] of cases) {
    await page.getByLabel('Escolha uma situação').selectOption(id);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'problem-title');
    await page.getByLabel(strategy).check();
    for (const [label, value] of plan) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Continuar' }).click();
    for (const [label, value] of answers) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Conferir', exact: true }).click();
    assert.match(
      await page.getByRole('status').innerText(),
      /estratégia e o resultado combinam/,
      `${id} ${strategy}`,
    );
  }
  await page.getByLabel('Escolha uma situação').selectOption('sequencia-constante');
  await page.getByLabel('Quanto aumenta em cada passo?').fill('5');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Qual é o próximo número?').fill('21');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /Compare números vizinhos/);
  await page.getByRole('button', { name: 'Voltar à estratégia' }).click();
  await page.getByLabel('Quanto aumenta em cada passo?').fill('4');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Qual é o próximo número?').fill('22');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /Aplique o mesmo salto/);
  await page.getByLabel('Escolha uma situação').selectOption('reta-fracao');
  await page.getByLabel('Usar uma representação decimal').check();
  await page.getByLabel('Quantos centésimos representam três quartos?').fill('75');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Escreva a posição em forma decimal').fill('outra');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /ou explique outra representação/);
  await page.close();
});

test('feedback is cleared as the answer or plan changes', async () => {
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByLabel('Quantos cartões há nas sete cestas?').fill('28');
  await page.getByRole('button', { name: 'Continuar' }).click();
  const answer = page.getByLabel(/Quantos cartões há ao todo/);
  await answer.fill('31');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /estratégia e o resultado combinam/);
  await answer.fill('30');
  assert.equal(await page.getByRole('status').innerText(), '');
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  assert.match(await page.getByRole('status').innerText(), /junte os três/);
  await page.getByRole('button', { name: 'Voltar à estratégia' }).click();
  await page.getByLabel('Quantos cartões há nas sete cestas?').fill('');
  await page.getByRole('button', { name: 'Continuar' }).click();
  assert.match(await page.getByRole('status').innerText(), /Preencha/);
  await page.getByLabel('Quantos cartões há nas sete cestas?').fill('28');
  assert.equal(await page.getByRole('status').innerText(), '');
  await page.close();
});
