import { avaliar, situacoes } from './desafios.mjs';
import { avaliarPercurso, percursos } from './percursos.mjs';

const get = (id) => document.getElementById(id);
const form = get('form');
const feedback = get('feedback');
const field = (key, label, count = 0) => ({ key, label, count });
const definitions = [
  {
    id: 'feira-colecoes',
    title: 'Uma exposição de plantas',
    strategies: [
      {
        id: 'multiplicar',
        label: 'Calcular a quantidade nas cestas',
        fields: [field('grupos', 'Quantos cartões há nas sete cestas?')],
      },
      {
        id: 'somar-grupos',
        label: 'Somar a quantidade de cada cesta',
        fields: [field('parcelas', 'Cesta', 7)],
      },
    ],
    answers: [field('resposta', 'Quantos cartões há ao todo, incluindo os três separados?')],
  },
  {
    id: 'reparticao-equipes',
    title: 'Marcadores para equipes',
    strategies: [
      {
        id: 'distribuir',
        label: 'Distribuir entre as quatro equipes',
        fields: [field('equipes', 'Equipe', 4)],
      },
      {
        id: 'multiplicar',
        label: 'Conferir com multiplicação',
        fields: [
          field('porEquipe', 'Quantos marcadores por equipe?'),
          field('total', 'Qual é o total nas quatro equipes?'),
        ],
      },
    ],
    answers: [field('resposta', 'Quantos marcadores cada equipe recebe?')],
  },
  {
    id: 'reta-fracao',
    title: 'Uma marca na fita',
    strategies: [
      {
        id: 'equivalencia',
        label: 'Usar uma fração equivalente',
        fields: [
          field('numerador', 'Numerador da fração de planejamento'),
          field('denominador', 'Denominador da fração de planejamento'),
        ],
      },
      {
        id: 'decimal',
        label: 'Usar uma representação decimal',
        fields: [field('centimos', 'Quantos centésimos representam três quartos?')],
      },
    ],
    answers: {
      equivalencia: [
        field('numerador', 'Numerador da resposta'),
        field('denominador', 'Denominador da resposta'),
      ],
      decimal: [{ key: 'decimal', label: 'Escreva a posição em forma decimal', decimal: true }],
    },
  },
  {
    id: 'sequencia-constante',
    title: 'Uma sequência de números',
    strategies: [
      {
        id: 'passo',
        label: 'Encontrar a diferença entre vizinhos',
        fields: [field('diferenca', 'Quanto aumenta em cada passo?')],
      },
      { id: 'saltos', label: 'Observar os três saltos', fields: [field('saltos', 'Salto', 3)] },
    ],
    answers: [field('resposta', 'Qual é o próximo número?')],
  },
  {
    id: 'igualdade-parcelas',
    title: 'Uma igualdade para completar',
    strategies: [
      {
        id: 'decompor',
        label: 'Separar os grupos',
        fields: [
          field('gruposRestantes', 'Quantos grupos restam?'),
          field('valorDosGrupos', 'Qual é o valor desses grupos?'),
        ],
      },
      {
        id: 'diferenca',
        label: 'Comparar os dois produtos',
        fields: [field('total', 'Quanto é 6 × 7?'), field('parte', 'Quanto é 6 × 5?')],
      },
    ],
    answers: [field('resposta', 'Qual quantidade completa a igualdade?')],
  },
];
let stage = 1;
let definition = definitions[0];
let planInputs = new Map();
let answerInputs = [];
const strategy = () => form.elements.strategy.value;
const number = (element) => {
  if (element.value.trim() === '' || !element.validity.valid) return undefined;
  const value = Number(element.value);
  return Number.isSafeInteger(value) && value >= 0 && value <= 10000 ? value : undefined;
};
function makeField(parent, spec, group) {
  const label = document.createElement('label');
  label.textContent = spec.label;
  const input = document.createElement('input');
  input.type = spec.decimal ? 'text' : 'number';
  input.inputMode = spec.decimal ? 'decimal' : 'numeric';
  if (!spec.decimal) {
    input.min = '0';
    input.max = '10000';
    input.step = '1';
  }
  if (group === 'answer' && !parent.querySelector('input')) input.id = 'answer';
  label.append(input);
  parent.append(label);
  return { key: spec.key, input, decimal: spec.decimal === true };
}
function makeFields(parent, specs, group) {
  const result = [];
  for (const spec of specs) {
    if (spec.count) {
      const wrapper = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = `${spec.label}s`;
      const grid = document.createElement('div');
      grid.className = 'fields';
      wrapper.append(legend, grid);
      parent.append(wrapper);
      const groupInputs = [];
      for (let i = 1; i <= spec.count; i++)
        groupInputs.push(makeField(grid, { key: spec.key, label: `${spec.label} ${i}` }, group).input);
      result.push({ key: spec.key, inputs: groupInputs });
    } else result.push(makeField(parent, spec, group));
  }
  return result;
}
function readFields(fields) {
  return Object.fromEntries(
    fields.map(({ key, inputs, input, decimal }) => [
      key,
      inputs ? inputs.map(number) : decimal ? input.value.trim() : number(input),
    ]),
  );
}
function renderRuler(reta) {
  const ruler = get('ruler');
  ruler.hidden = !reta;
  if (!reta) return;
  const { inicio, fim, intervalos, marca } = reta;
  ruler.setAttribute(
    'aria-label',
    `Reta de ${inicio} a ${fim} com ${intervalos} intervalos iguais. Marca no fim do ${marca}º intervalo a partir da esquerda.`,
  );
  get('start').textContent = inicio;
  get('end').textContent = fim;
  get('marks').replaceChildren();
  for (let i = 0; i <= intervalos; i++) {
    const tick = document.createElement('span');
    if (i === marca) tick.className = 'marked';
    get('marks').append(tick);
  }
}
function clearFeedback() {
  feedback.textContent = '';
  get('comparison').hidden = true;
  get('submit').hidden = false;
}
function setup() {
  stage = 1;
  get('problem-title').textContent = definition.title;
  get('problem').textContent =
    definition.enunciado ?? situacoes.find((item) => item.id === definition.id).enunciado;
  get('variant').hidden = !definition.ano;
  get('support').hidden = !definition.ano;
  get('support').open = false;
  if (definition.ano) {
    get('context').textContent = `${definition.ano}º ano · Variação ${definition.variante} de 2`;
    get('readiness').textContent = definition.requisito;
  }
  renderRuler(definition.reta);
  get('strategies').replaceChildren();
  get('plan-fields').replaceChildren();
  get('answer-area').replaceChildren();
  planInputs = new Map();
  for (const [index, item] of definition.strategies.entries()) {
    const label = document.createElement('label');
    label.className = 'choice';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'strategy';
    radio.value = item.id;
    radio.checked = index === 0;
    label.append(radio, document.createTextNode(` ${item.label}`));
    get('strategies').append(label);
    const panel = document.createElement('div');
    panel.dataset.strategyPanel = item.id;
    get('plan-fields').append(panel);
    planInputs.set(item.id, makeFields(panel, item.fields, 'plan'));
  }
  setupAnswer();
  render();
}
function setupAnswer() {
  get('answer-area').replaceChildren();
  const specs = Array.isArray(definition.answers) ? definition.answers : definition.answers[strategy()];
  answerInputs = makeFields(get('answer-area'), specs, 'answer');
}
function render() {
  clearFeedback();
  const planning = stage === 1;
  get('progress').textContent = planning ? 'Etapa 1 de 2 · Planejar' : 'Etapa 2 de 2 · Conferir';
  get('strategy-fields').hidden = !planning;
  for (const panel of get('plan-fields').children)
    panel.hidden = !planning || panel.dataset.strategyPanel !== strategy();
  get('answer-area').hidden = planning;
  get('submit').textContent = planning ? 'Continuar' : 'Conferir';
  get('back').hidden = planning;
  get('restart').hidden = planning;
}
form.addEventListener('input', clearFeedback);
form.addEventListener('change', (event) => {
  if (event.target.name === 'strategy') {
    setupAnswer();
    render();
  }
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const passos = readFields(planInputs.get(strategy()));
  if (stage === 1) {
    const values = Object.values(passos).flat();
    if (values.some((value) => value === undefined)) {
      feedback.textContent = 'Preencha os campos com números inteiros de 0 a 10000.';
      return;
    }
    if (definition.ano) {
      const plan = avaliarPercurso(definition.id, { estrategia: strategy(), passos });
      if (plan.etapa !== 'planejada') {
        feedback.textContent = plan.dica;
        return;
      }
    }
    stage = 2;
    render();
    get('answer').focus();
    return;
  }
  const answers = readFields(answerInputs);
  let resposta;
  if (definition.id === 'reta-fracao') resposta = strategy() === 'decimal' ? answers.decimal : answers;
  else resposta = answers.resposta;
  const evaluate = definition.ano ? avaliarPercurso : avaliar;
  const result = evaluate(definition.id, { estrategia: strategy(), passos, resposta });
  feedback.textContent = result.dica;
  if (result.comparacao) {
    get('compare').textContent = result.comparacao;
    get('transfer').textContent = definition.transferencia;
    get('comparison').hidden = false;
    get('submit').hidden = true;
    get('compare-title').focus();
  }
  if (result.etapa === 'processo') feedback.textContent += ' Você pode voltar à estratégia e alterá-la.';
});
get('back').addEventListener('click', () => {
  stage = 1;
  render();
  const first = planInputs.get(strategy())[0];
  (first.input || first.inputs[0]).focus();
});
function restart() {
  setup();
  get('problem-title').focus();
}
get('restart').addEventListener('click', restart);
get('other').addEventListener('click', () => {
  const other = form.querySelector('input[name="strategy"]:not(:checked)');
  other.checked = true;
  stage = 1;
  setupAnswer();
  render();
  other.focus();
});
get('alternate').addEventListener('click', () => {
  definition = percursos.find(
    (item) => item.grupo === definition.grupo && item.variante !== definition.variante,
  );
  restart();
});
function addGroup(label, items) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const item of items) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.title;
    group.append(option);
  }
  get('situation').append(group);
}
addGroup('Coleção inicial', definitions);
for (const ano of [3, 4, 5]) {
  addGroup(
    `${ano}º ano`,
    percursos.filter((item) => item.ano === ano && item.variante === 1),
  );
}
get('situation').addEventListener('change', () => {
  const id = get('situation').value;
  definition = definitions.find((item) => item.id === id) ?? percursos.find((item) => item.id === id);
  restart();
});
setup();
