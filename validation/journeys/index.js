import { structures } from './structures.mjs';
import cardsSource from '../../docs/product/drafts/BRINCAR_JUNTOS_REVISAO.md?raw';
import early from '../../docs/product/drafts/jornadas-iniciais/jornadas.json';
import * as workshop from '../../docs/product/drafts/oficina-matematica/desafios.mjs';
import * as lab from '../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
import {
  leituras,
  opcoesEmOrdem,
  localizar,
  producaoAberta,
} from '../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';
import {
  atividades,
  conferirEscolha,
  mostrarEmprestimos,
} from '../../docs/product/drafts/laboratorio-leitura/atividades.mjs';
import { route, net } from './space.js';
import { extraWorkshop } from './workshop.js';
import { numbers } from './numbers.js';

const main = document.querySelector('main');
const bands = ['2–3', '4–5', '6–7', '8–10', '11–14'];
const titles = [
  'Brincar juntos',
  'Pequenas descobertas',
  'Aventuras de aprender',
  'Oficina de desafios',
  'Laboratório de ideias',
];
const cards = cardsSource
  .split('\n')
  .filter((line) => /^\| BJ-/.test(line))
  .map((line) =>
    line
      .split('|')
      .slice(1, 5)
      .map((cell) => cell.trim()),
  );
const ageKey = (i) => bands[i].replace('–', '-');
let current = 0,
  root = main,
  message;
function add(tag, text = '', parent = root, cls = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  parent.append(node);
  return node;
}
function button(text, click, parent = root, cls = '') {
  const control = add('button', text, parent, cls);
  control.onclick = click;
  return control;
}
function report(text) {
  message.textContent = text;
  if (text) message.scrollIntoView({ block: 'nearest' });
}
const ui = { add, button, report };
function heading(text) {
  const title = add('h1', text);
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function open(title, render) {
  main.replaceChildren();
  root = main;
  button('Voltar à jornada', () => home(current));
  heading(title);
  root = add('article');
  message = document.createElement('div');
  message.setAttribute('role', 'status');
  render({ ...ui, feedback: message });
  if (!message.parentNode) root.append(message);
}
function group(title, layout = '') {
  add('h2', title);
  const grid = add('div', '', root, 'grid');
  if (layout) grid.classList.add(layout);
  return (label, render) => button(label, () => open(label, render), grid);
}
function observe() {
  const mark = button('Marcar observação', () => {
    const enabled = mark.getAttribute('aria-pressed') !== 'true';
    mark.setAttribute('aria-pressed', String(enabled));
    report(enabled ? 'Observação marcada só nesta tela.' : 'Marcação removida.');
  });
  mark.setAttribute('aria-pressed', 'false');
}
function together() {
  add(
    'aside',
    'O adulto conduz a brincadeira e pode desligar a tela. Escolha materiais grandes e seguros, fique junto o tempo todo e pare quando a criança quiser.',
  );
  const list = group('Convites fora da tela');
  for (const [, title, steps, observeText] of cards)
    list(title, () => {
      add('p', steps);
      add('aside', observeText);
      observe();
    });
  const explore = group('Explorações opcionais com um adulto');
  explore('Cores compartilhadas', () => {
    add('p', 'Escolham uma cor juntos e procurem algo parecido perto de vocês.');
    const row = add('div', '', root, 'row');
    for (const [name, color] of [
      ['Azul', '#2563eb'],
      ['Amarelo', '#fbbf24'],
      ['Verde', '#10b981'],
    ]) {
      const control = button(name, () => report(name + '! Onde mais aparece essa cor?'), row);
      control.style.borderBottom = '12px solid ' + color;
    }
  });
  explore('Sons da casa', () => {
    add('p', 'Conte o que vocês ouviram perto de casa. Se quiserem, imitem um som com a boca ou com gestos.');
    const actions = add('div', '', root, 'row');
    for (const [name, action] of [
      ['Chuva', 'Toquem de leve a mesa com os dedos.'],
      ['Passos', 'Experimentem alternar as mãos sobre as pernas.'],
      ['Vento', 'Movam as mãos no ar.'],
    ])
      button(name, () => report(action), actions);
    add('aside', 'Versão desplugada. Os clipes ainda aguardam revisão.');
  });
  explore('A viagem da gotinha', () => {
    add('p', 'Uma gotinha caiu de uma nuvem. Para onde ela vai agora?');
    const row = add('div', '', root, 'row');
    for (const [name, end] of [
      ['Para o rio', 'A gotinha encontrou um peixe. Como ele nada?'],
      ['Para a horta', 'A gotinha molhou uma semente. Como a planta cresce?'],
    ])
      button(name, () => report(end), row);
  });
}
function starters(i) {
  const physical = early.physicalMissions.filter((m) => m.ageBand === ageKey(i));
  const tracks = group('Experiências com mediação');
  for (const track of early.tracks.filter((t) => t.ageBand === ageKey(i)))
    tracks(track.title, () => {
      let cursor = 0;
      add('p', track.objective);
      const support = add('select', '', add('label', 'Como acompanhar a criança agora?'));
      for (const [mode, label] of [
        ['modelar', 'Mostrar como começar'],
        ['experimentar', 'Deixar experimentar'],
        ['transferir', 'Mudar o contexto'],
      ]) {
        add('option', label, support).value = mode;
      }
      const suggestion = add('p', track.support.modelar);
      suggestion.setAttribute('role', 'status');
      support.onchange = () => {
        suggestion.textContent = track.support[support.value];
      };
      const content = add('div');
      content.setAttribute('aria-live', 'polite');
      function show() {
        const c = track.contexts[cursor];
        content.replaceChildren();
        add('h2', c.setting[0].toUpperCase() + c.setting.slice(1), content);
        add('p', c.invitation, content);
        add('aside', c.observableAction, content);
      }
      show();
      button('Outro contexto', () => {
        cursor = (cursor + 1) % track.contexts.length;
        show();
      });
      add('p', track.accessibility, root, 'hint');
      add('h2', 'Fora da tela');
      add('p', physical.find((m) => m.id === track.transferMissionId).steps);
    });
  const missions = group('Convites fora da tela');
  for (const m of physical)
    missions(m.title, () => {
      add('p', m.steps);
      add('aside', m.safety);
      add('p', m.observation);
      observe();
    });
}
function rotation(items) {
  const n = Math.floor(Math.random() * items.length);
  return items.slice(n).concat(items.slice(0, n));
}
const previousOrder = new Map();
function workshopView() {
  const read = group('Leitura e espaço', 'workshop-grid');
  for (const story of leituras)
    read(story.titulo, () => {
      add('p', story.texto);
      for (const item of story.perguntas) {
        add('h2', item.pergunta);
        const row = add('div', '', root, 'row reading');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', item.pergunta);
        const feedback = add('p');
        feedback.setAttribute('role', 'status');
        const previous = previousOrder.get(item.id);
        const n = item.opcoes.length;
        const start = previous === undefined ? Math.floor(Math.random() * n) : (previous + 1) % n;
        previousOrder.set(item.id, start);
        for (const option of opcoesEmOrdem(item, start)) {
          const choice = button(
            option,
            () => {
              for (const control of row.children)
                control.setAttribute('aria-pressed', String(control === choice));
              feedback.textContent = localizar(item.id, option).mensagem;
            },
            row,
          );
          choice.setAttribute('aria-pressed', 'false');
        }
      }
      add('h2', 'Converse sobre o texto');
      add('p', story.justificativa);
      if (story.producao) add('aside', story.producao + ' ' + producaoAberta().mensagem);
      add(
        'p',
        'Explique sua ideia em voz alta ou no papel. A justificativa aguarda revisão humana.',
        root,
        'hint',
      );
    });
  read('Caminho até a biblioteca', route);
  read('Planificação do cubo', net);
  const math = group('Matemática em situações');
  const names = [
    'Cartões na feira',
    'Equipes e marcadores',
    'Fita de um metro',
    'Saltos na sequência',
    'Complete a igualdade',
  ];
  workshop.situacoes.forEach((task, i) => math(names[i], () => numbers(task, workshop.avaliar, ui)));
  extraWorkshop(group);
}
function labView() {
  const media = group('Leitura, mídia e investigação');
  for (const task of atividades)
    media(task.tipo[0].toUpperCase() + task.tipo.slice(1), () => {
      add('p', task.contexto);
      for (const source of task.fontes) {
        add('h3', source.origem);
        add('p', source.texto);
        mostrarEmprestimos(source, root);
      }
      add('h2', task.pergunta);
      const choices = add('div', '', root, 'choices');
      for (const opt of rotation(task.opcoes))
        button(
          opt.texto,
          () => {
            const result = conferirEscolha(task.id, opt.id);
            for (const option of choices.children)
              option.setAttribute('aria-pressed', String(option.textContent === opt.texto));
            report(
              'A escolha ' +
                result.escolha +
                '. Justificativa ' +
                result.justificativa +
                '. Avaliação final ' +
                result.avaliacaoFinal +
                '.',
            );
          },
          choices,
        );
      add('aside', task.justificativa);
      const details = add('details');
      add('summary', 'Critérios para revisão humana', details);
      for (const line of task.rubrica) add('p', line, details);
      add('p', task.limites, details);
    });
  const math = group('Modelagem matemática');
  math('Projeto de mural', structures);
  for (const task of lab.situacoes) {
    math(lab.titulos[task.tipo] + ' • ' + task.anoProposto + 'º ano', () => {
      const picker = add('select', '', add('label', 'Versão do desafio'));
      for (const label of ['Primeiro conjunto', 'Segundo conjunto', 'Terceiro conjunto'])
        add('option', label, picker);
      const diagram = add('div');
      const body = add('div');
      function show() {
        const choice = lab.variantes.find(
          (t) =>
            t.tipo === task.tipo &&
            t.anoProposto === task.anoProposto &&
            t.variante === picker.selectedIndex + 1,
        );
        body.replaceChildren();
        lab.desenharMalha(choice, diagram);
        numbers(choice, lab.avaliar, {
          ...ui,
          add: (tag, text, parent = body, cls) => add(tag, text, parent, cls),
        });
      }
      picker.onchange = show;
      show();
    });
  }
}
function home(i) {
  current = i;
  main.replaceChildren();
  root = main;
  const nav = add('nav');
  nav.setAttribute('aria-label', 'Faixa etária');
  bands.forEach((age, index) =>
    button(age + ' anos', () => home(index), nav).setAttribute('aria-pressed', String(i === index)),
  );
  heading(titles[i]);
  if (i === 0) together();
  else if (i < 3) starters(i);
  else if (i === 3) workshopView();
  else labView();
}
home(0);
