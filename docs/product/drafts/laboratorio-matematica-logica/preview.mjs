import { avaliar, situacoes, variantes, titulos, estrategiasExtras, desenharMalha } from './desafios.mjs';

const variant = document.querySelector('#variant');
const strategies = {
  ...Object.fromEntries(
    Object.entries(estrategiasExtras).map(([tipo, methods]) => [
      tipo,
      methods.map(([id, label, fields]) => ({ id, label, fields: Object.entries(fields) })),
    ]),
  ),
  percentual: [
    {
      id: 'centésimo',
      label: 'Usar 1%',
      fields: [
        ['umPorCento', 'Quanto vale 1% do total?'],
        ['parte', 'Quanto vale a porcentagem reservada?'],
      ],
    },
    {
      id: 'decomposição',
      label: 'Combinar 10% e 5%',
      fields: [
        ['dezPorCento', 'Quanto vale 10% do total?'],
        ['cincoPorCento', 'Quanto vale 5% do total?'],
        ['parte', 'Quanto vale a porcentagem reservada?'],
      ],
    },
  ],
  proporcao: [
    {
      id: 'valor-unitário',
      label: 'Encontrar a quantidade por módulo',
      fields: [
        ['porModulo', 'Quantas peças há em um módulo?'],
        ['total', 'Quantas peças há no novo conjunto?'],
      ],
    },
    {
      id: 'produto-cruzado',
      label: 'Usar produto e divisão',
      fields: [
        ['produto', 'Qual é o produto das peças iniciais pelo novo número de módulos?'],
        ['divisor', 'Por qual número de módulos você divide?'],
        ['total', 'Qual é o resultado dessa divisão?'],
      ],
    },
  ],
  algebra: [
    {
      id: 'operações-inversas',
      label: 'Desfazer as operações',
      fields: [
        ['subtracao', 'Qual é o resultado após retirar o termo adicionado?'],
        ['valorX', 'Qual valor de x você encontrou?'],
      ],
    },
    {
      id: 'substituição',
      label: 'Substituir e conferir',
      fields: [
        ['valorX', 'Qual valor de x você quer conferir?'],
        ['ladoEsquerdo', 'Quanto vale o lado esquerdo ao substituir x?'],
      ],
    },
  ],
};
const select = document.querySelector('#situation');
const form = document.querySelector('#challenge-form');
const list = document.querySelector('#strategies');
const fields = document.querySelector('#fields');
const feedback = document.querySelector('#feedback');
const answer = document.querySelector('#answer');
let current;

for (const item of situacoes) {
  const option = document.createElement('option');
  option.value = item.id;
  option.textContent = `${item.anoProposto}º ano proposto · ${titulos[item.tipo]}`;
  select.append(option);
}
function activeStrategy() {
  return strategies[current.tipo].find((item) => item.id === form.elements.estrategia.value);
}
function renderFields() {
  fields.replaceChildren();
  for (const [key, text] of activeStrategy().fields) {
    const label = document.createElement('label');
    label.textContent = text;
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.name = key;
    input.autocomplete = 'off';
    label.append(input);
    fields.append(label);
  }
  feedback.textContent = '';
  delete feedback.dataset.result;
}
function renderSituation() {
  const id = select.value + (variant.value === '1' ? '' : '-v' + variant.value);
  current = variantes.find((item) => item.id === id);
  desenharMalha(current, document.querySelector('#diagram'));
  document.querySelector('#challenge-title').textContent = titulos[current.tipo];
  document.querySelector('#context').textContent =
    `${current.anoProposto}º ano proposto · ${current.revisao}`;
  document.querySelector('#prompt').textContent = current.enunciado;
  list.replaceChildren();
  strategies[current.tipo].forEach((strategy, index) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'estrategia';
    radio.value = strategy.id;
    radio.defaultChecked = index === 0;
    radio.addEventListener('change', renderFields);
    label.append(radio, document.createTextNode(strategy.label));
    list.append(label);
  });
  answer.value = '';
  renderFields();
}
function integer(value) {
  const trimmed = value.trim();
  if (!/^\d{1,7}$/.test(trimmed)) return null;
  const result = Number(trimmed);
  return Number.isSafeInteger(result) && result <= 1_000_000 ? result : null;
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const passos = Object.fromEntries(
    activeStrategy().fields.map(([key]) => [key, integer(form.elements[key].value)]),
  );
  const result = avaliar(current.id, {
    estrategia: activeStrategy().id,
    passos,
    resposta: integer(answer.value),
  });
  feedback.textContent = result.mensagem;
  feedback.dataset.result = result.etapa;
});
form.addEventListener('reset', () => {
  queueMicrotask(() => {
    renderFields();
    answer.value = '';
  });
});
select.addEventListener('change', () => {
  variant.value = '1';
  renderSituation();
});
variant.addEventListener('change', renderSituation);
form.addEventListener('input', () => {
  feedback.textContent = '';
  delete feedback.dataset.result;
});
renderSituation();
