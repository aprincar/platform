import { keepNumericErrorFocusVisible } from './numeric-focus.js';
import { estrategiasExtras } from '../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
// Only named numeric fields from the two review modules. No free text grading.
const strategies = {
  ...estrategiasExtras,
  'feira-colecoes': [
    ['multiplicar', 'Multiplicar', { grupos: 'Cartões dentro das cestas' }],
    ['somar-grupos', 'Somar os grupos', { parcelas: ['Cartões na cesta', 7] }],
  ],
  'reparticao-equipes': [
    ['distribuir', 'Distribuir', { equipes: ['Marcadores da equipe', 4] }],
    ['multiplicar', 'Conferir pelo produto', { porEquipe: 'Por equipe', total: 'Total distribuído' }],
  ],
  'reta-fracao': [
    ['decimal', 'Decimal', { centimos: 'Quantos centésimos?' }],
    [
      'equivalencia',
      'Fração equivalente',
      { numerador: 'Numerador de partida', denominador: 'Denominador de partida' },
    ],
  ],
  'sequencia-constante': [
    ['passo', 'Calcular o passo', { diferenca: 'Diferença constante' }],
    ['saltos', 'Comparar saltos', { saltos: ['Tamanho do salto', 3] }],
  ],
  'igualdade-parcelas': [
    [
      'decompor',
      'Decompor',
      { gruposRestantes: 'Grupos que restam', valorDosGrupos: 'Valor dos grupos restantes' },
    ],
    ['diferenca', 'Calcular a diferença', { total: 'Produto à esquerda', parte: 'Produto à direita' }],
  ],
  percentual: [
    ['centésimo', 'Partir de 1%', { umPorCento: 'Valor de 1%', parte: 'Valor da parte reservada' }],
    [
      'decomposição',
      'Decompor em 10% e 5%',
      { dezPorCento: 'Valor de 10%', cincoPorCento: 'Valor de 5%', parte: 'Valor da parte reservada' },
    ],
  ],
  proporcao: [
    [
      'valor-unitário',
      'Valor unitário',
      { porModulo: 'Peças por módulo', total: 'Total de peças para a nova montagem' },
    ],
    [
      'produto-cruzado',
      'Produto cruzado',
      { produto: 'Produto das quantidades', divisor: 'Divisor', total: 'Total de peças' },
    ],
  ],
  algebra: [
    [
      'operações-inversas',
      'Operações inversas',
      { subtracao: 'Resultado da subtração', valorX: 'Valor calculado de x' },
    ],
    [
      'substituição',
      'Substituição',
      { valorX: 'Valor proposto de x', ladoEsquerdo: 'Valor do lado esquerdo' },
    ],
  ],
};
export function numbers(task, evaluate, { add, report, feedback }) {
  add('p', task.enunciado);
  const options = strategies[task.tipo ?? task.id];
  const select = add('select', '', add('label', 'Estratégia'));
  for (const [, label] of options) add('option', label, select);
  const form = add('div');
  // Drafts belong only to this open set and are discarded when its view is replaced.
  const drafts = new Map();
  function refresh() {
    form.replaceChildren();
    report('');
    const [estrategia, , fields] = options[select.selectedIndex];
    if (drafts.has(estrategia)) {
      form.append(drafts.get(estrategia));
      return;
    }
    const content = add('form', '', form);
    drafts.set(estrategia, content);
    function numeric(label, decimal = false) {
      const input = add('input', '', add('label', label, content));
      input.inputMode = decimal ? 'decimal' : 'numeric';
      input.autocomplete = 'off';
      input.oninput = () => report('');
      return () =>
        decimal ? input.value.trim() : /^\d+$/.test(input.value.trim()) ? Number(input.value) : null;
    }
    const steps = Object.entries(fields).map(([key, field]) => {
      if (!Array.isArray(field)) return [key, numeric(field)];
      const entries = Array.from({ length: field[1] }, (_, i) => numeric(field[0] + ' ' + (i + 1)));
      return [key, () => entries.map((read) => read())];
    });
    function result() {
      if (estrategia !== 'equivalencia') return numeric('Resultado final', estrategia === 'decimal');
      const n = numeric('Numerador final'),
        d = numeric('Denominador final');
      return () => ({ numerador: n(), denominador: d() });
    }
    const readResult = result();
    add('button', 'Conferir', content, 'primary');
    content.onsubmit = (event) => {
      event.preventDefault();
      const passos = Object.fromEntries(steps.map(([key, read]) => [key, read()]));
      const checked = evaluate(task.id, { estrategia, passos, resposta: readResult() });
      report(checked.dica ?? checked.mensagem);
      if (checked.resposta !== true) keepNumericErrorFocusVisible(content, feedback);
    };
  }
  select.onchange = refresh;
  refresh();
  add(
    'p',
    'Pensou em outro caminho? Explique como chegou ao resultado e confira com outra pessoa.',
    undefined,
    'hint',
  );
}
