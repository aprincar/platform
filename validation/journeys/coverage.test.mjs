import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { transferFor } from './transfer.mjs';
import { investigations } from './investigations.mjs';
import { atividades } from '../../docs/product/drafts/laboratorio-leitura/atividades.mjs';
import { titulos, variantes } from '../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
import { casos } from '../../docs/product/drafts/oficina-matematica/gabaritos.fixture.mjs';
import { percursos } from '../../docs/product/drafts/oficina-matematica/percursos.mjs';
import { leituras } from '../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';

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
  transfer: transferFor(task),
}));

// The existing browser suite covers real touch, keyboard and geometry.
// This sweep exercises every listed choice and numeric path via DOM events
// against the exact single-file review artifact with networking disabled.
function checkPackage({ cards, early, workshop, lab, leituras, investigations, casos, percursos }) {
  const main = document.querySelector('main');
  const status = () =>
    main.querySelector('article > [role="status"]:last-child, .path-step + [role="status"]').textContent;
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
  const fill = (control, value) => {
    control.value = String(value);
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const verifyPaths = (pairs, success) => {
    const strategy = Array.from(main.querySelectorAll('select')).at(-1);
    check(strategy.options.length === pairs.length, 'strategy count');
    for (const [index, values] of pairs.entries()) {
      change(strategy, index);
      const input = Array.from(main.querySelectorAll('input'));
      check(!status() && input.length === values.length, 'initial fields for strategy ' + index);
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
  const answers = { objeto: 'biblioteca', dia: 'sexta-feira', material: 'papel', apoio: 'duas caixas' };
  const readingOrder = (q) => {
    const question = Array.from(main.querySelectorAll('h2')).find((node) => node.textContent === q.pergunta);
    const row = question.nextElementSibling;
    return { row, feedback: row.nextElementSibling, first: row.firstElementChild.textContent };
  };
  for (const story of leituras) {
    click(story.titulo);
    includes(story.texto);
    if (story.producao) includes(story.producao);
    includes(story.justificativa);
    includes('revisão humana');
    const initial = new Map();
    for (const q of story.perguntas) {
      const { row, feedback, first } = readingOrder(q);
      initial.set(q.id, first);
      for (const option of q.opcoes) {
        const selected = click(option);
        const correct = option === answers[q.id];
        check(
          feedback.textContent.includes(correct ? 'aparece no texto' : 'Releia'),
          'reading feedback for ' + option,
        );
        check(
          selected.getAttribute('aria-pressed') === 'true' &&
            row.querySelectorAll('[aria-pressed=true]').length === 1,
          'reading choice',
        );
      }
    }
    back();
    click(story.titulo);
    for (const q of story.perguntas) {
      const { row, feedback, first } = readingOrder(q);
      check(
        first !== initial.get(q.id) && !feedback.textContent && !row.querySelector('[aria-pressed=true]'),
        'rotate and clear ' + q.id,
      );
    }
    back();
  }
  for (const task of percursos) {
    const [, answer, plans] = casos.find(([id]) => id === task.id);
    click(task.title);
    const picker = main.querySelector('select');
    check(picker.options.length === 2, 'quantity variations');
    change(picker, task.variante - 1);
    includes(task.enunciado);
    includes(task.requisito);
    if (task.reta) {
      const { inicio, fim, marca, intervalos } = task.reta;
      const ruler = main.querySelector('[role=img]');
      const description = ruler.getAttribute('aria-label');
      for (const part of [inicio, fim, intervalos + ' intervalos', marca + 'º intervalo'])
        check(description.includes(part), 'ruler description');
      const ticks = ruler.querySelectorAll('.ticks > span');
      check(ticks.length === intervalos + 1 && ticks[marca].classList.contains('mark'), 'ruler ticks');
    }
    for (const strategy of task.strategies) {
      const fields = Object.entries(plans[strategy.id]);
      const selected = click(strategy.label);
      check(selected.getAttribute('aria-pressed') === 'true', 'strategy choice');
      const input = Array.from(main.querySelectorAll('input'));
      check(input.length === fields.length && !status(), 'step count');
      for (const [i, [key, value]] of fields.entries()) {
        const field = strategy.fields[i];
        check(field.key === key && input[i].labels[0].textContent === field.label, 'field order');
        fill(input[i], value);
      }
      fill(input[0], fields[0][1] + 1);
      click('Continuar');
      check(
        status() && !main.textContent.includes('Conferir') && !main.textContent.includes(task.transferencia),
        'incorrect plan',
      );
      fill(input[0], fields[0][1]);
      check(!status(), 'stale plan feedback');
      click('Continuar');
      const result = main.querySelector('input');
      check(
        result.labels[0].textContent === task.answers[0].label && result === document.activeElement,
        'answer focus',
      );
      fill(result, typeof answer === 'string' ? '1,11' : answer + 1);
      click('Conferir');
      const wrong = status();
      check(wrong && !main.textContent.includes(task.transferencia), 'incorrect result');
      fill(result, answer);
      check(!status(), 'stale result feedback');
      click('Conferir');
      check(
        status() === 'A estratégia e o resultado combinam.' && status() !== wrong,
        'correct plan and result ' + task.id,
      );
      includes(task.transferencia);
      includes('Compare os caminhos');
      fill(result, '');
      check(!status() && !main.textContent.includes(task.transferencia), 'stale comparison');
      click('Rever a estratégia');
      check(main.querySelector('input').value === String(fields[0][1]), 'return to plan');
    }
    for (const strategy of task.strategies) {
      click(strategy.label);
      const values = Array.from(main.querySelectorAll('input'), (input) => input.value);
      check(values.join('/') === Object.values(plans[strategy.id]).join('/'), 'plan retained per strategy');
    }
    change(picker, 2 - task.variante);
    check(!status() && !main.querySelector('input').value, 'variant resets attempt');
    back();
  }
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
    const guide = main.querySelector('.transfer');
    check(guide && !guide.open, 'year-specific transfer disclosure');
    const toggle = guide.querySelector('summary');
    toggle.click();
    const paper = guide.querySelector('aside[aria-label="Atividade no papel"]');
    check(
      paper && !paper.textContent.includes(task.prompt),
      'paper task is separate from the structured prompt',
    );
    for (const line of Object.values(task.transfer))
      check(paper.innerText.includes(line), 'guide mismatch for ' + task.title);
    check(
      !guide.querySelector('input, textarea, [contenteditable]') && guide.innerText.includes('sem nota'),
      'transfer must stay ungraded',
    );
    toggle.click();
    verifyPaths(task.paths, 'Os passos informados e o resultado são coerentes nesta situação.');
    toggle.click();
    change(main.querySelector('select'), task.variant % 3);
    check(
      !guide.open && !guide.textContent.includes(task.transfer.prompt) && !status(),
      'new data must clear old guide and feedback',
    );
    back();
  }
  for (const task of investigations) {
    click(task.tipo[0].toUpperCase() + task.tipo.slice(1));
    const year = main.querySelector('select');
    check(year.options.length === 4, 'four year levels');
    if (task.ano !== 6) change(year, task.ano - 6);
    check(!main.querySelector('input,textarea,[contenteditable]'), 'no open text collection');
    includes(task.requisito);
    includes(task.contexto);
    click('Preparar revisão');
    check(status().includes('Escolha uma das alternativas'), 'review must include an option');
    includes(task.justificativa);
    for (const source of task.fontes) {
      includes(source.origem);
      includes(source.texto);
    }
    const work = main.querySelector('.investigation').firstElementChild;
    const review = work.nextElementSibling;
    const firstOption = main.querySelector('.choices button').textContent;
    const loans = task.fontes[0].emprestimos;
    if (loans) {
      const rows = [...main.querySelectorAll('tbody tr')];
      check(rows.length === loans.length, 'chart row count');
      rows.forEach((row, i) => {
        check(
          row.querySelector('th').textContent === String(i + 1) &&
            row.querySelector('td').textContent === String(loans[i]),
          'table counts',
        );
        check(
          row.querySelector('svg').viewBox.baseVal.width === Math.max(...loans) &&
            row.querySelector('rect').width.baseVal.value === loans[i],
          'chart scale',
        );
      });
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
      click('Preparar revisão');
      check(status().includes('Marque ao menos uma fonte'), 'review must cite a source');
      for (const source of task.fontes) {
        const control = click('Usar fonte ' + source.id.toUpperCase());
        check(control.getAttribute('aria-pressed') === 'true', 'cite a source');
      }
      click('Preparar revisão');
      check(!work.isConnected && review.innerText.includes(option.texto), 'review must identify option');
      for (const text of [task.contexto, task.pergunta, task.justificativa, task.transferencia, task.limites])
        check(review.innerText.includes(text), 'review content ' + text);
      for (const source of task.fontes)
        check(
          review.innerText.includes(source.origem) && review.innerText.includes(source.texto),
          'evidence in review',
        );
      const criteria = [...review.querySelectorAll('.criteria button')];
      check(criteria.length === task.rubrica.length, 'criteria count');
      for (const [i, mark] of criteria.entries()) {
        check(
          mark.textContent === task.rubrica[i] && mark.getAttribute('aria-pressed') === 'false',
          'no preselected rubric',
        );
        mark.click();
        check(mark.getAttribute('aria-pressed') === 'true', 'manual prompt flag');
      }
      check(
        review.innerText.includes('avaliação final continua pendente') && !status(),
        'marking all prompts never approves',
      );
      click('Rever a escolha');
      check(
        work.isConnected && !review.textContent && document.activeElement === selected,
        'return to choice and discard review',
      );
      for (const source of task.fontes) click('Usar fonte ' + source.id.toUpperCase());
    }
    change(year, task.ano === 9 ? 0 : task.ano - 5);
    change(year, task.ano - 6);
    check(
      !status() && !main.querySelector('article [aria-pressed=true]') && !main.querySelector('.criteria'),
      'clear review across years',
    );
    check(main.querySelector('.choices button').textContent !== firstOption, 'rotate choices on revisit');
    back();
  }
}

for (const engine of [chromium, webkit]) {
  test(
    engine.name() +
      ' • private package retains every physical prompt, all 202 numeric paths and the human review gate offline',
    async (t) => {
      assert.equal(cards.length, 12);
      assert.equal(early.physicalMissions.length, 17);
      assert.equal(early.tracks.length, 10);
      assert.ok(early.tracks.every((track) => track.contexts.length === 3));
      assert.equal(leituras.length, 2);
      assert.equal(workshop.length, 5);
      assert.equal(percursos.length, 24);
      assert.deepEqual(
        percursos.map(({ id }) => id),
        casos.map(([id]) => id),
      );
      assert.ok(
        percursos.every(
          (task) => task.privado && task.revisao === 'pendente' && task.strategies.length === 2,
        ),
      );
      assert.equal(lab.length, 72);
      assert.equal(atividades.length, 5);
      assert.equal(investigations.length, 20);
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
      await page.evaluate(checkPackage, {
        cards,
        early,
        workshop,
        lab,
        leituras,
        investigations,
        casos,
        percursos,
      });
      assert.deepEqual(errors, []);
    },
  );
}
