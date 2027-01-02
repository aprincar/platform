import { literacyGames } from '../../games/official/src/config/literacy-games.mjs';
import assert from 'node:assert/strict';
export const bands = [
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 10],
  [11, 14],
];
const transfer = {
  'block-tower': 'Monte duas torres com caixas grandes. Confira a quantidade depois de mudar a altura.',
  'color-match': 'Pareie tecidos pela cor ou, em outra rodada, pelo símbolo. Indique o critério usado.',
  'counting-animals': 'Distribua um objeto grande por lugar. Reorganize os objetos e compare as quantidades.',
  'cursive-letters': 'Compare duas formas da mesma letra no papel. Observe onde a mão precisa levantar.',
  'fruit-basket':
    'Separe um conjunto de frutas de brinquedo. Mostre o que mudou depois de juntar ou retirar.',
  'guided-painting': 'Crie uma legenda com formas e cores e use-a para pintar um desenho novo.',
  'letter-hunt': 'Procure outra impressão da letra em uma embalagem limpa, entre números e sinais.',
  'math-lab': 'Crie no papel um problema parecido. Resolva por dois métodos e compare os passos.',
  'math-workshop': 'Mude um número da situação no papel. Mostre dois caminhos para o novo resultado.',
  'memory-animals': 'Forme pares com cartões grandes e indique a semelhança entre as figuras.',
  'paint-free': 'Experimente outra textura no papel e convide a comentar uma escolha sem dar nota.',
  'pattern-play': 'Crie uma sequência de palmas e gestos. Mostre qual trecho se repete e mude o início.',
  'prewriting-trails': 'Faça um caminho grande no ar. Mude a direção ou a curva com o gesto.',
  'print-letters': 'Trace a letra no papel com um modelo. Se quiser, tente em outro lugar sem o guia.',
  'reading-lab': 'Escreva duas notas inventadas sobre o mesmo fato. Peça a alguém que ache a diferença.',
  'reading-workshop': 'Escreva um bilhete com três passos. Peça a alguém que siga e diga onde teve dúvida.',
  'space-shapes-3d': 'Gire uma caixa de papel e antecipe a face que ficará escondida.',
  'write-a': 'Compare dois exemplos de A no papel. Mostre onde as linhas se encontram.',
};
// Journeys enter the catalog one by one, so their notes are kept in another file.
export function withJourneys(draft, journeys) {
  assert.equal(journeys.status, 'pending-review');
  return {
    ...draft,
    sourcePages: { ...draft.sourcePages, ...journeys.sourcePages },
    skills: [...draft.skills, ...journeys.journeys.flatMap((journey) => journey.skills)],
  };
}
export function reviewMatrix(registry, draft) {
  assert.equal(draft.status, 'pending-review');
  const skills = new Map(draft.skills.map((s) => [s.id, s]));
  assert.equal(skills.size, draft.skills.length, 'duplicate skill');
  const rows = [];
  for (const game of registry) {
    // Literacy is reviewed sound by sound, with the separate kit in LITERACY.md.
    if (literacyGames.some((item) => item.id === game.id)) continue;
    const task = transfer[game.id.replace(/^aprincar\./, '')];
    assert.equal(typeof task, 'string', 'missing transfer ' + game.id);
    const { min, max } = game.ageGuidance;
    assert.ok(
      Number.isInteger(min) && Number.isInteger(max) && min >= 2 && max <= 14 && min <= max,
      'invalid age range',
    );
    for (const [first, last] of bands) {
      const ages = Array.from({ length: last - first + 1 }, (_, i) => i + first).filter(
        (age) => age >= min && age <= max,
      );
      if (!ages.length) continue;
      for (const id of [...game.skills, ...game.secondarySkills]) {
        const skill = skills.get(id);
        assert.ok(skill?.note, 'missing skill ' + id);
        for (const code of skill.references.length ? skill.references : [null]) {
          const page = code === null ? null : draft.sourcePages[code];
          assert.ok(code === null || (Number.isInteger(page) && page > 0), 'missing page ' + code);
          rows.push({
            game: game.id,
            version: game.version,
            integrity: game.integrity,
            title: game.name['pt-BR'],
            objective: game.objective['pt-BR'],
            band: first + '–' + last,
            ages,
            adultLed: first === 2,
            skill: id,
            secondary: game.secondarySkills.includes(id),
            code,
            page,
            limitation: skill.note,
            transfer: task,
            status: 'pending',
            reviewer: null,
            date: null,
            conditions: null,
          });
        }
      }
    }
  }
  return rows;
}
