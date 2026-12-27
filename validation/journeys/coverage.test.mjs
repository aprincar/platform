import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { atividades } from '../../docs/product/drafts/laboratorio-leitura/atividades.mjs';
import { titulos, variantes } from '../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
import { historia } from '../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';

const read = (file) => readFileSync('docs/product/drafts/' + file, 'utf8');
const early = JSON.parse(read('jornadas-iniciais/jornadas.json'));
const cards = read('BRINCAR_JUNTOS_REVISAO.md')
  .split('\n')
  .filter((line) => /^\| BJ-/.test(line))
  .map((line) =>
    line
      .split('|')
      .slice(2, 5)
      .map((text) => text.trim()),
  );

// Independent inputs in the order of the rendered fields. No answers are
// injected into the build or obtained from the evaluator under test.
const workshop = [
  ['Cartões na feira', [28, 31], [4, 4, 4, 4, 4, 4, 4, 31]],
  ['Equipes e marcadores', [9, 9, 9, 9, 9], [9, 36, 9]],
  ['Fita de um metro', [75, '0,75'], [6, 8, 9, 12]],
  ['Saltos na sequência', [4, 21], [4, 4, 4, 21]],
  ['Complete a igualdade', [2, 12, 12], [42, 30, 12]],
];

function paths({ tipo, dados: d }) {
  switch (tipo) {
    case 'percentual': {
      const part = (d.total * d.percentual) / 100;
      return [
        [d.total / 100, part, part],
        [d.total / 10, d.total / 20, part, part],
      ];
    }
    case 'proporcao': {
      const product = d.itens * d.alvo;
      return [
        [d.itens / d.grupos, product / d.grupos, product / d.grupos],
        [product, d.grupos, product / d.grupos, product / d.grupos],
      ];
    }
    case 'algebra': {
      const diff = d.igualdade - d.termo;
      const x = diff / d.coeficiente;
      return [
        [diff, x, x],
        [x, d.igualdade, x],
      ];
    }
    case 'fracao': {
      const cm = (100 * d.numerador) / d.denominador;
      return [
        [100 / d.denominador, cm, cm - d.corte],
        [cm, d.corte, cm - d.corte],
      ];
    }
    case 'programa': {
      const forward = d.avanco * d.vezes;
      const backward = d.volta * d.vezes;
      const end = d.inicio + forward - backward;
      return [
        [d.avanco - d.volta, forward - backward, end],
        [forward, backward, end],
      ];
    }
    case 'malha': {
      const horizontal = (d.linhas + 1) * d.colunas;
      const vertical = (d.colunas + 1) * d.linhas;
      const all = 4 * d.linhas * d.colunas;
      return [
        [horizontal, vertical, horizontal + vertical],
        [all, all - horizontal - vertical, horizontal + vertical],
      ];
    }
    default:
      throw new Error('Missing independent cases for ' + tipo);
  }
}
const lab = variantes.map((task) => ({
  title: titulos[task.tipo] + ' • ' + task.anoProposto + 'º ano',
  variant: task.variante,
  prompt: task.enunciado,
  paths: paths(task),
}));

// The existing browser suite covers real touch, keyboard and geometry.
// This sweep exercises every listed choice and numeric path via DOM events
// against the exact single-file review artifact with networking disabled.
function checkPackage({ cards, early, workshop, lab, historia, atividades }) {
  const main = document.querySelector('main');
  const status = () => main.querySelector('article > [role="status"]:last-child').textContent;
  const check = (ok, description) => {
    if (!ok) throw new Error(main.querySelector('h1').textContent + ' — ' + description);
  };
  const click = (label) => {
    const buttons = Array.from(main.querySelectorAll('button')).filter((el) => el.textContent === label);
    check(buttons.length === 1 && !buttons[0].disabled, label);
    buttons[0].click();
    return buttons[0];
  };
  const change = (select, index) => {
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const back = () => click('Voltar à jornada');
  const includes = (message) => check(main.textContent.includes(message), message);
  const observation = (title, ...details) => {
    click(title);
    details.forEach(includes);
    const mark = click('Marcar observação');
    check(
      mark.getAttribute('aria-pressed') === 'true' && status().includes('só nesta tela'),
      'temporary mark',
    );
    back();
    click(title);
    check(!status() && !main.querySelector('button[aria-pressed="true"]'), 'mark leaked between openings');
    back();
  };
  check(!navigator.onLine, 'offline');
  check(document.querySelector('footer').textContent.includes('Sem aprovação pedagógica'), 'review notice');
  click('2–3 anos');
  for (const card of cards) observation(...card);
  for (const [title, ...options] of [
    ['Cores compartilhadas', 'Azul', 'Amarelo', 'Verde'],
    ['Sons da casa', 'Chuva', 'Passos', 'Vento'],
    ['A viagem da gotinha', 'Para o rio', 'Para a horta'],
  ]) {
    click(title);
    if (title === 'Sons da casa') includes('Os clipes ainda aguardam revisão');
    const messages = new Set();
    for (const option of options) {
      click(option);
      messages.add(status());
    }
    check(!messages.has('') && messages.size === options.length, 'distinct feedback');
    back();
  }
  for (const band of ['4-5', '6-7']) {
    click(band.replace('-', '–') + ' anos');
    const missions = early.physicalMissions.filter((m) => m.ageBand === band);
    for (const m of missions) observation(m.title, m.steps, m.safety, m.observation);
    for (const track of early.tracks.filter((t) => t.ageBand === band)) {
      click(track.title);
      includes(missions.find((m) => m.id === track.transferMissionId).steps);
      includes(track.accessibility);
      for (const [i, context] of track.contexts.entries()) {
        includes(context.invitation);
        includes(context.observableAction);
        change(main.querySelector('select'), i);
        includes(track.support[['modelar', 'experimentar', 'transferir'][i]]);
        click('Outro contexto');
      }
      includes(track.contexts[0].invitation);
      back();
    }
  }
  const verifyPaths = (pairs, success) => {
    const strategy = Array.from(main.querySelectorAll('select')).at(-1);
    check(strategy.options.length === pairs.length, 'strategy count');
    for (const [index, values] of pairs.entries()) {
      change(strategy, index);
      const input = Array.from(main.querySelectorAll('input'));
      check(!status() && input.length === values.length, 'initial fields for strategy ' + index);
      const fill = (control, value) => {
        control.value = String(value);
        control.dispatchEvent(new Event('input', { bubbles: true }));
      };
      input.forEach((field, i) => fill(field, values[i]));
      click('Conferir');
      check(status() === success, 'valid attempt ' + values.join('/') + ' got ' + status());
      // Keep the correct final answer and alter only one intermediate step.
      fill(input[0], Number(values[0]) + 1);
      check(!status(), 'stale feedback');
      click('Conferir');
      check(status() && status() !== success, 'incorrect process accepted');
    }
  };
  click('8–10 anos');
  click(historia.titulo);
  includes(historia.texto);
  includes(historia.producao);
  for (const q of historia.perguntas) {
    const question = Array.from(main.querySelectorAll('h2')).find((node) => node.textContent === q.pergunta);
    const feedback = question.nextElementSibling.nextElementSibling;
    for (const option of q.opcoes) {
      click(option);
      const correct = option === { objeto: 'biblioteca', dia: 'sexta-feira' }[q.id];
      check(
        feedback.textContent.includes(correct ? 'aparece no texto' : 'Releia'),
        'reading feedback for ' + option,
      );
    }
  }
  back();
  for (const [title, a, b] of workshop) {
    click(title);
    verifyPaths([a, b], 'A estratégia e o resultado combinam.');
    back();
  }
  click('11–14 anos');
  for (const task of lab) {
    click(task.title);
    change(main.querySelector('select'), task.variant - 1);
    includes(task.prompt);
    verifyPaths(task.paths, 'Os passos informados e o resultado são coerentes nesta situação.');
    back();
  }
  for (const task of atividades) {
    click(task.tipo[0].toUpperCase() + task.tipo.slice(1));
    includes(task.contexto);
    includes(task.justificativa);
    for (const source of task.fontes) {
      includes(source.origem);
      includes(source.texto);
    }
    main.querySelector('summary').click();
    for (const criterion of task.rubrica) includes(criterion);
    for (const option of task.opcoes) {
      const selected = click(option.texto);
      check(
        selected.getAttribute('aria-pressed') === 'true' &&
          main.querySelectorAll('.choices [aria-pressed=true]').length === 1,
        'choice indicator',
      );
      const matched = option.id === task.respostaEstruturada;
      check(
        status().startsWith(matched ? 'A escolha corresponde' : 'A escolha não corresponde'),
        'structured response',
      );
      check(
        status().includes('Justificativa não avaliada. Avaliação final pendente de revisão.'),
        'open response must remain ungraded',
      );
    }
    back();
  }
}

for (const engine of [chromium, webkit]) {
  test(
    engine.name() +
      ' • private package retains every physical prompt, all 154 numeric paths and the human review gate offline',
    async (t) => {
      assert.equal(cards.length, 12);
      assert.equal(early.physicalMissions.length, 17);
      assert.equal(early.tracks.length, 10);
      assert.ok(early.tracks.every((track) => track.contexts.length === 3));
      assert.equal(lab.length, 72);
      assert.equal(atividades.length, 5);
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
      t.after(() => browser.close());
      const page = await browser.newPage({ offline: true });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (req) => {
        if (/^https?:/.test(req.url())) errors.push(req.url());
      });
      await page.addInitScript(() => {
        const forbidden = () => {
          throw new Error('Unexpected persistence in private review');
        };
        IDBFactory.prototype.open = forbidden;
        Storage.prototype.setItem = forbidden;
      });
      await page.goto(pathToFileURL('dist/journeys/index.html').href);
      await page.evaluate(checkPackage, { cards, early, workshop, lab, historia, atividades });
      assert.deepEqual(errors, []);
    },
  );
}
