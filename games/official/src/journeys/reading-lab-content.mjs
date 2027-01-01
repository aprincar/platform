import { mostrarEmprestimos } from '../../../../docs/product/drafts/laboratorio-leitura/atividades.mjs';
import { investigations } from '../../../../docs/product/drafts/laboratorio-leitura/investigacoes.mjs';
import { pistas } from '../../../../docs/product/drafts/laboratorio-leitura/pistas.mjs';

const subjects = [
  ['comparar-relatos', 'Comparar relatos', 'language.media.compare-sources'],
  ['afirmacao-opiniao', 'Fato e opinião', 'language.media.fact-opinion'],
  ['convite-publico', 'Convites e campanhas', 'language.media.persuasion'],
  ['hipotese-investigacao', 'Testar uma hipótese', 'science.inquiry.fair-comparison'],
  ['dados-biblioteca', 'Ler dados', 'math.statistics.read-data'],
];

export const themes = subjects.map(([id, title]) => ({ id, title, compact: true }));

// Levels follow the proposed 6th to 9th years, which are not shown to the student.
export const activities = subjects.flatMap(([theme, title, skillId]) =>
  investigations
    .filter((item) => item.tema === theme)
    .map((item) => {
      const level = 'nível ' + (item.ano - 5);
      return {
        id: item.id,
        theme,
        title: title + ', ' + level,
        card: level[0].toUpperCase() + level.slice(1),
        parts: [
          {
            kind: 'choice',
            id: item.id,
            skillId,
            context: item.contexto,
            sources: item.fontes.map((source) => ({
              title: source.origem,
              // The table shows the same numbers.
              text: source.emprestimos ? undefined : source.texto,
              figure: source.emprestimos ? (container) => mostrarEmprestimos(source, container) : undefined,
            })),
            question: item.pergunta,
            options: item.opcoes.map(({ id, texto }) => ({
              text: texto,
              correct: id === item.respostaEstruturada,
            })),
            hint: pistas[item.id],
            success: 'Essa escolha combina com o que as fontes mostram.',
            talk: {
              prompts: [item.justificativa],
              checklist: item.rubrica,
              limits: item.limites,
              transfer: item.transferencia,
            },
          },
        ],
      };
    }),
);
