import { keepNumericErrorFocusVisible } from './numeric-focus.js';
// Proposed variations for teacher review. No curriculum credit or persisted responses.
const fractions = [
  [1, 2],
  [3, 4],
  [3, 5],
  [5, 8],
];
const positive = (text) => {
  if (typeof text !== 'string' || !/^\d+$/.test(text)) return null;
  const significant = text.replace(/^0+/, '');
  return /^[1-9]\d{0,3}$/.test(significant) ? Number(significant) : null;
};
const yes = { ok: true };
const retry = (hint) => ({ ok: false, hint });
const valid = (i) => Number.isInteger(i) && i >= 0 && i < 4;
export function verifyPanel(i, x, y, area, border) {
  if (!valid(i) || ![x, y].every((v) => Number.isInteger(v) && v >= 1 && v <= 8))
    return retry('Revise as dimensões.');
  if (positive(area) !== x * y)
    return retry('Conte quantas peças há por fileira e multiplique pelo número de fileiras.');
  if (positive(border) !== 2 * (x + y))
    return retry('Siga a borda inteira. Cada lado tem um lado oposto de mesmo comprimento.');
  if (x * y !== (i + 2) * (i + 3) || 2 * (x + y) !== 4 * i + 10)
    return retry(
      'As medidas conferem com o desenho. Mude as dimensões para atender às duas condições do projeto.',
    );
  return yes;
}
export function verifyFraction(i, n, d, value) {
  if (!valid(i)) return retry('Escolha uma versão.');
  const [a, b] = fractions[i];
  if (!positive(n) || !positive(d) || positive(n) * b !== positive(d) * a)
    return retry('Compare a parte marcada com o total de partes iguais.');
  if (typeof value !== 'string' || !/^0[.,]\d{1,4}$/.test(value))
    return retry('Represente a parte como um decimal entre zero e um, com até quatro casas.');
  const digits = value.slice(2);
  return Number(digits) * b === a * 10 ** digits.length
    ? yes
    : retry('Confira o decimal dividindo o numerador pelo denominador.');
}
function run(program, rows) {
  let filled = 0;
  for (let index = 0; index < program.length; index++) {
    const op = program[index];
    if (filled === rows)
      return { filled, hint: 'O painel já estava completo. Revise o comando ' + (index + 1) + '.' };
    if (op !== (index % 2 ? 'next' : 'row'))
      return {
        filled,
        hint:
          'Revise o comando ' +
          (index + 1) +
          '. ' +
          (index % 2 ? 'Essa fileira já tem peças.' : 'Preencha a fileira antes de avançar.'),
      };
    if (op === 'row') filled++;
  }
  return { filled, hint: filled === rows ? null : 'Ainda há fileiras vazias. Continue a sequência.' };
}
export function verifyProgram(i, program) {
  if (!valid(i) || !Array.isArray(program)) return retry('Revise a sequência.');
  const { hint } = run(program, i + 2);
  return hint ? retry(hint) : yes;
}

export function structures({ add, button, report, feedback }) {
  add(
    'p',
    'Um coletivo vai montar um mural com peças quadradas de um metro de lado. Explore três decisões do projeto.',
  );
  const level = add('select', '', add('label', 'Versão para revisão'));
  for (let year = 6; year <= 9; year++) add('option', year + 'º ano', level);
  const tabs = add('div', '', undefined, 'row model-modes');
  const body = add('div');
  const modes = ['Construir painel', 'Representar uma parte', 'Programar fileiras'];
  const controls = modes.map((label, i) => button(label, () => show(i), tabs));
  let mode = 0;
  function show(index) {
    mode = index;
    controls.forEach((control, i) => control.setAttribute('aria-pressed', String(i === mode)));
    body.replaceChildren();
    const i = level.selectedIndex;
    let width = i + 3,
      height = i + 2;
    const [a, b] = fractions[i];
    const part = mode === 1;
    const sequence = [];
    const commandLabels = { row: 'Preencher fileira', next: 'Avançar uma fileira' };
    const describe = add('p', '', body);
    const grid = add('div', '', body, 'panel-model');
    grid.setAttribute('role', 'img');
    const summary = add('p', '', body);
    summary.setAttribute('aria-live', 'polite');
    const draw = () => {
      const columns = part ? b : width,
        rows = part ? 1 : height;
      const filled = part ? a : mode === 2 ? run(sequence, height).filled * width : width * height;
      grid.replaceChildren();
      grid.style.gridTemplateColumns = 'repeat(' + columns + ', 1fr)';
      for (let n = 0; n < columns * rows; n++) add('span', n < filled ? '●' : '', grid);
      grid.setAttribute(
        'aria-label',
        columns + ' colunas e ' + rows + ' fileiras. ' + filled + ' peças marcadas.',
      );
      summary.textContent = part
        ? a + ' de ' + b + ' peças marcadas.'
        : width +
          ' colunas e ' +
          height +
          ' fileiras.' +
          (mode === 2
            ? ' ' +
              filled +
              ' peças preenchidas. ' +
              (sequence.length
                ? sequence.length +
                  (sequence.length === 1 ? ' comando. Último: ' : ' comandos. Último: ') +
                  commandLabels[sequence.at(-1)] +
                  '.'
                : 'Nenhum comando.')
            : '');
      report('');
    };
    const row = add('div', '', body, mode === 0 ? 'row panel-dimensions' : 'row');
    let answerForm;
    function number(label, decimal = false) {
      answerForm ??= add('form', '', body);
      const input = add('input', '', add('label', label, answerForm));
      input.inputMode = decimal ? 'decimal' : 'numeric';
      input.autocomplete = 'off';
      input.oninput = () => report('');
      return () => input.value.trim();
    }
    let check, transfer;
    if (mode === 0) {
      describe.textContent =
        'Use ' +
        width * height +
        ' peças e exatamente ' +
        2 * (width + height) +
        ' metros de moldura. Ajuste o desenho e calcule as duas medidas.';
      width = 2;
      height = 2;
      const selects = ['Colunas', 'Fileiras'].map((label) => {
        const control = add('select', '', add('label', label, row));
        for (let n = 1; n <= 8; n++) add('option', String(n), control);
        control.selectedIndex = 1;
        control.onchange = () => {
          [width, height] = selects.map((item) => Number(item.value));
          draw();
        };
        return control;
      });
      const area = number('Área em metros quadrados'),
        border = number('Perímetro em metros');
      check = () => verifyPanel(i, width, height, area(), border());
      transfer = 'Gire o desenho no papel. O que acontece com a área e o perímetro?';
    } else if (part) {
      describe.textContent =
        'Uma faixa do mural tem peças de mesmo tamanho. Escreva a parte marcada como fração e decimal.';
      const n = number('Numerador'),
        d = number('Denominador'),
        decimal = number('Representação decimal', true);
      check = () => verifyFraction(i, n(), d(), decimal());
      transfer =
        'Dobre uma tira de papel ou desenhe divisões iguais. Mostre outra fração que represente a mesma parte.';
    } else {
      describe.textContent =
        'Comece na primeira fileira vazia. Monte instruções para preencher todas as fileiras uma única vez, de cima para baixo. Termine ao preencher a última.';
      const output = add('ol', '', body);
      output.setAttribute('aria-label', 'Comandos na ordem de execução');
      for (const [op, label] of Object.entries(commandLabels))
        button(
          label,
          () => {
            if (sequence.length >= 2 * height)
              return report('Revise a sequência e retire um comando para continuar.');
            sequence.push(op);
            add('li', label, output);
            draw();
          },
          row,
        );
      button(
        'Desfazer',
        () => {
          sequence.pop();
          output.lastElementChild?.remove();
          draw();
        },
        row,
      );
      check = () => verifyProgram(i, sequence);
      transfer =
        'Escreva o algoritmo com cartões. Convide outra pessoa a executá-lo e indique qual par de comandos pode ser repetido.';
    }
    draw();
    const submit = () => {
      const result = check();
      report(result.ok ? 'A construção atende às condições. Explique como você conferiu.' : result.hint);
      if (!result.ok) keepNumericErrorFocusVisible(answerForm, feedback);
    };
    if (answerForm) {
      add('button', 'Conferir', answerForm, 'primary');
      answerForm.onsubmit = (event) => {
        event.preventDefault();
        submit();
      };
    } else button('Conferir', submit, body, 'primary');
    add('aside', transfer, body);
  }
  level.onchange = () => show(mode);
  show(0);
}
