import test from 'node:test';
import assert from 'node:assert/strict';
import { percursos, avaliarPercurso } from './percursos.mjs';
import { casos } from './gabaritos.fixture.mjs';
import { situacoes, avaliar } from './desafios.mjs';

test('a jornada anterior mantém a ordem e não incorpora os percursos em revisão', () => {
  assert.deepEqual(
    situacoes.map((s) => s.id),
    ['feira-colecoes', 'reparticao-equipes', 'reta-fracao', 'sequencia-constante', 'igualdade-parcelas'],
  );
  for (const { id } of percursos) assert.equal(avaliar(id, { passos: {} }).etapa, 'indisponivel');
});

test('cada ano tem quatro contextos, duas variações, pré-requisito e transferência aberta', () => {
  assert.deepEqual(
    percursos.map((s) => s.id),
    casos.map(([id]) => id),
  );
  assert.equal(new Set(percursos.map((s) => s.enunciado)).size, 24);
  for (const ano of [3, 4, 5]) {
    const itens = percursos.filter((s) => s.ano === ano);
    const grupos = new Set(itens.map((s) => s.grupo));
    assert.equal(grupos.size, 4);
    for (const grupo of grupos)
      assert.deepEqual(
        itens.filter((s) => s.grupo === grupo).map((s) => s.variante),
        [1, 2],
      );
    for (const item of itens) {
      assert.equal(item.revisao, 'pendente');
      assert.equal(item.privado, true);
      assert.ok(item.requisito && item.transferencia);
      assert.equal(item.strategies.length, 2);
      assert.ok(Object.isFrozen(item.strategies[0].fields));
      assert.equal('resultado' in item, false);
      if (item.reta) assert.ok(item.reta.marca > 0 && item.reta.marca < item.reta.intervalos);
    }
  }
});

for (const [id, resposta, estrategias] of casos) {
  test(id + ' · etapa, resposta e duas estratégias independentes', () => {
    const item = percursos.find((s) => s.id === id);
    assert.deepEqual(
      item.strategies.map((s) => s.id),
      Object.keys(estrategias),
    );
    for (const [estrategia, passos] of Object.entries(estrategias)) {
      const campos = item.strategies.find((s) => s.id === estrategia).fields;
      assert.deepEqual(
        campos.map((s) => s.key),
        Object.keys(passos),
      );
      const plano = { estrategia, passos };
      const tentativa = { ...plano, resposta };
      const parcial = avaliarPercurso(id, plano);
      assert.equal(parcial.etapa, 'planejada');
      assert.equal(parcial.resposta, null);
      const positivo = avaliarPercurso(id, tentativa);
      assert.equal(positivo.resposta, true);
      assert.ok(positivo.comparacao);
      assert.deepEqual(avaliarPercurso(id, tentativa), positivo);
      const respostaErrada = typeof resposta === 'string' ? resposta + '1' : resposta + 1;
      const erro = avaliarPercurso(id, { ...plano, resposta: respostaErrada });
      assert.equal(erro.etapa, 'resultado');
      assert.equal(erro.resposta, false);
      assert.equal(erro.comparacao, undefined);
      for (const [chave, valor] of Object.entries(passos)) {
        const incorreto = avaliarPercurso(id, { ...tentativa, passos: { ...passos, [chave]: valor + 1 } });
        assert.equal(incorreto.etapa, 'processo');
        assert.equal(incorreto.resposta, false);
        assert.notEqual(incorreto.dica, erro.dica);
        for (const invalido of [
          undefined,
          null,
          NaN,
          Infinity,
          valor + 0.1,
          -1,
          10001,
          String(valor),
          [valor],
          true,
        ]) {
          const entrada = avaliarPercurso(id, { ...tentativa, passos: { ...passos, [chave]: invalido } });
          assert.equal(entrada.etapa, 'entrada');
          assert.equal(entrada.resposta, null);
        }
      }
      for (const invalido of [undefined, 0, -1, NaN, Infinity, null, [], {}, true, '', '1e2']) {
        assert.notEqual(avaliarPercurso(id, { ...tentativa, resposta: invalido }).resposta, true);
      }
      assert.equal(avaliarPercurso(id, { ...tentativa, passos: Object.create(passos) }).resposta, null);
      assert.equal(avaliarPercurso(id, { ...tentativa, estrategia: 'outra' }).resposta, null);
    }
  });
}

test('diferentes grafias da fita são comparadas exatamente, sem arredondamento', () => {
  const plano = { estrategia: 'avancar', passos: { inicio: 130 } };
  for (const resposta of ['1,35', '1.35', '1.350', '1,350000']) {
    assert.equal(avaliarPercurso('fita-1', { ...plano, resposta }).resposta, true);
  }
  for (const resposta of ['1.349999', '1,350001', '1,53', '13.5']) {
    assert.equal(avaliarPercurso('fita-1', { ...plano, resposta }).resposta, false);
  }
  for (const resposta of [1.35, '135 cm', '1,3500000', '1e0', '1.3.5', '-1,35']) {
    assert.equal(avaliarPercurso('fita-1', { ...plano, resposta }).resposta, null);
  }
});

test('entradas ausentes e caminhos abertos não produzem acerto ou erro indevido', () => {
  assert.equal(avaliarPercurso('inexistente', {}).etapa, 'indisponivel');
  for (const tentativa of [null, [], {}, { passos: null }, { passos: [], estrategia: 'juntar' }]) {
    assert.equal(avaliarPercurso('mudas-1', tentativa).resposta, null);
  }
  assert.equal(
    avaliarPercurso('mudas-1', { passos: {}, estrategia: 'desenho', resposta: 55 }).etapa,
    'inconclusiva',
  );
});
