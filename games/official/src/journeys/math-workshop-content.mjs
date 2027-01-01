// One shape for the 29 situations of the two reviewed-source modules. The text
// and the verifiers stay in the draft folder, which is what reviewers read.
import { avaliar, situacoes } from '../../../../docs/product/drafts/oficina-matematica/desafios.mjs';
import { avaliarPercurso, percursos } from '../../../../docs/product/drafts/oficina-matematica/percursos.mjs';

export const themes = Object.freeze([
  { id: 'quantidades', title: 'Juntar, agrupar e repartir' },
  { id: 'medidas', title: 'Medidas, frações e porcentagens' },
  { id: 'padroes', title: 'Padrões e igualdades' },
]);

const skill = {
  steps: 'math.problem-solving.two-step',
  groups: 'math.multiplication.groups',
  sharing: 'math.division.equal-sharing',
  pattern: 'math.patterns.constant-step',
  combinations: 'math.counting.combinations',
  fractions: 'math.fractions.number-line',
  decimals: 'math.decimals.measurement',
  percentages: 'math.percentages.benchmark',
  equality: 'math.equality.missing-value',
};

// Group of variations -> theme and skill. A missing group fails the build.
const paths = {
  mudas: ['quantidades', skill.steps],
  painel: ['quantidades', skill.groups],
  saquinhos: ['quantidades', skill.sharing],
  trilha: ['padroes', skill.pattern],
  roteiros: ['quantidades', skill.combinations],
  mural: ['quantidades', skill.groups],
  ciclovia: ['medidas', skill.fractions],
  bibliotecas: ['quantidades', skill.sharing],
  fita: ['medidas', skill.decimals],
  audios: ['medidas', skill.percentages],
  balanca: ['padroes', skill.equality],
  canteiros: ['medidas', skill.percentages],
};

const strategy = (id, label, fields) => ({ id, label, fields });
const field = (key, label, count) => ({ key, label, ...(count ? { count } : {}) });
const single = [{ key: 'resposta', label: 'Resultado final' }];
const first = {
  'feira-colecoes': {
    title: 'Cartões na feira', theme: 'quantidades', skillId: skill.steps,
    strategies: [
      strategy('multiplicar', 'Multiplicar', [field('grupos', 'Cartões dentro das cestas')]),
      strategy('somar-grupos', 'Somar os grupos', [field('parcelas', 'Cartões na cesta', 7)]),
    ],
  },
  'reparticao-equipes': {
    title: 'Equipes e marcadores', theme: 'quantidades', skillId: skill.sharing,
    strategies: [
      strategy('distribuir', 'Distribuir', [field('equipes', 'Marcadores da equipe', 4)]),
      strategy('multiplicar', 'Conferir pelo produto', [
        field('porEquipe', 'Marcadores por equipe'), field('total', 'Total distribuído'),
      ]),
    ],
  },
  'reta-fracao': {
    title: 'Fita de um metro', theme: 'medidas', skillId: skill.fractions,
    strategies: [
      {
        ...strategy('decimal', 'Usar um decimal', [field('centimos', 'Quantos centésimos?')]),
        answers: [{ key: 'resposta', label: 'Resultado em metros', decimal: true }],
      },
      {
        ...strategy('equivalencia', 'Usar uma fração equivalente', [
          field('numerador', 'Numerador de partida'), field('denominador', 'Denominador de partida'),
        ]),
        answers: [
          { key: 'numerador', label: 'Numerador final' }, { key: 'denominador', label: 'Denominador final' },
        ],
      },
    ],
  },
  'sequencia-constante': {
    title: 'Saltos na sequência', theme: 'padroes', skillId: skill.pattern,
    strategies: [
      strategy('passo', 'Calcular o passo', [field('diferenca', 'Diferença entre vizinhos')]),
      strategy('saltos', 'Comparar saltos', [field('saltos', 'Tamanho do salto', 3)]),
    ],
  },
  'igualdade-parcelas': {
    title: 'Complete a igualdade', theme: 'padroes', skillId: skill.equality,
    strategies: [
      strategy('decompor', 'Decompor os grupos', [
        field('gruposRestantes', 'Grupos que restam'), field('valorDosGrupos', 'Valor dos grupos restantes'),
      ]),
      strategy('diferenca', 'Calcular a diferença', [
        field('total', 'Produto à esquerda'), field('parte', 'Produto à direita'),
      ]),
    ],
  },
};

const fromFirst = situacoes.map((task) => {
  const extra = first[task.id];
  if (!extra) throw new Error('Unmapped situation: ' + task.id);
  return {
    id: task.id, title: extra.title, theme: extra.theme, skillId: extra.skillId,
    variations: [{
      id: task.id, statement: task.enunciado, planFirst: false,
      strategies: extra.strategies.map((item) => ({ answers: single, ...item })),
      check: (attempt) => avaliar(task.id, attempt),
    }],
  };
});

const groups = [...new Set(percursos.map((item) => item.grupo))];
const fromPaths = groups.map((group) => {
  if (!paths[group]) throw new Error('Unmapped situation group: ' + group);
  const [theme, skillId] = paths[group];
  const tasks = percursos.filter((item) => item.grupo === group);
  return {
    id: group, title: tasks[0].title, theme, skillId,
    variations: tasks.map((task) => ({
      id: task.id, statement: task.enunciado, ruler: task.reta, support: task.requisito,
      transfer: task.transferencia, planFirst: true,
      strategies: task.strategies.map((item) => ({ ...item, answers: task.answers })),
      check: (attempt) => avaliarPercurso(task.id, attempt),
    })),
  };
});

export const activities = Object.freeze([...fromPaths, ...fromFirst]);
