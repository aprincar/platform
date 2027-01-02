import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const url = pathToFileURL('dist/journeys/index.html').href;
const output = process.env.JOURNEY_REPORT || 'test-results/journeys';
mkdirSync(output, { recursive: true });

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' • five journeys with no network or progress writes', async () => {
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
    try {
      const page = await browser.newPage({ offline: true, hasTouch: true });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (req) => {
        if (/^https?:/.test(req.url())) errors.push(req.url());
      });
      page.setDefaultTimeout(20000);
      await page.addInitScript(() => {
        for (const [target, name] of [
          [IDBFactory.prototype, 'open'],
          [Storage.prototype, 'setItem'],
          [Storage.prototype, 'removeItem'],
          [Storage.prototype, 'clear'],
        ])
          target[name] = () => {
            throw new Error('Unexpected storage access');
          };
      });
      await page.goto(url);
      const click = async (name) => page.getByRole('button', { name, exact: true }).tap();
      const verify = async (text) =>
        page.getByText(text, { exact: false }).first().waitFor({ state: 'visible' });
      const capture = async (name) => {
        await page.evaluate(() => document.fonts.ready);
        const bad = await page.evaluate(() => [
          ...(document.documentElement.scrollWidth > innerWidth ? ['overflow'] : []),
          ...[...document.querySelectorAll('button,input,select')]
            .filter((e) => e.offsetWidth < 48 || e.offsetHeight < 48)
            .map((e) => e.outerHTML),
        ]);
        assert.deepEqual(bad, []);
        await page.screenshot({ path: output + '/' + engine.name() + '-' + name + '.png', fullPage: true });
      };
      for (const width of [320, 390, 430, 568, 844, 768, 820, 1280, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 568 ? 320 : width === 844 ? 390 : width < 700 ? 844 : width < 1000 ? 1180 : 900,
        });
        await page.emulateMedia({ colorScheme: width === 430 ? 'dark' : 'light', reducedMotion: 'reduce' });
        await page.reload();
        await page.waitForSelector('nav');
        await capture(width + '-inicio');
        await click('2–3 anos');
        await verify('Pares de meias');

        await click('Pares de meias');
        await verify('dois pares de meias');
        await capture(width + '-cartoes');
        await click('Marcar observação');
        await verify('Observação marcada');
        await click('Voltar à jornada');
        await click('4–5 anos');
        await click('Rimas e sons de palavras');
        await verify('bola, mola e gato');
        const support = page.getByRole('combobox', { name: 'Como acompanhar a criança agora?' });
        await support.selectOption('experimentar');
        await verify('Ofereça duas palavras');
        await support.selectOption('transferir');
        await verify('Aceitem palavras inventadas');
        await capture(width + '-mediacao');
        await click('Outro contexto');
        await verify('mão, pão e meia');
        await click('Voltar à jornada');
        await click('6–7 anos');
        await click('Palavras em contexto');
        assert.equal(await support.inputValue(), 'modelar');
        await verify('Leia o bilhete junto');
        await capture(width + '-palavras');
        await click('Voltar à jornada');
        await click('8–10 anos');
        await click('O mapa da feira de invenções');
        await click('jardim');
        await verify('Releia');
        await click('biblioteca');
        await verify('aparece no texto');
        await click('Voltar à jornada');
        await click('Uma ponte para o vento');
        await click('madeira');
        await verify('Releia');
        await page.getByRole('button', { name: 'papel', exact: true }).press('Enter');
        await verify('aparece no texto');
        await verify('A justificativa aguarda revisão humana');
        await capture(width + '-ponte');
        await click('Voltar à jornada');
        await click('A fita de medição');
        await page.locator('summary').tap();
        await verify('Relacionar centímetros a centésimos de metro');
        await capture(width + '-medicao');
        const field = page.getByRole('textbox').first();
        await field.fill('131');
        await click('Continuar');
        await verify('Cada metro tem cem centímetros');
        await field.fill('130');
        await field.press('Enter');
        assert.equal(await field.evaluate((el) => el === document.activeElement), true);
        await field.fill('1,35');
        await click('Conferir');
        await verify('Compare os caminhos');
        await verify('Escolha outro traço de uma régua');
        await capture(width + '-transferencia');
        await click('Rever a estratégia');
        assert.equal(await field.inputValue(), '130');
        await page.getByRole('button', { name: 'Voltar a partir do fim' }).press('Enter');
        assert.equal(await page.getByRole('textbox').count(), 2);
        await page.getByRole('combobox', { name: 'Variação dos números' }).selectOption({ index: 1 });
        assert.equal(await field.inputValue(), '');
        await verify('2,40 m');
        await click('Voltar à jornada');
        await click('Caminho até a biblioteca');
        for (const dir of ['Leste', 'Norte', 'Norte', 'Norte', 'Leste', 'Leste']) await click(dir);
        await click('Conferir');
        await verify('chega à biblioteca');
        await capture(width + '-mapa');
        await click('Voltar à jornada');
        await click('Planificação do cubo');
        for (const id of [2, 6, 7, 8, 9, 12]) await click('Casa ' + id);
        await click('Conferir');
        await verify('ligados pelas bordas');
        for (const id of [9, 12, 5, 10]) await click('Casa ' + id);
        await click('Conferir');
        await verify('seis faces');
        assert.ok(
          await page.locator('.board button[aria-pressed=true]').evaluateAll(
            (buttons) =>
              buttons.length === 6 &&
              buttons.every((btn) => {
                const style = getComputedStyle(btn);
                const luminance = (value) =>
                  value
                    .match(/[0-9]+/g)
                    .slice(0, 3)
                    .map((v) => Number(v) / 255)
                    .reduce(
                      (sum, v, i) =>
                        sum +
                        [0.2126, 0.7152, 0.0722][i] *
                          (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
                      0,
                    );
                const l = [luminance(style.color), luminance(style.backgroundColor)];
                return (Math.max(...l) + 0.05) / (Math.min(...l) + 0.05) >= 4.5;
              }),
          ),
          'Selected cube faces must remain legible',
        );
        await capture(width + '-cubo');
        await click('Voltar à jornada');
        await click('11–14 anos');
        await click('Orçamento • 6º ano');
        const fill = async (...values) => {
          for (const [i, value] of values.entries()) await page.getByRole('textbox').nth(i).fill(value);
        };
        await fill('3', '60', '60');
        await click('Conferir');
        await verify('Confira o valor');
        await fill('4', '60', '60');
        await click('Conferir');
        await verify('coerentes');
        await capture(width + '-calculo');
        await click('Voltar à jornada');
        await click('Estruturas em malha • 9º ano');
        await page.getByRole('combobox', { name: 'Versão do desafio' }).selectOption({ index: 2 });
        assert.equal(await page.locator('svg[role=img] rect').count(), 40);
        await fill('48', '45', '93');
        await click('Conferir');
        await verify('coerentes');
        await capture(width + '-malha');
        await click('Voltar à jornada');
        await click('Programa no papel • 6º ano');
        await fill('3', '9', '11');
        await click('Conferir');
        await verify('coerentes');
        await click('Voltar à jornada');
        await click('Frações e decimais • 6º ano');
        await fill('25', '75', '70');
        await click('Conferir');
        await verify('coerentes');
        await click('Voltar à jornada');
        await click('Comparar textos');
        await page.getByRole('button', { name: /Em cada consulta/ }).press('Enter');
        await verify('pendente de revisão');
        await capture(width + '-leitura');
        await click('Voltar à jornada');
        await click('Hipótese e investigação');
        const year = page.getByRole('combobox', { name: 'Ano proposto' });
        await year.selectOption('9º ano');
        await click('Usar fonte A');
        await click('Usar fonte B');
        const supported = page.getByRole('button', { name: /Usar tarefas equivalentes/ });
        await supported.press('Enter');
        await verify('Justificativa não avaliada');
        await click('Preparar revisão');
        await verify('Revisão em dupla');
        const sheet = page.locator('.investigation > div').filter({
          has: page.getByRole('heading', { name: 'Revisão em dupla' }),
        });
        await sheet.getByText(/Três tempos em segundos foram 40/).waitFor({ state: 'visible' });
        await sheet.getByText(/Três tempos em segundos foram 25/).waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Relaciona a diferença/ }).press('Space');
        await verify('avaliação final continua pendente');
        await capture(width + '-investigacao');
        await click('Rever a escolha');
        assert.equal(await supported.evaluate((el) => el === document.activeElement), true);
        await click('Usar fonte B');
        await click('Preparar revisão');
        await verify('Há outra fonte no enunciado');
        assert.equal(await sheet.getByText(/Três tempos em segundos foram 25/).count(), 0);
        assert.equal(await sheet.getByText(/Três tempos em segundos foram 40/).isVisible(), true);
        await year.selectOption('7º ano');
        await verify('aviões de papel');
        assert.equal(await page.locator('article [aria-pressed=true]').count(), 0);
        await click('Voltar à jornada');
        await click('Interpretar dados');
        const loans = page.getByRole('table', { name: 'Empréstimos por semana' });
        assert.deepEqual(await loans.locator('tbody td').allTextContents(), ['12', '15', '9', '15']);
        await click('As semanas 2 e 4 tiveram a mesma quantidade de empréstimos.');
        await verify('pendente de revisão');
        await capture(width + '-grafico');
        await click('Voltar à jornada');
        await click('Projeto de mural');
        await fill('6', '10');
        await click('Conferir');
        await verify('Conte quantas peças');
        await page.getByRole('combobox', { name: 'Colunas', exact: true }).selectOption('3');
        await click('Conferir');
        await verify('atende às condições');
        await capture(width + '-painel');
        await click('Representar uma parte');
        await page.getByRole('combobox', { name: 'Versão para revisão', exact: true }).selectOption('9º ano');
        await fill('10', '16', '0,625');
        await click('Conferir');
        await verify('atende às condições');
        await capture(width + '-fracao');
        await page.getByRole('combobox', { name: 'Versão para revisão', exact: true }).selectOption('6º ano');
        await click('Programar fileiras');
        await click('Avançar uma fileira');
        await click('Conferir');
        await verify('Revise o comando 1');
        await click('Desfazer');
        await click('Preencher fileira');
        await click('Avançar uma fileira');
        await click('Preencher fileira');
        await click('Conferir');
        await verify('atende às condições');
        await capture(width + '-algoritmo');
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
