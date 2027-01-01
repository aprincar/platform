// The 72 situations of the 11-14 lab in the shape of the shared workshop. Text,
// fields and verifiers stay in the draft folder, which is what reviewers read.
import {
  avaliar, desenharMalha, estrategias, titulos, variantes,
} from '../../../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
import { transferFor } from '../../../../docs/product/drafts/laboratorio-matematica-logica/transferencias.mjs';

const skills = {
  percentual: 'math.percentages.of-quantity',
  proporcao: 'math.proportion.unit-rate',
  algebra: 'math.algebra.linear-equation',
  fracao: 'math.fractions.decimal-measure',
  programa: 'computing.loops.trace',
  malha: 'math.geometry.shared-edges',
};
// In these strategies one step already is the final quantity, so it is asked once.
const answerStep = { percentual: 'parte', proporcao: 'total', algebra: 'valorX' };

export const themes = Object.freeze(
  Object.entries(titulos).map(([id, title]) => ({ id, title, compact: true })),
);

// Levels follow the proposed school years, which are still a hypothesis.
const levels = [...new Set(variantes.map((task) => task.anoProposto))].sort((a, b) => a - b);

export const activities = Object.freeze(
  themes.flatMap((theme) =>
    levels.map((year, index) => {
      const tasks = variantes.filter((task) => task.tipo === theme.id && task.anoProposto === year);
      if (!tasks.length || !skills[theme.id]) throw new Error('Unmapped lab theme: ' + theme.id);
      const level = 'Nível ' + (index + 1);
      return {
        id: theme.id + '-' + (index + 1),
        title: theme.title + ', ' + level.toLowerCase(),
        card: level,
        theme: theme.id,
        skillId: skills[theme.id],
        variations: tasks.map((task) => {
          const transfer = transferFor(task);
          return {
            id: task.id,
            statement: task.enunciado,
            transfer: transfer.prompt + ' ' + transfer.discuss,
            figure: task.tipo === 'malha' ? (container) => desenharMalha(task, container) : undefined,
            planFirst: false,
            strategies: estrategias[task.tipo].map(([id, label, fields]) => ({
              id,
              label,
              fields: Object.entries(fields).map(([key, text]) => ({ key, label: text })),
              answers: answerStep[task.tipo] ? [] : [{ key: 'resposta', label: 'Resultado final' }],
              answerFrom: answerStep[task.tipo],
            })),
            check: (attempt) => {
              const { etapa, resposta, mensagem } = avaliar(task.id, attempt);
              return { etapa, resposta, dica: mensagem };
            },
          };
        }),
      };
    }),
  ),
);
