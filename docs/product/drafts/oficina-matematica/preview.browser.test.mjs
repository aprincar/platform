import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { casos } from './gabaritos.fixture.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const allowed = {
  '/': ['preview.html', 'text/html'],
  '/preview.css': ['preview.css', 'text/css'],
  '/percursos.mjs': ['percursos.mjs', 'text/javascript'],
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
const browser =
  process.env.APRINCAR_PREVIEW_BROWSER === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({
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
    await page.getByLabel('Escolha uma situação').selectOption('reparticao-equipes');
    await page.getByLabel('Distribuir entre as quatro equipes').check();
    await page.evaluate(() => document.fonts.ready);
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.APRINCAR_PREVIEW_SCREENSHOTS, `equipes-${width}x${height}.png`),
        fullPage: true,
      });
    const fields = await page
      .locator('#plan-fields .fields input')
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
    assert.equal(fields.length, 4);
    for (let i = 1; i < fields.length; i++) {
      const distance = Math.abs(fields[i] - fields[i - 1]);
      assert.ok(
        distance < 1 || distance >= 48,
        `${width}px · campos da mesma linha desalinhados por ${distance}px`,
      );
    }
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

test('percursos por ano verificam a estratégia antes da resposta e oferecem comparação sem guardar dados', async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(url);
  const select = page.getByLabel('Escolha uma situação');
  assert.deepEqual(
    await select.locator('optgroup').evaluateAll((groups) => groups.map((g) => [g.label, g.children.length])),
    [
      ['Coleção inicial', 5],
      ['3º ano', 4],
      ['4º ano', 4],
      ['5º ano', 4],
    ],
  );
  await select.selectOption('mudas-1');
  assert.match(await page.locator('#context').textContent(), /3º ano.*1 de 2/);
  assert.equal(await page.locator('#ruler').isVisible(), false);
  await page.locator('#plan-fields input:visible').fill('73');
  await page.locator('#submit').tap();
  await page.locator('#answer').fill('55');
  await page.locator('#submit').tap();
  assert.equal(await page.locator('#comparison').isVisible(), true);
  await select.selectOption('ciclovia-1');
  assert.equal(await page.locator('#comparison').isVisible(), false);
  assert.equal(await page.locator('#marks span').count(), 9);
  assert.equal(await page.getByRole('img', { name: /0 m a 800 m.*8 intervalos.*3º/ }).count(), 1);
  const step = page.getByLabel('Quantos metros mede cada trecho?');
  await step.fill('101');
  await page.locator('#submit').tap();
  assert.match(await page.getByRole('status').innerText(), /Oito trechos/);
  assert.equal(await page.locator('#answer').isVisible(), false);
  await step.fill('100');
  await page.locator('#submit').tap();
  const answer = page.locator('#answer');
  await answer.fill('301');
  await page.locator('#submit').tap();
  assert.match(await page.getByRole('status').innerText(), /Conte os intervalos/);
  assert.equal(await page.locator('#comparison').isVisible(), false);
  await answer.fill('300');
  await page.locator('#submit').tap();
  assert.match(await page.locator('#comparison').innerText(), /três metades/);
  assert.match(await page.locator('#transfer').innerText(), /tira de papel/);
  await page.getByRole('button', { name: 'Tentar outro caminho' }).tap();
  assert.equal(await page.getByLabel('Dividir ao meio várias vezes').isChecked(), true);
  assert.equal(await page.locator('#comparison').isVisible(), false);
  await page.getByLabel('Quantos metros há em metade da ciclovia?').fill('400');
  await page.getByLabel('Quantos metros há em um quarto?').fill('200');
  await page.locator('#submit').tap();
  assert.equal(await answer.inputValue(), '');
  await answer.fill('300');
  await page.locator('#submit').tap();
  assert.equal(await page.locator('#comparison').isVisible(), true);
  await answer.fill('350');
  assert.equal(await page.locator('#submit').isVisible(), true);
  assert.equal(await page.locator('#comparison').isVisible(), false);
  assert.equal(await page.getByRole('status').innerText(), '');
  await page.getByRole('button', { name: 'Mudar os números' }).tap();
  assert.match(await page.locator('#context').textContent(), /4º ano.*2 de 2/);
  assert.equal(await step.inputValue(), '');
  assert.equal(await page.getByRole('img', { name: /640 m.*5º/ }).count(), 1);
  await select.selectOption('fita-1');
  assert.equal(await page.locator('#marks span').count(), 11);
  await page.getByLabel('Quantos centímetros indica o início do trecho?').fill('130');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'answer');
  await answer.fill('1,3501');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#comparison').isVisible(), false);
  await answer.fill('1,350000');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#comparison').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'compare-title');
  assert.equal(await page.locator('#submit').isVisible(), false);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'other');
  await select.selectOption('feira-colecoes');
  for (const id of ['alternate', 'ruler', 'comparison', 'context'])
    assert.equal(await page.locator('#' + id).isVisible(), false);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  await page.close();
});

test('a reta, os dois caminhos e a comparação ficam legíveis em retrato e paisagem', async () => {
  const page = await browser.newPage();
  await page.goto(url);
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.getByLabel('Escolha uma situação').selectOption('fita-1');
    await page.getByLabel('Voltar a partir do fim').check();
    for (const name of ['reta', 'comparacao']) {
      if (name === 'comparacao') {
        await page.getByLabel('Quantos centímetros indica o fim do trecho?').fill('140');
        await page.getByLabel('Quantos intervalos separam a marca do fim?').fill('5');
        await page.locator('#submit').click();
        await page.locator('#answer').fill('1.35');
        await page.locator('#submit').click();
        assert.equal(await page.locator('#comparison').isVisible(), true);
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `${name} ${width}×${height}`,
      );
      const small = await page
        .locator('button:visible, select, summary, .choice:visible, input:visible:not([type=radio])')
        .evaluateAll((elements) =>
          elements
            .filter((element) => {
              const { width, height } = element.getBoundingClientRect();
              return width < 48 || height < 48;
            })
            .map((element) => element.outerHTML),
        );
      assert.deepEqual(small, []);
      if (process.env.APRINCAR_PREVIEW_SCREENSHOTS)
        await page.screenshot({
          path: join(process.env.APRINCAR_PREVIEW_SCREENSHOTS, `${name}-${width}x${height}.png`),
          fullPage: true,
        });
    }
    await page.getByLabel('Escolha uma situação').selectOption('mudas-1');
  }
  await page.close();
});

test('os 48 percursos preenchem os controles corretos e oferecem comparação e transferência', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
  await page.goto(url);
  // Exercício do DOM com os gabaritos do Node, complementar aos gestos e ao teclado acima.
  const totals = await page.evaluate((examples) => {
    const get = (id) => document.getElementById(id);
    const select = get('situation');
    let completed = 0;
    for (const [id, answer, strategies] of examples) {
      for (const [key, steps] of Object.entries(strategies)) {
        select.value = id.replace(/-2$/, '-1');
        select.dispatchEvent(new Event('change'));
        if (id.endsWith('-2')) get('alternate').click();
        const radio = document.querySelector(`input[value="${key}"]`);
        radio.click();
        const fields = get('plan-fields').querySelectorAll('[data-strategy-panel]:not([hidden]) input');
        if (fields.length !== Object.keys(steps).length) throw new Error(`${id} · ${key} · campos`);
        fields.forEach((field, index) => {
          field.value = Object.values(steps)[index];
        });
        get('submit').click();
        if (get('answer-area').hidden) throw new Error(`${id} · ${key} · plano`);
        get('answer').value = answer;
        get('submit').click();
        if (get('comparison').hidden || !get('compare').textContent || !get('transfer').textContent)
          throw new Error(`${id} · ${key} · conferência`);
        if (document.documentElement.scrollWidth > innerWidth) throw new Error(`${id} · ${key} · largura`);
        completed++;
      }
    }
    return completed;
  }, casos);
  assert.equal(totals, 48);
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
