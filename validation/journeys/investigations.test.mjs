import assert from 'node:assert/strict';
import test from 'node:test';
import { checkChoice, investigations } from './investigations.mjs';

// Independent closed keys by proposed year. An open explanation has no key.
const keys = {
  'comparar-relatos': 'acba',
  'afirmacao-opiniao': 'bacb',
  'convite-publico': 'abac',
  'hipotese-investigacao': 'acab',
  'dados-biblioteca': 'bcba',
};
test('five synthetic investigations per proposed year each have review, support and transfer', () => {
  assert.equal(investigations.length, 20);
  assert.equal(new Set(investigations.map((t) => t.id)).size, 20);
  assert.equal(new Set(investigations.map((t) => t.contexto)).size, 20);
  assert.equal(new Set(investigations.map((t) => t.transferencia)).size, 20);
  for (const [theme, expected] of Object.entries(keys)) {
    const tasks = investigations.filter((t) => t.tema === theme);
    assert.deepEqual(
      tasks.map((t) => t.ano),
      [6, 7, 8, 9],
    );
    assert.equal(new Set(tasks.map((t) => t.requisito)).size, 4);
    for (const task of tasks) {
      assert.equal(task.privado, true);
      assert.equal(task.revisao, 'pendente');
      assert.ok(task.transferencia && task.justificativa && task.limites && task.pergunta && task.requisito);
      assert.equal(new Set(task.rubrica).size, 3);
      assert.equal(new Set(task.opcoes.map((o) => o.texto)).size, 3);
      assert.ok(task.fontes.length > 0);
      assert.ok(task.fontes.every((source) => /fictíci|simulad/i.test(source.origem) && source.texto));
      assert.equal(task.respostaEstruturada, expected[task.ano - 6]);
    }
  }
});

test('all 60 structured responses stay provisional and cannot grade a constructed explanation', () => {
  for (const task of investigations) {
    for (const choice of [...task.opcoes.map((o) => o.id), 'd', null, true, {}]) {
      const result = checkChoice(task.id, choice);
      const accepted = choice === keys[task.tema][task.ano - 6];
      const known = ['a', 'b', 'c'].includes(choice);
      assert.deepEqual(result, {
        escolha: !known
          ? 'inconclusiva'
          : accepted
            ? 'corresponde ao gabarito provisório'
            : 'não corresponde ao gabarito provisório',
        justificativa: 'não avaliada',
        avaliacaoFinal: 'pendente de revisão',
      });
      assert.deepEqual(checkChoice(task.id, choice, 'Texto sintético ignorado'), result);
    }
  }
  assert.equal(checkChoice('unknown', 'a').escolha, 'inconclusiva');
});

test('synthetic loan data and denominators match each investigation', () => {
  const [six, seven, eight, nine] = investigations
    .filter((t) => t.tema === 'dados-biblioteca')
    .map((t) => t.fontes[0].emprestimos);
  assert.deepEqual(six, [12, 15, 9, 15]);
  const delta = (x) => x.slice(1).map((n, i) => n - x[i]);
  assert.deepEqual(delta(seven), [-6, 8, -4]);
  assert.deepEqual([eight[2] / 5, eight[3] / 2], [4, 6]);
  assert.deepEqual(delta(nine), [4, 4, 4]);
});
