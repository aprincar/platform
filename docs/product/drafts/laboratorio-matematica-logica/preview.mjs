import { avaliar, situacoes, variantes, titulos, estrategias, desenharMalha } from './desafios.mjs';

const variant = document.querySelector('#variant');
const strategies = Object.fromEntries(
  Object.entries(estrategias).map(([tipo, methods]) => [
    tipo,
    methods.map(([id, label, fields]) => ({ id, label, fields: Object.entries(fields) })),
  ]),
);
const select = document.querySelector('#situation');
const form = document.querySelector('#challenge-form');
const list = document.querySelector('#strategies');
const fields = document.querySelector('#fields');
const feedback = document.querySelector('#feedback');
const answer = document.querySelector('#answer');
let current;
function clearFeedback() {
  feedback.textContent = '';
  delete feedback.dataset.result;
}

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
  clearFeedback();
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
form.addEventListener('input', clearFeedback);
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
renderSituation();
