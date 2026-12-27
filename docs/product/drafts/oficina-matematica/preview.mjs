import { avaliar, situacoes } from './desafios.mjs';

const get = (id) => document.getElementById(id);
const form = get('form');
const feedback = get('feedback');
const fields = get('basket-fields');
const inputs = [];
let stage = 1;
get('problem').textContent = situacoes.find((item) => item.id === 'feira-colecoes').enunciado;
for (let i = 1; i <= 7; i += 1) {
  const label = document.createElement('label');
  label.textContent = `Cesta ${i}`;
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.min = '0';
  input.max = '10000';
  input.step = '1';
  label.append(input);
  fields.append(label);
  inputs.push(input);
}
const strategy = () => form.elements.strategy.value;
const number = (element) => {
  if (element.value.trim() === '' || !element.validity.valid) return undefined;
  const value = Number(element.value);
  return Number.isSafeInteger(value) && value >= 0 && value <= 10000 ? value : undefined;
};
function render() {
  const planning = stage === 1;
  get('progress').textContent = planning ? 'Etapa 1 de 2 · Planejar' : 'Etapa 2 de 2 · Conferir';
  get('strategy-fields').hidden = !planning;
  get('multiplication').hidden = !planning || strategy() !== 'multiplicar';
  get('addition').hidden = !planning || strategy() !== 'somar-grupos';
  get('answer-area').hidden = planning;
  get('submit').textContent = planning ? 'Continuar' : 'Conferir';
  get('back').hidden = planning;
  get('restart').hidden = planning;
}
form.addEventListener('change', (event) => {
  if (event.target.name === 'strategy') {
    feedback.textContent = '';
    render();
  }
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (stage === 1) {
    const values = strategy() === 'multiplicar' ? [number(get('groups'))] : inputs.map(number);
    if (values.some((value) => value === undefined)) {
      feedback.textContent = 'Preencha os campos com números inteiros de 0 a 10000.';
      return;
    }
    stage = 2;
    feedback.textContent = '';
    render();
    get('answer').focus();
    return;
  }
  const passos =
    strategy() === 'multiplicar' ? { grupos: number(get('groups')) } : { parcelas: inputs.map(number) };
  const result = avaliar('feira-colecoes', {
    estrategia: strategy(),
    passos,
    resposta: number(get('answer')),
  });
  feedback.textContent = result.dica;
  if (result.etapa === 'processo') feedback.textContent += ' Você pode voltar à estratégia e alterá-la.';
});
get('back').addEventListener('click', () => {
  stage = 1;
  feedback.textContent = '';
  render();
  (strategy() === 'multiplicar' ? get('groups') : inputs[0]).focus();
});
get('restart').addEventListener('click', () => {
  form.reset();
  stage = 1;
  feedback.textContent = '';
  render();
  get('problem-title').focus();
});
render();
